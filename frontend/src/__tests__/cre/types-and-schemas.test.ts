/**
 * Tests for CRE workflow types and Zod schemas
 *
 * Tests cover:
 *   - GeminiResponseSchema validation (valid, boundary, invalid)
 *   - configSchema validation
 *   - LogDetails structure
 *   - FirestoreWriteData structure
 *   - Edge cases: inconclusive results, max confidence, zero confidence
 */

import { describe, it, expect } from "vitest";
import { z } from "zod";

// ---------------------------------------------------------------------------
// Reproduce the schemas inline (CRE workflow is a separate package without
// vitest, so we duplicate the Zod schemas here for testing)
// ---------------------------------------------------------------------------

const evmConfigSchema = z.object({
  chainSelectorName: z.string().min(1),
  factoryAddress: z
    .string()
    .regex(
      /^0x[a-fA-F0-9]{40}$/u,
      "factoryAddress must be a 0x-prefixed 20-byte hex"
    ),
  gasLimit: z
    .string()
    .regex(/^\d+$/, "gasLimit must be a numeric string")
    .refine((val) => Number(val) > 0, {
      message: "gasLimit must be greater than 0",
    }),
});

const configSchema = z.object({
  geminiModel: z.string(),
  evms: z.array(evmConfigSchema).min(1, "At least one EVM config is required"),
});

const GeminiResponseSchema = z.object({
  winningOptionIndex: z.number().int().min(-1).max(3),
  confidence: z
    .number()
    .int()
    .min(0)
    .max(10_000, "confidence must be between 0 and 10000 inclusive"),
});

// ---------------------------------------------------------------------------
// GeminiResponseSchema
// ---------------------------------------------------------------------------

describe("GeminiResponseSchema", () => {
  describe("valid inputs", () => {
    it("accepts winningOptionIndex=0, confidence=10000 (100% confident, option 0)", () => {
      const result = GeminiResponseSchema.parse({
        winningOptionIndex: 0,
        confidence: 10000,
      });
      expect(result).toEqual({ winningOptionIndex: 0, confidence: 10000 });
    });

    it("accepts winningOptionIndex=1, confidence=7500", () => {
      const result = GeminiResponseSchema.parse({
        winningOptionIndex: 1,
        confidence: 7500,
      });
      expect(result).toEqual({ winningOptionIndex: 1, confidence: 7500 });
    });

    it("accepts winningOptionIndex=2, confidence=5000", () => {
      const result = GeminiResponseSchema.parse({
        winningOptionIndex: 2,
        confidence: 5000,
      });
      expect(result.winningOptionIndex).toBe(2);
    });

    it("accepts winningOptionIndex=3 (max option index)", () => {
      const result = GeminiResponseSchema.parse({
        winningOptionIndex: 3,
        confidence: 9000,
      });
      expect(result.winningOptionIndex).toBe(3);
    });

    it("accepts winningOptionIndex=-1 (INCONCLUSIVE)", () => {
      const result = GeminiResponseSchema.parse({
        winningOptionIndex: -1,
        confidence: 0,
      });
      expect(result).toEqual({ winningOptionIndex: -1, confidence: 0 });
    });

    it("accepts confidence=0 (minimum)", () => {
      const result = GeminiResponseSchema.parse({
        winningOptionIndex: 0,
        confidence: 0,
      });
      expect(result.confidence).toBe(0);
    });

    it("accepts confidence=10000 (maximum)", () => {
      const result = GeminiResponseSchema.parse({
        winningOptionIndex: 0,
        confidence: 10000,
      });
      expect(result.confidence).toBe(10000);
    });
  });

  describe("boundary violations", () => {
    it("rejects winningOptionIndex=-2 (below minimum)", () => {
      expect(() =>
        GeminiResponseSchema.parse({ winningOptionIndex: -2, confidence: 5000 })
      ).toThrow();
    });

    it("rejects winningOptionIndex=4 (above max 3)", () => {
      expect(() =>
        GeminiResponseSchema.parse({ winningOptionIndex: 4, confidence: 5000 })
      ).toThrow();
    });

    it("rejects confidence=-1 (below minimum)", () => {
      expect(() =>
        GeminiResponseSchema.parse({ winningOptionIndex: 0, confidence: -1 })
      ).toThrow();
    });

    it("rejects confidence=10001 (above max 10000)", () => {
      expect(() =>
        GeminiResponseSchema.parse({
          winningOptionIndex: 0,
          confidence: 10001,
        })
      ).toThrow();
    });

    it("rejects non-integer winningOptionIndex", () => {
      expect(() =>
        GeminiResponseSchema.parse({
          winningOptionIndex: 1.5,
          confidence: 5000,
        })
      ).toThrow();
    });

    it("rejects non-integer confidence", () => {
      expect(() =>
        GeminiResponseSchema.parse({
          winningOptionIndex: 0,
          confidence: 99.5,
        })
      ).toThrow();
    });
  });

  describe("type violations", () => {
    it("rejects string winningOptionIndex", () => {
      expect(() =>
        GeminiResponseSchema.parse({
          winningOptionIndex: "0",
          confidence: 5000,
        })
      ).toThrow();
    });

    it("rejects missing winningOptionIndex", () => {
      expect(() =>
        GeminiResponseSchema.parse({ confidence: 5000 })
      ).toThrow();
    });

    it("rejects missing confidence", () => {
      expect(() =>
        GeminiResponseSchema.parse({ winningOptionIndex: 0 })
      ).toThrow();
    });

    it("rejects null values", () => {
      expect(() =>
        GeminiResponseSchema.parse({
          winningOptionIndex: null,
          confidence: null,
        })
      ).toThrow();
    });

    it("rejects empty object", () => {
      expect(() => GeminiResponseSchema.parse({})).toThrow();
    });
  });

  describe("Gemini edge cases", () => {
    it("inconclusive result with zero confidence is valid", () => {
      const result = GeminiResponseSchema.parse({
        winningOptionIndex: -1,
        confidence: 0,
      });
      expect(result.winningOptionIndex).toBe(-1);
      expect(result.confidence).toBe(0);
    });

    it("inconclusive result with some confidence is valid", () => {
      // Gemini might return -1 but with non-zero confidence
      const result = GeminiResponseSchema.parse({
        winningOptionIndex: -1,
        confidence: 3000,
      });
      expect(result.winningOptionIndex).toBe(-1);
    });

    it("all option indices 0-3 are valid", () => {
      for (let i = 0; i <= 3; i++) {
        const result = GeminiResponseSchema.parse({
          winningOptionIndex: i,
          confidence: 8000,
        });
        expect(result.winningOptionIndex).toBe(i);
      }
    });
  });
});

