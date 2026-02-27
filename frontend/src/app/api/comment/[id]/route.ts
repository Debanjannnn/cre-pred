import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import Comment from "@/model/comment.model";

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  await connectDB();
  const { id } = await params;
  const { action, walletAddress } = await req.json();

  if (action === "like") {
    await Comment.findByIdAndUpdate(id, { $addToSet: { likes: walletAddress } });
  } else if (action === "unlike") {
    await Comment.findByIdAndUpdate(id, { $pull: { likes: walletAddress } });
  }

  const comment = await Comment.findById(id).lean();
  return NextResponse.json(comment);
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  await connectDB();
  const { id } = await params;
  await Comment.findByIdAndUpdate(id, { isDeleted: true });
  return NextResponse.json({ success: true });
}
