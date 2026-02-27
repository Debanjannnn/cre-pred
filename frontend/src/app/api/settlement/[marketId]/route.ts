import { NextRequest, NextResponse } from "next/server";

export async function GET(req: NextRequest, { params }: { params: Promise<{ marketId: string }> }) {
  const { marketId } = await params;

  // Fetch settlement evidence from Firestore via REST API
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  if (!projectId) {
    return NextResponse.json({ error: "Firebase not configured" }, { status: 500 });
  }

  try {
    // Query Firestore for settlement documents matching this market
    const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/settlements`;
    const res = await fetch(url);

    if (!res.ok) {
      return NextResponse.json({ error: "Failed to fetch from Firestore" }, { status: 502 });
    }

    const data = await res.json();
    const documents = data.documents || [];

    // Find document matching the market question or return all for this market
    const settlements = documents.map((doc: any) => ({
      id: doc.name?.split("/").pop(),
      question: doc.fields?.question?.stringValue,
      geminiResponse: doc.fields?.geminiResponse?.stringValue,
      winningOptionIndex: Number(doc.fields?.winningOptionIndex?.integerValue ?? -1),
      txHash: doc.fields?.txHash?.stringValue,
      confidence: Number(doc.fields?.confidence?.integerValue ?? 0),
      createdAt: Number(doc.fields?.createdAt?.integerValue ?? 0),
    }));

    return NextResponse.json({ marketId, settlements });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
