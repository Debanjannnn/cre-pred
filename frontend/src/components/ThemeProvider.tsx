"use client";

import React from "react";

interface ThemeProviderProps {
  children: React.ReactNode;
}

export default function ThemeProvider({ children }: ThemeProviderProps) {
  return <div className="dark min-h-screen bg-gray-950 text-gray-100">{children}</div>;
}
