export interface SystemTotals {
  cash: number;
  card: number;
  upi: number;
  other: number;
  totalCollected: number;
  totalRefunded: number;
  netExpected: number;
}

export interface CorrectOpeningCashPayload {
  correctedOpeningCashPaise: number;
  correctionReason: string;
}

export interface SystemTotalsResponse {
  businessDate: string;
  branchTimezone: string;
  systemTotals: SystemTotals;
  alreadyClosed: boolean;
  existingClosureId?: string | null;
}

export interface PhysicalCounts {
  cash: number;
  card: number;
  upi: number;
  other: number;
  totalCounted?: number;
}

export interface Discrepancy {
  cashDelta: number;
  cardDelta: number;
  upiDelta: number;
  otherDelta: number;
  totalDelta: number;
  reason: string;
}

export interface DayClosure {
  id: string;
  businessDate: string;
  branchTimezone: string;
  branchId: { id: string; name: string; timezone?: string };
  systemTotals: SystemTotals;
  physicalCounts: PhysicalCounts;
  discrepancy: Discrepancy;
  reconciliationResult: "balanced" | "discrepant";
  status: "open" | "submitted" | "correction_required" | "approved" | "reopened";
  submittedBy?: { id?: string; _id?: string; name?: string; email?: string } | null;
  submittedAt?: string | null;
  approvedBy?: { id: string; name: string; email: string } | null;
  approvedAt?: string | null;
  managerNotes?: string;
  opening?: {
    openedBy?: { id?: string; _id?: string; name?: string; email?: string } | null;
    openedAt?: string | null;
    expectedOpeningCashPaise?: number;
    physicalOpeningCashPaise?: number;
    openingDeltaPaise?: number;
    openingDiscrepancyReason?: string;
    managerOverrideReason?: string;
  };
  revisionHistory?: Array<{
    revisionNumber: number;
    revisionType: "submitted_correction" | "approved_reopen";
    actorId?: { id?: string; _id?: string; name?: string; email?: string } | string;
    actionAt: string;
    reason: string;
    resubmittedBy?: { id?: string; _id?: string; name?: string; email?: string } | string | null;
    resubmittedAt?: string | null;
    reapprovedBy?: { id?: string; _id?: string; name?: string; email?: string } | string | null;
    reapprovedAt?: string | null;
  }>;
  createdAt: string;
  updatedAt: string;
}

export interface SubmitDayClosurePayload {
  businessDate: string;
  physicalCounts: {
    cash: number;
    card: number;
    upi: number;
    other: number;
  };
  discrepancyReason?: string;
}

export interface OperatingProfitReport {
  period: {
    startDate: string;
    endDate: string;
    timezone: string;
  };
  costCoverageNotice?: string;
  isCogsFullyValued?: boolean;
  inventoryCost?: {
    cogs: number;
    cogsPaise: number;
    valuedConsumptionUnits: number;
    unvaluedConsumptionUnits: number;
    unvaluedMovementsCount: number;
    isFullyValued: boolean;
  };
  grossRevenue: number;
  refunds: number;
  netRevenue: number;
  invoiceCount?: number;
  revenueStreams?: {
    services: number;
    retailProducts: number;
    memberships: number;
    subscriptions: number;
  };
  collections?: {
    cash: number;
    card: number;
    upi: number;
    other: number;
    totalCollected: number;
    netCollections: number;
  };
  operatingExpenses: Record<string, number> & { total: number };
  workforceCosts?: {
    finalizedGrossPayroll: number;
    approvedStaffCount: number;
    actualDisbursedPayroll?: number;
    disbursedPaymentsCount?: number;
  };
  operatingProfit: number;
  operatingResult?: number;
  operatingMarginPercentage: number;
}

export interface FinancialAlertsAndObligations {
  pendingExpenseApprovals: {
    count: number;
    totalAmount: number;
  };
  unreconciledClosures: {
    count: number;
    totalDiscrepancy: number;
  };
  outstandingSupplierInvoices: {
    count: number;
    totalUnpaidAmount: number;
  };
  outstandingPayrollObligations: {
    count: number;
    totalUnpaidAmount: number;
  };
}

export interface DayClosureQueryParams {
  page?: number;
  limit?: number;
  startDate?: string;
  endDate?: string;
  status?: string;
  reconciliationResult?: string;
}

export interface BranchPerformanceItem {
  branchId: string;
  branchName: string;
  branchCode?: string;
  timezone: string;
  grossRevenue: number;
  refunds: number;
  netRevenue: number;
  invoiceCount: number;
  revenueStreams?: {
    services: number;
    retailProducts: number;
    memberships: number;
    subscriptions: number;
  };
  collections?: {
    cash: number;
    card: number;
    upi: number;
    other: number;
    totalCollected: number;
    netCollections: number;
  };
  operatingExpenses: number;
  finalizedGrossPayroll: number;
  actualDisbursedPayroll: number;
  operatingResult: number;
  operatingMarginPercentage: number;
  unreconciledClosuresCount: number;
  pendingExpenseApprovalsCount: number;
}

