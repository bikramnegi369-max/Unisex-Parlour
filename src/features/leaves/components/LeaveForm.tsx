"use client";
import React, { useMemo, useEffect } from "react";
import { useForm, useWatch, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  createLeaveSchema,
  updateLeaveSchema,
  type CreateLeaveFormValues,
} from "../schemas/leaves.schema";
import type {
  Leave,
  CreateLeavePayload,
  UpdateLeavePayload,
} from "../types/leaves.types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useEmployees } from "@/features/employees/hooks/useEmployees";
import type { Employee } from "@/features/employees/types/employee.types";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { useBranchContext } from "@/hooks/useBranchContext";
import {
  useLeavePolicies,
  useResolvedCalendarRange,
} from "@/features/settings/hooks/useSettings";
import { useLeaveBalances } from "../hooks/useLeaveBalances";
import type { LeaveBalanceItemDTO } from "../api/leaveBalances.api";
import type { ResolvedCalendarDayDTO } from "@/features/settings/api/settings.api";
import { hasPermission } from "@/lib/permissions";
import { mapBackendValidationErrors } from "@/lib/api/errors";
import { CalendarOff, Loader2 } from "lucide-react";

interface LeaveFormProps {
  initialLeave?: Leave;
  onSubmit: (data: CreateLeavePayload | UpdateLeavePayload) => void;
  isSubmitting: boolean;
  onCancel: () => void;
  submitLabel: string;
  error?: unknown;
}

