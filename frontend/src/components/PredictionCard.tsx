"use client";

import React from "react";
import Link from "next/link";
import { Clock, TrendingUp, BarChart3 } from "lucide-react";
import type { Prediction } from "@/lib/predictions";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";

const OPTION_COLORS = [
  { bg: "bg-green-500", text: "text-green-400", bar: "bg-green-500/30" },
  { bg: "bg-red-500", text: "text-red-400", bar: "bg-red-500/30" },
  { bg: "bg-orange-500", text: "text-orange-400", bar: "bg-orange-500/30" },
  { bg: "bg-blue-500", text: "text-blue-400", bar: "bg-blue-500/30" },
];

function getStatusBadgeVariant(
  status: Prediction["status"]
): "success" | "secondary" | "destructive" | "warning" | "default" {
  switch (status) {
    case "active":
      return "success";
    case "settled":
      return "secondary";
    case "cancelled":
      return "destructive";
    case "settlement_requested":
      return "warning";
    case "needs_manual":
      return "warning";
    default:
      return "default";
  }
}

function getStatusLabel(status: Prediction["status"]): string {
  switch (status) {
    case "active":
      return "Active";
    case "settled":
      return "Settled";
    case "cancelled":
      return "Cancelled";
    case "settlement_requested":
      return "Settling";
    case "needs_manual":
      return "Needs Review";
    default:
      return status;
  }
}

function formatTimeRemaining(endTime: string): string {
  const end = new Date(endTime).getTime();
  const now = Date.now();
  const diff = end - now;

  if (diff <= 0) return "Ended";

  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
  const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));

  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

function formatVolume(volume: number): string {
  if (volume >= 1_000_000) return `$${(volume / 1_000_000).toFixed(1)}M`;
  if (volume >= 1_000) return `$${(volume / 1_000).toFixed(1)}K`;
  return `$${volume.toFixed(2)}`;
}

interface PredictionCardProps {
  prediction: Prediction;
}

export default function PredictionCard({ prediction }: PredictionCardProps) {
  const displayOptions = prediction.options.slice(0, 2);
  const totalOdds = prediction.options.reduce((sum, opt) => sum + opt.odds, 0);

  return (
    <Link href={`/market/${prediction.id}`}>
      <Card className="group relative overflow-hidden transition-all duration-200 hover:border-gray-700 hover:shadow-xl hover:shadow-blue-500/5 cursor-pointer h-full flex flex-col">
        {/* Category + Status header */}
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between gap-2">
            <Badge variant="outline" className="text-xs truncate max-w-[60%]">
              {prediction.category}
            </Badge>
            <Badge variant={getStatusBadgeVariant(prediction.status)}>
              {getStatusLabel(prediction.status)}
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="flex-1 space-y-4">
          {/* Question */}
          <h3 className="text-sm font-semibold leading-snug text-white line-clamp-3 group-hover:text-blue-300 transition-colors">
            {prediction.question}
          </h3>

          {/* Options with odds bars */}
          <div className="space-y-2">
            {displayOptions.map((option, index) => {
              const color = OPTION_COLORS[index % OPTION_COLORS.length];
              const percentage =
                totalOdds > 0
                  ? Math.round((option.odds / totalOdds) * 100)
                  : Math.round(100 / prediction.options.length);

              return (
                <div key={index} className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-gray-300 truncate max-w-[70%]">
                      {option.label}
                    </span>
                    <span className={`text-xs font-bold ${color.text}`}>
                      {percentage}%
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-gray-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${color.bg} transition-all duration-500`}
                      style={{ width: `${percentage}%` }}
                    />
                  </div>
                </div>
              );
            })}

            {prediction.options.length > 2 && (
              <p className="text-xs text-gray-500">
                +{prediction.options.length - 2} more option
                {prediction.options.length - 2 > 1 ? "s" : ""}
              </p>
            )}
          </div>
        </CardContent>

        {/* Footer stats */}
        <CardFooter className="pt-3 border-t border-gray-800/50">
          <div className="flex w-full items-center justify-between text-xs text-gray-400">
            <div className="flex items-center gap-1">
              <TrendingUp className="h-3.5 w-3.5" />
              <span>{formatVolume(prediction.totalVolume)}</span>
            </div>
            <div className="flex items-center gap-1">
              <BarChart3 className="h-3.5 w-3.5" />
              <span>{prediction.totalTrades} trades</span>
            </div>
            <div className="flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" />
              <span>{formatTimeRemaining(prediction.endTime)}</span>
            </div>
          </div>
        </CardFooter>
      </Card>
    </Link>
  );
}
