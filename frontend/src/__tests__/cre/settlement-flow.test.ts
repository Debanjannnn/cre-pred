/**
 * CRE Settlement End-to-End Flow Tests
 *
 * Tests the complete settlement pipeline:
 *   1. Cron triggers factory.requestSettlement() → emits SettlementRequested event
 *   2. CRE workflow decodes event → queries Gemini → settles on-chain
 *   3. Settlement report processed by PredictionMarket contract
 *   4. Firestore audit trail written
 *   5. Frontend fetches settlement evidence
 *
 * These tests verify the data contracts between each component.
 */

import { describe, it, expect, beforeAll } from "vitest";
import * as fs from "fs";
import * as path from "path";

// ---------------------------------------------------------------------------
// Load source files for structural verification
// ---------------------------------------------------------------------------

const CRE_DIR = path.resolve(__dirname, "../../../../cre-workflow/prediction-market");
const FRONTEND_DIR = path.resolve(__dirname, "../..");

function readIfExists(filePath: string): string | null {
  try {
    return fs.readFileSync(filePath, "utf-8");
  } catch {
    return null;
  }
}

describe("CRE Settlement End-to-End Flow", () => {
  let cronSource: string;
  let contractsSource: string;
  let mainTs: string | null;
  let evmTs: string | null;
  let geminiTs: string | null;
  let firebaseTs: string | null;
  let typesTs: string | null;
  let settlementRoute: string | null;

  beforeAll(() => {
    cronSource = fs.readFileSync(
      path.join(FRONTEND_DIR, "app/api/cron/settle/route.ts"),
      "utf-8"
    );
    contractsSource = fs.readFileSync(
      path.join(FRONTEND_DIR, "lib/contracts.ts"),
      "utf-8"
    );
    mainTs = readIfExists(path.join(CRE_DIR, "main.ts"));
    evmTs = readIfExists(path.join(CRE_DIR, "evm.ts"));
    geminiTs = readIfExists(path.join(CRE_DIR, "gemini.ts"));
    firebaseTs = readIfExists(path.join(CRE_DIR, "firebase.ts"));
    typesTs = readIfExists(path.join(CRE_DIR, "types.ts"));
    settlementRoute = readIfExists(
      path.join(FRONTEND_DIR, "app/api/settlement/[marketId]/route.ts")
    );
  });

  // =========================================================================
  // STEP 1: Cron → Factory event emission
  // =========================================================================

  describe("Step 1: Cron triggers factory.requestSettlement()", () => {
    it("cron route calls factory.requestSettlement(marketId)", () => {
      expect(cronSource).toContain("factory.requestSettlement(marketId)");
    });

    it("cron route reads marketId from on-chain contract", () => {
      expect(cronSource).toContain("contract.marketId()");
    });

    it("cron route checks on-chain marketStatus before settling", () => {
      expect(cronSource).toContain("contract.marketStatus()");
    });

    it("cron route only processes Active (0) status markets", () => {
      expect(cronSource).toContain("MarketStatus.Active");
    });

    it("factory ABI includes requestSettlement function", () => {
      expect(contractsSource).toContain(
        "function requestSettlement(uint256 _marketId) external"
      );
    });

    it("factory ABI includes SettlementRequested event", () => {
      expect(contractsSource).toContain("event SettlementRequested");
    });
  });

  // =========================================================================
  // STEP 2: CRE workflow event decoding
  // =========================================================================

  describe("Step 2: CRE workflow listens for SettlementRequested", () => {
    it("CRE main.ts exists", () => {
      expect(mainTs).not.toBeNull();
    });

    it("listens for SettlementRequested event signature", () => {
      if (!mainTs) return;
      expect(mainTs).toContain(
        "SettlementRequested(uint256,address,string,string[])"
      );
    });

    it("decodes marketId from event", () => {
      if (!mainTs) return;
      expect(mainTs).toContain("marketId");
    });

    it("decodes marketAddress from event", () => {
      if (!mainTs) return;
      expect(mainTs).toContain("marketAddress");
    });

    it("decodes question from event", () => {
      if (!mainTs) return;
      expect(mainTs).toContain("question");
    });

    it("decodes options array from event", () => {
      if (!mainTs) return;
      expect(mainTs).toContain("options");
    });

    it("event ABI matches between factory and CRE workflow", () => {
      // Factory ABI event signature in contracts.ts
      const factoryEventMatch = contractsSource.match(
        /event SettlementRequested\(([^)]+)\)/
      );
      expect(factoryEventMatch).toBeTruthy();

      // CRE workflow event signature
      if (mainTs) {
        expect(mainTs).toContain(
          "SettlementRequested(uint256,address,string,string[])"
        );
      }

      // Verify the factory has the same params
      const factoryParams = factoryEventMatch![1];
      expect(factoryParams).toContain("uint256 indexed marketId");
      expect(factoryParams).toContain("address indexed marketAddress");
      expect(factoryParams).toContain("string question");
      expect(factoryParams).toContain("string[] options");
    });
  });

  // =========================================================================
  // STEP 3: Gemini AI query
  // =========================================================================

  describe("Step 3: Gemini AI query for settlement", () => {
    it("gemini.ts exists", () => {
      expect(geminiTs).not.toBeNull();
    });

    it("calls Gemini API", () => {
      if (!geminiTs) return;
      expect(geminiTs).toContain("generativelanguage.googleapis.com");
    });

    it("uses system prompt for fact-checking", () => {
      if (!geminiTs) return;
      expect(geminiTs).toContain("fact-checking");
    });

    it("expects JSON output with winningOptionIndex and confidence", () => {
      if (!geminiTs) return;
      expect(geminiTs).toContain("winningOptionIndex");
      expect(geminiTs).toContain("confidence");
    });

    it("supports -1 for INCONCLUSIVE outcome", () => {
      if (!geminiTs) return;
      expect(geminiTs).toContain("-1");
      expect(geminiTs).toContain("INCONCLUSIVE");
    });

    it("confidence is in basis points (0-10000)", () => {
      if (!geminiTs) return;
      expect(geminiTs).toContain("10000");
      expect(geminiTs).toContain("basis points");
    });

    it("builds user prompt with indexed options list", () => {
      if (!geminiTs) return;
      expect(geminiTs).toContain("optionsList");
    });

    it("uses Google Search grounding", () => {
      if (!geminiTs) return;
      expect(geminiTs).toContain("google_search");
    });

    it("uses consensus aggregation", () => {
      if (!geminiTs) return;
      expect(geminiTs).toContain("consensusIdenticalAggregation");
    });
  });

  // =========================================================================
  // STEP 4: On-chain settlement via CRE EVM Write
  // =========================================================================

  describe("Step 4: On-chain settlement report", () => {
    it("evm.ts exists", () => {
      expect(evmTs).not.toBeNull();
    });

    it("encodes report as ABI parameters", () => {
      if (!evmTs) return;
      expect(evmTs).toContain("encodeAbiParameters");
    });

    it("report includes marketId, winningOption, confidenceBps, responseId", () => {
      if (!evmTs) return;
      expect(evmTs).toContain("uint256 marketId");
      expect(evmTs).toContain("uint8 winningOption");
      expect(evmTs).toContain("uint16 confidenceBp");
      expect(evmTs).toContain("string responseId");
    });

    it("maps -1 to 255 for INCONCLUSIVE", () => {
      if (!evmTs) return;
      expect(evmTs).toContain("=== -1");
      expect(evmTs).toContain("255");
    });

    it("uses dynamic receiver (marketAddress from event)", () => {
      if (!evmTs) return;
      expect(evmTs).toContain("receiver: marketAddress");
    });

    it("uses CRE writeReport capability", () => {
      if (!evmTs) return;
      expect(evmTs).toContain("writeReport");
    });

    it("signs report with ECDSA + keccak256", () => {
      if (!evmTs) return;
      expect(evmTs).toContain("ecdsa");
      expect(evmTs).toContain("keccak256");
    });

    it("returns transaction hash", () => {
      if (!evmTs) return;
      expect(evmTs).toContain("txHash");
    });
  });

  // =========================================================================
  // STEP 5: Firestore audit trail
  // =========================================================================

  describe("Step 5: Firestore audit trail", () => {
    it("firebase.ts exists", () => {
      expect(firebaseTs).not.toBeNull();
    });

    it("writes to 'settlements' collection", () => {
      if (!firebaseTs) return;
      expect(firebaseTs).toContain("settlements");
    });

    it("stores question, options, geminiResponse, winningOptionIndex, txHash", () => {
      if (!firebaseTs) return;
      expect(firebaseTs).toContain("question");
      expect(firebaseTs).toContain("options");
      expect(firebaseTs).toContain("geminiResponse");
      expect(firebaseTs).toContain("winningOptionIndex");
      expect(firebaseTs).toContain("txHash");
    });

    it("uses anonymous Firebase auth", () => {
      if (!firebaseTs) return;
      expect(firebaseTs).toContain("signUp");
      expect(firebaseTs).toContain("returnSecureToken");
    });

    it("stores createdAt timestamp", () => {
      if (!firebaseTs) return;
      expect(firebaseTs).toContain("createdAt");
    });

    it("uses responseId as document ID", () => {
      if (!firebaseTs) return;
      expect(firebaseTs).toContain("documentId");
      expect(firebaseTs).toContain("responseId");
    });
  });

  // =========================================================================
  // STEP 6: Frontend reads settlement evidence
  // =========================================================================

  describe("Step 6: Frontend settlement evidence API", () => {
    it("settlement API route exists", () => {
      expect(settlementRoute).not.toBeNull();
    });

    it("reads from Firestore REST API", () => {
      if (!settlementRoute) return;
      expect(settlementRoute).toContain("firestore.googleapis.com");
    });

    it("reads from settlements collection", () => {
      if (!settlementRoute) return;
      expect(settlementRoute).toContain("settlements");
    });

    it("returns winningOptionIndex", () => {
      if (!settlementRoute) return;
      expect(settlementRoute).toContain("winningOptionIndex");
    });

    it("returns geminiResponse", () => {
      if (!settlementRoute) return;
      expect(settlementRoute).toContain("geminiResponse");
    });

    it("returns txHash", () => {
      if (!settlementRoute) return;
      expect(settlementRoute).toContain("txHash");
    });
  });

  // =========================================================================
  // DATA CONTRACT: MarketStatus enum consistency
  // =========================================================================

  describe("MarketStatus enum consistency", () => {
    it("contracts.ts defines Active=0, SettlementRequested=1, Settled=2, NeedsManual=3, Cancelled=4", () => {
      expect(contractsSource).toContain("Active = 0");
      expect(contractsSource).toContain("SettlementRequested = 1");
      expect(contractsSource).toContain("Settled = 2");
      expect(contractsSource).toContain("NeedsManual = 3");
      expect(contractsSource).toContain("Cancelled = 4");
    });

    it("cron route uses MarketStatus.Active to filter", () => {
      expect(cronSource).toContain("MarketStatus.Active");
    });

    it("market page uses all status values", () => {
      const pageSource = fs.readFileSync(
        path.join(FRONTEND_DIR, "app/market/[id]/page.tsx"),
        "utf-8"
      );
      expect(pageSource).toContain("MarketStatus.Active");
      expect(pageSource).toContain("MarketStatus.Settled");
      expect(pageSource).toContain("MarketStatus.SettlementRequested");
      expect(pageSource).toContain("MarketStatus.NeedsManual");
      expect(pageSource).toContain("MarketStatus.Cancelled");
    });
  });

  // =========================================================================
  // DATA CONTRACT: MongoDB status values
  // =========================================================================

  describe("MongoDB status value consistency", () => {
    it("cron route queries for status='active'", () => {
      expect(cronSource).toContain('status: "active"');
    });

    it("cron route updates to status='settlement_requested'", () => {
      expect(cronSource).toContain('status: "settlement_requested"');
    });

    it("cron route updates settlementStatus to 'requested'", () => {
      expect(cronSource).toContain('settlementStatus: "requested"');
    });

    it("poll model supports all status transitions", () => {
      const pollModel = fs.readFileSync(
        path.join(FRONTEND_DIR, "model/poll.model.ts"),
        "utf-8"
      );
      expect(pollModel).toContain('"active"');
      expect(pollModel).toContain('"settled"');
      expect(pollModel).toContain('"cancelled"');
      expect(pollModel).toContain('"settlement_requested"');
      expect(pollModel).toContain('"needs_manual"');
    });

    it("activity model supports settlement_requested action", () => {
      const activityModel = fs.readFileSync(
        path.join(FRONTEND_DIR, "model/activity.model.ts"),
        "utf-8"
      );
      expect(activityModel).toContain('"settlement_requested"');
    });
  });

  // =========================================================================
  // DATA CONTRACT: MARKET_ABI completeness for cron
  // =========================================================================

  describe("MARKET_ABI has required functions for cron", () => {
    it("has marketStatus() function", () => {
      expect(contractsSource).toContain(
        "function marketStatus() external view returns (uint8)"
      );
    });

    it("has marketId() function", () => {
      expect(contractsSource).toContain(
        "function marketId() external view returns (uint256)"
      );
    });

    it("has getMarketInfo() for full market data", () => {
      expect(contractsSource).toContain("function getMarketInfo()");
    });
  });

  // =========================================================================
  // DATA CONTRACT: Factory ABI completeness
  // =========================================================================

  describe("FACTORY_ABI has required functions", () => {
    it("has requestSettlement function", () => {
      expect(contractsSource).toContain(
        "function requestSettlement(uint256 _marketId) external"
      );
    });

    it("has SettlementRequested event with all params", () => {
      const eventMatch = contractsSource.match(
        /event SettlementRequested\([^)]+\)/
      );
      expect(eventMatch).toBeTruthy();
      expect(eventMatch![0]).toContain("marketId");
      expect(eventMatch![0]).toContain("marketAddress");
      expect(eventMatch![0]).toContain("question");
      expect(eventMatch![0]).toContain("options");
    });
  });

  // =========================================================================
  // CRE Workflow → Contract interface alignment
  // =========================================================================

  describe("CRE → Contract interface alignment", () => {
    it("CRE report data ABI matches contract's onReport expectations", () => {
      if (!evmTs) return;
      // The CRE encodes: (uint256 marketId, uint8 winningOption, uint16 confidenceBp, string responseId)
      expect(evmTs).toContain("uint256 marketId");
      expect(evmTs).toContain("uint8 winningOption");
      expect(evmTs).toContain("uint16 confidenceBp");
      expect(evmTs).toContain("string responseId");
    });

    it("CRE maps INCONCLUSIVE to 255 which Solidity checks for NeedsManual", () => {
      if (!evmTs) return;
      expect(evmTs).toContain("255");
      expect(evmTs).toContain("-1");
    });

    it("GeminiResponseSchema winningOptionIndex range (-1 to 3) covers all market options", () => {
      if (!typesTs) return;
      expect(typesTs).toContain("min(-1)");
      expect(typesTs).toContain("max(3)");
    });

    it("confidence range 0-10000 matches Solidity uint16 basis points", () => {
      if (!typesTs) return;
      expect(typesTs).toContain("max(10_000");
    });
  });

  // =========================================================================
  // Env vars: all required vars documented
  // =========================================================================

  describe("Environment variables documentation", () => {
    it(".env.example includes CRON_SECRET", () => {
      const envExample = fs.readFileSync(
        path.join(FRONTEND_DIR, "../.env.example"),
        "utf-8"
      );
      expect(envExample).toContain("CRON_SECRET");
    });

    it(".env.example includes SETTLEMENT_PRIVATE_KEY", () => {
      const envExample = fs.readFileSync(
        path.join(FRONTEND_DIR, "../.env.example"),
        "utf-8"
      );
      expect(envExample).toContain("SETTLEMENT_PRIVATE_KEY");
    });

    it("cron route reads both env vars", () => {
      expect(cronSource).toContain("CRON_SECRET");
      expect(cronSource).toContain("SETTLEMENT_PRIVATE_KEY");
    });
  });
});
