import { apiClient } from "@/lib/api/axios";
import type { PaginatedResponse } from "@/types/api.types";
import type {
  Leave,
  LeaveStatus,
  LeaveListQuery,
  CreateLeavePayload,
  UpdateLeavePayload,
  LeaveConflictAppointment,
} from "../types/leaves.types";

interface BackendLeaveDTO {
  id?: string;
  _id?: string;
  branchId?: string | { _id?: string; id?: string; name?: string };
  branchName?: string | null;
  staffId?: string;
  name?: string;
  leaveCode?: string;
  leaveType?: string;
  startDate?: string;
  endDate?: string;
  reason?: string;
  status?: LeaveStatus;
  submittedBy?: string | { _id?: string; id?: string; name?: string };
  submittedById?: string;
  submittedFor?: string;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
  reviewNote?: string | null;
  cancelledBy?: string | null;
  cancelledAt?: string | null;
  cancelReason?: string | null;
  isPartialDay?: boolean;
  dayPart?: "first_half" | "second_half" | "custom" | null;
  startTime?: string | null;
  endTime?: string | null;
  startAt?: string | null;
  endAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

interface BackendLeaveListResponse {
  success: boolean;
  status: string;
  message?: string;
  data: BackendLeaveDTO[];
  meta?: {
    total: number;
    page: string | number;
    limit: string | number;
    totalPages: number;
  };
}

interface BackendLeaveSingleResponse {
  success: boolean;
  status: string;
  message?: string;
  data: BackendLeaveDTO;
}

const normalizeLeave = (raw: BackendLeaveDTO): Leave => {
  const branchObj = typeof raw.branchId === "object" && raw.branchId !== null ? raw.branchId : null;
  const staffObj = typeof raw.staffId === "object" ? (raw.staffId as unknown as { _id?: string; name?: string }) : null;
  const submittedByObj = typeof raw.submittedBy === "object" ? (raw.submittedBy as unknown as { _id?: string; id?: string; name?: string }) : null;
  const submittedForObj = typeof raw.submittedFor === "object" ? (raw.submittedFor as unknown as { name?: string }) : null;
  const reviewedByObj = typeof raw.reviewedBy === "object" ? (raw.reviewedBy as unknown as { name?: string }) : null;
  const cancelledByObj = typeof raw.cancelledBy === "object" ? (raw.cancelledBy as unknown as { name?: string }) : null;

  return {
    id: raw.id || raw._id || "",
    branchId: typeof raw.branchId === "string" ? raw.branchId : branchObj?._id || branchObj?.id || "",
    branchName: raw.branchName ?? branchObj?.name ?? null,
    staffId: typeof raw.staffId === "string" ? raw.staffId : staffObj?._id || "",
    name: raw.name || staffObj?.name || "Self Service",
    leaveCode: raw.leaveCode || "",
    leaveType: raw.leaveType || "",
    startDate: raw.startDate || "",
    endDate: raw.endDate || "",
    reason: raw.reason || "",
    status: raw.status || "pending",
    submittedBy: typeof raw.submittedBy === "string" ? raw.submittedBy : submittedByObj?.name || "",
    submittedById: raw.submittedById || submittedByObj?._id || submittedByObj?.id || (typeof raw.submittedBy === "string" ? raw.submittedBy : undefined),
    submittedFor: typeof raw.submittedFor === "string" ? raw.submittedFor : submittedForObj?.name || "self",
    reviewedBy: typeof raw.reviewedBy === "string" ? raw.reviewedBy : reviewedByObj?.name || (raw.reviewedBy as string | null) || null,
    reviewedAt: raw.reviewedAt || null,
    reviewNote: raw.reviewNote || null,
    cancelledBy: typeof raw.cancelledBy === "string" ? raw.cancelledBy : cancelledByObj?.name || (raw.cancelledBy as string | null) || null,
    cancelledAt: raw.cancelledAt || null,
    cancelReason: raw.cancelReason || null,
    isPartialDay: Boolean(raw.isPartialDay),
    dayPart: raw.dayPart || null,
    startTime: raw.startTime || null,
    endTime: raw.endTime || null,
    startAt: raw.startAt || null,
    endAt: raw.endAt || null,
    createdAt: raw.createdAt || "",
    updatedAt: raw.updatedAt || "",
  };
};

export type LeaveApiScope = "current" | "all";

const resolveBranchScope = (scope: LeaveApiScope = "current") =>
  scope === "all" ? "organization" : "current";

export const getLeaves = async (
  params: LeaveListQuery = {},
  scope: LeaveApiScope = "current"
): Promise<PaginatedResponse<Leave>> => {
  const { data } = await apiClient.get<BackendLeaveListResponse>("/leaves", {
    params,
    branchScope: resolveBranchScope(scope),
  });

  return {
    ...data,
    data: (data.data || []).map(normalizeLeave),
  };
};

export const getLeave = async (
  id: string,
  scope: LeaveApiScope = "current"
): Promise<Leave> => {
  const { data } = await apiClient.get<BackendLeaveSingleResponse>(`/leaves/${id}`, {
    branchScope: resolveBranchScope(scope),
  });
  return normalizeLeave(data.data);
};

export const createLeave = async (payload: CreateLeavePayload): Promise<Leave> => {
  const { data } = await apiClient.post<BackendLeaveSingleResponse>("/leaves", payload, {
    branchScope: "current",
  });
  return normalizeLeave(data.data);
};

export const updateLeave = async (
  id: string,
  payload: UpdateLeavePayload,
  scope: LeaveApiScope = "current"
): Promise<Leave> => {
  const { data } = await apiClient.put<BackendLeaveSingleResponse>(`/leaves/${id}`, payload, {
    branchScope: resolveBranchScope(scope),
  });
  return normalizeLeave(data.data);
};

export const approveLeave = async (
  id: string,
  reviewNote?: string,
  scope: LeaveApiScope = "current"
): Promise<Leave> => {
  const { data } = await apiClient.post<BackendLeaveSingleResponse>(
    `/leaves/${id}/approve`,
    { reviewNote },
    { branchScope: resolveBranchScope(scope) }
  );
  return normalizeLeave(data.data);
};

export const rejectLeave = async (
  id: string,
  reviewNote: string,
  scope: LeaveApiScope = "current"
): Promise<Leave> => {
  const { data } = await apiClient.post<BackendLeaveSingleResponse>(
    `/leaves/${id}/reject`,
    { reviewNote },
    { branchScope: resolveBranchScope(scope) }
  );
  return normalizeLeave(data.data);
};

export const cancelLeave = async (
  id: string,
  cancelReason: string,
  scope: LeaveApiScope = "current"
): Promise<Leave> => {
  const { data } = await apiClient.post<BackendLeaveSingleResponse>(
    `/leaves/${id}/cancel`,
    { cancelReason },
    { branchScope: resolveBranchScope(scope) }
  );
  return normalizeLeave(data.data);
};

export const getLeaveConflicts = async (
  id: string,
  scope: LeaveApiScope = "current"
): Promise<{ count: number; conflicts: LeaveConflictAppointment[] }> => {
  const { data } = await apiClient.get<{
    data?: LeaveConflictAppointment[] | { count?: number; conflicts?: LeaveConflictAppointment[] };
    count?: number;
    conflicts?: LeaveConflictAppointment[];
  }>(`/leaves/${id}/conflicts`, {
    branchScope: resolveBranchScope(scope),
  });

  if (data?.data && !Array.isArray(data.data) && Array.isArray(data.data.conflicts)) {
    return {
      count: data.data.count ?? data.data.conflicts.length,
      conflicts: data.data.conflicts,
    };
  }
  if (Array.isArray(data?.data)) {
    return { count: data.data.length, conflicts: data.data };
  }
  if (Array.isArray(data?.conflicts)) {
    return {
      count: data.count ?? data.conflicts.length,
      conflicts: data.conflicts,
    };
  }
  return { count: 0, conflicts: [] };
};

