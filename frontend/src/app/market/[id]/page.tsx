"use client";

import { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import { usePrivy } from "@privy-io/react-auth";
import { usePoll, useMarketInfo, useCurrentUserPosition, useUserBalance, useComments, useCreateComment, useActivity, useCreateActivity, useHolders, useIsWatched, useAddToWatchlist, useRemoveFromWatchlist, useInvalidateMarketData } from "@/hooks/useQueries";
import { useMarket, useToken } from "@/hooks/useContracts";
import { MarketStatus, formatUSDC } from "@/lib/contracts";
import { toast } from "sonner";
import { Clock, Users, TrendingUp, MessageSquare, Activity, Bookmark, BookmarkCheck, ExternalLink, Bot, AlertTriangle } from "lucide-react";

const OPTION_COLORS = ["#22c55e", "#ef4444", "#f97316", "#3b82f6"];

export default function MarketDetailPage() {
  const params = useParams();
  const pollId = params.id as string;
  const { authenticated, user } = usePrivy();
  const walletAddress = user?.wallet?.address || "";

  const { data: poll } = usePoll(pollId);
  const contractAddress = poll?.contractAddress || "";

  const { data: marketInfo, isLoading: marketLoading } = useMarketInfo(contractAddress);
  const { data: userPosition } = useCurrentUserPosition(contractAddress, walletAddress);
  const { data: balance } = useUserBalance(walletAddress);
  const { data: comments = [] } = useComments(pollId);
  const { data: activities = [] } = useActivity(pollId);
  const { data: holders = [] } = useHolders(pollId);
  const { data: isWatched } = useIsWatched(walletAddress, pollId);

  const { buyShares, sellShares, claimWinnings, claimRefund, cancelMarket, settleMarketManually } = useMarket(contractAddress);
  const invalidate = useInvalidateMarketData(contractAddress, pollId);

  const addToWatchlist = useAddToWatchlist();
  const removeFromWatchlist = useRemoveFromWatchlist();
  const createComment = useCreateComment();
  const createActivity = useCreateActivity();

  const [selectedOption, setSelectedOption] = useState(0);
  const [amount, setAmount] = useState("");
  const [sellAmount, setSellAmount] = useState("");
  const [tab, setTab] = useState<"comments" | "activity" | "holders">("comments");
  const [commentText, setCommentText] = useState("");
  const [loading, setLoading] = useState("");
  const [manualWinners, setManualWinners] = useState<number[]>([]);

  if (!poll || marketLoading) {
    return (
      <div className="animate-pulse space-y-4">
        <div className="h-8 bg-gray-800 rounded w-3/4" />
        <div className="h-4 bg-gray-800 rounded w-1/2" />
        <div className="h-64 bg-gray-800 rounded" />
      </div>
    );
  }

  const status = marketInfo?.status ?? MarketStatus.Active;
  const isActive = status === MarketStatus.Active;
  const isSettled = status === MarketStatus.Settled;
  const isSettlementRequested = status === MarketStatus.SettlementRequested;
  const needsManual = status === MarketStatus.NeedsManual;
  const isCancelled = status === MarketStatus.Cancelled;
  const isPastEnd = marketInfo ? Date.now() / 1000 > marketInfo.endTime : false;
  const isCreator = walletAddress.toLowerCase() === (marketInfo?.creator || "").toLowerCase();
  const totalPool = marketInfo?.totalPool ? formatUSDC(marketInfo.totalPool) : "0";

  const odds = marketInfo?.optionLabels.map((_, i) => {
    const tp = marketInfo.totalPool;
    if (!tp || tp === 0n) return Math.round(10000 / marketInfo.optionCount) / 100;
    return Number(marketInfo.totalShares[i] * 10000n / tp) / 100;
  }) || [];

  const handleBuy = async () => {
    if (!amount || Number(amount) <= 0) return toast.error("Enter an amount");
    setLoading("buy");
    try {
      await buyShares(selectedOption, amount);
      createActivity.mutate({ pollId, walletAddress, action: "bought", optionIndex: selectedOption, optionLabel: marketInfo?.optionLabels[selectedOption], amount: Number(amount) });
      toast.success("Shares purchased!");
      setAmount("");
      invalidate();
    } catch (err: any) {
      toast.error(err.message || "Buy failed");
    }
    setLoading("");
  };

  const handleSell = async () => {
    if (!sellAmount || Number(sellAmount) <= 0) return toast.error("Enter amount to sell");
    setLoading("sell");
    try {
      await sellShares(selectedOption, sellAmount);
      createActivity.mutate({ pollId, walletAddress, action: "sold", optionIndex: selectedOption, optionLabel: marketInfo?.optionLabels[selectedOption], amount: Number(sellAmount) });
      toast.success("Shares sold!");
      setSellAmount("");
      invalidate();
    } catch (err: any) {
      toast.error(err.message || "Sell failed");
    }
    setLoading("");
  };

  const handleClaim = async () => {
    setLoading("claim");
    try {
      await claimWinnings();
      createActivity.mutate({ pollId, walletAddress, action: "claimed" });
      toast.success("Winnings claimed!");
      invalidate();
    } catch (err: any) {
      toast.error(err.message || "Claim failed");
    }
    setLoading("");
  };

  const handleRefund = async () => {
    setLoading("refund");
    try {
      await claimRefund();
      toast.success("Refund claimed!");
      invalidate();
    } catch (err: any) {
      toast.error(err.message || "Refund failed");
    }
    setLoading("");
  };

  const handleManualSettle = async () => {
    if (manualWinners.length === 0) return toast.error("Select at least one winner");
    setLoading("manual");
    try {
      await settleMarketManually(manualWinners);
      await fetch(`/api/poll/${pollId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "settled", winningOptionIndices: manualWinners, settlementStatus: "settled" }),
      });
      toast.success("Market settled manually!");
      invalidate();
    } catch (err: any) {
      toast.error(err.message || "Manual settlement failed");
    }
    setLoading("");
  };

  const handleCancel = async () => {
    setLoading("cancel");
    try {
      await cancelMarket();
      await fetch(`/api/poll/${pollId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "cancelled" }),
      });
      toast.success("Market cancelled!");
      invalidate();
    } catch (err: any) {
      toast.error(err.message || "Cancel failed");
    }
    setLoading("");
  };

  const handleComment = () => {
    if (!commentText.trim()) return;
    createComment.mutate({ pollId, walletAddress, content: commentText });
    setCommentText("");
  };

  const toggleWatchlist = () => {
    if (isWatched) {
      removeFromWatchlist.mutate({ walletAddress, pollId });
    } else {
      addToWatchlist.mutate({ walletAddress, pollId });
    }
  };

  const userTotalShares = userPosition?.shares.reduce((a, b) => a + b, 0n) || 0n;
  const hasPosition = userTotalShares > 0n;
  const canClaim = isSettled && hasPosition && !userPosition?.hasClaimed;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Main Content */}
      <div className="lg:col-span-2 space-y-6">
        {/* Header */}
        <div className="space-y-3">
          <div className="flex items-start justify-between">
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-2">
                <span className="text-xs px-2 py-1 bg-blue-600/20 text-blue-400 rounded">{poll.category}</span>
                <span className={`text-xs px-2 py-1 rounded ${
                  isActive ? "bg-green-600/20 text-green-400" :
                  isSettled ? "bg-purple-600/20 text-purple-400" :
                  isSettlementRequested ? "bg-yellow-600/20 text-yellow-400" :
                  needsManual ? "bg-orange-600/20 text-orange-400" :
                  "bg-red-600/20 text-red-400"
                }`}>
                  {["Active", "Settlement Requested", "Settled", "Needs Manual", "Cancelled"][status]}
                </span>
              </div>
              <h1 className="text-2xl font-bold">{poll.question}</h1>
            </div>
            <button onClick={toggleWatchlist} className="p-2 hover:bg-gray-800 rounded-lg">
              {isWatched ? <BookmarkCheck className="w-5 h-5 text-blue-500" /> : <Bookmark className="w-5 h-5 text-gray-400" />}
            </button>
          </div>

          <div className="flex gap-4 text-sm text-gray-400">
            <span className="flex items-center gap-1"><Users className="w-4 h-4" /> {totalPool} USDC pool</span>
            <span className="flex items-center gap-1"><Clock className="w-4 h-4" /> {new Date(marketInfo?.endTime ? marketInfo.endTime * 1000 : poll.pollEnd).toLocaleDateString()}</span>
            <a href={`https://testnet.arcscan.app/address/${contractAddress}`} target="_blank" className="flex items-center gap-1 text-blue-400 hover:underline">
              <ExternalLink className="w-3 h-3" /> Contract
            </a>
          </div>
        </div>

        {/* Claim Banner */}
        {canClaim && (
          <div className="bg-green-900/30 border border-green-700 rounded-xl p-4 flex items-center justify-between">
            <span className="text-green-400 font-medium">You have winnings to claim!</span>
            <button onClick={handleClaim} disabled={loading === "claim"} className="px-4 py-2 bg-green-600 rounded-lg hover:bg-green-700 disabled:opacity-50">
              {loading === "claim" ? "Claiming..." : "Claim Winnings"}
            </button>
          </div>
        )}

        {isCancelled && hasPosition && (
          <div className="bg-red-900/30 border border-red-700 rounded-xl p-4 flex items-center justify-between">
            <span className="text-red-400 font-medium">Market cancelled. Claim your refund.</span>
            <button onClick={handleRefund} disabled={loading === "refund"} className="px-4 py-2 bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50">
              {loading === "refund" ? "Refunding..." : "Claim Refund"}
            </button>
          </div>
        )}

        {/* Settlement Requested Banner */}
        {isSettlementRequested && (
          <div className="bg-yellow-900/30 border border-yellow-700 rounded-xl p-4 flex items-center gap-3">
            <Bot className="w-6 h-6 text-yellow-400 animate-pulse" />
            <div>
              <p className="text-yellow-400 font-medium">AI Settlement in Progress</p>
              <p className="text-sm text-yellow-400/70">CRE workflow is querying Gemini AI to determine the outcome...</p>
            </div>
          </div>
        )}

        {/* Needs Manual Banner */}
        {needsManual && isCreator && (
          <div className="bg-orange-900/30 border border-orange-700 rounded-xl p-4 space-y-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-orange-400" />
              <span className="text-orange-400 font-medium">AI settlement was inconclusive. Manual settlement required.</span>
            </div>
            <div className="space-y-2">
              {marketInfo?.optionLabels.map((label, i) => (
                <label key={i} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={manualWinners.includes(i)}
                    onChange={(e) => {
                      if (e.target.checked) setManualWinners([...manualWinners, i]);
                      else setManualWinners(manualWinners.filter((w) => w !== i));
                    }}
                    className="rounded"
                  />
                  {label}
                </label>
              ))}
            </div>
            <button onClick={handleManualSettle} disabled={loading === "manual"} className="px-4 py-2 bg-orange-600 rounded-lg hover:bg-orange-700 disabled:opacity-50">
              {loading === "manual" ? "Settling..." : "Settle Manually"}
            </button>
          </div>
        )}

        {/* Options Table */}
        <div className="bg-gray-900 rounded-xl border border-gray-800 overflow-hidden">
          <div className="p-4 border-b border-gray-800">
            <h3 className="font-semibold">Options</h3>
          </div>
          <div className="divide-y divide-gray-800">
            {marketInfo?.optionLabels.map((label, i) => {
              const pct = odds[i] || 0;
              const isWinner = marketInfo.winningOptions[i];
              return (
                <div
                  key={i}
                  onClick={() => isActive && setSelectedOption(i)}
                  className={`p-4 flex items-center gap-4 cursor-pointer hover:bg-gray-800/50 transition ${
                    selectedOption === i && isActive ? "bg-gray-800/30 ring-1 ring-blue-500" : ""
                  } ${isWinner ? "bg-green-900/20" : ""}`}
                >
                  <div className="w-3 h-3 rounded-full" style={{ backgroundColor: OPTION_COLORS[i] }} />
                  <div className="flex-1">
                    <span className="font-medium">{label}</span>
                    {isWinner && <span className="ml-2 text-xs text-green-400">Winner</span>}
                  </div>
                  <div className="text-right">
                    <div className="font-semibold" style={{ color: OPTION_COLORS[i] }}>{pct.toFixed(1)}%</div>
                    <div className="text-xs text-gray-500">
                      {marketInfo.totalShares[i] ? formatUSDC(marketInfo.totalShares[i]) : "0"} USDC
                    </div>
                  </div>
                  <div className="w-24 h-2 bg-gray-700 rounded-full overflow-hidden">
                    <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: OPTION_COLORS[i] }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Resolution Criteria */}
        {poll.resolutionCriteria && (
          <div className="bg-gray-900 rounded-xl border border-gray-800 p-4">
            <h3 className="font-semibold mb-2">Resolution Criteria</h3>
            <p className="text-sm text-gray-400">{poll.resolutionCriteria}</p>
          </div>
        )}

        {/* Tabs */}
        <div>
          <div className="flex gap-4 border-b border-gray-800 mb-4">
            {(["comments", "activity", "holders"] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`pb-2 px-1 text-sm font-medium border-b-2 transition ${
                  tab === t ? "border-blue-500 text-white" : "border-transparent text-gray-400 hover:text-gray-300"
                }`}
              >
                {t === "comments" && <><MessageSquare className="w-4 h-4 inline mr-1" />Comments</>}
                {t === "activity" && <><Activity className="w-4 h-4 inline mr-1" />Activity</>}
                {t === "holders" && <><Users className="w-4 h-4 inline mr-1" />Holders</>}
              </button>
            ))}
          </div>

          {tab === "comments" && (
            <div className="space-y-3">
              {authenticated && (
                <div className="flex gap-2">
                  <input
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    className="flex-1 bg-gray-800 rounded-lg px-3 py-2 text-sm border border-gray-700"
                    placeholder="Add a comment..."
                  />
                  <button onClick={handleComment} className="px-3 py-2 bg-blue-600 rounded-lg text-sm hover:bg-blue-700">
                    Post
                  </button>
                </div>
              )}
              {comments.map((c: any) => (
                <div key={c._id} className="bg-gray-800/50 rounded-lg p-3 text-sm">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-blue-400 font-medium">{c.userName || c.walletAddress?.slice(0, 8)}...</span>
                    <span className="text-gray-500 text-xs">{new Date(c.createdAt).toLocaleDateString()}</span>
                  </div>
                  <p className="text-gray-300">{c.content}</p>
                </div>
              ))}
              {comments.length === 0 && <p className="text-gray-500 text-sm">No comments yet.</p>}
            </div>
          )}

          {tab === "activity" && (
            <div className="space-y-2">
              {activities.map((a: any, i: number) => (
                <div key={i} className="flex items-center gap-3 text-sm bg-gray-800/50 rounded-lg p-3">
                  <span className={`text-xs px-2 py-0.5 rounded ${
                    a.action === "bought" ? "bg-green-900/50 text-green-400" :
                    a.action === "sold" ? "bg-red-900/50 text-red-400" :
                    "bg-blue-900/50 text-blue-400"
                  }`}>{a.action}</span>
                  <span className="text-gray-400">{a.walletAddress?.slice(0, 8)}...</span>
                  {a.optionLabel && <span className="text-gray-300">{a.optionLabel}</span>}
                  {a.amount && <span className="text-white font-medium">{a.amount} USDC</span>}
                </div>
              ))}
              {activities.length === 0 && <p className="text-gray-500 text-sm">No activity yet.</p>}
            </div>
          )}

          {tab === "holders" && (
            <div className="space-y-2">
              {holders.map((h: any, i: number) => (
                <div key={i} className="flex items-center justify-between text-sm bg-gray-800/50 rounded-lg p-3">
                  <span className="text-gray-300">{h.userName || h.walletAddress?.slice(0, 10)}...</span>
                  <span className="text-white font-medium">{h.totalValue} USDC</span>
                </div>
              ))}
              {holders.length === 0 && <p className="text-gray-500 text-sm">No holders yet.</p>}
            </div>
          )}
        </div>
      </div>

      {/* Sidebar */}
      <div className="space-y-4">
        {/* Trading Panel */}
        {isActive && !isPastEnd && (
          <div className="bg-gray-900 rounded-xl border border-gray-800 p-4 space-y-4">
            <h3 className="font-semibold">Trade</h3>
            <div className="text-sm text-gray-400">
              Selected: <span className="text-white font-medium" style={{ color: OPTION_COLORS[selectedOption] }}>
                {marketInfo?.optionLabels[selectedOption]}
              </span>
            </div>

            {/* Buy */}
            <div className="space-y-2">
              <label className="text-xs text-gray-400">Buy Amount (USDC)</label>
              <input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full bg-gray-800 rounded-lg p-3 text-white border border-gray-700"
                placeholder="0.00"
              />
              <div className="flex gap-2">
                {[1, 5, 10, 50].map((v) => (
                  <button key={v} onClick={() => setAmount(String(v))} className="flex-1 text-xs py-1 bg-gray-800 rounded hover:bg-gray-700">
                    {v} USDC
                  </button>
                ))}
              </div>
              <button onClick={handleBuy} disabled={loading === "buy"} className="w-full py-2 bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 font-medium">
                {loading === "buy" ? "Buying..." : "Buy Shares"}
              </button>
            </div>

            {/* Sell */}
            {hasPosition && (
              <div className="space-y-2 border-t border-gray-800 pt-4">
                <label className="text-xs text-gray-400">Sell Shares (USDC)</label>
                <input
                  type="number"
                  value={sellAmount}
                  onChange={(e) => setSellAmount(e.target.value)}
                  className="w-full bg-gray-800 rounded-lg p-3 text-white border border-gray-700"
                  placeholder="0.00"
                />
                <button onClick={handleSell} disabled={loading === "sell"} className="w-full py-2 bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50 font-medium">
                  {loading === "sell" ? "Selling..." : "Sell Shares"}
                </button>
              </div>
            )}

            <div className="text-xs text-gray-500">Balance: {balance || "0"} USDC</div>
          </div>
        )}

        {/* Settlement Info */}
        {isPastEnd && isActive && (
          <div className="bg-gray-900 rounded-xl border border-gray-800 p-4 space-y-3">
            <h3 className="font-semibold flex items-center gap-2"><Bot className="w-4 h-4 text-blue-500" /> Settlement</h3>
            <p className="text-sm text-gray-400">Market has ended. AI settlement will be triggered automatically.</p>
          </div>
        )}

        {/* Creator Actions */}
        {isCreator && isActive && !isPastEnd && (
          <div className="bg-gray-900 rounded-xl border border-gray-800 p-4 space-y-3">
            <h3 className="font-semibold text-sm">Creator Actions</h3>
            <button onClick={handleCancel} disabled={loading === "cancel"} className="w-full py-2 bg-red-600/20 text-red-400 rounded-lg hover:bg-red-600/30 text-sm">
              {loading === "cancel" ? "Cancelling..." : "Cancel Market"}
            </button>
          </div>
        )}

        {/* Your Position */}
        {hasPosition && (
          <div className="bg-gray-900 rounded-xl border border-gray-800 p-4 space-y-2">
            <h3 className="font-semibold text-sm">Your Position</h3>
            {marketInfo?.optionLabels.map((label, i) => {
              const shares = userPosition?.shares[i] || 0n;
              if (shares === 0n) return null;
              return (
                <div key={i} className="flex justify-between text-sm">
                  <span className="text-gray-400">{label}</span>
                  <span className="text-white">{formatUSDC(shares)} USDC</span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
