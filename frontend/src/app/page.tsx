"use client";

import { useState } from "react";
import { useCategories } from "@/hooks/useQueries";
import { useFeaturedPredictions, usePredictionsByCategory } from "@/hooks/useQueries";
import PredictionsGrid from "@/components/PredictionsGrid";
import CategoryScroll from "@/components/CategoryScroll";
import { TrendingUp, Zap } from "lucide-react";

export default function HomePage() {
  const [selectedCategory, setSelectedCategory] = useState("All");
  const { data: categories = [] } = useCategories();
  const { data: featured = [], isLoading: featuredLoading } = useFeaturedPredictions();
  const { data: categoryPredictions = [], isLoading: categoryLoading } = usePredictionsByCategory(
    selectedCategory === "All" ? "" : selectedCategory
  );

  const displayPredictions = selectedCategory === "All" ? featured : categoryPredictions;

  return (
    <div className="space-y-8">
      {/* Hero */}
      <div className="text-center py-8">
        <h1 className="text-4xl font-bold mb-3">
          <Zap className="inline w-8 h-8 text-blue-500 mr-2" />
          Chomp CRE Market
        </h1>
        <p className="text-gray-400 text-lg max-w-2xl mx-auto">
          AI-powered prediction markets with automated settlement via Chainlink CRE and Gemini AI.
          Trade on outcomes with USDC on Arc Testnet.
        </p>
      </div>

      {/* Featured Section */}
      {featured.length > 0 && selectedCategory === "All" && (
        <div>
          <div className="flex items-center gap-2 mb-4">
            <TrendingUp className="w-5 h-5 text-blue-500" />
            <h2 className="text-xl font-semibold">Featured Markets</h2>
          </div>
          <PredictionsGrid
            predictions={featured.slice(0, 3)}
            loading={featuredLoading}
            title=""
          />
        </div>
      )}

      {/* Category Filter */}
      <CategoryScroll
        categories={categories.map((c: any) => c.name || c)}
        selected={selectedCategory}
        onSelect={setSelectedCategory}
      />

      {/* Markets Grid */}
      <PredictionsGrid
        predictions={displayPredictions}
        loading={categoryLoading || featuredLoading}
        title={selectedCategory === "All" ? "All Markets" : selectedCategory}
      />
    </div>
  );
}
