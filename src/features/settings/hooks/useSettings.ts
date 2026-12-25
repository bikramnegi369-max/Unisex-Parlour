"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getScopeQueryKey } from "@/lib/api/queryKeys";
import { useBranchContext } from "@/hooks/useBranchContext";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { hasPermission } from "@/lib/permissions";
import {
  createHoliday,
  createLeavePolicy,
  deactivateLeavePolicy,
  deleteHoliday,
  getBackupStatus,
  getBranchSettings,
  getEffectiveSettings,
  getOrganizationSettings,
  listExports,
  listHolidays,
  listLeavePolicies,
  requestExport,
  resolveCalendarRange,
  updateBranchSettings,
  updateHoliday,
  updateLeavePolicy,
  updateOrganizationSettings,
} from "../api/settings.api";
import type { ExportDomain, ExportFormat } from "../types/settings.types";
import type {
  CreateHolidayFormValues,
  CreateLeavePolicyFormValues,
  UpdateLeavePolicyFormValues,
} from "../schemas/settings.schema";

export function useOrganizationSettings(enabled = true) {
  return useQuery({
    queryKey: getScopeQueryKey("settings-organization", null),
    queryFn: getOrganizationSettings,
    enabled,
  });
}

export function useUpdateOrganizationSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: Record<string, unknown>) => updateOrganizationSettings(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["settings-organization"] });
      queryClient.invalidateQueries({ queryKey: ["settings-effective"] });
      queryClient.invalidateQueries({ queryKey: ["branches"] });
    },
  });
}

export function useBranchSettings(branchId: string | null, enabled = true) {
  return useQuery({
    queryKey: getScopeQueryKey("settings-branch", branchId),
    queryFn: () => getBranchSettings(branchId!),
    enabled: enabled && Boolean(branchId),
  });
}

export function useUpdateBranchSettings(branchId: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: Record<string, unknown>) => updateBranchSettings(branchId!, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["settings-branch"] });
      queryClient.invalidateQueries({ queryKey: ["settings-effective"] });
      queryClient.invalidateQueries({ queryKey: ["branches"] });
      queryClient.invalidateQueries({ queryKey: ["staff-roster"], refetchType: "all" });
      queryClient.invalidateQueries({ queryKey: ["staff-availability"], refetchType: "all" });
      queryClient.invalidateQueries({ queryKey: ["calendar-staff-availability"], refetchType: "all" });
    },
  });
}

export function useEffectiveSettings(branchId: string | null, enabled = true) {
  return useQuery({
    queryKey: getScopeQueryKey("settings-effective", branchId),
    queryFn: () => getEffectiveSettings(branchId),
    enabled,
  });
}

export function useHolidays(branchId: string | null, enabled = true) {
  return useQuery({
    queryKey: getScopeQueryKey("settings-holidays", branchId),
    queryFn: () => listHolidays(branchId),
    enabled,
  });
}

export function useCreateHoliday() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateHolidayFormValues) => createHoliday(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["settings-holidays"] });
      queryClient.invalidateQueries({ queryKey: ["settings-effective"] });
      queryClient.invalidateQueries({ queryKey: ["settings-calendar-resolve"] });
    },
  });
}

export function useUpdateHoliday() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: Partial<Omit<CreateHolidayFormValues, "branchId">>;
    }) => updateHoliday(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["settings-holidays"] });
      queryClient.invalidateQueries({ queryKey: ["settings-effective"] });
      queryClient.invalidateQueries({ queryKey: ["settings-calendar-resolve"] });
    },
  });
}

export function useDeleteHoliday() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteHoliday(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["settings-holidays"] });
      queryClient.invalidateQueries({ queryKey: ["settings-effective"] });
      queryClient.invalidateQueries({ queryKey: ["settings-calendar-resolve"] });
    },
  });
}

export function useResolvedCalendarDay(
  branchId: string | null | undefined,
  date: string | null | undefined,
  enabled = true,
) {
  return useQuery({
    queryKey: ["settings-calendar-resolve", branchId ?? null, date ?? null],
    queryFn: async () => {
      const res = await resolveCalendarRange(branchId!, date!, date!);
      return res.days?.[0] ?? null;
    },
    enabled: Boolean(enabled && branchId && date),
    staleTime: 60_000,
  });
}

export function useResolvedCalendarRange(
  branchId: string | null | undefined,
  startDate: string | null | undefined,
  endDate: string | null | undefined,
  enabled = true,
) {
  return useQuery({
    queryKey: [
      "settings-calendar-resolve",
      branchId ?? null,
      startDate ?? null,
      endDate ?? null,
    ],
    queryFn: () => resolveCalendarRange(branchId!, startDate!, endDate!),
    enabled: Boolean(
      enabled && branchId && startDate && endDate && startDate <= endDate,
    ),
    staleTime: 60_000,
  });
}

export function useLeavePolicies(branchId: string | null, enabled = true) {
  return useQuery({
    queryKey: getScopeQueryKey("settings-leave-policies", branchId),
    queryFn: () => listLeavePolicies(branchId),
    enabled,
  });
}

export function useCreateLeavePolicy() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateLeavePolicyFormValues) => createLeavePolicy(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["settings-leave-policies"] });
    },
  });
}

export function useUpdateLeavePolicy() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: UpdateLeavePolicyFormValues;
    }) => updateLeavePolicy(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["settings-leave-policies"] });
    },
  });
}

export function useDeactivateLeavePolicy() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deactivateLeavePolicy(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["settings-leave-policies"] });
    },
  });
}

export function useExports() {
  const { getBranchQueryKey } = useBranchContext();
  const { isAuthenticated, user } = useAuth();
  return useQuery({
    queryKey: getBranchQueryKey("settings-exports"),
    queryFn: listExports,
    enabled: isAuthenticated && hasPermission(user, "settings.backups"),
  });
}

export function useRequestExport() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      domain: ExportDomain;
      format: ExportFormat;
      idempotencyKey?: string;
    }) => requestExport(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["settings-exports"] });
    },
  });
}

export function useBackupStatus() {
  return useQuery({
    queryKey: ["settings-backups-status"],
    queryFn: getBackupStatus,
  });
}
