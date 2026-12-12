"use client";

import React, { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { formatPaiseCurrency, parseRupeesInputToPaise } from "@/lib/formatters";
import { cashRegisterInitSchema } from "../schemas/finance.schema";
import { useInitializeCashRegister } from "../hooks/useCashRegister";
import { ShieldCheck, Info, Lock } from "lucide-react";

type InitFormValues = z.infer<typeof cashRegisterInitSchema>;

interface CashRegisterSetupCardProps {
  businessDate: string;
  canEdit: boolean;
  legacyReference?: {
    closureId: string;
    businessDate: string;
    physicalCashPaise: number;
  } | null;
}

export default function CashRegisterSetupCard({
  businessDate,
  canEdit,
  legacyReference,
}: CashRegisterSetupCardProps) {
  const initMutation = useInitializeCashRegister();
  const [idempotencyKey] = useState(() =>
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `init-${Date.now()}-${Math.random().toString(36).slice(2)}`
  );

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<InitFormValues>({
    resolver: zodResolver(cashRegisterInitSchema),
    defaultValues: {
      businessDate,
      initialOpeningCash: "",
      notes: "",
    },
  });

  const onSubmit = (values: InitFormValues) => {
    const paise = parseRupeesInputToPaise(values.initialOpeningCash, { minPaise: 0 });
    if (paise === null) {
      toast.error("Please enter a valid initial opening cash amount.");
      return;
    }

    initMutation.mutate(
      {
        businessDate: values.businessDate,
        initialOpeningCashPaise: paise,
        notes: values.notes || undefined,
        idempotencyKey,
      },
      {
        onSuccess: () => {
          toast.success("Main Cash Register initialized successfully.");
        },
        onError: (err: unknown) => {
          const message =
            (err as { response?: { data?: { message?: string } } })?.response?.data
              ?.message || "Failed to initialize Main Cash Register.";
          toast.error(message);
        },
      }
    );
  };

  return (
    <Card className="border-primary/25 bg-card">
      <CardHeader>
        <div className="flex items-center gap-2 text-primary">
          <ShieldCheck className="h-5 w-5" />
          <CardTitle className="text-lg">First-Time Main Cash Register Setup</CardTitle>
        </div>
        <CardDescription>
          Count the physical cash currently in the branch drawer to establish the starting
          balance. This one-time setup can only be performed once per branch.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {legacyReference && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-border bg-muted/40 p-3 text-sm">
            <div className="flex items-start gap-2">
              <Info className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
              <div>
                <p className="font-medium text-foreground">
                  Legacy Closure Reference ({legacyReference.businessDate})
                </p>
                <p className="text-xs text-muted-foreground">
                  Last legacy physical cash recorded:{" "}
                  <span className="font-semibold text-foreground">
                    {formatPaiseCurrency(legacyReference.physicalCashPaise)}
                  </span>
                  . Please verify the actual drawer count before entering.
                </p>
              </div>
            </div>
            {canEdit && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setValue(
                    "initialOpeningCash",
                    (legacyReference.physicalCashPaise / 100).toFixed(2),
                    { shouldValidate: true }
                  )
                }
              >
                Use as Reference
              </Button>
            )}
          </div>
        )}

        {!canEdit ? (
          <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50/70 p-4 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
            <Lock className="h-4 w-4 shrink-0" />
            <span>
              Main Cash Register has not been initialized for this branch yet. An authorized
              user with management permissions (<code className="font-mono">finance.edit</code>)
              must complete the initial setup.
            </span>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <input type="hidden" {...register("businessDate")} />
            <div className="space-y-1.5">
              <label
                htmlFor="initialOpeningCash"
                className="text-sm font-medium text-foreground"
              >
                Verified Initial Opening Cash (INR) <span className="text-destructive">*</span>
              </label>
              <Input
                id="initialOpeningCash"
                type="text"
                inputMode="decimal"
                placeholder="e.g. 5000.00"
                {...register("initialOpeningCash")}
              />
              {errors.initialOpeningCash && (
                <p className="text-xs text-destructive">{errors.initialOpeningCash.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="initNotes" className="text-sm font-medium text-foreground">
                Setup Notes (Optional)
              </label>
              <Textarea
                id="initNotes"
                rows={2}
                placeholder="Notes on initial drawer count..."
                {...register("notes")}
              />
            </div>

            <Button type="submit" disabled={initMutation.isPending}>
              {initMutation.isPending ? "Initializing..." : "Initialize Main Cash Register"}
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
