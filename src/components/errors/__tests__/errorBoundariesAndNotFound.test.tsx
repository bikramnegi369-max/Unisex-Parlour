// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import ErrorBoundary from "@/components/errors/ErrorBoundary";
import NotFoundView from "@/components/errors/NotFoundView";
import {
  classifyError,
  getSafeDisplayMessage,
  isChunkLoadError,
  isSafeInternalPath,
  reportBoundaryError,
} from "@/lib/errors/errorBoundaryUtils";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { usePathname } from "next/navigation";
import type { UserSession } from "@/lib/permissions";

const mockPush = vi.fn();
const mockBack = vi.fn();

vi.mock("@/features/auth/hooks/useAuth", () => ({
  useAuth: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: vi.fn(),
  useRouter: () => ({
    push: mockPush,
    replace: vi.fn(),
    back: mockBack,
  }),
}));

const createMockAuth = (user: UserSession | null, isLoading = false) =>
  ({
    user,
    isAuthenticated: Boolean(user),
    isLoading,
    isError: false,
    login: vi.fn(),
    isLoggingIn: false,
    logout: vi.fn(),
    isLoggingOut: false,
    sendOtp: vi.fn(),
    isSendingOtp: false,
    verifyOtp: vi.fn(),
    isVerifyingOtp: false,
    activateChangePassword: vi.fn(),
    isActivatingChangePassword: false,
    forgotPassword: vi.fn(),
    isRequestingPasswordReset: false,
    resetPassword: vi.fn(),
    isResettingPassword: false,
  }) as ReturnType<typeof useAuth>;

function renderWithQueryClient(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>,
  );
}

describe("errorBoundaryUtils", () => {
  it("detects ChunkLoadError and dynamic import failures", () => {
    const chunkErr = new Error("Loading chunk 42 failed.");
    chunkErr.name = "ChunkLoadError";
    expect(isChunkLoadError(chunkErr)).toBe(true);
    expect(
      isChunkLoadError(new Error("Failed to fetch dynamically imported module")),
    ).toBe(true);
    expect(isChunkLoadError(new Error("Regular runtime bug"))).toBe(false);
  });

  it("classifies errors accurately by type/status", () => {
    expect(classifyError(new Error("Network Error"))).toBe("network");
    expect(classifyError({ response: { status: 403 } })).toBe("permission");
    expect(classifyError({ response: { status: 401 } })).toBe("auth");
    expect(classifyError({ response: { status: 404 } })).toBe("not_found");
    const chunkErr = new Error("Loading chunk app-1 failed");
    expect(classifyError(chunkErr)).toBe("chunk_load");
    expect(classifyError(new Error("boom"))).toBe("runtime");
  });

  it("validates safe internal paths against open-redirect vectors", () => {
    expect(isSafeInternalPath("/dashboard")).toBe(true);
    expect(isSafeInternalPath("/appointments?tab=today")).toBe(true);
    expect(isSafeInternalPath("//evil.com")).toBe(false);
    expect(isSafeInternalPath("/\\evil.com")).toBe(false);
    expect(isSafeInternalPath("https://evil.com")).toBe(false);
    expect(isSafeInternalPath(null)).toBe(false);
  });

  it("emits structured erp:boundary-error event when reporting", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const listener = vi.fn();
    window.addEventListener("erp:boundary-error", listener);

    const id = reportBoundaryError(new Error("Test failure"), {
      boundaryName: "UnitTestBoundary",
      pathname: "/billing",
    });

    expect(id).toMatch(/^ERR-/);
    expect(listener).toHaveBeenCalledTimes(1);
    window.removeEventListener("erp:boundary-error", listener);
    spy.mockRestore();
  });

  it("provides user-safe guidance for network and chunk errors", () => {
    expect(getSafeDisplayMessage(new Error("Network Error"), "network")).toMatch(
      /internet connection/i,
    );
    expect(getSafeDisplayMessage(new Error("Loading chunk 1 failed"), "chunk_load")).toMatch(
      /newer version/i,
    );
  });
});

