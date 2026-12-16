// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  useCreateRole,
  useUpdateRolePermissions,
  useDeleteRole,
} from "../hooks/useRoleMutations";

vi.mock("../api/roles.api", () => ({
  createRole: vi.fn().mockResolvedValue({ id: "role-1" }),
  updateRolePermissions: vi.fn().mockResolvedValue({ id: "role-1" }),
  deleteRole: vi.fn().mockResolvedValue(undefined),
}));

describe("role mutation assignable-role cache invalidation", () => {
  it("invalidates assignable roles after create, update and delete", async () => {
    const queryClient = new QueryClient();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );

    const create = renderHook(() => useCreateRole(), { wrapper });
    await create.result.current.mutateAsync({
      name: "Custom Role",
      description: "",
    });

    const update = renderHook(() => useUpdateRolePermissions(), { wrapper });
    await update.result.current.mutateAsync({
      id: "role-1",
      payload: { permissions: ["customers.view"] },
    });

    const deleteMutation = renderHook(() => useDeleteRole(), { wrapper });
    await deleteMutation.result.current.mutateAsync("role-1");

    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ["users", "assignable-roles"],
    });
  });
});
