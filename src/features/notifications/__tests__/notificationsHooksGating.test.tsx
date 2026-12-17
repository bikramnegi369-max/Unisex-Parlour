import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";
import {
  useNotificationsList,
  useNotificationCatalog,
  useNotificationTemplates,
  useNotificationAutomations,
  useNotificationInbox,
} from "../hooks/useNotifications";
import { notificationsApi } from "../api/notifications.api";

const mocks = vi.hoisted(() => ({
  useAuth: vi.fn(),
}));

vi.mock("@/features/auth/hooks/useAuth", () => ({
  useAuth: () => mocks.useAuth(),
}));

vi.mock("../api/notifications.api", () => ({
  notificationsApi: {
    listNotifications: vi.fn().mockResolvedValue({ data: [] }),
    getCatalog: vi.fn().mockResolvedValue({ data: [] }),
    listTemplates: vi.fn().mockResolvedValue({ data: [] }),
    listAutomations: vi.fn().mockResolvedValue({ data: [] }),
    getInbox: vi.fn().mockResolvedValue({ data: [] }),
  },
}));

const createWrapper = () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return function TestWrapper({ children }: { children: React.ReactNode }) {
    return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  };
};

describe("Notification hooks permission gating", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("blocks protected queries when user lacks permissions, while allowing personal inbox", async () => {
    mocks.useAuth.mockReturnValue({
      isAuthenticated: true,
      user: { id: "u-1", role: "staff", permissions: [] },
    });

    const wrapper = createWrapper();
    renderHook(() => useNotificationsList({}), { wrapper });
    renderHook(() => useNotificationCatalog(), { wrapper });
    renderHook(() => useNotificationTemplates(), { wrapper });
    renderHook(() => useNotificationAutomations(), { wrapper });
    renderHook(() => useNotificationInbox(), { wrapper });

    await waitFor(() => {
      expect(notificationsApi.getInbox).toHaveBeenCalledTimes(1);
    });
    expect(notificationsApi.listNotifications).not.toHaveBeenCalled();
    expect(notificationsApi.getCatalog).not.toHaveBeenCalled();
    expect(notificationsApi.listTemplates).not.toHaveBeenCalled();
    expect(notificationsApi.listAutomations).not.toHaveBeenCalled();
  });

  it("executes each query when user has the corresponding canonical permission", async () => {
    mocks.useAuth.mockReturnValue({
      isAuthenticated: true,
      user: {
        id: "u-2",
        role: "manager",
        permissions: [
          "logs.view",
          "notifications.templates.view",
          "notifications.automations.manage",
        ],
      },
    });

    const wrapper = createWrapper();
    renderHook(() => useNotificationsList({}), { wrapper });
    renderHook(() => useNotificationCatalog(), { wrapper });
    renderHook(() => useNotificationTemplates(), { wrapper });
    renderHook(() => useNotificationAutomations(), { wrapper });

    await waitFor(() => {
      expect(notificationsApi.listNotifications).toHaveBeenCalledTimes(1);
      expect(notificationsApi.getCatalog).toHaveBeenCalledTimes(1);
      expect(notificationsApi.listTemplates).toHaveBeenCalledTimes(1);
      expect(notificationsApi.listAutomations).toHaveBeenCalledTimes(1);
    });
  });
});
