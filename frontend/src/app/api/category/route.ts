import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import Category from "@/model/category.model";

export async function GET() {
  await connectDB();
  const categories = await Category.find().sort({ name: 1 }).lean();
  return NextResponse.json(categories);
}

export async function POST(req: NextRequest) {
  await connectDB();
  const { name, createdBy } = await req.json();
  if (!name || name.length < 2) return NextResponse.json({ error: "Name must be at least 2 characters" }, { status: 400 });

  const existing = await Category.findOne({ name: { $regex: new RegExp(`^${name}$`, "i") } });
  if (existing) return NextResponse.json({ error: "Category already exists" }, { status: 400 });

  const category = await Category.create({ name, createdBy });
  return NextResponse.json(category, { status: 201 });
}
