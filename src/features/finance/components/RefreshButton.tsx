"use client";

import React, { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { RotateCcw } from "lucide-react";

interface RefetchLikeResult {
  isError?: boolean;
  error?: unknown;
}

interface RefreshButtonProps {
  onRefresh: () => Promise<RefetchLikeResult | RefetchLikeResult[] | unknown>;
  label?: string;
  successMessage?: string;
  errorMessage?: string;
  className?: string;
  size?: "sm" | "default" | "lg" | "icon";
  variant?: "ghost" | "outline" | "default" | "secondary";
}

export function RefreshButton({
  onRefresh,
  label = "Refresh",
  successMessage = "Data refreshed",
  errorMessage = "Failed to refresh data. Please try again.",
  className = "h-8 text-xs",
  size = "sm",
  variant = "ghost",
}: RefreshButtonProps) {
  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleClick = async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    try {
      const result = await onRefresh();
      const results = Array.isArray(result) ? result : [result];
      const hasError = results.some(
        (r) =>
          r &&
          typeof r === "object" &&
          "isError" in r &&
          Boolean((r as RefetchLikeResult).isError),
      );
      if (hasError) {
        toast.error(errorMessage);
      } else {
        toast.success(successMessage);
      }
    } catch {
      toast.error(errorMessage);
    } finally {
      setIsRefreshing(false);
    }
  };

  return (
    <Button
      variant={variant}
      size={size}
      onClick={handleClick}
      disabled={isRefreshing}
      className={className}
    >
      <RotateCcw
        className={`h-3.5 w-3.5 mr-1 ${isRefreshing ? "animate-spin" : ""}`}
      />
      {isRefreshing ? "Refreshing..." : label}
    </Button>
  );
}
