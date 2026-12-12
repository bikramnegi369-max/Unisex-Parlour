import { useQuery } from "@tanstack/react-query";
import { getLeaves, getLeave, getLeaveConflicts, type LeaveApiScope } from "../api/leaves.api";
import { useBranchContext } from "@/hooks/useBranchContext";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { hasPermission } from "@/lib/permissions";
import type { LeaveListQuery } from "../types/leaves.types";

export function useLeaves(
  params: LeaveListQuery = {},
  options?: { enabled?: boolean; scope?: LeaveApiScope }
) {
  const { currentBranchId, getBranchQueryKey } = useBranchContext();
  const { isAuthenticated, user } = useAuth();

  const isOrgWide = user?.hasOrgWideAccess === true;
  const hasViewPermission = hasPermission(user, "employees.leaves.view");
  const effectiveScope: LeaveApiScope =
    isOrgWide && (options?.scope === "all" || currentBranchId === null) ? "all" : "current";

  const isBaseEnabled =
    isAuthenticated && hasViewPermission && (currentBranchId !== null || isOrgWide);
  const isEnabled = isBaseEnabled && (options?.enabled !== false);

  const queryKey =
    effectiveScope === "all"
      ? ["leaves", { scope: "organization" }, params]
      : getBranchQueryKey("leaves", [params]);

  return useQuery({
    queryKey,
    queryFn: () => getLeaves(params, effectiveScope),
    enabled: isEnabled,
  });
}

export function useLeave(id: string | undefined, options?: { scope?: LeaveApiScope }) {
  const { currentBranchId, getBranchQueryKey } = useBranchContext();
  const { isAuthenticated, user } = useAuth();

  const isOrgWide = user?.hasOrgWideAccess === true;
  const hasViewPermission = hasPermission(user, "employees.leaves.view");
  const effectiveScope: LeaveApiScope =
    isOrgWide && (options?.scope === "all" || currentBranchId === null) ? "all" : "current";

  const isEnabled = isAuthenticated && hasViewPermission && !!id && (currentBranchId !== null || isOrgWide);

  const queryKey =
    effectiveScope === "all"
      ? ["leave", { scope: "organization" }, id || ""]
      : getBranchQueryKey("leave", [id || ""]);

  return useQuery({
    queryKey,
    queryFn: () => getLeave(id!, effectiveScope),
    enabled: isEnabled,
  });
}

export function useLeaveConflicts(
  id: string | undefined,
  options?: { enabled?: boolean; scope?: LeaveApiScope }
) {
  const { currentBranchId, getBranchQueryKey } = useBranchContext();
  const { isAuthenticated, user } = useAuth();

  const isOrgWide = user?.hasOrgWideAccess === true;
  const hasAccessPermission =
    hasPermission(user, "employees.leaves.manage") ||
    hasPermission(user, "employees.leaves.view");
  const effectiveScope: LeaveApiScope =
    isOrgWide && (options?.scope === "all" || currentBranchId === null) ? "all" : "current";

  const isEnabled =
    isAuthenticated &&
    hasAccessPermission &&
    Boolean(id) &&
    (currentBranchId !== null || isOrgWide) &&
    options?.enabled !== false;

  const queryKey =
    effectiveScope === "all"
      ? ["leaveConflicts", { scope: "organization" }, id || ""]
      : getBranchQueryKey("leaveConflicts", [id || ""]);

  return useQuery({
    queryKey,
    queryFn: () => getLeaveConflicts(id!, effectiveScope),
    enabled: isEnabled,
    staleTime: 5_000,
  });
}
