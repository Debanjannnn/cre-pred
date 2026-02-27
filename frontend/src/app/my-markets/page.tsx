"use client";

import { usePrivy } from "@privy-io/react-auth";
import { usePollsByCreator, useMarketInfo } from "@/hooks/useQueries";
import { useFactory, useMarket } from "@/hooks/useContracts";
import { MarketStatus, formatUSDC } from "@/lib/contracts";
import { transformPollToPrediction } from "@/lib/predictions";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { Clock, Bot, AlertTriangle, XCircle, CheckCircle } from "lucide-react";

const STATUS_LABELS: Record<number, string> = {
  0: "Active",
  1: "Settlement Requested",
  2: "Settled",
  3: "Needs Manual",
  4: "Cancelled",
};

function MarketRow({ poll }: { poll: any }) {
  const { data: marketInfo } = useMarketInfo(poll.contractAddress);
  const status = marketInfo?.status ?? MarketStatus.Active;
  const totalPool = marketInfo?.totalPool ? formatUSDC(marketInfo.totalPool) : "0";

  return (
    <Link href={`/market/${poll._id}`} className="block bg-gray-900 rounded-xl border border-gray-800 p-4 hover:border-gray-700 transition">
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <h3 className="font-medium line-clamp-2">{poll.question}</h3>
          <div className="flex gap-3 mt-2 text-xs text-gray-400">
            <span>{poll.category}</span>
            <span>{totalPool} USDC</span>
            <span className="flex items-center gap-1">
              <Clock className="w-3 h-3" />
              {new Date(poll.pollEnd).toLocaleDateString()}
            </span>
          </div>
        </div>
        <span className={`text-xs px-2 py-1 rounded whitespace-nowrap ${
          status === MarketStatus.Active ? "bg-green-600/20 text-green-400" :
          status === MarketStatus.SettlementRequested ? "bg-yellow-600/20 text-yellow-400" :
          status === MarketStatus.Settled ? "bg-purple-600/20 text-purple-400" :
          status === MarketStatus.NeedsManual ? "bg-orange-600/20 text-orange-400" :
          "bg-red-600/20 text-red-400"
        }`}>
          {STATUS_LABELS[status]}
        </span>
      </div>
    </Link>
  );
}

export default function MyMarketsPage() {
  const { user, authenticated } = usePrivy();
  const walletAddress = user?.wallet?.address || "";
  const { data: polls = [], isLoading } = usePollsByCreator(walletAddress);

  if (!authenticated) {
    return (
      <div className="text-center py-16">
        <h2 className="text-xl font-bold mb-2">Connect Your Wallet</h2>
        <p className="text-gray-400">Connect to see your created markets.</p>
      </div>
    );
  }

  const sections = [
    { title: "Needs Attention", icon: <AlertTriangle className="w-5 h-5 text-orange-400" />, filter: (p: any) => ["settlement_requested", "needs_manual"].includes(p.status) },
    { title: "Active Markets", icon: <CheckCircle className="w-5 h-5 text-green-400" />, filter: (p: any) => p.status === "active" },
    { title: "Settled Markets", icon: <Bot className="w-5 h-5 text-purple-400" />, filter: (p: any) => p.status === "settled" },
    { title: "Cancelled", icon: <XCircle className="w-5 h-5 text-red-400" />, filter: (p: any) => p.status === "cancelled" },
  ];

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-bold">My Markets</h1>

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => <div key={i} className="h-20 bg-gray-800 rounded-xl animate-pulse" />)}
        </div>
      ) : polls.length === 0 ? (
        <div className="text-center py-16">
          <p className="text-gray-400 mb-4">You haven&apos;t created any markets yet.</p>
          <Link href="/create" className="px-4 py-2 bg-blue-600 rounded-lg hover:bg-blue-700">Create Market</Link>
        </div>
      ) : (
        sections.map(({ title, icon, filter }) => {
          const filtered = polls.filter(filter);
          if (filtered.length === 0) return null;
          return (
            <div key={title}>
              <div className="flex items-center gap-2 mb-3">
                {icon}
                <h2 className="text-lg font-semibold">{title} ({filtered.length})</h2>
              </div>
              <div className="space-y-3">
                {filtered.map((poll: any) => <MarketRow key={poll._id} poll={poll} />)}
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}