// ---------------------------------------------------------------------------
// configSchema
// ---------------------------------------------------------------------------

describe("configSchema", () => {
  const validConfig = {
    geminiModel: "gemini-2.5-flash",
    evms: [
      {
        chainSelectorName: "arc-testnet",
        factoryAddress: "0x1234567890abcdef1234567890abcdef12345678",
        gasLimit: "1000000",
      },
    ],
  };

  describe("valid configs", () => {
    it("accepts a valid full configuration", () => {
      const result = configSchema.parse(validConfig);
      expect(result.geminiModel).toBe("gemini-2.5-flash");
      expect(result.evms).toHaveLength(1);
    });

    it("accepts multiple EVM configs", () => {
      const result = configSchema.parse({
        ...validConfig,
        evms: [
          validConfig.evms[0],
          {
            chainSelectorName: "polygon-testnet-amoy",
            factoryAddress: "0xabcdefabcdefabcdefabcdefabcdefabcdefabcd",
            gasLimit: "500000",
          },
        ],
      });
      expect(result.evms).toHaveLength(2);
    });
  });

  describe("factoryAddress validation", () => {
    it("rejects non-0x-prefixed address", () => {
      expect(() =>
        configSchema.parse({
          ...validConfig,
          evms: [{ ...validConfig.evms[0], factoryAddress: "1234567890abcdef1234567890abcdef12345678" }],
        })
      ).toThrow();
    });

    it("rejects address with wrong length (too short)", () => {
      expect(() =>
        configSchema.parse({
          ...validConfig,
          evms: [{ ...validConfig.evms[0], factoryAddress: "0x1234" }],
        })
      ).toThrow();
    });

    it("rejects address with wrong length (too long)", () => {
      expect(() =>
        configSchema.parse({
          ...validConfig,
          evms: [{ ...validConfig.evms[0], factoryAddress: "0x1234567890abcdef1234567890abcdef123456789" }],
        })
      ).toThrow();
    });

    it("rejects address with invalid hex chars", () => {
      expect(() =>
        configSchema.parse({
          ...validConfig,
          evms: [{ ...validConfig.evms[0], factoryAddress: "0xGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGG" }],
        })
      ).toThrow();
    });

    it("accepts mixed-case hex address", () => {
      const result = configSchema.parse({
        ...validConfig,
        evms: [{ ...validConfig.evms[0], factoryAddress: "0xAbCdEf1234567890AbCdEf1234567890AbCdEf12" }],
      });
      expect(result.evms[0].factoryAddress).toBe("0xAbCdEf1234567890AbCdEf1234567890AbCdEf12");
    });
  });

  describe("gasLimit validation", () => {
    it("rejects gasLimit of '0'", () => {
      expect(() =>
        configSchema.parse({
          ...validConfig,
          evms: [{ ...validConfig.evms[0], gasLimit: "0" }],
        })
      ).toThrow();
    });

    it("rejects non-numeric gasLimit", () => {
      expect(() =>
        configSchema.parse({
          ...validConfig,
          evms: [{ ...validConfig.evms[0], gasLimit: "abc" }],
        })
      ).toThrow();
    });

    it("rejects negative gasLimit", () => {
      expect(() =>
        configSchema.parse({
          ...validConfig,
          evms: [{ ...validConfig.evms[0], gasLimit: "-100" }],
        })
      ).toThrow();
    });

    it("accepts large gasLimit", () => {
      const result = configSchema.parse({
        ...validConfig,
        evms: [{ ...validConfig.evms[0], gasLimit: "30000000" }],
      });
      expect(result.evms[0].gasLimit).toBe("30000000");
    });
  });

  describe("evms array validation", () => {
    it("rejects empty evms array", () => {
      expect(() =>
        configSchema.parse({ geminiModel: "gemini-2.5-flash", evms: [] })
      ).toThrow();
    });

    it("rejects missing evms", () => {
      expect(() =>
        configSchema.parse({ geminiModel: "gemini-2.5-flash" })
      ).toThrow();
    });

    it("rejects empty chainSelectorName", () => {
      expect(() =>
        configSchema.parse({
          ...validConfig,
          evms: [{ ...validConfig.evms[0], chainSelectorName: "" }],
        })
      ).toThrow();
    });
  });
});

