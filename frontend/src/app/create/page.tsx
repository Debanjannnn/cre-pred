"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { usePrivy } from "@privy-io/react-auth";
import { useFactory } from "@/hooks/useContracts";
import { useCategories } from "@/hooks/useQueries";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, Plus, Trash2, Check } from "lucide-react";

const STEPS = ["Question", "Options", "Resolution", "Details", "Review"];

export default function CreateMarketPage() {
  const router = useRouter();
  const { authenticated, user } = usePrivy();
  const { createMarket } = useFactory();
  const { data: categories = [] } = useCategories();

  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(false);
  const [question, setQuestion] = useState("");
  const [image, setImage] = useState("");
  const [options, setOptions] = useState(["Yes", "No"]);
  const [resolutionCriteria, setResolutionCriteria] = useState("");
  const [resolutionSource, setResolutionSource] = useState("");
  const [category, setCategory] = useState("");
  const [newCategory, setNewCategory] = useState("");
  const [endDate, setEndDate] = useState("");
  const [endTimeStr, setEndTimeStr] = useState("12:00");
  const [success, setSuccess] = useState<{ id: number; address: string } | null>(null);

  const walletAddress = user?.wallet?.address || "";

  const addOption = () => {
    if (options.length < 4) setOptions([...options, ""]);
  };

  const removeOption = (idx: number) => {
    if (options.length > 2) setOptions(options.filter((_, i) => i !== idx));
  };

  const updateOption = (idx: number, val: string) => {
    const newOpts = [...options];
    newOpts[idx] = val;
    setOptions(newOpts);
  };

  const getEndTimestamp = () => {
    if (!endDate) return 0;
    const [h, m] = endTimeStr.split(":").map(Number);
    const d = new Date(endDate);
    d.setHours(h, m, 0, 0);
    return Math.floor(d.getTime() / 1000);
  };

  const canProceed = () => {
    switch (step) {
      case 0: return question.length >= 10;
      case 1: return options.length >= 2 && options.every((o) => o.trim().length > 0);
      case 2: return resolutionCriteria.length >= 20;
      case 3: return (category || newCategory) && endDate && getEndTimestamp() > Date.now() / 1000;
      default: return true;
    }
  };

  const handleCreate = async () => {
    if (!authenticated) return toast.error("Connect your wallet first");
    setLoading(true);

    try {
      const endTimestamp = getEndTimestamp();
      const finalCategory = newCategory || category;

      // Create category if new
      if (newCategory) {
        await fetch("/api/category", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: newCategory, createdBy: walletAddress }),
        });
      }

      // Deploy on-chain
      const result = await createMarket(question, endTimestamp, options);

      // Save to DB
      await fetch("/api/poll", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question,
          category: finalCategory,
          image,
          options: options.map((label) => ({ label, odds: Math.round(10000 / options.length) / 100 })),
          contractAddress: result.address,
          creatorWalletAddress: walletAddress,
          pollEnd: new Date(endTimestamp * 1000).toISOString(),
          resolutionCriteria,
          resolutionSource,
        }),
      });

      setSuccess(result);
      toast.success("Market created!");
    } catch (err: any) {
      toast.error(err.message || "Failed to create market");
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <div className="max-w-lg mx-auto text-center py-16 space-y-6">
        <div className="w-16 h-16 bg-green-500/20 rounded-full flex items-center justify-center mx-auto">
          <Check className="w-8 h-8 text-green-500" />
        </div>
        <h2 className="text-2xl font-bold">Market Created!</h2>
        <p className="text-gray-400">Market #{success.id}</p>
        <p className="text-xs text-gray-500 break-all">{success.address}</p>
        <a
          href={`https://testnet.arcscan.app/address/${success.address}`}
          target="_blank"
          className="text-blue-500 hover:underline text-sm"
        >
          View on ArcScan
        </a>
        <div className="flex gap-3 justify-center pt-4">
          <button onClick={() => router.push("/")} className="px-4 py-2 bg-gray-800 rounded-lg hover:bg-gray-700">
            Home
          </button>
          <button
            onClick={() => { setSuccess(null); setStep(0); setQuestion(""); setOptions(["Yes", "No"]); }}
            className="px-4 py-2 bg-blue-600 rounded-lg hover:bg-blue-700"
          >
            Create Another
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto">
      <h1 className="text-2xl font-bold mb-6">Create Market</h1>

      {/* Progress */}
      <div className="flex items-center gap-2 mb-8">
        {STEPS.map((s, i) => (
          <div key={s} className="flex items-center gap-2">
            <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium ${
              i <= step ? "bg-blue-600 text-white" : "bg-gray-800 text-gray-500"
            }`}>
              {i + 1}
            </div>
            <span className={`text-sm hidden sm:inline ${i <= step ? "text-white" : "text-gray-500"}`}>{s}</span>
            {i < STEPS.length - 1 && <div className="w-8 h-px bg-gray-700" />}
          </div>
        ))}
      </div>

      {/* Step Content */}
      <div className="bg-gray-900 rounded-xl p-6 space-y-4 border border-gray-800">
        {step === 0 && (
          <>
            <label className="block text-sm font-medium text-gray-300">Market Question</label>
            <textarea
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              className="w-full bg-gray-800 rounded-lg p-3 text-white border border-gray-700 min-h-[100px]"
              placeholder="Will ETH reach $10,000 by end of 2026?"
            />
            <p className="text-xs text-gray-500">{question.length}/200 characters (min 10)</p>
            <label className="block text-sm font-medium text-gray-300 mt-4">Image URL (optional)</label>
            <input
              value={image}
              onChange={(e) => setImage(e.target.value)}
              className="w-full bg-gray-800 rounded-lg p-3 text-white border border-gray-700"
              placeholder="https://..."
            />
          </>
        )}

        {step === 1 && (
          <>
            <label className="block text-sm font-medium text-gray-300">Options (2-4)</label>
            {options.map((opt, i) => (
              <div key={i} className="flex gap-2">
                <input
                  value={opt}
                  onChange={(e) => updateOption(i, e.target.value)}
                  className="flex-1 bg-gray-800 rounded-lg p-3 text-white border border-gray-700"
                  placeholder={`Option ${i + 1}`}
                />
                {options.length > 2 && (
                  <button onClick={() => removeOption(i)} className="p-3 text-red-400 hover:text-red-300">
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
            {options.length < 4 && (
              <button onClick={addOption} className="flex items-center gap-2 text-blue-500 hover:text-blue-400 text-sm">
                <Plus className="w-4 h-4" /> Add Option
              </button>
            )}
          </>
        )}

        {step === 2 && (
          <>
            <label className="block text-sm font-medium text-gray-300">Resolution Criteria</label>
            <textarea
              value={resolutionCriteria}
              onChange={(e) => setResolutionCriteria(e.target.value)}
              className="w-full bg-gray-800 rounded-lg p-3 text-white border border-gray-700 min-h-[100px]"
              placeholder="This market resolves based on..."
            />
            <p className="text-xs text-gray-500">{resolutionCriteria.length}/500 (min 20)</p>
            <label className="block text-sm font-medium text-gray-300 mt-4">Source URL (optional)</label>
            <input
              value={resolutionSource}
              onChange={(e) => setResolutionSource(e.target.value)}
              className="w-full bg-gray-800 rounded-lg p-3 text-white border border-gray-700"
              placeholder="https://..."
            />
          </>
        )}

        {step === 3 && (
          <>
            <label className="block text-sm font-medium text-gray-300">Category</label>
            <select
              value={category}
              onChange={(e) => { setCategory(e.target.value); setNewCategory(""); }}
              className="w-full bg-gray-800 rounded-lg p-3 text-white border border-gray-700"
            >
              <option value="">Select category...</option>
              {categories.map((c: any) => (
                <option key={c._id || c.name} value={c.name || c}>{c.name || c}</option>
              ))}
            </select>
            <div className="text-center text-gray-500 text-sm">or create new</div>
            <input
              value={newCategory}
              onChange={(e) => { setNewCategory(e.target.value); setCategory(""); }}
              className="w-full bg-gray-800 rounded-lg p-3 text-white border border-gray-700"
              placeholder="New category name"
            />
            <label className="block text-sm font-medium text-gray-300 mt-4">End Date</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full bg-gray-800 rounded-lg p-3 text-white border border-gray-700"
            />
            <label className="block text-sm font-medium text-gray-300 mt-2">End Time</label>
            <input
              type="time"
              value={endTimeStr}
              onChange={(e) => setEndTimeStr(e.target.value)}
              className="w-full bg-gray-800 rounded-lg p-3 text-white border border-gray-700"
            />
          </>
        )}

        {step === 4 && (
          <div className="space-y-3">
            <h3 className="text-lg font-semibold">Review</h3>
            <div className="space-y-2 text-sm">
              <div><span className="text-gray-400">Question:</span> {question}</div>
              <div><span className="text-gray-400">Options:</span> {options.join(", ")}</div>
              <div><span className="text-gray-400">Category:</span> {newCategory || category}</div>
              <div><span className="text-gray-400">End:</span> {endDate} {endTimeStr}</div>
              <div><span className="text-gray-400">Resolution:</span> {resolutionCriteria}</div>
            </div>
          </div>
        )}
      </div>

      {/* Navigation */}
      <div className="flex justify-between mt-6">
        <button
          onClick={() => setStep(Math.max(0, step - 1))}
          disabled={step === 0}
          className="flex items-center gap-2 px-4 py-2 bg-gray-800 rounded-lg hover:bg-gray-700 disabled:opacity-50"
        >
          <ArrowLeft className="w-4 h-4" /> Back
        </button>

        {step < 4 ? (
          <button
            onClick={() => setStep(step + 1)}
            disabled={!canProceed()}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50"
          >
            Next <ArrowRight className="w-4 h-4" />
          </button>
        ) : (
          <button
            onClick={handleCreate}
            disabled={loading}
            className="flex items-center gap-2 px-6 py-2 bg-green-600 rounded-lg hover:bg-green-700 disabled:opacity-50"
          >
            {loading ? "Creating..." : "Create Market"}
          </button>
        )}
      </div>
    </div>
  );
}
