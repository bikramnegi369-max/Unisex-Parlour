"use client";

import React, { useState } from "react";
import { useDebounce } from "@/hooks/useDebounce";
import { toast } from "sonner";
import { ShieldCheck, ShieldAlert, Trash2, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import RolesListHeader from "@/features/roles/components/RolesListHeader";
import CreateRoleDialog from "@/features/roles/components/CreateRoleDialog";
import RoleDeleteDialog from "@/features/roles/components/RoleDeleteDialog";
import RoleMatrixTable from "@/features/roles/components/RoleMatrixTable";
import PermissionGate from "@/components/layout/PermissionGate";
import { ErrorState } from "@/components/ui/error-state";
import { EmptyState } from "@/components/ui/empty-state";

import {
  useRoles,
  usePermissions,
  usePermissionModules,
  usePermissionRelationshipCatalog,
  useUpdateRolePermissions,
} from "@/features/roles/hooks/useRoles";
import type { Role } from "@/features/roles/types/roles.types";

export default function RolesPage() {
  const {
    data: roles = [],
    isLoading: isLoadingRoles,
    isError: isErrorRoles,
    refetch: refetchRoles,
  } = useRoles();
  const { data: serverModules = [], isLoading: isLoadingModules } =
    usePermissionModules();
  const { data: relationshipCatalog } = usePermissionRelationshipCatalog();

  // Pagination & Filtering State for Permissions
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [searchQuery, setSearchQuery] = useState("");
  const debouncedSearchQuery = useDebounce(searchQuery, 300);
  const [selectedModule, setSelectedModule] = useState("all");

  const {
    data: permissionsResult,
    isLoading: isLoadingPermissions,
    isRefetching: isRefetchingPermissions,
    isError: isErrorPermissions,
    refetch: refetchPermissions,
  } = usePermissions({
    page: currentPage,
    limit: pageSize,
    search: debouncedSearchQuery || undefined,
    module: selectedModule !== "all" ? selectedModule : undefined,
  });

  const {
    mutate: updatePermissions,
    isPending: isSavingPermissions,
    error: savePermissionsError,
    reset: resetSavePermissionsError,
  } = useUpdateRolePermissions();

  const [selectedRoleId, setSelectedRoleId] = useState<string | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [roleToDelete, setRoleToDelete] = useState<Role | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);

  const handleSync = async () => {
    setIsSyncing(true);
    try {
      await Promise.all([refetchRoles(), refetchPermissions()]);
      toast.success("Roles & permissions synchronized successfully.");
    } catch {
      toast.error("Failed to synchronize roles & permissions.");
    } finally {
      setIsSyncing(false);
    }
  };

  // Selected role derives naturally from state or falls back to first role
  const selectedRole =
    roles.find((r: Role) => r.id === selectedRoleId) || roles[0] || null;

  const permissionsList = permissionsResult?.data || [];
  const permissionsMeta = permissionsResult?.meta;

  const handleSavePermissions = (updatedPermissions: string[]) => {
    if (!selectedRole) return;
    updatePermissions(
      {
        id: selectedRole.id,
        payload: { permissions: updatedPermissions },
      },
      {
        onSuccess: () => {
          toast.success(
            `Permissions updated successfully for ${selectedRole.name}.`,
          );
        },
        onError: (err: unknown) => {
          const msg =
            (err as { response?: { data?: { message?: string } } }).response
              ?.data?.message || "Failed to update role permissions.";
          toast.error(msg);
        },
      },
    );
  };

  const handleDeleteClick = (role: Role, e: React.MouseEvent) => {
    e.stopPropagation();
    setRoleToDelete(role);
    setIsDeleteOpen(true);
  };

  const handleAfterDelete = () => {
    setRoleToDelete(null);
    if (roles.length > 1) {
      const remaining = roles.filter((r: Role) => r.id !== roleToDelete?.id);
      if (remaining.length > 0) {
        setSelectedRoleId(remaining[0].id);
      }
    } else {
      setSelectedRoleId(null);
    }
  };

  // Shimmer Skeleton Loading State for Roles Page
  if (isLoadingRoles) {
    return (
      <div className="space-y-6 w-full max-w-full overflow-hidden animate-pulse">
        {/* Header Shimmer */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="h-7 w-48 bg-muted rounded-lg" />
            <div className="h-4 w-96 bg-muted/60 rounded-md" />
          </div>
          <div className="h-10 w-40 bg-muted rounded-xl" />
        </div>

        {/* 2-Column Grid Shimmer */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start w-full min-w-0">
          {/* Left Navigation Roles List Shimmer */}
          <div className="lg:col-span-3 space-y-2 w-full min-w-0">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="h-12 bg-muted/50 rounded-xl border border-border/40"
              />
            ))}
          </div>

          {/* Right Matrix Table Shimmer */}
          <div className="lg:col-span-9 w-full min-w-0">
            <div className="border border-border/80 rounded-2xl bg-card overflow-hidden p-6 space-y-6">
              <div className="flex items-center justify-between pb-4 border-b border-border/60">
                <div className="space-y-2">
                  <div className="h-6 w-64 bg-muted rounded-md" />
                  <div className="h-4 w-80 bg-muted/60 rounded-md" />
                </div>
                <div className="h-10 w-36 bg-muted rounded-xl" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-20 bg-muted/40 rounded-xl border border-border/40"
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (isErrorRoles) {
    return (
      <ErrorState
        title="Failed to Load Roles"
        description="An error occurred while fetching role permissions configuration."
        retryAction={{
          label: "Try Again",
          onClick: () => refetchRoles(),
        }}
      />
    );
  }

  if (roles.length === 0) {
    return (
      <div className="space-y-6 w-full max-w-full overflow-hidden">
        <RolesListHeader
          onCreateRoleClick={() => setIsCreateOpen(true)}
          isSyncing={isSyncing}
          onSync={handleSync}
        />

        <Card className="border border-border/80 shadow-sm p-8 sm:p-12 text-center bg-card">
          <EmptyState
            icon={ShieldAlert}
            title="No Roles Configured"
            description="Your organization has no active security roles. Create your first custom role to manage staff authorization and capability bounds."
            action={{
              label: "Create Custom Role",
              onClick: () => setIsCreateOpen(true),
              icon: Plus,
            }}
          />
        </Card>

        {/* Create Custom Role Dialog */}
        <CreateRoleDialog
          isOpen={isCreateOpen}
          onClose={() => setIsCreateOpen(false)}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6 w-full max-w-full overflow-hidden">
      <RolesListHeader
        onCreateRoleClick={() => setIsCreateOpen(true)}
        isSyncing={isSyncing}
        onSync={handleSync}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start w-full min-w-0">
        {/* Left Side: Roles List Navigation */}
        <div className="lg:col-span-3 space-y-2 w-full min-w-0">
          {roles.map((role: Role) => {
            const isSelected = selectedRole?.id === role.id;
            return (
              <div
                key={role.id}
                onClick={() => {
                  resetSavePermissionsError();
                  setSelectedRoleId(role.id);
                }}
                className={cn(
                  "w-full text-left px-4 py-3 rounded-xl text-sm font-medium transition-all cursor-pointer flex items-center justify-between border group",
                  isSelected
                    ? "bg-primary/5 text-primary border-primary/20 shadow-sm"
                    : "bg-card text-muted-foreground border-border hover:bg-muted/50 hover:text-foreground",
                )}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <ShieldCheck
                    size={16}
                    className={cn(
                      "shrink-0",
                      isSelected ? "text-primary" : "text-muted-foreground",
                    )}
                  />
                  <span className="wrap-break-word leading-snug">
                    {role.name}
                  </span>
                  <span className="text-[11px] font-medium px-1.5 py-0.5 rounded-md bg-muted text-muted-foreground shrink-0">
                    {role.permissions?.length ?? 0}
                  </span>
                </div>

                {!role.isSystem && (
                  <PermissionGate permission="roles.delete">
                    <button
                      type="button"
                      onClick={(e) => handleDeleteClick(role, e)}
                      title="Delete Role"
                      aria-label={`Delete ${role.name} role`}
                      className="p-1.5 rounded-lg shrink-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive focus:opacity-100 focus:outline-none focus:ring-2 focus:ring-destructive/40 transition-colors opacity-80 sm:opacity-0 group-hover:opacity-100 cursor-pointer"
                    >
                      <Trash2 size={15} />
                    </button>
                  </PermissionGate>
                )}
              </div>
            );
          })}
        </div>

        {/* Right Side: Matrix Configurations */}
        <div className="lg:col-span-9 w-full min-w-0">
          <RoleMatrixTable
            selectedRole={selectedRole}
            allPermissions={permissionsList}
            dependencyCatalog={
              relationshipCatalog?.permissionsIndex
                ? Object.values(relationshipCatalog.permissionsIndex)
                : undefined
            }
            relationshipsByPermission={
              relationshipCatalog?.relationshipsByPermission
            }
            dynamicModules={serverModules}
            meta={permissionsMeta}
            currentPage={currentPage}
            pageSize={pageSize}
            onPageChange={(page) => setCurrentPage(page)}
            onPageSizeChange={(limit) => {
              setPageSize(limit);
              setCurrentPage(1);
            }}
            searchQuery={searchQuery}
            onSearchChange={(q) => {
              setSearchQuery(q);
              setCurrentPage(1);
            }}
            selectedModule={selectedModule}
            onModuleChange={(m) => {
              setSelectedModule(m);
              setCurrentPage(1);
            }}
            onSavePermissions={handleSavePermissions}
            isSaving={isSavingPermissions}
            saveError={savePermissionsError}
            isLoadingPermissions={
              isLoadingPermissions || isRefetchingPermissions || isSyncing
            }
            isErrorPermissions={isErrorPermissions}
            onRetryPermissions={() => refetchPermissions()}
            isLoadingModules={isLoadingModules}
          />
        </div>
      </div>

      {/* Create Custom Role Dialog */}
      <CreateRoleDialog
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
      />

      {/* Delete Role Dialog */}
      <RoleDeleteDialog
        isOpen={isDeleteOpen}
        onClose={() => {
          setIsDeleteOpen(false);
          setRoleToDelete(null);
        }}
        roleId={roleToDelete?.id || null}
        roleName={roleToDelete?.name || ""}
        onSuccess={handleAfterDelete}
      />
    </div>
  );
}
