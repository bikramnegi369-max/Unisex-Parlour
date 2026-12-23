"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { hasPermission } from "@/lib/permissions";
import {
  adjustStaffLeaveBalance,
  getStaffLeaveBalanceLedger,
  getStaffLeaveBalances,
  type AdjustLeaveBalancePayload,
} from "../api/leaveBalances.api";

export function useLeaveBalances(
  staffId: string | null | undefined,
  year: number,
  branchId?: string | null,
  enabled = true,
) {
  const { isAuthenticated, user } = useAuth();
  const hasView =
    hasPermission(user, "employees.leaves.view") ||
    hasPermission(user, "employees.leaves.manage");

  return useQuery({
    queryKey: ["leave-balances", staffId ?? null, year, branchId ?? null],
    queryFn: () => getStaffLeaveBalances(staffId!, year, branchId),
    enabled: Boolean(enabled && isAuthenticated && hasView && staffId && year),
  });
}

export function useLeaveBalanceLedger(
  staffId: string | null | undefined,
  options: { year?: number; leavePolicyId?: string | null; limit?: number } = {},
  branchId?: string | null,
  enabled = true,
) {
  const { isAuthenticated, user } = useAuth();
  const hasView =
    hasPermission(user, "employees.leaves.view") ||
    hasPermission(user, "employees.leaves.manage");

  return useQuery({
    queryKey: [
      "leave-balance-ledger",
      staffId ?? null,
      options.year ?? null,
      options.leavePolicyId ?? null,
      options.limit ?? 50,
    ],
    queryFn: () => getStaffLeaveBalanceLedger(staffId!, options, branchId),
    enabled: Boolean(enabled && isAuthenticated && hasView && staffId),
  });
}

export function useAdjustLeaveBalance() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: AdjustLeaveBalancePayload) =>
      adjustStaffLeaveBalance(payload),
    onSuccess: (_result, variables) => {
      queryClient.invalidateQueries({
        queryKey: ["leave-balances", variables.staffId],
      });
      queryClient.invalidateQueries({
        queryKey: ["leave-balance-ledger", variables.staffId],
      });
    },
  });
}
