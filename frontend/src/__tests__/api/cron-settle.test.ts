/**
 * Comprehensive tests for GET /api/cron/settle
 *
 * Tests cover:
 *   - Authentication (CRON_SECRET validation)
 *   - Environment validation (SETTLEMENT_PRIVATE_KEY)
 *   - Empty result set (no expired polls)
 *   - On-chain status filtering (skip non-Active markets)
 *   - Successful settlement transaction flow
 *   - MongoDB updates after settlement
 *   - Activity logging after settlement
 *   - Transaction failure handling (per-poll error isolation)
 *   - Mixed batch (some succeed, some skip, some fail)
 *   - Wallet reuse across polls (nonce safety)
 *   - Sequential processing order
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// ---------------------------------------------------------------------------
// vi.hoisted() — declare mock fns BEFORE vi.mock (which is hoisted)
// ---------------------------------------------------------------------------

const {
  mockJsonFn,
  mockWalletCtor,
  mockWait,
  mockRequestSettlement,
  mockMarketStatus,
  mockMarketId,
  mockConnectDB,
  mockPollFind,
  mockPollFindByIdAndUpdate,
  mockActivityCreate,
  mockGetProvider,
  mockGetFactoryContract,
  mockGetMarketContract,
} = vi.hoisted(() => {
  const mockWait = vi.fn().mockResolvedValue({ status: 1 });
  const mockRequestSettlement = vi.fn().mockResolvedValue({ wait: mockWait });
  const mockMarketStatus = vi.fn();
  const mockMarketId = vi.fn();

  return {
    mockJsonFn: vi.fn((body: any, init?: any) => ({ body, status: init?.status ?? 200 })),
    mockWalletCtor: vi.fn().mockImplementation(function (this: any) { this.__wallet = true; }),
    mockWait,
    mockRequestSettlement,
    mockMarketStatus,
    mockMarketId,
    mockConnectDB: vi.fn().mockResolvedValue(undefined),
    mockPollFind: vi.fn(),
    mockPollFindByIdAndUpdate: vi.fn().mockResolvedValue({}),
    mockActivityCreate: vi.fn().mockResolvedValue({}),
    mockGetProvider: vi.fn().mockReturnValue({ __provider: true }),
    mockGetFactoryContract: vi.fn().mockReturnValue({ requestSettlement: mockRequestSettlement }),
    mockGetMarketContract: vi.fn().mockReturnValue({ marketStatus: mockMarketStatus, marketId: mockMarketId }),
  };
});

// ---------------------------------------------------------------------------
// Mock modules
// ---------------------------------------------------------------------------

vi.mock("next/server", () => ({
  NextRequest: class {
    headers: Map<string, string>;
    constructor(url: string, opts?: any) {
      this.headers = new Map(Object.entries(opts?.headers ?? {}));
    }
    get(name: string) { return this.headers.get(name); }
  },
  NextResponse: { json: mockJsonFn },
}));

vi.mock("ethers", () => ({
  ethers: {
    Wallet: mockWalletCtor,
    JsonRpcProvider: vi.fn(),
  },
}));

vi.mock("@/lib/db", () => ({ connectDB: mockConnectDB }));

vi.mock("@/model/poll.model", () => ({
  default: { find: mockPollFind, findByIdAndUpdate: mockPollFindByIdAndUpdate },
}));

vi.mock("@/model/activity.model", () => ({
  default: { create: mockActivityCreate },
}));

vi.mock("@/lib/contracts", () => ({
  getProvider: mockGetProvider,
  getFactoryContract: mockGetFactoryContract,
  getMarketContract: mockGetMarketContract,
  MarketStatus: { Active: 0, SettlementRequested: 1, Settled: 2, NeedsManual: 3, Cancelled: 4 },
}));

// ---------------------------------------------------------------------------
// Import the route handler AFTER mocks
// ---------------------------------------------------------------------------
import { GET } from "@/app/api/cron/settle/route";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeRequest(headers: Record<string, string> = {}) {
  return {
    headers: { get: (name: string) => headers[name] ?? null },
  } as any;
}

function makePoll(overrides: Record<string, any> = {}) {
  return {
    _id: overrides._id ?? "poll_abc123",
    contractAddress: overrides.contractAddress ?? "0x1234567890abcdef1234567890abcdef12345678",
    status: "active",
    pollEnd: new Date(Date.now() - 60_000),
    question: "Test question?",
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("GET /api/cron/settle", () => {
  const ORIGINAL_ENV = process.env;

  beforeEach(() => {
    vi.clearAllMocks();
    // Restore default resolved values after clearAllMocks wipes them
    mockWait.mockResolvedValue({ status: 1 });
    mockRequestSettlement.mockResolvedValue({ wait: mockWait });
    mockConnectDB.mockResolvedValue(undefined);
    mockPollFindByIdAndUpdate.mockResolvedValue({});
    mockActivityCreate.mockResolvedValue({});
    mockGetProvider.mockReturnValue({ __provider: true });
    mockGetFactoryContract.mockReturnValue({ requestSettlement: mockRequestSettlement });
    mockGetMarketContract.mockReturnValue({ marketStatus: mockMarketStatus, marketId: mockMarketId });
    mockWalletCtor.mockImplementation(function (this: any) { this.__wallet = true; });

    process.env = {
      ...ORIGINAL_ENV,
      CRON_SECRET: "test-secret-123",
      SETTLEMENT_PRIVATE_KEY: "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80",
    };
  });

  afterEach(() => {
    process.env = ORIGINAL_ENV;
  });

  // =========================================================================
  // AUTHENTICATION
  // =========================================================================

  describe("Authentication", () => {
    it("returns 401 when x-cron-secret header is missing", async () => {
      await GET(makeRequest({}));
      expect(mockJsonFn).toHaveBeenCalledWith({ error: "Unauthorized" }, { status: 401 });
    });

    it("returns 401 when x-cron-secret header has wrong value", async () => {
      await GET(makeRequest({ "x-cron-secret": "wrong-secret" }));
      expect(mockJsonFn).toHaveBeenCalledWith({ error: "Unauthorized" }, { status: 401 });
    });

    it("returns 401 when x-cron-secret is empty string", async () => {
      await GET(makeRequest({ "x-cron-secret": "" }));
      expect(mockJsonFn).toHaveBeenCalledWith({ error: "Unauthorized" }, { status: 401 });
    });

    it("proceeds when x-cron-secret matches CRON_SECRET env var", async () => {
      mockPollFind.mockResolvedValue([]);
      await GET(makeRequest({ "x-cron-secret": "test-secret-123" }));
      expect(mockJsonFn).not.toHaveBeenCalledWith({ error: "Unauthorized" }, { status: 401 });
    });

    it("does not call connectDB when unauthenticated", async () => {
      await GET(makeRequest({}));
      expect(mockConnectDB).not.toHaveBeenCalled();
    });
  });

  // =========================================================================
  // ENVIRONMENT VALIDATION
  // =========================================================================

  describe("Environment validation", () => {
    it("returns 500 when SETTLEMENT_PRIVATE_KEY is not set", async () => {
      delete process.env.SETTLEMENT_PRIVATE_KEY;
      await GET(makeRequest({ "x-cron-secret": "test-secret-123" }));
      expect(mockJsonFn).toHaveBeenCalledWith(
        { error: "SETTLEMENT_PRIVATE_KEY not configured" },
        { status: 500 }
      );
    });

    it("returns 500 when SETTLEMENT_PRIVATE_KEY is empty", async () => {
      process.env.SETTLEMENT_PRIVATE_KEY = "";
      await GET(makeRequest({ "x-cron-secret": "test-secret-123" }));
      expect(mockJsonFn).toHaveBeenCalledWith(
        { error: "SETTLEMENT_PRIVATE_KEY not configured" },
        { status: 500 }
      );
    });
  });

  // =========================================================================
  // DATABASE CONNECTION
  // =========================================================================

  describe("Database connection", () => {
    it("calls connectDB before querying polls", async () => {
      mockPollFind.mockResolvedValue([]);
      await GET(makeRequest({ "x-cron-secret": "test-secret-123" }));
      expect(mockConnectDB).toHaveBeenCalledOnce();
    });
  });

  // =========================================================================
  // EMPTY RESULT SET
  // =========================================================================

  describe("No expired polls", () => {
    it("returns message with zero counts when no polls match", async () => {
      mockPollFind.mockResolvedValue([]);
      await GET(makeRequest({ "x-cron-secret": "test-secret-123" }));
      expect(mockJsonFn).toHaveBeenCalledWith({
        processed: 0, skipped: 0, errors: [],
        message: "No expired polls found",
      });
    });

    it("queries for active polls with pollEnd in the past", async () => {
      mockPollFind.mockResolvedValue([]);
      await GET(makeRequest({ "x-cron-secret": "test-secret-123" }));
      expect(mockPollFind).toHaveBeenCalledWith({
        status: "active",
        pollEnd: { $lt: expect.any(Date) },
      });
    });

    it("does not create a wallet when no polls found", async () => {
      mockPollFind.mockResolvedValue([]);
      await GET(makeRequest({ "x-cron-secret": "test-secret-123" }));
      expect(mockWalletCtor).not.toHaveBeenCalled();
    });
  });

  // =========================================================================
  // ON-CHAIN STATUS FILTERING
  // =========================================================================

  describe("On-chain status filtering", () => {
    it("skips poll when on-chain status is SettlementRequested (1)", async () => {
      mockPollFind.mockResolvedValue([makePoll()]);
      mockMarketStatus.mockResolvedValue(1n);
      await GET(makeRequest({ "x-cron-secret": "test-secret-123" }));
      expect(mockRequestSettlement).not.toHaveBeenCalled();
      expect(mockJsonFn).toHaveBeenCalledWith(expect.objectContaining({ skipped: 1, processed: 0 }));
    });

    it("skips poll when on-chain status is Settled (2)", async () => {
      mockPollFind.mockResolvedValue([makePoll()]);
      mockMarketStatus.mockResolvedValue(2n);
      await GET(makeRequest({ "x-cron-secret": "test-secret-123" }));
      expect(mockRequestSettlement).not.toHaveBeenCalled();
      expect(mockJsonFn).toHaveBeenCalledWith(expect.objectContaining({ skipped: 1, processed: 0 }));
    });

    it("skips poll when on-chain status is NeedsManual (3)", async () => {
      mockPollFind.mockResolvedValue([makePoll()]);
      mockMarketStatus.mockResolvedValue(3n);
      await GET(makeRequest({ "x-cron-secret": "test-secret-123" }));
      expect(mockRequestSettlement).not.toHaveBeenCalled();
      expect(mockJsonFn).toHaveBeenCalledWith(expect.objectContaining({ skipped: 1 }));
    });

    it("skips poll when on-chain status is Cancelled (4)", async () => {
      mockPollFind.mockResolvedValue([makePoll()]);
      mockMarketStatus.mockResolvedValue(4n);
      await GET(makeRequest({ "x-cron-secret": "test-secret-123" }));
      expect(mockRequestSettlement).not.toHaveBeenCalled();
      expect(mockJsonFn).toHaveBeenCalledWith(expect.objectContaining({ skipped: 1 }));
    });

    it("processes poll when on-chain status is Active (0)", async () => {
      mockPollFind.mockResolvedValue([makePoll()]);
      mockMarketStatus.mockResolvedValue(0n);
      mockMarketId.mockResolvedValue(42n);
      await GET(makeRequest({ "x-cron-secret": "test-secret-123" }));
      expect(mockRequestSettlement).toHaveBeenCalledWith(42);
      expect(mockJsonFn).toHaveBeenCalledWith(expect.objectContaining({ processed: 1 }));
    });
  });

  // =========================================================================
  // SUCCESSFUL SETTLEMENT FLOW
  // =========================================================================

  describe("Successful settlement", () => {
    beforeEach(() => {
      mockMarketStatus.mockResolvedValue(0n);
      mockMarketId.mockResolvedValue(7n);
    });

    it("calls getMarketContract with the poll contractAddress", async () => {
      const poll = makePoll({ contractAddress: "0xABCD" });
      mockPollFind.mockResolvedValue([poll]);
      await GET(makeRequest({ "x-cron-secret": "test-secret-123" }));
      expect(mockGetMarketContract).toHaveBeenCalledWith("0xABCD");
    });

    it("reads marketId from on-chain contract", async () => {
      mockPollFind.mockResolvedValue([makePoll()]);
      await GET(makeRequest({ "x-cron-secret": "test-secret-123" }));
      expect(mockMarketId).toHaveBeenCalled();
    });

    it("calls factory.requestSettlement with the on-chain marketId", async () => {
      mockMarketId.mockResolvedValue(99n);
      mockPollFind.mockResolvedValue([makePoll()]);
      await GET(makeRequest({ "x-cron-secret": "test-secret-123" }));
      expect(mockRequestSettlement).toHaveBeenCalledWith(99);
    });

    it("waits for transaction confirmation", async () => {
      mockPollFind.mockResolvedValue([makePoll()]);
      await GET(makeRequest({ "x-cron-secret": "test-secret-123" }));
      expect(mockWait).toHaveBeenCalledOnce();
    });

    it("updates poll status in MongoDB after successful tx", async () => {
      mockPollFind.mockResolvedValue([makePoll({ _id: "poll_xyz" })]);
      await GET(makeRequest({ "x-cron-secret": "test-secret-123" }));
      expect(mockPollFindByIdAndUpdate).toHaveBeenCalledWith("poll_xyz", {
        status: "settlement_requested",
        settlementStatus: "requested",
      });
    });

    it("creates activity log with walletAddress=system", async () => {
      mockPollFind.mockResolvedValue([makePoll({ _id: "poll_789" })]);
      await GET(makeRequest({ "x-cron-secret": "test-secret-123" }));
      expect(mockActivityCreate).toHaveBeenCalledWith({
        pollId: "poll_789",
        walletAddress: "system",
        action: "settlement_requested",
      });
    });

    it("returns processed count of 1 for single successful poll", async () => {
      mockPollFind.mockResolvedValue([makePoll()]);
      await GET(makeRequest({ "x-cron-secret": "test-secret-123" }));
      expect(mockJsonFn).toHaveBeenCalledWith({ processed: 1, skipped: 0, errors: [] });
    });
  });

  // =========================================================================
  // WALLET & PROVIDER SETUP
  // =========================================================================

  describe("Wallet setup", () => {
    beforeEach(() => {
      mockMarketStatus.mockResolvedValue(0n);
      mockMarketId.mockResolvedValue(1n);
    });

    it("creates ethers.Wallet with SETTLEMENT_PRIVATE_KEY and provider", async () => {
      mockPollFind.mockResolvedValue([makePoll()]);
      await GET(makeRequest({ "x-cron-secret": "test-secret-123" }));
      expect(mockWalletCtor).toHaveBeenCalledWith(
        process.env.SETTLEMENT_PRIVATE_KEY,
        expect.anything()
      );
    });

    it("passes wallet to getFactoryContract", async () => {
      mockPollFind.mockResolvedValue([makePoll()]);
      await GET(makeRequest({ "x-cron-secret": "test-secret-123" }));
      expect(mockGetFactoryContract).toHaveBeenCalledWith(expect.anything());
    });

    it("creates only one wallet instance for multiple polls", async () => {
      mockPollFind.mockResolvedValue([makePoll({ _id: "a" }), makePoll({ _id: "b" }), makePoll({ _id: "c" })]);
      await GET(makeRequest({ "x-cron-secret": "test-secret-123" }));
      expect(mockWalletCtor).toHaveBeenCalledTimes(1);
    });
  });

  // =========================================================================
  // ERROR HANDLING & ISOLATION
  // =========================================================================

  describe("Error handling", () => {
    it("catches per-poll errors and continues processing", async () => {
      mockPollFind.mockResolvedValue([makePoll({ _id: "fail_poll" }), makePoll({ _id: "ok_poll" })]);
      mockMarketStatus
        .mockRejectedValueOnce(new Error("RPC timeout"))
        .mockResolvedValueOnce(0n);
      mockMarketId.mockResolvedValue(1n);
      await GET(makeRequest({ "x-cron-secret": "test-secret-123" }));
      expect(mockJsonFn).toHaveBeenCalledWith({
        processed: 1, skipped: 0,
        errors: ["Poll fail_poll: RPC timeout"],
      });
    });

    it("captures transaction revert errors", async () => {
      mockPollFind.mockResolvedValue([makePoll({ _id: "revert_poll" })]);
      mockMarketStatus.mockResolvedValue(0n);
      mockMarketId.mockResolvedValue(5n);
      mockRequestSettlement.mockRejectedValueOnce(new Error("execution reverted: Not authorized"));
      await GET(makeRequest({ "x-cron-secret": "test-secret-123" }));
      expect(mockJsonFn).toHaveBeenCalledWith({
        processed: 0, skipped: 0,
        errors: ["Poll revert_poll: execution reverted: Not authorized"],
      });
    });

    it("captures tx.wait() failure", async () => {
      mockPollFind.mockResolvedValue([makePoll({ _id: "wait_fail" })]);
      mockMarketStatus.mockResolvedValue(0n);
      mockMarketId.mockResolvedValue(5n);
      mockWait.mockRejectedValueOnce(new Error("transaction failed"));
      await GET(makeRequest({ "x-cron-secret": "test-secret-123" }));
      expect(mockJsonFn).toHaveBeenCalledWith({
        processed: 0, skipped: 0,
        errors: ["Poll wait_fail: transaction failed"],
      });
    });

    it("does not update MongoDB when transaction fails", async () => {
      mockPollFind.mockResolvedValue([makePoll()]);
      mockMarketStatus.mockResolvedValue(0n);
      mockMarketId.mockResolvedValue(1n);
      mockRequestSettlement.mockRejectedValueOnce(new Error("gas too low"));
      await GET(makeRequest({ "x-cron-secret": "test-secret-123" }));
      expect(mockPollFindByIdAndUpdate).not.toHaveBeenCalled();
      expect(mockActivityCreate).not.toHaveBeenCalled();
    });

    it("handles error without message property", async () => {
      mockPollFind.mockResolvedValue([makePoll({ _id: "no_msg" })]);
      mockMarketStatus.mockRejectedValueOnce("string error");
      await GET(makeRequest({ "x-cron-secret": "test-secret-123" }));
      expect(mockJsonFn).toHaveBeenCalledWith(
        expect.objectContaining({ errors: ["Poll no_msg: Unknown error"] })
      );
    });
  });

  // =========================================================================
  // MIXED BATCH PROCESSING
  // =========================================================================

  describe("Mixed batch processing", () => {
    it("handles mix of processed, skipped, and errored polls", async () => {
      const polls = [
        makePoll({ _id: "p1", contractAddress: "0xA1" }),
        makePoll({ _id: "p2", contractAddress: "0xA2" }),
        makePoll({ _id: "p3", contractAddress: "0xA3" }),
        makePoll({ _id: "p4", contractAddress: "0xA4" }),
        makePoll({ _id: "p5", contractAddress: "0xA5" }),
      ];
      mockPollFind.mockResolvedValue(polls);

      mockMarketStatus
        .mockResolvedValueOnce(0n)  // p1 Active
        .mockResolvedValueOnce(2n)  // p2 Settled
        .mockResolvedValueOnce(0n)  // p3 Active
        .mockResolvedValueOnce(0n)  // p4 Active
        .mockResolvedValueOnce(4n); // p5 Cancelled

      mockMarketId
        .mockResolvedValueOnce(1n)
        .mockResolvedValueOnce(3n)
        .mockResolvedValueOnce(4n);

      const waitOk = vi.fn().mockResolvedValue({ status: 1 });
      const waitFail = vi.fn().mockRejectedValue(new Error("out of gas"));

      mockRequestSettlement
        .mockResolvedValueOnce({ wait: waitOk })
        .mockResolvedValueOnce({ wait: waitFail })
        .mockResolvedValueOnce({ wait: waitOk });

      await GET(makeRequest({ "x-cron-secret": "test-secret-123" }));

      expect(mockJsonFn).toHaveBeenCalledWith({
        processed: 2, skipped: 2,
        errors: ["Poll p3: out of gas"],
      });
      expect(mockPollFindByIdAndUpdate).toHaveBeenCalledTimes(2);
      expect(mockActivityCreate).toHaveBeenCalledTimes(2);
    });

    it("processes polls sequentially (not in parallel)", async () => {
      const executionOrder: string[] = [];

      mockPollFind.mockResolvedValue([makePoll({ _id: "seq1" }), makePoll({ _id: "seq2" })]);

      mockMarketStatus.mockImplementation(async () => {
        executionOrder.push("status");
        return 0n;
      });
      mockMarketId.mockImplementation(async () => {
        executionOrder.push("marketId");
        return 1n;
      });
      mockRequestSettlement.mockImplementation(async () => {
        executionOrder.push("settle");
        return { wait: vi.fn().mockImplementation(async () => { executionOrder.push("wait"); return { status: 1 }; }) };
      });
      mockPollFindByIdAndUpdate.mockImplementation(async () => {
        executionOrder.push("dbUpdate");
      });
      mockActivityCreate.mockImplementation(async () => {
        executionOrder.push("activity");
      });

      await GET(makeRequest({ "x-cron-secret": "test-secret-123" }));

      // Each poll should fully complete before the next starts
      expect(executionOrder).toEqual([
        "status", "marketId", "settle", "wait", "dbUpdate", "activity",
        "status", "marketId", "settle", "wait", "dbUpdate", "activity",
      ]);
    });
  });

  // =========================================================================
  // EDGE CASES
  // =========================================================================

  describe("Edge cases", () => {
    it("handles poll._id as ObjectId-like object with toString()", async () => {
      const objectId = { toString: () => "65a1b2c3d4e5f6a7b8c9d0e1" };
      mockPollFind.mockResolvedValue([makePoll({ _id: objectId })]);
      mockMarketStatus.mockResolvedValue(0n);
      mockMarketId.mockResolvedValue(1n);
      await GET(makeRequest({ "x-cron-secret": "test-secret-123" }));
      expect(mockActivityCreate).toHaveBeenCalledWith(
        expect.objectContaining({ pollId: "65a1b2c3d4e5f6a7b8c9d0e1" })
      );
    });

    it("handles large marketId values", async () => {
      mockPollFind.mockResolvedValue([makePoll()]);
      mockMarketStatus.mockResolvedValue(0n);
      mockMarketId.mockResolvedValue(999999n);
      await GET(makeRequest({ "x-cron-secret": "test-secret-123" }));
      expect(mockRequestSettlement).toHaveBeenCalledWith(999999);
    });
  });
});
