// evm.ts
// EVM on-chain settlement for multi-option prediction markets.
// Uses CRE EVM Write capability to submit settlement reports.
// Key change: receiver is dynamic (marketAddress from event), not static config.

import {
  cre,
  type Runtime,
  getNetwork,
  bytesToHex,
  hexToBase64,
} from "@chainlink/cre-sdk";
import { encodeAbiParameters, parseAbiParameters } from "viem";
import { GeminiResponseSchema, type Config, type LLMResult } from "./types";

/**
 * Settles a prediction market on-chain using CRE's EVM Write capability.
 *
 * @param runtime - CRE runtime instance
 * @param marketAddress - Address of the specific PredictionMarket contract (from event)
 * @param marketId - Market ID
 * @param outcomeJson - JSON string from Gemini with winningOptionIndex and confidence
 * @param responseId - Gemini response ID for audit trail
 * @returns Transaction hash
 */
export function settleMarket(
  runtime: Runtime<Config>,
  marketAddress: string,
  marketId: bigint,
  outcomeJson: string,
  responseId: string
): string {
  // Validate & parse the Gemini output
  const parsed: LLMResult = GeminiResponseSchema.parse(JSON.parse(outcomeJson));

  const evmCfg = runtime.config.evms[0];

  const network = getNetwork({
    chainFamily: "evm",
    chainSelectorName: evmCfg.chainSelectorName,
    isTestnet: true,
  });
  if (!network) throw new Error(`Unknown chain name: ${evmCfg.chainSelectorName}`);

  runtime.log(`Settling Market ${marketId} at contract: ${marketAddress}`);

  const evmClient = new cre.capabilities.EVMClient(network.chainSelector.selector);

  // Map winningOptionIndex: -1 → 255 (INCONCLUSIVE), 0-3 → option index
  const winningOption = mapOutcomeToUint(parsed.winningOptionIndex);
  const reportData = makeReportData(marketId, winningOption, parsed.confidence, responseId);

  runtime.log(
    `Writing report — marketId: ${marketId}, winningOption: ${parsed.winningOptionIndex} (${winningOption}), confidence: ${parsed.confidence}, responseId: ${responseId}`
  );

  // Sign the report
  const reportResponse = runtime
    .report({
      encodedPayload: hexToBase64(reportData),
      encoderName: "evm",
      signingAlgo: "ecdsa",
      hashingAlgo: "keccak256",
    })
    .result();

  // Submit to the specific market contract (dynamic receiver from event)
  const writeReportResult = evmClient
    .writeReport(runtime, {
      receiver: marketAddress,
      report: reportResponse,
      gasConfig: {
        gasLimit: evmCfg.gasLimit,
      },
    })
    .result();

  runtime.log("Waiting for write report response");
  const txHash = bytesToHex(writeReportResult.txHash ?? new Uint8Array(32));
  runtime.log(`Write report transaction succeeded: ${txHash}`);

  return txHash;
}

/**
 * Maps winningOptionIndex from Gemini to uint8 for Solidity.
 * -1 (INCONCLUSIVE) → 255
 * 0-3 → option index as-is
 */
const mapOutcomeToUint = (winningOptionIndex: number): number => {
  if (winningOptionIndex === -1) return 255;
  return winningOptionIndex;
};

/**
 * ABI-encodes the settlement report for the PredictionMarket contract.
 * Format: (uint256 marketId, uint8 winningOptionIndex, uint16 confidenceBps, string responseId)
 */
const makeReportData = (marketId: bigint, winningOption: number, confidenceBp: number, responseId: string) =>
  encodeAbiParameters(
    parseAbiParameters("uint256 marketId, uint8 winningOption, uint16 confidenceBp, string responseId"),
    [marketId, winningOption, confidenceBp, responseId]
  );
