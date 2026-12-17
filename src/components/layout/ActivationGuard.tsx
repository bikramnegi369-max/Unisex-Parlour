"use client";

import React, { useEffect, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { resolveDefaultRoute } from "@/lib/permissions/routePermissions";
import {
  getActivationToken,
  getPasswordChangeToken,
} from "@/features/auth/utils/activation-storage";

export type ActivationStage = "otp" | "password";

interface ActivationGuardProps {
  stage: ActivationStage;
  children: React.ReactNode;
}

function subscribeToStorage(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
}

/**
 * Multi-step workflow guard for first-login account activation (/activate/otp -> /activate/password).
 * Ensures users cannot skip stages or access activation routes without the required stage token,
 * and redirects already-authenticated users to their workspace.
 */
export default function ActivationGuard({
  stage,
  children,
}: ActivationGuardProps) {
  const router = useRouter();
  const { user, isAuthenticated, isLoading } = useAuth();

  const hasStageToken = useSyncExternalStore(
    subscribeToStorage,
    () =>
      stage === "otp"
        ? Boolean(getActivationToken())
        : Boolean(getPasswordChangeToken()),
    () => false,
  );

  useEffect(() => {
    if (isLoading) return;

    if (isAuthenticated && user) {
      router.replace(resolveDefaultRoute(user) ?? "/dashboard");
      return;
    }

    const token =
      stage === "otp" ? getActivationToken() : getPasswordChangeToken();
    if (!token) {
      router.replace("/login");
    }
  }, [isLoading, isAuthenticated, user, stage, router]);

  if (isLoading || !hasStageToken || (isAuthenticated && user)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-foreground">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  return <>{children}</>;
}
