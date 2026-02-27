"use client";

import { useCallback, useMemo } from "react";
import { ethers } from "ethers";
import { useWallets } from "@privy-io/react-auth";
import {
  CONTRACTS,
  ARC_TESTNET,
  FACTORY_ABI,
  MARKET_ABI,
  USDC_ABI,
  getFactoryContract,
  getMarketContract,
  getUsdcContract,
  formatUSDC,
  parseUSDC,
} from "@/lib/contracts";

// ============================================================
// Types
// ============================================================

interface EthersSignerResult {
  signer: ethers.JsonRpcSigner | null;
  address: string | null;
  isConnected: boolean;
  getSigner: () => Promise<ethers.JsonRpcSigner>;
}

interface CreateMarketResult {
  id: number;
  address: string;
}

interface FactoryHook {
  createMarket: (
    question: string,
    endTime: number,
    options: string[]
  ) => Promise<CreateMarketResult>;
  getAllMarkets: () => Promise<string[]>;
  getActiveMarkets: () => Promise<string[]>;
}

interface MarketHook {
  buyShares: (
    optionIndex: number,
    usdcAmount: string
  ) => Promise<ethers.TransactionReceipt>;
  sellShares: (
    optionIndex: number,
    sharesAmount: string
  ) => Promise<ethers.TransactionReceipt>;
  claimWinnings: () => Promise<ethers.TransactionReceipt>;
  claimRefund: () => Promise<ethers.TransactionReceipt>;
  cancelMarket: () => Promise<ethers.TransactionReceipt>;
  settleMarketManually: (
    winnerIndices: number[]
  ) => Promise<ethers.TransactionReceipt>;
}

interface TokenHook {
  getBalance: (address: string) => Promise<string>;
  approve: (
    spender: string,
    amount: string
  ) => Promise<ethers.TransactionReceipt>;
}

// ============================================================
// useEthersSigner
// ============================================================

/**
 * Obtains an ethers v6 JsonRpcSigner from the connected Privy wallet.
 * Automatically switches the wallet to Arc Testnet if it is on a
 * different chain.
 */
export function useEthersSigner(): EthersSignerResult {
  const { wallets } = useWallets();

  const activeWallet = useMemo(() => {
    return wallets.length > 0 ? wallets[0] : null;
  }, [wallets]);

  const isConnected = activeWallet !== null;
  const address = activeWallet?.address ?? null;

  const getSigner = useCallback(async (): Promise<ethers.JsonRpcSigner> => {
    if (!activeWallet) {
      throw new Error("No wallet connected. Please connect your wallet first.");
    }

    // Switch to Arc Testnet if the wallet is on a different chain
    try {
      await activeWallet.switchChain(ARC_TESTNET.chainId);
    } catch (switchError) {
      throw new Error(
        `Failed to switch to ${ARC_TESTNET.name}. Please switch manually in your wallet. ` +
          `(${switchError instanceof Error ? switchError.message : String(switchError)})`
      );
    }

    // Get the EIP-1193 provider from Privy and wrap it with ethers
    const ethereumProvider = await activeWallet.getEthereumProvider();
    const browserProvider = new ethers.BrowserProvider(ethereumProvider);
    const signer = await browserProvider.getSigner();

    return signer;
  }, [activeWallet]);

  // Expose a cached null signer for convenience (callers should use getSigner()
  // before any write operations)
  const signer = null;

  return { signer, address, isConnected, getSigner };
}

// ============================================================
// useFactory
// ============================================================

/**
 * Provides write methods against the PredictionMarketFactory contract.
 * Read-only calls (getAllMarkets, getActiveMarkets) use the public JSON-RPC
 * provider so they work even without a connected wallet.
 */
