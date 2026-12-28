"use client";

import { useState } from "react";
import { ArrowRight, ArrowLeftRight, Clock, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { getErrorMessage } from "@/lib/api/errors";
import type { AttendancePunch } from "../api/attendance.api";
import { useAdjustAttendancePunch } from "../hooks/useAttendance";

const QUICK_REASONS = [
  "Biometric device missed M_Flag",
  "Staff tapped wrong direction on device",
  "Manual verification with supervisor",
];

interface SwitchPunchTypeDialogProps {
  punch: AttendancePunch | null;
  staffName?: string;
  timeZone?: string;
  onClose: () => void;
}

export default function SwitchPunchTypeDialog({
  punch,
  staffName,
  timeZone,
  onClose,
}: SwitchPunchTypeDialogProps) {
  const [reason, setReason] = useState(QUICK_REASONS[0]);
  const [touched, setTouched] = useState(false);
  const adjustPunchMutation = useAdjustAttendancePunch();

  if (!punch) return null;

  const targetType = punch.punchType === "in" ? "out" : "in";
  const targetLabel = targetType === "in" ? "IN" : "OUT";
  const currentLabel = punch.punchType === "in" ? "IN" : "OUT";
  const trimmedReason = reason.trim();
  const isValidReason = trimmedReason.length >= 3;

  const formattedTime = new Date(punch.punchAt).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  });

  const handleClose = () => {
    if (adjustPunchMutation.isPending) return;
    onClose();
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setTouched(true);
    if (!isValidReason || adjustPunchMutation.isPending) return;

    adjustPunchMutation.mutate(
      {
        punchId: punch._id,
        payload: {
          action: "toggle_type",
          reason: trimmedReason,
        },
      },
      {
        onSuccess: () => {
          toast.success(
            `Punch switched from ${currentLabel} to ${targetLabel} (${formattedTime}).`,
          );
          onClose();
        },
        onError: (error) => {
          toast.error(
            getErrorMessage(
              error,
              `Could not switch punch to ${targetLabel}.`,
            ),
          );
        },
      },
    );
  };

  return (
    <Dialog
      isOpen={Boolean(punch)}
      onClose={handleClose}
      title={`Switch punch to ${targetLabel}`}
      maxWidth="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <p className="flex items-start gap-2 text-sm text-muted-foreground">
          <ArrowLeftRight className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          <span>
            This change updates the recorded punch direction and recalculates
            daily attendance status. A reason is required for the audit log.
          </span>
        </p>

        <div className="rounded-lg border bg-muted/40 p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              {staffName ? (
                <p className="truncate text-sm font-medium text-foreground">
                  {staffName}
                </p>
              ) : null}
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Clock className="h-3.5 w-3.5 shrink-0" />
                <span>{formattedTime}</span>
                <span>·</span>
                <span className="capitalize">{punch.provider}</span>
                {punch.deviceId ? (
                  <>
                    <span>·</span>
                    <span>Device: {punch.deviceId}</span>
                  </>
                ) : null}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <Badge
                variant="outline"
                className={
                  punch.punchType === "in"
                    ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                    : "border-orange-300 bg-orange-50 text-orange-800"
                }
              >
                {currentLabel}
              </Badge>
              <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
              <Badge
                variant="outline"
                className={
                  targetType === "in"
                    ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                    : "border-orange-300 bg-orange-50 text-orange-800"
                }
              >
                {targetLabel}
              </Badge>
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <label
            htmlFor="switch-punch-reason"
            className="text-xs font-medium text-foreground"
          >
            Reason for correction <span className="text-destructive">*</span>
          </label>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_REASONS.map((preset) => (
              <button
                key={preset}
                type="button"
                disabled={adjustPunchMutation.isPending}
                onClick={() => {
                  setReason(preset);
                  setTouched(true);
                }}
                className={`rounded-full border px-2.5 py-1 text-[11px] transition-colors ${
                  reason === preset
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                {preset}
              </button>
            ))}
          </div>
          <Textarea
            id="switch-punch-reason"
            rows={3}
            value={reason}
            disabled={adjustPunchMutation.isPending}
            onChange={(event) => {
              setReason(event.target.value);
              if (!touched) setTouched(true);
            }}
            onBlur={() => setTouched(true)}
            placeholder="Explain why this punch direction is being switched"
            aria-invalid={touched && !isValidReason}
            aria-describedby={
              touched && !isValidReason ? "switch-punch-reason-error" : undefined
            }
          />
          {touched && !isValidReason ? (
            <p
              id="switch-punch-reason-error"
              className="text-xs text-destructive"
            >
              Please enter a reason of at least 3 characters.
            </p>
          ) : null}
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <Button
            type="button"
            variant="outline"
            disabled={adjustPunchMutation.isPending}
            onClick={handleClose}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={!isValidReason || adjustPunchMutation.isPending}
          >
            {adjustPunchMutation.isPending ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <ArrowLeftRight className="mr-2 h-4 w-4" />
            )}
            {adjustPunchMutation.isPending
              ? "Switching..."
              : `Switch to ${targetLabel}`}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
