"use client";

import { PageHeaderBanner } from "@/components/ui/page-header-banner";
import { useHorizontalHoverScroll } from "@/hooks/useHorizontalHoverScroll";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { format, isValid, parseISO } from "date-fns";
import { toast } from "sonner";
import {
  BarChart3,
  DollarSign,
  Users,
  UserCheck,
  Scissors,
  Package,
} from "lucide-react";
import PermissionGate from "@/components/layout/PermissionGate";
import { ReportsFilterParams } from "@/features/reports/types/reports.types";
import {
  useReportsOverview,
  useRevenueReport,
  useStaffPerformanceReport,
  useCustomerRetentionReport,
  useServiceAnalyticsReport,
  useInventoryReport,
} from "@/features/reports/hooks/useReports";
import { reportsApi } from "@/features/reports/api/reports.api";
import {
  ReportsFilterBar,
  RefreshStatus,
  resolvePresetRange,
} from "@/features/reports/components/ReportsFilterBar";
import { OverviewReportView } from "@/features/reports/components/OverviewReportView";
import { RevenueReportView } from "@/features/reports/components/RevenueReportView";
import { StaffPerformanceReportView } from "@/features/reports/components/StaffPerformanceReportView";
import { CustomerRetentionReportView } from "@/features/reports/components/CustomerRetentionReportView";
import { ServiceAnalyticsReportView } from "@/features/reports/components/ServiceAnalyticsReportView";
import { InventoryReportView } from "@/features/reports/components/InventoryReportView";
import { useBranchContext } from "@/hooks/useBranchContext";

type ReportTab =
  | "overview"
  | "revenue"
  | "staff"
  | "retention"
  | "services"
  | "inventory";

const VALID_REPORT_TABS: readonly ReportTab[] = [
  "overview",
  "revenue",
  "staff",
  "retention",
  "services",
  "inventory",
];

const REPORT_TAB_LABELS: Record<ReportTab, string> = {
  overview: "Overview report",
  revenue: "Revenue & Collections report",
  staff: "Staff Performance report",
  retention: "Customer Retention report",
  services: "Service Analytics report",
  inventory: "Inventory & Stock report",
};

const VALID_COMPARE_WITH: readonly NonNullable<
  ReportsFilterParams["compareWith"]
>[] = ["previous_period", "previous_year", "none"];

function isValidDateParam(value: string | null): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = parseISO(value);
  return isValid(parsed) && format(parsed, "yyyy-MM-dd") === value;
}

function parseReportsUrlState(
  searchParams: { get(name: string): string | null } | null,
  fallbackFilters: ReportsFilterParams,
): { tab: ReportTab; filters: ReportsFilterParams } {
  const tabParam = searchParams?.get("tab");
  const tab = VALID_REPORT_TABS.includes(tabParam as ReportTab)
    ? (tabParam as ReportTab)
    : "overview";

  const startParam = searchParams?.get("startDate") ?? null;
  const endParam = searchParams?.get("endDate") ?? null;
  const hasValidRange =
    isValidDateParam(startParam) &&
    isValidDateParam(endParam) &&
    startParam <= endParam;

  const compareParam = searchParams?.get("compareWith");
  const compareWith = VALID_COMPARE_WITH.includes(
    compareParam as NonNullable<ReportsFilterParams["compareWith"]>,
  )
    ? (compareParam as NonNullable<ReportsFilterParams["compareWith"]>)
    : fallbackFilters.compareWith;

  return {
    tab,
    filters: {
      startDate: hasValidRange ? startParam : fallbackFilters.startDate,
      endDate: hasValidRange ? endParam : fallbackFilters.endDate,
      compareWith,
    },
  };
}

const initialPagination = {
  revenuePage: 1,
  revenueLimit: 10,
  staffPage: 1,
  staffLimit: 10,
  retentionPage: 1,
  retentionLimit: 10,
  servicesPage: 1,
  servicesLimit: 10,
  categoryPage: 1,
  categoryLimit: 10,
  lowStockPage: 1,
  lowStockLimit: 10,
  movementPage: 1,
  movementLimit: 10,
};

