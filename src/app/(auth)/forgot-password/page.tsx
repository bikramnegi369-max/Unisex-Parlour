"use client";

import React, { useState, Suspense } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Mail, AlertCircle, CheckCircle2, ArrowLeft } from "lucide-react";
import { useAuth } from "@/features/auth/hooks/useAuth";
import GuestGuard from "@/components/layout/GuestGuard";
import {
  forgotPasswordSchema,
  ForgotPasswordFormValues,
} from "@/features/auth/schemas/auth.schema";
import { Input } from "@/components/ui/input";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";

function ForgotPasswordForm() {
  const { forgotPassword, isRequestingPasswordReset } = useAuth();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ForgotPasswordFormValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: {
      email: "",
    },
  });

  const onSubmit = async (data: ForgotPasswordFormValues) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const result = await forgotPassword(data.email);
      setSuccessMsg(
        result?.message ||
          "If registered, a password reset link has been sent to your email address.",
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Unable to process your request. Please try again.",
      );
    }
  };

  return (
    <Card className="relative overflow-hidden border border-border/80 dark:border-white/10 bg-linear-to-b from-card to-card/95 dark:from-slate-900/90 dark:to-slate-950/95 shadow-2xl shadow-slate-200/50 dark:shadow-black/70 transition-all duration-300">
      <div className="absolute top-0 inset-x-0 h-0.5 bg-linear-to-r from-transparent via-primary/50 to-transparent" />

      <CardHeader className="space-y-3 flex flex-col items-center p-8">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-linear-to-br from-primary to-indigo-600 text-primary-foreground shadow-lg shadow-primary/20 dark:shadow-primary/5 ring-4 ring-primary/10 dark:ring-primary/5">
          <Mail className="h-6 w-6" />
        </div>
        <div className="text-center space-y-1.5">
          <CardTitle className="text-2xl font-bold tracking-tight bg-clip-text text-foreground">
            Forgot password?
          </CardTitle>
          <CardDescription className="text-sm text-muted-foreground">
            Enter your registered email and we&apos;ll send you a reset link
          </CardDescription>
        </div>
      </CardHeader>

      <CardContent className="px-8 pb-8">
        {successMsg ? (
          <div className="space-y-5">
            <div
              role="status"
              className="flex items-start gap-2.5 p-3.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-400 text-sm leading-relaxed animate-in fade-in duration-200"
            >
              <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
            <Link href="/login" className="block">
              <Button
                type="button"
                variant="outline"
                className="w-full h-11 text-sm font-semibold rounded-lg cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4 mr-2" />
                Back to sign in
              </Button>
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
            {errorMsg && (
              <div
                role="alert"
                className="flex items-center gap-2 p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-sm leading-relaxed animate-in fade-in duration-200"
              >
                <AlertCircle className="h-5 w-5 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="forgot-email"
                className="text-xs font-semibold text-muted-foreground uppercase tracking-wider"
              >
                Email Address
              </label>
              <Input
                id="forgot-email"
                type="email"
                autoComplete="email"
                placeholder="name@example.com"
                disabled={isRequestingPasswordReset}
                className={
                  errors.email
                    ? "border-destructive focus-visible:ring-destructive"
                    : "bg-background/40 dark:bg-slate-950/40 border-border/80 dark:border-white/5 focus-visible:ring-primary/20 focus-visible:border-primary/50 transition-all"
                }
                {...register("email")}
              />
              {errors.email && (
                <p className="text-xs text-destructive font-medium">
                  {errors.email.message}
                </p>
              )}
            </div>

            <Button
              type="submit"
              disabled={isRequestingPasswordReset}
              className="w-full h-11 text-sm font-semibold rounded-lg bg-linear-to-r from-primary to-indigo-600 hover:from-primary/95 hover:to-indigo-600/95 text-primary-foreground shadow-md shadow-primary/20 hover:shadow-lg hover:shadow-primary/30 active:scale-[0.98] transition-all duration-200 cursor-pointer mt-2"
            >
              {isRequestingPasswordReset ? (
                <span className="flex items-center gap-2 justify-center">
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-primary-foreground border-t-transparent" />
                  Sending reset link...
                </span>
              ) : (
                "Send reset link"
              )}
            </Button>

            <div className="text-center pt-1">
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 text-xs text-primary font-medium hover:underline"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to sign in
              </Link>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

export default function ForgotPasswordPage() {
  return (
    <div className="relative flex min-h-screen items-center justify-center bg-background px-4 py-12 sm:px-6 lg:px-8 overflow-hidden">
      <div className="absolute inset-0 -z-20 h-full w-full bg-[radial-gradient(#e2e8f0_1px,transparent_1px)] dark:bg-[radial-gradient(#1e293b_1px,transparent_1px)] bg-size-[24px_24px] mask-[radial-gradient(ellipse_60%_50%_at_50%_50%,#000_70%,transparent_100%)] pointer-events-none" />
      <div className="absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 -z-10 h-112.5 w-112.5 rounded-full bg-primary/10 dark:bg-primary/5 blur-[100px] pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/4 -z-10 h-87.5 w-87.5 rounded-full bg-indigo-500/10 dark:bg-indigo-500/5 blur-[120px] pointer-events-none" />

      <div className="w-full max-w-md z-10">
        <Suspense
          fallback={
            <div className="flex h-64 items-center justify-center rounded-xl border border-border/80 bg-card shadow-xl">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
            </div>
          }
        >
          <GuestGuard>
            <ForgotPasswordForm />
          </GuestGuard>
        </Suspense>
      </div>
    </div>
  );
}
