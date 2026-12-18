import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { useBranchContext } from "@/hooks/useBranchContext";
import { hasPermission } from "@/lib/permissions";
import { financeApi } from "../api/finance.api";
import { broadcastCrossTabInvalidation } from "@/lib/api/crossTabSync";
import type {
  CloseCashRegisterPayload,
  CorrectOpeningCashPayload,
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

function useInvalidateCashRegisterQueries(
  currentBranchId: string | null | undefined,
  businessDate?: string
) {
  const queryClient = useQueryClient();
  const { getBranchQueryKey } = useBranchContext();

  return (serverClosure?: unknown) => {
    // If no branch is selected or "all branches", skip branch-specific invalidation
    if (!currentBranchId || currentBranchId === "all") {
      return;
    }

    const closure = serverClosure as { businessDate?: string } | undefined;
    const affectedDate = closure?.businessDate || businessDate;

    if (affectedDate) {
      queryClient.setQueryData(
        ["finance", "cash-register", "status", currentBranchId, affectedDate],
        (previous: unknown) => {
          if (!previous || typeof previous !== "object") return previous;
          const status = previous as { currentClosure?: unknown };
          return serverClosure
            ? { ...status, currentClosure: serverClosure }
            : status;
        }
      );
    }

    // Invalidate cash-register status for this branch (both with and without business date)
    queryClient.invalidateQueries({
      queryKey: ["finance", "cash-register", "status", currentBranchId],
    });
    if (affectedDate) {
      queryClient.invalidateQueries({
        queryKey: ["finance", "cash-register", "status", currentBranchId, affectedDate],
      });
    }

    // Invalidate cash-register movements for this branch
    queryClient.invalidateQueries({
      queryKey: ["finance", "cash-register", "movements", currentBranchId],
    });
    if (businessDate) {
      queryClient.invalidateQueries({
        queryKey: ["finance", "cash-register", "movements", currentBranchId, businessDate],
      });
    }

    // Invalidate day-closures list for this branch
    queryClient.invalidateQueries({
      predicate: (query) => {
        const key = query.queryKey as unknown[];
        const scope = key[1] as { scope?: string; branchId?: string } | undefined;
        return key[0] === "day-closures" && 
               scope?.scope === "branch" && 
               scope?.branchId === currentBranchId;
      },
    });

    // Invalidate system-totals for this branch and business date
    if (affectedDate) {
      queryClient.invalidateQueries({
        queryKey: getBranchQueryKey("day-closure-system-totals", [{ businessDate: affectedDate }]),
      });
      queryClient.invalidateQueries({
        queryKey: ["finance", "system-totals", currentBranchId, affectedDate],
      });
    }

    // Invalidate financial alerts for this branch
    queryClient.invalidateQueries({
      predicate: (query) => {
        const key = query.queryKey as unknown[];
        const scope = key[1] as { scope?: string; branchId?: string } | undefined;
        return key[0] === "financial-alerts" &&
               scope?.scope === "branch" &&
               scope?.branchId === currentBranchId;
      },
    });
    queryClient.invalidateQueries({ queryKey: getBranchQueryKey("financial-alerts") });
    queryClient.invalidateQueries({ queryKey: ["finance", "overview-alerts", currentBranchId] });
    queryClient.invalidateQueries({ queryKey: getBranchQueryKey("finance-audit-history") });

    // Broadcast cross-tab invalidation
    broadcastCrossTabInvalidation("finance");
  };
}

export function useInitializeCashRegister() {
  const { currentBranchId } = useBranchContext();
  const invalidate = useInvalidateCashRegisterQueries(currentBranchId);
  return useMutation({
    mutationFn: (payload: InitializeCashRegisterPayload) =>
      financeApi.initializeCashRegister(payload),
    onSuccess: invalidate,
  });
}

export function useOpenCashRegister() {
  const { currentBranchId } = useBranchContext();
  const invalidate = useInvalidateCashRegisterQueries(currentBranchId);
  return useMutation({
    mutationFn: (payload: OpenCashRegisterPayload) =>
      financeApi.openCashRegister(payload),
    onSuccess: invalidate,
  });
}

export function useRecordCashMovement() {
  const { currentBranchId } = useBranchContext();
  const invalidate = useInvalidateCashRegisterQueries(currentBranchId);
  return useMutation({
    mutationFn: (payload: RecordCashMovementPayload) =>
      financeApi.recordCashMovement(payload),
    onSuccess: invalidate,
  });
}

export function useConfirmCashMovementReceiver(businessDate: string) {
  const { currentBranchId } = useBranchContext();
  const invalidate = useInvalidateCashRegisterQueries(currentBranchId, businessDate);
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
    onSuccess: invalidate,
  });
}

export function useCloseCashRegister() {
  const { currentBranchId } = useBranchContext();
  const invalidate = useInvalidateCashRegisterQueries(currentBranchId);
  return useMutation({
    mutationFn: (payload: CloseCashRegisterPayload) =>
      financeApi.closeCashRegister(payload),
    onSuccess: invalidate,
  });
}

export function useReturnClosureForCorrection() {
  const { currentBranchId } = useBranchContext();
  const invalidate = useInvalidateCashRegisterQueries(currentBranchId);
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      financeApi.returnClosureForCorrection(id, reason),
    onSuccess: invalidate,
  });
}

export function useReopenApprovedClosure() {
  const { currentBranchId } = useBranchContext();
  const invalidate = useInvalidateCashRegisterQueries(currentBranchId);
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      financeApi.reopenApprovedClosure(id, reason),
    onSuccess: invalidate,
  });
}

export function useResolveCarryForwardDrift() {
  const { currentBranchId } = useBranchContext();
  const invalidate = useInvalidateCashRegisterQueries(currentBranchId);
  return useMutation({
    mutationFn: ({ id, resolutionNote }: { id: string; resolutionNote: string }) =>
      financeApi.resolveCarryForwardDrift(id, resolutionNote),
    onSuccess: invalidate,
  });
}

export function useCorrectOpeningCash() {
  const { currentBranchId } = useBranchContext();
  const invalidate = useInvalidateCashRegisterQueries(currentBranchId);
  return useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: CorrectOpeningCashPayload;
    }) => financeApi.correctOpeningCash(id, payload),
    onSuccess: invalidate,
  });
}
