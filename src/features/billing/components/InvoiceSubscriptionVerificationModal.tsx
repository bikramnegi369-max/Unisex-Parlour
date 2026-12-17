"use client";

import React, { useState, useEffect } from "react";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { OtpInput } from "@/features/auth/components/OtpInput";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { hasPermission } from "@/lib/permissions";
import { formatCurrency, maskPhoneNumber } from "@/lib/formatters";
import {
  useRequestInvoiceSubscriptionOtp,
  useVerifyInvoiceSubscriptionOtp,
  useApplyInvoiceManualOverride,
  useFinalizeInvoice,
} from "../hooks/useBillingMutations";
import type {
  Invoice,
  ManualOverrideReasonCode,
} from "../types/billing.types";
import { toast } from "sonner";
import {
  ShieldCheck,
  KeyRound,
  RefreshCw,
  AlertCircle,
  AlertTriangle,
  Loader2,
  ShieldAlert,
  CheckCircle2,
} from "lucide-react";

export interface InvoiceSubscriptionVerificationModalProps {
  invoice: Invoice | null;
  isOpen: boolean;
  onClose: () => void;
  onFinalized?: () => void;
  onCoverageRefresh?: () => void;
}

const OVERRIDE_REASON_OPTIONS: {
  value: ManualOverrideReasonCode;
  label: string;
}[] = [
  {
    value: "customer_no_phone",
    label: "Customer has no phone or unreachable number",
  },
  {
    value: "sms_delivery_failed",
    label: "SMS delivery failed or gateway error",
  },
  {
    value: "sms_delayed",
    label: "SMS heavily delayed / DND active",
  },
  {
    value: "customer_unable_to_verify",
    label: "Customer present at desk but cannot access OTP",
  },
  {
    value: "otp_attempts_exhausted",
    label: "OTP attempts exhausted after identity verification",
  },
  {
    value: "operational_exception",
    label: "Other authorized operational exception",
  },
];

type Mode = "otp" | "manual_override";

export function InvoiceSubscriptionVerificationModal({
  invoice,
  isOpen,
  onClose,
  onFinalized,
  onCoverageRefresh,
}: InvoiceSubscriptionVerificationModalProps) {
  if (!invoice || !isOpen) return null;

  const coverageKey = `${invoice.id}:${invoice.subscriptionVerification?.coverageHash || "none"}`;

  return (
    <InvoiceSubscriptionVerificationContent
      key={coverageKey}
      invoice={invoice}
      onClose={onClose}
      onFinalized={onFinalized}
      onCoverageRefresh={onCoverageRefresh}
    />
  );
}

interface ContentProps {
  invoice: Invoice;
  onClose: () => void;
  onFinalized?: () => void;
  onCoverageRefresh?: () => void;
}

