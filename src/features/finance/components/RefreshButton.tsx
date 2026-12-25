"use client";

import React, { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { AlertCircle, CheckCircle2, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";

export type RefreshStatus = "idle" | "refreshing" | "success" | "error";

interface RefetchLikeResult {
  isError?: boolean;
  error?: unknown;
}

interface RefreshButtonProps {
  onRefresh: () => Promise<RefetchLikeResult | RefetchLikeResult[] | unknown>;
  isFetching?: boolean;
  label?: string;
  successMessage?: string;
  errorMessage?: string;
  showToast?: boolean;
  className?: string;
  size?: "sm" | "default" | "lg" | "icon";
  variant?: "ghost" | "outline" | "default" | "secondary";
}

export function RefreshButton({
  onRefresh,
  isFetching = false,
  label = "Refresh",
  successMessage = "Data refreshed",
  errorMessage = "Failed to refresh data. Please try again.",
  showToast = true,
  className,
}: RefreshButtonProps) {
  const [status, setStatus] = useState<RefreshStatus>("idle");
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (resetTimerRef.current) {
        clearTimeout(resetTimerRef.current);
      }
    };
  }, []);

  const scheduleReset = (delayMs: number) => {
    if (resetTimerRef.current) {
      clearTimeout(resetTimerRef.current);
    }
    resetTimerRef.current = setTimeout(() => {
      setStatus("idle");
      resetTimerRef.current = null;
    }, delayMs);
  };

  const handleClick = async () => {
    if (status === "refreshing" || isFetching) return;
    if (resetTimerRef.current) {
      clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }

    setStatus("refreshing");
    try {
      const result = await onRefresh();
      const results = Array.isArray(result) ? result : [result];
      const hasError = results.some(
        (r) =>
          r &&
          typeof r === "object" &&
          (("isError" in r && Boolean((r as RefetchLikeResult).isError)) ||
            ("error" in r && Boolean((r as RefetchLikeResult).error))),
      );

      if (hasError) {
        setStatus("error");
        if (showToast) toast.error(errorMessage);
        scheduleReset(3500);
      } else {
        setStatus("success");
        if (showToast) toast.success(successMessage);
        scheduleReset(2500);
      }
    } catch {
      setStatus("error");
      if (showToast) toast.error(errorMessage);
      scheduleReset(3500);
    }
  };

  const effectiveStatus: RefreshStatus =
    isFetching || status === "refreshing" ? "refreshing" : status;
  const isBusy = effectiveStatus === "refreshing";

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={isBusy}
      aria-busy={isBusy}
      aria-live="polite"
      data-refresh-status={effectiveStatus}
      title={label}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-80 h-8 shrink-0",
        effectiveStatus === "success"
          ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
          : effectiveStatus === "error"
            ? "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-400"
            : effectiveStatus === "refreshing"
              ? "border-primary/40 bg-primary/5 text-primary animate-pulse"
              : "border-border bg-background hover:bg-muted text-foreground",
        className,
      )}
    >
      {effectiveStatus === "success" ? (
        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
      ) : effectiveStatus === "error" ? (
        <AlertCircle className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
      ) : (
        <RefreshCw className={cn("h-3.5 w-3.5", isBusy && "animate-spin")} />
      )}
      <span>
        {effectiveStatus === "refreshing"
          ? "Refreshing..."
          : effectiveStatus === "success"
            ? "Refreshed"
            : effectiveStatus === "error"
              ? "Failed"
              : label}
      </span>
    </button>
  );
}

interface FinanceShimmerBarProps {
  active: boolean;
  className?: string;
}

export function FinanceShimmerBar({
  active,
  className,
}: FinanceShimmerBarProps) {
  if (!active) return null;
  return (
    <div
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute inset-x-0 top-0 z-10 h-0.5 overflow-hidden rounded-full bg-primary/15",
        className,
      )}
    >
      <div className="h-full w-full animate-pulse bg-linear-to-r from-transparent via-primary to-transparent" />
    </div>
  );
}
