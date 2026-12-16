import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  createRole,
  updateRolePermissions,
  deleteRole,
} from "../api/roles.api";
import type {
  CreateRolePayload,
  UpdateRolePermissionsPayload,
} from "../types/roles.types";

export function useCreateRole() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: CreateRolePayload) => createRole(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["roles"] });
      queryClient.invalidateQueries({ queryKey: ["users", "assignable-roles"] });
    },
  });
}

interface UpdateRolePermissionsParams {
  id: string;
  payload: UpdateRolePermissionsPayload;
}

export function useUpdateRolePermissions() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, payload }: UpdateRolePermissionsParams) =>
      updateRolePermissions(id, payload),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["roles"] });
      queryClient.invalidateQueries({ queryKey: ["roles", variables.id] });
      queryClient.invalidateQueries({ queryKey: ["users", "assignable-roles"] });
      queryClient.invalidateQueries({ queryKey: ["auth-user"] });
    },
    onError: (error: unknown, variables) => {
      const err = error as { response?: { data?: { code?: string } } };
      if (err?.response?.data?.code === "CACHE_INVALIDATION_FAILED") {
        queryClient.invalidateQueries({ queryKey: ["roles"] });
        queryClient.invalidateQueries({ queryKey: ["roles", variables.id] });
        queryClient.invalidateQueries({ queryKey: ["users", "assignable-roles"] });
        queryClient.invalidateQueries({ queryKey: ["auth-user"] });
      }
    },
  });
}

export function useDeleteRole() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => deleteRole(id),
    onSuccess: (_, id) => {
      queryClient.invalidateQueries({ queryKey: ["roles"] });
      queryClient.invalidateQueries({ queryKey: ["roles", id] });
      queryClient.invalidateQueries({ queryKey: ["users", "assignable-roles"] });
    },
  });
}
