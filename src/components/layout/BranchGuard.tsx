"use client";

import React from "react";
import { Building2, RefreshCw, AlertCircle } from "lucide-react";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { useBranches } from "@/features/branches/hooks/useBranches";
import { useBranchContext } from "@/hooks/useBranchContext";
import { hasBranchAccess } from "@/lib/permissions";
import { Button } from "@/components/ui/button";
import type { Branch } from "@/types/branch";

export interface BranchGuardProps {
  children: React.ReactNode;
  /**
   * When true, requires a single concrete branch to be active (cannot be "All Branches").
   * Essential for transactional workflows like POS billing, cash register, or day closures.
   */
  requireSpecificBranch?: boolean;
  /**
   * Optional custom fallback when branch context is missing.
   */
  fallback?: React.ReactNode;
}

/**
 * Multi-tenant branch context guard.
 * Prevents branch-scoped pages and mutations from failing with "No active branch selected"
 * by verifying active branch access and prompting org-wide users to pick a branch when required.
 */
export default function BranchGuard({
  children,
  requireSpecificBranch = false,
  fallback,
}: BranchGuardProps) {
  const { user } = useAuth();
  const { branches, isLoading, isError, refetch, isRefetching } = useBranches();
  const { currentBranchId, isAllBranchesSelected, selectBranch } =
    useBranchContext();

  const accessibleActiveBranches = branches.filter(
    (b: Branch) => b.isActive && hasBranchAccess(user, b.id),
  );

  if (isLoading) {
    return (
      <div className="flex min-h-[45vh] items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="h-7 w-7 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          <p className="text-xs font-medium text-muted-foreground">
            Loading branch context...
          </p>
        </div>
      </div>
    );
  }

  if (isError && accessibleActiveBranches.length === 0) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center px-4">
        <div className="max-w-md w-full rounded-2xl border border-border bg-card p-6 text-center shadow-sm">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
            <AlertCircle className="h-6 w-6" />
          </div>
          <h2 className="text-base font-bold text-foreground">
            Unable to load branches
          </h2>
          <p className="mt-1.5 text-xs text-muted-foreground leading-relaxed">
            Branch context is required for this workspace. Please retry loading
            your assigned locations.
          </p>
          <Button
            type="button"
            size="sm"
            onClick={() => void refetch()}
            disabled={isRefetching}
            className="mt-5 cursor-pointer gap-2"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isRefetching ? "animate-spin" : ""}`}
            />
            Retry
          </Button>
        </div>
      </div>
    );
  }

  if (accessibleActiveBranches.length === 0) {
    if (fallback) return <>{fallback}</>;

    return (
      <div className="flex min-h-[50vh] items-center justify-center px-4">
        <div className="max-w-md w-full rounded-2xl border border-border bg-card p-6 text-center shadow-sm">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400">
            <Building2 className="h-6 w-6" />
          </div>
          <h2 className="text-base font-bold text-foreground">
            No Active Branch Assigned
          </h2>
          <p className="mt-1.5 text-xs text-muted-foreground leading-relaxed">
            Your account does not currently have access to any active branch
            location. Contact your organization administrator to assign a branch.
          </p>
        </div>
      </div>
    );
  }

  const hasValidCurrentBranch =
    currentBranchId !== null &&
    accessibleActiveBranches.some((b) => b.id === currentBranchId);

  if (requireSpecificBranch && (isAllBranchesSelected || !hasValidCurrentBranch)) {
    if (fallback) return <>{fallback}</>;

    return (
      <div className="flex min-h-[55vh] items-center justify-center px-4">
        <div className="max-w-md w-full rounded-2xl border border-border bg-card p-6 text-center shadow-sm">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <Building2 className="h-6 w-6" />
          </div>
          <h2 className="text-lg font-bold text-foreground">
            Select a Branch to Continue
          </h2>
          <p className="mt-1.5 text-xs text-muted-foreground leading-relaxed">
            This operation requires a specific branch location rather than{" "}
            <span className="font-semibold text-foreground">All Branches</span>.
            Choose a branch below:
          </p>
          <div className="mt-5 grid gap-2 text-left max-h-60 overflow-y-auto">
            {accessibleActiveBranches.map((branch) => (
              <button
                key={branch.id}
                type="button"
                onClick={() => selectBranch(branch.id)}
                className="flex items-center justify-between w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-xs font-semibold text-foreground hover:border-primary/50 hover:bg-primary/5 transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2 truncate">
                  <Building2 className="h-4 w-4 text-primary shrink-0" />
                  <span className="truncate">{branch.name}</span>
                </span>
                <span className="text-[11px] font-medium text-primary shrink-0">
                  Select
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
