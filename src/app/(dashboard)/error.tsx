"use client";

import React, { useEffect, useId, useRef } from "react";
import { usePathname } from "next/navigation";
import { useQueryErrorResetBoundary } from "@tanstack/react-query";
import { ErrorFallback } from "@/components/errors/ErrorFallback";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { useBranchContext } from "@/hooks/useBranchContext";
import { resolveDefaultRouteEntry } from "@/lib/permissions/routePermissions";
import { reportBoundaryError } from "@/lib/errors/errorBoundaryUtils";

interface DashboardErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

/**
 * Dashboard-shell error boundary.
 * Renders inside DashboardLayout so Sidebar and Header remain interactive.
 * Automatically recovers when the user navigates to a new route or switches branch.
 */
export default function DashboardError({ error, reset }: DashboardErrorProps) {
  const pathname = usePathname();
  const { user } = useAuth();
  const { currentBranchId } = useBranchContext();
  const { reset: resetQueries } = useQueryErrorResetBoundary();
  const reactId = useId();
  const errorId = error?.digest
    ? `ERR-${error.digest}`
    : `ERR-${reactId.replace(/[^a-zA-Z0-9]/g, "").toUpperCase() || "DASH"}`;

  const initialKeyRef = useRef({ pathname, currentBranchId });

  useEffect(() => {
    reportBoundaryError(error, {
      errorId,
      boundaryName: "DashboardSegmentError",
      pathname: pathname ?? undefined,
      branchId: currentBranchId,
      userId: user?.id ?? null,
      digest: error?.digest,
      source: "react-boundary",
    });
  }, [error, errorId, pathname, currentBranchId, user?.id]);

  // Auto-reset if the user clicks a different Sidebar route or switches branch while in error state
  useEffect(() => {
    if (
      initialKeyRef.current.pathname !== pathname ||
      initialKeyRef.current.currentBranchId !== currentBranchId
    ) {
      resetQueries();
      reset();
    }
  }, [pathname, currentBranchId, reset, resetQueries]);

  const defaultRoute = resolveDefaultRouteEntry(user);
  const homeHref = defaultRoute?.path ?? "/dashboard";
  const homeLabel = defaultRoute
    ? defaultRoute.path === "/dashboard"
      ? "Back to Dashboard"
      : `Go to ${defaultRoute.label}`
    : "Back to Workspace";

  const handleReset = () => {
    resetQueries();
    reset();
  };

  return (
    <ErrorFallback
      error={error}
      errorId={errorId}
      reset={handleReset}
      boundaryName="DashboardSegmentError"
      variant="shell"
      homeHref={homeHref}
      homeLabel={homeLabel}
      pathname={pathname ?? undefined}
    />
  );
}
