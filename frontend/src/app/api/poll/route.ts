import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import Poll from "@/model/poll.model";

export async function GET(req: NextRequest) {
  await connectDB();
  const { searchParams } = new URL(req.url);
  const category = searchParams.get("category");
  const status = searchParams.get("status");
  const creatorWalletAddress = searchParams.get("creatorWalletAddress");
  const sortBy = searchParams.get("sortBy") || "createdAt";
  const limit = parseInt(searchParams.get("limit") || "50");
  const page = parseInt(searchParams.get("page") || "1");

  const query: any = {};
  if (category) query.category = category;
  if (status) query.status = status;
  else query.status = { $ne: "cancelled" };
  if (creatorWalletAddress) query.creatorWalletAddress = creatorWalletAddress;

  const sortMap: Record<string, any> = {
    createdAt: { createdAt: -1 },
    totalVolume: { totalVolume: -1 },
    totalTrades: { totalTrades: -1 },
    pollEnd: { pollEnd: 1 },
  };

  const polls = await Poll.find(query)
    .sort(sortMap[sortBy] || { createdAt: -1 })
    .limit(limit)
    .skip((page - 1) * limit)
    .lean();

  return NextResponse.json(polls);
}

export async function POST(req: NextRequest) {
  await connectDB();
  const body = await req.json();
  const { question, category, image, options, contractAddress, creatorWalletAddress, pollEnd, resolutionCriteria, resolutionSource } = body;

  if (!question || question.length < 10) return NextResponse.json({ error: "Question must be at least 10 characters" }, { status: 400 });
  if (!category) return NextResponse.json({ error: "Category required" }, { status: 400 });
  if (!options || options.length < 2 || options.length > 4) return NextResponse.json({ error: "2-4 options required" }, { status: 400 });
  if (!contractAddress) return NextResponse.json({ error: "Contract address required" }, { status: 400 });
  if (!pollEnd) return NextResponse.json({ error: "End date required" }, { status: 400 });

  const poll = await Poll.create({
    question,
    category,
    image,
    options,
    contractAddress,
    creatorWalletAddress,
    pollEnd: new Date(pollEnd),
    resolutionCriteria,
    resolutionSource,
    status: "active",
    totalVolume: 0,
    totalTrades: 0,
  });

  return NextResponse.json(poll, { status: 201 });
}
