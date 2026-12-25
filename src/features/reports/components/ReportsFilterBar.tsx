import React, { useMemo, useState } from "react";
import { format, subDays, startOfMonth } from "date-fns";
import { AlertCircle, Calendar, CheckCircle2, Download, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { ReportsFilterParams } from "../types/reports.types";

export type DatePresetId = "today" | "last7" | "last30" | "thisMonth";

export const DATE_PRESETS: ReadonlyArray<{
  id: DatePresetId;
  label: string;
  getRange: (today: Date) => [Date, Date];
}> = [
  { id: "today", label: "Today", getRange: (today) => [today, today] },
  { id: "last7", label: "Last 7D", getRange: (today) => [subDays(today, 6), today] },
  { id: "last30", label: "Last 30D", getRange: (today) => [subDays(today, 29), today] },
  // Use Month-to-Date (up to today) rather than endOfMonth so period-over-period comparisons exclude future days.
  { id: "thisMonth", label: "This Month", getRange: (today) => [startOfMonth(today), today] },
];

export function resolvePresetRange(
  presetId: DatePresetId,
  referenceDate: Date = new Date(),
): Pick<ReportsFilterParams, "startDate" | "endDate"> {
  const preset = DATE_PRESETS.find((item) => item.id === presetId) ?? DATE_PRESETS[2];
  const [start, end] = preset.getRange(referenceDate);
  return {
    startDate: format(start, "yyyy-MM-dd"),
    endDate: format(end, "yyyy-MM-dd"),
  };
}

export function detectActivePreset(
  startDate: string,
  endDate: string,
  preferredPreset?: DatePresetId | null,
  referenceDate: Date = new Date(),
): DatePresetId | "custom" {
  const matches = (preset: (typeof DATE_PRESETS)[number]) => {
    const [start, end] = preset.getRange(referenceDate);
    return (
      format(start, "yyyy-MM-dd") === startDate &&
      format(end, "yyyy-MM-dd") === endDate
    );
  };

  // Honor preferredPreset only as a tie-breaker when multiple presets share dates (e.g. 1st of month).
  if (preferredPreset) {
    const preferred = DATE_PRESETS.find((item) => item.id === preferredPreset);
    if (preferred && matches(preferred)) {
      return preferred.id;
    }
  }

  return DATE_PRESETS.find(matches)?.id ?? "custom";
}

export type RefreshStatus = "idle" | "refreshing" | "success" | "error";

interface ReportsFilterBarProps {
  filters: ReportsFilterParams;
  onFilterChange: (newFilters: ReportsFilterParams) => void;
  onRefresh?: () => void;
  onExportCsv?: () => void;
  exportable?: boolean;
  isExporting?: boolean;
  isFetching?: boolean;
  refreshStatus?: RefreshStatus;
}

export const ReportsFilterBar: React.FC<ReportsFilterBarProps> = ({
  filters,
  onFilterChange,
  onRefresh,
  onExportCsv,
  exportable = false,
  isExporting = false,
  isFetching = false,
  refreshStatus = "idle",
}) => {
  const [preferredPreset, setPreferredPreset] = useState<DatePresetId | null>(null);

  const activePreset = useMemo(
    () => detectActivePreset(filters.startDate, filters.endDate, preferredPreset),
    [filters.startDate, filters.endDate, preferredPreset],
  );

  const handlePresetChange = (presetId: DatePresetId) => {
    setPreferredPreset(presetId);
    onFilterChange({
      ...filters,
      ...resolvePresetRange(presetId),
    });
  };

  const handleDateInputChange = (field: "startDate" | "endDate", value: string) => {
    if (!value) return;
    setPreferredPreset(null);

    if (field === "startDate") {
      onFilterChange({
        ...filters,
        startDate: value,
        endDate: value > filters.endDate ? value : filters.endDate,
      });
      return;
    }

    onFilterChange({
      ...filters,
      startDate: value < filters.startDate ? value : filters.startDate,
      endDate: value,
    });
  };

  const isCustomRange = activePreset === "custom";

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-border/40 bg-card/60 p-4 shadow-sm backdrop-blur-md md:flex-row md:items-center md:justify-between">
      {/* Date Presets and Inputs */}
      <div className="flex flex-wrap items-center gap-2">
        <div
          role="group"
          aria-label="Date range presets"
          className="inline-flex items-center gap-1 rounded-lg border border-border bg-background p-1 text-xs"
        >
          {DATE_PRESETS.map((preset) => {
            const isActive = activePreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => handlePresetChange(preset.id)}
                className={cn(
                  "rounded-md px-2.5 py-1 font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1",
                  isActive
                    ? "bg-primary text-primary-foreground shadow-xs shadow-primary/25 font-semibold"
                    : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                )}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        {/* Custom Date Pickers */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div
            className={cn(
              "flex items-center gap-1 rounded-lg border bg-background px-2.5 py-1.5 transition-colors",
              isCustomRange ? "border-primary/40" : "border-border",
            )}
          >
            <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
            <input
              type="date"
              aria-label="Start date"
              value={filters.startDate}
              max={filters.endDate}
              onChange={(e) => handleDateInputChange("startDate", e.target.value)}
              className="bg-transparent focus:outline-none"
            />
          </div>
          <span className="text-muted-foreground">to</span>
          <div
            className={cn(
              "flex items-center gap-1 rounded-lg border bg-background px-2.5 py-1.5 transition-colors",
              isCustomRange ? "border-primary/40" : "border-border",
            )}
          >
            <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
            <input
              type="date"
              aria-label="End date"
              value={filters.endDate}
              min={filters.startDate}
              onChange={(e) => handleDateInputChange("endDate", e.target.value)}
              className="bg-transparent focus:outline-none"
            />
          </div>
          {isCustomRange && (
            <span className="rounded-md border border-primary/20 bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
              Custom
            </span>
          )}
        </div>

        {/* Comparison Toggle */}
        <div className="flex items-center gap-2 rounded-lg border border-border bg-background px-2.5 py-1 text-xs">
          <label className="flex cursor-pointer items-center gap-1.5 font-medium">
            <input
              type="checkbox"
              checked={filters.compareWith === "previous_period"}
              onChange={(e) =>
                onFilterChange({
                  ...filters,
                  compareWith: e.target.checked ? "previous_period" : "none",
                })
              }
              className="rounded border-border text-primary focus:ring-0"
            />
            Compare with previous period
          </label>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex items-center gap-2">
        {onRefresh && (() => {
          const effectiveStatus: RefreshStatus =
            isFetching || refreshStatus === "refreshing" ? "refreshing" : refreshStatus;
          return (
            <button
              type="button"
              onClick={onRefresh}
              disabled={isFetching}
              aria-busy={isFetching}
              aria-live="polite"
              data-refresh-status={effectiveStatus}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-80",
                effectiveStatus === "success"
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                  : effectiveStatus === "error"
                    ? "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-400"
                    : effectiveStatus === "refreshing"
                      ? "border-primary/40 bg-primary/5 text-primary animate-pulse"
                      : "border-border bg-background hover:bg-muted",
              )}
              title="Refresh Report Data"
            >
              {effectiveStatus === "success" ? (
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              ) : effectiveStatus === "error" ? (
                <AlertCircle className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
              ) : (
                <RefreshCw className={cn("h-3.5 w-3.5", isFetching && "animate-spin")} />
              )}
              <span>
                {effectiveStatus === "refreshing"
                  ? "Refreshing..."
                  : effectiveStatus === "success"
                    ? "Refreshed"
                    : effectiveStatus === "error"
                      ? "Failed"
                      : "Refresh"}
              </span>
            </button>
          );
        })()}
        {exportable && onExportCsv && (
          <button
            type="button"
            onClick={onExportCsv}
            disabled={isExporting}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground shadow transition hover:bg-primary/90 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            {isExporting ? "Exporting..." : "Export CSV"}
          </button>
        )}
      </div>
    </div>
  );
};
