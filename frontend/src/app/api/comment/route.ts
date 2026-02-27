import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import Comment from "@/model/comment.model";

export async function GET(req: NextRequest) {
  await connectDB();
  const { searchParams } = new URL(req.url);
  const pollId = searchParams.get("pollId");
  const limit = parseInt(searchParams.get("limit") || "50");

  if (!pollId) return NextResponse.json({ error: "pollId required" }, { status: 400 });

  const comments = await Comment.find({ pollId, isDeleted: false, parentCommentId: null })
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();

  return NextResponse.json(comments);
}

export async function POST(req: NextRequest) {
  await connectDB();
  const { pollId, walletAddress, content, parentCommentId, userName } = await req.json();

  if (!pollId || !walletAddress || !content) {
    return NextResponse.json({ error: "pollId, walletAddress, and content required" }, { status: 400 });
  }
  if (content.length > 1000) {
    return NextResponse.json({ error: "Comment too long (max 1000)" }, { status: 400 });
  }

  const comment = await Comment.create({ pollId, walletAddress, content, parentCommentId, userName });
  return NextResponse.json(comment, { status: 201 });
}
