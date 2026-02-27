/**
 * Tests for market/[id]/page.tsx changes
 *
 * Since this is a "use client" React component with deep Privy/ethers/Next.js
 * dependencies, we test via source code analysis to verify:
 *   - "Request AI Settlement" button removed
 *   - handleRequestSettlement function removed
 *   - useFactory import removed
 *   - Passive "AI settlement will be triggered automatically" message added
 *   - Settlement in Progress banner preserved
 *   - Needs Manual banner preserved
 *   - Claim/refund banners preserved
 */

import { describe, it, expect, beforeAll } from "vitest";
import * as fs from "fs";
import * as path from "path";

const PAGE_FILE = path.resolve(
  __dirname,
  "../../app/market/[id]/page.tsx"
);

describe("MarketDetailPage — settlement button removal", () => {
  let source: string;

  beforeAll(() => {
    source = fs.readFileSync(PAGE_FILE, "utf-8");
  });

  // =========================================================================
  // REMOVED: Request AI Settlement button
  // =========================================================================

  describe("removed elements", () => {
    it("does not contain 'Request AI Settlement' button text", () => {
      expect(source).not.toContain("Request AI Settlement");
    });

    it("does not contain handleRequestSettlement function", () => {
      expect(source).not.toContain("handleRequestSettlement");
    });

    it("does not contain 'Requesting...' loading text for settlement", () => {
      expect(source).not.toContain('"Requesting..."');
    });

    it("does not import useFactory from useContracts", () => {
      expect(source).not.toContain("useFactory");
    });

    it("does not destructure requestSettlement", () => {
      expect(source).not.toContain("requestSettlement");
    });

    it('does not contain "Request AI-powered settlement" description', () => {
      expect(source).not.toContain("Request AI-powered settlement");
    });
  });

  // =========================================================================
  // ADDED: Passive settlement message
  // =========================================================================

  describe("passive settlement message", () => {
    it("contains 'AI settlement will be triggered automatically' text", () => {
      expect(source).toContain("AI settlement will be triggered automatically");
    });

    it("renders the passive message when isPastEnd && isActive", () => {
      // Check for the conditional rendering pattern
      expect(source).toContain("isPastEnd && isActive");
    });

    it("has a Settlement heading in the passive block", () => {
      // Find the block that contains the auto-settlement message
      const blockStart = source.indexOf("Settlement Info");
      if (blockStart === -1) {
        // Alternative: check for the heading text
        expect(source).toContain("Settlement");
      }
      expect(source).toContain("AI settlement will be triggered automatically");
    });
  });

  // =========================================================================
  // PRESERVED: Settlement in Progress banner
  // =========================================================================

  describe("preserved banners", () => {
    it("still has AI Settlement in Progress banner", () => {
      expect(source).toContain("AI Settlement in Progress");
    });

    it("still has isSettlementRequested conditional", () => {
      expect(source).toContain("isSettlementRequested");
    });

    it("still has CRE workflow description text", () => {
      expect(source).toContain("CRE workflow is querying Gemini AI");
    });

    it("still has Bot icon import from lucide-react", () => {
      expect(source).toContain("Bot");
    });

    it("still renders pulse animation for settlement spinner", () => {
      expect(source).toContain("animate-pulse");
    });
  });

  // =========================================================================
  // PRESERVED: Needs Manual banner
  // =========================================================================

  describe("preserved Needs Manual banner", () => {
    it("still has needsManual && isCreator conditional", () => {
      expect(source).toContain("needsManual && isCreator");
    });

    it("still has manual settlement UI text", () => {
      expect(source).toContain("AI settlement was inconclusive");
    });

    it("still has handleManualSettle function", () => {
      expect(source).toContain("handleManualSettle");
    });

    it("still has Settle Manually button", () => {
      expect(source).toContain("Settle Manually");
    });
  });

  // =========================================================================
  // PRESERVED: Claim & Refund banners
  // =========================================================================

  describe("preserved claim/refund banners", () => {
    it("still has claim winnings banner", () => {
      expect(source).toContain("Claim Winnings");
    });

    it("still has handleClaim function", () => {
      expect(source).toContain("handleClaim");
    });

    it("still has refund banner for cancelled markets", () => {
      expect(source).toContain("Claim Refund");
    });

    it("still has handleRefund function", () => {
      expect(source).toContain("handleRefund");
    });
  });

  // =========================================================================
  // PRESERVED: Trading panel & other features
  // =========================================================================

  describe("preserved trading and other features", () => {
    it("still has Buy Shares button", () => {
      expect(source).toContain("Buy Shares");
    });

    it("still has Sell Shares button", () => {
      expect(source).toContain("Sell Shares");
    });

    it("still has Cancel Market button", () => {
      expect(source).toContain("Cancel Market");
    });

    it("still has watchlist toggle", () => {
      expect(source).toContain("toggleWatchlist");
    });

    it("still has comments section", () => {
      expect(source).toContain("Add a comment");
    });
  });

  // =========================================================================
  // IMPORTS CLEANUP
  // =========================================================================

  describe("import cleanup", () => {
    it("imports useMarket from useContracts (but not useFactory)", () => {
      const importLine = source
        .split("\n")
        .find((l) => l.includes("from \"@/hooks/useContracts\""));
      expect(importLine).toBeDefined();
      expect(importLine).toContain("useMarket");
      expect(importLine).not.toContain("useFactory");
    });
  });
});
