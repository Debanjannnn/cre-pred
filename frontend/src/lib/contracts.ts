import { ethers } from "ethers";

// ============ Addresses ============

export const CONTRACTS = {
  factory: process.env.NEXT_PUBLIC_FACTORY_ADDRESS || "0x0000000000000000000000000000000000000000",
  usdc: process.env.NEXT_PUBLIC_USDC_ADDRESS || "0x3600000000000000000000000000000000000000",
};

// ============ Chain Config ============

export const ARC_TESTNET = {
  chainId: 5042002,
  chainIdHex: "0x4cef52",
  name: "Arc Testnet",
  rpcUrl: "https://rpc.testnet.arc.network",
  blockExplorer: "https://testnet.arcscan.app",
  nativeCurrency: { name: "USDC", symbol: "USDC", decimals: 18 },
};

// ============ Status Enum ============

export enum MarketStatus {
  Active = 0,
  SettlementRequested = 1,
  Settled = 2,
  NeedsManual = 3,
  Cancelled = 4,
}

// ============ Types ============

export interface MarketInfo {
  creator: string;
  marketId: number;
  question: string;
  endTime: number;
  createdAt: number;
  status: MarketStatus;
  optionCount: number;
  optionLabels: string[];
  totalShares: bigint[];
  winningOptions: boolean[];
  totalPool: bigint;
}

export interface UserPosition {
  shares: bigint[];
  hasClaimed: boolean;
}

export interface SettlementInfo {
  winningOptionIndex: number;
  winningOptions: boolean[];
  confidenceBps: number;
  evidenceURI: string;
  settledAt: number;
}

// ============ ABIs ============

export const FACTORY_ABI = [
  "function createMarket(string memory _question, uint256 _endTime, string[] memory _options) external returns (uint256 id, address marketAddress)",
  "function requestSettlement(uint256 _marketId) external",
  "function getAllMarkets() external view returns (address[] memory)",
  "function getActiveMarkets() external view returns (address[] memory)",
  "function getMarketsByCreator(address creator) external view returns (address[] memory)",
  "function getMarketsPaginated(uint256 offset, uint256 limit) external view returns (address[] memory markets, uint256 total)",
  "function getTotalMarkets() external view returns (uint256)",
  "function marketById(uint256) external view returns (address)",
  "function isValidMarket(address) external view returns (bool)",
  "function nextMarketId() external view returns (uint256)",
  "event MarketCreated(uint256 indexed marketId, address indexed marketAddress, address indexed creator, string question, uint256 endTime, string[] options)",
  "event SettlementRequested(uint256 indexed marketId, address indexed marketAddress, string question, string[] options)",
];

export const MARKET_ABI = [
  "function buyShares(uint8 optionIndex, uint256 amount) external",
  "function sellShares(uint8 optionIndex, uint256 sharesAmount) external",
  "function claimWinnings() external",
  "function claimRefund() external",
  "function cancelMarket() external",
  "function settleMarketManually(uint8[] calldata winnerIndices) external",
  "function setSettlementRequested() external",
  "function getMarketInfo() external view returns (address _creator, uint256 _marketId, string memory _question, uint256 _endTime, uint256 _createdAt, uint8 _status, uint8 _optionCount, string[] memory _optionLabels, uint256[] memory _totalShares, bool[] memory _winningOptions, uint256 _totalPool)",
  "function getUserPosition(address user) external view returns (uint256[] memory _shares, bool _hasClaimed)",
  "function getOdds() external view returns (uint256[] memory)",
  "function getSettlementInfo() external view returns (uint8 _winningOptionIndex, bool[] memory _winningOptions, uint16 _confidenceBps, string memory _evidenceURI, uint256 _settledAt)",
  "function getOptionLabels() external view returns (string[] memory)",
  "function getTotalShares() external view returns (uint256[] memory)",
  "function getTotalPool() external view returns (uint256)",
  "function isOpenForBetting() external view returns (bool)",
  "function getTimeRemaining() external view returns (uint256)",
  "function getOptionPrice(uint8 optionIndex) external view returns (uint256)",
  "function calculateSellPayout(uint8 optionIndex, uint256 sharesAmount) external view returns (uint256)",
  "function getUserShares(address user, uint8 optionIndex) external view returns (uint256)",
  "function creator() external view returns (address)",
  "function marketId() external view returns (uint256)",
  "function question() external view returns (string memory)",
  "function endTime() external view returns (uint256)",
  "function marketStatus() external view returns (uint8)",
  "function optionCount() external view returns (uint8)",
  "function usdc() external view returns (address)",
  "event SharesBought(address indexed buyer, uint8 optionIndex, uint256 amount)",
  "event SharesSold(address indexed seller, uint8 optionIndex, uint256 sharesAmount, uint256 payout)",
  "event MarketSettled(uint8 winningOptionIndex, uint16 confidenceBps, string responseId)",
  "event MarketCancelled(address indexed cancelledBy)",
  "event Claimed(address indexed user, uint256 payout)",
];

export const USDC_ABI = [
  "function approve(address spender, uint256 amount) external returns (bool)",
  "function allowance(address owner, address spender) external view returns (uint256)",
  "function balanceOf(address account) external view returns (uint256)",
  "function decimals() external view returns (uint8)",
  "function transfer(address to, uint256 amount) external returns (bool)",
];

// ============ Helpers ============

export function getProvider() {
  return new ethers.JsonRpcProvider(ARC_TESTNET.rpcUrl);
}

export function getMarketContract(address: string, signerOrProvider?: ethers.Signer | ethers.Provider) {
  return new ethers.Contract(address, MARKET_ABI, signerOrProvider || getProvider());
}

export function getFactoryContract(signerOrProvider?: ethers.Signer | ethers.Provider) {
  return new ethers.Contract(CONTRACTS.factory, FACTORY_ABI, signerOrProvider || getProvider());
}

export function getUsdcContract(signerOrProvider?: ethers.Signer | ethers.Provider) {
  return new ethers.Contract(CONTRACTS.usdc, USDC_ABI, signerOrProvider || getProvider());
}

export async function fetchMarketInfo(marketAddress: string): Promise<MarketInfo> {
  const contract = getMarketContract(marketAddress);
  const info = await contract.getMarketInfo();
  return {
    creator: info._creator,
    marketId: Number(info._marketId),
    question: info._question,
    endTime: Number(info._endTime),
    createdAt: Number(info._createdAt),
    status: Number(info._status) as MarketStatus,
    optionCount: Number(info._optionCount),
    optionLabels: info._optionLabels,
    totalShares: info._totalShares.map((s: bigint) => s),
    winningOptions: info._winningOptions,
    totalPool: info._totalPool,
  };
}

export async function fetchUserPosition(marketAddress: string, userAddress: string): Promise<UserPosition> {
  const contract = getMarketContract(marketAddress);
  const pos = await contract.getUserPosition(userAddress);
  return {
    shares: pos._shares.map((s: bigint) => s),
    hasClaimed: pos._hasClaimed,
  };
}

export async function fetchAllMarkets(): Promise<string[]> {
  const factory = getFactoryContract();
  return await factory.getAllMarkets();
}

export async function fetchActiveMarkets(): Promise<string[]> {
  const factory = getFactoryContract();
  return await factory.getActiveMarkets();
}

// 6 decimal USDC formatting
export function formatUSDC(amount: bigint | string): string {
  return ethers.formatUnits(amount, 6);
}

export function parseUSDC(amount: string): bigint {
  return ethers.parseUnits(amount, 6);
}
