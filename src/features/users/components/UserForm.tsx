import React, { useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useBranches } from "@/features/branches/hooks/useBranches";
import { useEmployees } from "@/features/employees/hooks/useEmployees";
import type { Employee } from "@/features/employees/types/employee.types";
import { useRoles } from "../hooks/useRoles";
import { useAssignableRoles } from "../hooks/useAssignableRoles";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { hasPermission } from "@/lib/permissions";
import { createUserSchema, updateUserSchema } from "../schemas/users.schema";
import type { CreateUserPayload, UserBranchAccess, UserResponseDTO, UserRole } from "../types/users.types";
import type { Role } from "@/features/roles/types/roles.types";
import type { Branch } from "@/types/branch";

interface UserFormProps {
  initialUser?: UserResponseDTO;
  onSubmit: (data: CreateUserPayload & { staffId?: string }) => void;
  isSubmitting: boolean;
  onCancel: () => void;
}

export default function UserForm({
  initialUser,
  onSubmit,
  isSubmitting,
  onCancel,
}: UserFormProps) {
  const isEditMode = Boolean(initialUser);
  const { data: roles = [], isLoading: isLoadingRoleCatalogue } = useRoles();
  const { user: currentUser } = useAuth();
  const hasRoleView = hasPermission(currentUser, "roles.view");
  const { data: assignableRoles = [], isLoading: isLoadingAssignableRoles } =
    useAssignableRoles(true, isEditMode ? "users.update" : "users.create");
  const selectableRoles = assignableRoles;
  const isLoadingRoles =
    isLoadingAssignableRoles || (hasRoleView && isLoadingRoleCatalogue);
  const { branches = [], isLoading: isLoadingBranches } = useBranches();
  const [selectedStaffId, setSelectedStaffId] = useState<string>("");
  const { data: employeesData } = useEmployees(
    { status: "active", limit: 100 },
    { enabled: !isEditMode },
  );
  const unlinkedStaff = useMemo(
    () => (employeesData?.data ?? []).filter((emp: Employee) => !emp.userId),
    [employeesData?.data],
  );

  // If editing self, block hasOrgWideAccess changes
  const isSelfEdit = currentUser?.id === initialUser?.id;

  const initialRoleId = useMemo(() => {
    if (!initialUser) return "";
    return typeof initialUser.role === "object" && initialUser.role !== null
      ? initialUser.role.id
      : roles.find((r: Role) => r.name === initialUser.role)?.id || "";
  }, [initialUser, roles]);

  const initialRoleName =
    typeof initialUser?.role === "object" && initialUser.role !== null
      ? initialUser.role.name
      : initialUser?.role || "";

  const defaultValues = useMemo(() => {
    if (!initialUser) {
      return {
        name: "",
        email: "",
        phone: "",
        roleId: "",
        branchAccess: [],
        hasOrgWideAccess: false,
      };
    }

    const selectedBranches = (initialUser.branchAccess || []).map(
      (b: UserBranchAccess) => b.branchId,
    );

    return {
      name: initialUser.name || "",
      email: initialUser.email || "",
      phone: initialUser.phone || "",
      roleId: initialRoleId,
      branchAccess: selectedBranches,
      hasOrgWideAccess: !!initialUser.hasOrgWideAccess,
    };
  }, [initialUser, initialRoleId]);

  const activeSchema = isEditMode ? updateUserSchema : createUserSchema;

  type FormDataType = {
    name: string;
    email: string;
    phone: string;
    roleId: string;
    branchAccess: string[];
    hasOrgWideAccess: boolean;
  };

  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors },
  } = useForm<FormDataType>({
    resolver: zodResolver(activeSchema) as unknown as import("react-hook-form").Resolver<FormDataType>,
    defaultValues,
  });

  const hasOrgWideAccess = useWatch({
    control,
    name: "hasOrgWideAccess",
  });
  const branchAccessWatch = useWatch({
    control,
    name: "branchAccess",
  });
  const selectedBranchAccess: string[] = branchAccessWatch || [];
  const canGrantOrgWideAccess = currentUser?.hasOrgWideAccess === true;
  const permittedBranchIds =
    currentUser?.hasOrgWideAccess === true
      ? null
      : new Set(
          (currentUser?.branchAccess || [])
            .filter((branch: UserBranchAccess) => branch.isActive)
            .map((branch: UserBranchAccess) => branch.branchId),
        );

  const handleBranchCheckboxChange = (branchId: string, checked: boolean) => {
    let updated: string[];
    if (checked) {
      updated = [...selectedBranchAccess, branchId];
    } else {
      updated = selectedBranchAccess.filter((id) => id !== branchId);
    }
    setValue("branchAccess", updated, {
      shouldDirty: true,
      shouldValidate: true,
    });
  };

  const handleFormSubmit = (values: FormDataType) => {
    // Backend Zod schema expects branchAccess to be an array of objects: [{ branchId, branchName, isActive }]
    const formattedBranchAccess = values.hasOrgWideAccess
      ? []
      : (values.branchAccess || []).map((bId: string) => {
          const matchedBranch = branches.find((b: Branch) => b.id === bId);
          return {
            branchId: bId,
            branchName: matchedBranch?.name || "Branch",
            isActive: true,
          };
        });

    const submitPayload = {
      name: values.name,
      email: values.email,
      phone: values.phone,
      ...(!isEditMode || values.roleId !== initialRoleId
        ? values.roleId
          ? { roleId: values.roleId }
          : {}
        : {}),
      branchAccess: formattedBranchAccess,
      hasOrgWideAccess: values.hasOrgWideAccess,
      ...(!isEditMode && selectedStaffId ? { staffId: selectedStaffId } : {}),
    };
    onSubmit({ ...submitPayload, roleId: values.roleId || "" });
  };

  return (
    <form
      onSubmit={handleSubmit(handleFormSubmit)}
      className="space-y-6 max-h-[70vh] overflow-y-auto px-1 py-1 text-left"
    >
      <div className="space-y-4">
        <div>
          <h3 className="text-sm font-bold text-foreground">
            Account Information
          </h3>
          <p className="text-xs text-muted-foreground">
            General details and authorization parameters.
          </p>
        </div>

        {!isEditMode && unlinkedStaff.length > 0 && (
          <div className="space-y-1.5 rounded-lg border border-border bg-muted/30 p-3">
            <label
              htmlFor="link-staff-select"
              className="block text-xs font-semibold text-foreground"
            >
              Link to Staff Member (Optional)
            </label>
            <select
              id="link-staff-select"
              value={selectedStaffId}
              disabled={isSubmitting}
              onChange={(e) => {
                const staffId = e.target.value;
                setSelectedStaffId(staffId);
                const emp = unlinkedStaff.find(
                  (s: Employee) => s.id === staffId,
                );
                if (emp) {
                  if (emp.name)
                    setValue("name", emp.name, { shouldValidate: true });
                  if (emp.email)
                    setValue("email", emp.email, { shouldValidate: true });
                  if (emp.phone)
                    setValue("phone", emp.phone, { shouldValidate: true });
                  const branchId =
                    typeof emp.branchId === "string"
                      ? emp.branchId
                      : emp.branchId?.id || emp.branchId?._id || "";
                  if (branchId) {
                    setValue("hasOrgWideAccess", false);
                    setValue("branchAccess", [branchId]);
                  }
                }
              }}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
            >
              <option value="">None (Create standalone user)</option>
              {unlinkedStaff.map((emp: Employee) => (
                <option key={emp.id} value={emp.id}>
                  {emp.name}
                  {emp.phone ? ` (${emp.phone})` : ""}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-muted-foreground">
              Selecting a staff member auto-fills their details and links this
              login account to their profile.
            </p>
          </div>
        )}
        <hr className="border-border/60" />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="name"
              className="block text-[10px] uppercase font-semibold tracking-wider text-muted-foreground mb-1.5"
            >
              Full Name <span className="text-destructive">*</span>
            </label>
            <Input
              id="name"
              placeholder="e.g. John Doe"
              className={
                errors.name
                  ? "border-destructive focus-visible:ring-destructive"
                  : ""
              }
              disabled={isSubmitting}
              {...register("name")}
            />
            {errors.name && (
              <p className="text-xs text-destructive font-medium mt-1">
                {errors.name.message as string}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="phone"
              className="block text-[10px] uppercase font-semibold tracking-wider text-muted-foreground mb-1.5"
            >
              Phone Number <span className="text-destructive">*</span>
            </label>
            <Input
              id="phone"
              placeholder="e.g. +1234567890"
              className={
                errors.phone
                  ? "border-destructive focus-visible:ring-destructive"
                  : ""
              }
              disabled={isSubmitting}
              {...register("phone")}
            />
            {errors.phone && (
              <p className="text-xs text-destructive font-medium mt-1">
                {errors.phone.message as string}
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="email"
              className="block text-[10px] uppercase font-semibold tracking-wider text-muted-foreground mb-1.5"
            >
              Email Address <span className="text-destructive">*</span>
            </label>
            <Input
              id="email"
              type="email"
              placeholder="jane@parlour.com"
              className={
                errors.email
                  ? "border-destructive focus-visible:ring-destructive"
                  : ""
              }
              disabled={isSubmitting}
              {...register("email")}
            />
            {errors.email && (
              <p className="text-xs text-destructive font-medium mt-1">
                {errors.email.message as string}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="roleId"
              className="block text-[10px] uppercase font-semibold tracking-wider text-muted-foreground mb-1.5"
            >
              System Role <span className="text-destructive">*</span>
            </label>
            <select
              id="roleId"
              disabled={isSubmitting || isLoadingRoles || isSelfEdit}
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              {...register("roleId")}
            >
              <option value="">Select a role...</option>
              {isEditMode &&
                initialRoleId &&
                !selectableRoles.some((role: UserRole) => role.id === initialRoleId) && (
                  <option value={initialRoleId} disabled>
                    {initialRoleName
                      ? `${initialRoleName} (current; not assignable)`
                      : "Current role (not assignable)"}
                  </option>
                )}
              {selectableRoles.map((r: UserRole, index: number) => (
                <option key={r.id || r.name || `role-${index}`} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
            {isSelfEdit && (
              <p className="text-[11px] text-muted-foreground mt-1">
                Role modification is disabled when editing your own account.
              </p>
            )}
            {errors.roleId && (
              <p className="text-xs text-destructive font-medium mt-1">
                {errors.roleId.message as string}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Scoping Section */}
      <div className="space-y-4 pt-2">
        <div>
          <h3 className="text-sm font-bold text-foreground">Branch Access</h3>
          <p className="text-xs text-muted-foreground">
            Branches this account is authorized to access in the ERP.
          </p>
        </div>
        <hr className="border-border/60" />

        <div className="flex items-center gap-2 py-2">
          <input
            id="hasOrgWideAccess"
            type="checkbox"
            className="w-4 h-4 rounded border-gray-300 text-primary focus:ring-primary cursor-pointer disabled:opacity-50"
            disabled={
              isSubmitting ||
              isSelfEdit ||
              !canGrantOrgWideAccess
            }
            {...register("hasOrgWideAccess")}
          />
          <label
            htmlFor="hasOrgWideAccess"
            className="text-xs font-semibold text-foreground cursor-pointer"
          >
            Grant Organization-Wide Access (All current and future branches)
          </label>
        </div>

        {!hasOrgWideAccess && (
          <div className="space-y-2">
            <label className="block text-[10px] uppercase font-semibold tracking-wider text-muted-foreground mb-1">
              Branch Access
            </label>
            {isLoadingBranches ? (
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="h-3 w-3 animate-spin" />
                Loading branches...
              </div>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3 bg-muted/20 p-3 rounded-lg border border-border">
                {branches.map((b: Branch) => {
                  const branchIsManageable =
                    permittedBranchIds === null ||
                    permittedBranchIds.has(b.id);
                  return (
                  <div key={b.id} className="flex items-center gap-2">
                    <input
                      id={`branch-${b.id}`}
                      type="checkbox"
                      checked={selectedBranchAccess.includes(b.id)}
                      onChange={(e) =>
                        handleBranchCheckboxChange(b.id, e.target.checked)
                      }
                      className="w-3.5 h-3.5 rounded border-gray-300 text-primary focus:ring-primary cursor-pointer"
                      disabled={isSubmitting || !branchIsManageable}
                    />
                    <label
                      htmlFor={`branch-${b.id}`}
                      className="text-xs font-medium text-foreground cursor-pointer select-none"
                    >
                      {b.name}
                    </label>
                  </div>
                  );
                })}
                {branches.length === 0 && (
                  <div className="col-span-full text-xs text-muted-foreground text-center py-2">
                    No active branches available.
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="flex justify-end gap-3 pt-4 border-t border-border/80">
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          disabled={isSubmitting}
          className="cursor-pointer"
        >
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={isSubmitting}
          className="bg-primary hover:bg-primary/95 cursor-pointer"
        >
          {isSubmitting ? (
            <span className="flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              Saving...
            </span>
          ) : isEditMode ? (
            "Save Changes"
          ) : (
            "Register User"
          )}
        </Button>
      </div>
    </form>
  );
}
