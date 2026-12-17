"use client";

import React from "react";
import { useUnsavedChangesGuard } from "@/hooks/useUnsavedChangesGuard";

export interface UnsavedChangesGuardProps {
  when: boolean;
  message?: string;
  children?: React.ReactNode;
}

/**
 * Declarative wrapper around useUnsavedChangesGuard for protecting dirty forms and POS workspaces.
 */
export default function UnsavedChangesGuard({
  when,
  message,
  children,
}: UnsavedChangesGuardProps) {
  useUnsavedChangesGuard({ when, message });
  return <>{children}</>;
}
