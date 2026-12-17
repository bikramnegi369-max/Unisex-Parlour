"use client";

import React, { useEffect, useId } from "react";
import { usePathname } from "next/navigation";
import { useQueryErrorResetBoundary } from "@tanstack/react-query";
import { ErrorFallback } from "@/components/errors/ErrorFallback";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { resolveDefaultRouteEntry } from "@/lib/permissions/routePermissions";
import { reportBoundaryError } from "@/lib/errors/errorBoundaryUtils";

interface RootSegmentErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

/**
 * Next.js App Router root-segment error boundary.
 * Catches errors in public/auth/root pages while preserving RootLayout & Providers.
 */
export default function RootSegmentError({ error, reset }: RootSegmentErrorProps) {
  const pathname = usePathname();
  const { user, isAuthenticated } = useAuth();
  const { reset: resetQueries } = useQueryErrorResetBoundary();
  const reactId = useId();
  const errorId = error?.digest
    ? `ERR-${error.digest}`
    : `ERR-${reactId.replace(/[^a-zA-Z0-9]/g, "").toUpperCase() || "ROOT"}`;

  useEffect(() => {
    reportBoundaryError(error, {
      errorId,
      boundaryName: "RootSegmentError",
      pathname: pathname ?? undefined,
      userId: user?.id ?? null,
      digest: error?.digest,
      source: "react-boundary",
    });
  }, [error, errorId, pathname, user?.id]);

  const defaultRoute = isAuthenticated ? resolveDefaultRouteEntry(user) : null;
  const homeHref = defaultRoute?.path ?? (isAuthenticated ? "/dashboard" : "/login");
  const homeLabel = defaultRoute
    ? defaultRoute.path === "/dashboard"
      ? "Back to Dashboard"
      : `Go to ${defaultRoute.label}`
    : isAuthenticated
      ? "Back to Workspace"
      : "Go to Sign In";

  const handleReset = () => {
    resetQueries();
    reset();
  };

  return (
    <ErrorFallback
      error={error}
      errorId={errorId}
      reset={handleReset}
      boundaryName="RootSegmentError"
      variant="full"
      homeHref={homeHref}
      homeLabel={homeLabel}
      pathname={pathname ?? undefined}
    />
  );
}
