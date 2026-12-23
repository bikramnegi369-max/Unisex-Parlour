"use client";

import { useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useDebounce } from "@/hooks/useDebounce";
import { Dialog } from "@/components/ui/dialog";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Input } from "@/components/ui/input";
import { SectionTabs } from "@/components/ui/section-tabs";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useMonthlyMusterRoll } from "../hooks/useAttendance";
import { bulkAdjustAttendanceRecords } from "../api/attendance.api";

interface MonthlyMusterRollTabProps {
  currentBranchId: string | null;
  isAllBranchesSelected: boolean;
}

interface DailyBreakdownEntry {
  date: string;
  status: string;
  eventName?: string | null;
  isPaid?: boolean;
  isWorkingDay?: boolean;
  isReconciled?: boolean;
}

interface MusterRollRow {
  staff: {
    _id: string;
    name: string;
    staffCode: string;
    designation?: string;
  };
  metrics: {
    eligibleDays: number;
    presentDays: number;
    lateDays: number;
    earlyDepartureDays: number;
    approvedPaidLeaveDays: number;
    approvedUnpaidLeaveDays: number;
    absentDays: number;
    incompleteDays: number;
  };
  dailyBreakdown?: Record<string, DailyBreakdownEntry>;
}

const WEEKDAY_LETTERS = ["S", "M", "T", "W", "T", "F", "S"];
const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function getDayStatusMeta(entry?: DailyBreakdownEntry): {
  code: string;
  label: string;
  cellClass: string;
} {
  if (!entry) {
    return {
      code: "–",
      label: "No data",
      cellClass: "bg-muted/40 text-muted-foreground",
    };
  }
  switch (entry.status) {
    case "present":
      return {
        code: "P",
        label: "Present",
        cellClass:
          "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/30",
      };
    case "late":
      return {
        code: "L",
        label: "Late",
        cellClass:
          "bg-orange-500/15 text-orange-800 dark:text-orange-300 border-orange-500/30",
      };
    case "early_departure":
      return {
        code: "E",
        label: "Early Exit",
        cellClass:
          "bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30",
      };
    case "incomplete":
      return {
        code: "I",
        label: "Incomplete",
        cellClass:
          "bg-yellow-500/20 text-yellow-900 dark:text-yellow-200 border-yellow-500/50",
      };
    case "paid_leave":
    case "leave_paid":
      return {
        code: "PL",
        label: "Paid Leave",
        cellClass:
          "bg-purple-500/15 text-purple-800 dark:text-purple-300 border-purple-500/30",
      };
    case "unpaid_leave":
    case "leave_unpaid":
      return {
        code: "UL",
        label: "Unpaid Leave",
        cellClass:
          "bg-rose-500/15 text-rose-800 dark:text-rose-300 border-rose-500/30",
      };
    case "absent":
      return {
        code: "A",
        label: "Absent",
        cellClass:
          "bg-red-500/15 text-red-800 dark:text-red-300 border-red-500/30",
      };
    case "weekly_off":
      return {
        code: "WO",
        label: "Weekly Off",
        cellClass: "bg-muted text-muted-foreground border-transparent",
      };
    case "holiday":
      return {
        code: "H",
        label: entry.isPaid ? "Holiday (Paid)" : "Holiday (Unpaid)",
        cellClass: entry.isPaid
          ? "bg-amber-500/20 text-amber-900 dark:text-amber-200 border-amber-500/40"
          : "bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30",
      };
    case "branch_closure":
      return {
        code: "C",
        label: entry.isPaid ? "Closure (Paid)" : "Closure (Unpaid)",
        cellClass: entry.isPaid
          ? "bg-teal-500/20 text-teal-900 dark:text-teal-200 border-teal-500/40"
          : "bg-destructive/15 text-destructive border-destructive/30",
      };
    case "not_joined":
      return {
        code: "–",
        label: "Not Joined",
        cellClass: "bg-muted/30 text-muted-foreground/70 border-transparent",
      };
    case "scheduled":
      return {
        code: "·",
        label: "Scheduled / Upcoming",
        cellClass: "bg-background text-muted-foreground border-dashed border-border",
      };
    default:
      return {
        code: entry.status.slice(0, 2).toUpperCase(),
        label: entry.status,
        cellClass: "bg-muted text-muted-foreground",
      };
  }
}

