import { apiClient } from "@/lib/api/axios";
import {
  SystemTotalsResponse,
  DayClosure,
  SubmitDayClosurePayload,
  OperatingProfitReport,
  FinancialAlertsAndObligations,
  DayClosureQueryParams,
  BranchPerformanceResponse,
  FinancialTransactionsResponse,
  TransactionsQueryParams,
  FinanceAuditResponse,
  AuditHistoryQueryParams,
  ReportQueryParams,
  FinancialReportsSummaryData,
  CashRegisterStatusResponse,
  CashRegisterDayClosure,
  CashRegisterMovement,
  CashRegisterMovementsResponse,
  InitializeCashRegisterPayload,
  OpenCashRegisterPayload,
  RecordCashMovementPayload,
  ConfirmCashMovementReceiverPayload,
  CloseCashRegisterPayload,
  CorrectOpeningCashPayload,
} from "../types/finance.types";

export const financeApi = {
  getSystemTotals: async (businessDate: string) => {
    const res = await apiClient.get<{ success: boolean; data: SystemTotalsResponse }>(
      "/finance/day-closure/system-totals",
      {
        branchScope: "current",
        params: { businessDate },
      }
    );
    return res.data.data;
  },

  submitDayClosure: async (payload: SubmitDayClosurePayload) => {
    const res = await apiClient.post<{ success: boolean; data: DayClosure }>(
      "/finance/day-closure",
      payload,
      { branchScope: "current" }
    );
    return res.data.data;
  },

  approveDayClosure: async (id: string, managerNotes?: string) => {
    const res = await apiClient.patch<{ success: boolean; data: DayClosure }>(
      `/finance/day-closure/${id}/approve`,
      { managerNotes },
      { branchScope: "current" }
    );
    return res.data.data;
  },

  listDayClosures: async (params: DayClosureQueryParams = {}) => {
    const res = await apiClient.get<{
      success: boolean;
      items: DayClosure[];
      pagination: { page: number; limit: number; total: number; totalPages: number };
    }>("/finance/day-closure", {
      branchScope: "current",
      params,
    });
    return res.data;
  },

  getDayClosureById: async (id: string) => {
    const res = await apiClient.get<{ success: boolean; data: DayClosure }>(
      `/finance/day-closure/${id}`,
      { branchScope: "current" }
    );
    return res.data.data;
  },

  getOperatingProfit: async (startDate?: string, endDate?: string) => {
    const res = await apiClient.get<{ success: boolean; data: OperatingProfitReport }>(
      "/finance/operating-profit",
      {
        branchScope: "current",
        params: { startDate, endDate },
      }
    );
    return res.data.data;
  },

  getFinancialAlerts: async () => {
    const res = await apiClient.get<{ success: boolean; data: FinancialAlertsAndObligations }>(
      "/finance/overview-alerts",
      { branchScope: "current" }
    );
    return res.data.data;
  },

  getBranchPerformance: async (
    startDate?: string,
    endDate?: string,
    page?: number,
    limit?: number
  ) => {
    const res = await apiClient.get<{
      success: boolean;
      data: BranchPerformanceResponse & {
        pagination?: {
          page: number;
          limit: number;
          total: number;
          totalPages: number;
        };
      };
    }>(
      "/finance/branch-performance",
      {
        branchScope: "current",
        params: { startDate, endDate, page, limit },
      }
    );
    return res.data.data;
  },

  getTransactions: async (params: TransactionsQueryParams = {}) => {
    const res = await apiClient.get<FinancialTransactionsResponse>(
      "/finance/transactions",
      {
        branchScope: "current",
        params,
      }
    );
    return res.data;
  },

  getAuditHistory: async (params: AuditHistoryQueryParams = {}) => {
    const res = await apiClient.get<FinanceAuditResponse>(
      "/finance/audit-history",
      {
        branchScope: "current",
        params,
      }
    );
    return res.data;
  },

  getFinancialReports: async (params: ReportQueryParams) => {
    const res = await apiClient.get<{
      success: boolean;
      data: FinancialReportsSummaryData;
    }>("/finance/reports/summary", {
      branchScope: "current",
      params,
    });
    return res.data.data;
  },

  exportFinancialReport: async (params: ReportQueryParams) => {
    const res = await apiClient.get<string>("/finance/reports/export", {
      branchScope: "current",
      params: { ...params, format: "csv" },
      responseType: "text",
    });
    return res.data;
  },

  // ─── Main Cash Register (Integer-Paise Contract) ─────────────────────────

  getCashRegisterStatus: async (businessDate: string) => {
    const res = await apiClient.get<{
      success: boolean;
      data: CashRegisterStatusResponse;
    }>("/finance/cash-register/status", {
      branchScope: "current",
      params: { businessDate },
    });
    return res.data.data;
  },

  initializeCashRegister: async (payload: InitializeCashRegisterPayload) => {
    const res = await apiClient.post<{
      success: boolean;
      data: CashRegisterDayClosure;
    }>("/finance/cash-register/initialize", payload, {
      branchScope: "current",
    });
    return res.data.data;
  },

  openCashRegister: async (payload: OpenCashRegisterPayload) => {
    const res = await apiClient.post<{
      success: boolean;
      data: CashRegisterDayClosure;
    }>("/finance/cash-register/open", payload, {
      branchScope: "current",
    });
    return res.data.data;
  },

  getCashRegisterMovements: async (businessDate: string) => {
    const res = await apiClient.get<{
      success: boolean;
      data: CashRegisterMovementsResponse;
    }>("/finance/cash-register/movements", {
      branchScope: "current",
      params: { businessDate },
    });
    return res.data.data;
  },

  recordCashMovement: async (payload: RecordCashMovementPayload) => {
    const res = await apiClient.post<{
      success: boolean;
      data: CashRegisterMovement;
    }>("/finance/cash-register/movements", payload, {
      branchScope: "current",
    });
    return res.data.data;
  },

  confirmCashMovementReceiver: async (
    movementId: string,
    payload: ConfirmCashMovementReceiverPayload
  ) => {
    const res = await apiClient.post<{
      success: boolean;
      data: CashRegisterMovement;
      isIdempotentReplay: boolean;
    }>(
      `/finance/cash-register/movements/${movementId}/confirm-receiver`,
      payload,
      { branchScope: "current" }
    );
    return res.data;
  },

  closeCashRegister: async (payload: CloseCashRegisterPayload) => {
    const res = await apiClient.post<{
      success: boolean;
      data: CashRegisterDayClosure;
    }>("/finance/cash-register/close", payload, {
      branchScope: "current",
    });
    return res.data.data;
  },

  returnClosureForCorrection: async (id: string, reason: string) => {
    const res = await apiClient.post<{
      success: boolean;
      data: CashRegisterDayClosure;
    }>(
      `/finance/day-closure/${id}/return-for-correction`,
      { reason },
      { branchScope: "current" }
    );
    return res.data.data;
  },

  reopenApprovedClosure: async (id: string, reason: string) => {
    const res = await apiClient.post<{
      success: boolean;
      data: CashRegisterDayClosure;
    }>(
      `/finance/day-closure/${id}/reopen`,
      { reason },
      { branchScope: "current" }
    );
    return res.data.data;
  },

  resolveCarryForwardDrift: async (id: string, resolutionNote: string) => {
    const res = await apiClient.post<{
      success: boolean;
      data: CashRegisterDayClosure;
    }>(
      `/finance/day-closure/${id}/resolve-drift`,
      { resolutionNote },
      { branchScope: "current" }
    );
    return res.data.data;
  },

  correctOpeningCash: async (
    id: string,
    payload: CorrectOpeningCashPayload
  ) => {
    const res = await apiClient.post<{
      success: boolean;
      data: CashRegisterDayClosure;
    }>(
      `/finance/day-closure/${id}/correct-opening`,
      payload,
      { branchScope: "current" }
    );
    return res.data.data;
  },
};
