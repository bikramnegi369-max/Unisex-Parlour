"use client";

import { useMemo, useState } from "react";
import { CalendarRange, CheckCircle2, Info, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useSyncProviderNow } from "../hooks/useAttendance";
import { getErrorMessage } from "@/lib/api/errors";

interface SyncDateRangeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  today: string;
}

function addDays(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function monthStart(isoDate: string): string {
  return `${isoDate.slice(0, 7)}-01`;
}

function previousMonthRange(today: string): { from: string; to: string } {
  const firstOfThisMonth = new Date(`${monthStart(today)}T00:00:00.000Z`);
  const lastOfPrevMonth = new Date(firstOfThisMonth);
  lastOfPrevMonth.setUTCDate(0);
  const to = lastOfPrevMonth.toISOString().slice(0, 10);
  return { from: monthStart(to), to };
}

function daysBetweenInclusive(fromDate: string, toDate: string): number {
  const from = new Date(`${fromDate}T00:00:00.000Z`).getTime();
  const to = new Date(`${toDate}T00:00:00.000Z`).getTime();
  if (!Number.isFinite(from) || !Number.isFinite(to) || from > to) return 0;
  return Math.floor((to - from) / (24 * 60 * 60 * 1000)) + 1;
}

export default function SyncDateRangeDialog({
  open,
  onOpenChange,
  today,
}: SyncDateRangeDialogProps) {
  const [fromDate, setFromDate] = useState(() => monthStart(today));
  const [toDate, setToDate] = useState(() => today);
  const syncMutation = useSyncProviderNow();

  const totalDays = useMemo(
    () => daysBetweenInclusive(fromDate, toDate),
    [fromDate, toDate],
  );
  const chunkCount = totalDays > 0 ? Math.ceil(totalDays / 7) : 0;
  const isValidRange =
    Boolean(fromDate) &&
    Boolean(toDate) &&
    fromDate <= toDate &&
    toDate <= today &&
    totalDays > 0;

  const applyPreset = (from: string, to: string) => {
    setFromDate(from);
    setToDate(to > today ? today : to);
  };

  const handleSubmit = () => {
    if (!isValidRange) return;
    syncMutation.mutate(
      { providerName: "etimeoffice", fromDate, toDate },
      {
        onSuccess: (res) => {
          toast.success(
            res.message || `Synced attendance from ${fromDate} to ${toDate}.`,
          );
          onOpenChange(false);
        },
        onError: (error) => {
          toast.error(getErrorMessage(error, "Date-range attendance sync failed."));
        },
      },
    );
  };

  return (
    <Dialog
      isOpen={open}
      onClose={() => onOpenChange(false)}
      title="Sync Date Range / Backfill"
      maxWidth="md"
    >
      <div className="space-y-4">
        <p className="flex items-start gap-2 text-sm text-muted-foreground">
          <CalendarRange className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          <span>
            Pull historical attendance summaries from E-TimeOffice in safe
            7-day chunks. Duplicate punches are automatically skipped.
          </span>
        </p>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-muted-foreground">
              Quick presets
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => applyPreset(today, today)}
              >
                Today
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => applyPreset(addDays(today, -6), today)}
              >
                Last 7 days
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => applyPreset(monthStart(today), today)}
              >
                This month
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  const prev = previousMonthRange(today);
                  applyPreset(prev.from, prev.to);
                }}
              >
                Last month
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="backfill-from-date"
                className="text-xs font-medium text-foreground"
              >
                From date
              </label>
              <Input
                id="backfill-from-date"
                type="date"
                value={fromDate}
                max={toDate || today}
                onChange={(e) => setFromDate(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="backfill-to-date"
                className="text-xs font-medium text-foreground"
              >
                To date
              </label>
              <Input
                id="backfill-to-date"
                type="date"
                value={toDate}
                min={fromDate}
                max={today}
                onChange={(e) => setToDate(e.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 rounded-md border bg-muted/40 px-3 py-2 text-xs">
            {isValidRange ? (
              <>
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <span className="font-medium text-foreground">
                  {totalDays} day{totalDays === 1 ? "" : "s"} selected
                </span>
                <Badge variant="outline" className="ml-auto">
                  {chunkCount} chunk{chunkCount === 1 ? "" : "s"} (7d max)
                </Badge>
              </>
            ) : (
              <>
                <Info className="h-4 w-4 shrink-0 text-amber-600" />
                <span className="text-amber-700">
                  Choose a valid range on or before {today}.
                </span>
              </>
            )}
          </div>

          <div className="flex items-start gap-2 rounded-md border border-blue-200 bg-blue-50/60 px-3 py-2 text-xs text-blue-900">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600" />
            <p>
              Safe for rolling deploys: uses a database-backed lock and
              idempotent event IDs. Review payroll conflicts if syncing a
              previous month.
            </p>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button
            type="button"
            variant="outline"
            disabled={syncMutation.isPending}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            disabled={!isValidRange || syncMutation.isPending}
            onClick={handleSubmit}
          >
            <RefreshCw
              className={`mr-2 h-4 w-4 ${syncMutation.isPending ? "animate-spin" : ""}`}
            />
            {syncMutation.isPending ? "Syncing..." : "Start Sync"}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