export default function LeaveForm({
  initialLeave,
  onSubmit,
  isSubmitting,
  onCancel,
  submitLabel,
  error,
}: LeaveFormProps) {
  const isEditMode = !!initialLeave;
  const { user } = useAuth();
  const { currentBranchId } = useBranchContext();
  const canManage = hasPermission(user, "employees.leaves.manage");
  const { data: leavePolicies } = useLeavePolicies(currentBranchId ?? null);
  const activePolicies = useMemo(
    () => (leavePolicies ?? []).filter((p: NonNullable<typeof leavePolicies>[number]) => p.isActive),
    [leavePolicies],
  );

  // Fetch active employees if the user has manage permission (for on-behalf creation)
  const { data: employeesData, isLoading: isLoadingEmployees } = useEmployees({
    status: "active",
    limit: 100,
  });

  const defaultValues = useMemo(() => {
    if (!initialLeave) {
      const d = new Date();
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      const todayStr = `${year}-${month}-${day}`;
      return {
        staffId: "",
        leaveType: "",
        startDate: todayStr,
        endDate: todayStr,
        reason: "",
      };
    }

    return {
      staffId: initialLeave.staffId || "",
      leaveType: initialLeave.leaveType || "",
      startDate: initialLeave.startDate || "",
      endDate: initialLeave.endDate || "",
      reason: initialLeave.reason || "",
    };
  }, [initialLeave]);

  const {
    register,
    handleSubmit,
    setError,
    control,
    formState: { errors },
    reset,
  } = useForm<CreateLeaveFormValues>({
    resolver: zodResolver(
      isEditMode ? updateLeaveSchema : createLeaveSchema,
    ) as unknown as Resolver<CreateLeaveFormValues>,
    defaultValues,
  });

  const selectedLeaveType = useWatch({ control, name: "leaveType" });
  const watchedStaffId = useWatch({ control, name: "staffId" });
  const watchedStartDate = useWatch({ control, name: "startDate" });
  const watchedEndDate = useWatch({ control, name: "endDate" });

  const resolvedBranchId =
    currentBranchId && currentBranchId !== "all" ? currentBranchId : null;
  const balanceStaffId = isEditMode
    ? initialLeave?.staffId || null
    : watchedStaffId || null;
  const balanceYear = watchedStartDate
    ? Number(watchedStartDate.slice(0, 4)) || new Date().getFullYear()
    : new Date().getFullYear();

  const { data: staffBalanceData } = useLeaveBalances(
    balanceStaffId,
    balanceYear,
    resolvedBranchId,
    Boolean(balanceStaffId),
  );

  const { data: calendarRange } = useResolvedCalendarRange(
    resolvedBranchId,
    watchedStartDate,
    watchedEndDate,
    Boolean(resolvedBranchId && watchedStartDate && watchedEndDate),
  );

  const nonWorkingDays = useMemo(
    () =>
      (calendarRange?.days ?? []).filter(
        (d: ResolvedCalendarDayDTO) => !d.isWorkingDay,
      ),
    [calendarRange],
  );

  useEffect(() => {
    reset(defaultValues);
  }, [defaultValues, reset]);

  useEffect(() => {
    if (error) {
      mapBackendValidationErrors(error, setError);
    }
  }, [error, setError]);

  const handleFormSubmit = (values: CreateLeaveFormValues) => {
    if (isEditMode) {
      // Update payload allows only specific fields
      const updatePayload: UpdateLeavePayload = {
        leaveType: values.leaveType,
        startDate: values.startDate,
        endDate: values.endDate,
        reason: values.reason,
      };
      onSubmit(updatePayload);
    } else {
      const createPayload: CreateLeavePayload = {
        leaveType: values.leaveType,
        startDate: values.startDate,
        endDate: values.endDate,
        reason: values.reason,
      };
      // Only attach staffId if canManage and staffId is explicitly selected (non-empty)
      if (canManage && values.staffId) {
        createPayload.staffId = values.staffId;
      }
      onSubmit(createPayload);
    }
  };

  return (
    <form
      onSubmit={handleSubmit(handleFormSubmit)}
      className="space-y-6 max-h-[70vh] overflow-y-auto px-1 py-1 text-left"
    >
      <div className="space-y-4">
        {/* On-behalf staff selector (Only for managers, only on create) */}
        {!isEditMode && canManage && (
          <div>
            <label
              htmlFor="staffId"
              className="block text-[10px] uppercase font-semibold tracking-wider text-muted-foreground mb-1.5"
            >
              Apply For Staff Member (Optional - Omit for Self-Service)
            </label>
            {isLoadingEmployees ? (
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="h-3 w-3 animate-spin" /> Loading active
                staff...
              </div>
            ) : (
              <select
                id="staffId"
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                disabled={isSubmitting}
                {...register("staffId")}
              >
                <option value="">
                  Self-Service (Current Authenticated User)
                </option>
                {employeesData?.data.map((emp: Employee) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name} ({emp.staffCode || emp.designation})
                  </option>
                ))}
              </select>
            )}
            {errors.staffId && (
              <p className="mt-1.5 text-xs font-medium text-destructive">
                {errors.staffId.message}
              </p>
            )}
          </div>
        )}

        {isEditMode && (
          <div>
            <label className="block text-[10px] uppercase font-semibold tracking-wider text-muted-foreground mb-1.5">
              Staff Member
            </label>
            <div className="p-3 bg-muted/30 border border-border rounded-lg text-sm text-foreground font-medium">
              {initialLeave.name || "Self Service"}
            </div>
          </div>
        )}

        <div>
          <label
            htmlFor="leaveType"
            className="block text-[10px] uppercase font-semibold tracking-wider text-muted-foreground mb-1.5"
          >
            Leave Type <span className="text-destructive">*</span>
          </label>
          {activePolicies.length > 0 ? (
            <select
              id="leaveType"
              disabled={isSubmitting}
              {...register("leaveType")}
              className={`flex h-9 w-full rounded-md border bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 ${
                errors.leaveType ? "border-destructive" : "border-input"
              }`}
            >
              <option value="">Select leave policy...</option>
              {activePolicies.map((p: (typeof activePolicies)[number]) => (
                <option key={p.id} value={p.code}>
                  {p.name} ({p.code}) — {p.isPaid ? "Paid" : "Unpaid"}
                </option>
              ))}
            </select>
          ) : (
            <Input
              id="leaveType"
              placeholder="e.g. Sick Leave"
              className={
                errors.leaveType
                  ? "border-destructive focus-visible:ring-destructive"
                  : ""
              }
              disabled={isSubmitting}
              {...register("leaveType")}
            />
          )}
          {(() => {
            const matched = activePolicies.find(
              (p: (typeof activePolicies)[number]) =>
                p.code.toUpperCase() === (selectedLeaveType || "").toUpperCase() ||
                p.name.toLowerCase() === (selectedLeaveType || "").toLowerCase(),
            );
            if (!matched) return null;
            const matchedBalance = (staffBalanceData?.balances ?? []).find(
              (b: LeaveBalanceItemDTO) =>
                b.policyCode.toUpperCase() === matched.code.toUpperCase(),
            );
            return (
              <div className="mt-1.5 space-y-1">
                <p className="text-xs text-muted-foreground">
                  {matched.isPaid ? "Paid" : "Unpaid"} •{" "}
                  {matched.annualEntitlement} days/yr •{" "}
                  {matched.allowHalfDay ? "Half-day allowed" : "Full-day only"}
                  {matched.excludeHolidays ? " • Holidays excluded" : ""}
                  {matched.excludeWeeklyOffs ? " • Weekly offs excluded" : ""}
                </p>
                {matchedBalance && matched.isPaid && (
                  <p
                    className={`text-xs font-medium ${
                      matchedBalance.availableBalance <= 0
                        ? "text-destructive"
                        : "text-emerald-700 dark:text-emerald-400"
                    }`}
                  >
                    Balance ({balanceYear}): {matchedBalance.availableBalance}{" "}
                    day(s) left · {matchedBalance.takenDays} taken
                    {matchedBalance.isProjected ? " (projected)" : ""}
                  </p>
                )}
              </div>
            );
          })()}
          {errors.leaveType && (
            <p className="mt-1.5 text-xs font-medium text-destructive">
              {errors.leaveType.message}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="startDate"
              className="block text-[10px] uppercase font-semibold tracking-wider text-muted-foreground mb-1.5"
            >
              Start Date <span className="text-destructive">*</span>
            </label>
            <Input
              id="startDate"
              type="date"
              className={
                errors.startDate
                  ? "border-destructive focus-visible:ring-destructive"
                  : ""
              }
              disabled={isSubmitting}
              {...register("startDate")}
            />
            {errors.startDate && (
              <p className="mt-1.5 text-xs font-medium text-destructive">
                {errors.startDate.message}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="endDate"
              className="block text-[10px] uppercase font-semibold tracking-wider text-muted-foreground mb-1.5"
            >
              End Date <span className="text-destructive">*</span>
            </label>
            <Input
              id="endDate"
              type="date"
              className={
                errors.endDate
                  ? "border-destructive focus-visible:ring-destructive"
                  : ""
              }
              disabled={isSubmitting}
              {...register("endDate")}
            />
            {errors.endDate && (
              <p className="mt-1.5 text-xs font-medium text-destructive">
                {errors.endDate.message}
              </p>
            )}
          </div>
        </div>

        {nonWorkingDays.length > 0 && (
          <div
            role="status"
            className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2"
          >
            <CalendarOff className="h-4 w-4 shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold">
                {nonWorkingDays.length} non-working day
                {nonWorkingDays.length > 1 ? "s" : ""} in selected range:{" "}
              </span>
              {nonWorkingDays
                .map((d: ResolvedCalendarDayDTO) =>
                  d.event?.name
                    ? `${d.date} (${d.event.name}${d.isPaid ? ", Paid" : ""})`
                    : `${d.date} (${d.status.replace(/_/g, " ")})`,
                )
                .join(", ")}
              . Branch closures and policy-excluded holidays/weekly offs are not
              deducted from leave balance.
            </div>
          </div>
        )}

        <div>
          <label
            htmlFor="reason"
            className="block text-[10px] uppercase font-semibold tracking-wider text-muted-foreground mb-1.5"
          >
            Reason for Leave <span className="text-destructive">*</span>
          </label>
          <Textarea
            id="reason"
            placeholder="Please detail the reason for requesting leave..."
            className={`min-h-25 ${errors.reason ? "border-destructive focus-visible:ring-destructive" : ""}`}
            disabled={isSubmitting}
            {...register("reason")}
          />
          {errors.reason && (
            <p className="mt-1.5 text-xs font-medium text-destructive">
              {errors.reason.message}
            </p>
          )}
        </div>
      </div>

      <div className="flex justify-end gap-3 pt-4 border-t border-border/60">
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          disabled={isSubmitting}
        >
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={isSubmitting}
          className="cursor-pointer"
        >
          {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