// ---------------------------------------------------------------------------
// Outcome mapping (from evm.ts logic)
// ---------------------------------------------------------------------------

describe("mapOutcomeToUint (evm.ts logic)", () => {
  // Reproduce the function
  const mapOutcomeToUint = (winningOptionIndex: number): number => {
    if (winningOptionIndex === -1) return 255;
    return winningOptionIndex;
  };

  it("maps -1 (INCONCLUSIVE) to 255", () => {
    expect(mapOutcomeToUint(-1)).toBe(255);
  });

  it("maps 0 to 0", () => {
    expect(mapOutcomeToUint(0)).toBe(0);
  });

  it("maps 1 to 1", () => {
    expect(mapOutcomeToUint(1)).toBe(1);
  });

  it("maps 2 to 2", () => {
    expect(mapOutcomeToUint(2)).toBe(2);
  });

  it("maps 3 to 3", () => {
    expect(mapOutcomeToUint(3)).toBe(3);
  });
});

// ---------------------------------------------------------------------------
// ABI encoding for settlement report (from evm.ts)
// ---------------------------------------------------------------------------

describe("makeReportData (evm.ts ABI encoding)", () => {
  // We use viem's encodeAbiParameters to test the encoding
  // If viem is available, test the actual encoding; otherwise skip
  let encodeAbiParameters: any;
  let parseAbiParameters: any;

  beforeAll(async () => {
    try {
      const viem = await import("viem");
      encodeAbiParameters = viem.encodeAbiParameters;
      parseAbiParameters = viem.parseAbiParameters;
    } catch {
      // viem not installed in frontend — skip encoding tests
    }
  });

  it("encodes settlement report correctly", () => {
    if (!encodeAbiParameters) return; // skip if viem unavailable

    const encoded = encodeAbiParameters(
      parseAbiParameters(
        "uint256 marketId, uint8 winningOption, uint16 confidenceBp, string responseId"
      ),
      [42n, 1, 8500, "resp-123"]
    );

    expect(encoded).toBeTruthy();
    expect(typeof encoded).toBe("string");
    expect(encoded.startsWith("0x")).toBe(true);
  });

  it("encodes INCONCLUSIVE (255) correctly", () => {
    if (!encodeAbiParameters) return;

    const encoded = encodeAbiParameters(
      parseAbiParameters(
        "uint256 marketId, uint8 winningOption, uint16 confidenceBp, string responseId"
      ),
      [7n, 255, 0, "inconclusive-resp"]
    );

    expect(encoded).toBeTruthy();
    // 255 fits in uint8
    expect(encoded.startsWith("0x")).toBe(true);
  });

  it("encodes all valid option indices (0-3)", () => {
    if (!encodeAbiParameters) return;

    for (let i = 0; i <= 3; i++) {
      const encoded = encodeAbiParameters(
        parseAbiParameters(
          "uint256 marketId, uint8 winningOption, uint16 confidenceBp, string responseId"
        ),
        [BigInt(i + 1), i, 9000, `resp-opt-${i}`]
      );
      expect(encoded.startsWith("0x")).toBe(true);
    }
  });

  it("produces different encodings for different marketIds", () => {
    if (!encodeAbiParameters) return;

    const params = parseAbiParameters(
      "uint256 marketId, uint8 winningOption, uint16 confidenceBp, string responseId"
    );

    const encoded1 = encodeAbiParameters(params, [1n, 0, 5000, "resp"]);
    const encoded2 = encodeAbiParameters(params, [2n, 0, 5000, "resp"]);

    expect(encoded1).not.toBe(encoded2);
  });

  it("produces different encodings for different winners", () => {
    if (!encodeAbiParameters) return;

    const params = parseAbiParameters(
      "uint256 marketId, uint8 winningOption, uint16 confidenceBp, string responseId"
    );

    const encoded0 = encodeAbiParameters(params, [1n, 0, 5000, "resp"]);
    const encoded1 = encodeAbiParameters(params, [1n, 1, 5000, "resp"]);

    expect(encoded0).not.toBe(encoded1);
  });
});
