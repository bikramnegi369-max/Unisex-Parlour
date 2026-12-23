"use client";

import React, { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { AlertTriangle, Calendar, Pencil, Plus, Trash2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { getErrorMessage } from "@/lib/api/errors";
import { useBranchContext } from "@/hooks/useBranchContext";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { hasPermission } from "@/lib/permissions";
import { createHolidaySchema, type CreateHolidayFormValues } from "../schemas/settings.schema";
import {
  useCreateHoliday,
  useDeleteHoliday,
  useHolidays,
  useUpdateHoliday,
} from "../hooks/useSettings";
import type {
  CalendarEventType,
  HolidayCalendarDTO,
  HolidayMutationResult,
} from "../types/settings.types";

const EVENT_TYPE_META: Record<
  CalendarEventType,
  { label: string; variant: "default" | "secondary" | "warning" | "destructive" | "success" }
> = {
  public_holiday: { label: "Public Holiday", variant: "secondary" },
  org_holiday: { label: "Org Holiday", variant: "secondary" },
  branch_holiday: { label: "Branch Holiday", variant: "warning" },
  branch_closure: { label: "Branch Closure", variant: "destructive" },
  special_working_day: { label: "Special Working Day", variant: "success" },
};

export function HolidayCalendarPanel() {
  const { user } = useAuth();
  const { currentBranchId, currentBranch } = useBranchContext();
  const canEdit = hasPermission(user, "settings.update");
  const { data, isLoading, isError } = useHolidays(currentBranchId);
  const createMutation = useCreateHoliday();
  const updateMutation = useUpdateHoliday();
  const deleteMutation = useDeleteHoliday();

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingHoliday, setEditingHoliday] = useState<HolidayCalendarDTO | null>(null);
  const [conflictSummary, setConflictSummary] = useState<HolidayMutationResult["conflicts"] | null>(
    null
  );
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CreateHolidayFormValues>({
    resolver: zodResolver(createHolidaySchema),
    defaultValues: {
      eventType: "public_holiday",
      date: "",
      endDate: null,
      name: "",
      description: "",
      isPaid: false,
      branchId: currentBranchId || null,
    },
  });

  const openCreateDialog = () => {
    setEditingHoliday(null);
    reset({
      eventType: "public_holiday",
      date: "",
      endDate: null,
      name: "",
      description: "",
      isPaid: false,
      branchId: currentBranchId || null,
    });
    setIsCreateOpen(true);
  };

  const openEditDialog = (item: HolidayCalendarDTO) => {
    setEditingHoliday(item);
    reset({
      eventType: item.eventType as CalendarEventType,
      date: item.date,
      endDate: item.endDate && item.endDate !== item.date ? item.endDate : null,
      name: item.name,
      description: item.description || "",
      isPaid: Boolean(item.isPaid),
      branchId: item.branchId || null,
    });
    setIsCreateOpen(true);
  };

  const closeFormDialog = () => {
    setIsCreateOpen(false);
    setEditingHoliday(null);
  };

  const onSubmit = async (values: CreateHolidayFormValues) => {
    try {
      if (editingHoliday) {
        const result = await updateMutation.mutateAsync({
          id: editingHoliday.id,
          payload: {
            eventType: values.eventType,
            date: values.date,
            endDate: values.endDate || null,
            name: values.name,
            description: values.description || "",
            isPaid: Boolean(values.isPaid),
          },
        });
        toast.success(`Calendar entry '${result.holiday.name}' updated`);
        closeFormDialog();
        if (result.conflicts.count > 0) {
          setConflictSummary(result.conflicts);
        }
        return;
      }

      const result = await createMutation.mutateAsync({
        ...values,
        branchId:
          values.eventType === "branch_holiday" || values.eventType === "branch_closure"
            ? currentBranchId
            : values.branchId || null,
        endDate: values.endDate || null,
      });
      toast.success(`Calendar entry '${result.holiday.name}' created`);
      closeFormDialog();
      reset();
      if (result.conflicts.count > 0) {
        setConflictSummary(result.conflicts);
      }
    } catch (err) {
      toast.error(
        getErrorMessage(
          err,
          editingHoliday
            ? "Failed to update calendar entry"
            : "Failed to create calendar entry",
        ),
      );
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTargetId) return;
    try {
      await deleteMutation.mutateAsync(deleteTargetId);
      toast.success("Calendar entry deactivated");
      setDeleteTargetId(null);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to deactivate calendar entry"));
    }
  };

  if (isLoading) return <Skeleton className="h-64 w-full rounded-xl" />;
  if (isError) {
    return (
      <ErrorState
        title="Unable to load holiday calendar"
        description="Please try again."
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-foreground">Holiday & Operational Calendar</h2>
          <p className="text-sm text-muted-foreground">
            Manage public holidays, organization/branch holidays, temporary closures, and special working days.
          </p>
        </div>
        {canEdit && (
          <Button onClick={openCreateDialog}>
            <Plus className="h-4 w-4 mr-2" />
            Add Calendar Event
          </Button>
        )}
      </div>

      {conflictSummary && conflictSummary.count > 0 && (
        <Card className="p-4 border-amber-500/40 bg-amber-500/5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400 font-semibold text-sm">
              <AlertTriangle className="h-4 w-4" />
              {conflictSummary.count} Existing Appointment Conflict(s) Detected
            </div>
            <Button size="sm" variant="ghost" onClick={() => setConflictSummary(null)}>
              Dismiss
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Existing appointments were <strong>not</strong> automatically cancelled or reassigned. Please review and reconcile them with affected customers.
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            {conflictSummary.appointments.slice(0, 6).map((apt) => (
              <Badge key={apt.id} variant="warning">
                {apt.appointmentCode} ({apt.appointmentDate} {apt.startTime})
              </Badge>
            ))}
          </div>
        </Card>
      )}

      {!data || data.length === 0 ? (
        <EmptyState
          icon={Calendar}
          title="No calendar events configured"
          description="Add public holidays, branch closures, or special working days to govern scheduling and attendance."
        />
      ) : (
        <div className="space-y-3">
          {data.map((item: (typeof data)[number]) => {
            const meta = EVENT_TYPE_META[item.eventType as keyof typeof EVENT_TYPE_META];
            return (
              <Card key={item.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-sm text-foreground">{item.name}</span>
                    <Badge variant={meta.variant}>{meta.label}</Badge>
                    <Badge variant={item.isPaid ? "success" : "outline"}>
                      {item.isPaid ? "Paid" : "Unpaid"}
                    </Badge>
                    <Badge variant="outline">
                      {item.branchId ? currentBranch?.name || "Branch-Specific" : "Organization-Wide"}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {item.date}
                    {item.endDate && item.endDate !== item.date ? ` to ${item.endDate}` : ""}
                    {item.description ? ` — ${item.description}` : ""}
                  </p>
                </div>
                {canEdit && (
                  <div className="flex items-center gap-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => openEditDialog(item)}
                      aria-label={`Edit ${item.name}`}
                    >
                      <Pencil className="h-4 w-4 text-muted-foreground" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setDeleteTargetId(item.id)}
                      aria-label={`Deactivate ${item.name}`}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <Dialog
        isOpen={isCreateOpen}
        onClose={closeFormDialog}
        title={editingHoliday ? "Edit Calendar Event" : "Add Calendar Event"}
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 pt-2">
          <div className="space-y-1.5">
            <label htmlFor="cal-name" className="text-xs font-medium">
              Event Name <span className="text-destructive">*</span>
            </label>
            <Input id="cal-name" {...register("name")} placeholder="e.g. Diwali Holiday" />
            {errors.name && <p className="text-xs text-destructive">{errors.name.message}</p>}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="cal-type" className="text-xs font-medium">
                Event Type
              </label>
              <select
                id="cal-type"
                {...register("eventType")}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
              >
                <option value="public_holiday">Public Holiday</option>
                <option value="org_holiday">Organization Holiday</option>
                <option value="branch_holiday">Branch Holiday</option>
                <option value="branch_closure">Branch Closure</option>
                <option value="special_working_day">Special Working Day</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="cal-date" className="text-xs font-medium">
                Date <span className="text-destructive">*</span>
              </label>
              <Input id="cal-date" type="date" {...register("date")} />
              {errors.date && <p className="text-xs text-destructive">{errors.date.message}</p>}
            </div>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="cal-desc" className="text-xs font-medium">
              Description
            </label>
            <Input id="cal-desc" {...register("description")} placeholder="Optional notes" />
          </div>
          <label
            htmlFor="cal-is-paid"
            className="flex items-center gap-2 text-xs font-medium text-foreground cursor-pointer select-none"
          >
            <input
              id="cal-is-paid"
              type="checkbox"
              {...register("isPaid")}
              className="h-4 w-4 rounded border-border accent-primary"
            />
            Paid holiday / paid calendar day
          </label>
          <div className="flex justify-end gap-2 pt-3 border-t border-border">
            <Button type="button" variant="outline" onClick={closeFormDialog}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={createMutation.isPending || updateMutation.isPending}
            >
              {editingHoliday
                ? updateMutation.isPending
                  ? "Saving..."
                  : "Save Changes"
                : createMutation.isPending
                  ? "Saving..."
                  : "Create Event"}
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        isOpen={Boolean(deleteTargetId)}
        onClose={() => setDeleteTargetId(null)}
        title="Deactivate Calendar Event"
      >
        <p className="text-sm text-muted-foreground pt-2">
          Deactivating this calendar event will stop it from affecting future scheduling and attendance resolution. Historical records remain preserved.
        </p>
        <div className="flex justify-end gap-2 pt-4">
          <Button variant="outline" onClick={() => setDeleteTargetId(null)}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={handleConfirmDelete} disabled={deleteMutation.isPending}>
            {deleteMutation.isPending ? "Deactivating..." : "Deactivate"}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
