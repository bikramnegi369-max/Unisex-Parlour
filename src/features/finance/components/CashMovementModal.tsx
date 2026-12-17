"use client";

import React, { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { parseRupeesInputToPaise } from "@/lib/formatters";
import { cashMovementSchema } from "../schemas/finance.schema";
import { useRecordCashMovement } from "../hooks/useCashRegister";
import { ArrowUpRight, ShieldCheck } from "lucide-react";

type MovementFormValues = z.input<typeof cashMovementSchema>;

interface CashMovementModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  businessDate: string;
}

export default function CashMovementModal({
  open,
  onOpenChange,
  businessDate,
}: CashMovementModalProps) {
  const mutation = useRecordCashMovement();
  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `mov-${Date.now()}-${Math.random().toString(36).slice(2)}`
  );

  const {
    register,
    handleSubmit,
    reset,
    control,
    formState: { errors },
  } = useForm<MovementFormValues>({
    resolver: zodResolver(cashMovementSchema),
    defaultValues: {
      type: "transfer_to_safe",
      amount: "",
      destination: "",
      reason: "",
      referenceNumber: "",
      receiverConfirmed: false,
      receiverName: "",
      receiverConfirmationNote: "",
    },
  });
  const receiverConfirmed = useWatch({ control, name: "receiverConfirmed" });

  const onSubmit = (values: MovementFormValues) => {
    const amountPaise = parseRupeesInputToPaise(values.amount, { minPaise: 1 });
    if (amountPaise === null) {
      toast.error("Please enter a valid positive amount.");
      return;
    }

    mutation.mutate(
      {
        businessDate,
        type: values.type,
        amountPaise,
        destination: values.destination.trim(),
        reason: values.reason.trim(),
        referenceNumber: values.referenceNumber?.trim() || undefined,
        receiverConfirmation: {
          confirmed: Boolean(values.receiverConfirmed),
          receiverName: values.receiverName?.trim() || "",
          confirmationNote: values.receiverConfirmationNote?.trim() || "",
        },
        idempotencyKey,
      },
      {
        onSuccess: () => {
          toast.success("Cash movement recorded.");
          reset();
          setIdempotencyKey(
            typeof crypto !== "undefined" && crypto.randomUUID
              ? crypto.randomUUID()
              : `mov-${Date.now()}-${Math.random().toString(36).slice(2)}`
          );
          onOpenChange(false);
        },
        onError: (err: unknown) => {
          const message =
            (err as { response?: { data?: { message?: string } } })?.response?.data
              ?.message || "Failed to record cash movement.";
          toast.error(message);
        },
      }
    );
  };

  return (
    <Dialog
      isOpen={open}
      onClose={() => onOpenChange(false)}
      title="Record Cash Movement Out"
      maxWidth="xl"
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
        <div className="flex items-center gap-3 rounded-xl border border-border bg-muted/30 px-4 py-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <ArrowUpRight className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-foreground">Record register cash leaving the drawer</p>
            <p className="text-xs text-muted-foreground">
              Business date: <span className="font-mono font-medium">{businessDate}</span>
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="movementType" className="text-sm font-medium text-foreground">
              Movement type <span className="text-destructive">*</span>
            </label>
            <select
              id="movementType"
              className="flex h-10 w-full rounded-lg border border-input bg-background px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              {...register("type")}
            >
              <option value="transfer_to_safe">Transfer to Safe</option>
              <option value="bank_deposit">Bank Deposit</option>
              <option value="owner_withdrawal">Owner Withdrawal</option>
            </select>
            {errors.type && (
              <p className="text-xs text-destructive">{errors.type.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="movementAmount" className="text-sm font-medium text-foreground">
              Amount (INR) <span className="text-destructive">*</span>
            </label>
            <Input
              id="movementAmount"
              type="text"
              inputMode="decimal"
              placeholder="e.g. 2000.00"
              {...register("amount")}
              className="h-10"
            />
            {errors.amount && (
              <p className="text-xs text-destructive">{errors.amount.message}</p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="movementDest" className="text-sm font-medium text-foreground">
              Destination <span className="text-destructive">*</span>
            </label>
            <Input
              id="movementDest"
              type="text"
              placeholder="e.g. Main Branch Safe / HDFC"
              {...register("destination")}
              className="h-10"
            />
            {errors.destination && (
              <p className="text-xs text-destructive">{errors.destination.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="movementRef" className="text-sm font-medium text-foreground">
              Reference / slip <span className="text-muted-foreground">(optional)</span>
            </label>
            <Input
              id="movementRef"
              type="text"
              placeholder="Deposit slip or voucher #"
              {...register("referenceNumber")}
              className="h-10"
            />
          </div>
        </div>

        <div className="space-y-1.5">
            <label htmlFor="movementReason" className="text-sm font-medium text-foreground">
              Reason <span className="text-destructive">*</span>
            </label>
            <Textarea
              id="movementReason"
              rows={3}
              placeholder="Explain the purpose of this cash movement..."
              {...register("reason")}
              className="resize-none"
            />
            {errors.reason && (
              <p className="text-xs text-destructive">{errors.reason.message}</p>
            )}
          </div>

        <div className="rounded-xl border border-border bg-card p-4">
          <label
            htmlFor="movementReceiverConfirmed"
            className="flex cursor-pointer items-start gap-3"
          >
            <input
              id="movementReceiverConfirmed"
              type="checkbox"
              className="mt-0.5 h-4 w-4 shrink-0 rounded border-input accent-primary"
              {...register("receiverConfirmed")}
            />
            <span>
              <span className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                <ShieldCheck className="h-4 w-4 text-primary" />
                Receiver confirmed this transfer
              </span>
              <span className="mt-0.5 block text-xs text-muted-foreground">
                Select only when the receiver has physically confirmed receipt.
              </span>
            </span>
          </label>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="movementReceiverName" className="text-xs font-medium text-foreground">
                Receiver name
              </label>
              <Input
                id="movementReceiverName"
                type="text"
                placeholder="Name of receiving person"
                {...register("receiverName")}
                disabled={!receiverConfirmed}
                className="h-10"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="movementReceiverNote" className="text-xs font-medium text-foreground">
                Confirmation note
              </label>
              <Input
                id="movementReceiverNote"
                type="text"
                placeholder="Optional evidence or note"
                {...register("receiverConfirmationNote")}
                disabled={!receiverConfirmed}
                className="h-10"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={mutation.isPending}
              className="w-full sm:w-auto"
            >
              Cancel
            </Button>
            <Button type="submit" disabled={mutation.isPending} className="w-full sm:w-auto">
              {mutation.isPending ? "Recording..." : "Record Movement"}
            </Button>
        </div>
      </form>
    </Dialog>
  );
}
