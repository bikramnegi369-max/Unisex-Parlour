"use client";

import React, { useState, Suspense } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Scissors, AlertCircle, Eye, EyeOff } from "lucide-react";
import { useAuth } from "@/features/auth/hooks/useAuth";
import GuestGuard from "@/components/layout/GuestGuard";
import { useSearchParams } from "next/navigation";
import { Input } from "@/components/ui/input";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";

const loginSchema = z.object({
  email: z.string().min(1, "Email is required").email("Invalid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

type LoginFormValues = z.infer<typeof loginSchema>;

function LoginForm() {
  const searchParams = useSearchParams();
  const redirectParam = searchParams.get("redirect");
  const { login, isLoggingIn } = useAuth({
    redirectTo: redirectParam,
  });
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const isActivated = searchParams.get("activated") === "true";
  const isPasswordReset = searchParams.get("reset") === "success";

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  const onSubmit = async (data: LoginFormValues) => {
    setErrorMsg(null);
    try {
      await login({
        email: data.email,
        password: data.password,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Invalid email or password. Please try again.",
      );
    }
  };

  return (
    <Card className="relative overflow-hidden border border-border/80 dark:border-white/10 bg-linear-to-b from-card to-card/95 dark:from-slate-900/90 dark:to-slate-950/95 shadow-2xl shadow-slate-200/50 dark:shadow-black/70 transition-all duration-300">
      {/* Top glowing accent line */}
      <div className="absolute top-0 inset-x-0 h-0.5 bg-linear-to-r from-transparent via-primary/50 to-transparent" />

      <CardHeader className="space-y-3 flex flex-col items-center p-8">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-linear-to-br from-primary to-indigo-600 text-primary-foreground shadow-lg shadow-primary/20 dark:shadow-primary/5 ring-4 ring-primary/10 dark:ring-primary/5">
          <Scissors className="h-6 w-6" />
        </div>
        <div className="text-center space-y-1.5">
          <CardTitle className="text-2xl font-bold tracking-tight bg-clip-text text-foreground">
            Welcome back
          </CardTitle>
          <CardDescription className="text-sm text-muted-foreground">
            Sign in to your Unisex Parlour ERP account
          </CardDescription>
        </div>
      </CardHeader>

      <CardContent className="px-8 pb-8">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
          {isActivated && (
            <div className="flex items-center gap-2 p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-500 text-sm leading-relaxed animate-in fade-in duration-200">
              <span>
                Account activated successfully! Please sign in with your new
                password.
              </span>
            </div>
          )}

          {isPasswordReset && (
            <div className="flex items-center gap-2 p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-500 text-sm leading-relaxed animate-in fade-in duration-200">
              <span>
                Password reset successfully! Please sign in with your new
                password.
              </span>
            </div>
          )}

          {errorMsg && (
            <div className="flex items-center gap-2 p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-sm leading-relaxed animate-in fade-in duration-200">
              <AlertCircle className="h-5 w-5 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Email Address
            </label>
            <Input
              type="email"
              placeholder="name@example.com"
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

          <div className="space-y-1.5">
            <div className="flex justify-between items-center">
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Password
              </label>
              <Link
                href="/forgot-password"
                className="text-xs text-primary font-medium hover:underline"
              >
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <Input
                type={showPassword ? "text" : "password"}
                placeholder="••••••••"
                className={
                  errors.password
                    ? "border-destructive pr-10 focus-visible:ring-destructive"
                    : "bg-background/40 dark:bg-slate-950/40 border-border/80 dark:border-white/5 focus-visible:ring-primary/20 focus-visible:border-primary/50 transition-all pr-10"
                }
                {...register("password")}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute inset-y-0 right-0 flex items-center pr-3 text-muted-foreground hover:text-foreground cursor-pointer"
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            {errors.password && (
              <p className="text-xs text-destructive font-medium">
                {errors.password.message}
              </p>
            )}
          </div>

          <Button
            type="submit"
            disabled={isLoggingIn}
            className="w-full h-11 text-sm font-semibold rounded-lg bg-linear-to-r from-primary to-indigo-600 hover:from-primary/95 hover:to-indigo-600/95 text-primary-foreground shadow-md shadow-primary/20 hover:shadow-lg hover:shadow-primary/30 active:scale-[0.98] transition-all duration-200 cursor-pointer mt-2"
          >
            {isLoggingIn ? (
              <span className="flex items-center gap-2 justify-center">
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-primary-foreground border-t-transparent" />
                Signing in...
              </span>
            ) : (
              "Sign in"
            )}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

export default function LoginPage() {
  return (
    <div className="relative flex min-h-screen items-center justify-center bg-background px-4 py-12 sm:px-6 lg:px-8 overflow-hidden">
      {/* Modern dot grid pattern */}
      <div className="absolute inset-0 -z-20 h-full w-full bg-[radial-gradient(#e2e8f0_1px,transparent_1px)] dark:bg-[radial-gradient(#1e293b_1px,transparent_1px)] bg-size-[24px_24px] mask-[radial-gradient(ellipse_60%_50%_at_50%_50%,#000_70%,transparent_100%)] pointer-events-none" />

      {/* Premium ambient glows */}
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
            <LoginForm />
          </GuestGuard>
        </Suspense>
      </div>
    </div>
  );
}
