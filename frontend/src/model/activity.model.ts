import mongoose from "mongoose";

const ActivitySchema = new mongoose.Schema(
  {
    pollId: { type: String, required: true, index: true },
    walletAddress: { type: String, required: true, index: true },
    userName: { type: String },
    action: { type: String, required: true, enum: ["bought", "sold", "claimed", "created", "settlement_requested"] },
    optionLabel: { type: String },
    optionIndex: { type: Number },
    amount: { type: Number },
    txHash: { type: String },
  },
  { timestamps: true }
);

export default mongoose.models.Activity || mongoose.model("Activity", ActivitySchema);
