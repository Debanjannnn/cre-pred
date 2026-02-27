"use client";

import React from "react";
import { Inbox } from "lucide-react";
import type { Prediction } from "@/lib/predictions";
import PredictionCard from "@/components/PredictionCard";
import { Skeleton } from "@/components/ui/skeleton";

interface PredictionsGridProps {
  predictions: Prediction[];
  loading: boolean;
  title: string;
}

function LoadingSkeleton() {
  return (
    <div className="rounded-xl border border-gray-800 bg-gray-900 p-6 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <Skeleton className="h-5 w-20" />
        <Skeleton className="h-5 w-16" />
      </div>

      {/* Question */}
      <div className="space-y-2">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-3/4" />
      </div>

      {/* Option bars */}
      <div className="space-y-3">
        <div className="space-y-1">
          <div className="flex justify-between">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-3 w-8" />
          </div>
          <Skeleton className="h-2 w-full" />
        </div>
        <div className="space-y-1">
          <div className="flex justify-between">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-3 w-8" />
          </div>
          <Skeleton className="h-2 w-full" />
        </div>
      </div>

      {/* Footer */}
      <div className="flex justify-between pt-3 border-t border-gray-800/50">
        <Skeleton className="h-3 w-16" />
        <Skeleton className="h-3 w-20" />
        <Skeleton className="h-3 w-14" />
      </div>
    </div>
  );
}

export default function PredictionsGrid({
  predictions,
  loading,
  title,
}: PredictionsGridProps) {
  return (
    <section className="space-y-6">
      {/* Section title */}
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold text-white">{title}</h2>
        {!loading && (
          <span className="text-sm text-gray-400">
            {predictions.length} market{predictions.length !== 1 ? "s" : ""}
          </span>
        )}
      </div>

      {/* Loading state */}
      {loading && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <LoadingSkeleton key={i} />
          ))}
        </div>
      )}

      {/* Empty state */}
      {!loading && predictions.length === 0 && (
        <div className="flex flex-col items-center justify-center rounded-xl border border-gray-800 bg-gray-900/50 py-16 px-6">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-gray-800 mb-4">
            <Inbox className="h-7 w-7 text-gray-500" />
          </div>
          <h3 className="text-lg font-semibold text-gray-300 mb-1">
            No markets found
          </h3>
          <p className="text-sm text-gray-500 text-center max-w-sm">
            There are no prediction markets matching your criteria. Try
            adjusting your filters or create a new market.
          </p>
        </div>
      )}

      {/* Predictions grid */}
      {!loading && predictions.length > 0 && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {predictions.map((prediction) => (
            <PredictionCard key={prediction.id} prediction={prediction} />
          ))}
        </div>
      )}
    </section>
  );
}
