"use client";

import React, { useState } from "react";
import {
  ShieldCheck,
  Save,
  Loader2,
  Info,
  Check,
  Search,
  Filter,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Pagination } from "@/components/ui/pagination";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import PermissionGate from "@/components/layout/PermissionGate";
import { useAuth } from "@/features/auth/hooks/useAuth";
import {
  hasPermission,
  resolvePermissionAliases,
  type PermissionType,
} from "@/lib/permissions";
import type {
  Role,
  PermissionItem,
  PermissionDependencies,
  PermissionDependencyEdge,
  PermissionRelationship,
  MissingDependencyDetail,
  PaginationMeta,
} from "../types/roles.types";

const isKeyInList = (key: string, list: string[]): boolean => {
  const aliases = resolvePermissionAliases(key as PermissionType);
  return aliases.some((alias) => list.includes(alias));
};

const isEdgeSatisfied = (
  edge: PermissionDependencyEdge,
  list: string[],
): boolean => edge.anyOf.some((ref) => isKeyInList(ref.key, list));

const formatWorkflowLabel = (
  conditionId?: string,
  fallbackModule?: string,
): string => {
  if (conditionId) {
    return conditionId
      .split("_")
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(" ");
  }
  return fallbackModule ? `${fallbackModule} Workflow` : "Cross-Module Workflow";
};

const resolveTargetModule = (
  alt: { key: string; name: string },
  allPermissions: PermissionItem[],
): string | undefined => {
  const matched = allPermissions.find((p) => p.key === alt.key);
  if (matched?.module) return matched.module;
  if (alt.name.includes(": ")) {
    return alt.name.split(": ")[0].trim();
  }
  return undefined;
};

const extractCacheInvalidationWarning = (error: unknown): boolean => {
  if (!error || typeof error !== "object") return false;
  const err = error as {
    code?: string;
    response?: { data?: { code?: string } };
  };
  const data = err.response?.data ?? err;
  return data.code === "CACHE_INVALIDATION_FAILED";
};

const extractMissingDependenciesFromError = (
  error: unknown,
): MissingDependencyDetail[] => {
  if (!error || typeof error !== "object") return [];
  const err = error as {
    code?: string;
    details?: { missingDependencies?: MissingDependencyDetail[] };
    response?: {
      data?: {
        code?: string;
        details?: { missingDependencies?: MissingDependencyDetail[] };
      };
    };
  };
  const data = err.response?.data ?? err;
  const rawMissing = (
    data as {
      details?: { missingDependencies?: MissingDependencyDetail[] };
      missingDependencies?: MissingDependencyDetail[];
    }
  );
  const missingList =
    rawMissing.details?.missingDependencies ?? rawMissing.missingDependencies;
  if (
    data.code === "MISSING_REQUIRED_PERMISSIONS" &&
    Array.isArray(missingList)
  ) {
    return missingList;
  }
  return [];
};

interface RoleMatrixTableProps {
  selectedRole: Role | null;
  allPermissions: PermissionItem[];
  dependencyCatalog?: PermissionItem[];
  relationshipsByPermission?: Record<string, PermissionRelationship[]>;
  dynamicModules?: string[];
  meta?: PaginationMeta;
  currentPage: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (limit: number) => void;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  selectedModule: string;
  onModuleChange: (module: string) => void;
  onSavePermissions: (updatedPermissions: string[]) => void;
  isSaving: boolean;
  saveError?: unknown;
  isLoadingPermissions?: boolean;
  isErrorPermissions?: boolean;
  onRetryPermissions?: () => void;
  isLoadingModules?: boolean;
}

