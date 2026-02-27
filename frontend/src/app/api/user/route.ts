import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import User from "@/model/user.model";

export async function GET(req: NextRequest) {
  await connectDB();
  const { searchParams } = new URL(req.url);
  const walletAddress = searchParams.get("walletAddress");

  if (!walletAddress) return NextResponse.json({ error: "walletAddress required" }, { status: 400 });

  const user = await User.findOne({ walletAddress }).lean();
  return NextResponse.json({ exists: !!user, user });
}

export async function POST(req: NextRequest) {
  await connectDB();
  const { name, walletAddress, email } = await req.json();

  if (!name || !walletAddress) return NextResponse.json({ error: "name and walletAddress required" }, { status: 400 });

  const existing = await User.findOne({ walletAddress });
  if (existing) return NextResponse.json({ error: "User already exists" }, { status: 400 });

  const user = await User.create({
    name,
    walletAddress,
    email: email || `${walletAddress.slice(0, 8)}@chomp-cre.local`,
  });

  return NextResponse.json(user, { status: 201 });
}
