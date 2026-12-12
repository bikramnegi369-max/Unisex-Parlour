import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { useBranchContext } from "@/hooks/useBranchContext";
import { hasPermission } from "@/lib/permissions";
import { financeApi } from "../api/finance.api";
import type {
  CloseCashRegisterPayload,
  InitializeCashRegisterPayload,
  OpenCashRegisterPayload,
  RecordCashMovementPayload,
} from "../types/finance.types";

function hasCashRegisterView(user: ReturnType<typeof useAuth>["user"]) {
  return (
    hasPermission(user, "finance.view") ||
    hasPermission(user, "finance.cash_register.view")
  );
}

export function useCashRegisterStatus(businessDate: string, enabled = true) {
  const { user, isAuthenticated } = useAuth();
  const { currentBranchId } = useBranchContext();

  const isEnabled =
    enabled &&
    Boolean(businessDate) &&
    isAuthenticated &&
    hasCashRegisterView(user) &&
    currentBranchId !== null &&
    currentBranchId !== "all";

  return useQuery({
    queryKey: ["finance", "cash-register", "status", currentBranchId, businessDate],
    queryFn: () => financeApi.getCashRegisterStatus(businessDate),
    enabled: isEnabled,
  });
}

export function useCashRegisterMovements(businessDate: string, enabled = true) {
  const { user, isAuthenticated } = useAuth();
  const { currentBranchId } = useBranchContext();

  const isEnabled =
    enabled &&
    Boolean(businessDate) &&
    isAuthenticated &&
    hasCashRegisterView(user) &&
    currentBranchId !== null &&
    currentBranchId !== "all";

  return useQuery({
    queryKey: ["finance", "cash-register", "movements", currentBranchId, businessDate],
    queryFn: () => financeApi.getCashRegisterMovements(businessDate),
    enabled: isEnabled,
  });
}

function useInvalidateCashRegister() {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: ["finance", "cash-register"] });
    queryClient.invalidateQueries({ queryKey: ["finance", "day-closures"] });
    queryClient.invalidateQueries({ queryKey: ["finance", "system-totals"] });
    queryClient.invalidateQueries({ queryKey: ["finance", "overview-alerts"] });
  };
}

export function useInitializeCashRegister() {
  const invalidate = useInvalidateCashRegister();
  return useMutation({
    mutationFn: (payload: InitializeCashRegisterPayload) =>
      financeApi.initializeCashRegister(payload),
    onSuccess: invalidate,
  });
}

export function useOpenCashRegister() {
  const invalidate = useInvalidateCashRegister();
  return useMutation({
    mutationFn: (payload: OpenCashRegisterPayload) =>
      financeApi.openCashRegister(payload),
    onSuccess: invalidate,
  });
}

export function useRecordCashMovement() {
  const invalidate = useInvalidateCashRegister();
  return useMutation({
    mutationFn: (payload: RecordCashMovementPayload) =>
      financeApi.recordCashMovement(payload),
    onSuccess: invalidate,
  });
}

export function useConfirmCashMovementReceiver(businessDate: string) {
  const queryClient = useQueryClient();
  const { currentBranchId } = useBranchContext();
  return useMutation({
    mutationFn: ({
      movementId,
      receiverName,
      confirmationNote,
      idempotencyKey,
    }: {
      movementId: string;
      receiverName: string;
      confirmationNote?: string;
      idempotencyKey: string;
    }) =>
      financeApi.confirmCashMovementReceiver(movementId, {
        receiverName,
        confirmationNote,
        idempotencyKey,
      }),
    onSuccess: () => {
      if (currentBranchId) {
        queryClient.invalidateQueries({
          queryKey: ["finance", "cash-register", "movements", currentBranchId, businessDate],
        });
        queryClient.invalidateQueries({
          queryKey: ["finance", "cash-register", "status", currentBranchId, businessDate],
        });
        queryClient.invalidateQueries({
          queryKey: ["day-closures", { scope: "branch", branchId: currentBranchId }],
        });
      }
    },
  });
}

export function useCloseCashRegister() {
  const invalidate = useInvalidateCashRegister();
  return useMutation({
    mutationFn: (payload: CloseCashRegisterPayload) =>
      financeApi.closeCashRegister(payload),
    onSuccess: invalidate,
  });
}

export function useReturnClosureForCorrection() {
  const invalidate = useInvalidateCashRegister();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      financeApi.returnClosureForCorrection(id, reason),
    onSuccess: invalidate,
  });
}

export function useReopenApprovedClosure() {
  const invalidate = useInvalidateCashRegister();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      financeApi.reopenApprovedClosure(id, reason),
    onSuccess: invalidate,
  });
}

export function useResolveCarryForwardDrift() {
  const invalidate = useInvalidateCashRegister();
  return useMutation({
    mutationFn: ({ id, resolutionNote }: { id: string; resolutionNote: string }) =>
      financeApi.resolveCarryForwardDrift(id, resolutionNote),
    onSuccess: invalidate,
  });
}
