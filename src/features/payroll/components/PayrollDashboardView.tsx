"use client";

import React, { useState, useMemo, useRef, useEffect } from "react";
import Link from "next/link";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  payrollApi,
  PayrollRecord,
  PayrollPeriod,
  SkippedStaffInfo,
} from "../api/payroll.api";
import { useDebounce } from "@/hooks/useDebounce";
import { useBranchContext } from "@/hooks/useBranchContext";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { hasPermission } from "@/lib/permissions";
import { SalaryStructureManager } from "./SalaryStructureManager";
import { CalculationBreakdownDialog } from "./CalculationBreakdownDialog";
import { PayrollPaymentDialog } from "./PayrollPaymentDialog";
import { DataTable } from "@/components/ui/data-table/DataTable";
import type { ColumnDef } from "@tanstack/react-table";
import { Button } from "@/components/ui/button";
import { PageHeaderBanner } from "@/components/ui/page-header-banner";
import { SectionTabs } from "@/components/ui/section-tabs";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Dialog } from "@/components/ui/dialog";
import { ErrorState } from "@/components/ui/error-state";
import {
  AlertTriangle,
  Wallet,
  CheckCircle2,
  Play,
  CreditCard,
  Plus,
  RefreshCw,
  FileText,
  Search,
  DollarSign,
  Users,
  ShieldAlert,
  Calendar,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  X,
  FilePenLine,
  Printer,
} from "lucide-react";
import { toast } from "sonner";
import { getErrorMessage } from "@/lib/api/errors";

