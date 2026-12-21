"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { UserSession } from "@/lib/permissions";
import {
  resolveDefaultRoute,
  resolveSafeAuthorizedRedirect,
} from "@/lib/permissions/routePermissions";
import { setToken, removeToken } from "@/lib/auth/token";
import { useRouter } from "next/navigation";
import {
  LoginResponseData,
  ActivationOtpSendData,
  ActivationOtpVerifyData,
  ActivationPasswordData,
  ForgotPasswordData,
  ResetPasswordData,
} from "@/features/auth/types/auth.types";
import {
  setActivationToken,
  clearAllActivationTokens,
} from "@/features/auth/utils/activation-storage";
import {
  AuthApiError,
  getAuthMe,
  loginApi,
  sendOtpApi,
  verifyOtpApi,
  activateChangePasswordApi,
  forgotPasswordApi,
  resetPasswordApi,
  logoutApi,
} from "../api/auth.api";

export { AuthApiError };

export interface UseAuthOptions {
  redirectTo?: string | null;
}

export function useAuth(options: UseAuthOptions = {}) {
  const queryClient = useQueryClient();
  const router = useRouter();

  // Active User session query
  const { data: user, isLoading: isQueryLoading, isError } = useQuery<UserSession | null>({
    queryKey: ["auth-user"],
    queryFn: getAuthMe,
    retry: false,
    staleTime: 5 * 60 * 1000,
  });


  // Login mutation
  const loginMutation = useMutation({
    mutationFn: (credentials: Record<string, string>): Promise<LoginResponseData> =>
      loginApi(credentials),
    onSuccess: async (data) => {
      if (data.requireActivation) {
        setActivationToken(data.activationToken);
        router.push("/activate/otp");
        return;
      }

      if (data.accessToken) {
        setToken(data.accessToken);
        clearAllActivationTokens();
        let sessionUser: UserSession | null = null;
        try {
          sessionUser = await queryClient.fetchQuery({
            queryKey: ["auth-user"],
            queryFn: getAuthMe,
            staleTime: 0,
          });
        } catch {
          sessionUser =
            queryClient.getQueryData<UserSession | null>(["auth-user"]) ?? null;
        }
        const target =
          resolveSafeAuthorizedRedirect(options.redirectTo, sessionUser) ??
          resolveDefaultRoute(sessionUser) ??
          "/dashboard";
        router.push(target);
      }
    },
  });

  // Send OTP Mutation
  const sendOtpMutation = useMutation({
    mutationFn: (activationToken: string): Promise<ActivationOtpSendData> =>
      sendOtpApi(activationToken),
  });

  // Verify OTP Mutation
  const verifyOtpMutation = useMutation({
    mutationFn: ({
      activationToken,
      otp,
    }: {
      activationToken: string;
      otp: string;
    }): Promise<ActivationOtpVerifyData> =>
      verifyOtpApi({ activationToken, otp }),
  });

  // Change Password & Activate Mutation
  const activateChangePasswordMutation = useMutation({
    mutationFn: ({
      passwordChangeToken,
      password,
    }: {
      passwordChangeToken: string;
      password: string;
    }): Promise<ActivationPasswordData> =>
      activateChangePasswordApi({ passwordChangeToken, password }),
    onSuccess: async (data) => {
      const accessToken = data.accessToken;
      if (accessToken) {
        setToken(accessToken);
        clearAllActivationTokens();
        try {
          await queryClient.fetchQuery({
            queryKey: ["auth-user"],
            queryFn: getAuthMe,
            staleTime: 0,
          });
        } catch {
          queryClient.invalidateQueries({ queryKey: ["auth-user"] });
        }
      }
    },
  });

  // Forgot Password Mutation
  const forgotPasswordMutation = useMutation({
    mutationFn: (email: string): Promise<ForgotPasswordData> =>
      forgotPasswordApi(email),
  });

  // Reset Password Mutation
  const resetPasswordMutation = useMutation({
    mutationFn: ({
      token,
      password,
    }: {
      token: string;
      password: string;
    }): Promise<ResetPasswordData> => resetPasswordApi({ token, password }),
  });

  // Logout mutation
  const logoutMutation = useMutation({
    mutationFn: logoutApi,
    onSuccess: () => {
      removeToken();
      clearAllActivationTokens();
      queryClient.setQueryData(["auth-user"], null);
      router.push("/login");
    },
  });

  return {
    user: user || null,
    isAuthenticated: !!user,
    isLoading: isQueryLoading,
    isError,
    login: loginMutation.mutateAsync,
    isLoggingIn: loginMutation.isPending,
    logout: logoutMutation.mutate,
    isLoggingOut: logoutMutation.isPending,
    sendOtp: sendOtpMutation.mutateAsync,
    isSendingOtp: sendOtpMutation.isPending,
    verifyOtp: verifyOtpMutation.mutateAsync,
    isVerifyingOtp: verifyOtpMutation.isPending,
    activateChangePassword: activateChangePasswordMutation.mutateAsync,
    isActivatingChangePassword: activateChangePasswordMutation.isPending,
    forgotPassword: forgotPasswordMutation.mutateAsync,
    isRequestingPasswordReset: forgotPasswordMutation.isPending,
    resetPassword: resetPasswordMutation.mutateAsync,
    isResettingPassword: resetPasswordMutation.isPending,
  };
}
