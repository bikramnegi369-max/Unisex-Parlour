"use client";

import React, { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { formatPaiseCurrency, parseRupeesInputToPaise } from "@/lib/formatters";
import { cashRegisterOpenSchema } from "../schemas/finance.schema";
import { useOpenCashRegister } from "../hooks/useCashRegister";
import { AlertTriangle, Lock, Sunrise } from "lucide-react";

type OpenFormValues = z.infer<typeof cashRegisterOpenSchema>;

interface CashRegisterOpeningCardProps {
  businessDate: string;
  expectedOpeningCashPaise: number;
  previousApprovedClosure?: {
    id?: string;
    _id?: string;
    businessDate: string;
    remainingRegisterCashPaise?: number;
    remainingCarryForwardCashPaise?: number;
  } | null;
  unresolvedPreviousClosures: Array<{
    _id: string;
    businessDate: string;
    status: string;
  }>;
  missingClosureDates: string[];
  canCreate: boolean;
  canEdit: boolean;
}

export default function CashRegisterOpeningCard({
  businessDate,
  expectedOpeningCashPaise,
  previousApprovedClosure,
  unresolvedPreviousClosures,
  missingClosureDates,
  canCreate,
  canEdit,
}: CashRegisterOpeningCardProps) {
  const openMutation = useOpenCashRegister();
  const [idempotencyKey] = useState(() =>
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `open-${Date.now()}-${Math.random().toString(36).slice(2)}`
  );

  const hasPreviousIssues =
    unresolvedPreviousClosures.length > 0 || missingClosureDates.length > 0;

  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<OpenFormValues>({
    resolver: zodResolver(cashRegisterOpenSchema),
    defaultValues: {
      businessDate,
      physicalOpeningCash: "",
      openingDiscrepancyReason: "",
      managerOverrideReason: "",
    },
  });

  const physicalInput = useWatch({ control, name: "physicalOpeningCash" });
  const parsedPhysicalPaise = parseRupeesInputToPaise(physicalInput || "", { minPaise: 0 });
  const openingDiscrepancyPaise =
    parsedPhysicalPaise !== null ? parsedPhysicalPaise - expectedOpeningCashPaise : 0;
  const hasOpeningMismatch =
    parsedPhysicalPaise !== null && openingDiscrepancyPaise !== 0;

  const onSubmit = (values: OpenFormValues) => {
    const paise = parseRupeesInputToPaise(values.physicalOpeningCash, { minPaise: 0 });
    if (paise === null) {
      toast.error("Please enter a valid physical opening cash count.");
      return;
    }

    if (paise !== expectedOpeningCashPaise && !values.openingDiscrepancyReason?.trim()) {
      toast.error("Please provide a reason for the opening cash discrepancy.");
      return;
    }

    if (hasPreviousIssues && !values.managerOverrideReason?.trim()) {
      toast.error("A manager override reason is required when previous closures are unresolved or missing.");
      return;
    }

    openMutation.mutate(
      {
        businessDate: values.businessDate,
        physicalOpeningCashPaise: paise,
        openingDiscrepancyReason: values.openingDiscrepancyReason?.trim() || undefined,
        managerOverrideReason: values.managerOverrideReason?.trim() || undefined,
        idempotencyKey,
      },
      {
        onSuccess: () => {
          toast.success(`Cash Register opened for ${values.businessDate}.`);
        },
        onError: (err: unknown) => {
          const message =
            (err as { response?: { data?: { message?: string } } })?.response?.data
              ?.message || "Failed to open Cash Register.";
          toast.error(message);
        },
      }
    );
  };

  return (
    <Card className="border-border">
      <CardHeader>
        <div className="flex items-center gap-2 text-primary">
          <Sunrise className="h-5 w-5" />
          <CardTitle className="text-lg">Open Daily Cash Register ({businessDate})</CardTitle>
        </div>
        <CardDescription>
          Verify the physical cash in the drawer against the carried-forward balance from{" "}
          {previousApprovedClosure
            ? `approved closure (${previousApprovedClosure.businessDate})`
            : "the previous verified register"}
          .
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="rounded-lg border border-border bg-muted/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <p className="text-xs uppercase tracking-wider text-muted-foreground">
              Expected Opening Cash (Carry-Forward)
            </p>
            <p className="text-2xl font-bold text-foreground">
              {formatPaiseCurrency(expectedOpeningCashPaise)}
            </p>
          </div>
          {previousApprovedClosure && (
            <p className="text-xs text-muted-foreground">
              From {previousApprovedClosure.businessDate}
            </p>
          )}
        </div>

        {hasPreviousIssues && (
          <div className="rounded-lg border border-amber-300 bg-amber-50/80 p-3.5 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200 space-y-1.5">
            <div className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>Unresolved or Missing Previous Closures</span>
            </div>
            {unresolvedPreviousClosures.length > 0 && (
              <p className="text-xs">
                Unapproved closures:{" "}
                {unresolvedPreviousClosures
                  .map((c) => `${c.businessDate} (${c.status})`)
                  .join(", ")}
              </p>
            )}
            {missingClosureDates.length > 0 && (
              <p className="text-xs">
                Missing business dates: {missingClosureDates.join(", ")}
              </p>
            )}
            <p className="text-xs font-medium">
              Opening today requires manager override authorization (<code className="font-mono">finance.edit</code>).
            </p>
          </div>
        )}

        {!canCreate || (hasPreviousIssues && !canEdit) ? (
          <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/30 p-4 text-sm text-muted-foreground">
            <Lock className="h-4 w-4 shrink-0" />
            <span>
              {hasPreviousIssues && !canEdit
                ? "You do not have permission (finance.edit) to override unresolved previous closures."
                : "Read-only access. You do not have permission (finance.create) to open the register."}
            </span>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <input type="hidden" {...register("businessDate")} />
            <div className="space-y-1.5">
              <label
                htmlFor="physicalOpeningCash"
                className="text-sm font-medium text-foreground"
              >
                Physical Opening Cash Count (INR) <span className="text-destructive">*</span>
              </label>
              <Input
                id="physicalOpeningCash"
                type="text"
                inputMode="decimal"
                placeholder="Enter counted drawer cash..."
                {...register("physicalOpeningCash")}
              />
              {errors.physicalOpeningCash && (
                <p className="text-xs text-destructive">{errors.physicalOpeningCash.message}</p>
              )}
            </div>

            {hasOpeningMismatch && (
              <div className="space-y-2 rounded-lg border border-amber-300 bg-amber-50/60 p-3 dark:border-amber-900 dark:bg-amber-950/20">
                <p className="text-xs font-medium text-amber-900 dark:text-amber-200">
                  Opening Discrepancy Detected:{" "}
                  <span className="font-bold">
                    {openingDiscrepancyPaise > 0 ? "+" : ""}
                    {formatPaiseCurrency(openingDiscrepancyPaise)}
                  </span>
                </p>
                <label
                  htmlFor="openingDiscrepancyReason"
                  className="text-xs font-medium text-foreground block"
                >
                  Opening Discrepancy Reason <span className="text-destructive">*</span>
                </label>
                <Textarea
                  id="openingDiscrepancyReason"
                  rows={2}
                  placeholder="Explain why the physical drawer cash differs from the expected carry-forward..."
                  {...register("openingDiscrepancyReason")}
                />
              </div>
            )}

            {hasPreviousIssues && (
              <div className="space-y-1.5">
                <label
                  htmlFor="managerOverrideReason"
                  className="text-xs font-medium text-foreground"
                >
                  Manager Override Reason <span className="text-destructive">*</span>
                </label>
                <Textarea
                  id="managerOverrideReason"
                  rows={2}
                  placeholder="Explain why today's register is being opened despite unresolved/missing previous closures..."
                  {...register("managerOverrideReason")}
                />
              </div>
            )}

            <Button type="submit" disabled={openMutation.isPending}>
              {openMutation.isPending ? "Opening Register..." : "Verify & Open Register"}
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
