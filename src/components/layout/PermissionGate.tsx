"use client";

import React from "react";
import {
  PermissionType,
  hasAllPermissions,
  hasAnyPermission,
  hasBranchAccess,
  hasOrgWideAccess,
  hasPermission,
} from "@/lib/permissions";
import { useAuth } from "@/features/auth/hooks/useAuth";

export interface PermissionGateProps {
  /** Single required permission (backwards compatible). */
  permission?: PermissionType;
  /** User must possess at least one of these permissions. */
  anyOf?: PermissionType[];
  /** User must possess every permission in this list. */
  allOf?: PermissionType[];
  /** Require organization-wide branch access. */
  requireOrgWide?: boolean;
  /** Require access to a specific branch ID. */
  branchId?: string;
  children: React.ReactNode;
  fallback?: React.ReactNode;
}

/**
 * Declarative feature/UI-level authorization gate.
 * Fails closed whenever the user is unauthenticated or lacks the specified permissions/scope.
 */
export default function PermissionGate({
  permission,
  anyOf,
  allOf,
  requireOrgWide = false,
  branchId,
  children,
  fallback = null,
}: PermissionGateProps) {
  const { user } = useAuth();

  if (!user) {
    return <>{fallback}</>;
  }

  const hasCriteria =
    Boolean(permission) ||
    Boolean(anyOf?.length) ||
    Boolean(allOf?.length) ||
    requireOrgWide ||
    Boolean(branchId);

  if (!hasCriteria) {
    return <>{fallback}</>;
  }

  const singleOk = permission ? hasPermission(user, permission) : true;
  const anyOk = anyOf && anyOf.length > 0 ? hasAnyPermission(user, anyOf) : true;
  const allOk = allOf && allOf.length > 0 ? hasAllPermissions(user, allOf) : true;
  const orgWideOk = requireOrgWide ? hasOrgWideAccess(user) : true;
  const branchOk = branchId ? hasBranchAccess(user, branchId) : true;

  if (!singleOk || !anyOk || !allOk || !orgWideOk || !branchOk) {
    return <>{fallback}</>;
  }

  return <>{children}</>;
}
