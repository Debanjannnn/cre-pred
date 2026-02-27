"use client";

import {
  useQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import {
  fetchMarketInfo,
  fetchUserPosition,
  fetchAllMarkets,
  fetchActiveMarkets,
  MarketInfo,
  UserPosition,
  formatUSDC,
  getUsdcContract,
} from "@/lib/contracts";
import {
  transformPollToPrediction,
  Prediction,
  PollFromAPI,
} from "@/lib/predictions";

// ============================================================
// Query Keys
// ============================================================

export const queryKeys = {
  polls: ["polls"] as const,
  poll: (id: string) => ["poll", id] as const,
  pollsByCreator: (addr: string) => ["polls", "creator", addr] as const,
  categories: ["categories"] as const,
  allMarkets: ["markets", "all"] as const,
  activeMarkets: ["markets", "active"] as const,
  marketInfo: (addr: string) => ["market", "info", addr] as const,
  userPosition: (market: string, user: string) =>
    ["market", "position", market, user] as const,
  userBalance: (addr: string) => ["balance", addr] as const,
  comments: (pollId: string) => ["comments", pollId] as const,
  activity: (pollId: string) => ["activity", pollId] as const,
  holders: (pollId: string) => ["holders", pollId] as const,
  watchlist: (addr: string) => ["watchlist", addr] as const,
  isWatched: (addr: string, pollId: string) =>
    ["watchlist", addr, pollId] as const,
};

// ============================================================
// Shared Types
// ============================================================

interface PollsParams {
  limit?: number;
  sortBy?: string;
  status?: string;
  category?: string;
}

interface Comment {
  _id: string;
  pollId: string;
  walletAddress: string;
  content: string;
  likes: string[];
  createdAt: string;
  updatedAt: string;
}

interface Activity {
  _id: string;
  pollId: string;
  walletAddress: string;
  type: string;
  data?: Record<string, unknown>;
  createdAt: string;
}

interface Holder {
  walletAddress: string;
  shares: number[];
  totalInvested: number;
}

interface WatchlistItem {
  _id: string;
  walletAddress: string;
  pollId: string;
  createdAt: string;
}

interface Category {
  _id: string;
  name: string;
  slug: string;
  description?: string;
}

// ============================================================
// Helper: build search params from an object
// ============================================================

function buildSearchParams(
  params: Record<string, string | number | undefined>
): string {
  const sp = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") {
      sp.set(key, String(value));
    }
  }
  const str = sp.toString();
  return str ? `?${str}` : "";
}

// ============================================================
// API Query Hooks
// ============================================================

/**
 * Fetch polls from the API with optional filtering / sorting parameters.
 */
export function usePolls(params?: PollsParams) {
  return useQuery<PollFromAPI[]>({
    queryKey: [...queryKeys.polls, params],
    queryFn: async () => {
      const qs = buildSearchParams({
        limit: params?.limit,
        sortBy: params?.sortBy,
        status: params?.status,
        category: params?.category,
      });
      const res = await fetch(`/api/poll${qs}`);
      if (!res.ok) throw new Error("Failed to fetch polls");
      return res.json();
    },
  });
}

/**
 * Fetch the top 5 featured polls sorted by total trades.
 */
export function useFeaturedPolls() {
  return useQuery<PollFromAPI[]>({
    queryKey: [...queryKeys.polls, "featured"],
    queryFn: async () => {
      const res = await fetch("/api/poll?sortBy=totalTrades&limit=5");
      if (!res.ok) throw new Error("Failed to fetch featured polls");
      return res.json();
    },
  });
}

/**
 * Fetch polls filtered by a specific category.
 */
export function usePollsByCategory(category: string) {
  return useQuery<PollFromAPI[]>({
    queryKey: [...queryKeys.polls, "category", category],
    queryFn: async () => {
      const res = await fetch(
        `/api/poll${buildSearchParams({ category })}`
      );
      if (!res.ok) throw new Error("Failed to fetch polls by category");
      return res.json();
    },
    enabled: !!category,
  });
}

/**
 * Fetch a single poll by its ID.
 */
export function usePoll(id: string) {
  return useQuery<PollFromAPI>({
    queryKey: queryKeys.poll(id),
    queryFn: async () => {
      const res = await fetch(`/api/poll/${id}`);
      if (!res.ok) throw new Error("Failed to fetch poll");
      return res.json();
    },
    enabled: !!id,
  });
}

