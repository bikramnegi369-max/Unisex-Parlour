"use client";

import React from "react";
import AuthGuard from "./AuthGuard";
import RoutePermissionGuard from "./RoutePermissionGuard";

interface ProtectedRouteProps {
  children: React.ReactNode;
}

/**
 * Composite guard combining authentication and route-level RBAC.
 * Prefer wrapping the app shell with AuthGuard and main content with
 * RoutePermissionGuard so navigation remains visible on 403 responses.
 */
export default function ProtectedRoute({ children }: ProtectedRouteProps) {
  return (
    <AuthGuard>
      <RoutePermissionGuard>{children}</RoutePermissionGuard>
    </AuthGuard>
  );
}
