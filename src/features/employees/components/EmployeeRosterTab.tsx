"use client";

import React, { useState, useMemo } from "react";
import { format } from "date-fns";
import {
  Clock,
  Plus,
  Trash2,
  Save,
  Building2,
  Loader2,
  RotateCcw,
  Info,
  AlertTriangle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  useStaffRoster,
  useUpdateStaffRoster,
  useResetStaffRoster,
  useStaffBranches,
} from "../hooks/useEmployees";
import type {
  DaySchedule,
  DateOverride,
  ShiftTime,
  StaffRosterResponse,
} from "../api/employees.api";
import type { StaffBranch } from "../types/employee.types";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { hasPermission } from "@/lib/permissions";

const DAYS_OF_WEEK = [
  { index: 1, name: "Monday" },
  { index: 2, name: "Tuesday" },
  { index: 3, name: "Wednesday" },
  { index: 4, name: "Thursday" },
  { index: 5, name: "Friday" },
  { index: 6, name: "Saturday" },
  { index: 0, name: "Sunday" },
];

const EMPTY_WEEKLY_SCHEDULE: DaySchedule[] = DAYS_OF_WEEK.map(({ index }) => ({
  dayOfWeek: index,
  isWorkingDay: false,
  shifts: [],
}));

function hasOverlappingOrInvalidShifts(shifts: ShiftTime[]): string | null {
  for (const s of shifts) {
    if (!s.startTime || !s.endTime) {
      return "Shift start and end times are required.";
    }
    if (s.startTime >= s.endTime) {
      return `Shift end time (${s.endTime}) must be after start time (${s.startTime}).`;
    }
  }
  const sorted = [...shifts].sort((a, b) =>
    a.startTime.localeCompare(b.startTime),
  );
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i].startTime < sorted[i - 1].endTime) {
      return `Overlapping shifts (${sorted[i - 1].startTime}–${sorted[i - 1].endTime} and ${sorted[i].startTime}–${sorted[i].endTime}).`;
    }
  }
  return null;
}

interface EmployeeRosterTabProps {
  employeeId: string;
}

// ---------------------------------------------------------------------------
// Inner Roster Form Component
// Keyed on branch + source + roster updatedAt so remote updates cleanly reset
// local draft state without setState-inside-useEffect.
// ---------------------------------------------------------------------------
interface RosterFormEditorProps {
  employeeId: string;
  effectiveBranchId: string;
  rosterResponse: StaffRosterResponse;
  canEdit: boolean;
}