/**
 * Fetch polls created by a specific wallet address.
 */
export function usePollsByCreator(addr: string) {
  return useQuery<PollFromAPI[]>({
    queryKey: queryKeys.pollsByCreator(addr),
    queryFn: async () => {
      const res = await fetch(
        `/api/poll${buildSearchParams({ creatorWalletAddress: addr })}`
      );
      if (!res.ok) throw new Error("Failed to fetch polls by creator");
      return res.json();
    },
    enabled: !!addr,
  });
}

/**
 * Fetch all available categories.
 */
export function useCategories() {
  return useQuery<Category[]>({
    queryKey: queryKeys.categories,
    queryFn: async () => {
      const res = await fetch("/api/category");
      if (!res.ok) throw new Error("Failed to fetch categories");
      return res.json();
    },
  });
}

// ============================================================
// Blockchain Query Hooks
// ============================================================

/**
 * Fetch all market addresses from the factory contract.
 */
export function useAllMarkets() {
  return useQuery<string[]>({
    queryKey: queryKeys.allMarkets,
    queryFn: () => fetchAllMarkets(),
  });
}

/**
 * Fetch all active market addresses from the factory contract.
 */
export function useActiveMarkets() {
  return useQuery<string[]>({
    queryKey: queryKeys.activeMarkets,
    queryFn: () => fetchActiveMarkets(),
  });
}

/**
 * Fetch on-chain market info for a specific market address.
 * Automatically refetches every 30 seconds.
 */
export function useMarketInfo(address: string) {
  return useQuery<MarketInfo>({
    queryKey: queryKeys.marketInfo(address),
    queryFn: () => fetchMarketInfo(address),
    enabled: !!address,
    refetchInterval: 30_000,
  });
}

/**
 * Fetch on-chain position for a user in a specific market.
 */
export function useCurrentUserPosition(
  marketAddress: string,
  userAddress: string
) {
  return useQuery<UserPosition>({
    queryKey: queryKeys.userPosition(marketAddress, userAddress),
    queryFn: () => fetchUserPosition(marketAddress, userAddress),
    enabled: !!marketAddress && !!userAddress,
  });
}

/**
 * Fetch the USDC balance for a given wallet address.
 * Returns the balance as a formatted human-readable string.
 */
export function useUserBalance(address: string) {
  return useQuery<string>({
    queryKey: queryKeys.userBalance(address),
    queryFn: async () => {
      const usdc = getUsdcContract();
      const balance: bigint = await usdc.balanceOf(address);
      return formatUSDC(balance);
    },
    enabled: !!address,
  });
}

// ============================================================
// Comment Hooks
// ============================================================

/**
 * Fetch comments for a specific poll.
 */
export function useComments(pollId: string) {
  return useQuery<Comment[]>({
    queryKey: queryKeys.comments(pollId),
    queryFn: async () => {
      const res = await fetch(
        `/api/comment${buildSearchParams({ pollId })}`
      );
      if (!res.ok) throw new Error("Failed to fetch comments");
      return res.json();
    },
    enabled: !!pollId,
  });
}

/**
 * Create a new comment on a poll.
 * Invalidates the comments cache for the related poll on success.
 */
export function useCreateComment() {
  const queryClient = useQueryClient();

  return useMutation<
    Comment,
    Error,
    { pollId: string; walletAddress: string; content: string }
  >({
    mutationFn: async (payload) => {
      const res = await fetch("/api/comment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("Failed to create comment");
      return res.json();
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.comments(variables.pollId),
      });
    },
  });
}

/**
 * Like or unlike a comment.
 */
export function useLikeComment() {
  const queryClient = useQueryClient();

  return useMutation<
    Comment,
    Error,
    {
      commentId: string;
      pollId: string;
      action: "like" | "unlike";
      walletAddress: string;
    }
  >({
    mutationFn: async ({ commentId, action, walletAddress }) => {
      const res = await fetch(`/api/comment/${commentId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, walletAddress }),
      });
      if (!res.ok) throw new Error("Failed to like/unlike comment");
      return res.json();
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.comments(variables.pollId),
      });
    },
  });
}

/**
 * Delete a comment by its ID.
 */
export function useDeleteComment() {
  const queryClient = useQueryClient();

  return useMutation<void, Error, { commentId: string; pollId: string }>({
    mutationFn: async ({ commentId }) => {
      const res = await fetch(`/api/comment/${commentId}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Failed to delete comment");
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.comments(variables.pollId),
      });
    },
  });
}