export function useFactory(): FactoryHook {
  const { getSigner } = useEthersSigner();

  const createMarket = useCallback(
    async (
      question: string,
      endTime: number,
      options: string[]
    ): Promise<CreateMarketResult> => {
      if (!question.trim()) {
        throw new Error("Question cannot be empty.");
      }
      if (options.length < 2) {
        throw new Error("At least two options are required.");
      }
      if (endTime <= Math.floor(Date.now() / 1000)) {
        throw new Error("End time must be in the future.");
      }

      const signer = await getSigner();
      const factory = getFactoryContract(signer);

      const tx = await factory.createMarket(question, endTime, options);
      const receipt = await tx.wait();

      if (!receipt || receipt.status !== 1) {
        throw new Error("createMarket transaction failed.");
      }

      // Parse the MarketCreated event from the receipt to extract id + address
      const factoryInterface = new ethers.Interface(FACTORY_ABI);
      let marketId: number | null = null;
      let marketAddress: string | null = null;

      for (const log of receipt.logs) {
        try {
          const parsed = factoryInterface.parseLog({
            topics: log.topics as string[],
            data: log.data,
          });
          if (parsed && parsed.name === "MarketCreated") {
            marketId = Number(parsed.args.marketId);
            marketAddress = parsed.args.marketAddress;
            break;
          }
        } catch {
          // Log belongs to a different contract/event -- skip
        }
      }

      if (marketId === null || marketAddress === null) {
        throw new Error(
          "Market was created but MarketCreated event was not found in the receipt."
        );
      }

      return { id: marketId, address: marketAddress };
    },
    [getSigner]
  );

  const requestSettlement = useCallback(
    async (marketId: number): Promise<ethers.TransactionReceipt> => {
      const signer = await getSigner();
      const factory = getFactoryContract(signer);

      const tx = await factory.requestSettlement(marketId);
      const receipt = await tx.wait();

      if (!receipt || receipt.status !== 1) {
        throw new Error("requestSettlement transaction failed.");
      }

      return receipt;
    },
    [getSigner]
  );

  const getAllMarkets = useCallback(async (): Promise<string[]> => {
    const factory = getFactoryContract(); // read-only, uses default provider
    const markets: string[] = await factory.getAllMarkets();
    return [...markets];
  }, []);

  const getActiveMarkets = useCallback(async (): Promise<string[]> => {
    const factory = getFactoryContract();
    const markets: string[] = await factory.getActiveMarkets();
    return [...markets];
  }, []);

  return { createMarket, getAllMarkets, getActiveMarkets };
}

// ============================================================
// useMarket
// ============================================================

/**
 * Provides write methods against a specific PredictionMarket contract.
 *
 * `buyShares` automatically handles USDC approval before purchasing.
 * The `usdcAmount` parameter is a human-readable string (e.g. "10.5" for
 * 10.5 USDC) which is converted to the 6-decimal raw value internally.
 *
 * `sellShares` also accepts a human-readable `sharesAmount` string.
 */
