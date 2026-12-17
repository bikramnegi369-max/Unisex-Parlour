"use client";

import React, { useState, useEffect, useRef } from "react";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { OtpInput } from "@/features/auth/components/OtpInput";
import { maskPhoneNumber } from "@/lib/formatters";
import {
  useRequestConsumptionOtp,
  useCompleteWithSubscription,
} from "../hooks/useAppointments";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { hasPermission } from "@/lib/permissions";
import { toast } from "sonner";
import {
  ShieldCheck,
  ShieldAlert,
  KeyRound,
  Loader2,
  RefreshCw,
  AlertCircle,
  Lock,
} from "lucide-react";
import { getUnredeemedSubscriptionServices } from "../utils/appointmentSubscription";
import type {
  Appointment,
  AppointmentManualOverrideReasonCode,
} from "../types/appointment.types";

export interface SubscriptionVerificationModalProps {
  appointment: Appointment | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

type VerificationStep = "prompt" | "otp" | "manual_override";

const MANUAL_OVERRIDE_REASONS: Array<{
  code: AppointmentManualOverrideReasonCode;
  label: string;
}> = [
  { code: "sms_delayed", label: "SMS delayed or not delivered in time" },
  { code: "sms_delivery_failed", label: "SMS gateway delivery failed" },
  { code: "customer_no_phone", label: "Customer does not have phone accessible" },
  { code: "customer_unable_to_verify", label: "Customer unable to verify OTP" },
  { code: "otp_attempts_exhausted", label: "OTP attempts exhausted" },
  { code: "operational_exception", label: "Operational exception (explain below)" },
];

export function SubscriptionVerificationModal({
  appointment,
  isOpen,
  onClose,
  onSuccess,
}: SubscriptionVerificationModalProps) {
  const { user } = useAuth();
  const [step, setStep] = useState<VerificationStep>("prompt");
  const [otp, setOtp] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [smsFailed, setSmsFailed] = useState(false);
  const [otpExhausted, setOtpExhausted] = useState(false);
  const [reasonCode, setReasonCode] =
    useState<AppointmentManualOverrideReasonCode>("sms_delayed");
  const [reasonText, setReasonText] = useState("");
  const submitLockRef = useRef(false);

  // Dynamic countdown states and timestamp-based deadlines
  const [expiresIn, setExpiresIn] = useState<number>(0);
  const [resendAfter, setResendAfter] = useState<number>(0);
  const [expiryDeadline, setExpiryDeadline] = useState<number | null>(null);
  const [resendDeadline, setResendDeadline] = useState<number | null>(null);

  const requestOtpMutation = useRequestConsumptionOtp();
  const completeMutation = useCompleteWithSubscription();

  // Reset state whenever modal is opened
  const prevIsOpenRef = useRef(isOpen);
  useEffect(() => {
    if (isOpen && !prevIsOpenRef.current) {
      setStep("prompt");
      setOtp("");
      setErrorMessage(null);
      setSmsFailed(false);
      setOtpExhausted(false);
      setReasonCode("sms_delayed");
      setReasonText("");
      setExpiresIn(0);
      setResendAfter(0);
      setExpiryDeadline(null);
      setResendDeadline(null);
      submitLockRef.current = false;
    }
    prevIsOpenRef.current = isOpen;
  }, [isOpen]);

  // Reset pending OTP challenge if service modification changes the appointment
  const currentServicesStr = JSON.stringify(appointment?.services || []);
  const [prevServicesStr, setPrevServicesStr] = useState(currentServicesStr);

  if (prevServicesStr !== currentServicesStr) {
    setPrevServicesStr(currentServicesStr);
    if (step === "otp") {
      setStep("prompt");
      setOtp("");
      setErrorMessage("Appointment services were modified. Pending verification code reset.");
      setExpiresIn(0);
      setResendAfter(0);
      setExpiryDeadline(null);
      setResendDeadline(null);
    }
  }

  // Timestamp-based countdown timers with visibility / focus recovery
  useEffect(() => {
    if (step !== "otp") return;

    const updateTimers = () => {
      const now = Date.now();
      if (expiryDeadline !== null) {
        const remainingExpiry = Math.max(0, Math.ceil((expiryDeadline - now) / 1000));
        setExpiresIn(remainingExpiry);
      }
      if (resendDeadline !== null) {
        const remainingResend = Math.max(0, Math.ceil((resendDeadline - now) / 1000));
        setResendAfter(remainingResend);
      }
    };

    updateTimers();
    const interval = setInterval(updateTimers, 1000);

    const handleVisibilityChange = () => {
      if (!document.hidden) {
        updateTimers();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("focus", updateTimers);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("focus", updateTimers);
    };
  }, [step, expiryDeadline, resendDeadline]);

  if (!appointment) return null;

  const canUpdateStatus = hasPermission(user, "appointments.update_status");
  const canRedeemSubscription = hasPermission(user, "subscriptions.redeem");
  const hasPermissions = canUpdateStatus && canRedeemSubscription;
  const canManualOverride =
    hasPermissions && hasPermission(user, "subscriptions.otp_manual_override");

  // Unredeemed subscription services
  const subscriptionServices = getUnredeemedSubscriptionServices(appointment);

  const customerPhone = appointment.customer?.phone;
  const maskedPhone = maskPhoneNumber(customerPhone);

  const openManualOverride = (
    suggested?: AppointmentManualOverrideReasonCode,
  ) => {
    if (!canManualOverride) return;
    if (suggested) {
      setReasonCode(suggested);
    } else if (!customerPhone) {
      setReasonCode("customer_no_phone");
    } else if (smsFailed) {
      setReasonCode("sms_delivery_failed");
    } else if (otpExhausted) {
      setReasonCode("otp_attempts_exhausted");
    } else {
      setReasonCode("sms_delayed");
    }
    setErrorMessage(null);
    setStep("manual_override");
  };

  const handleSendOtp = async () => {
    if (submitLockRef.current) return;

    if (appointment.status !== "in_progress") {
      const msg = "Subscription-covered appointments must be In Progress before verification codes can be sent.";
      setErrorMessage(msg);
      toast.error(msg);
      return;
    }

    if (!appointment.branchId || appointment.branchId === "all") {
      setErrorMessage("Authoritative branch ID is required for verification.");
      toast.error("Authoritative branch ID is required for verification.");
      return;
    }

    if (!hasPermissions) {
      const msg = "You do not have the required permissions to verify and complete subscription appointments.";
      setErrorMessage(msg);
      toast.error(msg);
      return;
    }

    setErrorMessage(null);
    submitLockRef.current = true;

    try {
      const res = await requestOtpMutation.mutateAsync({
        id: appointment.id,
        payload: { branchId: appointment.branchId },
      });

      const now = Date.now();
      setExpiryDeadline(now + res.data.expiresIn * 1000);
      setResendDeadline(now + res.data.resendAfter * 1000);
      setExpiresIn(res.data.expiresIn);
      setResendAfter(res.data.resendAfter);
      setSmsFailed(false);
      setOtpExhausted(false);
      setStep("otp");
      setOtp("");
      toast.success(res.message || "Verification code sent to customer phone.");
    } catch (err: unknown) {
      const axiosError = err as {
        response?: { status?: number; data?: { message?: string } };
      };
      const status = axiosError.response?.status;
      const backendMsg = axiosError.response?.data?.message;

      if (status === 403) {
        setErrorMessage("You do not have permission to request verification codes.");
        toast.error("You do not have permission to request verification codes.");
      } else if (status === 404) {
        setErrorMessage("Customer phone number or active appointment not found.");
        toast.error("Customer phone number or active appointment not found.");
      } else if (status === 400 && backendMsg?.toLowerCase().includes("phone")) {
        setErrorMessage(backendMsg);
        toast.error(backendMsg);
      } else if (status === 409) {
        setErrorMessage(
          backendMsg || "Appointment status has changed or is no longer in progress."
        );
        toast.error(backendMsg || "Appointment is no longer in progress.");
      } else if (status === 429) {
        if (backendMsg?.toLowerCase().includes("attempt") || backendMsg?.toLowerCase().includes("exhaust")) {
          setOtpExhausted(true);
        }
        setErrorMessage(
          backendMsg || "Please wait for the cooldown before requesting another verification code."
        );
        toast.error("Please wait before requesting another code.");
      } else {
        setSmsFailed(true);
        const fallback = backendMsg || "Failed to send verification code. Please check your connection and try again.";
        setErrorMessage(fallback);
        toast.error(fallback);
      }
    } finally {
      submitLockRef.current = false;
    }
  };

  const handleVerifyAndComplete = async (codeToVerify?: string) => {
    if (submitLockRef.current) return;

    const code = (codeToVerify || otp).trim();
    if (!appointment.branchId || appointment.branchId === "all") {
      setErrorMessage("Authoritative branch ID is required.");
      return;
    }

    if (!code || code.length !== 6 || !/^\d{6}$/.test(code)) {
      setErrorMessage("Please enter the complete 6-digit numeric verification code.");
      return;
    }

    if (expiresIn === 0) {
      setErrorMessage("Verification code has expired. Please request a new code.");
      return;
    }

    setErrorMessage(null);
    submitLockRef.current = true;

    try {
      await completeMutation.mutateAsync({
        id: appointment.id,
        payload: {
          branchId: appointment.branchId,
          otp: code,
        },
      });

      toast.success("Appointment completed", {
        description: "Subscription service usage has been recorded.",
      });
      onSuccess?.();
      onClose();
    } catch (err: unknown) {
      const axiosError = err as {
        response?: { status?: number; data?: { message?: string } };
      };
      const status = axiosError.response?.status;
      const backendMsg = (axiosError.response?.data?.message || "").toLowerCase();

      if (status === 400 || status === 422) {
        if (backendMsg.includes("expire")) {
          setErrorMessage("The verification code has expired. Please request a new code.");
        } else if (
          backendMsg.includes("0 attempt") ||
          backendMsg.includes("attempt") ||
          backendMsg.includes("maximum") ||
          backendMsg.includes("limit") ||
          backendMsg.includes("exhaust")
        ) {
          if (backendMsg.includes("0 attempt") || backendMsg.includes("maximum") || backendMsg.includes("exhaust") || backendMsg.includes("too many")) {
            setOtpExhausted(true);
            setErrorMessage("Maximum verification attempts reached. Please request a new verification code or use manual override if authorized.");
          } else {
            setErrorMessage(
              axiosError.response?.data?.message ||
                "That code is incorrect. Please check the code and try again.",
            );
          }
        } else {
          setErrorMessage("That code is incorrect. Please check the code and try again.");
        }
      } else if (status === 429) {
        setOtpExhausted(true);
        setErrorMessage("Maximum verification attempts reached. Please request a new verification code.");
      } else if (status === 403) {
        setErrorMessage("You do not have permission to complete subscription appointments.");
      } else if (status === 409) {
        if (backendMsg.includes("entitlement") || backendMsg.includes("balance") || backendMsg.includes("exhaust")) {
          setErrorMessage("Subscription entitlement is no longer available or exhausted. The appointment cannot be completed with this subscription.");
        } else {
          setErrorMessage("Appointment status has changed or is already completed. Please refresh the appointment.");
        }
      } else {
        setErrorMessage(
          axiosError.response?.data?.message ||
            "Unable to verify customer code right now. Please try again or request a new code."
        );
      }
    } finally {
      submitLockRef.current = false;
    }
  };

  const handleManualOverrideComplete = async () => {
    if (submitLockRef.current || !canManualOverride) return;

    if (appointment.status !== "in_progress") {
      setErrorMessage("Subscription-covered appointments must be In Progress before manual override.");
      return;
    }
    if (!appointment.branchId || appointment.branchId === "all") {
      setErrorMessage("Authoritative branch ID is required.");
      return;
    }
    if (reasonCode === "operational_exception" && reasonText.trim().length < 5) {
      setErrorMessage("Please provide an explanation (at least 5 characters) for an operational exception.");
      return;
    }

    setErrorMessage(null);
    submitLockRef.current = true;

    try {
      await completeMutation.mutateAsync({
        id: appointment.id,
        payload: {
          branchId: appointment.branchId,
          manualOverride: {
            reasonCode,
            ...(reasonText.trim() ? { reasonText: reasonText.trim() } : {}),
          },
        },
      });

      toast.success("Appointment completed (Manual Override)", {
        description: "Subscription service usage and override audit log have been recorded.",
      });
      onSuccess?.();
      onClose();
    } catch (err: unknown) {
      const axiosError = err as {
        response?: { status?: number; data?: { message?: string } };
      };
      const status = axiosError.response?.status;
      const backendMsg = axiosError.response?.data?.message;

      if (status === 403) {
        setErrorMessage(
          backendMsg || "You do not have permission (subscriptions.otp_manual_override) to override OTP verification.",
        );
      } else if (status === 409) {
        setErrorMessage(
          backendMsg || "Appointment status or entitlement conflict occurred. Please refresh the appointment.",
        );
      } else {
        setErrorMessage(
          backendMsg || "Unable to complete manual override right now. Please try again.",
        );
      }
    } finally {
      submitLockRef.current = false;
    }
  };

  const formatTimer = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  const isPending = requestOtpMutation.isPending || completeMutation.isPending;
  const dialogTitle =
    step === "prompt"
      ? "Customer verification required"
      : step === "manual_override"
        ? "Manual OTP override"
        : "Verify customer";

  return (
    <Dialog
      isOpen={isOpen}
      onClose={() => {
        if (!isPending) onClose();
      }}
      title={dialogTitle}
    >
      <div className="space-y-4 text-left">
        {step === "prompt" ? (
          <>
            <div className="flex items-start gap-3 p-3 bg-primary/5 rounded-xl border border-primary/20">
              <ShieldCheck className="h-5 w-5 text-primary shrink-0 mt-0.5" />
              <div className="space-y-1 text-xs">
                <p className="font-semibold text-foreground">
                  Subscription-backed service verification
                </p>
                <p className="text-muted-foreground leading-relaxed">
                  This appointment includes subscription-covered services. A 6-digit verification code will be sent to the customer&apos;s registered phone (
                  <span className="font-mono font-medium text-foreground">{maskedPhone}</span>) to authorize completion and record usage.
                </p>
              </div>
            </div>

            {/* List of covered services */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground block">
                Subscription Services ({subscriptionServices.length})
              </span>
              <div className="divide-y divide-border border border-border rounded-lg bg-card text-xs">
                {subscriptionServices.map((srv, idx) => (
                  <div key={srv.serviceId || idx} className="p-2.5 flex items-center justify-between">
                    <span className="font-medium text-foreground">{srv.name}</span>
                    <span className="text-[10px] font-semibold text-primary bg-primary/10 border border-primary/20 px-2 py-0.5 rounded">
                      Prepaid Covered
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {appointment.status !== "in_progress" && (
              <div className="p-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400 text-xs flex items-start gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                <span className="leading-snug">
                  This appointment must be marked <strong>In Progress</strong> before customer verification codes can be requested.
                </span>
              </div>
            )}

            {errorMessage && (
              <div className="p-2.5 rounded-lg border border-destructive/30 bg-destructive/10 text-destructive text-xs flex items-start gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span className="leading-snug">{errorMessage}</span>
              </div>
            )}

            {canManualOverride && appointment.status === "in_progress" && (
              <div
                className={`p-2.5 rounded-lg border text-xs flex items-center justify-between gap-2 ${
                  !customerPhone || smsFailed
                    ? "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                    : "border-border bg-muted/40 text-muted-foreground"
                }`}
              >
                <span className="leading-snug">
                  {!customerPhone
                    ? "No registered phone number on file."
                    : smsFailed
                      ? "SMS dispatch failed. You may authorize manually."
                      : "Customer unable to receive OTP?"}
                </span>
                <button
                  type="button"
                  onClick={() => openManualOverride()}
                  disabled={isPending}
                  className="shrink-0 font-semibold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                >
                  Manual OTP override
                </button>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onClose}
                disabled={isPending}
                className="text-xs"
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={handleSendOtp}
                disabled={isPending || appointment.status !== "in_progress"}
                className="text-xs gap-1.5"
              >
                {requestOtpMutation.isPending && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                Send verification code
              </Button>
            </div>
          </>
        ) : step === "otp" ? (
          <>
            <div className="space-y-1 text-xs">
              <p className="text-muted-foreground">
                Enter the 6-digit verification code sent to{" "}
                <span className="font-mono font-bold text-foreground">{maskedPhone}</span>.
              </p>
            </div>

            {/* 6-Digit OTP Input */}
            <div className="py-2">
              <OtpInput
                value={otp}
                onChange={(val) => {
                  setOtp(val);
                  setErrorMessage(null);
                }}
                onComplete={(val) => {
                  if (!isPending && expiresIn > 0) {
                    handleVerifyAndComplete(val);
                  }
                }}
                disabled={isPending}
                isInvalid={Boolean(errorMessage)}
              />
            </div>

            {/* Timer and Resend Row */}
            <div className="flex items-center justify-between text-xs px-1">
              <div className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                <KeyRound className="h-3.5 w-3.5 text-muted-foreground" />
                {expiresIn > 0 ? (
                  <span>
                    Expires in: <strong className="text-foreground">{formatTimer(expiresIn)}</strong>
                  </span>
                ) : (
                  <span className="text-destructive font-semibold">Code expired</span>
                )}
              </div>

              {resendAfter > 0 ? (
                <span className="text-[11px] text-muted-foreground font-medium">
                  Resend in {resendAfter}s
                </span>
              ) : (
                <button
                  type="button"
                  onClick={handleSendOtp}
                  disabled={isPending || requestOtpMutation.isPending}
                  className="text-xs font-semibold text-primary hover:underline flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className="h-3 w-3" />
                  Resend Code
                </button>
              )}
            </div>

            {errorMessage && (
              <div className="p-2.5 rounded-lg border border-destructive/30 bg-destructive/10 text-destructive text-xs flex items-start gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span className="leading-snug">{errorMessage}</span>
              </div>
            )}

            {canManualOverride && (
              <div
                className={`p-2.5 rounded-lg border text-xs flex items-center justify-between gap-2 ${
                  otpExhausted || smsFailed || expiresIn === 0
                    ? "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                    : "border-border bg-muted/40 text-muted-foreground"
                }`}
              >
                <span className="leading-snug">
                  {otpExhausted
                    ? "OTP attempts exhausted. Authorized staff can override."
                    : smsFailed
                      ? "SMS dispatch issue. Authorized staff can override."
                      : "SMS delayed or customer unable to verify?"}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    openManualOverride(
                      otpExhausted
                        ? "otp_attempts_exhausted"
                        : smsFailed
                          ? "sms_delivery_failed"
                          : "sms_delayed",
                    )
                  }
                  disabled={isPending}
                  className="shrink-0 font-semibold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                >
                  Manual OTP override
                </button>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onClose}
                disabled={isPending}
                className="text-xs"
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => handleVerifyAndComplete()}
                disabled={isPending || otp.length !== 6 || expiresIn === 0}
                className="text-xs gap-1.5"
              >
                {completeMutation.isPending ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Verifying...
                  </>
                ) : (
                  "Verify & Complete"
                )}
              </Button>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-start gap-3 p-3 bg-amber-500/10 rounded-xl border border-amber-500/30">
              <ShieldAlert className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-1 text-xs">
                <p className="font-semibold text-foreground flex items-center gap-1.5">
                  Manual OTP Override
                  <span className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-mono bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30">
                    <Lock className="h-2.5 w-2.5" />
                    subscriptions.otp_manual_override
                  </span>
                </p>
                <p className="text-muted-foreground leading-relaxed">
                  Authorizes consumption strictly for the {subscriptionServices.length} covered service(s) on this appointment. Your user ID, role, reason, and timestamp will be recorded in the audit log.
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="apt-override-reason-code"
                className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground block"
              >
                Override Reason
              </label>
              <select
                id="apt-override-reason-code"
                value={reasonCode}
                disabled={isPending}
                onChange={(e) => {
                  setReasonCode(e.target.value as AppointmentManualOverrideReasonCode);
                  setErrorMessage(null);
                }}
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              >
                {MANUAL_OVERRIDE_REASONS.map((r) => (
                  <option key={r.code} value={r.code}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="apt-override-reason-text"
                className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground block"
              >
                {reasonCode === "operational_exception"
                  ? "Explanation (Required, min 5 chars)"
                  : "Additional Notes (Optional)"}
              </label>
              <textarea
                id="apt-override-reason-text"
                rows={2}
                value={reasonText}
                disabled={isPending}
                maxLength={500}
                onChange={(e) => {
                  setReasonText(e.target.value);
                  setErrorMessage(null);
                }}
                placeholder={
                  reasonCode === "operational_exception"
                    ? "Describe why OTP verification is being manually overridden..."
                    : "Optional context for the audit log..."
                }
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring resize-none"
              />
            </div>

            {errorMessage && (
              <div className="p-2.5 rounded-lg border border-destructive/30 bg-destructive/10 text-destructive text-xs flex items-start gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span className="leading-snug">{errorMessage}</span>
              </div>
            )}

            <div className="flex items-center justify-between gap-2 pt-3 border-t border-border">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setErrorMessage(null);
                  setStep(expiryDeadline ? "otp" : "prompt");
                }}
                disabled={isPending}
                className="text-xs"
              >
                Back to OTP
              </Button>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onClose}
                  disabled={isPending}
                  className="text-xs"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={handleManualOverrideComplete}
                  disabled={
                    isPending ||
                    !canManualOverride ||
                    (reasonCode === "operational_exception" &&
                      reasonText.trim().length < 5)
                  }
                  className="text-xs gap-1.5 bg-amber-600 hover:bg-amber-700 text-white"
                >
                  {completeMutation.isPending ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Completing...
                    </>
                  ) : (
                    "Override & Complete"
                  )}
                </Button>
              </div>
            </div>
          </>
        )}
      </div>
    </Dialog>
  );
}
