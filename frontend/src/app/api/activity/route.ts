import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import Activity from "@/model/activity.model";

export async function GET(req: NextRequest) {
  await connectDB();
  const { searchParams } = new URL(req.url);
  const pollId = searchParams.get("pollId");
  const walletAddress = searchParams.get("walletAddress");
  const limit = parseInt(searchParams.get("limit") || "50");

  const query: any = {};
  if (pollId) query.pollId = pollId;
  if (walletAddress) query.walletAddress = walletAddress;

  const activities = await Activity.find(query).sort({ createdAt: -1 }).limit(limit).lean();
  return NextResponse.json(activities);
}

export async function POST(req: NextRequest) {
  await connectDB();
  const body = await req.json();
  const { pollId, walletAddress, action, optionLabel, optionIndex, amount, txHash } = body;

  if (!pollId || !walletAddress || !action) {
    return NextResponse.json({ error: "pollId, walletAddress, and action required" }, { status: 400 });
  }

  const activity = await Activity.create({ pollId, walletAddress, action, optionLabel, optionIndex, amount, txHash });
  return NextResponse.json(activity, { status: 201 });
}
