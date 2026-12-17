"use client";

import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { onlineManager } from "@tanstack/react-query";
import {
  isChunkLoadError,
  reportBoundaryError,
} from "@/lib/errors/errorBoundaryUtils";

/**
 * Captures browser errors that React Error Boundaries cannot catch:
 * - Unhandled Promise rejections (async functions, event handlers, background fetches)
 * - Global window runtime errors outside React's render tree
 * - Stale deployment chunk load failures during async navigation
 *
 * Also synchronizes browser online/offline state with TanStack Query's onlineManager.
 */
export function GlobalUnhandledErrorGuard() {
  const lastChunkToastAtRef = useRef<number>(0);

  useEffect(() => {
    if (typeof window === "undefined") return;

    // Sync initial and subsequent connectivity with TanStack Query
    onlineManager.setOnline(navigator.onLine);
    const handleOnline = () => onlineManager.setOnline(true);
    const handleOffline = () => onlineManager.setOnline(false);

    const handleWindowError = (event: ErrorEvent) => {
      const err = event.error ?? new Error(event.message || "Unhandled window error");

      // Ignore benign ResizeObserver loop notifications emitted by browsers/charts
      if (
        typeof event.message === "string" &&
        event.message.includes("ResizeObserver loop")
      ) {
        return;
      }

      const errorId = reportBoundaryError(err, {
        boundaryName: "WindowError",
        source: "window-error",
      });

      if (isChunkLoadError(err)) {
        const now = Date.now();
        if (now - lastChunkToastAtRef.current > 10_000) {
          lastChunkToastAtRef.current = now;
          toast.error("App update detected. Reload to load the latest version.", {
            action: {
              label: "Reload",
              onClick: () => window.location.reload(),
            },
            duration: 10_000,
          });
        }
        return;
      }

      if (process.env.NODE_ENV !== "production") {
        toast.error(`Unhandled error (${errorId}): ${err.message}`);
      }
    };

    const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason;

      // Axios / React Query mutations handle their own errors when awaited; avoid noisy duplicates
      // unless it's a chunk load error or an unawaited runtime bug.
      if (isChunkLoadError(reason)) {
        reportBoundaryError(reason, {
          boundaryName: "UnhandledRejectionChunk",
          source: "unhandled-rejection",
        });
        const now = Date.now();
        if (now - lastChunkToastAtRef.current > 10_000) {
          lastChunkToastAtRef.current = now;
          toast.error("A new version is available. Please reload the page.", {
            action: {
              label: "Reload",
              onClick: () => window.location.reload(),
            },
            duration: 10_000,
          });
        }
        return;
      }

      reportBoundaryError(reason, {
        boundaryName: "UnhandledPromiseRejection",
        source: "unhandled-rejection",
      });
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    window.addEventListener("error", handleWindowError);
    window.addEventListener("unhandledrejection", handleUnhandledRejection);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("error", handleWindowError);
      window.removeEventListener("unhandledrejection", handleUnhandledRejection);
    };
  }, []);

  return null;
}

export default GlobalUnhandledErrorGuard;
