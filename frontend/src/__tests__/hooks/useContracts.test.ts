/**
 * Tests for useContracts.ts changes
 *
 * Verifies that requestSettlement has been removed from:
 *   - The FactoryHook interface
 *   - The useFactory() return value
 *
 * Also ensures the remaining factory methods are still exported.
 */

import { describe, it, expect } from "vitest";
import * as fs from "fs";
import * as path from "path";

const CONTRACTS_FILE = path.resolve(
  __dirname,
  "../../hooks/useContracts.ts"
);

describe("useContracts.ts — requestSettlement removal", () => {
  let source: string;

  beforeAll(() => {
    source = fs.readFileSync(CONTRACTS_FILE, "utf-8");
  });

  // =========================================================================
  // requestSettlement REMOVED
  // =========================================================================

  describe("requestSettlement removal", () => {
    it("does not export requestSettlement in FactoryHook interface", () => {
      // Extract the FactoryHook interface block
      const interfaceMatch = source.match(
        /interface FactoryHook\s*\{([\s\S]*?)\}/
      );
      expect(interfaceMatch).toBeTruthy();
      const interfaceBody = interfaceMatch![1];
      expect(interfaceBody).not.toContain("requestSettlement");
    });

    it("does not return requestSettlement from useFactory()", () => {
      // Find the return statement in useFactory
      const returnMatch = source.match(
        /return\s*\{([^}]*)\};\s*\n\}/
      );
      expect(returnMatch).toBeTruthy();
      const returnBody = returnMatch![1];
      expect(returnBody).not.toContain("requestSettlement");
    });
  });

  // =========================================================================
  // REMAINING METHODS INTACT
  // =========================================================================

  describe("remaining factory methods still present", () => {
    it("still exports createMarket in FactoryHook", () => {
      const interfaceMatch = source.match(
        /interface FactoryHook\s*\{([\s\S]*?)\}/
      );
      expect(interfaceMatch![1]).toContain("createMarket");
    });

    it("still exports getAllMarkets in FactoryHook", () => {
      const interfaceMatch = source.match(
        /interface FactoryHook\s*\{([\s\S]*?)\}/
      );
      expect(interfaceMatch![1]).toContain("getAllMarkets");
    });

    it("still exports getActiveMarkets in FactoryHook", () => {
      const interfaceMatch = source.match(
        /interface FactoryHook\s*\{([\s\S]*?)\}/
      );
      expect(interfaceMatch![1]).toContain("getActiveMarkets");
    });

    it("returns createMarket from useFactory()", () => {
      expect(source).toContain("return { createMarket, getAllMarkets, getActiveMarkets }");
    });
  });

  // =========================================================================
  // useMarket UNCHANGED
  // =========================================================================

  describe("useMarket hook unchanged", () => {
    it("still exports buyShares", () => {
      expect(source).toContain("buyShares");
    });

    it("still exports sellShares", () => {
      expect(source).toContain("sellShares");
    });

    it("still exports claimWinnings", () => {
      expect(source).toContain("claimWinnings");
    });

    it("still exports claimRefund", () => {
      expect(source).toContain("claimRefund");
    });

    it("still exports cancelMarket", () => {
      expect(source).toContain("cancelMarket");
    });

    it("still exports settleMarketManually", () => {
      expect(source).toContain("settleMarketManually");
    });
  });

  // =========================================================================
  // useFactory function definition still contains the logic (just not exported)
  // =========================================================================

  describe("requestSettlement function body", () => {
    it("the requestSettlement callback still exists in the file (just not in return)", () => {
      // The implementation may still exist in the file body even though
      // it's not returned. This is fine per the plan.
      // Just verify it's not in the return statement.
      const lines = source.split("\n");
      const returnLine = lines.find((l) =>
        l.includes("return {") && l.includes("createMarket")
      );
      expect(returnLine).toBeDefined();
      expect(returnLine).not.toContain("requestSettlement");
    });
  });
});
