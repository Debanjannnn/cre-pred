import mongoose from "mongoose";

const CommentSchema = new mongoose.Schema(
  {
    pollId: { type: String, required: true, index: true },
    walletAddress: { type: String, required: true },
    userName: { type: String },
    content: { type: String, required: true },
    parentCommentId: { type: mongoose.Schema.Types.ObjectId, default: null },
    likes: [{ type: String }],
    isDeleted: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export default mongoose.models.Comment || mongoose.model("Comment", CommentSchema);
