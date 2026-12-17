import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";
import { useExports, useRequestExport } from "../hooks/useSettings";
import { listExports, requestExport } from "../api/settings.api";

const mocks = vi.hoisted(() => ({
  useAuth: vi.fn(),
  currentBranchId: "branch-a" as string | null,
}));

vi.mock("@/features/auth/hooks/useAuth", () => ({
  useAuth: () => mocks.useAuth(),
}));

vi.mock("@/hooks/useBranchContext", () => ({
  useBranchContext: () => ({
    currentBranchId: mocks.currentBranchId,
    getBranchQueryKey: (baseKey: string) => [baseKey, mocks.currentBranchId ?? "org"],
  }),
}));

vi.mock("../api/settings.api", () => ({
  listExports: vi.fn(),
  requestExport: vi.fn().mockResolvedValue({ id: "exp-new" }),
  createHoliday: vi.fn(),
  createLeavePolicy: vi.fn(),
  deactivateLeavePolicy: vi.fn(),
  deleteHoliday: vi.fn(),
  getBackupStatus: vi.fn(),
  getBranchSettings: vi.fn(),
  getEffectiveSettings: vi.fn(),
  getOrganizationSettings: vi.fn(),
  listHolidays: vi.fn(),
  listLeavePolicies: vi.fn(),
  updateBranchSettings: vi.fn(),
  updateOrganizationSettings: vi.fn(),
}));

describe("Settings useExports() branch isolation & permission gating", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.currentBranchId = "branch-a";
  });

  it("blocks useExports when unauthenticated or lacking settings.backups", () => {
    mocks.useAuth.mockReturnValue({
      isAuthenticated: true,
      user: { id: "u-1", role: "staff", permissions: ["settings.view"] },
    });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    );

    renderHook(() => useExports(), { wrapper });
    expect(listExports).not.toHaveBeenCalled();
  });

  it("isolates export history by active branch and refetches on branch switch", async () => {
    mocks.useAuth.mockReturnValue({
      isAuthenticated: true,
      user: { id: "u-2", role: "owner", permissions: ["settings.backups"] },
    });
    vi.mocked(listExports)
      .mockResolvedValueOnce([{ id: "exp-a" }] as never)
      .mockResolvedValueOnce([{ id: "exp-b" }] as never);

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    );

    const { result, rerender } = renderHook(() => useExports(), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual([{ id: "exp-a" }]));

    mocks.currentBranchId = "branch-b";
    rerender();
    await waitFor(() => expect(result.current.data).toEqual([{ id: "exp-b" }]));
    expect(listExports).toHaveBeenCalledTimes(2);
  });

  it("useRequestExport invalidates settings-exports queries on success", async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const invalidateSpy = vi.spyOn(qc, "invalidateQueries");
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    );

    const { result } = renderHook(() => useRequestExport(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({ domain: "billing" as never, format: "csv" as never });
    });
    expect(requestExport).toHaveBeenCalledTimes(1);
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["settings-exports"] });
  });
});
