"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Home,
  RefreshCw,
  RotateCcw,
  WifiOff,
  Sparkles,
} from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  buildErrorDiagnosticPayload,
  classifyError,
  getSafeDisplayMessage,
  isChunkLoadError,
  isSafeInternalPath,
  type ErrorCategory,
} from "@/lib/errors/errorBoundaryUtils";

export interface ErrorFallbackProps {
  error: (Error & { digest?: string }) | null;
  reset?: () => void;
  errorId?: string;
  boundaryName?: string;
  /**
   * "full" = full-screen standalone layout (root error / providers fallback)
   * "shell" = centered inside the dashboard main content area
   * "section" = compact card for isolated widgets / panels
   */
  variant?: "full" | "shell" | "section";
  title?: string;
  description?: string;
  homeHref?: string | null;
  homeLabel?: string;
  pathname?: string;
}

const CATEGORY_COPY: Record<ErrorCategory, { title: string; badge: string }> = {
  chunk_load: {
    title: "Application update required",
    badge: "Update Available",
  },
  network: {
    title: "Connection interrupted",
    badge: "Network Error",
  },
  auth: {
    title: "Session verification needed",
    badge: "Authentication",
  },
  permission: {
    title: "Access restricted",
    badge: "Authorization",
  },
  not_found: {
    title: "Resource unavailable",
    badge: "Not Found",
  },
  runtime: {
    title: "Something went wrong",
    badge: "Application Error",
  },
};

export function ErrorFallback({
  error,
  reset,
  errorId = "ERR-UNTRACKED",
  boundaryName,
  variant = "shell",
  title,
  description,
  homeHref = "/dashboard",
  homeLabel = "Back to Workspace",
  pathname,
}: ErrorFallbackProps) {
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  const [showDetails, setShowDetails] = useState(false);

  const category = classifyError(error);
  const isChunk = isChunkLoadError(error);
  const copy = CATEGORY_COPY[category];
  const resolvedTitle = title ?? copy.title;
  const resolvedDescription =
    description ?? getSafeDisplayMessage(error, category);

  const safeHomeHref = isSafeInternalPath(homeHref) ? homeHref : "/login";
  const isDev = process.env.NODE_ENV !== "production";

  const handlePrimaryAction = () => {
    if (isChunk || !reset) {
      if (typeof window !== "undefined") {
        window.location.reload();
      }
      return;
    }
    reset();
  };

  const handleGoBack = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
      return;
    }
    router.push(safeHomeHref);
  };

  const handleCopyDiagnostics = async () => {
    const payload = buildErrorDiagnosticPayload(error, errorId, {
      boundaryName,
      digest: error?.digest,
      pathname,
    });
    const text = JSON.stringify(payload, null, 2);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API unavailable in restricted contexts
    }
  };

  const Icon =
    category === "network"
      ? WifiOff
      : category === "chunk_load"
        ? Sparkles
        : AlertTriangle;

  const isSection = variant === "section";

  return (
    <div
      role="alert"
      aria-live="assertive"
      className={cn(
        "relative flex items-center justify-center px-4",
        variant === "full" &&
          "min-h-screen bg-background py-12 overflow-hidden",
        variant === "shell" && "min-h-[65vh] py-10",
        variant === "section" && "py-6",
      )}
    >
      {variant === "full" && (
        <>
          <div className="absolute inset-0 -z-20 h-full w-full bg-[radial-gradient(#e2e8f0_1px,transparent_1px)] dark:bg-[radial-gradient(#1e293b_1px,transparent_1px)] bg-size-[24px_24px] mask-[radial-gradient(ellipse_60%_50%_at_50%_50%,#000_70%,transparent_100%)] pointer-events-none" />
          <div className="absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 -z-10 h-96 w-96 rounded-full bg-destructive/10 blur-[100px] pointer-events-none" />
        </>
      )}

      <div
        className={cn(
          "w-full rounded-2xl border border-border/80 bg-card text-card-foreground shadow-sm",
          isSection ? "max-w-lg p-6" : "max-w-xl p-8 shadow-xl",
        )}
      >
        <div className="flex flex-col items-center text-center">
          <div
            className={cn(
              "flex items-center justify-center rounded-2xl mb-4",
              isSection ? "h-11 w-11" : "h-14 w-14",
              category === "chunk_load"
                ? "bg-primary/10 text-primary ring-4 ring-primary/10"
                : "bg-destructive/10 text-destructive ring-4 ring-destructive/10",
            )}
          >
            <Icon className={isSection ? "h-5 w-5" : "h-7 w-7"} />
          </div>

          <span className="inline-flex items-center rounded-full border border-border bg-muted/60 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-2">
            {copy.badge}
          </span>

          <h1
            className={cn(
              "font-bold tracking-tight text-foreground",
              isSection ? "text-lg" : "text-2xl",
            )}
          >
            {resolvedTitle}
          </h1>

          <p className="mt-2 text-sm text-muted-foreground max-w-md leading-relaxed">
            {resolvedDescription}
          </p>

          {/* Reference ID + Copy Diagnostics */}
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2 rounded-xl border border-border/70 bg-muted/40 px-3 py-2 text-xs">
            <span className="text-muted-foreground">Reference ID:</span>
            <code className="font-mono font-semibold text-foreground select-all">
              {errorId}
            </code>
            {error?.digest && (
              <span className="text-muted-foreground/80 font-mono">
                ({error.digest})
              </span>
            )}
            <button
              type="button"
              onClick={handleCopyDiagnostics}
              className="ml-1 inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold text-primary hover:bg-primary/10 transition-colors cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="h-3 w-3" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" />
                  Copy Details
                </>
              )}
            </button>
          </div>

          {/* Recovery Actions */}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            <Button
              type="button"
              onClick={handlePrimaryAction}
              size={isSection ? "sm" : "lg"}
              className="cursor-pointer gap-2"
            >
              <RefreshCw className="h-4 w-4" />
              {isChunk || !reset ? "Reload Application" : "Try Again"}
            </Button>

            {!isSection && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  onClick={handleGoBack}
                  className="cursor-pointer gap-2"
                >
                  <ArrowLeft className="h-4 w-4" />
                  Go Back
                </Button>

                <Link
                  href={safeHomeHref}
                  className={cn(
                    buttonVariants({ variant: "ghost", size: "lg" }),
                    "gap-2",
                  )}
                >
                  <Home className="h-4 w-4" />
                  {homeLabel}
                </Link>
              </>
            )}

            {isSection && reset && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => window.location.reload()}
                className="cursor-pointer gap-1.5"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reload Page
              </Button>
            )}
          </div>

          {/* Developer-only expandable stack trace */}
          {isDev && error && (
            <div className="mt-6 w-full text-left">
              <button
                type="button"
                onClick={() => setShowDetails((prev) => !prev)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground cursor-pointer"
              >
                {showDetails ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
                Technical Details (Dev Only)
              </button>
              {showDetails && (
                <pre className="mt-2 max-h-48 overflow-auto rounded-xl border border-border bg-muted/60 p-3 text-[11px] font-mono text-foreground whitespace-pre-wrap wrap-break-word">
                  {error.stack || error.message}
                </pre>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
