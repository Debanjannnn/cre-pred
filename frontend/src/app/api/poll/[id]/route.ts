import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import Poll from "@/model/poll.model";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  await connectDB();
  const { id } = await params;
  const poll = await Poll.findById(id).lean();
  if (!poll) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(poll);
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  await connectDB();
  const { id } = await params;
  const body = await req.json();

  const allowedFields = ["status", "totalVolume", "totalTrades", "winningOptionIndices", "settlementStatus"];
  const update: any = {};
  for (const key of allowedFields) {
    if (body[key] !== undefined) update[key] = body[key];
  }

  const poll = await Poll.findByIdAndUpdate(id, update, { new: true }).lean();
  if (!poll) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(poll);
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  await connectDB();
  const { id } = await params;
  await Poll.findByIdAndDelete(id);
  return NextResponse.json({ success: true });
}
