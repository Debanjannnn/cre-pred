"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePrivy } from "@privy-io/react-auth";
import {
  Menu,
  X,
  Plus,
  LayoutGrid,
  Bookmark,
  Wallet,
  LogOut,
  ChevronDown,
} from "lucide-react";
import { Button } from "@/components/ui/button";

function truncateAddress(address: string): string {
  if (!address) return "";
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

export default function Navbar() {
  const { ready, authenticated, login, logout, user } = usePrivy();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [walletDropdownOpen, setWalletDropdownOpen] = useState(false);

  const walletAddress = user?.wallet?.address || "";

  const navLinks = [
    { href: "/create", label: "Create", icon: Plus },
    { href: "/my-markets", label: "My Markets", icon: LayoutGrid },
    { href: "/watchlist", label: "Watchlist", icon: Bookmark },
  ];

  return (
    <nav className="sticky top-0 z-40 w-full border-b border-gray-800 bg-gray-950/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Logo */}
        <Link href="/" className="flex items-center gap-2 group">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-sm font-bold text-white transition-transform group-hover:scale-105">
            C
          </div>
          <span className="text-lg font-bold text-white">Chomp CRE</span>
        </Link>

        {/* Desktop navigation links */}
        <div className="hidden md:flex items-center gap-1">
          {navLinks.map((link) => {
            const Icon = link.icon;
            return (
              <Link
                key={link.href}
                href={link.href}
                className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-gray-300 transition-colors hover:bg-gray-800 hover:text-white"
              >
                <Icon className="h-4 w-4" />
                {link.label}
              </Link>
            );
          })}
        </div>

        {/* Wallet / Auth section */}
        <div className="hidden md:flex items-center gap-3">
          {ready && authenticated && walletAddress ? (
            <div className="relative">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setWalletDropdownOpen(!walletDropdownOpen)}
                className="flex items-center gap-2"
              >
                <Wallet className="h-4 w-4 text-blue-400" />
                <span className="text-sm">{truncateAddress(walletAddress)}</span>
                <ChevronDown className="h-3 w-3 text-gray-400" />
              </Button>

              {walletDropdownOpen && (
                <>
                  {/* Invisible overlay to catch clicks outside */}
                  <div
                    className="fixed inset-0 z-10"
                    onClick={() => setWalletDropdownOpen(false)}
                  />
                  <div className="absolute right-0 top-full z-20 mt-2 w-48 rounded-lg border border-gray-800 bg-gray-900 p-1 shadow-xl">
                    <div className="px-3 py-2 text-xs text-gray-400">
                      Connected Wallet
                    </div>
                    <div className="px-3 py-1 text-sm text-gray-200 font-mono">
                      {truncateAddress(walletAddress)}
                    </div>
                    <div className="my-1 h-px bg-gray-800" />
                    <button
                      onClick={() => {
                        logout();
                        setWalletDropdownOpen(false);
                      }}
                      className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm text-red-400 hover:bg-gray-800 transition-colors cursor-pointer"
                    >
                      <LogOut className="h-4 w-4" />
                      Disconnect
                    </button>
                  </div>
                </>
              )}
            </div>
          ) : (
            <Button onClick={login} disabled={!ready} size="sm">
              <Wallet className="h-4 w-4" />
              Connect Wallet
            </Button>
          )}
        </div>

        {/* Mobile hamburger */}
        <button
          className="md:hidden flex items-center justify-center rounded-lg p-2 text-gray-300 hover:bg-gray-800 hover:text-white transition-colors cursor-pointer"
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          aria-label="Toggle menu"
        >
          {mobileMenuOpen ? (
            <X className="h-6 w-6" />
          ) : (
            <Menu className="h-6 w-6" />
          )}
        </button>
      </div>

      {/* Mobile menu */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-gray-800 bg-gray-950">
          <div className="space-y-1 px-4 py-4">
            {navLinks.map((link) => {
              const Icon = link.icon;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium text-gray-300 transition-colors hover:bg-gray-800 hover:text-white"
                >
                  <Icon className="h-5 w-5" />
                  {link.label}
                </Link>
              );
            })}

            <div className="my-2 h-px bg-gray-800" />

            {ready && authenticated && walletAddress ? (
              <div className="space-y-2">
                <div className="flex items-center gap-2 px-3 py-2 text-sm text-gray-300">
                  <Wallet className="h-4 w-4 text-blue-400" />
                  <span className="font-mono">
                    {truncateAddress(walletAddress)}
                  </span>
                </div>
                <button
                  onClick={() => {
                    logout();
                    setMobileMenuOpen(false);
                  }}
                  className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium text-red-400 hover:bg-gray-800 transition-colors cursor-pointer"
                >
                  <LogOut className="h-5 w-5" />
                  Disconnect
                </button>
              </div>
            ) : (
              <Button
                onClick={() => {
                  login();
                  setMobileMenuOpen(false);
                }}
                disabled={!ready}
                className="w-full"
                size="sm"
              >
                <Wallet className="h-4 w-4" />
                Connect Wallet
              </Button>
            )}
          </div>
        </div>
      )}
    </nav>
  );
}