function InvoiceSubscriptionVerificationContent({
  invoice,
  onClose,
  onFinalized,
  onCoverageRefresh,
}: ContentProps) {
  const { user } = useAuth();
  const canManualOverride = hasPermission(
    user,
    "subscriptions.otp_manual_override"
  );

  const requestOtpMutation = useRequestInvoiceSubscriptionOtp();
  const verifyOtpMutation = useVerifyInvoiceSubscriptionOtp();
  const manualOverrideMutation = useApplyInvoiceManualOverride();
  const finalizeMutation = useFinalizeInvoice();

  const sv = invoice.subscriptionVerification;
  const active =
    sv?.activeChallenge &&
    (sv.activeChallenge.status === "pending" ||
      sv.activeChallenge.status === "exhausted")
      ? sv.activeChallenge
      : null;

  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const [mode, setMode] = useState<Mode>("otp");
  const [otp, setOtp] = useState("");
  const [challengeId, setChallengeId] = useState<string | null>(active?.id || null);
  const [authorizationId, setAuthorizationId] = useState<string | null>(
    sv?.authorization?.id || null
  );
  const [dispatchStatus, setDispatchStatus] = useState<string | null>(
    active?.dispatchStatus || null
  );
  const [attemptsRemaining, setAttemptsRemaining] = useState<number>(
    active?.attemptsRemaining ?? 5
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [expiryDeadline, setExpiryDeadline] = useState<number | null>(() =>
    active?.expiresAt ? new Date(active.expiresAt).getTime() : null
  );
  const [resendDeadline, setResendDeadline] = useState<number | null>(() =>
    active?.resendAvailableAt ? new Date(active.resendAvailableAt).getTime() : null
  );

  const [reasonCode, setReasonCode] =
    useState<ManualOverrideReasonCode>("sms_delivery_failed");
  const [reasonText, setReasonText] = useState("");

  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const expiresIn =
    expiryDeadline !== null
      ? Math.max(0, Math.ceil((expiryDeadline - nowMs) / 1000))
      : 0;
  const resendAfter =
    resendDeadline !== null
      ? Math.max(0, Math.ceil((resendDeadline - nowMs) / 1000))
      : 0;

  const coveredLines = sv?.unverifiedCoveredServices || [];
  const targetBranchId = invoice.branchId || invoice.branch?.id;
  const maskedPhone =
    sv?.maskedCustomerPhone || maskPhoneNumber(invoice.customer?.phone);

  const isBusy =
    requestOtpMutation.isPending ||
    verifyOtpMutation.isPending ||
    manualOverrideMutation.isPending ||
    finalizeMutation.isPending;

  const extractErr = (err: unknown) => {
    const ax = err as {
      response?: {
        status?: number;
        data?: {
          message?: string;
          errorCode?: string;
          errors?: Record<string, unknown>;
          details?: Record<string, unknown>;
        };
      };
      message?: string;
    };
    const data = ax?.response?.data;
    const details = (data?.details || data?.errors || {}) as Record<
      string,
      unknown
    >;
    const code =
      (data?.errorCode as string) ||
      (details?.errorCode as string) ||
      null;
    const msg =
      data?.message || ax?.message || "An unexpected error occurred.";
    return { status: ax?.response?.status, code, msg, details };
  };

  const handleSendOrResendOtp = async () => {
    if (isBusy) return;
    setErrorMessage(null);
    setErrorCode(null);

    try {
      const res = await requestOtpMutation.mutateAsync({
        id: invoice.id,
        branchId: targetBranchId,
      });

      if (res.alreadyAuthorized && res.authorization) {
        setAuthorizationId(res.authorization.id);
        toast.success("Subscription coverage is already verified.");
        return;
      }

      const now = Date.now();
      setNowMs(now);
      setChallengeId(res.challengeId || null);
      setDispatchStatus(res.dispatchStatus || "sent");
      setAttemptsRemaining(res.attemptsRemaining ?? 5);
      setOtp("");
      if (res.expiresIn) {
        setExpiryDeadline(now + res.expiresIn * 1000);
      }
      if (res.resendAfter) {
        setResendDeadline(now + res.resendAfter * 1000);
      }

      if (res.dispatchStatus === "queued") {
        toast.info(
          "OTP queued for delivery. If SMS is delayed, you can retry after the cooldown."
        );
      } else {
        toast.success(
          `Verification OTP sent to ${res.maskedPhone || maskedPhone || "customer phone"}.`
        );
      }
    } catch (err) {
      const { code, msg, details } = extractErr(err);
      setErrorCode(code);
      setErrorMessage(msg);

      if (code === "SMS_DELIVERY_FAILED") {
        setDispatchStatus("failed");
        if (typeof details.challengeId === "string") {
          setChallengeId(details.challengeId);
        }
        setResendDeadline(null);
      } else if (
        code === "OTP_RESEND_COOLDOWN" &&
        typeof details.retryAfterSeconds === "number"
      ) {
        const wait = details.retryAfterSeconds;
        setNowMs(Date.now());
        setResendDeadline(Date.now() + wait * 1000);
      }
      toast.error(msg);
    }
  };

  const handleVerifyAndFinalize = async () => {
    if (isBusy) return;
    setErrorMessage(null);
    setErrorCode(null);

    try {
      let currentAuthId = authorizationId;
      if (!currentAuthId) {
        if (otp.trim().length !== 6) {
          setErrorMessage("Please enter the 6-digit OTP code.");
          return;
        }
        const verifyRes = await verifyOtpMutation.mutateAsync({
          id: invoice.id,
          payload: {
            branchId: targetBranchId,
            challengeId,
            otpCode: otp.trim(),
          },
        });
        currentAuthId = verifyRes.authorizationId;
        setAuthorizationId(currentAuthId);
      }

      await finalizeMutation.mutateAsync({
        id: invoice.id,
        branchId: targetBranchId,
        authorizationId: currentAuthId,
      });

      toast.success(`Invoice ${invoice.invoiceNumber} verified and finalized.`);
      onClose();
      onFinalized?.();
    } catch (err) {
      const { code, msg, details } = extractErr(err);
      setErrorCode(code);
      setErrorMessage(msg);

      if (typeof details.attemptsRemaining === "number") {
        setAttemptsRemaining(details.attemptsRemaining);
      }
      if (code === "OTP_EXPIRED") {
        setExpiryDeadline(null);
        setOtp("");
      }
      if (code === "COVERAGE_CHANGED") {
        setAuthorizationId(null);
        setChallengeId(null);
        onCoverageRefresh?.();
      }
      toast.error(msg);
    }
  };

  const handleRetryFinalizeWithAuth = async () => {
    if (isBusy || !authorizationId) return;
    setErrorMessage(null);
    setErrorCode(null);
    try {
      await finalizeMutation.mutateAsync({
        id: invoice.id,
        branchId: targetBranchId,
        authorizationId,
      });
      toast.success(`Invoice ${invoice.invoiceNumber} finalized successfully.`);
      onClose();
      onFinalized?.();
    } catch (err) {
      const { code, msg } = extractErr(err);
      setErrorCode(code);
      setErrorMessage(msg);
      if (code === "COVERAGE_CHANGED") {
        setAuthorizationId(null);
        onCoverageRefresh?.();
      }
      toast.error(msg);
    }
  };

  const handleManualOverrideAndFinalize = async () => {
    if (isBusy || !canManualOverride) return;
    if (reasonCode === "operational_exception" && reasonText.trim().length < 5) {
      setErrorMessage(
        "Please provide an explanation (at least 5 characters) for operational exception overrides."
      );
      return;
    }

    setErrorMessage(null);
    setErrorCode(null);

    try {
      const overrideRes = await manualOverrideMutation.mutateAsync({
        id: invoice.id,
        payload: {
          branchId: targetBranchId,
          reasonCode,
          reasonText: reasonText.trim() || undefined,
        },
      });
      setAuthorizationId(overrideRes.authorizationId);

      await finalizeMutation.mutateAsync({
        id: invoice.id,
        branchId: targetBranchId,
        authorizationId: overrideRes.authorizationId,
      });

      toast.success(
        `Invoice ${invoice.invoiceNumber} finalized via authorized manual override.`
      );
      onClose();
      onFinalized?.();
    } catch (err) {
      const { code, msg } = extractErr(err);
      setErrorCode(code);
      setErrorMessage(msg);
      if (code === "COVERAGE_CHANGED") {
        setAuthorizationId(null);
        onCoverageRefresh?.();
      }
      toast.error(msg);
    }
  };

  const formatSecs = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${s < 10 ? "0" : ""}${s}`;
  };

  return (
    <Dialog
      isOpen={true}
      onClose={() => !isBusy && onClose()}
      title="Authorize Subscription Coverage"
      className="max-w-lg"
    >
      <div className="space-y-4">
        <div className="rounded-xl border border-border bg-muted/40 p-3 space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-foreground">
            <span>Services Covered for Invoice #{invoice.invoiceNumber}</span>
            <span className="text-muted-foreground">
              {coveredLines.length} item(s)
            </span>
          </div>
          <ul className="space-y-1 text-xs">
            {coveredLines.map((line) => (
              <li
                key={line.invoiceLineId}
                className="flex items-center justify-between text-muted-foreground"
              >
                <span className="truncate pr-2 font-medium text-foreground">
                  {line.serviceName} × {line.quantity}
                  {line.isSameCartUpsell && (
                    <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-primary/10 text-primary font-semibold">
                      New Plan Coverage
                    </span>
                  )}
                </span>
                <span className="shrink-0 font-semibold text-emerald-700">
                  -{formatCurrency(line.subscriptionCoveredAmount)}
                </span>
              </li>
            ))}
          </ul>
        </div>

        {authorizationId ? (
          <div className="space-y-3">
            <div className="flex items-start gap-2.5 p-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-800 text-xs">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">
                  Coverage authorization recorded cleanly
                </p>
                <p className="text-[11px] opacity-90 mt-0.5">
                  You can complete finalization now without re-verifying OTP.
                </p>
              </div>
            </div>
            {errorMessage && (
              <div className="flex items-start gap-2 p-2.5 rounded-lg border border-destructive/30 bg-destructive/10 text-destructive text-xs">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2 border-t border-border">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onClose}
                disabled={isBusy}
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={handleRetryFinalizeWithAuth}
                disabled={isBusy}
                className="bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                {finalizeMutation.isPending ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                    Finalizing...
                  </>
                ) : (
                  "Finalize Invoice Now"
                )}
              </Button>
            </div>
          </div>
        ) : (
          <>
            {canManualOverride && (
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-muted rounded-xl border border-border">
                <button
                  type="button"
                  onClick={() => {
                    setMode("otp");
                    setErrorMessage(null);
                  }}
                  disabled={isBusy}
                  className={`flex items-center justify-center gap-1.5 py-1.5 text-xs font-semibold rounded-lg transition cursor-pointer ${
                    mode === "otp"
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>Customer SMS OTP</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode("manual_override");
                    setErrorMessage(null);
                  }}
                  disabled={isBusy}
                  className={`flex items-center justify-center gap-1.5 py-1.5 text-xs font-semibold rounded-lg transition cursor-pointer ${
                    mode === "manual_override"
                      ? "bg-amber-500/15 text-amber-800 border border-amber-500/30 shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <ShieldAlert className="h-3.5 w-3.5" />
                  <span>Manual Override</span>
                </button>
              </div>
            )}

            {mode === "otp" ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">
                    Registered Phone:{" "}
                    <strong className="text-foreground">
                      {maskedPhone || "Not available"}
                    </strong>
                  </span>
                  {dispatchStatus && (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                        dispatchStatus === "failed"
                          ? "bg-destructive/15 text-destructive"
                          : dispatchStatus === "queued"
                            ? "bg-amber-500/15 text-amber-700"
                            : "bg-emerald-500/15 text-emerald-700"
                      }`}
                    >
                      SMS: {dispatchStatus}
                    </span>
                  )}
                </div>

                {!challengeId ? (
                  <div className="space-y-3">
                    <p className="text-xs text-muted-foreground">
                      Send a 6-digit verification code to the customer&apos;s
                      registered mobile number to authorize these subscription
                      entitlements on this invoice.
                    </p>
                    {errorMessage && (
                      <div className="flex items-start gap-2 p-2.5 rounded-lg border border-destructive/30 bg-destructive/10 text-destructive text-xs">
                        <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                        <span>{errorMessage}</span>
                      </div>
                    )}
                    <div className="flex justify-end gap-2 pt-2 border-t border-border">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={onClose}
                        disabled={isBusy}
                      >
                        Cancel
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        onClick={handleSendOrResendOtp}
                        disabled={isBusy}
                      >
                        {requestOtpMutation.isPending ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                            Sending OTP...
                          </>
                        ) : (
                          <>
                            <ShieldCheck className="h-3.5 w-3.5 mr-1.5" />
                            Send Verification OTP
                          </>
                        )}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex flex-col items-center gap-2 py-2">
                      <OtpInput
                        value={otp}
                        onChange={setOtp}
                        disabled={isBusy || attemptsRemaining <= 0 || expiresIn === 0}
                        isInvalid={Boolean(errorMessage)}
                      />
                      <div className="flex items-center justify-between w-full text-[11px] text-muted-foreground pt-1">
                        <span>
                          {expiresIn > 0
                            ? `Expires in ${formatSecs(expiresIn)}`
                            : "OTP expired"}
                        </span>
                        <span>
                          Attempts left: <strong>{attemptsRemaining}</strong>
                        </span>
                      </div>
                    </div>

                    {errorMessage && (
                      <div className="flex items-start gap-2 p-2.5 rounded-lg border border-destructive/30 bg-destructive/10 text-destructive text-xs">
                        <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                        <div className="space-y-1">
                          <p>{errorMessage}</p>
                          {(errorCode === "SMS_DELIVERY_FAILED" ||
                            errorCode === "OTP_MAX_ATTEMPTS_REACHED") &&
                            canManualOverride && (
                              <button
                                type="button"
                                onClick={() => setMode("manual_override")}
                                className="underline font-semibold cursor-pointer"
                              >
                                Switch to authorized manual override
                              </button>
                            )}
                        </div>
                      </div>
                    )}

                    <div className="flex items-center justify-between pt-2 border-t border-border">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={handleSendOrResendOtp}
                        disabled={isBusy || resendAfter > 0}
                        className="text-xs"
                      >
                        <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
                        {resendAfter > 0
                          ? `Resend in ${resendAfter}s`
                          : "Resend OTP"}
                      </Button>

                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={onClose}
                          disabled={isBusy}
                        >
                          Cancel
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          onClick={handleVerifyAndFinalize}
                          disabled={
                            isBusy ||
                            otp.trim().length !== 6 ||
                            attemptsRemaining <= 0
                          }
                          className="bg-emerald-600 hover:bg-emerald-700 text-white"
                        >
                          {verifyOtpMutation.isPending ||
                          finalizeMutation.isPending ? (
                            <>
                              <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                              Verifying...
                            </>
                          ) : (
                            "Verify & Finalize"
                          )}
                        </Button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-start gap-2.5 p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-800 text-xs">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">
                      Audited Manual Override (subscriptions.otp_manual_override)
                    </p>
                    <p className="text-[11px] opacity-90 mt-0.5">
                      Authorizes ONLY the covered services listed above for Invoice #
                      {invoice.invoiceNumber}. Recorded under{" "}
                      <strong>{user?.name || user?.email}</strong> ({user?.role}).
                    </p>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">
                    Override Reason <span className="text-destructive">*</span>
                  </label>
                  <select
                    value={reasonCode}
                    onChange={(e) =>
                      setReasonCode(e.target.value as ManualOverrideReasonCode)
                    }
                    disabled={isBusy}
                    className="w-full h-9 rounded-lg border border-input bg-background px-3 text-xs focus:outline-none focus:ring-2 focus:ring-ring"
                  >
                    {OVERRIDE_REASON_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">
                    Additional Notes{" "}
                    {reasonCode === "operational_exception" ? (
                      <span className="text-destructive">*</span>
                    ) : (
                      <span className="text-muted-foreground font-normal">
                        (Optional)
                      </span>
                    )}
                  </label>
                  <Textarea
                    rows={2}
                    placeholder="Provide context for the audit log..."
                    value={reasonText}
                    onChange={(e) => setReasonText(e.target.value)}
                    disabled={isBusy}
                    className="text-xs resize-none"
                  />
                </div>

                {errorMessage && (
                  <div className="flex items-start gap-2 p-2.5 rounded-lg border border-destructive/30 bg-destructive/10 text-destructive text-xs">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{errorMessage}</span>
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2 border-t border-border">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={onClose}
                    disabled={isBusy}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleManualOverrideAndFinalize}
                    disabled={isBusy}
                    className="bg-amber-600 hover:bg-amber-700 text-white"
                  >
                    {manualOverrideMutation.isPending ||
                    finalizeMutation.isPending ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                        Authorizing...
                      </>
                    ) : (
                      "Authorize Override & Finalize"
                    )}
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </Dialog>
  );
}
