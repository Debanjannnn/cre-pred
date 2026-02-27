// types.ts
// Type definitions and schemas for the multi-option prediction market CRE workflow.

import { z } from "zod";

/*********************************
 * Configuration Schemas
 *********************************/

const evmConfigSchema = z.object({
  chainSelectorName: z.string().min(1),
  factoryAddress: z.string().regex(/^0x[a-fA-F0-9]{40}$/u, "factoryAddress must be a 0x-prefixed 20-byte hex"),
  gasLimit: z
    .string()
    .regex(/^\d+$/, "gasLimit must be a numeric string")
    .refine(val => Number(val) > 0, { message: "gasLimit must be greater than 0" }),
});

export const configSchema = z.object({
  geminiModel: z.string(),
  evms: z.array(evmConfigSchema).min(1, "At least one EVM config is required"),
});

export type Config = z.infer<typeof configSchema>;

/*********************************
 * Gemini API Types
 *********************************/

export type GeminiResponse = {
  statusCode: number;
  geminiResponse: string;
  responseId: string;
  rawJsonString: string;
};

/**
 * Multi-option Gemini response schema.
 * winningOptionIndex: 0-3 for specific option, -1 for INCONCLUSIVE
 */
export const GeminiResponseSchema = z.object({
  winningOptionIndex: z.number().int().min(-1).max(3),
  confidence: z.number().int().min(0).max(10_000, "confidence must be between 0 and 10000 inclusive"),
});

export type LLMResult = z.infer<typeof GeminiResponseSchema>;

export interface GeminiData {
  system_instruction: {
    parts: { text: string }[];
  };
  tools: any[];
  contents: {
    parts: { text: string }[];
  }[];
}

export interface GeminiApiResponse {
  candidates: {
    content: {
      parts: { text: string }[];
    };
  }[];
  responseId: string;
}

/**
 * Market details from the SettlementRequested event.
 * Now includes marketAddress and options array for multi-option support.
 */
export interface LogDetails {
  marketId: string;
  marketAddress: string;
  question: string;
  options: string[];
}

/*********************************
 * Firestore Types
 *********************************/

export interface FirestoreWriteData {
  fields: {
    statusCode: { integerValue: number | string };
    question: { stringValue: string };
    options: { arrayValue: { values: { stringValue: string }[] } };
    geminiResponse: { stringValue: string };
    winningOptionIndex: { integerValue: number };
    responseId: { stringValue: string };
    rawJsonString: { stringValue: string };
    txHash: { stringValue: string };
    createdAt: { integerValue: number };
  };
}

export interface FirestoreWriteResponse {
  name: string;
  fields: {
    responseId: { stringValue: string };
    statusCode: { integerValue: string };
    rawJsonString: { stringValue: string };
    geminiResponse: { stringValue: string };
  };
  createTime: string;
  updateTime: string;
}

export interface SignupNewUserResponse {
  kind: string;
  idToken: string;
  refreshToken: string;
  expiresIn: string;
  localId: string;
}
