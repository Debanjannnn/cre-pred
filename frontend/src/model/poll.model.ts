import mongoose from "mongoose";

const PollSchema = new mongoose.Schema(
  {
    question: { type: String, required: true },
    category: { type: String, required: true },
    image: { type: String },
    options: [
      {
        label: { type: String, required: true },
        odds: { type: Number, default: 50 },
      },
    ],
    status: { type: String, default: "active", enum: ["active", "settled", "cancelled", "settlement_requested", "needs_manual"] },
    contractAddress: { type: String, required: true },
    creatorWalletAddress: { type: String, required: true },
    creatorName: { type: String },
    totalVolume: { type: Number, default: 0 },
    totalTrades: { type: Number, default: 0 },
    pollEnd: { type: Date, required: true },
    resolutionCriteria: { type: String },
    resolutionSource: { type: String },
    winningOptionIndices: [{ type: Number }],
    settlementStatus: { type: String, enum: ["pending", "requested", "settled", "needs_manual", ""], default: "" },
  },
  { timestamps: true }
);

export default mongoose.models.Poll || mongoose.model("Poll", PollSchema);
