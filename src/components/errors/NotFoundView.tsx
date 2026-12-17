"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Compass,
  FileQuestion,
  Home,
  LogIn,
  Scissors,
} from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useAuth } from "@/features/auth/hooks/useAuth";
import {
  isRouteAuthorized,
  LANDING_ROUTE_PRIORITY,
  resolveDefaultRouteEntry,
} from "@/lib/permissions/routePermissions";

export interface NotFoundViewProps {
  /**
   * "full" = standalone full-viewport 404 page (root app/not-found.tsx)
   * "shell" = in-shell 404 inside DashboardLayout ((dashboard)/not-found.tsx)
   */
  variant?: "full" | "shell";
  title?: string;
  description?: string;
}

export function NotFoundView({
  variant = "full",
  title = "Page not found",
  description = "The page or record you are looking for does not exist, may have been moved, or its URL was typed incorrectly.",
}: NotFoundViewProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isAuthenticated, isLoading } = useAuth();

  const defaultRoute = useMemo(
    () => (isAuthenticated ? resolveDefaultRouteEntry(user) : null),
    [isAuthenticated, user],
  );

  const quickRoutes = useMemo(() => {
    if (!isAuthenticated || !user) return [];
    return LANDING_ROUTE_PRIORITY.filter(
      (entry) =>
        entry.path !== defaultRoute?.path && isRouteAuthorized(user, entry.path),
    ).slice(0, 4);
  }, [isAuthenticated, user, defaultRoute?.path]);

  const primaryHref = isAuthenticated
    ? defaultRoute?.path ?? "/dashboard"
    : "/login";

  const primaryLabel = isAuthenticated
    ? defaultRoute
      ? defaultRoute.path === "/dashboard"
        ? "Back to Dashboard"
        : `Go to ${defaultRoute.label}`
      : "Go to Workspace"
    : "Sign In";

  const handleGoBack = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
      return;
    }
    router.push(primaryHref);
  };

  const truncatedPath =
    pathname && pathname.length > 64
      ? `${pathname.slice(0, 61)}...`
      : pathname;

  return (
    <div
      className={cn(
        "relative flex items-center justify-center px-4",
        variant === "full"
          ? "min-h-screen bg-background py-12 overflow-hidden"
          : "min-h-[65vh] py-10",
      )}
    >
      {variant === "full" && (
        <>
          <div className="absolute inset-0 -z-20 h-full w-full bg-[radial-gradient(#e2e8f0_1px,transparent_1px)] dark:bg-[radial-gradient(#1e293b_1px,transparent_1px)] bg-size-[24px_24px] mask-[radial-gradient(ellipse_60%_50%_at_50%_50%,#000_70%,transparent_100%)] pointer-events-none" />
          <div className="absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 -z-10 h-112.5 w-112.5 rounded-full bg-primary/10 dark:bg-primary/5 blur-[100px] pointer-events-none" />
          <div className="absolute bottom-1/4 right-1/4 -z-10 h-87.5 w-87.5 rounded-full bg-indigo-500/10 dark:bg-indigo-500/5 blur-[120px] pointer-events-none" />
        </>
      )}

      <div className="relative w-full max-w-xl rounded-2xl border border-border/80 bg-card text-card-foreground p-8 shadow-xl overflow-hidden">
        <div className="absolute top-0 inset-x-0 h-0.5 bg-linear-to-r from-transparent via-primary/50 to-transparent" />

        <div className="flex flex-col items-center text-center">
          <div className="flex items-center gap-2 mb-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary ring-4 ring-primary/10">
              {variant === "full" ? (
                <Scissors className="h-6 w-6" />
              ) : (
                <FileQuestion className="h-6 w-6" />
              )}
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-primary/10 px-3 py-0.5 text-xs font-bold tracking-wider text-primary uppercase mb-3">
            404 · Route Not Found
          </span>

          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            {title}
          </h1>

          <p className="mt-2.5 text-sm text-muted-foreground max-w-md leading-relaxed">
            {description}
          </p>

          {truncatedPath && (
            <div className="mt-4 inline-flex items-center gap-2 rounded-xl border border-border/70 bg-muted/40 px-3 py-1.5 text-xs text-muted-foreground max-w-full">
              <span className="shrink-0 font-medium">Requested path:</span>
              <code className="font-mono font-semibold text-foreground truncate">
                {truncatedPath}
              </code>
            </div>
          )}

          {/* Primary & Back Actions */}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            {!isLoading && (
              <Link
                href={primaryHref}
                className={cn(
                  buttonVariants({ variant: "default", size: "lg" }),
                  "gap-2",
                )}
              >
                {isAuthenticated ? (
                  <Home className="h-4 w-4" />
                ) : (
                  <LogIn className="h-4 w-4" />
                )}
                {primaryLabel}
              </Link>
            )}

            <Button
              type="button"
              variant="outline"
              size="lg"
              onClick={handleGoBack}
              className="cursor-pointer gap-2"
            >
              <ArrowLeft className="h-4 w-4" />
              Go Back
            </Button>
          </div>

          {/* RBAC-filtered quick links for authenticated users */}
          {!isLoading && quickRoutes.length > 0 && (
            <div className="mt-8 w-full border-t border-border/70 pt-5">
              <p className="flex items-center justify-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">
                <Compass className="h-3.5 w-3.5" />
                Quick Navigation
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {quickRoutes.map((route) => (
                  <Link
                    key={route.path}
                    href={route.path}
                    className={cn(
                      buttonVariants({ variant: "secondary", size: "sm" }),
                      "rounded-xl",
                    )}
                  >
                    {route.label}
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default NotFoundView;
