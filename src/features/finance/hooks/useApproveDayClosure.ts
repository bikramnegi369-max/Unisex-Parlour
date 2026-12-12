import { useMutation, useQueryClient } from "@tanstack/react-query";
import { broadcastCrossTabInvalidation } from "@/lib/api/crossTabSync";
import { financeApi } from "../api/finance.api";
import { useBranchContext } from "@/hooks/useBranchContext";

export function useApproveDayClosure() {
  const queryClient = useQueryClient();
  const { currentBranchId, getBranchQueryKey } = useBranchContext();

  return useMutation({
    mutationFn: ({ id, managerNotes }: { id: string; managerNotes?: string }) =>
      financeApi.approveDayClosure(id, managerNotes),
    onSuccess: (closure) => {
      queryClient.invalidateQueries({ queryKey: getBranchQueryKey("day-closures") });
      queryClient.invalidateQueries({ queryKey: getBranchQueryKey("financial-alerts") });
      queryClient.invalidateQueries({ queryKey: getBranchQueryKey("finance-audit-history") });
      queryClient.invalidateQueries({ queryKey: ["finance", "cash-register", "status", currentBranchId] });
      if (closure.businessDate) {
        queryClient.setQueryData(
          ["finance", "cash-register", "status", currentBranchId, closure.businessDate],
          (previous: unknown) => {
            if (!previous || typeof previous !== "object") return previous;
            return { ...(previous as object), currentClosure: closure };
          }
        );
        queryClient.invalidateQueries({
          queryKey: ["finance", "cash-register", "status", currentBranchId, closure.businessDate],
        });
      }
      broadcastCrossTabInvalidation("finance");
    },
  });
}
