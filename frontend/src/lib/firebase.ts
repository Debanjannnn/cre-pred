import { initializeApp, getApps } from "firebase/app";
import { getFirestore, doc, getDoc } from "firebase/firestore";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
};

const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];
const db = getFirestore(app);

export interface SettlementEvidence {
  question: string;
  geminiResponse: string;
  responseId: string;
  winningOptionIndex: number;
  options: string[];
  txHash: string;
  statusCode: number;
  createdAt: number;
}

export async function getSettlementEvidence(responseId: string): Promise<SettlementEvidence | null> {
  try {
    const docRef = doc(db, "settlements", responseId);
    const docSnap = await getDoc(docRef);

    if (!docSnap.exists()) return null;

    const data = docSnap.data();
    return {
      question: data.question?.stringValue || data.question || "",
      geminiResponse: data.geminiResponse?.stringValue || data.geminiResponse || "",
      responseId: data.responseId?.stringValue || data.responseId || "",
      winningOptionIndex: Number(data.winningOptionIndex?.integerValue ?? data.winningOptionIndex ?? -1),
      options: data.options?.arrayValue?.values?.map((v: any) => v.stringValue) || data.options || [],
      txHash: data.txHash?.stringValue || data.txHash || "",
      statusCode: Number(data.statusCode?.integerValue ?? data.statusCode ?? 0),
      createdAt: Number(data.createdAt?.integerValue ?? data.createdAt ?? 0),
    };
  } catch (err) {
    console.error("Error fetching settlement evidence:", err);
    return null;
  }
}

export { db };
