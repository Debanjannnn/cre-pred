"use client";

import React, { useRef } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

interface CategoryScrollProps {
  categories: string[];
  selected: string;
  onSelect: (category: string) => void;
}

export default function CategoryScroll({
  categories,
  selected,
  onSelect,
}: CategoryScrollProps) {
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const scroll = (direction: "left" | "right") => {
    const container = scrollContainerRef.current;
    if (!container) return;
    const scrollAmount = 200;
    container.scrollBy({
      left: direction === "left" ? -scrollAmount : scrollAmount,
      behavior: "smooth",
    });
  };

  const allCategories = ["All", ...categories];

  return (
    <div className="relative group">
      {/* Left scroll button */}
      <button
        onClick={() => scroll("left")}
        className="absolute left-0 top-1/2 z-10 -translate-y-1/2 hidden group-hover:flex h-8 w-8 items-center justify-center rounded-full bg-gray-800 border border-gray-700 text-gray-300 shadow-lg hover:bg-gray-700 hover:text-white transition-all cursor-pointer"
        aria-label="Scroll left"
      >
        <ChevronLeft className="h-4 w-4" />
      </button>

      {/* Scrollable container */}
      <div
        ref={scrollContainerRef}
        className="flex items-center gap-2 overflow-x-auto scrollbar-hide px-1 py-1"
        style={{
          scrollbarWidth: "none",
          msOverflowStyle: "none",
        }}
      >
        {allCategories.map((category) => {
          const isActive = selected === category;
          return (
            <button
              key={category}
              onClick={() => onSelect(category)}
              className={cn(
                "flex-shrink-0 rounded-full px-4 py-2 text-sm font-medium transition-all duration-200 cursor-pointer whitespace-nowrap",
                isActive
                  ? "bg-blue-600 text-white shadow-md shadow-blue-600/25"
                  : "bg-gray-800 text-gray-300 hover:bg-gray-700 hover:text-white border border-gray-700/50"
              )}
            >
              {category}
            </button>
          );
        })}
      </div>

      {/* Right scroll button */}
      <button
        onClick={() => scroll("right")}
        className="absolute right-0 top-1/2 z-10 -translate-y-1/2 hidden group-hover:flex h-8 w-8 items-center justify-center rounded-full bg-gray-800 border border-gray-700 text-gray-300 shadow-lg hover:bg-gray-700 hover:text-white transition-all cursor-pointer"
        aria-label="Scroll right"
      >
        <ChevronRight className="h-4 w-4" />
      </button>
    </div>
  );
}
