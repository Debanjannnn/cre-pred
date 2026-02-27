import { NextRequest, NextResponse } from "next/server";
import { ethers } from "ethers";
import { connectDB } from "@/lib/db";
import Poll from "@/model/poll.model";
import Activity from "@/model/activity.model";
import {
  getProvider,
  getFactoryContract,
  getMarketContract,
  MarketStatus,
} from "@/lib/contracts";

export async function GET(req: NextRequest) {
  // 1. Validate CRON_SECRET header
  const secret = req.headers.get("x-cron-secret");
  if (!secret || secret !== process.env.CRON_SECRET) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const SETTLEMENT_PRIVATE_KEY = process.env.SETTLEMENT_PRIVATE_KEY;
  if (!SETTLEMENT_PRIVATE_KEY) {
    return NextResponse.json(
      { error: "SETTLEMENT_PRIVATE_KEY not configured" },
      { status: 500 }
    );
  }

  await connectDB();

  // 2. Find expired active polls
  const expiredPolls = await Poll.find({
    status: "active",
    pollEnd: { $lt: new Date() },
  });

  const results = { processed: 0, skipped: 0, errors: [] as string[] };

  if (expiredPolls.length === 0) {
    return NextResponse.json({ ...results, message: "No expired polls found" });
  }

  // 3. Create server wallet (reuse across all settlements to avoid nonce issues)
  const provider = getProvider();
  const wallet = new ethers.Wallet(SETTLEMENT_PRIVATE_KEY, provider);
  const factory = getFactoryContract(wallet);

  // 4. Process each expired poll sequentially
  for (const poll of expiredPolls) {
    try {
      const contract = getMarketContract(poll.contractAddress);

      // Read on-chain status
      const onChainStatus: number = Number(await contract.marketStatus());

      // Skip if not Active on-chain
      if (onChainStatus !== MarketStatus.Active) {
        results.skipped++;
        continue;
      }

      // Read marketId from on-chain
      const marketId = Number(await contract.marketId());

      // Call requestSettlement on factory
      const tx = await factory.requestSettlement(marketId);
      await tx.wait();

      // Update MongoDB
      await Poll.findByIdAndUpdate(poll._id, {
        status: "settlement_requested",
        settlementStatus: "requested",
      });

      // Log activity
      await Activity.create({
        pollId: poll._id.toString(),
        walletAddress: "system",
        action: "settlement_requested",
      });

      results.processed++;
    } catch (err: any) {
      results.errors.push(
        `Poll ${poll._id}: ${err.message || "Unknown error"}`
      );
    }
  }

  return NextResponse.json(results);
}