// ============================================================
// Activity Hooks
// ============================================================

/**
 * Fetch activity entries for a specific poll.
 */
export function useActivity(pollId: string) {
  return useQuery<Activity[]>({
    queryKey: queryKeys.activity(pollId),
    queryFn: async () => {
      const res = await fetch(
        `/api/activity${buildSearchParams({ pollId })}`
      );
      if (!res.ok) throw new Error("Failed to fetch activity");
      return res.json();
    },
    enabled: !!pollId,
  });
}

/**
 * Create a new activity entry.
 * Invalidates the activity cache for the related poll on success.
 */
export function useCreateActivity() {
  const queryClient = useQueryClient();

  return useMutation<
    Activity,
    Error,
    {
      pollId: string;
      walletAddress: string;
      action: string;
      optionLabel?: string;
      optionIndex?: number;
      amount?: number;
      txHash?: string;
    }
  >({
    mutationFn: async (payload) => {
      const res = await fetch("/api/activity", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("Failed to create activity");
      return res.json();
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.activity(variables.pollId),
      });
    },
  });
}

// ============================================================
// Holders Hook
// ============================================================

/**
 * Fetch share holders for a specific poll.
 */
export function useHolders(pollId: string) {
  return useQuery<Holder[]>({
    queryKey: queryKeys.holders(pollId),
    queryFn: async () => {
      const res = await fetch(
        `/api/holders${buildSearchParams({ pollId })}`
      );
      if (!res.ok) throw new Error("Failed to fetch holders");
      return res.json();
    },
    enabled: !!pollId,
  });
}

// ============================================================
// Watchlist Hooks
// ============================================================

/**
 * Fetch the entire watchlist for a user.
 */
export function useUserWatchlist(walletAddress: string) {
  return useQuery<WatchlistItem[]>({
    queryKey: queryKeys.watchlist(walletAddress),
    queryFn: async () => {
      const res = await fetch(
        `/api/watchlist${buildSearchParams({ walletAddress })}`
      );
      if (!res.ok) throw new Error("Failed to fetch watchlist");
      return res.json();
    },
    enabled: !!walletAddress,
  });
}

/**
 * Check whether a specific poll is on the user's watchlist.
 */
export function useIsWatched(walletAddress: string, pollId: string) {
  return useQuery<boolean>({
    queryKey: queryKeys.isWatched(walletAddress, pollId),
    queryFn: async () => {
      const res = await fetch(
        `/api/watchlist${buildSearchParams({ walletAddress, pollId })}`
      );
      if (!res.ok) throw new Error("Failed to check watchlist status");
      const data = await res.json();
      // The API may return an array of matching items or a boolean --
      // normalise to a boolean regardless.
      if (typeof data === "boolean") return data;
      if (Array.isArray(data)) return data.length > 0;
      return !!data;
    },
    enabled: !!walletAddress && !!pollId,
  });
}

/**
 * Add a poll to the user's watchlist.
 * Invalidates the watchlist and isWatched caches on success.
 */
export function useAddToWatchlist() {
  const queryClient = useQueryClient();

  return useMutation<
    WatchlistItem,
    Error,
    { walletAddress: string; pollId: string }
  >({
    mutationFn: async (payload) => {
      const res = await fetch("/api/watchlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("Failed to add to watchlist");
      return res.json();
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.watchlist(variables.walletAddress),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.isWatched(
          variables.walletAddress,
          variables.pollId
        ),
      });
    },
  });
}

/**
 * Remove a poll from the user's watchlist.
 * Invalidates the watchlist and isWatched caches on success.
 */
export function useRemoveFromWatchlist() {
  const queryClient = useQueryClient();

  return useMutation<
    void,
    Error,
    { walletAddress: string; pollId: string }
  >({
    mutationFn: async (payload) => {
      const res = await fetch("/api/watchlist", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("Failed to remove from watchlist");
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.watchlist(variables.walletAddress),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.isWatched(
          variables.walletAddress,
          variables.pollId
        ),
      });
    },
  });
}

