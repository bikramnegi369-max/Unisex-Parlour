import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  createEmployee,
  updateEmployee,
  updateEmployeeStatus,
  restoreEmployee,
  deleteEmployee,
  assignStaffBranch,
  removeStaffBranch,
  assignStaffService,
  removeStaffService,
  linkUserAccount,
  unlinkUserAccount,
  updateStaffRoster,
  resetStaffRoster,
  type UpdateStaffRosterPayload,
} from "../api/employees.api";
import { useBranchContext } from "@/hooks/useBranchContext";
import type { Employee, EmployeePayload, EmployeeStatus } from "../types/employee.types";

export function useCreateEmployee() {
  const queryClient = useQueryClient();
  const { getBranchQueryKey } = useBranchContext();

  return useMutation({
    mutationFn: (payload: EmployeePayload) => createEmployee(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: getBranchQueryKey("employees") });
    },
  });
}

interface UpdateEmployeeParams {
  id: string;
  payload: EmployeePayload;
}

export function useUpdateEmployee() {
  const queryClient = useQueryClient();
  const { getBranchQueryKey } = useBranchContext();

  return useMutation({
    mutationFn: ({ id, payload }: UpdateEmployeeParams) => updateEmployee(id, payload),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: getBranchQueryKey("employees") });
      queryClient.invalidateQueries({
        queryKey: getBranchQueryKey("employee", [data.id]),
      });
    },
  });
}

interface UpdateStatusParams {
  id: string;
  status: EmployeeStatus;
  currentEmployee: Employee;
}

export function useUpdateEmployeeStatus() {
  const queryClient = useQueryClient();
  const { getBranchQueryKey } = useBranchContext();

  return useMutation({
    mutationFn: ({ id, status, currentEmployee }: UpdateStatusParams) =>
      updateEmployeeStatus(id, status, currentEmployee),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: getBranchQueryKey("employees") });
      queryClient.invalidateQueries({
        queryKey: getBranchQueryKey("employee", [data.id]),
      });
    },
  });
}

export function useRestoreEmployee() {
  const queryClient = useQueryClient();
  const { getBranchQueryKey } = useBranchContext();

  return useMutation({
    mutationFn: (id: string) => restoreEmployee(id),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: getBranchQueryKey("employees") });
      queryClient.invalidateQueries({
        queryKey: getBranchQueryKey("employee", [data.id]),
      });
    },
  });
}

export function useDeleteEmployee() {
  const queryClient = useQueryClient();
  const { getBranchQueryKey } = useBranchContext();

  return useMutation({
    mutationFn: (id: string) => deleteEmployee(id),
    onSuccess: (_, id) => {
      queryClient.invalidateQueries({ queryKey: getBranchQueryKey("employees") });
      queryClient.invalidateQueries({
        queryKey: getBranchQueryKey("employee", [id]),
      });
      queryClient.invalidateQueries({
        queryKey: getBranchQueryKey("staff-branches", [id]),
      });
      queryClient.invalidateQueries({
        queryKey: getBranchQueryKey("staff-services", [id]),
      });
    },
  });
}

export function useAssignStaffBranch() {
  const queryClient = useQueryClient();
  const { getBranchQueryKey } = useBranchContext();

  return useMutation({
    mutationFn: ({ id, branchId, isPrimary }: { id: string; branchId: string; isPrimary?: boolean }) =>
      assignStaffBranch(id, { branchId, isPrimary }),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: getBranchQueryKey("staff-branches", [variables.id]) });
      queryClient.invalidateQueries({ queryKey: getBranchQueryKey("employees") });
    },
  });
}

export function useRemoveStaffBranch() {
  const queryClient = useQueryClient();
  const { getBranchQueryKey } = useBranchContext();

  return useMutation({
    mutationFn: ({ id, branchId }: { id: string; branchId: string }) => removeStaffBranch(id, branchId),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: getBranchQueryKey("staff-branches", [variables.id]) });
      queryClient.invalidateQueries({ queryKey: getBranchQueryKey("employees") });
    },
  });
}

