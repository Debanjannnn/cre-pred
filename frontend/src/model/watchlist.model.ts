import mongoose from "mongoose";

const WatchlistSchema = new mongoose.Schema(
  {
    walletAddress: { type: String, required: true },
    pollId: { type: String, required: true },
  },
  { timestamps: true }
);

WatchlistSchema.index({ walletAddress: 1, pollId: 1 }, { unique: true });

export default mongoose.models.Watchlist || mongoose.model("Watchlist", WatchlistSchema);
