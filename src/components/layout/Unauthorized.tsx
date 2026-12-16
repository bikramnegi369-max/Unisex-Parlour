"use client";

import React from "react";
import Link from "next/link";
import { ShieldAlert, ArrowLeft } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { resolveDefaultRouteEntry } from "@/lib/permissions/routePermissions";

export default function Unauthorized() {
  const { user } = useAuth();
  const fallbackRoute = resolveDefaultRouteEntry(user);

  const actionLabel = fallbackRoute
    ? fallbackRoute.path === "/dashboard"
      ? "Back to Dashboard"
      : `Go to ${fallbackRoute.label}`
    : null;

  return (
    <div className="flex h-[60vh] flex-col items-center justify-center text-center px-4">
      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-destructive/10 text-destructive mb-4">
        <ShieldAlert className="h-8 w-8" />
      </div>
      <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
        Access Denied
      </h1>
      <p className="mt-3 text-base text-muted-foreground max-w-md">
        {fallbackRoute
          ? "You do not have the required permissions to view this page. Please contact your system administrator if you believe this is an error."
          : "Your account does not currently have access to any modules. Please contact your system administrator or sign out from the menu above."}
      </p>
      {fallbackRoute && actionLabel && (
        <div className="mt-8">
          <Link
            href={fallbackRoute.path}
            className={cn(
              buttonVariants({ variant: "default" }),
              "inline-flex items-center gap-2",
            )}
          >
            <ArrowLeft size={16} />
            {actionLabel}
          </Link>
        </div>
      )}
    </div>
  );
}