export default function RoleMatrixTable({
  selectedRole,
  allPermissions,
  dependencyCatalog,
  relationshipsByPermission,
  dynamicModules = [],
  meta,
  currentPage,
  pageSize,
  onPageChange,
  onPageSizeChange,
  searchQuery,
  onSearchChange,
  selectedModule,
  onModuleChange,
  onSavePermissions,
  isSaving,
  saveError,
  isLoadingPermissions = false,
  isErrorPermissions = false,
  onRetryPermissions,
  isLoadingModules = false,
}: RoleMatrixTableProps) {
  const { user } = useAuth();
  const canUpdateRole =
    hasPermission(user, "roles.update") && !selectedRole?.isSystem;

  const [prevRole, setPrevRole] = useState(selectedRole);
  const [activePermissions, setActivePermissions] = useState<string[]>(
    selectedRole?.permissions || [],
  );

  const [expandedDeps, setExpandedDeps] = useState<Record<string, boolean>>({});
  const [resolutionTarget, setResolutionTarget] = useState<{
    item: PermissionItem;
    missingEdges: PermissionDependencyEdge[];
    selectedAlternatives: Record<number, string>;
  } | null>(null);

  const [removalConfirmImpacts, setRemovalConfirmImpacts] = useState<
    Array<{
      removedKey: string;
      removedName: string;
      dependents: Array<{
        key: string;
        name: string;
        kind: string;
        reason: string;
      }>;
    }> | null
  >(null);

  if (selectedRole !== prevRole) {
    const roleChanged = selectedRole?.id !== prevRole?.id;
    setPrevRole(selectedRole);
    if (roleChanged || !saveError) {
      setActivePermissions(selectedRole?.permissions || []);
    }
    if (roleChanged) {
      setExpandedDeps({});
      setResolutionTarget(null);
      setRemovalConfirmImpacts(null);
    }
  }

  const catalogPermissions =
    dependencyCatalog && dependencyCatalog.length > 0
      ? dependencyCatalog
      : allPermissions;

  const getBroaderRelationships = React.useCallback(
    (perm: PermissionItem): PermissionRelationship[] => {
      const raw =
        relationshipsByPermission?.[perm.key] ?? perm.relationships ?? [];
      return raw.filter(
        (rel) =>
          rel.category !== "formal_mandatory" &&
          rel.category !== "formal_conditional" &&
          rel.category !== "advisory",
      );
    },
    [relationshipsByPermission],
  );

  const dependencyAnalysis = React.useMemo(() => {
    const perPermission = new Map<
      string,
      {
        missingMandatory: PermissionDependencyEdge[];
        missingConditionalActive: PermissionDependencyEdge[];
        unresolvedConditional: PermissionDependencyEdge[];
        advisory: PermissionDependencyEdge[];
        hasBlocking: boolean;
      }
    >();

    let missingMandatoryCount = 0;
    let missingConditionalActiveCount = 0;
    let unresolvedConditionalCount = 0;
    let advisoryCount = 0;
    const blockingKeys: string[] = [];
    const primaryControlOwnerByTarget = new Map<
      string,
      { sourceKey: string; sourceName: string }
    >();

    for (const perm of catalogPermissions) {
      if (!isKeyInList(perm.key, activePermissions)) {
        continue;
      }
      const deps: PermissionDependencies = perm.dependencies || {
        mandatory: [],
        conditional: [],
        advisory: [],
      };
      const allFormalEdges = [
        ...deps.mandatory,
        ...deps.conditional,
        ...deps.advisory,
      ];
      const broader = getBroaderRelationships(perm);
      for (const edge of [...allFormalEdges, ...broader]) {
        for (const alt of edge.anyOf) {
          if (expandedDeps[perm.key] && !primaryControlOwnerByTarget.has(alt.key)) {
            primaryControlOwnerByTarget.set(alt.key, {
              sourceKey: perm.key,
              sourceName: perm.name,
            });
          }
        }
      }
      if (!perm.dependencies && broader.length === 0) {
        continue;
      }
      const missingMandatory = deps.mandatory.filter(
        (edge) => !isEdgeSatisfied(edge, activePermissions),
      );
      const missingConditionalActive = deps.conditional.filter(
        (edge) =>
          edge.conditionActive === true &&
          !isEdgeSatisfied(edge, activePermissions),
      );
      const unresolvedConditional = deps.conditional.filter(
        (edge) => edge.conditionActive === null,
      );
      const advisory = deps.advisory.filter(
        (edge) => !isEdgeSatisfied(edge, activePermissions),
      );

      const hasBlocking =
        missingMandatory.length > 0 || missingConditionalActive.length > 0;
      if (hasBlocking) blockingKeys.push(perm.key);

      missingMandatoryCount += missingMandatory.length;
      missingConditionalActiveCount += missingConditionalActive.length;
      unresolvedConditionalCount += unresolvedConditional.length;
      advisoryCount += advisory.length;

      perPermission.set(perm.key, {
        missingMandatory,
        missingConditionalActive,
        unresolvedConditional,
        advisory,
        hasBlocking,
      });
    }

    return {
      perPermission,
      primaryControlOwnerByTarget,
      missingMandatoryCount,
      missingConditionalActiveCount,
      unresolvedConditionalCount,
      advisoryCount,
      blockingKeys,
      hasBlocking:
        missingMandatoryCount > 0 || missingConditionalActiveCount > 0,
    };
  }, [catalogPermissions, activePermissions, expandedDeps, getBroaderRelationships]);

  const dialogRef = React.useRef<HTMLDivElement>(null);
  const triggerRef = React.useRef<HTMLElement | null>(null);
  const removalDialogRef = React.useRef<HTMLDivElement>(null);
  const saveTriggerRef = React.useRef<HTMLElement | null>(null);

  const closeResolutionDialog = React.useCallback(() => {
    setResolutionTarget(null);
    requestAnimationFrame(() => {
      if (triggerRef.current && document.contains(triggerRef.current)) {
        triggerRef.current.focus();
      }
      triggerRef.current = null;
    });
  }, []);

  const closeRemovalDialog = React.useCallback(() => {
    setRemovalConfirmImpacts(null);
    requestAnimationFrame(() => {
      if (saveTriggerRef.current && document.contains(saveTriggerRef.current)) {
        saveTriggerRef.current.focus();
      }
      saveTriggerRef.current = null;
    });
  }, []);

  React.useEffect(() => {
    if (!resolutionTarget || !dialogRef.current) return;
    const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
      'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
    );
    if (focusables.length > 0) {
      focusables[0].focus();
    }
  }, [resolutionTarget]);

  React.useEffect(() => {
    if (!removalConfirmImpacts || !removalDialogRef.current) return;
    const focusables = removalDialogRef.current.querySelectorAll<HTMLElement>(
      'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
    );
    if (focusables.length > 0) {
      focusables[0].focus();
    }
  }, [removalConfirmImpacts]);

  if (!selectedRole) {
    return (
      <Card className="border border-border/80 shadow-sm p-8 sm:p-12 text-center bg-card">
        <EmptyState
          icon={ShieldCheck}
          title="No Role Selected"
          description="Select a role profile from the left navigation panel to inspect and configure its capability matrix."
        />
      </Card>
    );
  }

  // Module filter options are backend-authoritative from GET /rbac/modules API
  const availableModules =
    dynamicModules.length > 0
      ? dynamicModules
      : Array.from(
          new Set(allPermissions.map((p) => p.module || "General")),
        ).sort();

  // Group permissions dynamically by module
  const groupedPermissions: Record<string, PermissionItem[]> = {};
  allPermissions.forEach((perm) => {
    const mod = perm.module || "General";
    if (!groupedPermissions[mod]) {
      groupedPermissions[mod] = [];
    }
    groupedPermissions[mod].push(perm);
  });

  const modules = Object.keys(groupedPermissions);

  const serverMissingDeps = extractMissingDependenciesFromError(saveError);
  const hasCacheInvalidationWarning =
    extractCacheInvalidationWarning(saveError);

  const permissionIsSelected = (key: string) =>
    isKeyInList(key, activePermissions);

  const handleToggle = (key: string) => {
    if (!canUpdateRole) return;
    const aliases = resolvePermissionAliases(key as PermissionType);
    const currentlySelected = aliases.some((alias) =>
      activePermissions.includes(alias),
    );
    setActivePermissions((prev) => {
      if (aliases.some((alias) => prev.includes(alias))) {
        return prev.filter(
          (permission) => !aliases.includes(permission as PermissionType),
        );
      }
      return [
        ...prev.filter(
          (permission) => !aliases.includes(permission as PermissionType),
        ),
        key,
      ];
    });
    const perm = catalogPermissions.find((p) => p.key === key) ||
      allPermissions.find((p) => p.key === key);
    const hasFormalDeps =
      !!perm?.dependencies &&
      (perm.dependencies.mandatory.length > 0 ||
        perm.dependencies.conditional.length > 0 ||
        perm.dependencies.advisory.length > 0);
    const hasBroaderRels = perm ? getBroaderRelationships(perm).length > 0 : false;
    if (hasFormalDeps || hasBroaderRels) {
      setExpandedDeps((prev) => ({
        ...prev,
        [key]: !currentlySelected,
      }));
    }
  };

  const handleDialogKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      closeResolutionDialog();
      return;
    }
    if (e.key === "Tab" && dialogRef.current) {
      const focusables = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  };

  const openResolutionDialog = (item: PermissionItem) => {
    triggerRef.current = document.activeElement as HTMLElement | null;
    const analysis = dependencyAnalysis.perPermission.get(item.key);
    const missingEdges = [
      ...(analysis?.missingMandatory || []),
      ...(analysis?.missingConditionalActive || []),
    ];
    const defaults: Record<number, string> = {};
    missingEdges.forEach((edge, idx) => {
      if (edge.anyOf[0]?.key) {
        defaults[idx] = edge.anyOf[0].key;
      }
    });
    setResolutionTarget({
      item,
      missingEdges,
      selectedAlternatives: defaults,
    });
  };

  const confirmResolution = () => {
    if (!resolutionTarget) return;
    const keysToAdd = Object.values(
      resolutionTarget.selectedAlternatives,
    ).filter(Boolean);
    setActivePermissions((prev) => {
      const next = [...prev];
      for (const k of keysToAdd) {
        if (!isKeyInList(k, next)) {
          next.push(k);
        }
      }
      return next;
    });
    closeResolutionDialog();
  };

  const computeRemovalImpacts = () => {
    const previousPerms = selectedRole.permissions || [];
    const removedKeys = previousPerms.filter(
      (prevKey) => !isKeyInList(prevKey, activePermissions),
    );
    if (removedKeys.length === 0) return [];

    const impacts: Array<{
      removedKey: string;
      removedName: string;
      dependents: Array<{
        key: string;
        name: string;
        kind: string;
        reason: string;
      }>;
    }> = [];

    for (const removedKey of removedKeys) {
      const removedItem = catalogPermissions.find((p) => p.key === removedKey);
      const removedName = removedItem?.name || removedKey;
      const dependents: Array<{
        key: string;
        name: string;
        kind: string;
        reason: string;
      }> = [];

      for (const perm of catalogPermissions) {
        if (!isKeyInList(perm.key, activePermissions) || !perm.dependencies) {
          continue;
        }
        const edges = [
          ...perm.dependencies.mandatory.map((e) => ({
            ...e,
            kind: "Mandatory",
          })),
          ...perm.dependencies.conditional.map((e) => ({
            ...e,
            kind:
              e.conditionActive === true
                ? "Conditional (Active)"
                : "Conditional",
          })),
          ...perm.dependencies.advisory.map((e) => ({
            ...e,
            kind: "Advisory",
          })),
        ];
        for (const edge of edges) {
          const referencesRemoved = edge.anyOf.some(
            (ref) =>
              ref.key === removedKey ||
              resolvePermissionAliases(ref.key as PermissionType).includes(
                removedKey as PermissionType,
              ),
          );
          if (
            referencesRemoved &&
            !isEdgeSatisfied(edge, activePermissions)
          ) {
            dependents.push({
              key: perm.key,
              name: perm.name,
              kind: edge.kind,
              reason: edge.reason,
            });
          }
        }
      }

      if (dependents.length > 0) {
        impacts.push({ removedKey, removedName, dependents });
      }
    }

    return impacts;
  };

  const handleSave = (event?: React.MouseEvent<HTMLButtonElement>) => {
    if (!canUpdateRole || !hasChanges) return;
    const impacts = computeRemovalImpacts();
    if (impacts.length > 0) {
      saveTriggerRef.current =
        (event?.currentTarget as HTMLElement | null) ||
        (document.activeElement as HTMLElement | null);
      setRemovalConfirmImpacts(impacts);
      return;
    }
    onSavePermissions(activePermissions);
  };

  const confirmPrerequisiteRemovalSave = () => {
    setRemovalConfirmImpacts(null);
    saveTriggerRef.current = null;
    onSavePermissions(activePermissions);
  };

  const handleRemovalDialogKeyDown = (
    e: React.KeyboardEvent<HTMLDivElement>,
  ) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      closeRemovalDialog();
      return;
    }
    if (e.key === "Tab" && removalDialogRef.current) {
      const focusables = Array.from(
        removalDialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  };

  const hasChanges =
    activePermissions.length !== selectedRole.permissions.length ||
    activePermissions.some(
      (permission) => !selectedRole.permissions.includes(permission),
    );

  const effectiveMeta: PaginationMeta = meta || {
    total: allPermissions.length,
    page: currentPage,
    limit: pageSize,
    totalPages: Math.ceil(allPermissions.length / pageSize) || 1,
  };

  const totalPermissionsCount =
    dependencyCatalog && dependencyCatalog.length > 0
      ? dependencyCatalog.length
      : effectiveMeta.total;

  return (
    <Card className="border border-border/80 shadow-sm overflow-hidden w-full max-w-full">
      <CardHeader className="p-4 sm:p-6 border-b border-border/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-card">
        <div className="min-w-0 space-y-1">
          <CardTitle className="text-base sm:text-lg font-semibold flex flex-wrap items-center gap-2">
            <ShieldCheck size={20} className="text-primary shrink-0" />
            <span className="wrap-break-word">
              {selectedRole.name} Authorization Matrix
            </span>
            <span
              aria-label="Active permissions count"
              className="text-xs font-medium px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 shrink-0"
            >
              {activePermissions.length} / {totalPermissionsCount} active
            </span>
          </CardTitle>
          <CardDescription className="text-xs leading-relaxed">
            {selectedRole.description ||
              `Configure capability flags for ${selectedRole.name}`}
          </CardDescription>
        </div>

        {selectedRole.isSystem ? (
          <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs font-medium text-amber-700 dark:text-amber-300">
            System roles are read-only.
          </div>
        ) : (
          <PermissionGate permission="roles.update">
            <Button
              disabled={
                isSaving ||
                !canUpdateRole ||
                !hasChanges ||
                dependencyAnalysis.hasBlocking ||
                hasCacheInvalidationWarning
              }
              onClick={handleSave}
              className="flex items-center justify-center gap-2 bg-primary hover:bg-primary/95 text-primary-foreground shadow-md shadow-primary/10 rounded-xl cursor-pointer font-semibold text-sm shrink-0 w-full sm:w-auto"
            >
              {isSaving ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  Saving Changes...
                </>
              ) : (
                <>
                  <Save size={16} />
                  Save Permissions
                </>
              )}
            </Button>
          </PermissionGate>
        )}
      </CardHeader>

      {/* Filter and Search Controls Bar */}
      <div className="p-3.5 sm:p-4 border-b border-border/60 bg-muted/10 flex flex-col sm:flex-row items-center gap-3 justify-between">
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground/60" />
          <Input
            placeholder="Search permissions..."
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            className="pl-9 h-9 text-xs"
          />
        </div>

        <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
          <Filter size={14} className="text-muted-foreground shrink-0" />
          <div className="w-full sm:w-48">
            <Select
              value={selectedModule}
              onChange={(e) => onModuleChange(e.target.value)}
              disabled={isLoadingModules}
              className="h-9 text-xs"
            >
              <option value="all">
                {isLoadingModules
                  ? "Loading modules..."
                  : `All Modules (${availableModules.length})`}
              </option>
              {availableModules.map((mod) => (
                <option key={mod} value={mod}>
                  {mod}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </div>

      <div className="mx-4 mt-4 rounded-lg border border-blue-500/20 bg-blue-500/5 p-3 text-xs text-muted-foreground sm:mx-6">
        <div className="flex items-start gap-2">
          <Info size={15} className="mt-0.5 shrink-0 text-blue-600" />
          <p>
            Permissions are assigned independently; supporting lookup access is
            not automatically granted. Some workflows require multiple
            permissions together: completing an appointment with a subscription
            requires both <code>appointments.update_status</code> and{" "}
            <code>subscriptions.redeem</code>. Review each workflow before
            saving. Checkout does not grant payment-recording authority;
            recording a payment requires <code>payments.receive</code>.
          </p>
        </div>
      </div>

      {(dependencyAnalysis.hasBlocking ||
        dependencyAnalysis.unresolvedConditionalCount > 0 ||
        dependencyAnalysis.advisoryCount > 0) && (
        <div
          aria-label="Dependency Summary"
          className={`mx-4 mt-4 rounded-lg border p-3 text-xs sm:mx-6 flex flex-wrap items-center justify-between gap-2 ${
            dependencyAnalysis.hasBlocking
              ? "border-red-500/30 bg-red-500/10 text-red-800 dark:text-red-300"
              : "border-border/60 bg-muted/30 text-muted-foreground"
          }`}
        >
          <div className="flex flex-wrap items-center gap-3">
            {dependencyAnalysis.missingMandatoryCount > 0 && (
              <span className="font-semibold">
                {dependencyAnalysis.missingMandatoryCount} missing mandatory
                requirement(s)
              </span>
            )}
            {dependencyAnalysis.missingConditionalActiveCount > 0 && (
              <span className="font-semibold">
                {dependencyAnalysis.missingConditionalActiveCount} unsatisfied
                active conditional requirement(s)
              </span>
            )}
            {dependencyAnalysis.unresolvedConditionalCount > 0 && (
              <span>
                {dependencyAnalysis.unresolvedConditionalCount} unresolved
                conditional (non-blocking)
              </span>
            )}
            {dependencyAnalysis.advisoryCount > 0 && (
              <span>
                {dependencyAnalysis.advisoryCount} advisory recommendation(s)
              </span>
            )}
          </div>
          {dependencyAnalysis.blockingKeys.length > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                const firstKey = dependencyAnalysis.blockingKeys[0];
                const firstItem =
                  catalogPermissions.find((p) => p.key === firstKey) ||
                  allPermissions.find((p) => p.key === firstKey);
                if (firstItem) {
                  setExpandedDeps((prev) => ({ ...prev, [firstKey]: true }));
                  openResolutionDialog(firstItem);
                }
              }}
            >
              Review missing permissions
            </Button>
          )}
        </div>
      )}

      {hasCacheInvalidationWarning && (
        <div
          role="alert"
          className="mx-4 mt-4 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300 sm:mx-6"
        >
          <p className="font-semibold">
            Permissions saved, but authorization cache refresh failed (503
            CACHE_INVALIDATION_FAILED)
          </p>
          <p className="mt-1">
            The database was updated. Do not retry saving; refresh the page or
            contact support if permissions appear stale.
          </p>
        </div>
      )}

      {serverMissingDeps.length > 0 && (
        <div
          role="alert"
          className="mx-4 mt-4 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-300 sm:mx-6"
        >
          <p className="font-semibold">
            Cannot save role: missing required prerequisite permissions (422
            MISSING_REQUIRED_PERMISSIONS)
          </p>
          <ul className="mt-1 list-disc pl-4 space-y-0.5">
            {serverMissingDeps.map((dep, idx) => (
              <li key={`${dep.parentKey}-${idx}`}>
                <code>{dep.parentKey}</code> requires{" "}
                <code>{dep.anyOf.join(" OR ")}</code> — {dep.reason}
              </li>
            ))}
          </ul>
        </div>
      )}

      <CardContent className="p-0 w-full max-w-full overflow-x-hidden">
        {isLoadingPermissions ? (
          <div className="p-5 sm:p-6 space-y-6 animate-pulse">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="h-4 w-32 bg-muted rounded-md" />
                <div className="h-4 w-16 bg-muted/60 rounded-md" />
              </div>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,260px),1fr))] gap-3">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-20 bg-muted/40 rounded-xl border border-border/40"
                  />
                ))}
              </div>
            </div>
            <div className="space-y-3 pt-4 border-t border-border/40">
              <div className="flex items-center justify-between">
                <div className="h-4 w-28 bg-muted rounded-md" />
                <div className="h-4 w-16 bg-muted/60 rounded-md" />
              </div>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,260px),1fr))] gap-3">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-20 bg-muted/40 rounded-xl border border-border/40"
                  />
                ))}
              </div>
            </div>
          </div>
        ) : isErrorPermissions ? (
          <div className="p-8">
            <ErrorState
              title="Failed to Load Permissions"
              description="An error occurred while fetching canonical permissions data."
              retryAction={
                onRetryPermissions
                  ? { label: "Retry", onClick: onRetryPermissions }
                  : undefined
              }
            />
          </div>
        ) : allPermissions.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <Info size={32} className="text-muted-foreground mx-auto" />
            <p className="text-sm font-semibold text-foreground">
              No Permissions Found
            </p>
            <p className="text-xs text-muted-foreground max-w-xs mx-auto">
              No permission records match your search or filter parameters.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-border/60">
            {modules.map((moduleName) => {
              const moduleItems = groupedPermissions[moduleName];
              return (
                <div key={moduleName} className="p-4 sm:p-6 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-muted-foreground/80 flex items-center gap-2 min-w-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-primary/70 shrink-0" />
                      <span className="truncate">{moduleName} Panel</span>
                    </h3>
                    <span className="text-[11px] font-medium text-muted-foreground bg-muted/40 px-2 py-0.5 rounded-md border border-border/50 shrink-0">
                      {
                        moduleItems.filter((i) => permissionIsSelected(i.key))
                          .length
                      }{" "}
                      / {moduleItems.length} active
                    </span>
                  </div>

                  {/* Auto-fit Responsive Cards Grid */}
                  <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,260px),1fr))] gap-3 w-full max-w-full">
                    {moduleItems.map((item) => {
                      const isChecked = permissionIsSelected(item.key);
                      return (
                        <div
                          key={item.key}
                          onClick={() => handleToggle(item.key)}
                          className={`group flex items-start gap-3 p-3 sm:p-3.5 rounded-xl border text-left transition-all duration-150 w-full min-w-0 max-w-full overflow-hidden ${
                            isChecked
                              ? "bg-primary/4 border-primary/30 text-foreground shadow-2xs"
                              : "bg-card border-border/80 hover:border-border hover:bg-muted/30 text-muted-foreground"
                          } ${canUpdateRole ? "cursor-pointer" : "cursor-not-allowed opacity-80"}`}
                        >
                          <div className="mt-0.5 shrink-0 flex items-center justify-center">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              readOnly
                              disabled={!canUpdateRole || isSaving}
                              aria-label={item.name}
                              className="w-4 h-4 rounded border-gray-300 text-primary focus:ring-primary cursor-pointer shrink-0"
                            />
                          </div>

                          <div className="min-w-0 flex-1 space-y-1 overflow-hidden">
                            <div className="flex items-center justify-between gap-1.5 min-w-0">
                              <p className="text-xs font-semibold leading-tight text-foreground truncate">
                                {item.name}
                              </p>
                              {isChecked && (
                                <Check className="h-3.5 w-3.5 text-primary shrink-0" />
                              )}
                            </div>

                            <div>
                              <span className="text-[10px] font-mono text-muted-foreground/90 bg-muted/50 px-1.5 py-0.5 rounded border border-border/40 inline-block max-w-full truncate">
                                {item.key}
                              </span>
                            </div>

                            {item.description && (
                              <p className="text-[11px] text-muted-foreground/80 leading-normal pt-0.5 line-clamp-2 wrap-break-word">
                                {item.description}
                              </p>
                            )}

                            {item.isCanonical === false && (
                              <div className="pt-1 space-y-0.5">
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20 inline-block">
                                  Unclassified (DB-only)
                                </span>
                                <p className="text-[10px] text-muted-foreground leading-tight">
                                  Non-canonical DB-only permission; no
                                  registered dependency metadata.
                                </p>
                              </div>
                            )}

                            {(() => {
                              const broaderRels = getBroaderRelationships(item);
                              const itemDeps = item.dependencies || {
                                mandatory: [],
                                conditional: [],
                                advisory: [],
                              };
                              const hasFormalDeps =
                                itemDeps.mandatory.length > 0 ||
                                itemDeps.conditional.length > 0 ||
                                itemDeps.advisory.length > 0;
                              if (!hasFormalDeps && broaderRels.length === 0) {
                                return null;
                              }
                              return (
                              <div className="pt-1 space-y-1">
                                <div className="flex flex-wrap items-center gap-1">
                                  {dependencyAnalysis.perPermission.get(
                                    item.key,
                                  )?.hasBlocking && (
                                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-red-500/10 text-red-700 dark:text-red-300 border border-red-500/20">
                                      Missing prerequisites
                                    </span>
                                  )}
                                  {itemDeps.mandatory.length > 0 &&
                                    !dependencyAnalysis.perPermission.get(
                                      item.key,
                                    )?.hasBlocking && (
                                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-red-500/10 text-red-700 dark:text-red-300 border border-red-500/20">
                                        Mandatory
                                      </span>
                                    )}
                                  {itemDeps.conditional.some(
                                    (c) => c.conditionActive === true,
                                  ) && (
                                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20">
                                      Conditional (Active)
                                    </span>
                                  )}
                                  {itemDeps.conditional.some(
                                    (c) => c.conditionActive === null,
                                  ) && (
                                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-500/10 text-slate-600 dark:text-slate-300 border border-slate-500/20">
                                      Conditional (Unresolved)
                                    </span>
                                  )}
                                  {itemDeps.conditional.some(
                                    (c) => c.conditionActive === false,
                                  ) && (
                                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-500/10 text-slate-600 dark:text-slate-300 border border-slate-500/20">
                                      Conditional (Inactive)
                                    </span>
                                  )}
                                  {itemDeps.advisory.length > 0 && (
                                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-500/20">
                                      Advisory
                                    </span>
                                  )}
                                  {broaderRels.length > 0 && (
                                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-500/20">
                                      Related ({broaderRels.length})
                                    </span>
                                  )}
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setExpandedDeps((prev) => ({
                                        ...prev,
                                        [item.key]: !prev[item.key],
                                      }));
                                    }}
                                    aria-expanded={!!expandedDeps[item.key]}
                                    className="text-[10px] underline text-primary ml-auto cursor-pointer"
                                  >
                                    {hasFormalDeps
                                      ? expandedDeps[item.key]
                                        ? "Hide requirements"
                                        : "Review requirements"
                                      : expandedDeps[item.key]
                                        ? "Hide relationships"
                                        : "Explore relationships"}
                                  </button>
                                </div>
                                {expandedDeps[item.key] && (
                                  <div
                                    className="mt-1.5 space-y-2.5 rounded border border-border/60 bg-muted/20 p-2.5 max-h-96 overflow-y-auto"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    {[
                                      ...itemDeps.mandatory.map(
                                        (e) => ({ ...e, kind: "Mandatory" }),
                                      ),
                                      ...itemDeps.conditional.map(
                                        (e) => ({
                                          ...e,
                                          kind:
                                            e.conditionActive === null
                                              ? "Conditional (Unresolved)"
                                              : e.conditionActive === true
                                                ? "Conditional (Active)"
                                                : "Conditional (Inactive)",
                                        }),
                                      ),
                                      ...itemDeps.advisory.map(
                                        (e) => ({ ...e, kind: "Advisory" }),
                                      ),
                                    ].map((edge, idx) => {
                                      const isAnyOf = edge.anyOf.length > 1;
                                      const edgeSatisfied = edge.anyOf.some(
                                        (a) => permissionIsSelected(a.key),
                                      );
                                      const workflowLabel =
                                        formatWorkflowLabel(
                                          edge.conditionId,
                                          item.module,
                                        );
                                      const isEndpointScoped =
                                        Boolean(edge.conditionId) ||
                                        edge.kind === "Advisory";
                                      return (
                                        <div
                                          key={idx}
                                          className="space-y-1 text-[11px] leading-snug"
                                        >
                                          <div className="flex flex-wrap items-center gap-1.5">
                                            <span className="font-semibold text-foreground">
                                              {edge.kind}
                                            </span>
                                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-500/20">
                                              Workflow: {workflowLabel}
                                            </span>
                                            {isEndpointScoped && (
                                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground border border-border/50">
                                                Endpoint/workflow-scoped (informational)
                                              </span>
                                            )}
                                            {isAnyOf && (
                                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
                                                Choose one
                                              </span>
                                            )}
                                            {edgeSatisfied && (
                                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                                                Satisfied
                                              </span>
                                            )}
                                          </div>
                                          <p className="text-[10px] text-muted-foreground">
                                            {edge.reason}
                                            {edge.unavailableImpact
                                              ? ` (${edge.unavailableImpact})`
                                              : ""}
                                            {edge.kind ===
                                            "Conditional (Unresolved)"
                                              ? " Condition status could not be evaluated; non-blocking."
                                              : ""}
                                          </p>
                                          <div className="space-y-1 pt-0.5">
                                            {edge.anyOf.map((alt) => {
                                              const altModule =
                                                resolveTargetModule(
                                                  alt,
                                                  catalogPermissions,
                                                );
                                              const altSelected =
                                                permissionIsSelected(alt.key);
                                              const isCrossModule =
                                                !!altModule &&
                                                altModule !== item.module;
                                              const isSelfTarget = alt.key === item.key;
                                              const controlOwner =
                                                dependencyAnalysis.primaryControlOwnerByTarget.get(
                                                  alt.key,
                                                );
                                              const isPrimaryOwner =
                                                !isSelfTarget &&
                                                (!controlOwner ||
                                                  controlOwner.sourceKey ===
                                                    item.key);
                                              if (!isPrimaryOwner) {
                                                return (
                                                  <div
                                                    key={alt.key}
                                                    className="flex flex-wrap items-center gap-2 rounded px-1.5 py-1 bg-muted/30 text-[11px]"
                                                  >
                                                    <span className="font-medium text-foreground">
                                                      {alt.name}
                                                    </span>
                                                    {altModule && (
                                                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-500/10 text-slate-600 dark:text-slate-300">
                                                        {isCrossModule
                                                          ? `Module: ${altModule}`
                                                          : altModule}
                                                      </span>
                                                    )}
                                                    <span className="text-[10px] text-muted-foreground">
                                                      {altSelected
                                                        ? "Selected"
                                                        : "Not selected"}{" "}
                                                      ·{" "}
                                                      {isSelfTarget
                                                        ? "Current permission"
                                                        : `Shared control in ${controlOwner?.sourceName}`}
                                                    </span>
                                                  </div>
                                                );
                                              }
                                              return (
                                                <label
                                                  key={alt.key}
                                                  className="flex items-center gap-2 rounded px-1.5 py-1 hover:bg-muted/40 cursor-pointer"
                                                >
                                                  <input
                                                    type="checkbox"
                                                    checked={altSelected}
                                                    disabled={!canUpdateRole}
                                                    onChange={() =>
                                                      handleToggle(alt.key)
                                                    }
                                                    aria-label={`Select ${alt.name} for ${item.name}`}
                                                    className="h-3.5 w-3.5 rounded border-input accent-primary"
                                                  />
                                                  <span className="text-[11px] font-medium text-foreground">
                                                    {alt.name}
                                                  </span>
                                                  {altModule && (
                                                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-500/10 text-slate-600 dark:text-slate-300">
                                                      {isCrossModule
                                                        ? `Module: ${altModule}`
                                                        : altModule}
                                                    </span>
                                                  )}
                                                </label>
                                              );
                                            })}
                                          </div>
                                        </div>
                                      );
                                    })}
                                    {broaderRels.length > 0 && (
                                      <div className="space-y-2 pt-1.5 border-t border-border/50">
                                        <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                                          Cross-Module & Workflow Relationships (Non-blocking)
                                        </p>
                                        {broaderRels.map((rel, rIdx) => {
                                          const isOr =
                                            rel.semantics === "OR" ||
                                            rel.anyOf.length > 1;
                                          const isAnd = rel.semantics === "AND";
                                          return (
                                            <div
                                              key={`rel-${rIdx}`}
                                              className="space-y-1 rounded border border-border/40 bg-background/60 p-2 text-[11px] leading-snug"
                                            >
                                              <div className="flex flex-wrap items-center gap-1.5">
                                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-500/20">
                                                  {rel.relationshipLabel}
                                                </span>
                                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground border border-border/50">
                                                  Informational (Non-blocking)
                                                </span>
                                                {isOr && (
                                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-500/10 text-slate-700 dark:text-slate-300">
                                                    OR alternative (anyOf)
                                                  </span>
                                                )}
                                                {isAnd && (
                                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-700 dark:text-amber-300">
                                                    Endpoint AND requirement
                                                  </span>
                                                )}
                                                {rel.status ===
                                                  "pending_product_decision" && (
                                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20">
                                                    Pending Product Decision
                                                  </span>
                                                )}
                                              </div>
                                              <p className="text-[10px] text-muted-foreground">
                                                {rel.reason}
                                                {rel.condition
                                                  ? ` Condition: ${rel.condition}.`
                                                  : ""}
                                              </p>
                                              <p className="text-[9px] font-mono text-muted-foreground/80">
                                                Source: {rel.evidence}
                                              </p>
                                              <div className="space-y-1 pt-0.5">
                                                {rel.anyOf.map((alt) => {
                                                  const altModule =
                                                    alt.module ||
                                                    resolveTargetModule(
                                                      alt,
                                                      catalogPermissions,
                                                    );
                                                  const altSelected =
                                                    permissionIsSelected(
                                                      alt.key,
                                                    );
                                                  const isCrossModule =
                                                    !!altModule &&
                                                    altModule !== item.module;
                                                  const isSelfTarget =
                                                    alt.key === item.key;
                                                  const controlOwner =
                                                    dependencyAnalysis.primaryControlOwnerByTarget.get(
                                                      alt.key,
                                                    );
                                                  const isPrimaryOwner =
                                                    !isSelfTarget &&
                                                    (!controlOwner ||
                                                      controlOwner.sourceKey ===
                                                        item.key);
                                                  if (!isPrimaryOwner) {
                                                    return (
                                                      <div
                                                        key={alt.key}
                                                        className="flex flex-wrap items-center gap-2 rounded px-1.5 py-1 bg-muted/30 text-[11px]"
                                                      >
                                                        <span className="font-medium text-foreground">
                                                          {alt.name}
                                                        </span>
                                                        <span className="text-[10px] font-mono text-muted-foreground">
                                                          {alt.key}
                                                        </span>
                                                        {altModule && (
                                                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-500/10 text-slate-600 dark:text-slate-300">
                                                            {isCrossModule
                                                              ? `Module: ${altModule}`
                                                              : altModule}
                                                          </span>
                                                        )}
                                                        <span className="text-[10px] text-muted-foreground">
                                                          {altSelected
                                                            ? "Selected"
                                                            : "Not selected"}{" "}
                                                          ·{" "}
                                                          {isSelfTarget
                                                            ? "Current permission"
                                                            : `Shared control in ${controlOwner?.sourceName}`}
                                                        </span>
                                                      </div>
                                                    );
                                                  }
                                                  return (
                                                    <label
                                                      key={alt.key}
                                                      className="flex flex-wrap items-center gap-2 rounded px-1.5 py-1 hover:bg-muted/40 cursor-pointer"
                                                    >
                                                      <input
                                                        type="checkbox"
                                                        checked={altSelected}
                                                        disabled={
                                                          !canUpdateRole
                                                        }
                                                        onChange={() =>
                                                          handleToggle(alt.key)
                                                        }
                                                        aria-label={`Select ${alt.name} for ${item.name}`}
                                                        className="h-3.5 w-3.5 rounded border-input accent-primary"
                                                      />
                                                      <span className="text-[11px] font-medium text-foreground">
                                                        {alt.name}
                                                      </span>
                                                      <span className="text-[10px] font-mono text-muted-foreground">
                                                        {alt.key}
                                                      </span>
                                                      {altModule && (
                                                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-500/10 text-slate-600 dark:text-slate-300">
                                                          {isCrossModule
                                                            ? `Module: ${altModule}`
                                                            : altModule}
                                                        </span>
                                                      )}
                                                      <span className="text-[10px] text-muted-foreground ml-auto">
                                                        {altSelected
                                                          ? "Selected"
                                                          : "Not selected"}
                                                      </span>
                                                    </label>
                                                  );
                                                })}
                                              </div>
                                            </div>
                                          );
                                        })}
                                      </div>
                                    )}
                                    {dependencyAnalysis.perPermission.get(
                                      item.key,
                                    )?.hasBlocking && (
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        className="h-6 text-[10px] mt-1"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          openResolutionDialog(item);
                                        }}
                                      >
                                        Review missing permissions
                                      </Button>
                                    )}
                                  </div>
                                )}
                              </div>
                              );
                            })()}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Footer Pagination Bar */}
        <div className="p-4 border-t border-border/80 bg-card overflow-x-auto">
          <Pagination
            currentPage={effectiveMeta.page}
            totalPages={effectiveMeta.totalPages}
            totalItems={effectiveMeta.total}
            pageSize={effectiveMeta.limit}
            onPageChange={onPageChange}
            onPageSizeChange={onPageSizeChange}
            pageSizeOptions={[10, 25, 50, 100]}
            itemLabel="permissions"
          />
        </div>
      </CardContent>

      {resolutionTarget && (
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="resolve-deps-title"
          aria-describedby="resolve-deps-desc"
          onKeyDown={handleDialogKeyDown}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-md rounded-xl border bg-card p-5 shadow-lg space-y-4">
            <h4
              id="resolve-deps-title"
              className="text-sm font-bold text-foreground"
            >
              Resolve Missing Permissions for {resolutionTarget.item.name}
            </h4>
            <p id="resolve-deps-desc" className="text-xs text-muted-foreground">
              The following prerequisite(s) are required. Select an option and
              confirm to add them:
            </p>
            <div className="space-y-3">
              {resolutionTarget.missingEdges.map((edge, idx) => (
                <div
                  key={idx}
                  className="rounded-lg border p-2.5 text-xs space-y-1.5"
                >
                  <p className="text-muted-foreground">{edge.reason}</p>
                  {edge.anyOf.map((ref) => (
                    <label
                      key={ref.key}
                      className="flex items-center gap-2 cursor-pointer"
                    >
                      <input
                        type="radio"
                        name={`resolve-prereq-${idx}`}
                        checked={
                          resolutionTarget.selectedAlternatives[idx] === ref.key
                        }
                        onChange={() =>
                          setResolutionTarget((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  selectedAlternatives: {
                                    ...prev.selectedAlternatives,
                                    [idx]: ref.key,
                                  },
                                }
                              : null,
                          )
                        }
                      />
                      <span className="font-medium">{ref.name}</span>
                      <span className="font-mono text-muted-foreground">
                        ({ref.key})
                      </span>
                    </label>
                  ))}
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={closeResolutionDialog}
              >
                Cancel
              </Button>
              <Button size="sm" onClick={confirmResolution}>
                Add required permissions
              </Button>
            </div>
          </div>
        </div>
      )}

      {removalConfirmImpacts && (
        <div
          ref={removalDialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-removal-title"
          aria-describedby="confirm-removal-desc"
          onKeyDown={handleRemovalDialogKeyDown}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-md rounded-xl border bg-card p-5 shadow-lg space-y-4">
            <h4
              id="confirm-removal-title"
              className="text-sm font-bold text-foreground"
            >
              Confirm Prerequisite Removal
            </h4>
            <p
              id="confirm-removal-desc"
              className="text-xs text-muted-foreground"
            >
              You removed previously saved prerequisite permission(s) while
              dependent permissions remain selected. Review the workflow impact
              before saving:
            </p>
            <div className="space-y-2.5 max-h-60 overflow-y-auto">
              {removalConfirmImpacts.map((impact) => (
                <div
                  key={impact.removedKey}
                  className="rounded-lg border p-2.5 text-xs space-y-1.5"
                >
                  <p className="font-semibold text-foreground">
                    Removing {impact.removedName}{" "}
                    <span className="font-mono text-muted-foreground">
                      ({impact.removedKey})
                    </span>
                  </p>
                  <ul className="list-disc pl-4 space-y-1 text-muted-foreground">
                    {impact.dependents.map((dep, idx) => (
                      <li key={`${dep.key}-${idx}`}>
                        <span className="font-medium text-foreground">
                          {dep.name}
                        </span>{" "}
                        ({dep.kind}): {dep.reason}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={closeRemovalDialog}>
                Cancel
              </Button>
              <Button size="sm" onClick={confirmPrerequisiteRemovalSave}>
                Confirm and save
              </Button>
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}
