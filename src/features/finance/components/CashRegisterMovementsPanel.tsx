"use client";

import React, { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { formatPaiseCurrency } from "@/lib/formatters";
import type { CashRegisterMovement } from "../types/finance.types";
import CashMovementModal from "./CashMovementModal";
import { ArrowUpRight, Plus } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { confirmCashMovementReceiverSchema } from "../schemas/finance.schema";
import { useConfirmCashMovementReceiver } from "../hooks/useCashRegister";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { hasPermission } from "@/lib/permissions";
import { getErrorMessage } from "@/lib/api/errors";

const MOVEMENT_TYPE_LABELS: Record<CashRegisterMovement["type"], string> = {
  transfer_to_safe: "Transfer to Safe",
  bank_deposit: "Bank Deposit",
  owner_withdrawal: "Owner Withdrawal",
};

interface CashRegisterMovementsPanelProps {
  businessDate: string;
  movements: CashRegisterMovement[];
  totalOutPaise: number;
  canRecordMovement: boolean;
  isRegisterEditable: boolean;
  canConfirmReceiver?: boolean;
}

export default function CashRegisterMovementsPanel({
  businessDate,
  movements,
  totalOutPaise,
  canRecordMovement,
  isRegisterEditable,
  canConfirmReceiver = false,
}: CashRegisterMovementsPanelProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [confirmTarget, setConfirmTarget] = useState<CashRegisterMovement | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const { user } = useAuth();
  const canConfirm = canConfirmReceiver && hasPermission(user, "finance.edit");
  const confirmMutation = useConfirmCashMovementReceiver(businessDate);
  const confirmerName =
    user?.name || (user as { _id?: string; name?: string } | null)?.name || "Authenticated user";

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<z.input<typeof confirmCashMovementReceiverSchema>>({
    resolver: zodResolver(confirmCashMovementReceiverSchema),
    defaultValues: {
      receiverName: "",
      confirmationNote: "",
      idempotencyKey: "",
    },
  });

  return (
    <Card className="border-border">
      <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <CardTitle className="text-base flex items-center gap-2">
            <ArrowUpRight className="h-4 w-4 text-primary" />
            Cash Movements Out ({movements.length})
          </CardTitle>
          <CardDescription>
            Safe transfers, bank deposits, and owner withdrawals. Total out:{" "}
            <span className="font-semibold text-foreground">
              {formatPaiseCurrency(totalOutPaise)}
            </span>
          </CardDescription>
        </div>
        {canRecordMovement && isRegisterEditable && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setModalOpen(true)}
          >
            <Plus className="h-4 w-4 mr-1.5" />
            Record Cash Movement
          </Button>
        )}
      </CardHeader>

      <CardContent>
        {movements.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4 text-center">
            No cash movements recorded for {businessDate}.
          </p>
        ) : (
          <div className="space-y-2.5">
            {movements.map((m) => (
              <div
                key={m._id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border border-border/80 bg-muted/20 p-3 text-sm"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge variant="secondary">
                      {MOVEMENT_TYPE_LABELS[m.type] || m.type}
                    </Badge>
                    <span className="font-medium text-foreground">{m.destination}</span>
                    {m.referenceNumber && (
                      <span className="text-xs font-mono text-muted-foreground">
                        Ref: {m.referenceNumber}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">{m.reason}</p>
                  {m.receiverConfirmation && (
                    <div className="space-y-0.5 text-xs text-muted-foreground">
                      {m.receiverConfirmation.confirmed ? (
                        <>
                          <p>
                            Receiver: {m.receiverConfirmation.receiverName || "Not recorded"}
                          </p>
                          <p>
                            Confirmed by: {m.receiverConfirmation.confirmedByName || "Authorized user"}
                            {m.receiverConfirmation.confirmedAt &&
                              ` at ${new Date(m.receiverConfirmation.confirmedAt).toLocaleString()}`}
                          </p>
                          {m.receiverConfirmation.confirmationNote && (
                            <p>Note: {m.receiverConfirmation.confirmationNote}</p>
                          )}
                        </>
                      ) : (
                        <p className="font-medium text-amber-700 dark:text-amber-400">Pending receiver confirmation</p>
                      )}
                    </div>
                  )}
                </div>
                <div className="text-left sm:text-right shrink-0">
                  <p className="font-semibold text-foreground">
                    -{formatPaiseCurrency(m.amountPaise)}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {(() => {
                      const rawTs = m.occurredAt || m.createdAt;
                      if (!rawTs) return "—";
                      const d = new Date(rawTs);
                      return Number.isNaN(d.getTime())
                        ? "—"
                        : d.toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          });
                    })()}
                  </p>
                  {canConfirm &&
                    m.receiverConfirmation &&
                    !m.receiverConfirmation.confirmed && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="mt-2"
                          onClick={() => {
                            setConfirmError(null);
                            reset({
                              receiverName: "",
                              confirmationNote: "",
                              idempotencyKey:
                                typeof crypto !== "undefined" && crypto.randomUUID
                                  ? crypto.randomUUID()
                                  : `confirm-${m._id}-${Date.now()}`,
                            });
                            setConfirmTarget(m);
                          }}
                        >
                          Confirm Receipt
                        </Button>
                    )}
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>

      <CashMovementModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        businessDate={businessDate}
      />

      <Dialog
        isOpen={Boolean(confirmTarget)}
        onClose={() => {
          if (!confirmMutation.isPending) setConfirmTarget(null);
        }}
        title="Confirm Cash Receiver"
        maxWidth="md"
      >
        {confirmTarget && (
          <form
            className="space-y-4"
            onSubmit={handleSubmit((values) => {
              setConfirmError(null);
              confirmMutation.mutate(
                {
                  movementId: confirmTarget._id,
                  receiverName: values.receiverName.trim(),
                  confirmationNote: values.confirmationNote?.trim() || "",
                  idempotencyKey: values.idempotencyKey,
                },
                {
                  onSuccess: () => {
                    setConfirmTarget(null);
                    reset();
                  },
                  onError: (error) => {
                    setConfirmError(getErrorMessage(error, "Failed to confirm receipt"));
                  },
                }
              );
            })}
          >
            <div className="rounded-lg border border-border bg-muted/30 p-3 text-sm">
              <p className="font-semibold text-foreground">
                {MOVEMENT_TYPE_LABELS[confirmTarget.type]} — {formatPaiseCurrency(confirmTarget.amountPaise)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {confirmTarget.destination} · {confirmTarget.reason}
              </p>
            </div>

            <div className="rounded-lg border border-border p-3 text-xs">
              <span className="text-muted-foreground">Recording confirmation as:</span>{" "}
              <span className="font-semibold text-foreground">{confirmerName}</span>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="confirmReceiverName" className="text-sm font-medium text-foreground">
                Actual receiver name <span className="text-destructive">*</span>
              </label>
              <Input
                id="confirmReceiverName"
                type="text"
                placeholder="Name of person who received the cash"
                {...register("receiverName")}
              />
              {errors.receiverName && (
                <p className="text-xs text-destructive">{errors.receiverName.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="confirmReceiverNote" className="text-sm font-medium text-foreground">
                Confirmation note <span className="text-muted-foreground">(optional)</span>
              </label>
              <Textarea
                id="confirmReceiverNote"
                rows={3}
                placeholder="Evidence or additional confirmation details"
                {...register("confirmationNote")}
                className="resize-none"
              />
            </div>

            <input type="hidden" {...register("idempotencyKey")} />

            {confirmError && (
              <p className="rounded-lg border border-destructive/20 bg-destructive/10 p-2.5 text-xs text-destructive">
                {confirmError}
              </p>
            )}

            <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="outline"
                onClick={() => setConfirmTarget(null)}
                disabled={confirmMutation.isPending}
                className="w-full sm:w-auto"
              >
                Cancel
              </Button>
              <Button type="submit" disabled={confirmMutation.isPending} className="w-full sm:w-auto">
                {confirmMutation.isPending ? "Confirming..." : "Confirm Receipt"}
              </Button>
            </div>
          </form>
        )}
      </Dialog>
    </Card>
  );
}