export interface BranchPerformanceResponse {
  period: {
    startDate: string;
    endDate: string;
  };
  branches: BranchPerformanceItem[];
  consolidated: {
    grossRevenue: number;
    refunds: number;
    netRevenue: number;
    invoiceCount: number;
    totalCollected: number;
    operatingExpenses: number;
    finalizedGrossPayroll: number;
    actualDisbursedPayroll: number;
    operatingResult: number;
    operatingMarginPercentage: number;
  };
}

export interface FinancialTransaction {
  id: string;
  sourceType:
    | "customer_payment"
    | "customer_refund"
    | "expense"
    | "petty_cash"
    | "payroll_payment"
    | "supplier_payment";
  sourceId: string;
  branchId?: string;
  branchName?: string;
  eventDate: string;
  amount: number;
  direction: "inflow" | "outflow";
  method: string;
  category: string;
  referenceNumber: string;
  description: string;
  status: string;
  sourceReferenceId?: string;
  sourceModel?: string;
}

export interface FinancialTransactionsResponse {
  items: FinancialTransaction[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  summary: {
    totalInflow: number;
    totalOutflow: number;
    netCashFlow: number;
  };
}

export interface TransactionsQueryParams {
  startDate?: string;
  endDate?: string;
  type?: string;
  method?: string;
  search?: string;
  minAmount?: number;
  maxAmount?: number;
  page?: number;
  limit?: number;
}

export interface FinanceAuditItem {
  id: string;
  entityType: "day_closure" | "expense" | "petty_cash";
  action: string;
  timestamp: string;
  actorName: string;
  actorEmail?: string;
  branchName?: string;
  referenceNumber: string;
  amount?: number;
  noteOrReason?: string;
  details?: Record<string, unknown>;
}

export interface FinanceAuditResponse {
  items: FinanceAuditItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface AuditHistoryQueryParams {
  startDate?: string;
  endDate?: string;
  entityType?: string;
  page?: number;
  limit?: number;
}

export interface ReportQueryParams {
  reportType: "pnl_statement" | "tender_reconciliation" | "expense_breakdown" | "revenue_streams";
  startDate: string;
  endDate: string;
  format?: "json" | "csv";
}

export type FinancialReportsSummaryData = OperatingProfitReport;


// ─── Main Cash Register (Integer-Paise Contract) ───────────────────────────────

export type CashRegisterClosureStatus =
  | "open"
  | "submitted"
  | "correction_required"
  | "approved"
  | "reopened";

export type CashRegisterMovementType =
  | "transfer_to_safe"
  | "bank_deposit"
  | "owner_withdrawal";

export interface CashRegisterOpeningData {
  expectedOpeningCashPaise: number;
  physicalOpeningCashPaise?: number;
  openingDeltaPaise?: number;
  openingDiscrepancyPaise: number;
  openingDiscrepancyReason?: string;
  isInitialSetup: boolean;
  carriedForwardFromClosureId?: string;
  carriedForwardFromDate?: string;
  previousDayMissingOverride?: boolean;
  previousDayMissingOverrideReason?: string;
  previousClosureId?: string;
  correctionHistory?: Array<{
    originalExpectedOpeningCashPaise: number;
    originalPhysicalOpeningCashPaise: number;
    originalOpeningDeltaPaise: number;
    correctedExpectedOpeningCashPaise: number;
    correctedPhysicalOpeningCashPaise: number;
    correctedOpeningDeltaPaise: number;
    sourceClosureId: string;
    reason: string;
    correctedBy?: { _id?: string; name?: string } | string;
    correctedAt: string;
  }>;
  openedBy?: { _id?: string; name?: string } | string;
  openedAt?: string;
}

export interface CashRegisterSummaryData {
  cashSalesPaise: number;
  cashRefundsPaise: number;
  transfersOutPaise: number;
  expectedClosingCashPaise: number;
  physicalClosingCashPaise?: number;
  closingDiscrepancyPaise?: number;
  remainingCarryForwardCashPaise?: number;
}

export interface CarryForwardDriftData {
  hasUnresolvedDrift?: boolean;
  resolved?: boolean;
  resolvedBy?: { _id?: string; name?: string } | string;
  resolvedAt?: string;
  resolutionNote?: string;
  // Compatibility aliases retained for older API responses.
  hasDrift: boolean;
  expectedBeforeReopenPaise?: number;
  revisedPreviousClosingPaise?: number;
  revisedPreviousRemainingPaise?: number;
  driftPaise?: number;
  driftDeltaPaise?: number;
  status?: "none" | "pending_review" | "resolved";
}

export interface CashRegisterRevisionEntry {
  revisionNumber?: number;
  revisionType?: "submitted_correction" | "approved_reopen";
  action?: string;
  actorId?: { _id?: string; name?: string } | string;
  actorName?: string;
  reason?: string;
  timestamp?: string;
  previousSnapshot?: Record<string, unknown>;
}

export interface CashRegisterMovement {
  _id: string;
  branchId: string;
  businessDate: string;
  type: CashRegisterMovementType;
  amountPaise: number;
  destination: string;
  reason: string;
  referenceNumber?: string;
  receiverConfirmation?:
    | {
        confirmed?: boolean;
        receiverName?: string;
        confirmedByName?: string;
        confirmedByUserId?: string;
        confirmedAt?: string;
        confirmationNote?: string;
      }
    | null;
  performedBy?: { _id?: string; name?: string } | string;
  performedByName?: string;
  occurredAt: string;
  createdAt?: string;
}

export interface CashRegisterDayClosure {
  _id: string;
  branchId: string;
  businessDate: string;
  status: CashRegisterClosureStatus;
  reconciliationResult?: "balanced" | "discrepant";
  opening?: CashRegisterOpeningData;
  cashRegisterSummary?: CashRegisterSummaryData;
  carryForwardDrift?: CarryForwardDriftData;
  revisionHistory?: CashRegisterRevisionEntry[];
  systemTotals: {
    cash: number;
    card: number;
    upi: number;
    other: number;
    total: number;
    cashRefunds: number;
  };
  physicalCounts: {
    cash: number;
    card: number;
    upi: number;
    other: number;
    total: number;
  };
  discrepancies: {
    cash: number;
    card: number;
    upi: number;
    other: number;
    total: number;
  };
  discrepancy?: {
    cashDelta: number;
    cardDelta: number;
    upiDelta: number;
    otherDelta: number;
    totalDelta: number;
    reason: string;
  };
  discrepancyReason?: string;
  managerNotes?: string;
  submittedBy?: { _id?: string; name?: string } | string;
  submittedAt?: string;
  approvedBy?: { _id?: string; name?: string } | string;
  approvedAt?: string;
}

export interface CashRegisterStatusResponse {
  businessDate: string;
  timezone: string;
  isInitialized: boolean;
  legacyReference?: {
    closureId: string;
    businessDate: string;
    physicalCashPaise: number;
  } | null;
  expectedOpeningCashPaise: number;
  previousApprovedClosure?: {
    _id?: string;
    id?: string;
    businessDate: string;
    remainingRegisterCashPaise?: number;
    remainingCarryForwardCashPaise?: number;
  } | null;
  unresolvedPreviousClosures: Array<{
    _id: string;
    businessDate: string;
    status: string;
  }>;
  missingClosureDates: string[];
  currentClosure: CashRegisterDayClosure | null;
  liveTotalsPaise: {
    cashSalesPaise: number;
    cashRefundsPaise: number;
    transfersOutPaise: number;
    cardPaise: number;
    upiPaise: number;
    otherPaise: number;
  };
}

export interface InitializeCashRegisterPayload {
  businessDate: string;
  initialOpeningCashPaise: number;
  notes?: string;
  idempotencyKey?: string;
}

export interface OpenCashRegisterPayload {
  businessDate: string;
  physicalOpeningCashPaise: number;
  openingDiscrepancyReason?: string;
  managerOverrideReason?: string;
  idempotencyKey?: string;
}

export interface RecordCashMovementPayload {
  businessDate: string;
  type: CashRegisterMovementType;
  amountPaise: number;
  destination: string;
  reason: string;
  referenceNumber?: string;
  receiverConfirmation?:
    | {
        confirmed?: boolean;
        receiverName?: string;
        confirmedByName?: string;
        confirmedByUserId?: string;
        confirmedAt?: string;
        confirmationNote?: string;
      }
    | null;
  idempotencyKey: string;
}

export interface ConfirmCashMovementReceiverPayload {
  receiverName: string;
  confirmationNote?: string;
  idempotencyKey: string;
}

export interface CloseCashRegisterPayload {
  businessDate: string;
  physicalCountsPaise: {
    cashPaise: number;
    cardPaise: number;
    upiPaise: number;
    otherPaise: number;
  };
  discrepancyReason?: string;
  idempotencyKey?: string;
}

export interface CashRegisterMovementsResponse {
  businessDate: string;
  movements: CashRegisterMovement[];
  totalOutPaise: number;
}
