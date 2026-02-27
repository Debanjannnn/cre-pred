import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import Activity from "@/model/activity.model";

export async function GET(req: NextRequest) {
  await connectDB();
  const { searchParams } = new URL(req.url);
  const pollId = searchParams.get("pollId");

  if (!pollId) return NextResponse.json({ error: "pollId required" }, { status: 400 });

  const holders = await Activity.aggregate([
    { $match: { pollId, action: { $in: ["bought", "sold"] } } },
    {
      $group: {
        _id: { walletAddress: "$walletAddress", optionLabel: "$optionLabel" },
        userName: { $last: "$userName" },
        netAmount: {
          $sum: {
            $cond: [{ $eq: ["$action", "bought"] }, "$amount", { $multiply: ["$amount", -1] }],
          },
        },
        lastActivity: { $max: "$createdAt" },
      },
    },
    { $match: { netAmount: { $gt: 0 } } },
    {
      $group: {
        _id: "$_id.walletAddress",
        userName: { $first: "$userName" },
        totalValue: { $sum: "$netAmount" },
        positions: {
          $push: { optionLabel: "$_id.optionLabel", amount: "$netAmount" },
        },
        lastActivity: { $max: "$lastActivity" },
      },
    },
    { $sort: { totalValue: -1 } },
    { $limit: 20 },
    {
      $project: {
        walletAddress: "$_id",
        userName: 1,
        totalValue: 1,
        positions: 1,
        lastActivity: 1,
      },
    },
  ]);

  return NextResponse.json(holders);
}
