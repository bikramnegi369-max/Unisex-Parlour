"use client";

import React, { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/features/auth/hooks/useAuth";
import {
  resolveDefaultRoute,
  resolveSafeAuthorizedRedirect,
} from "@/lib/permissions/routePermissions";

interface GuestGuardProps {
  children: React.ReactNode;
}

/**
 * Reverse authentication guard for guest-only routes (/login, /activate/*).
 * Prevents authenticated users from flashing or interacting with sign-in screens,
 * redirecting them safely to an authorized destination.
 */
export default function GuestGuard({ children }: GuestGuardProps) {
  const { user, isAuthenticated, isLoading } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectParam = searchParams.get("redirect");

  useEffect(() => {
    if (!isLoading && isAuthenticated && user) {
      const target =
        resolveSafeAuthorizedRedirect(redirectParam, user) ??
        resolveDefaultRoute(user) ??
        "/dashboard";
      router.replace(target);
    }
  }, [isLoading, isAuthenticated, user, redirectParam, router]);

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-foreground">
        <div className="flex flex-col items-center gap-4">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          <p className="text-sm font-medium text-muted-foreground">
            Checking session...
          </p>
        </div>
      </div>
    );
  }

  if (isAuthenticated && user) {
    return null;
  }

  return <>{children}</>;
}
