// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import ForgotPasswordPage from "@/app/(auth)/forgot-password/page";
import ResetPasswordPage from "@/app/(auth)/reset-password/page";

const mockPush = vi.fn();
let mockTokenParam: string | null = "valid-reset-token";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
  useSearchParams: () => ({
    get: (key: string) => (key === "token" ? mockTokenParam : null),
  }),
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: React.ReactNode;
    [key: string]: unknown;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("@/components/layout/GuestGuard", () => ({
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

const mockForgotPassword = vi.fn();
const mockResetPassword = vi.fn();
let mockIsRequesting = false;
let mockIsResetting = false;

vi.mock("@/features/auth/hooks/useAuth", () => ({
  useAuth: () => ({
    forgotPassword: mockForgotPassword,
    isRequestingPasswordReset: mockIsRequesting,
    resetPassword: mockResetPassword,
    isResettingPassword: mockIsResetting,
  }),
}));

const renderWithQuery = (ui: React.ReactElement) => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>
  );
};

describe("ForgotPasswordPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsRequesting = false;
  });

  afterEach(() => {
    cleanup();
  });

  it("shows validation error for empty email", async () => {
    renderWithQuery(<ForgotPasswordPage />);
    fireEvent.click(screen.getByRole("button", { name: /send reset link/i }));

    await waitFor(() => {
      expect(screen.getByText(/email is required/i)).toBeTruthy();
    });
    expect(mockForgotPassword).not.toHaveBeenCalled();
  });

  it("shows validation error for invalid email", async () => {
    renderWithQuery(<ForgotPasswordPage />);
    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: "not-an-email" },
    });
    fireEvent.click(screen.getByRole("button", { name: /send reset link/i }));

    await waitFor(() => {
      expect(screen.getByText(/valid email address/i)).toBeTruthy();
    });
    expect(mockForgotPassword).not.toHaveBeenCalled();
  });

  it("submits valid email and displays generic success message", async () => {
    mockForgotPassword.mockResolvedValueOnce({
      message: "If registered, a password reset link has been sent.",
    });

    renderWithQuery(<ForgotPasswordPage />);
    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: "USER@Example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: /send reset link/i }));

    await waitFor(() => {
      expect(mockForgotPassword).toHaveBeenCalledWith("user@example.com");
      expect(
        screen.getByText(/if registered, a password reset link has been sent/i)
      ).toBeTruthy();
    });
  });

  it("displays API error message on failure", async () => {
    mockForgotPassword.mockRejectedValueOnce(
      new Error("Too many requests. Please try again later.")
    );

    renderWithQuery(<ForgotPasswordPage />);
    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: "user@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: /send reset link/i }));

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toMatch(/too many requests/i);
    });
  });

  it("disables submit button and shows loading state while pending", () => {
    mockIsRequesting = true;
    renderWithQuery(<ForgotPasswordPage />);

    const button = screen.getByRole("button", {
      name: /sending reset link/i,
    }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
  });
});

describe("ResetPasswordPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockTokenParam = "valid-reset-token";
    mockIsResetting = false;
  });

  afterEach(() => {
    cleanup();
  });

  it("shows invalid link state when token is missing in URL", () => {
    mockTokenParam = null;
    renderWithQuery(<ResetPasswordPage />);

    expect(screen.getByText(/invalid reset link/i)).toBeTruthy();
    expect(
      screen.getByRole("button", { name: /request a new reset link/i })
    ).toBeTruthy();
  });

  it("shows password policy validation error for weak password", async () => {
    renderWithQuery(<ResetPasswordPage />);
    fireEvent.change(screen.getByLabelText(/^new password$/i), {
      target: { value: "weak" },
    });
    fireEvent.change(screen.getByLabelText(/confirm new password/i), {
      target: { value: "weak" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^reset password$/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/password must be at least 8 characters/i)
      ).toBeTruthy();
    });
    expect(mockResetPassword).not.toHaveBeenCalled();
  });

  it("shows error when password confirmation does not match", async () => {
    renderWithQuery(<ResetPasswordPage />);
    fireEvent.change(screen.getByLabelText(/^new password$/i), {
      target: { value: "NewSecurePassword123!" },
    });
    fireEvent.change(screen.getByLabelText(/confirm new password/i), {
      target: { value: "DifferentPass123!" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^reset password$/i }));

    await waitFor(() => {
      expect(screen.getByText(/passwords do not match/i)).toBeTruthy();
    });
    expect(mockResetPassword).not.toHaveBeenCalled();
  });

  it("submits valid password and shows success confirmation with login link", async () => {
    mockResetPassword.mockResolvedValueOnce({
      message: "Password updated successfully",
    });

    renderWithQuery(<ResetPasswordPage />);
    fireEvent.change(screen.getByLabelText(/^new password$/i), {
      target: { value: "NewSecurePassword123!" },
    });
    fireEvent.change(screen.getByLabelText(/confirm new password/i), {
      target: { value: "NewSecurePassword123!" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^reset password$/i }));

    await waitFor(() => {
      expect(mockResetPassword).toHaveBeenCalledWith({
        token: "valid-reset-token",
        password: "NewSecurePassword123!",
      });
      expect(
        screen.getByText(/password has been reset successfully/i)
      ).toBeTruthy();
    });
    const loginLink = screen.getByRole("link", { name: /go to sign in/i });
    expect(loginLink.getAttribute("href")).toBe("/login?reset=success");
  });

  it("displays API error for invalid or expired token response", async () => {
    mockResetPassword.mockRejectedValueOnce(
      new Error("Invalid or expired password reset token")
    );

    renderWithQuery(<ResetPasswordPage />);
    fireEvent.change(screen.getByLabelText(/^new password$/i), {
      target: { value: "NewSecurePassword123!" },
    });
    fireEvent.change(screen.getByLabelText(/confirm new password/i), {
      target: { value: "NewSecurePassword123!" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^reset password$/i }));

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toMatch(
        /invalid or expired/i
      );
    });
  });

  it("disables submit button and shows loading state while pending", () => {
    mockIsResetting = true;
    renderWithQuery(<ResetPasswordPage />);

    const button = screen.getByRole("button", {
      name: /resetting password/i,
    }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
  });
});
