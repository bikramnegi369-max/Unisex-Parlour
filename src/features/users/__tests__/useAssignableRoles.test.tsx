// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useAssignableRoles } from "../hooks/useAssignableRoles";

vi.mock("@/features/auth/hooks/useAuth", () => ({
  useAuth: () => ({
    isAuthenticated: true,
    user: {
      id: "user-1",
      organizationId: "org-1",
      permissions: ["users.create", "customers.view"],
    },
  }),
}));

vi.mock("../../api/users.api", () => ({
  getAssignableRoles: vi.fn().mockResolvedValue([]),
}));

describe("useAssignableRoles cache scope", () => {
  it("includes organization, caller and effective permissions in the query key", async () => {
    const queryClient = new QueryClient();
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );

    renderHook(() => useAssignableRoles(true, "users.create"), { wrapper });

    await waitFor(() => {
      const cached = queryClient
        .getQueryCache()
        .getAll()
        .find((query) => query.queryKey[0] === "users");
      expect(cached?.queryKey).toEqual([
        "users",
        "assignable-roles",
        "org-1",
        "user-1",
        "users.create",
        "customers.view,users.create",
      ]);
    });
  });
});