export function useAssignStaffService() {
  const queryClient = useQueryClient();
  const { getBranchQueryKey } = useBranchContext();

  return useMutation({
    mutationFn: ({ id, serviceId }: { id: string; serviceId: string }) => assignStaffService(id, { serviceId }),
    onSuccess: (_, variables) => {
      // Invalidate specific staff-services query for the current branch scope
      queryClient.invalidateQueries({ queryKey: getBranchQueryKey("staff-services", [variables.id]) });
      // Invalidate fuzzy/prefix staff-services so cross-branch / dialog queries immediately refetch
      queryClient.invalidateQueries({ queryKey: ["staff-services"] });
      queryClient.invalidateQueries({ queryKey: getBranchQueryKey("employees") });
      queryClient.invalidateQueries({ queryKey: ["employees"] });
    },
  });
}

export function useAssignMultipleStaffServices() {
  const queryClient = useQueryClient();
  const { getBranchQueryKey } = useBranchContext();

  return useMutation({
    mutationFn: async ({ id, serviceIds }: { id: string; serviceIds: string[] }) => {
      const results = await Promise.all(
        serviceIds.map((serviceId) => assignStaffService(id, { serviceId }))
      );
      return results;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: getBranchQueryKey("staff-services", [variables.id]) });
      queryClient.invalidateQueries({ queryKey: ["staff-services"] });
      queryClient.invalidateQueries({ queryKey: getBranchQueryKey("employees") });
      queryClient.invalidateQueries({ queryKey: ["employees"] });
    },
  });
}

export function useRemoveStaffService() {
  const queryClient = useQueryClient();
  const { getBranchQueryKey } = useBranchContext();

  return useMutation({
    mutationFn: ({ id, serviceId }: { id: string; serviceId: string }) => removeStaffService(id, serviceId),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: getBranchQueryKey("staff-services", [variables.id]) });
      queryClient.invalidateQueries({ queryKey: ["staff-services"] });
      queryClient.invalidateQueries({ queryKey: getBranchQueryKey("employees") });
      queryClient.invalidateQueries({ queryKey: ["employees"] });
    },
  });
}

export function useLinkUserAccount() {
  const queryClient = useQueryClient();
  const { getBranchQueryKey } = useBranchContext();

  return useMutation({
    mutationFn: ({ id, userId }: { id: string; userId: string }) => linkUserAccount(id, userId),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: getBranchQueryKey("employee", [data.id]) });
      queryClient.invalidateQueries({ queryKey: getBranchQueryKey("employees") });
    },
  });
}

export function useUnlinkUserAccount() {
  const queryClient = useQueryClient();
  const { getBranchQueryKey } = useBranchContext();

  return useMutation({
    mutationFn: (id: string) => unlinkUserAccount(id),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: getBranchQueryKey("employee", [data.id]) });
      queryClient.invalidateQueries({ queryKey: getBranchQueryKey("employees") });
    },
  });
}

export function useUpdateStaffRoster() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      staffId,
      payload,
    }: {
      staffId: string;
      payload: UpdateStaffRosterPayload;
    }) => updateStaffRoster(staffId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({
        predicate: (query) => {
          const key = query.queryKey[0];
          return (
            key === "staff-roster" ||
            key === "staff-availability" ||
            key === "calendar-staff-availability"
          );
        },
      });
    },
  });
}

export function useResetStaffRoster() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      staffId,
      branchId,
    }: {
      staffId: string;
      branchId: string;
    }) => resetStaffRoster(staffId, branchId),
    onSuccess: () => {
      queryClient.invalidateQueries({
        predicate: (query) => {
          const key = query.queryKey[0];
          return (
            key === "staff-roster" ||
            key === "staff-availability" ||
            key === "calendar-staff-availability"
          );
        },
      });
    },
  });
}
