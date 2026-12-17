"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { AlertCircle, LogIn, RefreshCw } from "lucide-react";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface AuthGuardProps {
  children: React.ReactNode;
}

/**
 * Authentication boundary for protected app shells.
 * - Renders a loading state while verifying the session.
 * - Handles transient session-fetch failures with a retry state instead of falsely logging users out.
 * - Redirects unauthenticated users to /login (preserving the requested path).
 * - Mounts the shell only when authenticated.
 */
export default function AuthGuard({ children }: AuthGuardProps) {
  const { isAuthenticated, isLoading, isError } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const [isRetrying, setIsRetrying] = useState(false);

  const loginUrl =
    pathname && pathname !== "/" && pathname !== "/login"
      ? `/login?redirect=${encodeURIComponent(pathname)}`
      : "/login";

  useEffect(() => {
    if (!isLoading && !isAuthenticated && !isError) {
      router.replace(loginUrl);
    }
  }, [isLoading, isAuthenticated, isError, router, loginUrl]);

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-foreground">
        <div className="flex flex-col items-center gap-4">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          <p className="text-sm font-medium text-muted-foreground">
            Verifying session...
          </p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated && isError) {
    const handleRetry = async () => {
      setIsRetrying(true);
      try {
        await queryClient.refetchQueries({ queryKey: ["auth-user"] });
      } finally {
        setIsRetrying(false);
      }
    };

    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4 text-foreground">
        <div className="w-full max-w-md rounded-2xl border border-border bg-card p-8 text-center shadow-lg">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
            <AlertCircle className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-bold tracking-tight">
            Unable to verify session
          </h1>
          <p className="mt-2 text-xs text-muted-foreground leading-relaxed">
            We could not reach the authentication service. Check your connection
            and retry, or sign in again.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            <Button
              type="button"
              size="sm"
              onClick={handleRetry}
              disabled={isRetrying}
              className="cursor-pointer gap-2"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isRetrying ? "animate-spin" : ""}`}
              />
              Retry Verification
            </Button>
            <Link
              href={loginUrl}
              className={cn(
                buttonVariants({ variant: "outline", size: "sm" }),
                "gap-1.5",
              )}
            >
              <LogIn className="h-3.5 w-3.5" />
              Sign In Again
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return null;
  }

  return <>{children}</>;
}
