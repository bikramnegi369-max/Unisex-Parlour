"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { isRouteAuthorized } from "@/lib/permissions/routePermissions";
import Unauthorized from "./Unauthorized";

interface RoutePermissionGuardProps {
  children: React.ReactNode;
}

/**
 * Content-level RBAC authorization guard.
 * Evaluates permissions for the active pathname and renders an in-shell
 * Unauthorized view when denied, keeping the Sidebar and Header intact.
 */
export default function RoutePermissionGuard({
  children,
}: RoutePermissionGuardProps) {
  const { user } = useAuth();
  const pathname = usePathname();

  if (!isRouteAuthorized(user, pathname)) {
    return <Unauthorized />;
  }

  return <>{children}</>;
}
