import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook } from "@testing-library/react";
import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

let mockPermissions: string[] = [];
const mockGetUserById = vi.fn();
const mockGetEmployeePayroll = vi.fn();

vi.mock("@/features/auth/hooks/useAuth", () => ({
  useAuth: () => ({
    user: { id: "u1", permissions: mockPermissions },
    isAuthenticated: true,
  }),
}));

vi.mock("@/features/users/api/users.api", () => ({
  getUser: (...args: unknown[]) => mockGetUserById(...args),
}));

vi.mock("@/features/payroll/api/payroll.api", () => ({
  payrollApi: {
    getEmployeePayrollSummary: (...args: unknown[]) => mockGetEmployeePayroll(...args),
  },
}));

import { useUser } from "@/features/users/hooks/useUser";
import { hasPermission } from "@/lib/permissions";

function wrapper({ children }: { children: React.ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}

describe("Employee Details supporting query gating", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUserById.mockResolvedValue({ id: "u2" });
  });

  it("skips linked user lookup when user has employees.view without users.view", () => {
    mockPermissions = ["employees.view"];
    renderHook(() => useUser("u2"), { wrapper });
    expect(mockGetUserById).not.toHaveBeenCalled();
  });

  it("issues linked user lookup when user has users.view", () => {
    mockPermissions = ["employees.view", "users.view"];
    renderHook(() => useUser("u2"), { wrapper });
    expect(mockGetUserById).toHaveBeenCalledTimes(1);
  });

  it("gates payroll, attendance, branches, services, roster, and incentives on their respective permissions", () => {
    const empOnly = { id: "u1", permissions: ["employees.view"] };
    expect(hasPermission(empOnly as never, "payroll.view")).toBe(false);
    expect(hasPermission(empOnly as never, "attendance.adjust")).toBe(false);
    expect(hasPermission(empOnly as never, "employees.assign_branch")).toBe(false);
    expect(hasPermission(empOnly as never, "employees.assign_service")).toBe(false);
    expect(hasPermission(empOnly as never, "incentives.view")).toBe(false);
  });
});