describe("ErrorBoundary", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    cleanup();
  });

  it("catches child render errors, shows Reference ID, and recovers when resetKeys change", () => {
    let shouldThrow = true;
    function FlakyChild() {
      if (shouldThrow) {
        throw new Error("Widget render crash");
      }
      return <div>Healthy Widget</div>;
    }

    const { rerender } = renderWithQueryClient(
      <ErrorBoundary boundaryName="TestWidget" resetKeys={["/a"]}>
        <FlakyChild />
      </ErrorBoundary>,
    );

    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByText(/Reference ID:/i)).toBeInTheDocument();
    expect(screen.getByText(/ERR-/i)).toBeInTheDocument();

    shouldThrow = false;
    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <ErrorBoundary boundaryName="TestWidget" resetKeys={["/b"]}>
          <FlakyChild />
        </ErrorBoundary>
      </QueryClientProvider>,
    );

    expect(screen.getByText("Healthy Widget")).toBeInTheDocument();
  });

  it("recovers when clicking Try Again", () => {
    let shouldThrow = true;
    function RecoverableChild() {
      if (shouldThrow) {
        throw new Error("Transient crash");
      }
      return <div>Recovered Content</div>;
    }

    renderWithQueryClient(
      <ErrorBoundary boundaryName="TestRecover">
        <RecoverableChild />
      </ErrorBoundary>,
    );

    expect(screen.getByRole("alert")).toBeInTheDocument();
    shouldThrow = false;
    fireEvent.click(screen.getByRole("button", { name: /try again/i }));
    expect(screen.getByText("Recovered Content")).toBeInTheDocument();
  });

  it("prompts for reload when a ChunkLoadError occurs", () => {
    function ChunkCrash(): React.ReactNode {
      const err = new Error("Loading chunk 99 failed.");
      err.name = "ChunkLoadError";
      throw err;
    }

    renderWithQueryClient(
      <ErrorBoundary boundaryName="ChunkTest">
        <ChunkCrash />
      </ErrorBoundary>,
    );

    expect(
      screen.getByRole("heading", { name: /application update required/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /reload application/i }),
    ).toBeInTheDocument();
  });
});

describe("NotFoundView (404 Page)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it("shows Sign In primary CTA for unauthenticated visitors and displays requested path", () => {
    vi.mocked(usePathname).mockReturnValue("/missing-page");
    vi.mocked(useAuth).mockReturnValue(createMockAuth(null));

    render(<NotFoundView variant="full" />);

    expect(screen.getByText(/404 · Route Not Found/i)).toBeInTheDocument();
    expect(screen.getByText("/missing-page")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /sign in/i })).toHaveAttribute(
      "href",
      "/login",
    );
    expect(screen.queryByText(/quick navigation/i)).not.toBeInTheDocument();
  });

  it("renders RBAC-aware primary CTA and authorized-only quick links for authenticated users", () => {
    vi.mocked(usePathname).mockReturnValue("/unknown-module");
    vi.mocked(useAuth).mockReturnValue(
      createMockAuth({
        id: "u-stylist",
        name: "Asha",
        email: "asha@salon.com",
        role: "stylist",
        organizationId: "org_1",
        branchAccess: [],
        permissions: ["appointments.view", "customers.view"],
      }),
    );

    render(<NotFoundView variant="shell" />);

    expect(
      screen.getByRole("link", { name: /go to appointments/i }),
    ).toHaveAttribute("href", "/appointments");
    expect(screen.getByRole("link", { name: /customers/i })).toHaveAttribute(
      "href",
      "/customers",
    );
    // Unauthorized routes must NEVER be suggested
    expect(
      screen.queryByRole("link", { name: /settings/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /payroll/i }),
    ).not.toBeInTheDocument();
  });
});
