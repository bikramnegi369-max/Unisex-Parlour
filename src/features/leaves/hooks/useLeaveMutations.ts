import { useMutation, useQueryClient } from "@tanstack/react-query";
import { broadcastCrossTabInvalidation } from "@/lib/api/crossTabSync";
import {
  createLeave,
  updateLeave,
  approveLeave,
  rejectLeave,
  cancelLeave,
  type LeaveApiScope,
} from "../api/leaves.api";
import { useBranchContext } from "@/hooks/useBranchContext";
import type {
  CreateLeavePayload,
  UpdateLeavePayload,
} from "../types/leaves.types";

export function useCreateLeave() {
  const queryClient = useQueryClient();
  const { getBranchQueryKey } = useBranchContext();

  return useMutation({
    mutationFn: (payload: CreateLeavePayload) => createLeave(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: getBranchQueryKey("leaves") });
      queryClient.invalidateQueries({ queryKey: ["leaves", { scope: "organization" }] });
      queryClient.invalidateQueries({ queryKey: ["dashboard", "alerts"] });
      broadcastCrossTabInvalidation("leaves");
      broadcastCrossTabInvalidation("appointments");
    },
  });
}

interface UpdateLeaveParams {
  id: string;
  payload: UpdateLeavePayload;
  scope?: LeaveApiScope;
}

export function useUpdateLeave() {
  const queryClient = useQueryClient();
  const { getBranchQueryKey } = useBranchContext();

  return useMutation({
    mutationFn: ({ id, payload, scope }: UpdateLeaveParams) =>
      scope ? updateLeave(id, payload, scope) : updateLeave(id, payload),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: getBranchQueryKey("leaves") });
      queryClient.invalidateQueries({
        queryKey: getBranchQueryKey("leave", [data.id]),
      });
      queryClient.invalidateQueries({ queryKey: ["leaves", { scope: "organization" }] });
      queryClient.invalidateQueries({ queryKey: ["leave", { scope: "organization" }, data.id] });
      broadcastCrossTabInvalidation("leaves");
      broadcastCrossTabInvalidation("appointments");
    },
  });
}

export function useApproveLeave() {
  const queryClient = useQueryClient();
  const { getBranchQueryKey } = useBranchContext();

  return useMutation({
    mutationFn: ({ id, reviewNote, scope }: { id: string; reviewNote?: string; scope?: LeaveApiScope }) =>
      scope ? approveLeave(id, reviewNote, scope) : approveLeave(id, reviewNote),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: getBranchQueryKey("leaves") });
      queryClient.invalidateQueries({
        queryKey: getBranchQueryKey("leave", [data.id]),
      });
      queryClient.invalidateQueries({ queryKey: ["leaves", { scope: "organization" }] });
      queryClient.invalidateQueries({ queryKey: ["leave", { scope: "organization" }, data.id] });
      queryClient.invalidateQueries({ queryKey: ["dashboard", "alerts"] });
      broadcastCrossTabInvalidation("leaves");
      broadcastCrossTabInvalidation("appointments");
    },
  });
}

export function useRejectLeave() {
  const queryClient = useQueryClient();
  const { getBranchQueryKey } = useBranchContext();

  return useMutation({
    mutationFn: ({ id, reviewNote, scope }: { id: string; reviewNote: string; scope?: LeaveApiScope }) =>
      scope ? rejectLeave(id, reviewNote, scope) : rejectLeave(id, reviewNote),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: getBranchQueryKey("leaves") });
      queryClient.invalidateQueries({
        queryKey: getBranchQueryKey("leave", [data.id]),
      });
      queryClient.invalidateQueries({ queryKey: ["leaves", { scope: "organization" }] });
      queryClient.invalidateQueries({ queryKey: ["leave", { scope: "organization" }, data.id] });
      queryClient.invalidateQueries({ queryKey: ["dashboard", "alerts"] });
      broadcastCrossTabInvalidation("leaves");
      broadcastCrossTabInvalidation("appointments");
    },
  });
}

export function useCancelLeave() {
  const queryClient = useQueryClient();
  const { getBranchQueryKey } = useBranchContext();

  return useMutation({
    mutationFn: ({ id, cancelReason, scope }: { id: string; cancelReason: string; scope?: LeaveApiScope }) =>
      scope ? cancelLeave(id, cancelReason, scope) : cancelLeave(id, cancelReason),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: getBranchQueryKey("leaves") });
      queryClient.invalidateQueries({
        queryKey: getBranchQueryKey("leave", [data.id]),
      });
      queryClient.invalidateQueries({ queryKey: ["leaves", { scope: "organization" }] });
      queryClient.invalidateQueries({ queryKey: ["leave", { scope: "organization" }, data.id] });
      queryClient.invalidateQueries({ queryKey: ["dashboard", "alerts"] });
      broadcastCrossTabInvalidation("leaves");
      broadcastCrossTabInvalidation("appointments");
    },
  });
}
