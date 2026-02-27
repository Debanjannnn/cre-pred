import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import Watchlist from "@/model/watchlist.model";
import Poll from "@/model/poll.model";

export async function GET(req: NextRequest) {
  await connectDB();
  const { searchParams } = new URL(req.url);
  const walletAddress = searchParams.get("walletAddress");
  const pollId = searchParams.get("pollId");

  if (!walletAddress) return NextResponse.json({ error: "walletAddress required" }, { status: 400 });

  if (pollId) {
    const entry = await Watchlist.findOne({ walletAddress, pollId }).lean();
    return NextResponse.json({ isWatched: !!entry });
  }

  const entries = await Watchlist.find({ walletAddress }).sort({ createdAt: -1 }).lean();
  const pollIds = entries.map((e: any) => e.pollId);
  const polls = await Poll.find({ _id: { $in: pollIds } }).lean();
  const pollMap = new Map(polls.map((p: any) => [p._id.toString(), p]));

  const result = entries.map((e: any) => ({
    ...e,
    poll: pollMap.get(e.pollId) || null,
  }));

  return NextResponse.json(result);
}

export async function POST(req: NextRequest) {
  await connectDB();
  const { walletAddress, pollId } = await req.json();

  if (!walletAddress || !pollId) return NextResponse.json({ error: "walletAddress and pollId required" }, { status: 400 });

  try {
    const entry = await Watchlist.create({ walletAddress, pollId });
    return NextResponse.json(entry, { status: 201 });
  } catch (err: any) {
    if (err.code === 11000) return NextResponse.json({ error: "Already in watchlist" }, { status: 400 });
    throw err;
  }
}

export async function DELETE(req: NextRequest) {
  await connectDB();
  const { searchParams } = new URL(req.url);
  const walletAddress = searchParams.get("walletAddress");
  const pollId = searchParams.get("pollId");

  if (!walletAddress || !pollId) return NextResponse.json({ error: "walletAddress and pollId required" }, { status: 400 });

  await Watchlist.findOneAndDelete({ walletAddress, pollId });
  return NextResponse.json({ success: true });
}