export function useMarket(marketAddress: string): MarketHook {
  const { getSigner } = useEthersSigner();

  const buyShares = useCallback(
    async (
      optionIndex: number,
      usdcAmount: string
    ): Promise<ethers.TransactionReceipt> => {
      if (!marketAddress) {
        throw new Error("Market address is required.");
      }

      const signer = await getSigner();
      const signerAddress = await signer.getAddress();
      const parsedAmount = parseUSDC(usdcAmount);

      if (parsedAmount <= 0n) {
        throw new Error("Amount must be greater than zero.");
      }

      // Step 1: Check current USDC allowance and approve if necessary
      const usdc = getUsdcContract(signer);
      const currentAllowance: bigint = await usdc.allowance(
        signerAddress,
        marketAddress
      );

      if (currentAllowance < parsedAmount) {
        const approveTx = await usdc.approve(marketAddress, parsedAmount);
        const approveReceipt = await approveTx.wait();

        if (!approveReceipt || approveReceipt.status !== 1) {
          throw new Error("USDC approval transaction failed.");
        }
      }

      // Step 2: Buy shares
      const market = getMarketContract(marketAddress, signer);
      const tx = await market.buyShares(optionIndex, parsedAmount);
      const receipt = await tx.wait();

      if (!receipt || receipt.status !== 1) {
        throw new Error("buyShares transaction failed.");
      }

      return receipt;
    },
    [marketAddress, getSigner]
  );

  const sellShares = useCallback(
    async (
      optionIndex: number,
      sharesAmount: string
    ): Promise<ethers.TransactionReceipt> => {
      if (!marketAddress) {
        throw new Error("Market address is required.");
      }

      const signer = await getSigner();
      const parsedShares = parseUSDC(sharesAmount);

      if (parsedShares <= 0n) {
        throw new Error("Shares amount must be greater than zero.");
      }

      const market = getMarketContract(marketAddress, signer);
      const tx = await market.sellShares(optionIndex, parsedShares);
      const receipt = await tx.wait();

      if (!receipt || receipt.status !== 1) {
        throw new Error("sellShares transaction failed.");
      }

      return receipt;
    },
    [marketAddress, getSigner]
  );

  const claimWinnings = useCallback(async (): Promise<ethers.TransactionReceipt> => {
    if (!marketAddress) {
      throw new Error("Market address is required.");
    }

    const signer = await getSigner();
    const market = getMarketContract(marketAddress, signer);
    const tx = await market.claimWinnings();
    const receipt = await tx.wait();

    if (!receipt || receipt.status !== 1) {
      throw new Error("claimWinnings transaction failed.");
    }

    return receipt;
  }, [marketAddress, getSigner]);

  const claimRefund = useCallback(async (): Promise<ethers.TransactionReceipt> => {
    if (!marketAddress) {
      throw new Error("Market address is required.");
    }

    const signer = await getSigner();
    const market = getMarketContract(marketAddress, signer);
    const tx = await market.claimRefund();
    const receipt = await tx.wait();

    if (!receipt || receipt.status !== 1) {
      throw new Error("claimRefund transaction failed.");
    }

    return receipt;
  }, [marketAddress, getSigner]);

  const cancelMarket = useCallback(async (): Promise<ethers.TransactionReceipt> => {
    if (!marketAddress) {
      throw new Error("Market address is required.");
    }

    const signer = await getSigner();
    const market = getMarketContract(marketAddress, signer);
    const tx = await market.cancelMarket();
    const receipt = await tx.wait();

    if (!receipt || receipt.status !== 1) {
      throw new Error("cancelMarket transaction failed.");
    }

    return receipt;
  }, [marketAddress, getSigner]);

  const settleMarketManually = useCallback(
    async (winnerIndices: number[]): Promise<ethers.TransactionReceipt> => {
      if (!marketAddress) {
        throw new Error("Market address is required.");
      }
      if (winnerIndices.length === 0) {
        throw new Error("At least one winner index is required.");
      }

      const signer = await getSigner();
      const market = getMarketContract(marketAddress, signer);
      const tx = await market.settleMarketManually(winnerIndices);
      const receipt = await tx.wait();

      if (!receipt || receipt.status !== 1) {
        throw new Error("settleMarketManually transaction failed.");
      }

      return receipt;
    },
    [marketAddress, getSigner]
  );

  return {
    buyShares,
    sellShares,
    claimWinnings,
    claimRefund,
    cancelMarket,
    settleMarketManually,
  };
}

// ============================================================
// useToken
// ============================================================

/**
 * Provides helpers for interacting with the USDC ERC-20 token.
 *
 * `getBalance` is read-only and works without a connected wallet.
 * `approve` requires a connected wallet and signer.
 *
 * All amounts are human-readable strings (e.g. "100.5" USDC).
 */
export function useToken(): TokenHook {
  const { getSigner } = useEthersSigner();

  const getBalance = useCallback(
    async (address: string): Promise<string> => {
      if (!ethers.isAddress(address)) {
        throw new Error(`Invalid address: ${address}`);
      }

      const usdc = getUsdcContract(); // read-only, uses default provider
      const balance: bigint = await usdc.balanceOf(address);
      return formatUSDC(balance);
    },
    []
  );

  const approve = useCallback(
    async (
      spender: string,
      amount: string
    ): Promise<ethers.TransactionReceipt> => {
      if (!ethers.isAddress(spender)) {
        throw new Error(`Invalid spender address: ${spender}`);
      }

      const signer = await getSigner();
      const parsedAmount = parseUSDC(amount);

      if (parsedAmount <= 0n) {
        throw new Error("Approval amount must be greater than zero.");
      }

      const usdc = getUsdcContract(signer);
      const tx = await usdc.approve(spender, parsedAmount);
      const receipt = await tx.wait();

      if (!receipt || receipt.status !== 1) {
        throw new Error("USDC approve transaction failed.");
      }

      return receipt;
    },
    [getSigner]
  );

  return { getBalance, approve };
}
