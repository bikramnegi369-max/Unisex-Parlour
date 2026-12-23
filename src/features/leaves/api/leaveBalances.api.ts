import { apiClient } from "@/lib/api/axios";

export interface LeaveBalanceItemDTO {
  id: string | null;
  staffId: string;
  leavePolicyId: string;
  policyCode: string;
  policyName: string;
  isPaid: boolean;
  isPolicyActive: boolean;
  allowNegativeBalance: boolean;
  annualEntitlement: number;
  periodYear: number;
  openingBalance: number;
  credits: number;
  debits: number;
  adjustments: number;
  availableBalance: number;
  takenDays: number;
  totalAllocated: number;
  isProjected: boolean;
  updatedAt: string | null;
}

export interface StaffLeaveBalancesDTO {
  staff: {
    id: string;
    name: string;
    staffCode: string;
  };
  periodYear: number;
  totals: {
    paidAvailable: number;
    paidTaken: number;
    paidAllocated: number;
  };
  balances: LeaveBalanceItemDTO[];
}

export type LeaveLedgerEntryType =
  | "grant"
  | "deduction"
  | "restoration"
  | "adjustment";

export interface LeaveBalanceLedgerEntryDTO {
  id: string;
  staffId: string;
  leavePolicyId: string | null;
  policyCode: string | null;
  policyName: string | null;
  leaveId: string | null;
  leaveCode: string | null;
  leaveStatus: string | null;
  periodYear: number;
  entryType: LeaveLedgerEntryType;
  deltaDays: number;
  balanceAfter: number;
  reason: string | null;
  actorId: string | null;
  actorName: string | null;
  createdAt: string | null;
}

export interface StaffLeaveBalanceLedgerDTO {
  staff: {
    id: string;
    name: string;
    staffCode: string;
  };
  entries: LeaveBalanceLedgerEntryDTO[];
}

export interface AdjustLeaveBalancePayload {
  staffId: string;
  leavePolicyId: string;
  periodYear: number;
  deltaDays: number;
  reason: string;
  idempotencyKey: string;
}

export interface AdjustLeaveBalanceResult {
  duplicate: boolean;
  balance: LeaveBalanceItemDTO;
  entry: LeaveBalanceLedgerEntryDTO;
}

interface ApiEnvelope<T> {
  success: boolean;
  status: string;
  message: string;
  data: T;
}

export async function getStaffLeaveBalances(
  staffId: string,
  year: number,
  branchId?: string | null,
): Promise<StaffLeaveBalancesDTO> {
  const { data } = await apiClient.get<ApiEnvelope<StaffLeaveBalancesDTO>>(
    "/leaves/balances",
    {
      params: { staffId, year },
      branchScope:
        branchId && branchId !== "all"
          ? { type: "branch", branchId }
          : "organization",
    },
  );
  return data.data;
}

export async function getStaffLeaveBalanceLedger(
  staffId: string,
  options: { year?: number; leavePolicyId?: string | null; limit?: number } = {},
  branchId?: string | null,
): Promise<StaffLeaveBalanceLedgerDTO> {
  const params: Record<string, string | number> = { staffId };
  if (options.year) params.year = options.year;
  if (options.leavePolicyId) params.leavePolicyId = options.leavePolicyId;
  if (options.limit) params.limit = options.limit;

  const { data } = await apiClient.get<ApiEnvelope<StaffLeaveBalanceLedgerDTO>>(
    "/leaves/balances/ledger",
    {
      params,
      branchScope:
        branchId && branchId !== "all"
          ? { type: "branch", branchId }
          : "organization",
    },
  );
  return data.data;
}

export async function adjustStaffLeaveBalance(
  payload: AdjustLeaveBalancePayload,
): Promise<AdjustLeaveBalanceResult> {
  const { data } = await apiClient.post<ApiEnvelope<AdjustLeaveBalanceResult>>(
    "/leaves/balances/adjust",
    payload,
    {
      branchScope: "organization",
      headers: {
        "Idempotency-Key": payload.idempotencyKey,
      },
    },
  );
  return data.data;
}