function buildDayTooltip(dateStr: string, entry?: DailyBreakdownEntry): string {
  const meta = getDayStatusMeta(entry);
  const parts = [dateStr, meta.label];
  if (entry?.eventName) parts.push(entry.eventName);
  if (entry?.isReconciled) parts.push("Reconciled");
  return parts.join(" · ");
}

export default function MonthlyMusterRollTab({
  currentBranchId,
  isAllBranchesSelected,
}: MonthlyMusterRollTabProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const currentMonthStr = useMemo(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  }, []);
  const currentYear = Number(currentMonthStr.slice(0, 4));
  const years = useMemo(
    () =>
      Array.from(
        { length: currentYear - 1899 },
        (_, index) => currentYear - index,
      ),
    [currentYear],
  );

  const urlMonth = searchParams.get("month");
  const isValidMonth =
    Boolean(urlMonth) &&
    /^\d{4}-(0[1-9]|1[0-2])$/.test(urlMonth!) &&
    urlMonth! <= currentMonthStr;

  const monthYear = isValidMonth ? urlMonth! : currentMonthStr;

  const setMonthYear = (nextMonth: string) => {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(nextMonth)) return;
    const clamped = nextMonth > currentMonthStr ? currentMonthStr : nextMonth;
    const params = new URLSearchParams(searchParams.toString());
    if (clamped === currentMonthStr) {
      params.delete("month");
    } else {
      params.set("month", clamped);
    }
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const shiftMonth = (delta: number) => {
    const [y, m] = monthYear.split("-").map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    const next = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    setMonthYear(next);
  };
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 300);
  const [statusFilter, setStatusFilter] = useState("all");
  const [viewMode, setViewMode] = useState<"summary" | "matrix">("summary");
  const [selectedStaffRow, setSelectedStaffRow] =
    useState<MusterRollRow | null>(null);
  const [reconcileItems, setReconcileItems] = useState<
    Array<{
      staffId: string;
      staffName: string;
      staffCode: string;
      date: string;
    }>
  >([]);
  const [selectedKeys, setSelectedKeys] = useState<Record<string, boolean>>({});
  const [targetStatus, setTargetStatus] = useState<"present" | "absent">(
    "present",
  );
  const [reconcileReason, setReconcileReason] = useState("");
  const [reconcileError, setReconcileError] = useState<string | null>(null);
  const [isReconciling, setIsReconciling] = useState(false);

  const openReconcileDialog = (
    items: Array<{
      staffId: string;
      staffName: string;
      staffCode: string;
      date: string;
    }>,
  ) => {
    setReconcileItems(items);
    const initial: Record<string, boolean> = {};
    items.forEach((item) => {
      initial[`${item.staffId}:${item.date}`] = true;
    });
    setSelectedKeys(initial);
    setTargetStatus("present");
    setReconcileReason("");
    setReconcileError(null);
  };

  const handleBulkReconcile = async () => {
    const selected = reconcileItems.filter(
      (item) => selectedKeys[`${item.staffId}:${item.date}`],
    );
    if (selected.length === 0) {
      setReconcileError("Select at least one incomplete day.");
      return;
    }
    if (reconcileReason.trim().length < 3) {
      setReconcileError("Please enter a reason (at least 3 characters).");
      return;
    }
    setIsReconciling(true);
    setReconcileError(null);
    try {
      await bulkAdjustAttendanceRecords({
        items: selected.map(({ staffId, date }) => ({ staffId, date })),
        status: targetStatus,
        reason: reconcileReason.trim(),
      });
      setReconcileItems([]);
      await refetch();
    } catch (err) {
      setReconcileError(
        err instanceof Error ? err.message : "Failed to reconcile records.",
      );
    } finally {
      setIsReconciling(false);
    }
  };

  const branchParam = isAllBranchesSelected
    ? "all"
    : currentBranchId || undefined;

  const { data, isLoading, isError, error, refetch } = useMonthlyMusterRoll({
    monthYear,
    branchId: branchParam,
    search: debouncedSearch,
    status: statusFilter,
  });

  const totals = data?.consolidatedTotals;

  const hasActiveFilters =
    search.trim().length > 0 ||
    statusFilter !== "all" ||
    monthYear !== currentMonthStr;

  const resetFilters = () => {
    setMonthYear(currentMonthStr);
    setSearch("");
    setStatusFilter("all");
  };

  return (
    <div className="space-y-5">
      {/* Filters Toolbar */}
      <Card>
        <CardContent className="p-3 sm:p-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex w-full items-center gap-1 sm:w-auto shrink-0">
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Previous month"
                className="h-9 w-9 shrink-0"
                onClick={() => shiftMonth(-1)}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Select
                aria-label="Select month"
                value={monthYear.slice(5, 7)}
                onChange={(e) =>
                  setMonthYear(`${monthYear.slice(0, 4)}-${e.target.value}`)
                }
                className="h-9 w-30 shrink-0 sm:w-36"
              >
                <option value="01">January</option>
                <option value="02">February</option>
                <option value="03">March</option>
                <option value="04">April</option>
                <option value="05">May</option>
                <option value="06">June</option>
                <option value="07">July</option>
                <option value="08">August</option>
                <option value="09">September</option>
                <option value="10">October</option>
                <option value="11">November</option>
                <option value="12">December</option>
              </Select>
              <Select
                aria-label="Select year"
                value={monthYear.slice(0, 4)}
                onChange={(e) =>
                  setMonthYear(`${e.target.value}-${monthYear.slice(5, 7)}`)
                }
                className="h-9 w-22 shrink-0 sm:w-28"
              >
                {years.map((year) => (
                  <option key={year} value={year}>
                    {year}
                  </option>
                ))}
              </Select>
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Next month"
                className="h-9 w-9 shrink-0"
                disabled={monthYear >= currentMonthStr}
                onClick={() => shiftMonth(1)}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>

            <div className="relative min-w-50 flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                aria-label="Search staff"
                className="h-9 pl-9 pr-8"
                placeholder="Search staff name or code..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {search && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setSearch("")}
                  className="absolute right-2.5 top-2.5 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="w-full sm:w-42.5 shrink-0">
              <Select
                aria-label="Filter status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-9 w-full"
              >
                <option value="all">All statuses</option>
                <option value="present">Present</option>
                <option value="late">Late</option>
                <option value="early_departure">Early exit</option>
                <option value="incomplete">Incomplete</option>
                <option value="absent">Absent</option>
                <option value="leave">On Leave</option>
              </Select>
            </div>

            {hasActiveFilters && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={resetFilters}
                className="h-9 shrink-0 gap-1.5 text-muted-foreground hover:text-foreground"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* KPI Cards */}
      {totals && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          <Card className="bg-slate-50 dark:bg-slate-900 border-slate-200">
            <CardContent className="p-3">
              <p className="text-xs text-muted-foreground">Active Staff</p>
              <p className="mt-1 text-xl font-bold">{totals.totalStaff}</p>
            </CardContent>
          </Card>
          <Card className="bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200">
            <CardContent className="p-3">
              <p className="text-xs text-emerald-700 dark:text-emerald-400">
                Present Days
              </p>
              <p className="mt-1 text-xl font-bold text-emerald-800 dark:text-emerald-300">
                {totals.presentDays}
              </p>
            </CardContent>
          </Card>
          <Card className="bg-orange-50 dark:bg-orange-950/30 border-orange-200">
            <CardContent className="p-3">
              <p className="text-xs text-orange-700 dark:text-orange-400">
                Late Arrivals
              </p>
              <p className="mt-1 text-xl font-bold text-orange-800 dark:text-orange-300">
                {totals.lateDays}
              </p>
            </CardContent>
          </Card>
          <Card className="bg-amber-50 dark:bg-amber-950/30 border-amber-200">
            <CardContent className="p-3">
              <p className="text-xs text-amber-700 dark:text-amber-400">
                Early Exits
              </p>
              <p className="mt-1 text-xl font-bold text-amber-800 dark:text-amber-300">
                {totals.earlyDepartureDays}
              </p>
            </CardContent>
          </Card>
          <Card className="bg-purple-50 dark:bg-purple-950/30 border-purple-200">
            <CardContent className="p-3">
              <p className="text-xs text-purple-700 dark:text-purple-400">
                Paid Leave
              </p>
              <p className="mt-1 text-xl font-bold text-purple-800 dark:text-purple-300">
                {totals.approvedPaidLeaveDays}
              </p>
            </CardContent>
          </Card>
          <Card className="bg-rose-50 dark:bg-rose-950/30 border-rose-200">
            <CardContent className="p-3">
              <p className="text-xs text-rose-700 dark:text-rose-400">
                Unpaid / Loss
              </p>
              <p className="mt-1 text-xl font-bold text-rose-800 dark:text-rose-300">
                {totals.approvedUnpaidLeaveDays}
              </p>
            </CardContent>
          </Card>
          <Card className="bg-red-50 dark:bg-red-950/30 border-red-200">
            <CardContent className="p-3">
              <p className="text-xs text-red-700 dark:text-red-400">
                Absent Days
              </p>
              <p className="mt-1 text-xl font-bold text-red-800 dark:text-red-300">
                {totals.absentDays}
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Main Grid View */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center justify-between gap-2 flex-wrap">
            <span>Monthly Muster Roll Summary ({monthYear})</span>
            <div className="flex items-center gap-2">
              {!isAllBranchesSelected &&
                totals &&
                totals.incompleteDays > 0 && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100"
                    onClick={() => {
                      const allIncomplete: Array<{
                        staffId: string;
                        staffName: string;
                        staffCode: string;
                        date: string;
                      }> = [];
                      (
                        (data?.musterRoll || []) as Array<{
                          staff: {
                            _id: string;
                            name: string;
                            staffCode: string;
                          };
                          dailyBreakdown?: Record<
                            string,
                            { status: string; date: string }
                          >;
                        }>
                      ).forEach((row) => {
                        (
                          Object.values(row.dailyBreakdown || {}) as Array<{
                            status: string;
                            date: string;
                          }>
                        ).forEach((day) => {
                          if (day.status === "incomplete") {
                            allIncomplete.push({
                              staffId: row.staff._id,
                              staffName: row.staff.name,
                              staffCode: row.staff.staffCode,
                              date: day.date,
                            });
                          }
                        });
                      });
                      openReconcileDialog(allIncomplete);
                    }}
                  >
                    <AlertCircle className="mr-1.5 h-3.5 w-3.5" />
                    Reconcile All ({totals.incompleteDays})
                  </Button>
                )}
              <SectionTabs
                ariaLabel="Muster roll view"
                activeTab={viewMode}
                onSelectTab={setViewMode}
                items={[
                  { key: "summary", label: "Summary" },
                  { key: "matrix", label: "Daily Matrix (01–31)" },
                ]}
              />
              {isAllBranchesSelected && (
                <Badge
                  variant="outline"
                  className="text-xs text-blue-600 bg-blue-50 border-blue-200"
                >
                  Consolidated All Authorized Branches
                </Badge>
              )}
            </div>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading && (
            <div className="p-6 space-y-3">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          )}

          {isError && (
            <div className="p-6">
              <ErrorState
                title="Could not load Monthly Muster Roll"
                description={
                  error instanceof Error
                    ? error.message
                    : "An unexpected error occurred."
                }
                retryAction={{
                  label: "Retry",
                  onClick: () => refetch(),
                }}
              />
            </div>
          )}

          {!isLoading &&
            !isError &&
            (!data?.musterRoll || data.musterRoll.length === 0) && (
              <div className="p-6">
                <EmptyState
                  title="No attendance records found"
                  description={`No active staff attendance records for the month ${monthYear}.`}
                />
              </div>
            )}

          {!isLoading &&
            !isError &&
            data?.musterRoll &&
            data.musterRoll.length > 0 && (() => {
              const calendarEvents = new Map<
                string,
                {
                  date: string;
                  status: string;
                  eventName?: string | null;
                  isPaid?: boolean;
                }
              >();
              const firstBreakdown = (
                data.musterRoll[0] as {
                  dailyBreakdown?: Record<
                    string,
                    {
                      date?: string;
                      status: string;
                      eventName?: string | null;
                      isPaid?: boolean;
                    }
                  >;
                }
              )?.dailyBreakdown;
              if (firstBreakdown) {
                for (const [dateKey, day] of Object.entries(firstBreakdown)) {
                  if (
                    day.status === "holiday" ||
                    day.status === "branch_closure"
                  ) {
                    calendarEvents.set(dateKey, {
                      date: dateKey,
                      status: day.status,
                      eventName: day.eventName ?? null,
                      isPaid: Boolean(day.isPaid),
                    });
                  }
                }
              }
              const eventList = Array.from(calendarEvents.values()).sort(
                (a, b) => a.date.localeCompare(b.date),
              );

              return (
                <>
                  {eventList.length > 0 && (
                    <div className="px-4 py-2.5 border-b bg-muted/20 flex flex-wrap items-center gap-2 text-xs">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mr-1">
                        Holidays &amp; Closures:
                      </span>
                      {eventList.map((ev) => (
                        <Badge
                          key={ev.date}
                          variant="outline"
                          className={
                            ev.status === "branch_closure"
                              ? "border-destructive/40 bg-destructive/10 text-destructive"
                              : "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                          }
                        >
                          {ev.date}
                          {ev.eventName ? ` · ${ev.eventName}` : ""}
                          {ev.status === "holiday"
                            ? ev.isPaid
                              ? " (Paid)"
                              : " (Unpaid)"
                            : ev.isPaid
                              ? " (Closure · Paid)"
                              : " (Closure · Unpaid)"}
                        </Badge>
                      ))}
                    </div>
                  )}
                  {viewMode === "matrix" && (() => {
                    const dates: string[] =
                      (data as { dates?: string[] }).dates &&
                      (data as { dates?: string[] }).dates!.length > 0
                        ? (data as { dates?: string[] }).dates!
                        : Object.keys(firstBreakdown || {}).sort();

                    return (
                      <>
                        <div className="px-4 py-2 border-b bg-muted/10 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                          <span className="font-semibold uppercase tracking-wider mr-1">
                            Legend:
                          </span>
                          {[
                            { code: "P", text: "Present", cls: "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300" },
                            { code: "L", text: "Late", cls: "bg-orange-500/15 text-orange-800 dark:text-orange-300" },
                            { code: "E", text: "Early Exit", cls: "bg-amber-500/15 text-amber-800 dark:text-amber-300" },
                            { code: "I", text: "Incomplete", cls: "bg-yellow-500/20 text-yellow-900 dark:text-yellow-200" },
                            { code: "PL", text: "Paid Leave", cls: "bg-purple-500/15 text-purple-800 dark:text-purple-300" },
                            { code: "UL", text: "Unpaid Leave", cls: "bg-rose-500/15 text-rose-800 dark:text-rose-300" },
                            { code: "A", text: "Absent", cls: "bg-red-500/15 text-red-800 dark:text-red-300" },
                            { code: "WO", text: "Weekly Off", cls: "bg-muted text-muted-foreground" },
                            { code: "H", text: "Holiday", cls: "bg-amber-500/20 text-amber-900 dark:text-amber-200" },
                            { code: "C", text: "Closure", cls: "bg-destructive/15 text-destructive" },
                          ].map((item) => (
                            <span key={item.code} className="inline-flex items-center gap-1">
                              <span
                                className={`inline-flex h-4 min-w-5 items-center justify-center rounded px-1 font-semibold ${item.cls}`}
                              >
                                {item.code}
                              </span>
                              <span>{item.text}</span>
                            </span>
                          ))}
                        </div>
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-xs border-collapse">
                            <thead>
                              <tr className="border-b bg-muted/50 text-muted-foreground font-semibold">
                                <th className="sticky left-0 z-10 bg-muted p-2.5 min-w-44 border-r">
                                  Staff Member
                                </th>
                                {dates.map((dateStr) => {
                                  const dayNum = dateStr.slice(8, 10);
                                  const dow = new Date(`${dateStr}T00:00:00Z`).getUTCDay();
                                  const isWeekend = dow === 0;
                                  return (
                                    <th
                                      key={dateStr}
                                      className={`px-1 py-2 text-center min-w-8 border-r last:border-r-0 ${
                                        isWeekend ? "bg-muted/80" : ""
                                      }`}
                                      title={dateStr}
                                    >
                                      <div className="leading-none">{dayNum}</div>
                                      <div className="text-[10px] font-normal mt-0.5">
                                        {WEEKDAY_LETTERS[dow]}
                                      </div>
                                    </th>
                                  );
                                })}
                              </tr>
                            </thead>
                            <tbody className="divide-y">
                              {(data.musterRoll as MusterRollRow[]).map((row) => (
                                <tr
                                  key={row.staff._id}
                                  className="hover:bg-muted/20 transition-colors"
                                >
                                  <td className="sticky left-0 z-10 bg-background p-2.5 border-r">
                                    <button
                                      type="button"
                                      onClick={() => setSelectedStaffRow(row)}
                                      className="text-left hover:underline focus:outline-none"
                                      title="Click to view monthly calendar"
                                    >
                                      <div className="font-medium text-foreground">
                                        {row.staff.name}
                                      </div>
                                      <div className="text-[11px] text-muted-foreground">
                                        {row.staff.staffCode}
                                      </div>
                                    </button>
                                  </td>
                                  {dates.map((dateStr) => {
                                    const entry = row.dailyBreakdown?.[dateStr];
                                    const meta = getDayStatusMeta(entry);
                                    return (
                                      <td
                                        key={dateStr}
                                        className="p-0.5 text-center border-r last:border-r-0"
                                        title={buildDayTooltip(dateStr, entry)}
                                      >
                                        <span
                                          className={`inline-flex h-6 w-7 items-center justify-center rounded border text-[10px] font-semibold ${meta.cellClass}`}
                                        >
                                          {meta.code}
                                        </span>
                                      </td>
                                    );
                                  })}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </>
                    );
                  })()}
                  {viewMode === "summary" && (
                  <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b bg-muted/50 text-muted-foreground font-semibold">
                      <th className="p-3 min-w-45">Staff Member</th>
                      <th className="p-3 text-center">Eligible</th>
                      <th className="p-3 text-center text-emerald-700">
                        Present
                      </th>
                      <th className="p-3 text-center text-orange-700">Late</th>
                      <th className="p-3 text-center text-amber-700">
                        Early Exit
                      </th>
                      <th className="p-3 text-center text-purple-700">
                        Paid Leave
                      </th>
                      <th className="p-3 text-center text-rose-700">Unpaid</th>
                      <th className="p-3 text-center text-red-700">Absent</th>
                      <th className="p-3 text-center">Incomplete</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {data.musterRoll.map(
                      (row: {
                        staff: {
                          _id: string;
                          name: string;
                          staffCode: string;
                          designation?: string;
                        };
                        metrics: {
                          eligibleDays: number;
                          presentDays: number;
                          lateDays: number;
                          earlyDepartureDays: number;
                          approvedPaidLeaveDays: number;
                          approvedUnpaidLeaveDays: number;
                          absentDays: number;
                          incompleteDays: number;
                        };
                        dailyBreakdown?: Record<
                          string,
                          { status: string; date: string }
                        >;
                      }) => (
                        <tr
                          key={row.staff._id}
                          className="hover:bg-muted/30 transition-colors"
                        >
                          <td className="p-3">
                            <button
                              type="button"
                              onClick={() => setSelectedStaffRow(row as MusterRollRow)}
                              className="text-left hover:underline focus:outline-none"
                              title="Click to view full month date-wise calendar"
                            >
                              <div className="font-medium text-foreground">
                                {row.staff.name}
                              </div>
                              <div className="text-[11px] text-muted-foreground">
                                {row.staff.staffCode} • {row.staff.designation}
                              </div>
                            </button>
                          </td>
                          <td className="p-3 text-center font-medium">
                            {row.metrics.eligibleDays}
                          </td>
                          <td className="p-3 text-center font-semibold text-emerald-700">
                            {row.metrics.presentDays}
                          </td>
                          <td className="p-3 text-center text-orange-700">
                            {row.metrics.lateDays > 0 ? (
                              <Badge
                                variant="outline"
                                className="border-orange-200 bg-orange-50 text-orange-800"
                              >
                                {row.metrics.lateDays}
                              </Badge>
                            ) : (
                              "0"
                            )}
                          </td>
                          <td className="p-3 text-center text-amber-700">
                            {row.metrics.earlyDepartureDays > 0 ? (
                              <Badge
                                variant="outline"
                                className="border-amber-200 bg-amber-50 text-amber-800"
                              >
                                {row.metrics.earlyDepartureDays}
                              </Badge>
                            ) : (
                              "0"
                            )}
                          </td>
                          <td className="p-3 text-center text-purple-700 font-medium">
                            {row.metrics.approvedPaidLeaveDays}
                          </td>
                          <td className="p-3 text-center text-rose-700">
                            {row.metrics.approvedUnpaidLeaveDays}
                          </td>
                          <td className="p-3 text-center text-red-700 font-semibold">
                            {row.metrics.absentDays}
                          </td>
                          <td className="p-3 text-center">
                            <div className="inline-flex items-center justify-center gap-2">
                              <span
                                className={
                                  row.metrics.incompleteDays > 0
                                    ? "font-semibold text-amber-700"
                                    : "text-muted-foreground"
                                }
                              >
                                {row.metrics.incompleteDays}
                              </span>
                              {!isAllBranchesSelected &&
                                row.metrics.incompleteDays > 0 && (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    className="h-6 px-2 text-xs border-amber-300 text-amber-800 hover:bg-amber-50"
                                    onClick={() => {
                                      const staffIncomplete = (
                                        Object.values(
                                          row.dailyBreakdown || {},
                                        ) as Array<{
                                          status: string;
                                          date: string;
                                        }>
                                      )
                                        .filter(
                                          (d) => d.status === "incomplete",
                                        )
                                        .map((d) => ({
                                          staffId: row.staff._id,
                                          staffName: row.staff.name,
                                          staffCode: row.staff.staffCode,
                                          date: d.date,
                                        }));
                                      openReconcileDialog(staffIncomplete);
                                    }}
                                  >
                                    Reconcile
                                  </Button>
                                )}
                            </div>
                          </td>
                        </tr>
                      ),
                    )}
                  </tbody>
                </table>
              </div>
                  )}
                </>
              );
            })()}
        </CardContent>
      </Card>

      <Dialog
        isOpen={Boolean(selectedStaffRow)}
        onClose={() => setSelectedStaffRow(null)}
        title={
          selectedStaffRow
            ? `${selectedStaffRow.staff.name} — ${monthYear} Attendance Calendar`
            : "Attendance Calendar"
        }
        maxWidth="2xl"
      >
        {selectedStaffRow && (() => {
          const [yStr, mStr] = monthYear.split("-");
          const yearNum = Number(yStr);
          const monthNum = Number(mStr);
          const daysInMonth = new Date(Date.UTC(yearNum, monthNum, 0)).getUTCDate();
          const firstDow = new Date(Date.UTC(yearNum, monthNum - 1, 1)).getUTCDay();
          const cells: Array<string | null> = Array.from(
            { length: firstDow },
            () => null,
          );
          for (let d = 1; d <= daysInMonth; d++) {
            cells.push(`${monthYear}-${String(d).padStart(2, "0")}`);
          }

          return (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Badge variant="outline">{selectedStaffRow.staff.staffCode}</Badge>
                <Badge variant="outline" className="border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300">
                  Present: {selectedStaffRow.metrics.presentDays}
                </Badge>
                <Badge variant="outline" className="border-orange-500/40 bg-orange-500/10 text-orange-800 dark:text-orange-300">
                  Late: {selectedStaffRow.metrics.lateDays}
                </Badge>
                <Badge variant="outline" className="border-purple-500/40 bg-purple-500/10 text-purple-800 dark:text-purple-300">
                  Paid Leave: {selectedStaffRow.metrics.approvedPaidLeaveDays}
                </Badge>
                <Badge variant="outline" className="border-rose-500/40 bg-rose-500/10 text-rose-800 dark:text-rose-300">
                  Unpaid: {selectedStaffRow.metrics.approvedUnpaidLeaveDays}
                </Badge>
                <Badge variant="outline" className="border-red-500/40 bg-red-500/10 text-red-800 dark:text-red-300">
                  Absent: {selectedStaffRow.metrics.absentDays}
                </Badge>
                <Badge variant="outline" className="border-yellow-500/40 bg-yellow-500/10 text-yellow-900 dark:text-yellow-200">
                  Incomplete: {selectedStaffRow.metrics.incompleteDays}
                </Badge>
              </div>

              <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold text-muted-foreground">
                {WEEKDAY_LABELS.map((w) => (
                  <div key={w} className="py-1">
                    {w}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1.5">
                {cells.map((dateStr, idx) => {
                  if (!dateStr) {
                    return <div key={`empty-${idx}`} className="h-16 rounded-md bg-muted/20" />;
                  }
                  const entry = selectedStaffRow.dailyBreakdown?.[dateStr];
                  const meta = getDayStatusMeta(entry);
                  return (
                    <div
                      key={dateStr}
                      title={buildDayTooltip(dateStr, entry)}
                      className={`h-16 rounded-md border p-1.5 flex flex-col justify-between text-left ${meta.cellClass}`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold">
                          {Number(dateStr.slice(8, 10))}
                        </span>
                        <span className="text-[10px] font-bold">{meta.code}</span>
                      </div>
                      <div className="text-[10px] leading-tight line-clamp-2">
                        {entry?.eventName ? entry.eventName : meta.label}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })()}
      </Dialog>

      <Dialog
        isOpen={reconcileItems.length > 0}
        onClose={() => setReconcileItems([])}
        title={`Reconcile Incomplete Days (${reconcileItems.length})`}
        maxWidth="lg"
      >
        <div className="space-y-4">
          <p className="text-xs text-muted-foreground">
            Select the incomplete days to reconcile before running payroll.
          </p>

          <div className="max-h-56 overflow-y-auto rounded-md border divide-y">
            {reconcileItems.map((item) => {
              const key = `${item.staffId}:${item.date}`;
              return (
                <label
                  key={key}
                  className="flex items-center justify-between gap-3 px-3 py-2 text-sm cursor-pointer hover:bg-muted/40"
                >
                  <div className="flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={Boolean(selectedKeys[key])}
                      onChange={(e) =>
                        setSelectedKeys((prev) => ({
                          ...prev,
                          [key]: e.target.checked,
                        }))
                      }
                    />
                    <span className="font-medium">{item.staffName}</span>
                    <span className="text-xs text-muted-foreground">
                      {item.staffCode}
                    </span>
                  </div>
                  <Badge variant="outline" className="text-xs">
                    {item.date}
                  </Badge>
                </label>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium">
                Target Status
              </label>
              <Select
                value={targetStatus}
                onChange={(e) =>
                  setTargetStatus(e.target.value as "present" | "absent")
                }
              >
                <option value="present">Present</option>
                <option value="absent">Absent</option>
              </Select>
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium">
                Reason (required)
              </label>
              <Input
                value={reconcileReason}
                onChange={(e) => setReconcileReason(e.target.value)}
                placeholder="e.g. Biometric device missed out-punch"
              />
            </div>
          </div>

          {reconcileError && (
            <p className="text-xs text-destructive">{reconcileError}</p>
          )}

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setReconcileItems([])}
              disabled={isReconciling}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleBulkReconcile}
              disabled={isReconciling}
            >
              {isReconciling ? "Reconciling..." : "Confirm Reconcile"}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