type PaginationState = typeof initialPagination & { branchKey: string };

const resetReportPagination = (current: PaginationState): PaginationState => ({
  ...current,
  revenuePage: 1,
  staffPage: 1,
  retentionPage: 1,
  servicesPage: 1,
  categoryPage: 1,
  lowStockPage: 1,
  movementPage: 1,
});

export default function ReportsPage() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [defaultFilters] = useState<ReportsFilterParams>(() => ({
    ...resolvePresetRange("last30"),
    compareWith: "previous_period",
  }));

  const [activeTab, setActiveTab] = useState<ReportTab>(
    () => parseReportsUrlState(searchParams, defaultFilters).tab,
  );
  const { containerProps: tabScrollProps } =
    useHorizontalHoverScroll<HTMLDivElement>();
  const [isExporting, setIsExporting] = useState(false);
  const [refreshStatus, setRefreshStatus] = useState<RefreshStatus>("idle");
  const refreshResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const { branchKey } = useBranchContext();
  const [pagination, setPagination] = useState<PaginationState>({
    ...initialPagination,
    branchKey,
  });
  const activePagination =
    pagination.branchKey === branchKey
      ? pagination
      : { ...initialPagination, branchKey };

  const [filters, setFilters] = useState<ReportsFilterParams>(
    () => parseReportsUrlState(searchParams, defaultFilters).filters,
  );

  const searchParamsKey = searchParams?.toString() ?? "";
  const lastWrittenQueryRef = useRef<string | null>(null);
  const lastSyncedQueryRef = useRef<string>(searchParamsKey);

  const syncUrlParams = useCallback(
    (nextTab: ReportTab, nextFilters: ReportsFilterParams) => {
      const params = new URLSearchParams(searchParams?.toString() ?? "");

      if (nextTab === "overview") params.delete("tab");
      else params.set("tab", nextTab);

      params.set("startDate", nextFilters.startDate);
      params.set("endDate", nextFilters.endDate);

      if (
        !nextFilters.compareWith ||
        nextFilters.compareWith === "previous_period"
      ) {
        params.delete("compareWith");
      } else {
        params.set("compareWith", nextFilters.compareWith);
      }

      const query = params.toString();
      lastWrittenQueryRef.current = query;
      router.replace(query ? `${pathname}?${query}` : pathname, {
        scroll: false,
      });
    },
    [pathname, router, searchParams],
  );

  // Sync back from URL when the user navigates via browser Back/Forward or external links.
  useEffect(() => {
    if (searchParamsKey === lastSyncedQueryRef.current) return;
    lastSyncedQueryRef.current = searchParamsKey;

    if (lastWrittenQueryRef.current === searchParamsKey) {
      lastWrittenQueryRef.current = null;
      return;
    }

    const parsed = parseReportsUrlState(searchParams, defaultFilters);
    setActiveTab(parsed.tab);
    setFilters(parsed.filters);
    setPagination((prev) => resetReportPagination({ ...prev, branchKey }));
  }, [branchKey, defaultFilters, searchParams, searchParamsKey]);

  useEffect(() => {
    return () => {
      if (refreshResetTimerRef.current) {
        clearTimeout(refreshResetTimerRef.current);
      }
    };
  }, []);

  const handleTabChange = (nextTab: ReportTab) => {
    if (refreshResetTimerRef.current) {
      clearTimeout(refreshResetTimerRef.current);
      refreshResetTimerRef.current = null;
    }
    setRefreshStatus("idle");
    setActiveTab(nextTab);
    syncUrlParams(nextTab, filters);
  };

  const handleFilterChange = (nextFilters: ReportsFilterParams) => {
    setFilters(nextFilters);
    setPagination(resetReportPagination(activePagination));
    syncUrlParams(activeTab, nextFilters);
  };

  const updatePage = (key: keyof typeof initialPagination, page: number) => {
    setPagination({ ...activePagination, [key]: page });
  };

  const updatePageSize = (
    pageKey: keyof typeof initialPagination,
    limitKey: keyof typeof initialPagination,
    limit: number,
  ) => {
    setPagination({ ...activePagination, [pageKey]: 1, [limitKey]: limit });
  };

  const revenueParams = {
    ...filters,
    page: activePagination.revenuePage,
    limit: activePagination.revenueLimit,
  };
  const staffParams = {
    ...filters,
    page: activePagination.staffPage,
    limit: activePagination.staffLimit,
  };
  const retentionParams = {
    ...filters,
    page: activePagination.retentionPage,
    limit: activePagination.retentionLimit,
  };
  const servicesParams = {
    ...filters,
    page: activePagination.servicesPage,
    limit: activePagination.servicesLimit,
    categoryPage: activePagination.categoryPage,
    categoryLimit: activePagination.categoryLimit,
  };
  const inventoryParams = {
    ...filters,
    lowStockPage: activePagination.lowStockPage,
    lowStockLimit: activePagination.lowStockLimit,
    movementPage: activePagination.movementPage,
    movementLimit: activePagination.movementLimit,
  };

  // Queries (only active tab query executes)
  const overviewQuery = useReportsOverview(filters, activeTab === "overview");
  const revenueQuery = useRevenueReport(revenueParams, activeTab === "revenue");
  const staffQuery = useStaffPerformanceReport(
    staffParams,
    activeTab === "staff",
  );
  const retentionQuery = useCustomerRetentionReport(
    retentionParams,
    activeTab === "retention",
  );
  const servicesQuery = useServiceAnalyticsReport(
    servicesParams,
    activeTab === "services",
  );
  const inventoryQuery = useInventoryReport(
    inventoryParams,
    activeTab === "inventory",
  );

  const isActiveFetching = Boolean(
    (activeTab === "overview" && overviewQuery.isFetching) ||
    (activeTab === "revenue" && revenueQuery.isFetching) ||
    (activeTab === "staff" && staffQuery.isFetching) ||
    (activeTab === "retention" && retentionQuery.isFetching) ||
    (activeTab === "services" && servicesQuery.isFetching) ||
    (activeTab === "inventory" && inventoryQuery.isFetching),
  );

  const isActiveLoading = Boolean(
    (activeTab === "overview" && overviewQuery.isLoading) ||
    (activeTab === "revenue" && revenueQuery.isLoading) ||
    (activeTab === "staff" && staffQuery.isLoading) ||
    (activeTab === "retention" && retentionQuery.isLoading) ||
    (activeTab === "services" && servicesQuery.isLoading) ||
    (activeTab === "inventory" && inventoryQuery.isLoading),
  );

  const isBackgroundRefreshing = isActiveFetching && !isActiveLoading;

  const scheduleRefreshStatusReset = (delayMs: number) => {
    if (refreshResetTimerRef.current) {
      clearTimeout(refreshResetTimerRef.current);
    }
    refreshResetTimerRef.current = setTimeout(() => {
      setRefreshStatus("idle");
      refreshResetTimerRef.current = null;
    }, delayMs);
  };

  const handleRefresh = async () => {
    if (refreshResetTimerRef.current) {
      clearTimeout(refreshResetTimerRef.current);
      refreshResetTimerRef.current = null;
    }
    setRefreshStatus("refreshing");

    const tabLabel = REPORT_TAB_LABELS[activeTab];
    let result;
    if (activeTab === "overview") result = await overviewQuery.refetch();
    else if (activeTab === "revenue") result = await revenueQuery.refetch();
    else if (activeTab === "staff") result = await staffQuery.refetch();
    else if (activeTab === "retention") result = await retentionQuery.refetch();
    else if (activeTab === "services") result = await servicesQuery.refetch();
    else if (activeTab === "inventory") result = await inventoryQuery.refetch();

    if (result?.isError || result?.error) {
      setRefreshStatus("error");
      toast.error(`Failed to refresh ${tabLabel}. Please try again.`);
      scheduleRefreshStatusReset(3500);
    } else {
      setRefreshStatus("success");
      toast.success(`${tabLabel} refreshed`);
      scheduleRefreshStatusReset(2500);
    }
  };

  const handleExportCsv = async () => {
    if (activeTab !== "revenue" && activeTab !== "inventory") return;
    try {
      setIsExporting(true);
      const csvString = await reportsApi.exportReportCsv(activeTab, filters);
      const blob = new Blob([csvString], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute(
        "download",
        `${activeTab}-report-${filters.startDate}-to-${filters.endDate}.csv`,
      );
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      console.error("Export CSV failed", err);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="space-y-6 p-6">
      {/* Header */}
      <PageHeaderBanner
        title="Reports & Salon Intelligence"
        description="Authoritative business performance, revenue integrity, staff productivity, and retention analytics."
        icon={BarChart3}
      />

      {/* Global Filter Bar */}
      <ReportsFilterBar
        filters={filters}
        onFilterChange={handleFilterChange}
        onRefresh={handleRefresh}
        onExportCsv={handleExportCsv}
        exportable={activeTab === "revenue" || activeTab === "inventory"}
        isExporting={isExporting}
        isFetching={isActiveFetching}
        refreshStatus={refreshStatus}
      />

      {/* Navigation Tabs */}
      <div className="border-b border-border bg-card/60 backdrop-blur-xs rounded-2xl p-1.5 shadow-xs">
        <div
          {...tabScrollProps}
          className="flex space-x-1 overflow-x-auto no-scrollbar scroll-smooth"
        >
          <button
            type="button"
            aria-pressed={activeTab === "overview"}
            onClick={() => handleTabChange("overview")}
            className={`flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl transition-all duration-150 whitespace-nowrap shrink-0 ${
              activeTab === "overview"
                ? "bg-primary text-primary-foreground shadow-xs shadow-primary/25"
                : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
            }`}
          >
            <BarChart3 className="h-4 w-4" />
            <span>Overview</span>
          </button>

          <PermissionGate permission="reports.revenue.view">
            <button
              type="button"
              aria-pressed={activeTab === "revenue"}
              onClick={() => handleTabChange("revenue")}
              className={`flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl transition-all duration-150 whitespace-nowrap shrink-0 ${
                activeTab === "revenue"
                  ? "bg-primary text-primary-foreground shadow-xs shadow-primary/25"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
              }`}
            >
              <DollarSign className="h-4 w-4" />
              <span>Revenue & Collections</span>
            </button>
          </PermissionGate>

          <PermissionGate permission="reports.performance.view">
            <button
              type="button"
              aria-pressed={activeTab === "staff"}
              onClick={() => handleTabChange("staff")}
              className={`flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl transition-all duration-150 whitespace-nowrap shrink-0 ${
                activeTab === "staff"
                  ? "bg-primary text-primary-foreground shadow-xs shadow-primary/25"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
              }`}
            >
              <Users className="h-4 w-4" />
              <span>Staff Performance</span>
            </button>
          </PermissionGate>

          <PermissionGate permission="reports.retention.view">
            <button
              type="button"
              aria-pressed={activeTab === "retention"}
              onClick={() => handleTabChange("retention")}
              className={`flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl transition-all duration-150 whitespace-nowrap shrink-0 ${
                activeTab === "retention"
                  ? "bg-primary text-primary-foreground shadow-xs shadow-primary/25"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
              }`}
            >
              <UserCheck className="h-4 w-4" />
              <span>Customer Retention</span>
            </button>
          </PermissionGate>

          <PermissionGate permission="reports.services.view">
            <button
              type="button"
              aria-pressed={activeTab === "services"}
              onClick={() => handleTabChange("services")}
              className={`flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl transition-all duration-150 whitespace-nowrap shrink-0 ${
                activeTab === "services"
                  ? "bg-primary text-primary-foreground shadow-xs shadow-primary/25"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
              }`}
            >
              <Scissors className="h-4 w-4" />
              <span>Service Analytics</span>
            </button>
          </PermissionGate>

          <PermissionGate permission="reports.inventory.view">
            <button
              type="button"
              aria-pressed={activeTab === "inventory"}
              onClick={() => handleTabChange("inventory")}
              className={`flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl transition-all duration-150 whitespace-nowrap shrink-0 ${
                activeTab === "inventory"
                  ? "bg-primary text-primary-foreground shadow-xs shadow-primary/25"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
              }`}
            >
              <Package className="h-4 w-4" />
              <span>Inventory & Stock</span>
            </button>
          </PermissionGate>
        </div>
      </div>

      {/* Tab Panels */}
      <div
        className="relative pt-2"
        aria-busy={isActiveFetching}
        data-refreshing={isBackgroundRefreshing}
      >
        {isBackgroundRefreshing && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 z-10 h-0.5 overflow-hidden rounded-full bg-primary/15"
          >
            <div className="h-full w-full animate-pulse bg-linear-to-r from-transparent via-primary to-transparent" />
          </div>
        )}
        <div
          className={`transition-opacity duration-200 ${
            isBackgroundRefreshing ? "opacity-70" : "opacity-100"
          }`}
        >
          {activeTab === "overview" && (
            <OverviewReportView
              data={overviewQuery.data}
              isLoading={overviewQuery.isLoading}
              onNavigateTab={(tab) => handleTabChange(tab as ReportTab)}
            />
          )}

          {activeTab === "revenue" && (
            <PermissionGate permission="reports.revenue.view">
              <RevenueReportView
                data={revenueQuery.data}
                isLoading={revenueQuery.isLoading}
                onPageChange={(page) => updatePage("revenuePage", page)}
                onPageSizeChange={(limit) =>
                  updatePageSize("revenuePage", "revenueLimit", limit)
                }
              />
            </PermissionGate>
          )}

          {activeTab === "staff" && (
            <PermissionGate permission="reports.performance.view">
              <StaffPerformanceReportView
                data={staffQuery.data}
                isLoading={staffQuery.isLoading}
                onPageChange={(page) => updatePage("staffPage", page)}
                onPageSizeChange={(limit) =>
                  updatePageSize("staffPage", "staffLimit", limit)
                }
              />
            </PermissionGate>
          )}

          {activeTab === "retention" && (
            <PermissionGate permission="reports.retention.view">
              <CustomerRetentionReportView
                data={retentionQuery.data}
                isLoading={retentionQuery.isLoading}
                onPageChange={(page) => updatePage("retentionPage", page)}
                onPageSizeChange={(limit) =>
                  updatePageSize("retentionPage", "retentionLimit", limit)
                }
              />
            </PermissionGate>
          )}

          {activeTab === "services" && (
            <PermissionGate permission="reports.services.view">
              <ServiceAnalyticsReportView
                data={servicesQuery.data}
                isLoading={servicesQuery.isLoading}
                onServicesPageChange={(page) =>
                  updatePage("servicesPage", page)
                }
                onServicesPageSizeChange={(limit) =>
                  updatePageSize("servicesPage", "servicesLimit", limit)
                }
                onCategoriesPageChange={(page) =>
                  updatePage("categoryPage", page)
                }
                onCategoriesPageSizeChange={(limit) =>
                  updatePageSize("categoryPage", "categoryLimit", limit)
                }
              />
            </PermissionGate>
          )}

          {activeTab === "inventory" && (
            <PermissionGate permission="reports.inventory.view">
              <InventoryReportView
                data={inventoryQuery.data}
                isLoading={inventoryQuery.isLoading}
                onLowStockPageChange={(page) =>
                  updatePage("lowStockPage", page)
                }
                onLowStockPageSizeChange={(limit) =>
                  updatePageSize("lowStockPage", "lowStockLimit", limit)
                }
                onMovementPageChange={(page) =>
                  updatePage("movementPage", page)
                }
                onMovementPageSizeChange={(limit) =>
                  updatePageSize("movementPage", "movementLimit", limit)
                }
              />
            </PermissionGate>
          )}
        </div>
      </div>
    </div>
  );
}
