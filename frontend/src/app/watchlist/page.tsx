"use client";

import { usePrivy } from "@privy-io/react-auth";
import { useUserWatchlist, useRemoveFromWatchlist, useMarketInfo } from "@/hooks/useQueries";
import { MarketStatus, formatUSDC } from "@/lib/contracts";
import Link from "next/link";
import { Bookmark, Clock, Trash2 } from "lucide-react";

function WatchlistItem({ item, onRemove }: { item: any; onRemove: () => void }) {
  const poll = item.poll || item;
  const { data: marketInfo } = useMarketInfo(poll?.contractAddress);
  const totalPool = marketInfo?.totalPool ? formatUSDC(marketInfo.totalPool) : "0";

  if (!poll) return null;

  return (
    <div className="bg-gray-900 rounded-xl border border-gray-800 p-4 hover:border-gray-700 transition">
      <div className="flex items-start justify-between">
        <Link href={`/market/${poll._id}`} className="flex-1">
          <h3 className="font-medium line-clamp-2 hover:text-blue-400">{poll.question}</h3>
          <div className="flex gap-3 mt-2 text-xs text-gray-400">
            <span>{poll.category}</span>
            <span>{totalPool} USDC</span>
            <span className="flex items-center gap-1">
              <Clock className="w-3 h-3" />
              {new Date(poll.pollEnd).toLocaleDateString()}
            </span>
          </div>
        </Link>
        <button onClick={onRemove} className="p-2 text-red-400 hover:text-red-300 hover:bg-red-900/20 rounded-lg">
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

export default function WatchlistPage() {
  const { user, authenticated } = usePrivy();
  const walletAddress = user?.wallet?.address || "";
  const { data: watchlist = [], isLoading } = useUserWatchlist(walletAddress);
  const removeFromWatchlist = useRemoveFromWatchlist();

  if (!authenticated) {
    return (
      <div className="text-center py-16">
        <h2 className="text-xl font-bold mb-2">Connect Your Wallet</h2>
        <p className="text-gray-400">Connect to see your watchlist.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Bookmark className="w-6 h-6 text-blue-500" />
        <h1 className="text-2xl font-bold">Watchlist</h1>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => <div key={i} className="h-20 bg-gray-800 rounded-xl animate-pulse" />)}
        </div>
      ) : watchlist.length === 0 ? (
        <div className="text-center py-16">
          <Bookmark className="w-12 h-12 text-gray-600 mx-auto mb-4" />
          <p className="text-gray-400">Your watchlist is empty.</p>
          <Link href="/" className="text-blue-500 hover:underline text-sm mt-2 inline-block">Browse markets</Link>
        </div>
      ) : (
        <div className="space-y-3">
          {watchlist.map((item: any) => (
            <WatchlistItem
              key={item._id}
              item={item}
              onRemove={() => removeFromWatchlist.mutate({ walletAddress, pollId: item.pollId })}
            />
          ))}
        </div>
      )}
    </div>
  );
}