// ============================================================
// Enrichment Hooks
// ============================================================

/**
 * Combine the top featured polls from the API with live blockchain odds
 * to produce enriched Prediction objects.
 */
export function useFeaturedPredictions() {
  const { data: polls, ...pollsQuery } = useFeaturedPolls();

  return useQuery<Prediction[]>({
    queryKey: [...queryKeys.polls, "featured", "predictions"],
    queryFn: async () => {
      if (!polls || polls.length === 0) return [];

      const enriched = await Promise.all(
        polls.map(async (poll) => {
          const prediction = transformPollToPrediction(poll);

          // Attempt to overlay live on-chain odds if a contract address exists
          if (poll.contractAddress) {
            try {
              const marketInfo = await fetchMarketInfo(poll.contractAddress);
              const totalSharesBigInt = marketInfo.totalShares.reduce(
                (sum, s) => sum + s,
                0n
              );

              if (totalSharesBigInt > 0n) {
                prediction.options = prediction.options.map((opt, idx) => ({
                  ...opt,
                  odds:
                    Number(
                      (marketInfo.totalShares[idx] * 10000n) /
                        totalSharesBigInt
                    ) / 100,
                }));
              }
            } catch {
              // Fall back to API-provided odds on blockchain read failure
            }
          }

          return prediction;
        })
      );

      return enriched;
    },
    enabled: !!polls && polls.length > 0,
  });
}

/**
 * Combine polls for a category from the API with live blockchain odds
 * to produce enriched Prediction objects.
 */
export function usePredictionsByCategory(category: string) {
  const { data: polls, ...pollsQuery } = usePollsByCategory(category);

  return useQuery<Prediction[]>({
    queryKey: [...queryKeys.polls, "category", category, "predictions"],
    queryFn: async () => {
      if (!polls || polls.length === 0) return [];

      const enriched = await Promise.all(
        polls.map(async (poll) => {
          const prediction = transformPollToPrediction(poll);

          if (poll.contractAddress) {
            try {
              const marketInfo = await fetchMarketInfo(poll.contractAddress);
              const totalSharesBigInt = marketInfo.totalShares.reduce(
                (sum, s) => sum + s,
                0n
              );

              if (totalSharesBigInt > 0n) {
                prediction.options = prediction.options.map((opt, idx) => ({
                  ...opt,
                  odds:
                    Number(
                      (marketInfo.totalShares[idx] * 10000n) /
                        totalSharesBigInt
                    ) / 100,
                }));
              }
            } catch {
              // Fall back to API-provided odds on blockchain read failure
            }
          }

          return prediction;
        })
      );

      return enriched;
    },
    enabled: !!category && !!polls && polls.length > 0,
  });
}

// ============================================================
// Cache Invalidation Hook
// ============================================================

/**
 * Returns a function that invalidates all market-related caches
 * for the given market address and poll ID. Useful after a trade
 * or settlement action completes.
 */
export function useInvalidateMarketData(
  marketAddress: string,
  pollId: string
) {
  const queryClient = useQueryClient();

  return () => {
    // Invalidate on-chain market info
    if (marketAddress) {
      queryClient.invalidateQueries({
        queryKey: queryKeys.marketInfo(marketAddress),
      });

      // Invalidate all user positions for this market (broad match)
      queryClient.invalidateQueries({
        queryKey: ["market", "position", marketAddress],
      });
    }

    // Invalidate poll data from the API
    if (pollId) {
      queryClient.invalidateQueries({
        queryKey: queryKeys.poll(pollId),
      });

      queryClient.invalidateQueries({
        queryKey: queryKeys.activity(pollId),
      });

      queryClient.invalidateQueries({
        queryKey: queryKeys.holders(pollId),
      });
    }

    // Invalidate the polls list queries so featured / category views refresh
    queryClient.invalidateQueries({
      queryKey: queryKeys.polls,
    });

    // Invalidate market list caches
    queryClient.invalidateQueries({
      queryKey: queryKeys.allMarkets,
    });

    queryClient.invalidateQueries({
      queryKey: queryKeys.activeMarkets,
    });
  };
}