function RosterFormEditor({
  employeeId,
  effectiveBranchId,
  rosterResponse,
  canEdit,
}: RosterFormEditorProps) {
  const updateRosterMutation = useUpdateStaffRoster();
  const resetRosterMutation = useResetStaffRoster();

  const rosterData = rosterResponse.roster;
  const branchDefaultSchedule = rosterResponse.branchDefaultSchedule;
  const isCustomRoster = rosterResponse.isCustomRoster;
  const hasSavedRosterDoc = Boolean(rosterData);

  const initialSchedule = useMemo<DaySchedule[]>(() => {
    if (
      rosterResponse.effectiveWeeklySchedule &&
      rosterResponse.effectiveWeeklySchedule.length > 0
    ) {
      return rosterResponse.effectiveWeeklySchedule;
    }
    return EMPTY_WEEKLY_SCHEDULE;
  }, [rosterResponse.effectiveWeeklySchedule]);

  const [schedule, setSchedule] = useState<DaySchedule[]>(initialSchedule);
  const [isWeeklyDirty, setIsWeeklyDirty] = useState(false);

  const [overrides, setOverrides] = useState<DateOverride[]>(
    () => rosterData?.overrides || [],
  );

  const [effectiveFrom] = useState<string>(() =>
    rosterData?.effectiveFrom
      ? format(new Date(rosterData.effectiveFrom), "yyyy-MM-dd")
      : "",
  );

  const [effectiveTo] = useState<string>(() =>
    rosterData?.effectiveTo
      ? format(new Date(rosterData.effectiveTo), "yyyy-MM-dd")
      : "",
  );

  const [confirmingReset, setConfirmingReset] = useState(false);

  // Override form state
  const [newOverrideDate, setNewOverrideDate] = useState("");
  const [newOverrideIsWorking, setNewOverrideIsWorking] = useState(false);
  const [newOverrideReason, setNewOverrideReason] = useState("");
  const [newOverrideStart, setNewOverrideStart] = useState("09:00");
  const [newOverrideEnd, setNewOverrideEnd] = useState("17:00");

  const getDefaultShiftsForDay = (dayIndex: number): ShiftTime[] => {
    const branchDay = branchDefaultSchedule?.find(
      (d) => d.dayOfWeek === dayIndex,
    );
    if (branchDay && branchDay.shifts.length > 0) {
      return branchDay.shifts.map((s) => ({ ...s }));
    }
    const firstOpenBranchDay = branchDefaultSchedule?.find(
      (d) => d.isWorkingDay && d.shifts.length > 0,
    );
    if (firstOpenBranchDay) {
      return [{ ...firstOpenBranchDay.shifts[0] }];
    }
    return [{ startTime: "09:00", endTime: "17:00" }];
  };

  const handleToggleWorkingDay = (dayIndex: number, isWorking: boolean) => {
    setIsWeeklyDirty(true);
    setSchedule((prev) =>
      prev.map((day) => {
        if (day.dayOfWeek === dayIndex) {
          return {
            ...day,
            isWorkingDay: isWorking,
            shifts:
              isWorking && day.shifts.length === 0
                ? getDefaultShiftsForDay(dayIndex)
                : day.shifts,
          };
        }
        return day;
      }),
    );
  };

  const handleAddShift = (dayIndex: number) => {
    setIsWeeklyDirty(true);
    setSchedule((prev) =>
      prev.map((day) => {
        if (day.dayOfWeek === dayIndex) {
          return {
            ...day,
            shifts: [...day.shifts, { startTime: "14:00", endTime: "18:00" }],
          };
        }
        return day;
      }),
    );
  };

  const handleRemoveShift = (dayIndex: number, shiftIndex: number) => {
    setIsWeeklyDirty(true);
    setSchedule((prev) =>
      prev.map((day) => {
        if (day.dayOfWeek === dayIndex) {
          const nextShifts = day.shifts.filter((_, idx) => idx !== shiftIndex);
          return {
            ...day,
            shifts: nextShifts,
            isWorkingDay: nextShifts.length > 0,
          };
        }
        return day;
      }),
    );
  };

  const handleUpdateShiftTime = (
    dayIndex: number,
    shiftIndex: number,
    field: "startTime" | "endTime",
    val: string,
  ) => {
    setIsWeeklyDirty(true);
    setSchedule((prev) =>
      prev.map((day) => {
        if (day.dayOfWeek === dayIndex) {
          const nextShifts = [...day.shifts];
          nextShifts[shiftIndex] = {
            ...nextShifts[shiftIndex],
            [field]: val,
          };
          return { ...day, shifts: nextShifts };
        }
        return day;
      }),
    );
  };

  const handleAddOverride = () => {
    if (!newOverrideDate) {
      toast.error("Please specify a date for the override.");
      return;
    }

    if (newOverrideIsWorking && newOverrideStart >= newOverrideEnd) {
      toast.error("Override end time must be after start time.");
      return;
    }

    const shifts: ShiftTime[] = newOverrideIsWorking
      ? [{ startTime: newOverrideStart, endTime: newOverrideEnd }]
      : [];

    const newOverride: DateOverride = {
      date: newOverrideDate,
      isWorkingDay: newOverrideIsWorking,
      reason: newOverrideReason.trim(),
      shifts,
    };

    setOverrides((prev) => [
      ...prev.filter((o) => o.date !== newOverrideDate),
      newOverride,
    ]);
    setNewOverrideDate("");
    setNewOverrideReason("");
    toast.success("Schedule override added.");
  };

  const handleRemoveOverride = (date: string) => {
    setOverrides((prev) => prev.filter((o) => o.date !== date));
  };

  const handleSaveRoster = async () => {
    if (!effectiveBranchId) {
      toast.error("Please select a branch to configure the roster.");
      return;
    }

    // Only validate & persist weeklySchedule when it is already custom or edited by the user.
    // This keeps override-only saves dynamically inheriting live branch operating hours.
    const shouldPersistWeekly = isCustomRoster || isWeeklyDirty;

    if (shouldPersistWeekly) {
      for (const day of schedule) {
        if (day.isWorkingDay) {
          const err = hasOverlappingOrInvalidShifts(day.shifts);
          if (err) {
            const label =
              DAYS_OF_WEEK.find((d) => d.index === day.dayOfWeek)?.name ||
              "Schedule";
            toast.error(`${label}: ${err}`);
            return;
          }
        }
      }
    }

    for (const ov of overrides) {
      if (ov.isWorkingDay) {
        const err = hasOverlappingOrInvalidShifts(ov.shifts);
        if (err) {
          toast.error(`Override ${ov.date}: ${err}`);
          return;
        }
      }
    }

    try {
      await updateRosterMutation.mutateAsync({
        staffId: employeeId,
        payload: {
          branchId: effectiveBranchId,
          ...(shouldPersistWeekly ? { weeklySchedule: schedule } : {}),
          overrides,
          effectiveFrom: effectiveFrom
            ? new Date(effectiveFrom).toISOString()
            : undefined,
          effectiveTo: effectiveTo ? new Date(effectiveTo).toISOString() : null,
        },
      });
      toast.success(
        shouldPersistWeekly
          ? "Custom staff shift roster saved."
          : "Date overrides saved. Weekly schedule continues inheriting branch hours.",
      );
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Failed to update staff roster";
      toast.error(msg);
    }
  };

  const handleResetToBranchHours = async () => {
    if (!effectiveBranchId) return;
    try {
      await resetRosterMutation.mutateAsync({
        staffId: employeeId,
        branchId: effectiveBranchId,
      });
      setConfirmingReset(false);
      toast.success("Roster reset to inherit branch operating hours.");
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Failed to reset staff roster";
      toast.error(msg);
    }
  };

  const isBusy =
    updateRosterMutation.isPending || resetRosterMutation.isPending;

  return (
    <>
      {/* Context Banner */}
      {rosterResponse.source === "branch_hours" && !isWeeklyDirty && (
        <div className="bg-sky-500/10 border border-sky-500/30 rounded-xl p-3.5 flex items-start gap-2.5 text-xs text-sky-900 dark:text-sky-200">
          <Info className="h-4 w-4 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
          <p>
            This employee is currently inheriting live operating hours from{" "}
            <span className="font-semibold">Branch Settings</span>. Updating
            branch hours automatically updates their schedule unless you edit
            and save custom shifts below.
          </p>
        </div>
      )}

      {rosterResponse.source === "unconfigured" && !isWeeklyDirty && (
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-3.5 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
          <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <p>
            Neither a custom roster nor branch operating hours are configured
            for this branch. Configure default operating hours in{" "}
            <span className="font-semibold">Settings → Branch Settings</span>{" "}
            or set a custom schedule below.
          </p>
        </div>
      )}

      <div className="flex items-center justify-end gap-2 mb-2 flex-wrap">
        {canEdit && hasSavedRosterDoc && !confirmingReset && (
          <Button
            type="button"
            variant="outline"
            onClick={() => setConfirmingReset(true)}
            disabled={isBusy}
            className="h-9 gap-1.5 text-xs font-semibold"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset to Branch Hours
          </Button>
        )}
        {canEdit && confirmingReset && (
          <div className="flex items-center gap-2 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-1.5 text-xs">
            <span className="text-rose-700 dark:text-rose-300 font-medium">
              Remove custom roster &amp; overrides?
            </span>
            <Button
              type="button"
              size="sm"
              variant="destructive"
              onClick={handleResetToBranchHours}
              disabled={isBusy}
              className="h-7 px-2.5 text-xs"
            >
              {resetRosterMutation.isPending ? "Resetting..." : "Confirm Reset"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setConfirmingReset(false)}
              disabled={isBusy}
              className="h-7 px-2 text-xs"
            >
              Cancel
            </Button>
          </div>
        )}
        {canEdit && (
          <Button
            onClick={handleSaveRoster}
            disabled={isBusy}
            className="h-9 gap-1.5 text-xs font-semibold shadow-xs"
          >
            <Save className="h-3.5 w-3.5" />
            {updateRosterMutation.isPending
              ? "Saving..."
              : isWeeklyDirty && !isCustomRoster
                ? "Save Custom Roster"
                : "Save Roster Changes"}
          </Button>
        )}
      </div>

      {/* Weekly Schedule Days */}
      <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-xs">
        <div className="px-5 py-3.5 border-b border-border bg-muted/40 flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Weekly Recurring Working Shifts
          </h3>
          <span className="text-[11px] text-muted-foreground">
            {isCustomRoster || isWeeklyDirty
              ? "Custom schedule (overrides branch hours)"
              : rosterResponse.source === "branch_hours"
                ? "Live preview from Branch Settings"
                : "Split shifts supported (e.g. morning + evening)"}
          </span>
        </div>

        <div className="divide-y divide-border">
          {DAYS_OF_WEEK.map(({ index: dayIndex, name }) => {
            const daySchedule = schedule.find(
              (d) => d.dayOfWeek === dayIndex,
            ) || {
              dayOfWeek: dayIndex,
              isWorkingDay: false,
              shifts: [],
            };

            return (
              <div
                key={dayIndex}
                className={`p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 transition-colors ${
                  daySchedule.isWorkingDay
                    ? "bg-background"
                    : "bg-muted/15 opacity-75"
                }`}
              >
                {/* Day Switcher */}
                <div className="flex items-center gap-3 w-36 shrink-0">
                  <Switch
                    checked={daySchedule.isWorkingDay}
                    onCheckedChange={(checked) =>
                      canEdit && handleToggleWorkingDay(dayIndex, checked)
                    }
                    disabled={!canEdit}
                  />
                  <div>
                    <span className="text-xs font-bold text-foreground block">
                      {name}
                    </span>
                    <span
                      className={`text-[10px] font-semibold ${
                        daySchedule.isWorkingDay
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-muted-foreground"
                      }`}
                    >
                      {daySchedule.isWorkingDay ? "Working" : "Weekly Off"}
                    </span>
                  </div>
                </div>

                {/* Shift Intervals */}
                <div className="flex-1">
                  {daySchedule.isWorkingDay && (
                    <div className="space-y-2">
                      {daySchedule.shifts.map((shift, shiftIndex) => (
                        <div
                          key={shiftIndex}
                          className="flex items-center gap-2 flex-wrap"
                        >
                          <div className="flex items-center gap-1.5 bg-muted/30 border border-input rounded-lg px-2.5 py-1">
                            <Clock className="h-3 w-3 text-muted-foreground" />
                            <input
                              type="time"
                              value={shift.startTime}
                              onChange={(e) =>
                                canEdit &&
                                handleUpdateShiftTime(
                                  dayIndex,
                                  shiftIndex,
                                  "startTime",
                                  e.target.value,
                                )
                              }
                              disabled={!canEdit}
                              className="text-xs bg-transparent border-0 font-medium focus:outline-none"
                            />
                            <span className="text-xs text-muted-foreground">
                              to
                            </span>
                            <input
                              type="time"
                              value={shift.endTime}
                              onChange={(e) =>
                                canEdit &&
                                handleUpdateShiftTime(
                                  dayIndex,
                                  shiftIndex,
                                  "endTime",
                                  e.target.value,
                                )
                              }
                              disabled={!canEdit}
                              className="text-xs bg-transparent border-0 font-medium focus:outline-none"
                            />
                          </div>

                          {daySchedule.shifts.length > 1 && canEdit && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() =>
                                handleRemoveShift(dayIndex, shiftIndex)
                              }
                              className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      ))}

                      {canEdit && daySchedule.shifts.length < 3 && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleAddShift(dayIndex)}
                          className="h-6 px-2 text-[10px] gap-1 text-muted-foreground"
                        >
                          <Plus className="h-2.5 w-2.5" /> Add Split Shift
                        </Button>
                      )}
                    </div>
                  )}

                  {!daySchedule.isWorkingDay && (
                    <span className="text-xs text-muted-foreground italic">
                      Scheduled Day Off. No appointments will be bookable on this
                      day.
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Date Specific Overrides */}
      <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-xs">
        <div className="px-5 py-3.5 border-b border-border bg-muted/40 flex items-center justify-between">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Date-Specific Schedule Overrides
            </h3>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Set temporary customized shift hours or mark specific days off
              (e.g., custom holiday or special overtime shifts).
            </p>
          </div>
        </div>

        <div className="p-5 space-y-4">
          {/* Add Override Form */}
          {canEdit && (
            <div className="bg-muted/20 border border-border/80 p-4 rounded-xl flex flex-col md:flex-row md:items-end gap-3 text-xs">
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-muted-foreground">
                  Date
                </label>
                <input
                  type="date"
                  value={newOverrideDate}
                  onChange={(e) => setNewOverrideDate(e.target.value)}
                  className="h-8 px-2.5 text-xs bg-background border border-input rounded-lg font-medium text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-muted-foreground">
                  Shift Type
                </label>
                <select
                  value={newOverrideIsWorking ? "working" : "off"}
                  onChange={(e) =>
                    setNewOverrideIsWorking(e.target.value === "working")
                  }
                  className="h-8 px-2.5 text-xs bg-background border border-input rounded-lg font-medium text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                >
                  <option value="off">Special Off Day</option>
                  <option value="working">Custom Working Shift</option>
                </select>
              </div>

              {newOverrideIsWorking && (
                <>
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-muted-foreground">
                      Start Time
                    </label>
                    <input
                      type="time"
                      value={newOverrideStart}
                      onChange={(e) => setNewOverrideStart(e.target.value)}
                      className="h-8 px-2 text-xs bg-background border border-input rounded-lg font-medium text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-muted-foreground">
                      End Time
                    </label>
                    <input
                      type="time"
                      value={newOverrideEnd}
                      onChange={(e) => setNewOverrideEnd(e.target.value)}
                      className="h-8 px-2 text-xs bg-background border border-input rounded-lg font-medium text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                  </div>
                </>
              )}

              <div className="space-y-1 flex-1">
                <label className="text-[11px] font-semibold text-muted-foreground">
                  Reason (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Salon maintenance day off"
                  value={newOverrideReason}
                  onChange={(e) => setNewOverrideReason(e.target.value)}
                  className="h-8 px-2.5 text-xs bg-background border border-input rounded-lg font-medium text-foreground focus:outline-none focus:ring-1 focus:ring-primary w-full"
                />
              </div>

              <Button
                type="button"
                onClick={handleAddOverride}
                className="h-8 text-xs gap-1 font-semibold"
              >
                <Plus className="h-3.5 w-3.5" /> Add Override
              </Button>
            </div>
          )}

          {/* Overrides Table */}
          {overrides.length === 0 ? (
            <p className="text-xs text-muted-foreground italic text-center py-4">
              No date-specific overrides configured. Recurring weekly schedule
              is active for all dates.
            </p>
          ) : (
            <div className="divide-y divide-border/60 border border-border/80 rounded-xl overflow-hidden">
              {overrides.map((override) => (
                <div
                  key={override.date}
                  className="px-4 py-3 flex items-center justify-between text-xs bg-background hover:bg-muted/10 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <span className="font-bold text-foreground font-mono">
                      {override.date}
                    </span>
                    <Badge
                      variant="outline"
                      className={
                        override.isWorkingDay
                          ? "bg-emerald-500/10 text-emerald-700 border-emerald-500/30"
                          : "bg-rose-500/10 text-rose-700 border-rose-500/30"
                      }
                    >
                      {override.isWorkingDay ? "Custom Shift" : "Special Off"}
                    </Badge>
                    {override.isWorkingDay && override.shifts.length > 0 && (
                      <span className="text-muted-foreground font-medium">
                        {override.shifts
                          .map((s) => `${s.startTime} - ${s.endTime}`)
                          .join(", ")}
                      </span>
                    )}
                    {override.reason && (
                      <span className="text-muted-foreground italic">
                        ({override.reason})
                      </span>
                    )}
                  </div>

                  {canEdit && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleRemoveOverride(override.date)}
                      className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
}

export function EmployeeRosterTab({ employeeId }: EmployeeRosterTabProps) {
  const { user } = useAuth();
  const canEdit = hasPermission(user, "employees.update");

  const { data: staffBranches } = useStaffBranches(employeeId);
  const activeBranches = useMemo(
    () => (staffBranches || []).filter((b: StaffBranch) => b.isActive),
    [staffBranches],
  );

  const defaultBranchId = useMemo(() => {
    if (activeBranches.length === 0) return "";
    const primary = activeBranches.find((b: StaffBranch) => b.isPrimary);
    return primary?.branchId?._id || activeBranches[0]?.branchId?._id || "";
  }, [activeBranches]);

  const [selectedBranchId, setSelectedBranchId] = useState<string>("");

  const effectiveBranchId = selectedBranchId || defaultBranchId;

  const { data: rosterResponse, isLoading } = useStaffRoster(
    employeeId,
    effectiveBranchId,
  );

  if (activeBranches.length === 0) {
    return (
      <div className="p-8 text-center bg-card border border-border rounded-2xl">
        <Building2 className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
        <h3 className="text-base font-semibold text-foreground">
          No Active Branch Assignments
        </h3>
        <p className="text-sm text-muted-foreground mt-1 max-w-md mx-auto">
          This staff member is not currently assigned to any branches. Assign at
          least one branch before managing their shift schedule.
        </p>
      </div>
    );
  }

  const effectiveScheduleKey = JSON.stringify(
    rosterResponse?.effectiveWeeklySchedule || [],
  );

  return (
    <div className="space-y-6">
      {/* Header & Branch Switcher */}
      <div className="bg-card border border-border p-5 rounded-2xl shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-base font-bold text-foreground">
              Staff Shift Roster &amp; Weekly Schedule
            </h2>
            {rosterResponse?.source === "branch_hours" && (
              <Badge
                variant="outline"
                className="text-sky-600 dark:text-sky-400 bg-sky-500/10 border-sky-500/30 text-xs"
              >
                Inherited from Branch Hours
              </Badge>
            )}
            {rosterResponse?.source === "custom_roster" && (
              <Badge
                variant="outline"
                className="text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/30 text-xs"
              >
                Custom Roster Configured
              </Badge>
            )}
            {rosterResponse?.source === "unconfigured" && (
              <Badge
                variant="outline"
                className="text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/30 text-xs"
              >
                Branch Hours Not Set
              </Badge>
            )}
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Staff automatically inherit operating hours from Branch Settings
            until you configure custom weekly shifts or date-specific overrides.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-muted-foreground whitespace-nowrap">
              Branch:
            </span>
            <select
              value={effectiveBranchId}
              onChange={(e) => setSelectedBranchId(e.target.value)}
              className="h-9 px-3 text-xs bg-background border border-input rounded-lg font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
            >
              {activeBranches.map((b: StaffBranch) => (
                <option key={b.branchId?._id} value={b.branchId?._id}>
                  {b.branchId?.name} {b.isPrimary ? "(Primary)" : ""}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Loading indicator when fetching roster for effective branch */}
      {isLoading || !rosterResponse ? (
        <div className="p-12 text-center bg-card border border-border rounded-2xl flex flex-col items-center justify-center">
          <Loader2 className="h-8 w-8 text-primary animate-spin mb-3" />
          <p className="text-sm font-medium text-foreground">
            Loading Staff Shift Roster...
          </p>
          <p className="text-xs text-muted-foreground mt-1">
            Fetching effective working hours and date overrides for the selected
            branch.
          </p>
        </div>
      ) : (
        <RosterFormEditor
          key={`${effectiveBranchId}-${rosterResponse.source}-${rosterResponse.roster?.updatedAt || "default"}-${effectiveScheduleKey}`}
          employeeId={employeeId}
          effectiveBranchId={effectiveBranchId}
          rosterResponse={rosterResponse}
          canEdit={canEdit}
        />
      )}
    </div>
  );
}
