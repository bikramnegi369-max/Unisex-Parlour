import { useQuery } from "@tanstack/react-query";
import { reportsApi } from "../api/reports.api";
import {
  ReportsFilterParams,
  PaginatedReportParams,
  ServiceAnalyticsReportParams,
  InventoryReportParams,
} from "../types/reports.types";
import { useBranchContext } from "@/hooks/useBranchContext";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { hasPermission, hasAnyPermission } from "@/lib/permissions";

export function useReportsOverview(params: ReportsFilterParams, enabled = true) {
  const { branchKey } = useBranchContext();
  const { isAuthenticated, user } = useAuth();
  const canViewAnyReport = hasAnyPermission(user, [
    "reports.revenue.view",
    "reports.performance.view",
    "reports.retention.view",
    "reports.services.view",
    "reports.inventory.view",
  ]);
  return useQuery({
    queryKey: ["reports", branchKey, "overview", params] as const,
    queryFn: () => reportsApi.getOverview(params),
    enabled: Boolean(params.startDate && params.endDate && enabled && isAuthenticated && canViewAnyReport),
    staleTime: 60 * 1000,
  });
}

export function useRevenueReport(params: PaginatedReportParams, enabled = true) {
  const { branchKey } = useBranchContext();
  const { isAuthenticated, user } = useAuth();
  return useQuery({
    queryKey: ["reports", branchKey, "revenue", params] as const,
    queryFn: () => reportsApi.getRevenueReport(params),
    enabled: Boolean(params.startDate && params.endDate && enabled && isAuthenticated && hasPermission(user, "reports.revenue.view")),
    staleTime: 60 * 1000,
  });
}

export function useStaffPerformanceReport(params: PaginatedReportParams, enabled = true) {
  const { branchKey } = useBranchContext();
  const { isAuthenticated, user } = useAuth();
  return useQuery({
    queryKey: ["reports", branchKey, "staff", params] as const,
    queryFn: () => reportsApi.getStaffPerformanceReport(params),
    enabled: Boolean(params.startDate && params.endDate && enabled && isAuthenticated && hasPermission(user, "reports.performance.view")),
    staleTime: 60 * 1000,
  });
}

export function useCustomerRetentionReport(params: PaginatedReportParams, enabled = true) {
  const { branchKey } = useBranchContext();
  const { isAuthenticated, user } = useAuth();
  return useQuery({
    queryKey: ["reports", branchKey, "retention", params] as const,
    queryFn: () => reportsApi.getCustomerRetentionReport(params),
    enabled: Boolean(params.startDate && params.endDate && enabled && isAuthenticated && hasPermission(user, "reports.retention.view")),
    staleTime: 60 * 1000,
  });
}

export function useServiceAnalyticsReport(params: ServiceAnalyticsReportParams, enabled = true) {
  const { branchKey } = useBranchContext();
  const { isAuthenticated, user } = useAuth();
  return useQuery({
    queryKey: ["reports", branchKey, "services", params] as const,
    queryFn: () => reportsApi.getServiceAnalyticsReport(params),
    enabled: Boolean(params.startDate && params.endDate && enabled && isAuthenticated && hasPermission(user, "reports.services.view")),
    staleTime: 60 * 1000,
  });
}

export function useInventoryReport(params: InventoryReportParams, enabled = true) {
  const { branchKey } = useBranchContext();
  const { isAuthenticated, user } = useAuth();
  return useQuery({
    queryKey: ["reports", branchKey, "inventory", params] as const,
    queryFn: () => reportsApi.getInventoryReport(params),
    enabled: Boolean(params.startDate && params.endDate && enabled && isAuthenticated && hasPermission(user, "reports.inventory.view")),
    staleTime: 60 * 1000,
  });
}
