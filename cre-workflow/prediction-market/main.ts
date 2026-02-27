// main.ts
// Entry point for the CRE multi-option prediction market settlement workflow.
// Listens for SettlementRequested events from the PredictionMarketFactory contract.

import { cre, type Runtime, Runner, getNetwork, bytesToHex, EVMLog } from "@chainlink/cre-sdk";
import { keccak256, toHex, decodeEventLog, parseAbi } from "viem";
import { configSchema, GeminiResponseSchema, type Config, type FirestoreWriteResponse, type GeminiResponse, type LogDetails } from "./types";
import { askGemini } from "./gemini";
import { writeToFirestore } from "./firebase";
import { settleMarket } from "./evm";

/**
 * ABI for the SettlementRequested event from PredictionMarketFactory.
 * Includes marketAddress and options[] for multi-option support.
 */
const eventAbi = parseAbi([
  "event SettlementRequested(uint256 indexed marketId, address indexed marketAddress, string question, string[] options)"
]);
const eventSignature = "SettlementRequested(uint256,address,string,string[])";

/**
 * Handles SettlementRequested events.
 * Flow: Decode event → Query Gemini AI → Settle on-chain → Write to Firestore
 */
const onLogTrigger = (runtime: Runtime<Config>, log: EVMLog): string => {
  try {
    // Step 1: Decode Event Log
    const topics = log.topics.map(t => bytesToHex(t)) as [`0x${string}`, ...`0x${string}`[]];
    const data = bytesToHex(log.data);

    const decodedLog = decodeEventLog({ abi: eventAbi, data, topics });
    runtime.log(`Event name: ${decodedLog.eventName}`);

    const marketId: bigint = decodedLog.args.marketId as bigint;
    const marketAddress: string = decodedLog.args.marketAddress as string;
    const question: string = decodedLog.args.question as string;
    const options: string[] = decodedLog.args.options as string[];

    runtime.log(`Settlement request for Market #${marketId.toString()} at ${marketAddress}`);
    runtime.log(`Question: "${question}"`);
    runtime.log(`Options: ${options.join(", ")}`);

    const logDetails: LogDetails = {
      marketId: marketId.toString(),
      marketAddress,
      question,
      options,
    };

    // Step 2: Query Gemini AI for outcome
    const result: GeminiResponse = askGemini(runtime, logDetails);
    runtime.log(`Gemini response: ${result.geminiResponse}`);

    // Parse Gemini result for use in settlement and Firestore
    const parsedResult = GeminiResponseSchema.parse(JSON.parse(result.geminiResponse));
    runtime.log(`Winning option index: ${parsedResult.winningOptionIndex}, Confidence: ${parsedResult.confidence}`);

    // Step 3: Submit on-chain settlement (dynamic receiver = marketAddress)
    const txHash: string = settleMarket(runtime, marketAddress, marketId, result.geminiResponse, result.responseId);
    runtime.log(`Settlement tx hash: ${txHash}`);

    // Step 4: Record to Firestore
    const firestoreResult: FirestoreWriteResponse = writeToFirestore(
      runtime, question, options, parsedResult, result, txHash
    );
    runtime.log(`Firestore Document: ${firestoreResult.name}`);

    return "Settlement Request Processed";
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    runtime.log(`onLogTrigger error: ${msg}`);
    throw err;
  }
};

/**
 * Initializes the CRE workflow.
 * Listens for SettlementRequested events from the factory contract address.
 */
const initWorkflow = (config: Config) => {
  const network = getNetwork({
    chainFamily: "evm",
    chainSelectorName: config.evms[0].chainSelectorName,
    isTestnet: true,
  });

  if (!network) {
    throw new Error(`Network not found for chain selector name: ${config.evms[0].chainSelectorName}`);
  }

  const evmClient = new cre.capabilities.EVMClient(network.chainSelector.selector);

  const requestSettlementHash = keccak256(toHex(eventSignature));

  // Listen on the FACTORY address for SettlementRequested events
  return [
    cre.handler(
      evmClient.logTrigger({
        addresses: [config.evms[0].factoryAddress],
        topics: [{ values: [requestSettlementHash] }],
        confidence: "CONFIDENCE_LEVEL_FINALIZED",
      }),
      onLogTrigger
    ),
  ];
};

export async function main() {
  const runner = await Runner.newRunner<Config>({ configSchema });
  await runner.run(initWorkflow);
}

main();