const MONTH_SHORT_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const MONTH_FULL_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function PeriodArchivePopover({
  periods,
  selectedPeriodId,
  isOlderSelected,
  onSelect,
  onCreatePeriod,
  isCreatingPeriod,
}: {
  periods: PayrollPeriod[];
  selectedPeriodId: string;
  isOlderSelected: boolean;
  onSelect: (p: PayrollPeriod) => void;
  onCreatePeriod?: (year: number, month: number) => void;
  isCreatingPeriod?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);

  const years = useMemo(() => {
    const unique = Array.from(new Set(periods.map((p) => p.year))).sort(
      (a, b) => b - a,
    );
    return unique;
  }, [periods]);

  const [activeYear, setActiveYear] = useState<number>(
    () => years[0] ?? new Date().getFullYear(),
  );

  const effectiveYear = years.includes(activeYear)
    ? activeYear
    : (years[0] ?? new Date().getFullYear());

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const selectedPeriod = periods.find(
    (p) => (p._id || p.id) === selectedPeriodId,
  );

  const filteredPeriods = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    return periods.filter((p) => {
      const shortMonth = (MONTH_SHORT_NAMES[p.month - 1] || "").toLowerCase();
      const fullMonth = (MONTH_FULL_NAMES[p.month - 1] || "").toLowerCase();
      return (
        p.monthYear.toLowerCase().includes(q) ||
        shortMonth.includes(q) ||
        fullMonth.includes(q) ||
        String(p.year).includes(q) ||
        p.status.toLowerCase().includes(q)
      );
    });
  }, [periods, search]);

  const statusDot = (status: PayrollPeriod["status"], selected: boolean) => {
    if (selected) return "bg-primary-foreground";
    if (status === "closed") return "bg-emerald-500";
    if (status === "processing") return "bg-amber-500";
    return "bg-sky-500";
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label="Browse all payroll periods"
        className={`inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold rounded-lg border transition-all ${
          isOlderSelected && selectedPeriod
            ? "border-primary bg-primary/10 text-primary"
            : "border-border bg-background text-muted-foreground hover:bg-muted"
        }`}
      >
        <span>
          {isOlderSelected && selectedPeriod
            ? selectedPeriod.monthYear
            : `All Periods (${periods.length})`}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div className="absolute left-0 top-full mt-2 z-50 w-72 rounded-xl border bg-popover text-popover-foreground shadow-lg p-3 space-y-3">
          {/* Search */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search month, year, status..."
              className="h-8 pl-8 text-xs"
              autoFocus
            />
          </div>

          {search.trim() ? (
            <div className="max-h-52 overflow-y-auto space-y-1">
              {filteredPeriods.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-4">
                  No matching periods
                </p>
              ) : (
                filteredPeriods.map((p) => {
                  const pId = p._id || p.id || "";
                  const isSelected = pId === selectedPeriodId;
                  return (
                    <button
                      key={pId}
                      type="button"
                      onClick={() => {
                        onSelect(p);
                        setOpen(false);
                        setSearch("");
                      }}
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                        isSelected
                          ? "bg-primary text-primary-foreground"
                          : "hover:bg-muted"
                      }`}
                    >
                      <span>{p.monthYear}</span>
                      <span className="inline-flex items-center gap-1.5 text-[11px] capitalize opacity-85">
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${statusDot(
                            p.status,
                            isSelected,
                          )}`}
                        />
                        {p.status}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          ) : (
            <>
              {/* Year Tabs */}
              <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                {years.map((yr) => (
                  <button
                    key={yr}
                    type="button"
                    onClick={() => setActiveYear(yr)}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors shrink-0 ${
                      yr === effectiveYear
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted/60 text-muted-foreground hover:bg-muted"
                    }`}
                  >
                    {yr}
                  </button>
                ))}
              </div>

              {/* 3x4 Month Grid */}
              <div className="grid grid-cols-3 gap-1.5">
                {MONTH_SHORT_NAMES.map((label, idx) => {
                  const monthNum = idx + 1;
                  const period = periods.find(
                    (p) => p.year === effectiveYear && p.month === monthNum,
                  );
                  if (!period) {
                    if (!onCreatePeriod) {
                      return (
                        <div
                          key={label}
                          className="px-2 py-2 rounded-lg border border-dashed border-border/50 text-center text-[11px] text-muted-foreground/40 select-none"
                        >
                          {label}
                        </div>
                      );
                    }
                    return (
                      <button
                        key={label}
                        type="button"
                        disabled={isCreatingPeriod}
                        onClick={() => {
                          onCreatePeriod(effectiveYear, monthNum);
                          setOpen(false);
                        }}
                        title={`Create ${label} ${effectiveYear} period`}
                        className="flex flex-col items-center justify-center gap-0.5 px-2 py-1.5 rounded-lg border border-dashed border-border/70 text-xs font-medium text-muted-foreground hover:border-primary hover:text-primary hover:bg-primary/5 transition-all disabled:opacity-50"
                      >
                        <span>{label}</span>
                        <span className="inline-flex items-center gap-0.5 text-[10px] opacity-75">
                          <Plus className="w-2.5 h-2.5" />
                          Create
                        </span>
                      </button>
                    );
                  }
                  const pId = period._id || period.id || "";
                  const isSelected = pId === selectedPeriodId;
                  return (
                    <button
                      key={pId}
                      type="button"
                      onClick={() => {
                        onSelect(period);
                        setOpen(false);
                      }}
                      title={`${period.monthYear} • ${period.status}`}
                      className={`flex flex-col items-center justify-center gap-0.5 px-2 py-1.5 rounded-lg border text-xs font-semibold transition-all ${
                        isSelected
                          ? "bg-primary text-primary-foreground border-primary shadow-sm"
                          : "bg-background hover:bg-muted border-border"
                      }`}
                    >
                      <span>{label}</span>
                      <span className="inline-flex items-center gap-1 text-[10px] font-normal capitalize opacity-80">
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${statusDot(
                            period.status,
                            isSelected,
                          )}`}
                        />
                        {period.status}
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export function PayrollDashboardView() {
  const queryClient = useQueryClient();
  const { currentBranch, currentBranchId } = useBranchContext();
  const { user } = useAuth();

  const handleDownloadPayslip = async (recordId: string, filename: string) => {
    const toastId = toast.loading("Generating PDF...");
    try {
      await payrollApi.downloadPayslipPdf(recordId, filename);
      toast.success("Payslip PDF downloaded.", { id: toastId });
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to generate payslip PDF"), {
        id: toastId,
      });
    }
  };

  const handlePrintPayslip = async (recordId: string) => {
    const toastId = toast.loading("Generating PDF...");
    try {
      await payrollApi.printPayslipPdf(recordId);
      toast.success("Opening print dialog...", { id: toastId });
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to generate payslip PDF"), {
        id: toastId,
      });
    }
  };

  // Granular Least-Privilege Permissions — strict 1:1 match with backend RBAC
  const canCalculate = hasPermission(user, "payroll.calculate");
  const canApprove = hasPermission(user, "payroll.approve");
  const canDisburse = hasPermission(user, "payroll.disburse");
  const canAdjust = hasPermission(user, "payroll.adjust");
  const canReverse = hasPermission(user, "payroll.reverse");
  const canExport = hasPermission(user, "payroll.export");

  // View Mode: Operational processing vs Historical Reporting
  const [activeTab, setActiveTab] = useState<"processing" | "structures">(
    "processing",
  );

  // Filter Mode: "period" (Single Month Period) vs "custom_range" (Historical Date Range) vs "all_periods"
  const [periodFilterMode, setPeriodFilterMode] = useState<
    "period" | "custom_range" | "all_periods"
  >("period");

  // Period / Date Range States
  const [selectedMonthYear, setSelectedMonthYear] = useState<string>("");
  const [selectedPeriodId, setSelectedPeriodId] = useState<string>("");
  const [customStartDate, setCustomStartDate] = useState<string>("");
  const [customEndDate, setCustomEndDate] = useState<string>("");

  // Search & Filter States
  const [searchTerm, setSearchTerm] = useState<string>("");
  const debouncedSearchTerm = useDebounce(searchTerm, 300);
  const [statusFilter, setStatusFilter] = useState<string>("all");

  // Server Pagination & Sorting States
  const [page, setPage] = useState<number>(1);
  const limit = 20;
  const sortBy = "createdAt";
  const sortOrder = "desc" as const;

  // Modals & Action States
  const [inspectingRecord, setInspectingRecord] =
    useState<PayrollRecord | null>(null);
  const [payingRecord, setPayingRecord] = useState<PayrollRecord | null>(null);

  // Reversal Modal
  const [reversingRecord, setReversingRecord] = useState<PayrollRecord | null>(
    null,
  );
  const [reversalReason, setReversalReason] = useState("");

  // Adjustment Modal
  const [adjustingRecord, setAdjustingRecord] = useState<PayrollRecord | null>(
    null,
  );
  const [adjType, setAdjType] = useState<"earning" | "deduction">("earning");
  const [adjAmount, setAdjAmount] = useState<string>("");
  const [adjReason, setAdjReason] = useState<string>("");
  const [adjRef, setAdjRef] = useState<string>("");

  // 1. Periods query
  const {
    data: periods = [],
    isError: isPeriodsError,
    error: periodsError,
    isFetching: isPeriodsFetching,
    refetch: refetchPeriods,
  } = useQuery({
    queryKey: ["payroll", "periods"],
    queryFn: async () => {
      const data = await payrollApi.listPeriods();
      if (data.length > 0 && !selectedPeriodId) {
        setSelectedPeriodId(data[0]._id || data[0].id || "");
        setSelectedMonthYear(data[0].monthYear);
      }
      return data;
    },
  });

  // Effective Query Parameters for Records
  const queryParams = useMemo(() => {
    const params: NonNullable<Parameters<typeof payrollApi.listRecords>[0]> = {
      page,
      limit,
      sortBy,
      sortOrder,
    };

    if (periodFilterMode === "period" && selectedMonthYear) {
      params.monthYear = selectedMonthYear;
    } else if (periodFilterMode === "custom_range") {
      if (customStartDate) params.startDate = customStartDate;
      if (customEndDate) params.endDate = customEndDate;
    }
    // all_periods sends neither monthYear nor startDate/endDate

    if (statusFilter && statusFilter !== "all") {
      params.status = statusFilter;
    }
    if (debouncedSearchTerm.trim()) {
      params.search = debouncedSearchTerm.trim();
    }

    return params;
  }, [
    periodFilterMode,
    selectedMonthYear,
    customStartDate,
    customEndDate,
    statusFilter,
    debouncedSearchTerm,
    page,
    limit,
    sortBy,
    sortOrder,
  ]);

  // 2. Records query with Server Pagination, Search, Date Filtering
  const {
    data: recordsResponse,
    isLoading: isLoadingRecords,
    isError: isRecordsError,
    error: recordsError,
    isRefetching: isRefetchingRecords,
    refetch: refetchRecords,
  } = useQuery({
    queryKey: ["payroll", "records", { currentBranchId, queryParams }],
    queryFn: () => payrollApi.listRecords(queryParams),
  });

  const records = recordsResponse?.data || [];
  const pagination = recordsResponse?.pagination || {
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
  };
  const serverSummary = recordsResponse?.summary || {
    totalGrossPay: 0,
    totalDeductions: 0,
    totalNetPayable: 0,
    count: 0,
    blockedCount: 0,
  };

  // Refresh feedback state machine ("idle" | "refreshing" | "success" | "error")
  const [refreshState, setRefreshState] = useState<
    "idle" | "refreshing" | "success" | "error"
  >("idle");
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (refreshTimerRef.current) {
        clearTimeout(refreshTimerRef.current);
      }
    };
  }, []);

  // Reset Filters Handler
  const handleResetFilters = () => {
    setPeriodFilterMode("period");
    if (periods.length > 0) {
      setSelectedPeriodId(periods[0]._id || periods[0].id || "");
      setSelectedMonthYear(periods[0].monthYear);
    }
    setCustomStartDate("");
    setCustomEndDate("");
    setSearchTerm("");
    setStatusFilter("all");
    setPage(1);
  };

  const handleRefresh = async () => {
    if (refreshTimerRef.current) {
      clearTimeout(refreshTimerRef.current);
      refreshTimerRef.current = null;
    }
    setRefreshState("refreshing");
    const result = await refetchRecords();
    if (result.isError) {
      setRefreshState("error");
      toast.error(
        getErrorMessage(result.error, "Failed to refresh payroll records"),
      );
    } else {
      setRefreshState("success");
      toast.success("Payroll records refreshed");
    }
    refreshTimerRef.current = setTimeout(() => {
      setRefreshState("idle");
      refreshTimerRef.current = null;
    }, 2200);
  };

  const hasActiveFilters =
    periodFilterMode !== "period" ||
    statusFilter !== "all" ||
    searchTerm.trim().length > 0 ||
    customStartDate.length > 0 ||
    customEndDate.length > 0;

  // Mutations
  const [skippedStaff, setSkippedStaff] = useState<SkippedStaffInfo[]>([]);

  const calculateMutation = useMutation({
    mutationFn: () =>
      payrollApi.calculatePayroll({ payrollPeriodId: selectedPeriodId }),
    onSuccess: ({ records: calculated, skippedStaff: skipped }) => {
      setSkippedStaff(skipped);
      toast.success(
        `Calculated payroll for ${calculated.length} staff member(s)${
          skipped.length > 0 ? ` (${skipped.length} skipped)` : ""
        }`,
      );
      queryClient.invalidateQueries({ queryKey: ["payroll", "records"] });
    },
    onError: (err: unknown) => {
      toast.error(getErrorMessage(err, "Failed to calculate payroll"));
    },
  });

  const approveMutation = useMutation({
    mutationFn: (id: string) => payrollApi.approveRecord(id),
    onSuccess: () => {
      toast.success("Payroll record approved");
      queryClient.invalidateQueries({ queryKey: ["payroll", "records"] });
    },
    onError: (err: unknown) => {
      toast.error(getErrorMessage(err, "Failed to approve record"));
    },
  });

  const recordPaymentMutation = useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: string;
      data: Parameters<typeof payrollApi.recordPayment>[1];
    }) => payrollApi.recordPayment(id, data),
    onSuccess: () => {
      toast.success(
        "Payment attempt recorded. Payroll remains unsettled until confirmation.",
      );
      queryClient.invalidateQueries({ queryKey: ["payroll", "records"] });
    },
    onError: (err: unknown) => {
      toast.error(getErrorMessage(err, "Failed to record payroll payment"));
    },
  });

  const confirmPaymentMutation = useMutation({
    mutationFn: ({
      recordId,
      paymentId,
    }: {
      recordId: string;
      paymentId: string;
    }) => payrollApi.confirmPayment(recordId, paymentId),
    onSuccess: () => {
      toast.success("Actual payment confirmed; payroll is settled.");
      setPayingRecord(null);
      queryClient.invalidateQueries({ queryKey: ["payroll", "records"] });
    },
    onError: (err: unknown) => {
      toast.error(getErrorMessage(err, "Failed to confirm payroll settlement"));
    },
  });

  const failPaymentMutation = useMutation({
    mutationFn: ({
      recordId,
      paymentId,
      failureReason,
    }: {
      recordId: string;
      paymentId: string;
      failureReason: string;
    }) => payrollApi.failPayment(recordId, paymentId, failureReason),
    onSuccess: () => {
      toast.success(
        "Payment attempt marked failed. Payroll remains approved and may be retried.",
      );
      queryClient.invalidateQueries({ queryKey: ["payroll", "records"] });
    },
    onError: (err: unknown) => {
      toast.error(getErrorMessage(err, "Failed to record payment failure"));
    },
  });

  const reverseMutation = useMutation({
    mutationFn: ({
      id,
      reversalReason,
    }: {
      id: string;
      reversalReason: string;
    }) => payrollApi.reversePayment(id, { reversalReason }),
    onSuccess: () => {
      toast.success("Payroll record cancelled/reversed with audit trail");
      setReversingRecord(null);
      setReversalReason("");
      queryClient.invalidateQueries({ queryKey: ["payroll", "records"] });
    },
    onError: (err: unknown) => {
      toast.error(getErrorMessage(err, "Failed to reverse payment"));
    },
  });

  const payrollColumns = useMemo<ColumnDef<PayrollRecord>[]>(
    () => [
      {
        id: "staff",
        header: "Staff Member",
        cell: ({ row }) => {
          const r = row.original;
          const staff = typeof r.staffId === "object" ? r.staffId : null;
          return (
            <div className="whitespace-normal wrap-break-word min-w-37.5">
              <Link
                href={`/employees/${staff?._id || ""}`}
                className="font-semibold text-foreground text-xs hover:text-primary transition-colors underline-offset-2 hover:underline block"
              >
                {staff?.name}
              </Link>
              <div className="text-[11px] text-muted-foreground mt-0.5">
                {staff?.designation} •{" "}
                <span className="font-mono">{staff?.staffCode}</span>
              </div>
            </div>
          );
        },
      },
      {
        id: "period",
        header: "Period",
        cell: ({ row }) => (
          <span className="font-mono text-xs whitespace-nowrap">
            {row.original.monthYear}
          </span>
        ),
      },
      {
        id: "attendance",
        header: "Attendance & Leaves",
        cell: ({ row }) => {
          const att = row.original.attendanceSummarySnapshot;
          return (
            <div className="text-xs space-y-0.5 whitespace-normal wrap-break-word min-w-35">
              <div className="font-mono text-[11px] tabular-nums">
                <span className="font-semibold text-emerald-600">
                  {att.payableDays != null
                    ? att.payableDays
                    : att.presentDays + att.paidLeaveDays}
                </span>{" "}
                payable days
              </div>
              <div className="text-[10px] text-muted-foreground">
                {att.presentDays} present · {att.paidLeaveDays} paid leave
              </div>
              {att.unpaidLeaveDays > 0 && (
                <div className="text-red-500 font-semibold text-[10px]">
                  {att.unpaidLeaveDays} unpaid leave day(s)
                </div>
              )}
            </div>
          );
        },
      },
      {
        id: "proratedBase",
        header: () => <div className="text-right">Prorated Base</div>,
        cell: ({ row }) => (
          <div className="text-right font-mono text-xs tabular-nums whitespace-nowrap">
            ₹{row.original.calculations.grossBaseSalary.toLocaleString()}
          </div>
        ),
      },
      {
        id: "adjustments",
        header: () => <div className="text-right">Adjustments</div>,
        cell: ({ row }) => {
          const r = row.original;
          const netAdj =
            (r.calculations.totalAdjustmentsEarning || 0) -
            (r.calculations.totalAdjustmentsDeduction || 0);
          return (
            <div className="text-right font-mono text-xs tabular-nums whitespace-nowrap">
              {netAdj !== 0 ? (
                <span
                  className={netAdj > 0 ? "text-emerald-600" : "text-red-500"}
                >
                  {netAdj > 0 ? "+" : ""}₹{netAdj.toLocaleString()}
                </span>
              ) : (
                <span className="text-muted-foreground">—</span>
              )}
            </div>
          );
        },
      },
      {
        id: "netPayable",
        header: () => <div className="text-right">Net Payable</div>,
        cell: ({ row }) => (
          <div className="text-right font-mono text-sm font-bold tabular-nums text-foreground whitespace-nowrap">
            ₹{row.original.calculations.netPayable.toLocaleString()}
          </div>
        ),
      },
      {
        id: "status",
        header: "Status",
        cell: ({ row }) => {
          const r = row.original;
          return (
            <div className="space-y-1 whitespace-normal wrap-break-word min-w-42.5">
              <div>{getStatusBadge(r.status, r.approvalBlocked)}</div>
              {(r.incentiveLedgerGrossInPaise || 0) > 0 && (
                <div
                  className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                    r.status === "paid"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                      : r.status === "cancelled"
                        ? "border-neutral-200 bg-neutral-50 text-neutral-600"
                        : r.status === "approved"
                          ? "border-blue-200 bg-blue-50 text-blue-700"
                          : "border-amber-200 bg-amber-50 text-amber-800"
                  }`}
                  aria-label={`Commission allocation ${r.status === "paid" ? "settled" : r.status === "cancelled" ? "reversed" : r.status === "approved" ? "approved and awaiting settlement" : "pending payroll approval"}`}
                >
                  Commission ·{" "}
                  {r.status === "paid"
                    ? "Settled"
                    : r.status === "cancelled"
                      ? "Reversed"
                      : r.status === "approved"
                        ? "Approved"
                        : "Pending approval"}{" "}
                  · ₹
                  {((r.incentiveLedgerAmountInPaise || 0) / 100).toLocaleString(
                    "en-IN",
                    {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    },
                  )}
                </div>
              )}
              {r.approvalBlocked && (
                <div className="text-[10px] text-destructive leading-tight">
                  {r.approvalBlockReasons[0]}
                </div>
              )}
              {r.status === "approved" && (
                <div className="text-[10px] text-muted-foreground">
                  {r.manualPaymentStatus === "recorded"
                    ? "Payment recorded · confirmation pending"
                    : r.manualPaymentStatus === "failed"
                      ? "Payment failed · retry available"
                      : "Not settled"}
                </div>
              )}
              {r.status === "paid" && r.disbursedAt && (
                <div className="text-[10px] text-emerald-700">
                  Confirmed {new Date(r.disbursedAt).toLocaleDateString()}
                </div>
              )}
            </div>
          );
        },
      },
      {
        id: "actions",
        header: () => <div className="text-right">Actions</div>,
        cell: ({ row }) => {
          const r = row.original;
          const recId = r._id || r.id || "";
          const staff = typeof r.staffId === "object" ? r.staffId : null;
          return (
            <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setInspectingRecord(r)}
                title="View salary calculation breakdown"
                className="h-7 text-xs px-2 shrink-0"
              >
                Breakdown
              </Button>

              {canAdjust && r.status === "draft" && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setAdjustingRecord(r);
                    setAdjAmount("");
                    setAdjReason("");
                    setAdjRef("");
                  }}
                  title="Add bonus or deduction adjustment"
                  className="h-7 text-xs px-2 shrink-0"
                >
                  <FilePenLine className="w-3.5 h-3.5 mr-1" /> Adjust
                </Button>
              )}

              {canApprove &&
                (r.status === "draft" || r.status === "pending_approval") && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={r.approvalBlocked || approveMutation.isPending}
                    onClick={() => approveMutation.mutate(recId)}
                    title={
                      r.approvalBlocked
                        ? r.approvalBlockReasons[0] || "Approval blocked"
                        : "Approve payroll record for payment"
                    }
                    className="h-7 text-xs text-emerald-700 hover:text-emerald-800 shrink-0"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 mr-1 text-emerald-600" />
                    Approve
                  </Button>
                )}

              {canDisburse && r.status === "approved" && (
                <Button
                  size="sm"
                  variant={
                    r.manualPaymentStatus === "recorded" ? "default" : "outline"
                  }
                  disabled={
                    recordPaymentMutation.isPending ||
                    confirmPaymentMutation.isPending
                  }
                  onClick={() => setPayingRecord(r)}
                  title={
                    r.manualPaymentStatus === "recorded"
                      ? "Verify actual settlement and confirm"
                      : "Record a payment attempt"
                  }
                  className="h-7 text-xs shrink-0"
                >
                  <CreditCard className="w-3.5 h-3.5 mr-1" />
                  {r.manualPaymentStatus === "recorded"
                    ? "Confirm payment"
                    : r.manualPaymentStatus === "failed"
                      ? "Retry payment"
                      : "Record payment"}
                </Button>
              )}

              {r.status === "paid" && (
                <>
                  {canExport && (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          handleDownloadPayslip(
                            recId,
                            `payslip-${r.monthYear}-${staff?.staffCode || "staff"}.pdf`,
                          )
                        }
                        title="Download Payslip PDF"
                        aria-label="Download Payslip PDF"
                        className="h-7 w-7 p-0 shrink-0"
                      >
                        <FileText className="w-3.5 h-3.5 text-emerald-600" />
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handlePrintPayslip(recId)}
                        title="Print Payslip"
                        aria-label="Print Payslip"
                        className="h-7 w-7 p-0 shrink-0"
                      >
                        <Printer className="w-3.5 h-3.5" />
                      </Button>
                    </>
                  )}

                  {canReverse && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setReversingRecord(r)}
                      title="Reverse paid payroll"
                      aria-label="Reverse paid payroll"
                      className="h-7 w-7 p-0 text-red-500 hover:text-red-700 hover:bg-red-50 shrink-0"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </Button>
                  )}
                </>
              )}
            </div>
          );
        },
      },
    ],
    [
      canAdjust,
      canApprove,
      canDisburse,
      canExport,
      canReverse,
      approveMutation,
      recordPaymentMutation.isPending,
      confirmPaymentMutation.isPending,
    ],
  );

  const addAdjustmentMutation = useMutation({
    mutationFn: ({
      id,
      type,
      amount,
      reason,
      reference,
    }: {
      id: string;
      type: "earning" | "deduction";
      amount: number;
      reason: string;
      reference?: string;
    }) => payrollApi.addAdjustment(id, { type, amount, reason, reference }),
    onSuccess: () => {
      toast.success("Manual adjustment recorded & totals recalculated");
      setAdjustingRecord(null);
      setAdjAmount("");
      setAdjReason("");
      setAdjRef("");
      queryClient.invalidateQueries({ queryKey: ["payroll", "records"] });
    },
    onError: (err: unknown) => {
      toast.error(getErrorMessage(err, "Failed to add adjustment"));
    },
  });

  const createPeriodMutation = useMutation({
    mutationFn: (vars: { year: number; month: number } | void) => {
      const now = new Date();
      return payrollApi.createPeriod({
        year: vars?.year ?? now.getFullYear(),
        month: vars?.month ?? now.getMonth() + 1,
      });
    },
    onSuccess: (newPeriod) => {
      toast.success(`Payroll period ${newPeriod.monthYear} initialized`);
      setSelectedPeriodId(newPeriod._id || newPeriod.id || "");
      setSelectedMonthYear(newPeriod.monthYear);
      setPeriodFilterMode("period");
      queryClient.invalidateQueries({ queryKey: ["payroll", "periods"] });
    },
    onError: (err: unknown) => {
      toast.error(getErrorMessage(err, "Failed to create period"));
    },
  });

  const getStatusBadge = (status: string, isBlocked: boolean) => {
    if (isBlocked && status !== "paid" && status !== "cancelled") {
      return (
        <Badge
          variant="destructive"
          className="flex items-center gap-1 font-semibold"
        >
          <AlertTriangle className="w-3 h-3" />
          <span>Blocked</span>
        </Badge>
      );
    }

    switch (status) {
      case "draft":
        return (
          <Badge variant="outline" className="text-amber-600 border-amber-300">
            Draft
          </Badge>
        );
      case "pending_approval":
        return (
          <Badge variant="outline" className="text-blue-600 border-blue-300">
            Pending Approval
          </Badge>
        );
      case "approved":
        return (
          <Badge
            variant="outline"
            className="text-emerald-600 border-emerald-300 bg-emerald-50"
          >
            Approved
          </Badge>
        );
      case "paid":
        return (
          <Badge
            variant="outline"
            className="bg-emerald-600 text-white font-semibold"
          >
            Paid
          </Badge>
        );
      case "cancelled":
        return (
          <Badge
            variant="outline"
            className="text-muted-foreground line-through"
          >
            Reversed
          </Badge>
        );
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
      {/* Top Header */}
      <PageHeaderBanner
        title="Salary & Payroll Management"
        description="Authoritative compensation engine with calendar proration, biometric attendance verification, and audited ledger disbursals."
        icon={Wallet}
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <Badge variant="secondary" className="font-mono text-xs">
              {currentBranch?.name || "All Branches"}
            </Badge>
            <SectionTabs
              ariaLabel="Payroll sections"
              activeTab={activeTab}
              onSelectTab={setActiveTab}
              items={[
                { key: "processing", label: "Payroll Runs & History" },
                { key: "structures", label: "Salary Structures" },
              ]}
            />
          </div>
        }
      />

      {activeTab === "structures" ? (
        <SalaryStructureManager />
      ) : (
        <>
          {/* Dashboard Scope Indicator */}
          <div className="flex items-center justify-between text-xs px-1">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-foreground uppercase tracking-wider text-[11px]">
                Active Scope:
              </span>
              <Badge
                variant="outline"
                className="font-mono text-xs bg-muted/30"
              >
                {periodFilterMode === "period"
                  ? `Payroll Period: ${selectedMonthYear || "None"}`
                  : periodFilterMode === "custom_range"
                    ? `Date Range: ${customStartDate || "Start"} to ${customEndDate || "End"}`
                    : "All Periods (Historical Audit)"}
              </Badge>
            </div>
            {hasActiveFilters && (
              <Button
                variant="ghost"
                size="sm"
                onClick={handleResetFilters}
                className="h-7 text-xs text-muted-foreground hover:text-foreground"
              >
                <X className="w-3.5 h-3.5 mr-1" /> Reset All Filters
              </Button>
            )}
          </div>

          {/* KPI Dashboard Cards — Authoritative Totals */}
          <div
            className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 transition-opacity duration-200 ${
              isRefetchingRecords ? "animate-pulse opacity-80" : "opacity-100"
            }`}
          >
            <div className="bg-card border rounded-2xl p-4 shadow-sm space-y-1">
              <span className="text-xs font-medium text-muted-foreground flex items-center justify-between">
                <span>
                  Total Gross Pay (
                  {periodFilterMode === "all_periods" ? "All Time" : "Period"})
                </span>
                <DollarSign className="w-4 h-4 text-primary" />
              </span>
              <div className="text-2xl font-bold text-foreground font-mono">
                ₹{serverSummary.totalGrossPay.toLocaleString()}
              </div>
              <div className="text-[11px] text-muted-foreground">
                Base salary + approved allowances
              </div>
            </div>

            <div className="bg-card border rounded-2xl p-4 shadow-sm space-y-1">
              <span className="text-xs font-medium text-muted-foreground flex items-center justify-between">
                <span>Net Payable Balance</span>
                <Users className="w-4 h-4 text-emerald-600" />
              </span>
              <div className="text-2xl font-bold text-emerald-600 font-mono">
                ₹{serverSummary.totalNetPayable.toLocaleString()}
              </div>
              <div className="text-[11px] text-muted-foreground">
                After LOP, fixed & manual deductions
              </div>
            </div>

            <div className="bg-card border rounded-2xl p-4 shadow-sm space-y-1">
              <span className="text-xs font-medium text-muted-foreground flex items-center justify-between">
                <span>Payroll Records</span>
                <CheckCircle2 className="w-4 h-4 text-blue-600" />
              </span>
              <div className="text-2xl font-bold text-foreground font-mono">
                {serverSummary.count} records
              </div>
              <div className="text-[11px] text-muted-foreground">
                Matching selected filters & branch scope
              </div>
            </div>

            <div className="bg-card border rounded-2xl p-4 shadow-sm space-y-1">
              <span className="text-xs font-medium text-muted-foreground flex items-center justify-between">
                <span>Attendance Blocker Status</span>
                <ShieldAlert className="w-4 h-4 text-destructive" />
              </span>
              <div className="text-2xl font-bold text-destructive font-mono">
                {serverSummary.blockedCount ?? 0} Blocked
              </div>
              <div className="text-[11px] text-destructive/80">
                Incomplete attendance blocks approval
              </div>
            </div>
          </div>

          {/* Production Period Selector & Reporting Controls */}
          <div className="bg-card border rounded-2xl p-4 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3">
              {/* Filter Mode Selector */}
              <SectionTabs
                ariaLabel="Period filter mode"
                activeTab={periodFilterMode}
                onSelectTab={(mode) => {
                  setPeriodFilterMode(mode);
                  setPage(1);
                  if (refreshTimerRef.current) {
                    clearTimeout(refreshTimerRef.current);
                    refreshTimerRef.current = null;
                  }
                  setRefreshState("idle");
                }}
                items={[
                  { key: "period", label: "Specific Period" },
                  { key: "custom_range", label: "Custom Date Range" },
                  { key: "all_periods", label: "All Historical Periods" },
                ]}
              />

              {/* Action Buttons */}
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleRefresh}
                  disabled={isRefetchingRecords || refreshState === "refreshing"}
                  aria-live="polite"
                  className={`h-8 text-xs relative overflow-hidden transition-all duration-200 ${
                    refreshState === "refreshing" || isRefetchingRecords
                      ? "animate-pulse bg-muted/60 text-muted-foreground border-border"
                      : refreshState === "success"
                        ? "border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-50 hover:text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                        : refreshState === "error"
                          ? "border-destructive/40 bg-destructive/10 text-destructive hover:bg-destructive/10 hover:text-destructive"
                          : ""
                  }`}
                >
                  {refreshState === "refreshing" || isRefetchingRecords ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                      Refreshing...
                    </>
                  ) : refreshState === "success" ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />
                      Refreshed
                    </>
                  ) : refreshState === "error" ? (
                    <>
                      <AlertTriangle className="w-3.5 h-3.5 mr-1.5" />
                      Failed
                    </>
                  ) : (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
                      Refresh
                    </>
                  )}
                </Button>

                {canCalculate && periodFilterMode === "period" && (
                  <Button
                    size="sm"
                    onClick={() => calculateMutation.mutate()}
                    disabled={!selectedPeriodId || calculateMutation.isPending}
                    className="h-8 text-xs bg-primary text-primary-foreground font-semibold"
                  >
                    <Play className="w-3.5 h-3.5 mr-1.5" />
                    {calculateMutation.isPending
                      ? "Computing..."
                      : "Run Batch Calculation"}
                  </Button>
                )}
              </div>
            </div>

            {/* Sub-bar based on Filter Mode */}
            {periodFilterMode === "period" &&
              (() => {
                const recentPeriods = periods.slice(0, 3);
                const olderPeriods = periods.slice(3);
                const isOlderSelected = olderPeriods.some(
                  (p: PayrollPeriod) => (p._id || p.id) === selectedPeriodId,
                );

                const handleSelectPeriod = (p: PayrollPeriod) => {
                  const pId = p._id || p.id || "";
                  setSelectedPeriodId(pId);
                  setSelectedMonthYear(p.monthYear);
                  setPage(1);
                };

                return (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Calendar className="w-4 h-4 text-muted-foreground shrink-0 ml-1" />
                      <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mr-1">
                        Select Period:
                      </span>

                      {periods.length === 0 ? (
                        <span className="text-xs text-muted-foreground italic">
                          No periods created yet
                        </span>
                      ) : (
                        <>
                          {recentPeriods.map((p: PayrollPeriod) => {
                            const pId = p._id || p.id;
                            const isSelected = pId === selectedPeriodId;
                            const statusDotColor =
                              p.status === "closed"
                                ? "bg-emerald-500"
                                : p.status === "processing"
                                  ? "bg-amber-500"
                                  : "bg-sky-500";
                            return (
                              <button
                                key={pId}
                                onClick={() => handleSelectPeriod(p)}
                                title={`Status: ${p.status}`}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-all shrink-0 ${
                                  isSelected
                                    ? "bg-primary text-primary-foreground border-primary shadow-sm"
                                    : "bg-background text-muted-foreground hover:bg-muted"
                                }`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                    isSelected
                                      ? "bg-primary-foreground"
                                      : statusDotColor
                                  }`}
                                />
                                {p.monthYear}
                              </button>
                            );
                          })}

                          {olderPeriods.length > 0 && (
                            <PeriodArchivePopover
                              periods={periods}
                              selectedPeriodId={selectedPeriodId}
                              isOlderSelected={isOlderSelected}
                              onSelect={handleSelectPeriod}
                              onCreatePeriod={
                                canCalculate
                                  ? (year, month) =>
                                      createPeriodMutation.mutate({
                                        year,
                                        month,
                                      })
                                  : undefined
                              }
                              isCreatingPeriod={createPeriodMutation.isPending}
                            />
                          )}
                        </>
                      )}
                    </div>

                    {canCalculate && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => createPeriodMutation.mutate()}
                        disabled={createPeriodMutation.isPending}
                        className="h-8 text-xs shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5 mr-1" />
                        New Period
                      </Button>
                    )}
                  </div>
                );
              })()}

            {periodFilterMode === "custom_range" && (
              <div className="flex flex-wrap items-center gap-3 text-xs pt-1">
                <div className="flex items-center gap-2">
                  <span className="text-muted-foreground font-medium">
                    From:
                  </span>
                  <Input
                    type="date"
                    value={customStartDate}
                    onChange={(e) => {
                      setCustomStartDate(e.target.value);
                      setPage(1);
                    }}
                    className="h-8 text-xs w-36"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-muted-foreground font-medium">To:</span>
                  <Input
                    type="date"
                    value={customEndDate}
                    onChange={(e) => {
                      setCustomEndDate(e.target.value);
                      setPage(1);
                    }}
                    className="h-8 text-xs w-36"
                  />
                </div>
                <span className="text-[11px] text-muted-foreground italic">
                  Note: Custom date range is for reporting and inspection only.
                  Payroll processing requires an explicit monthly period.
                </span>
              </div>
            )}
          </div>

          {/* Records Table Card */}
          {isPeriodsError && (
            <div
              role="alert"
              className="mb-4 flex flex-col gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm sm:flex-row sm:items-center sm:justify-between"
            >
              <span>
                {getErrorMessage(
                  periodsError,
                  "Could not load payroll periods.",
                )}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isPeriodsFetching}
                onClick={() => refetchPeriods()}
              >
                {isPeriodsFetching ? "Retrying..." : "Retry periods"}
              </Button>
            </div>
          )}
          <div className="bg-card border rounded-2xl shadow-sm overflow-hidden">
            {/* Table Search & Status Filter Header */}
            <div className="p-4 border-b flex flex-col sm:flex-row justify-between items-center gap-3">
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-muted-foreground" />
                  <Input
                    placeholder="Search staff name or code..."
                    value={searchTerm}
                    onChange={(e) => {
                      setSearchTerm(e.target.value);
                      setPage(1);
                    }}
                    className="pl-8 h-8 text-xs bg-background"
                  />
                </div>

                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setPage(1);
                  }}
                  className="h-8 text-xs border rounded-lg px-2 bg-background text-foreground"
                >
                  <option value="all">All Statuses</option>
                  <option value="draft">Drafts</option>
                  <option value="pending_approval">Pending Review</option>
                  <option value="approved">Approved</option>
                  <option value="paid">Paid</option>
                  <option value="cancelled">Cancelled/Reversed</option>
                </select>
              </div>

              <div className="text-xs text-muted-foreground">
                Showing <strong>{records.length}</strong> of{" "}
                <strong>{pagination.total}</strong> records
              </div>
            </div>

            {skippedStaff.length > 0 && (
              <div
                role="status"
                className="rounded-xl border border-amber-200 bg-amber-50/80 p-3.5 text-xs text-amber-900 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-semibold">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>
                      {skippedStaff.length} staff member(s) skipped during
                      payroll calculation
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSkippedStaff([])}
                    className="text-[11px] font-medium text-amber-700 hover:text-amber-900 underline"
                  >
                    Dismiss
                  </button>
                </div>
                <ul className="list-disc pl-6 space-y-0.5 text-amber-800">
                  {skippedStaff.map((item) => (
                    <li key={item.staffId}>
                      <span className="font-semibold">{item.name}</span>
                      {item.staffCode ? ` (${item.staffCode})` : ""}:{" "}
                      {item.reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Main Table */}
            {isRecordsError ? (
              <ErrorState
                className="my-4"
                title="Failed to load payroll records"
                description={getErrorMessage(
                  recordsError,
                  "Could not retrieve payroll records.",
                )}
                retryAction={{
                  label: "Retry payroll records",
                  onClick: () => refetchRecords(),
                  isLoading: isRefetchingRecords,
                }}
              />
            ) : (
              <DataTable
                columns={payrollColumns}
                data={records}
                isLoading={isLoadingRecords}
                emptyState={
                  <div className="py-12 text-center text-xs text-muted-foreground space-y-2">
                    <div>
                      No payroll records found for the selected criteria.
                    </div>
                    {canCalculate && periodFilterMode === "period" && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => calculateMutation.mutate()}
                        className="h-8 text-xs mt-2"
                      >
                        <Play className="w-3.5 h-3.5 mr-1.5" /> Run Calculation
                        Now
                      </Button>
                    )}
                  </div>
                }
              />
            )}

            {/* Server Pagination Footer */}
            {records.length > 0 && (
              <div className="p-4 border-t flex items-center justify-between text-xs text-muted-foreground">
                <div>
                  Page <strong>{pagination.page}</strong> of{" "}
                  <strong>{Math.max(1, pagination.totalPages)}</strong>
                  {typeof pagination.total === "number" && (
                    <span className="ml-2">({pagination.total} total)</span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="h-7 text-xs px-2.5"
                  >
                    <ChevronLeft className="w-3.5 h-3.5 mr-1" /> Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page >= pagination.totalPages}
                    onClick={() =>
                      setPage((p) => Math.min(pagination.totalPages, p + 1))
                    }
                    className="h-7 text-xs px-2.5"
                  >
                    Next <ChevronRight className="w-3.5 h-3.5 ml-1" />
                  </Button>
                </div>
              </div>
            )}
          </div>

          {/* Calculation Breakdown Modal */}
          <CalculationBreakdownDialog
            record={inspectingRecord}
            isOpen={!!inspectingRecord}
            onClose={() => setInspectingRecord(null)}
            onDownloadPdf={
              canExport
                ? () =>
                    inspectingRecord
                      ? handleDownloadPayslip(
                          inspectingRecord._id || inspectingRecord.id || "",
                          `payslip-${inspectingRecord.monthYear}.pdf`,
                        )
                      : undefined
                : undefined
            }
          />

          <PayrollPaymentDialog
            key={payingRecord?._id || payingRecord?.id || "closed"}
            isOpen={!!payingRecord}
            record={payingRecord}
            initialAttempt={payingRecord?.latestPaymentAttempt}
            isRecording={recordPaymentMutation.isPending}
            isConfirming={confirmPaymentMutation.isPending}
            isFailing={failPaymentMutation.isPending}
            onClose={() => setPayingRecord(null)}
            onRecord={async (data) => {
              const result = await recordPaymentMutation.mutateAsync({
                id: payingRecord?._id || payingRecord?.id || "",
                data,
              });
              if (!result.payment)
                throw new Error(
                  "Payment attempt was not returned by the server",
                );
              return result.payment;
            }}
            onConfirm={async (paymentId) => {
              await confirmPaymentMutation.mutateAsync({
                recordId: payingRecord?._id || payingRecord?.id || "",
                paymentId,
              });
            }}
            onFail={async (paymentId, failureReason) => {
              const result = await failPaymentMutation.mutateAsync({
                recordId: payingRecord?._id || payingRecord?.id || "",
                paymentId,
                failureReason,
              });
              if (!result.payment)
                throw new Error(
                  "Failed payment attempt was not returned by the server",
                );
              return result.payment;
            }}
          />

          {/* Manual Adjustment Modal */}
          {adjustingRecord && (
            <Dialog
              isOpen={!!adjustingRecord}
              onClose={() => setAdjustingRecord(null)}
              title="Add Manual Payroll Adjustment"
              maxWidth="md"
            >
              <div className="space-y-4 pt-2 text-xs">
                <p className="text-muted-foreground">
                  Record an authorized adjustment for{" "}
                  <strong>
                    {typeof adjustingRecord.staffId === "object"
                      ? adjustingRecord.staffId.name
                      : "Staff"}
                  </strong>{" "}
                  ({adjustingRecord.monthYear}). Totals will be recalculated
                  automatically with a permanent audit trail.
                </p>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold block mb-1">
                      Adjustment Type
                    </label>
                    <select
                      value={adjType}
                      onChange={(e) =>
                        setAdjType(e.target.value as "earning" | "deduction")
                      }
                      className="w-full h-8 text-xs border rounded-lg px-2 bg-background"
                    >
                      <option value="earning">Earning (+)</option>
                      <option value="deduction">Deduction (-)</option>
                    </select>
                  </div>

                  <div>
                    <label className="font-semibold block mb-1">
                      Amount (₹)
                    </label>
                    <Input
                      type="number"
                      min="1"
                      step="0.01"
                      placeholder="e.g. 1500"
                      value={adjAmount}
                      onChange={(e) => setAdjAmount(e.target.value)}
                      className="h-8 text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="font-semibold block mb-1">
                    Mandatory Reason / Justification
                  </label>
                  <Input
                    type="text"
                    placeholder="e.g. Approved shift incentive / uniform charge"
                    value={adjReason}
                    onChange={(e) => setAdjReason(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>

                <div>
                  <label className="font-semibold block mb-1">
                    Supporting Reference (Optional)
                  </label>
                  <Input
                    type="text"
                    placeholder="e.g. Ticket #4820 or HR email ref"
                    value={adjRef}
                    onChange={(e) => setAdjRef(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>

                <div className="flex justify-end gap-2 border-t pt-4">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setAdjustingRecord(null)}
                  >
                    Cancel
                  </Button>
                  <Button
                    size="sm"
                    className="bg-primary text-primary-foreground font-semibold"
                    disabled={
                      !adjAmount ||
                      parseFloat(adjAmount) <= 0 ||
                      adjReason.trim().length < 3 ||
                      addAdjustmentMutation.isPending
                    }
                    onClick={() =>
                      addAdjustmentMutation.mutate({
                        id: adjustingRecord._id || adjustingRecord.id || "",
                        type: adjType,
                        amount: parseFloat(adjAmount),
                        reason: adjReason,
                        reference: adjRef || undefined,
                      })
                    }
                  >
                    {addAdjustmentMutation.isPending
                      ? "Recording..."
                      : "Save Adjustment"}
                  </Button>
                </div>
              </div>
            </Dialog>
          )}

          {/* Payment Reversal Modal */}
          {reversingRecord && (
            <Dialog
              isOpen={!!reversingRecord}
              onClose={() => setReversingRecord(null)}
              title="Reverse Paid Payroll Record"
              maxWidth="md"
            >
              <div className="space-y-4 pt-2">
                <div className="p-3 bg-destructive/10 border border-destructive/20 rounded-xl text-xs text-destructive flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    <strong>Warning:</strong> Reversing a paid payroll record
                    cancels the payout entry and marks it as{" "}
                    <strong>CANCELLED</strong> in the audit logs.
                  </span>
                </div>

                <div>
                  <label className="text-xs font-semibold block text-foreground mb-1">
                    Audited Reversal Reason (Mandatory)
                  </label>
                  <Input
                    type="text"
                    placeholder="e.g. Disputed attendance punch requires recalculation"
                    value={reversalReason}
                    onChange={(e) => setReversalReason(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>

                <div className="flex justify-end gap-2 border-t pt-4">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setReversingRecord(null)}
                  >
                    Dismiss
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    disabled={
                      reversalReason.trim().length < 5 ||
                      reverseMutation.isPending
                    }
                    onClick={() =>
                      reverseMutation.mutate({
                        id: reversingRecord._id || reversingRecord.id || "",
                        reversalReason,
                      })
                    }
                  >
                    {reverseMutation.isPending
                      ? "Reversing..."
                      : "Confirm Cancellation"}
                  </Button>
                </div>
              </div>
            </Dialog>
          )}
        </>
      )}
    </div>
  );
}
