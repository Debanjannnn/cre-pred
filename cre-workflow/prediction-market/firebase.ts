// firebase.ts
// Firebase/Firestore integration for storing multi-option settlement results.

import { cre, ok, type Runtime, type HTTPSendRequester, consensusIdenticalAggregation } from "@chainlink/cre-sdk";
import type {
  Config,
  FirestoreWriteData,
  FirestoreWriteResponse,
  SignupNewUserResponse,
  GeminiResponse,
  LLMResult,
} from "./types";

/**
 * Writes settlement data to Firestore for audit trail and frontend display.
 * Includes options array and winningOptionIndex for multi-option markets.
 */
export function writeToFirestore(
  runtime: Runtime<Config>,
  question: string,
  options: string[],
  parsedResult: LLMResult,
  response: GeminiResponse,
  txHash: string
): FirestoreWriteResponse {
  const firestoreApiKey = runtime.getSecret({ id: "FIREBASE_API_KEY" }).result();
  const firestoreProjectId = runtime.getSecret({ id: "FIREBASE_PROJECT_ID" }).result();

  const httpClient = new cre.capabilities.HTTPClient();

  // Obtain Firebase ID token via anonymous auth
  const tokenResult: SignupNewUserResponse = httpClient
    .sendRequest(
      runtime,
      postFirebaseIdToken(firestoreApiKey.value),
      consensusIdenticalAggregation<SignupNewUserResponse>()
    )(runtime.config)
    .result();

  // Write to Firestore
  const writeResult: FirestoreWriteResponse = httpClient
    .sendRequest(
      runtime,
      postFirestoreWrite(tokenResult.idToken, firestoreProjectId.value, question, options, parsedResult, response, txHash),
      consensusIdenticalAggregation<FirestoreWriteResponse>()
    )(runtime.config)
    .result();

  return writeResult;
}

const postFirebaseIdToken =
  (firebaseApiKey: string) =>
  (sendRequester: HTTPSendRequester, config: Config): SignupNewUserResponse => {
    const dataToSend = { returnSecureToken: true };
    const bodyBytes = new TextEncoder().encode(JSON.stringify(dataToSend));
    const body = Buffer.from(bodyBytes).toString("base64");

    const req = {
      url: `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${firebaseApiKey}`,
      method: "POST" as const,
      body: body,
      headers: { "Content-Type": "application/json" },
      cacheSettings: { readFromCache: true, maxAgeMs: 60_000 },
    };

    const resp = sendRequester.sendRequest(req).result();
    if (!ok(resp)) throw new Error(`HTTP request failed with status: ${resp.statusCode}`);

    const bodyText = new TextDecoder().decode(resp.body);
    return JSON.parse(bodyText) as SignupNewUserResponse;
  };

const postFirestoreWrite =
  (
    idToken: string,
    projectId: string,
    question: string,
    options: string[],
    parsedResult: LLMResult,
    response: GeminiResponse,
    txHash: string
  ) =>
  (sendRequester: HTTPSendRequester, config: Config): FirestoreWriteResponse => {
    const dataToSend: FirestoreWriteData = {
      fields: {
        statusCode: { integerValue: response.statusCode },
        question: { stringValue: question },
        options: {
          arrayValue: {
            values: options.map(opt => ({ stringValue: opt })),
          },
        },
        geminiResponse: { stringValue: response.geminiResponse },
        winningOptionIndex: { integerValue: parsedResult.winningOptionIndex },
        responseId: { stringValue: response.responseId },
        rawJsonString: { stringValue: response.rawJsonString },
        txHash: { stringValue: txHash },
        createdAt: { integerValue: Date.now() },
      },
    };

    const bodyBytes = new TextEncoder().encode(JSON.stringify(dataToSend));
    const body = Buffer.from(bodyBytes).toString("base64");

    const req = {
      url: `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/settlements/?documentId=${response.responseId}`,
      method: "POST" as const,
      body: body,
      headers: {
        Authorization: `Bearer ${idToken}`,
        "Content-Type": "application/json",
      },
      cacheSettings: { readFromCache: true, maxAgeMs: 60_000 },
    };

    const resp = sendRequester.sendRequest(req).result();
    if (!ok(resp)) throw new Error(`HTTP request failed with status: ${resp.statusCode}`);

    const bodyText = new TextDecoder().decode(resp.body);
    return JSON.parse(bodyText) as FirestoreWriteResponse;
  };
