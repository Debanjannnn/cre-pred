export interface Prediction {
  id: string;
  question: string;
  category: string;
  image?: string;
  options: { label: string; odds: number }[];
  status: "active" | "settled" | "cancelled" | "settlement_requested" | "needs_manual";
  contractAddress: string;
  creatorWalletAddress: string;
  creatorName?: string;
  totalVolume: number;
  totalTrades: number;
  endTime: string;
  createdAt: string;
  resolutionCriteria?: string;
  resolutionSource?: string;
  winningOptionIndices?: number[];
  settlementStatus?: string;
}

export interface PollFromAPI {
  _id: string;
  question: string;
  category: string;
  image?: string;
  options: { label: string; odds?: number }[];
  status: string;
  contractAddress: string;
  creatorWalletAddress: string;
  creatorName?: string;
  totalVolume: number;
  totalTrades: number;
  pollEnd: string;
  createdAt: string;
  resolutionCriteria?: string;
  resolutionSource?: string;
  winningOptionIndices?: number[];
  settlementStatus?: string;
}

export function transformPollToPrediction(poll: PollFromAPI): Prediction {
  const options = poll.options.map((opt) => ({
    label: opt.label,
    odds: opt.odds ?? Math.round(10000 / poll.options.length) / 100,
  }));

  const volume = poll.totalVolume || 0;

  return {
    id: poll._id,
    question: poll.question,
    category: poll.category,
    image: poll.image,
    options,
    status: poll.status as Prediction["status"],
    contractAddress: poll.contractAddress,
    creatorWalletAddress: poll.creatorWalletAddress,
    creatorName: poll.creatorName,
    totalVolume: volume,
    totalTrades: poll.totalTrades || 0,
    endTime: poll.pollEnd,
    createdAt: poll.createdAt,
    resolutionCriteria: poll.resolutionCriteria,
    resolutionSource: poll.resolutionSource,
    winningOptionIndices: poll.winningOptionIndices,
    settlementStatus: poll.settlementStatus,
  };
}
