import { apiClient } from "@/lib/api/axios";
import type { PaginatedResponse, ApiResponse } from "@/types/api.types";
import type {
  Invoice,
  PaymentRecord,
  CreateInvoicePayload,
  UpdateDraftInvoicePayload,
  RecordPaymentPayload,
  VoidPaymentPayload,
  CancelInvoicePayload,
  InvoiceListQuery,
  InvoiceLineItem,
  InvoiceListResponseMeta,
  CustomerBillingSummary,
  AppliedDiscount,
  DiscountHistoryEntry,
  ApplyDiscountPayload,
  ModifyDiscountPayload,
  RemoveDiscountPayload,
  InvoiceDiscountMutationResult,
  ReturnInvoiceItemsPayload,
  RefundUnusedMembershipPayload,
  InvoiceCouponSnapshot,
  InvoiceAttributionCorrectionPayload,
  RequestInvoiceSubscriptionOtpResponse,
  VerifyInvoiceSubscriptionOtpPayload,
  ManualOverrideInvoiceSubscriptionPayload,
  FinalizeInvoicePayload,
  InvoiceSubscriptionVerificationSummary,
} from "../types/billing.types";
import { normalizeAppointment } from "@/features/appointments/api/appointments.api";
import type { Appointment } from "@/features/appointments/types/appointment.types";

export interface CheckoutQueueQuery {
  branchId?: string;
  customerId?: string;
  date?: string;
}

const toFlatId = (val: unknown): string => {
  if (!val) return "";
  if (typeof val === "string") return val;
  if (typeof val === "object" && val !== null) {
    const obj = val as Record<string, unknown>;
    if (typeof obj._id === "string") return obj._id;
    if (typeof obj.id === "string") return obj.id;
    return String(obj._id || obj.id || "");
  }
  return String(val);
};

export const normalizeAppliedCoupon = (rawInput: unknown): InvoiceCouponSnapshot | null => {
  if (!rawInput || typeof rawInput !== "object") return null;
  const raw = rawInput as Record<string, unknown>;
  const couponId = toFlatId(raw.couponId || raw._id || raw.id);
  if (!couponId) return null;

  return {
    couponId,
    code: typeof raw.code === "string" ? raw.code : "",
    codeUpper: typeof raw.codeUpper === "string" ? raw.codeUpper : (raw.code as string || "").toUpperCase(),
    discountType: (raw.discountType === "fixed" ? "fixed" : "percentage") as "fixed" | "percentage",
    discountValue: typeof raw.discountValue === "number" ? raw.discountValue : Number(raw.discountValue) || 0,
    calculatedDiscountAmount:
      typeof raw.calculatedDiscountAmount === "number"
        ? raw.calculatedDiscountAmount
        : Number(raw.calculatedDiscountAmount) || 0,
    appliedAt: (raw.appliedAt as string) || new Date().toISOString(),
    appliedBy: raw.appliedBy ? toFlatId(raw.appliedBy) : null,
    usageLedgerId: raw.usageLedgerId ? toFlatId(raw.usageLedgerId) : null,
  };
};

export const normalizeAppliedDiscount = (rawInput: unknown): AppliedDiscount => {
  const raw = (typeof rawInput === "object" && rawInput !== null ? rawInput : {}) as Record<string, unknown>;
  const id = toFlatId(raw._id || raw.id || raw.discountId);
  const level = (raw.discountLevel || raw.level || "invoice") as AppliedDiscount["level"];
  const type = (raw.discountType || raw.type || "fixed") as AppliedDiscount["type"];
  const enteredValue = typeof raw.enteredValue === "number" ? raw.enteredValue : Number(raw.enteredValue) || 0;
  const calculatedDiscount =
    typeof raw.calculatedDiscount === "number"
      ? raw.calculatedDiscount
      : typeof raw.amount === "number"
      ? raw.amount
      : typeof raw.calculatedAmount === "number"
      ? raw.calculatedAmount
      : enteredValue;

  const rawLineIds = Array.isArray(raw.lineIds)
    ? raw.lineIds.map((lid) => toFlatId(lid))
    : undefined;

  return {
    id,
    _id: id,
    discountId: id,
    level,
    discountLevel: level,
    type,
    discountType: type,
    lineId: raw.lineId ? toFlatId(raw.lineId) : null,
    lineIds: rawLineIds,
    name: typeof raw.name === "string" ? raw.name : undefined,
    enteredValue,
    calculatedDiscount,
    amount: calculatedDiscount,
    reason: typeof raw.reason === "string" ? raw.reason : "",
    appliedBy: raw.appliedBy ? toFlatId(raw.appliedBy) : undefined,
    appliedAt: typeof raw.appliedAt === "string" ? raw.appliedAt : undefined,
    calculationBasis:
      raw.calculationBasis === "post_loyalty" || raw.calculationBasis === "pre_loyalty"
        ? raw.calculationBasis
        : undefined,
  };
};

export const normalizeDiscountHistoryEntry = (rawInput: unknown): DiscountHistoryEntry => {
  const raw = (typeof rawInput === "object" && rawInput !== null ? rawInput : {}) as Record<string, unknown>;
  const id = toFlatId(raw.historyId || raw._id || raw.id);
  const discountLevel = (raw.discountLevel || raw.level || "invoice") as DiscountHistoryEntry["discountLevel"];
  const discountType = (raw.discountType || raw.type || "fixed") as DiscountHistoryEntry["discountType"];

  let performedBy: DiscountHistoryEntry["performedBy"] = "System";
  if (typeof raw.performedBy === "object" && raw.performedBy !== null) {
    const p = raw.performedBy as Record<string, unknown>;
    performedBy = {
      id: toFlatId(p._id || p.id),
      name: (p.name as string) || "Staff",
      email: (p.email as string) || undefined,
    };
  } else if (typeof raw.performedBy === "string") {
    performedBy = raw.performedBy;
  }

  const rawBefore = raw.beforeSnapshot || raw.snapshotBefore;
  const rawAfter = raw.afterSnapshot || raw.snapshotAfter;

  const rawLineIds = Array.isArray(raw.lineIds)
    ? raw.lineIds.map((lid) => toFlatId(lid))
    : undefined;

  const rawAllocations = Array.isArray(raw.allocations)
    ? raw.allocations.map((alloc: Record<string, unknown>) => ({
        lineId: toFlatId(alloc.lineId),
        lineName: typeof alloc.lineName === "string" ? alloc.lineName : undefined,
        allocatedAmount: typeof alloc.allocatedAmount === "number" ? alloc.allocatedAmount : 0,
      }))
    : undefined;

  return {
    id,
    _id: id,
    invoiceId: toFlatId(raw.invoiceId),
    discountId: toFlatId(raw.discountId),
    action: (raw.action as DiscountHistoryEntry["action"]) || "applied",
    discountLevel,
    discountType,
    lineId: raw.lineId ? toFlatId(raw.lineId) : null,
    lineIds: rawLineIds,
    lineName: typeof raw.lineName === "string" ? raw.lineName : undefined,
    allocations: rawAllocations,
    name: typeof raw.name === "string" ? raw.name : undefined,
    enteredValue: typeof raw.enteredValue === "number" ? raw.enteredValue : Number(raw.enteredValue) || 0,
    calculatedDiscount:
      typeof raw.calculatedDiscount === "number"
        ? raw.calculatedDiscount
        : typeof raw.calculatedAmount === "number"
        ? raw.calculatedAmount
        : typeof raw.amount === "number"
        ? raw.amount
        : 0,
    reason: typeof raw.reason === "string" ? raw.reason : "",
    performedBy,
    performedAt: (raw.performedAt as string) || (raw.createdAt as string) || new Date().toISOString(),
    beforeSnapshot: rawBefore as DiscountHistoryEntry["beforeSnapshot"],
    afterSnapshot: rawAfter as DiscountHistoryEntry["afterSnapshot"],
  };
};

export const normalizeInvoice = (rawInput: Record<string, unknown>): Invoice => {
  // If the backend wraps the invoice inside a "invoice" property (e.g. GET /billing/invoices/:id returns { invoice, payments })
  const raw =
    typeof rawInput.invoice === "object" && rawInput.invoice !== null
      ? (rawInput.invoice as Record<string, unknown>)
      : rawInput;

  const id = toFlatId(raw._id || raw.id);
  const organizationId = toFlatId(raw.organizationId);
  const branchId = toFlatId(raw.branchId);
  const customerId = toFlatId(raw.customerId);
  const appointmentId = toFlatId(raw.appointmentId);

  // Normalize customer summary (supporting customerId object, customerSnapshot, or customer)
  let customer = undefined;
  if (typeof raw.customerId === "object" && raw.customerId !== null) {
    const custObj = raw.customerId as Record<string, unknown>;
    customer = {
      id: customerId,
      name: (custObj.name as string) || "Customer",
      phone: (custObj.phone as string) || "",
      email: (custObj.email as string) || undefined,
    };
  } else if (typeof raw.customerSnapshot === "object" && raw.customerSnapshot !== null) {
    const snapObj = raw.customerSnapshot as Record<string, unknown>;
    customer = {
      id: customerId,
      name: (snapObj.name as string) || "Customer",
      phone: (snapObj.phone as string) || "",
      email: (snapObj.email as string) || undefined,
    };
  } else if (typeof raw.customer === "object" && raw.customer !== null) {
    const custObj = raw.customer as Record<string, unknown>;
    customer = {
      id: toFlatId(custObj.id || custObj._id || customerId),
      name: (custObj.name as string) || "Customer",
      phone: (custObj.phone as string) || "",
      email: (custObj.email as string) || undefined,
    };
  }

  // Normalize appointment summary (capturing appointmentCode directly from invoice or appointment object)
  const directAppointmentCode = (raw.appointmentCode as string) || undefined;
  let appointment = undefined;
  if (typeof raw.appointmentId === "object" && raw.appointmentId !== null) {
    const aptObj = raw.appointmentId as Record<string, unknown>;
    appointment = {
      id: appointmentId,
      appointmentCode: (aptObj.appointmentCode as string) || directAppointmentCode,
      date: (aptObj.date as string) || (aptObj.appointmentDate as string) || undefined,
      startTime: (aptObj.startTime as string) || (aptObj.timeSlot as string) || undefined,
    };
  } else if (typeof raw.appointment === "object" && raw.appointment !== null) {
    const aptObj = raw.appointment as Record<string, unknown>;
    appointment = {
      id: toFlatId(aptObj.id || aptObj._id || appointmentId),
      appointmentCode: (aptObj.appointmentCode as string) || directAppointmentCode,
      date: (aptObj.date as string) || (aptObj.appointmentDate as string) || undefined,
      startTime: (aptObj.startTime as string) || (aptObj.timeSlot as string) || undefined,
    };
  } else if (appointmentId || directAppointmentCode) {
    appointment = {
      id: appointmentId,
      appointmentCode: directAppointmentCode,
    };
  }

  // Normalize branch summary
  let branch = undefined;
  if (typeof raw.branchId === "object" && raw.branchId !== null) {
    const brObj = raw.branchId as Record<string, unknown>;
    branch = {
      id: branchId,
      name: (brObj.name as string) || "Branch",
      timezone: (brObj.timezone as string) || undefined,
    };
  } else if (typeof raw.branch === "object" && raw.branch !== null) {
    const brObj = raw.branch as Record<string, unknown>;
    branch = {
      id: toFlatId(brObj.id || brObj._id || branchId),
      name: (brObj.name as string) || "Branch",
      timezone: (brObj.timezone as string) || undefined,
    };
  }

  // Normalize line items: check both raw.lines (authoritative backend property) and raw.items
  const rawItems = Array.isArray(raw.lines)
    ? raw.lines
    : Array.isArray(raw.items)
    ? raw.items
    : [];

  const items: InvoiceLineItem[] = rawItems.map((itemRaw) => {
    const item = itemRaw as Record<string, unknown>;
    const lineType = (item.lineType as string) || (item.productId ? "product" : "service");
    const itemName = (item.name as string) || (item.productName as string) || (item.serviceName as string) || (lineType === "product" ? "Product" : "Service");
    const rawAppliedSub = item.appliedSubscriptionId ? toFlatId(item.appliedSubscriptionId) : null;
    const isCovered =
      Boolean(item.isCoveredBySubscription) ||
      Boolean(item.isRedeemedViaSubscription) ||
      Boolean(rawAppliedSub);

    const unitPrice = typeof item.unitPrice === "number" ? item.unitPrice : Number(item.price) || 0;
    const quantity = typeof item.quantity === "number" ? item.quantity : 1;
    const lineTotal = typeof item.lineTotal === "number" ? item.lineTotal : unitPrice * quantity;

    // If item has an applied subscription but backend returned 0 for subscriptionCoveredAmount, resolve it from unitPrice
    let subCoveredAmount =
      typeof item.subscriptionCoveredAmount === "number" ? item.subscriptionCoveredAmount : 0;
    if (isCovered && subCoveredAmount === 0) {
      subCoveredAmount = lineTotal;
    }

    const calculatedPayable = Math.max(0, lineTotal - subCoveredAmount);
    const customerPayable =
      typeof item.customerPayable === "number" && !isCovered
        ? item.customerPayable
        : calculatedPayable;

    const appliedDiscounts = Array.isArray(item.appliedDiscounts)
      ? item.appliedDiscounts.map(normalizeAppliedDiscount)
      : undefined;
    const rawAttribution =
      typeof item.attribution === "object" && item.attribution !== null
        ? (item.attribution as Record<string, unknown>)
        : {};
    const normalizeStaffSnapshot = (snapshot: unknown) => {
      if (typeof snapshot !== "object" || snapshot === null) return null;
      const staff = snapshot as Record<string, unknown>;
      const staffId = toFlatId(staff.staffId || staff._id || staff.id);
      if (!staffId) return null;
      return {
        staffId,
        name: typeof staff.name === "string" ? staff.name : "",
        staffCode: typeof staff.staffCode === "string" ? staff.staffCode : "",
      };
    };

    return {
      id: toFlatId(item._id || item.id),
      lineType,
      subscriptionId: item.subscriptionId ? toFlatId(item.subscriptionId) : undefined,
      subscriptionPlanId: item.subscriptionPlanId ? toFlatId(item.subscriptionPlanId) : undefined,
      membershipPlanId: item.membershipPlanId ? toFlatId(item.membershipPlanId) : undefined,
      membershipTierSnapshot:
        typeof item.membershipTierSnapshot === "string"
          ? item.membershipTierSnapshot
          : undefined,
      attribution: {
        performedBy: normalizeStaffSnapshot(rawAttribution.performedBy),
        soldBy: normalizeStaffSnapshot(rawAttribution.soldBy),
        renewalHandler: normalizeStaffSnapshot(rawAttribution.renewalHandler),
      },
      serviceId: item.serviceId ? toFlatId(item.serviceId) : undefined,
      serviceName: lineType === "service" ? itemName : undefined,
      productId: item.productId ? toFlatId(item.productId) : undefined,
      productName: lineType === "product" ? itemName : undefined,
      sku: typeof item.sku === "string" ? item.sku : undefined,
      stockUnit: typeof item.stockUnit === "string" ? item.stockUnit : undefined,
      name: itemName,
      duration: typeof item.duration === "number" ? item.duration : undefined,
      unitPrice,
      quantity,
      lineTotal,
      isCoveredBySubscription: isCovered,
      isRedeemedViaSubscription: isCovered,
      appliedSubscriptionId: rawAppliedSub,
      customerMembershipId: item.customerMembershipId
        ? toFlatId(item.customerMembershipId)
        : null,
      returnedQuantity:
        typeof item.returnedQuantity === "number" ? item.returnedQuantity : 0,
      subscriptionCode: typeof item.subscriptionCode === "string" ? item.subscriptionCode : null,
      subscriptionPlanName: typeof item.subscriptionPlanName === "string" ? item.subscriptionPlanName : null,
      subscriptionUsageId: item.subscriptionUsageId ? toFlatId(item.subscriptionUsageId) : null,
      subscriptionCoveredAmount: subCoveredAmount,
      isDiscountedByMembership:
        Boolean(item.isDiscountedByMembership) ||
        (typeof item.membershipDiscountAmount === "number" &&
          item.membershipDiscountAmount > 0),
      membershipDiscountAmount:
        typeof item.membershipDiscountAmount === "number"
          ? item.membershipDiscountAmount
          : 0,
      appliedCustomerMembershipId: item.appliedCustomerMembershipId
        ? toFlatId(item.appliedCustomerMembershipId)
        : null,
      membershipBenefitSourceLineId: item.membershipBenefitSourceLineId
        ? toFlatId(item.membershipBenefitSourceLineId)
        : null,
      customerPayable,
      appliedDiscounts,
      lineDiscountTotal:
        typeof item.lineDiscountTotal === "number"
          ? item.lineDiscountTotal
          : undefined,
      allocatedInvoiceDiscount:
        typeof item.allocatedInvoiceDiscount === "number"
          ? item.allocatedInvoiceDiscount
          : undefined,
      discountAmount:
        typeof item.discountAmount === "number"
          ? item.discountAmount
          : undefined,
      discountTotal:
        typeof item.discountTotal === "number"
          ? item.discountTotal
          : typeof item.lineDiscountTotal === "number"
          ? item.lineDiscountTotal
          : undefined,
    };
  });

  const rawSubtotal = typeof raw.subtotal === "number" ? raw.subtotal : 0;
  const rawDiscount = typeof raw.discountTotal === "number" ? raw.discountTotal : 0;
  const rawGross = typeof raw.grossPayable === "number" ? raw.grossPayable : Math.max(0, rawSubtotal - rawDiscount);

  // If top-level subscriptionCoveredAmount is 0 or missing, calculate sum of line-level subscription coverage
  const lineSubscriptionCoverage = items.reduce(
    (sum, item) => sum + (item.subscriptionCoveredAmount || 0),
    0,
  );
  const resolvedSubscriptionCovered =
    typeof raw.subscriptionCoveredAmount === "number" && raw.subscriptionCoveredAmount > 0
      ? raw.subscriptionCoveredAmount
      : lineSubscriptionCoverage;

  // Resolve payableAmount: if raw.payableAmount equals raw.grossPayable or raw.subtotal but subscription coverage exists, deduct it
  let resolvedPayable = typeof raw.payableAmount === "number" ? raw.payableAmount : 0;
  if (resolvedSubscriptionCovered > 0) {
    if (resolvedPayable === 0 || resolvedPayable >= rawGross) {
      resolvedPayable = Math.max(0, rawGross - resolvedSubscriptionCovered);
    }
  }

  const resolvedAmountPaid = typeof raw.amountPaid === "number" ? raw.amountPaid : 0;
  const resolvedAmountDue =
    typeof raw.amountDue === "number" && raw.amountDue !== (typeof raw.payableAmount === "number" ? raw.payableAmount : 0)
      ? raw.amountDue
      : Math.max(0, resolvedPayable - resolvedAmountPaid);

  return {
    id,
    invoiceNumber: (raw.invoiceNumber as string) || (id ? `#INV-${id.slice(-6).toUpperCase()}` : ""),
    organizationId,
    branchId,
    customerId,
    appointmentId,
    appointmentCode: directAppointmentCode,
    invoiceType:
      typeof raw.invoiceType === "string"
        ? (raw.invoiceType as Invoice["invoiceType"])
        : typeof raw.type === "string"
        ? (raw.type as Invoice["invoiceType"])
        : "service",
    status: (raw.status as Invoice["status"]) || "draft",
    paymentStatus: (raw.paymentStatus as Invoice["paymentStatus"]) || "unpaid",
    items,
    lines: items,
    subtotal: rawSubtotal,
    lineDiscountsTotal: typeof raw.lineDiscountsTotal === "number" ? raw.lineDiscountsTotal : undefined,
    invoiceDiscountsTotal: typeof raw.invoiceDiscountsTotal === "number" ? raw.invoiceDiscountsTotal : undefined,
    discountTotal: rawDiscount,
    grossPayable: rawGross,
    subscriptionCoveredAmount: resolvedSubscriptionCovered,
    coverageRevision:
      typeof raw.coverageRevision === "number" ? raw.coverageRevision : 0,
    subscriptionVerification:
      (rawInput.subscriptionVerification as InvoiceSubscriptionVerificationSummary) ||
      (raw.subscriptionVerification as InvoiceSubscriptionVerificationSummary) ||
      undefined,
    appliedDiscounts: (() => {
      const topLevelDiscounts = Array.isArray(raw.appliedDiscounts)
        ? raw.appliedDiscounts.map(normalizeAppliedDiscount)
        : [];
      const lineLevelDiscounts = items.flatMap((item) => item.appliedDiscounts || []);

      // Deduplicate discounts while strictly preserving the chronological order of application
      const discountMap = new Map<string, AppliedDiscount>();
      for (const d of [...topLevelDiscounts, ...lineLevelDiscounts]) {
        if (d.id && !discountMap.has(d.id)) {
          discountMap.set(d.id, d);
        }
      }

      if (discountMap.size === 0) return undefined;
      const list = Array.from(discountMap.values());

      // If appliedAt timestamp is available, sort chronologically so order matches application history
      const hasTimestamps = list.some((d) => Boolean(d.appliedAt));
      if (hasTimestamps) {
        list.sort((a, b) => {
          if (!a.appliedAt) return 1;
          if (!b.appliedAt) return -1;
          return new Date(a.appliedAt).getTime() - new Date(b.appliedAt).getTime();
        });
      }

      return list;
    })(),
    coupon: normalizeAppliedCoupon(raw.coupon),
    redeemLoyaltyPoints:
      typeof raw.redeemLoyaltyPoints === "number"
        ? raw.redeemLoyaltyPoints
        : typeof raw.loyaltyRedeemedPoints === "number"
        ? raw.loyaltyRedeemedPoints
        : typeof raw.loyaltyPointsRedeemed === "number"
        ? raw.loyaltyPointsRedeemed
        : undefined,
    loyaltyRedeemedPoints:
      typeof raw.loyaltyRedeemedPoints === "number"
        ? raw.loyaltyRedeemedPoints
        : typeof raw.redeemLoyaltyPoints === "number"
        ? raw.redeemLoyaltyPoints
        : typeof raw.loyaltyPointsRedeemed === "number"
        ? raw.loyaltyPointsRedeemed
        : undefined,
    loyaltyDiscountAmount:
      typeof raw.loyaltyDiscountAmount === "number"
        ? raw.loyaltyDiscountAmount
        : typeof raw.loyaltyDiscount === "number"
        ? raw.loyaltyDiscount
        : undefined,
    loyaltyPointsEarned:
      typeof raw.loyaltyPointsEarned === "number" ? raw.loyaltyPointsEarned : undefined,
    payableAmount: resolvedPayable,
    amountPaid: resolvedAmountPaid,
    amountDue: resolvedAmountDue,
    notes: (raw.notes as string) || "",
    finalizedAt: (raw.finalizedAt as string) || null,
    cancelledAt: (raw.cancelledAt as string) || null,
    cancellationReason: (raw.cancellationReason as string) || null,
    createdAt: (raw.createdAt as string) || new Date().toISOString(),
    updatedAt: (raw.updatedAt as string) || new Date().toISOString(),
    customer,
    appointment,
    branch,
    branding:
      (rawInput.branding as Invoice["branding"]) ||
      (raw.branding as Invoice["branding"]) ||
      undefined,
  };
};

export const normalizePayment = (raw: Record<string, unknown>): PaymentRecord => {
  const id = toFlatId(raw._id || raw.id);
  const invoiceId = toFlatId(raw.invoiceId);
  const organizationId = toFlatId(raw.organizationId);
  const branchId = toFlatId(raw.branchId);

  return {
    id,
    paymentNumber: (raw.paymentNumber as string) || (id ? `#PAY-${id.slice(-6).toUpperCase()}` : ""),
    invoiceId,
    organizationId,
    branchId,
    amount: typeof raw.amount === "number" ? raw.amount : Number(raw.amount) || 0,
    paymentMethod: (raw.paymentMethod as PaymentRecord["paymentMethod"]) || "cash",
    referenceNote: (raw.referenceNote as string) || "",
    status: (raw.status as PaymentRecord["status"]) || "recorded",
    paidAt: (raw.paidAt as string) || (raw.createdAt as string) || new Date().toISOString(),
    recordedBy: (raw.recordedBy as PaymentRecord["recordedBy"]) || undefined,
    voidedAt: (raw.voidedAt as string) || null,
    voidReason: (raw.voidReason as string) || null,
    voidedBy: (raw.voidedBy as PaymentRecord["voidedBy"]) || null,
    createdAt: (raw.createdAt as string) || new Date().toISOString(),
    updatedAt: (raw.updatedAt as string) || new Date().toISOString(),
    isIdempotentReplay:
      typeof raw.isIdempotentReplay === "boolean"
        ? raw.isIdempotentReplay
        : raw.isIdempotentReplay
        ? Boolean(raw.isIdempotentReplay)
        : undefined,
  };
};

export interface InvoicesResponse extends PaginatedResponse<Invoice> {
  meta?: InvoiceListResponseMeta;
}

export const normalizeBillingSummary = (
  raw?: unknown
): CustomerBillingSummary | undefined => {
  if (!raw || typeof raw !== "object") return undefined;
  const s = raw as Record<string, unknown>;

  const toSafeNum = (val: unknown): number => {
    if (typeof val === "number" && Number.isFinite(val)) return val;
    if (typeof val === "string") {
      const parsed = Number(val);
      if (Number.isFinite(parsed)) return parsed;
    }
    return 0;
  };

  return {
    totalInvoices: toSafeNum(s.totalInvoices),
    totalBilled: toSafeNum(s.totalBilled),
    totalPaid: toSafeNum(s.totalPaid),
    totalOutstanding: toSafeNum(s.totalOutstanding),
    ...(s.totalPlanWaived !== undefined ? { totalPlanWaived: toSafeNum(s.totalPlanWaived) } : {}),
  };
};

/**
 * Fetch invoices list. Uses branchScope: "current" so centralized axios sets X-Branch-Id.
 */
export async function getInvoices(
  query: InvoiceListQuery = {}
): Promise<InvoicesResponse> {
  const sanitizedParams = { ...query };
  if (sanitizedParams.branchId === "all") {
    delete sanitizedParams.branchId;
  }

  const { data } = await apiClient.get<{
    success: boolean;
    status: string;
    message?: string;
    data: Record<string, unknown>[];
    meta?: Record<string, unknown>;
  }>("/billing/invoices", {
    params: sanitizedParams,
    branchScope: "current",
  });

  let meta: InvoiceListResponseMeta | undefined = undefined;
  if (data.meta) {
    const rawMeta = data.meta;
    meta = {
      total: typeof rawMeta.total === "number" ? rawMeta.total : Number(rawMeta.total) || 0,
      page: (rawMeta.page as string | number) ?? 1,
      limit: (rawMeta.limit as string | number) ?? 10,
      totalPages:
        typeof rawMeta.totalPages === "number"
          ? rawMeta.totalPages
          : Number(rawMeta.totalPages) || 1,
      summary: normalizeBillingSummary(rawMeta.summary),
    };
  }

  return {
    success: data.success,
    status: data.status,
    message: data.message,
    data: (data.data || []).map(normalizeInvoice),
    meta,
  };
}

/**
 * Fetch server-authoritative POS checkout queue (unbilled in_progress & completed appointments)
 */
export async function getCheckoutQueue(query: CheckoutQueueQuery = {}): Promise<Appointment[]> {
  const { data } = await apiClient.get<ApiResponse<Record<string, unknown>[]>>(
    "/billing/checkout-queue",
    {
      params: query,
      branchScope: query.branchId ? { type: "branch", branchId: query.branchId } : "current",
    }
  );

  return (data.data || []).map((raw) => {
    const apt = normalizeAppointment(raw);
    if (!apt.branchId && query.branchId) {
      apt.branchId = query.branchId;
    }
    return apt;
  });
}

/**
 * Fetch single invoice by ID.
 */
export async function getInvoice(id: string): Promise<Invoice> {
  const { data } = await apiClient.get<ApiResponse<Record<string, unknown>>>(
    `/billing/invoices/${id}`,
    {
      branchScope: "current",
    }
  );

  return normalizeInvoice(data.data);
}

/**
 * Create a draft invoice from an appointment.
 * Backend contract expects `discount` on POST /billing/invoices (strips unknown fields like discountTotal).
 */
export async function createInvoice(payload: CreateInvoicePayload): Promise<Invoice> {
  const { discountTotal, ...rest } = payload;
  const backendPayload = {
    ...rest,
    ...(discountTotal !== undefined ? { discount: discountTotal } : {}),
  };

  const { data } = await apiClient.post<ApiResponse<Record<string, unknown>>>(
    "/billing/invoices",
    backendPayload,
    {
      branchScope: { type: "branch", branchId: payload.branchId },
    }
  );

  return normalizeInvoice(data.data);
}

/**
 * Update draft invoice discount and notes.
 */
export async function updateDraftInvoice(
  id: string,
  payload: UpdateDraftInvoicePayload
): Promise<Invoice> {
  const { data } = await apiClient.patch<ApiResponse<Record<string, unknown>>>(
    `/billing/invoices/${id}`,
    payload,
    {
      branchScope: payload.branchId
        ? { type: "branch", branchId: payload.branchId }
        : "current",
    }
  );

  return normalizeInvoice(data.data);
}

export async function correctInvoiceAttribution(
  id: string,
  payload: InvoiceAttributionCorrectionPayload,
): Promise<Invoice> {
  const { data } = await apiClient.patch<ApiResponse<Record<string, unknown>>>(
    `/billing/invoices/${id}/attributions`,
    payload,
    {
      branchScope: { type: "branch", branchId: payload.branchId },
    },
  );
  return normalizeInvoice(data.data);
}

/**
 * Request / resend OTP to authorize unverified subscription coverage on a draft invoice.
 */
export async function requestInvoiceSubscriptionOtp(
  id: string,
  branchId?: string
): Promise<RequestInvoiceSubscriptionOtpResponse> {
  const { data } = await apiClient.post<
    ApiResponse<RequestInvoiceSubscriptionOtpResponse>
  >(
    `/billing/invoices/${id}/subscription-otp/request`,
    branchId ? { branchId } : {},
    {
      branchScope: branchId ? { type: "branch", branchId } : "current",
    }
  );
  return data.data;
}

/**
 * Standalone OTP verification to create a durable invoice authorization prior to finalize.
 */
export async function verifyInvoiceSubscriptionOtp(
  id: string,
  payload: VerifyInvoiceSubscriptionOtpPayload
): Promise<{
  authorizationId: string;
  invoiceId: string;
  coverageHash: string;
  coverageRevision: number;
  verificationMethod: "otp";
  authorizedAt: string;
}> {
  const { data } = await apiClient.post<
    ApiResponse<{
      authorizationId: string;
      invoiceId: string;
      coverageHash: string;
      coverageRevision: number;
      verificationMethod: "otp";
      authorizedAt: string;
    }>
  >(`/billing/invoices/${id}/subscription-otp/verify`, payload, {
    branchScope: payload.branchId
      ? { type: "branch", branchId: payload.branchId }
      : "current",
  });
  return data.data;
}

/**
 * Permission-gated manual OTP override on a draft invoice.
 */
export async function applyInvoiceManualOverride(
  id: string,
  payload: ManualOverrideInvoiceSubscriptionPayload
): Promise<{
  authorizationId: string;
  invoiceId: string;
  coverageHash: string;
  coverageRevision: number;
  verificationMethod: "manual_override";
  reasonCode: string;
  reasonText: string;
  authorizedAt: string;
}> {
  const { data } = await apiClient.post<
    ApiResponse<{
      authorizationId: string;
      invoiceId: string;
      coverageHash: string;
      coverageRevision: number;
      verificationMethod: "manual_override";
      reasonCode: string;
      reasonText: string;
      authorizedAt: string;
    }>
  >(`/billing/invoices/${id}/subscription-otp/manual-override`, payload, {
    branchScope: payload.branchId
      ? { type: "branch", branchId: payload.branchId }
      : "current",
  });
  return data.data;
}

/**
 * Finalize an invoice. Financial figures become immutable.
 */
export async function finalizeInvoice(
  id: string,
  optionsOrBranchId?: string | FinalizeInvoicePayload
): Promise<Invoice> {
  const isStringBranch = typeof optionsOrBranchId === "string";
  const branchId = isStringBranch
    ? optionsOrBranchId
    : optionsOrBranchId?.branchId;
  const body: Record<string, unknown> = isStringBranch
    ? {}
    : { ...(optionsOrBranchId || {}) };
  if (!isStringBranch && body.branchId === undefined) {
    delete body.branchId;
  }

  const { data } = await apiClient.post<ApiResponse<Record<string, unknown>>>(
    `/billing/invoices/${id}/finalize`,
    body,
    {
      branchScope: branchId ? { type: "branch", branchId } : "current",
    }
  );

  return normalizeInvoice(data.data);
}

/**
 * Cancel an invoice (valid only if amountPaid === 0).
 */
export async function cancelInvoice(
  id: string,
  payload: CancelInvoicePayload = {}
): Promise<Invoice> {
  const { data } = await apiClient.post<ApiResponse<Record<string, unknown>>>(
    `/billing/invoices/${id}/cancel`,
    payload,
    {
      branchScope: payload.branchId
        ? { type: "branch", branchId: payload.branchId }
        : "current",
    }
  );

  return normalizeInvoice(data.data);
}

/**
 * Fetch payments recorded against an invoice.
 */
export async function getInvoicePayments(invoiceId: string): Promise<PaymentRecord[]> {
  const { data } = await apiClient.get<{
    success: boolean;
    status: string;
    message?: string;
    data: Record<string, unknown>[];
  }>(`/billing/invoices/${invoiceId}/payments`, {
    branchScope: "current",
  });

  return (data.data || []).map(normalizePayment);
}

/**
 * Record a payment against a finalized invoice.
 */
export async function recordPayment(
  invoiceId: string,
  payload: RecordPaymentPayload
): Promise<PaymentRecord> {
  const headers: Record<string, string> = {};
  if (payload.idempotencyKey) {
    headers["Idempotency-Key"] = payload.idempotencyKey;
    headers["X-Idempotency-Key"] = payload.idempotencyKey;
  }

  const { data } = await apiClient.post<ApiResponse<Record<string, unknown>>>(
    `/billing/invoices/${invoiceId}/payments`,
    payload,
    {
      branchScope: payload.branchId
        ? { type: "branch", branchId: payload.branchId }
        : "current",
      headers,
    }
  );

  const rawEnvelope = data.data || {};
  // Handle authoritative backend envelope { payment: {...}, invoice: {...}, isIdempotentReplay?: boolean }
  // while preserving backward compatibility if rawEnvelope is a flat payment object.
  const rawPayment =
    rawEnvelope.payment && typeof rawEnvelope.payment === "object"
      ? (rawEnvelope.payment as Record<string, unknown>)
      : rawEnvelope;

  const normalized = normalizePayment(rawPayment);

  // Preserve isIdempotentReplay from the envelope root or nested payment
  const isReplay =
    typeof rawEnvelope.isIdempotentReplay === "boolean"
      ? rawEnvelope.isIdempotentReplay
      : typeof rawPayment.isIdempotentReplay === "boolean"
      ? Boolean(rawPayment.isIdempotentReplay)
      : undefined;

  if (isReplay !== undefined) {
    normalized.isIdempotentReplay = isReplay;
  }

  return normalized;
}

/**
 * Void a previously recorded payment.
 */
export async function voidPayment(
  paymentId: string,
  payload: VoidPaymentPayload
): Promise<PaymentRecord> {
  const { data } = await apiClient.post<ApiResponse<Record<string, unknown>>>(
    `/billing/payments/${paymentId}/void`,
    payload,
    {
      branchScope: payload.branchId
        ? { type: "branch", branchId: payload.branchId }
        : "current",
    }
  );

  return normalizePayment(data.data);
}

/**
 * Fetch and download / preview official invoice PDF from GET /billing/invoices/:id/pdf.
 * Handles binary response and opens native PDF reader or triggers download.
 */
export async function downloadInvoicePdf(
  invoiceId: string,
  invoiceNumber: string,
  action: "open" | "download" = "open",
  branchId?: string
): Promise<void> {
  const response = await apiClient.get<Blob>(
    `/billing/invoices/${invoiceId}/pdf`,
    {
      responseType: "blob",
      branchScope: branchId
        ? { type: "branch", branchId }
        : "current",
    }
  );

  const blob = new Blob([response.data], { type: "application/pdf" });
  const objectUrl = window.URL.createObjectURL(blob);

  if (action === "open") {
    // Open in native browser tab (where user has 1-click native print and download)
    const newTab = window.open(objectUrl, "_blank");
    if (!newTab) {
      // If popup blocker stopped opening new tab, fallback to direct download anchor
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = `${invoiceNumber || "invoice"}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  } else {
    // Force direct file download
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = `${invoiceNumber || "invoice"}.pdf`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  // Revoke URL after a small delay so browser has time to load the PDF stream
  setTimeout(() => {
    window.URL.revokeObjectURL(objectUrl);
  }, 10000);
}

/**
 * Apply a line-level or invoice-level discount to a draft invoice.
 * POST /billing/invoices/:id/discounts
 */
export async function applyInvoiceDiscount(
  invoiceId: string,
  payload: ApplyDiscountPayload
): Promise<InvoiceDiscountMutationResult> {
  const { data } = await apiClient.post<ApiResponse<{
    invoice?: Record<string, unknown>;
    historyEntry?: Record<string, unknown>;
  } | Record<string, unknown>>>(
    `/billing/invoices/${invoiceId}/discounts`,
    payload,
    {
      branchScope: { type: "branch", branchId: payload.branchId },
    }
  );

  const rawData = data.data || {};
  const rawInvoice =
    "invoice" in rawData && rawData.invoice && typeof rawData.invoice === "object"
      ? (rawData.invoice as Record<string, unknown>)
      : rawData;

  const rawHistory =
    "historyEntry" in rawData && rawData.historyEntry && typeof rawData.historyEntry === "object"
      ? rawData.historyEntry
      : undefined;

  return {
    invoice: normalizeInvoice(rawInvoice),
    historyEntry: rawHistory ? normalizeDiscountHistoryEntry(rawHistory) : undefined,
  };
}

/**
 * Modify an existing discount value on a draft invoice.
 * PATCH /billing/invoices/:id/discounts/:discountId
 */
export async function modifyInvoiceDiscount(
  invoiceId: string,
  discountId: string,
  payload: ModifyDiscountPayload
): Promise<InvoiceDiscountMutationResult> {
  const { data } = await apiClient.patch<ApiResponse<{
    invoice?: Record<string, unknown>;
    historyEntry?: Record<string, unknown>;
  } | Record<string, unknown>>>(
    `/billing/invoices/${invoiceId}/discounts/${discountId}`,
    payload,
    {
      branchScope: { type: "branch", branchId: payload.branchId },
    }
  );

  const rawData = data.data || {};
  const rawInvoice =
    "invoice" in rawData && rawData.invoice && typeof rawData.invoice === "object"
      ? (rawData.invoice as Record<string, unknown>)
      : rawData;

  const rawHistory =
    "historyEntry" in rawData && rawData.historyEntry && typeof rawData.historyEntry === "object"
      ? rawData.historyEntry
      : undefined;

  return {
    invoice: normalizeInvoice(rawInvoice),
    historyEntry: rawHistory ? normalizeDiscountHistoryEntry(rawHistory) : undefined,
  };
}

/**
 * Remove an existing discount from a draft invoice.
 * DELETE /billing/invoices/:id/discounts/:discountId
 */
export async function removeInvoiceDiscount(
  invoiceId: string,
  discountId: string,
  payload: RemoveDiscountPayload
): Promise<InvoiceDiscountMutationResult> {
  const { data } = await apiClient.delete<ApiResponse<{
    invoice?: Record<string, unknown>;
    historyEntry?: Record<string, unknown>;
  } | Record<string, unknown>>>(
    `/billing/invoices/${invoiceId}/discounts/${discountId}`,
    {
      data: payload,
      branchScope: { type: "branch", branchId: payload.branchId },
    }
  );

  const rawData = data.data || {};
  const rawInvoice =
    "invoice" in rawData && rawData.invoice && typeof rawData.invoice === "object"
      ? (rawData.invoice as Record<string, unknown>)
      : rawData;

  const rawHistory =
    "historyEntry" in rawData && rawData.historyEntry && typeof rawData.historyEntry === "object"
      ? rawData.historyEntry
      : undefined;

  return {
    invoice: normalizeInvoice(rawInvoice),
    historyEntry: rawHistory ? normalizeDiscountHistoryEntry(rawHistory) : undefined,
  };
}

/**
 * Fetch discount audit history for an invoice.
 * GET /billing/invoices/:id/discount-history
 */
export async function getInvoiceDiscountHistory(
  invoiceId: string,
  branchId?: string
): Promise<DiscountHistoryEntry[]> {
  const { data } = await apiClient.get<ApiResponse<Record<string, unknown>[]>>(
    `/billing/invoices/${invoiceId}/discount-history`,
    {
      branchScope: branchId
        ? { type: "branch", branchId }
        : "current",
    }
  );

  return (data.data || []).map(normalizeDiscountHistoryEntry);
}

export async function returnInvoiceItems(
  invoiceId: string,
  payload: ReturnInvoiceItemsPayload
): Promise<Invoice> {
  const { idempotencyKey, ...requestPayload } = payload;
  const headers = {
    "Idempotency-Key": idempotencyKey,
    "X-Idempotency-Key": idempotencyKey,
  };
  const { data } = await apiClient.post<ApiResponse<Record<string, unknown>>>(
    `/billing/invoices/${invoiceId}/returns`,
    requestPayload,
    {
      branchScope: payload.branchId
        ? { type: "branch", branchId: payload.branchId }
        : "current",
      headers,
    }
  );

  const result = data.data || {};
  return normalizeInvoice(
    (result.invoice as Record<string, unknown> | undefined) || result
  );
}

export async function refundUnusedMembership(
  invoiceId: string,
  payload: RefundUnusedMembershipPayload,
): Promise<Invoice> {
  const { idempotencyKey, ...requestPayload } = payload;
  const { data } = await apiClient.post<ApiResponse<Record<string, unknown>>>(
    `/billing/invoices/${invoiceId}/membership-refunds`,
    requestPayload,
    {
      branchScope: { type: "branch", branchId: payload.branchId },
      headers: {
        "Idempotency-Key": idempotencyKey,
        "X-Idempotency-Key": idempotencyKey,
      },
    },
  );
  const result = data.data || {};
  return normalizeInvoice(
    (result.invoice as Record<string, unknown> | undefined) || result,
  );
}

export interface WalkInFulfillmentStatus {
  confirmedLineIds: string[];
}

export async function getWalkInFulfillmentStatus(
  invoiceId: string,
  branchId: string,
): Promise<WalkInFulfillmentStatus> {
  const { data } = await apiClient.get<ApiResponse<WalkInFulfillmentStatus>>(
    "/incentives/fulfillment",
    {
      params: { invoiceId },
      branchScope: { type: "branch", branchId },
    },
  );
  return data.data;
}

export async function confirmWalkInServiceFulfillment(payload: {
  invoiceId: string;
  lineIds: string[];
  reason: string;
  branchId: string;
}): Promise<void> {
  await apiClient.post<ApiResponse<unknown>>(
    "/incentives/fulfillment/confirm",
    {
      invoiceId: payload.invoiceId,
      lineIds: payload.lineIds,
      reason: payload.reason,
    },
    {
      branchScope: { type: "branch", branchId: payload.branchId },
    },
  );
}

export interface MembershipPlanItem {
  _id: string;
  id?: string;
  name: string;
  code: string;
  tier: string;
  price: number;
  validityDays: number;
  benefits?: {
    serviceDiscountPercentage: number;
    productDiscountPercentage: number;
    complimentaryPerks?: string[];
  };
  permittedBranchIds?: string[];
}

export async function getMembershipPlans(branchId?: string): Promise<MembershipPlanItem[]> {
  const { data } = await apiClient.get<ApiResponse<MembershipPlanItem[]>>("/billing/membership-plans", {
    params: branchId ? { branchId } : undefined,
    branchScope: "none",
  });
  return (data.data || []).map((p) => ({
    ...p,
    id: p._id || p.id || "",
  }));
}

/**
 * Apply a coupon to a draft invoice.
 * POST /billing/invoices/:id/coupons
 */
export async function applyCouponToInvoice(
  invoiceId: string,
  code: string,
  branchId?: string
): Promise<Invoice> {
  const { data } = await apiClient.post<ApiResponse<Record<string, unknown>>>(
    `/billing/invoices/${invoiceId}/coupons`,
    { code: code.trim().toUpperCase() },
    {
      branchScope: branchId
        ? { type: "branch", branchId }
        : "current",
    }
  );

  return normalizeInvoice(data.data);
}

/**
 * Remove an applied coupon from a draft invoice.
 * DELETE /billing/invoices/:id/coupons
 */
export async function removeCouponFromInvoice(
  invoiceId: string,
  branchId?: string
): Promise<Invoice> {
  const { data } = await apiClient.delete<ApiResponse<Record<string, unknown>>>(
    `/billing/invoices/${invoiceId}/coupons`,
    {
      branchScope: branchId
        ? { type: "branch", branchId }
        : "current",
    }
  );

  return normalizeInvoice(data.data);
}

export interface BenefitUsageEntry {
  usageId: string;
  invoiceId: string | null;
  invoiceNumber: string;
  branchName: string;
  date: string;
  itemName: string;
  quantity: number;
  consumedPaise: number;
  status: "consumed" | "pending";
  sourceType: string;
}

export interface BenefitAccountingEntry {
  lineId: string;
  entitlementId: string | null;
  entitlementType: "membership" | "subscription";
  name: string;
  originalNetPaidPaise: number;
  lifetimeConsumedPaise: number;
  pendingReservedUsagePaise: number;
  previouslySettledRefundsPaise: number;
  pendingRefundReservationsPaise: number;
  remainingRefundablePaise: number;
  reconciliationRequired: boolean;
  reconciliationReasons: string[];
  usageHistory: BenefitUsageEntry[];
}

export interface RefundContextResponse {
  invoiceId: string;
  invoiceNumber: string;
  invoiceDate?: string;
  invoiceStatus: string;
  invoicePaymentStatus: string;
  eligibility: {
    isEligible: boolean;
    message: string;
  };
  summary: {
    originalPayablePaise: number;
    completedPaymentsPaise: number;
    completedRefundsPaise: number;
    pendingReservedPaise: number;
    refundableBalancePaise: number;
    netRetainedPaise: number;
    derivedRefundStatus: string;
  };
  originalPayments?: Array<{
    id: string;
    paymentNumber: string;
    type: string;
    method: string;
    amountPaise: number;
    paymentDate: string;
  }>;
  refundableItems: Array<{
    lineId: string;
    lineType: "service" | "product" | "membership" | "subscription";
    name: string;
    quantity: number;
    returnedQuantity: number;
    remainingQuantity: number;
    customerPayablePaise: number;
    loyaltyAllocatedPaise: number;
    lineNetRemainingPaise: number;
    priorRefundedPaise?: number;
    pendingReservedPaise?: number;
    maxRefundablePaise: number;
    isEligible: boolean;
    ineligibilityReason: string | null;
    benefitSummary?: BenefitAccountingEntry | null;
  }>;
  benefitAccounting?: BenefitAccountingEntry[];
  reconciliationRequired?: boolean;
  reconciliationReasons?: string[];
  supportedRefundMethods: Array<"cash" | "card" | "upi" | "other">;
  refundHistory: Array<{
    _id: string;
    id: string;
    refundNumber: string;
    refundMode: "financial_only" | "item_linked";
    requestedAmountPaise: number;
    pendingAmountPaise: number;
    settledAmountPaise: number;
    paymentSettlementStatus: "pending" | "settled" | "failed" | "cancelled";
    status: string;
    reason: string;
    refundMethod: string;
    createdAt: string;
    domainReversals?: Record<
      string,
      { status: string; referenceIds?: string[]; errorMessage?: string }
    >;
  }>;
}

export interface RefundPreviewResponse {
  refundMode: "financial_only" | "item_linked";
  totalRefundAmountPaise: number;
  remainingRefundableBalancePaise: number;
  allocations: Array<{
    lineId: string;
    lineType: string;
    name: string;
    quantity: number;
    allocatedAmountPaise: number;
    loyaltyAllocatedPaise: number;
  }>;
  consequences: string[];
  warnings: string[];
  benefitAccounting?: BenefitAccountingEntry[];
  reconciliationRequired?: boolean;
  reconciliationReasons?: string[];
  customerExplanation?: string;
}

export async function getRefundContext(
  invoiceId: string,
  branchId?: string
): Promise<RefundContextResponse> {
  const { data } = await apiClient.get<ApiResponse<RefundContextResponse>>(
    `/billing/invoices/${invoiceId}/refund-context`,
    { branchScope: branchId ? { type: "branch", branchId } : "current" }
  );
  return data.data;
}

export async function previewRefund(
  invoiceId: string,
  payload: Record<string, unknown>,
  branchId?: string
): Promise<RefundPreviewResponse> {
  const { data } = await apiClient.post<ApiResponse<RefundPreviewResponse>>(
    `/billing/invoices/${invoiceId}/refunds/preview`,
    payload,
    { branchScope: branchId ? { type: "branch", branchId } : "current" }
  );
  return data.data;
}

export async function createRefundCase(
  invoiceId: string,
  payload: Record<string, unknown>,
  idempotencyKey: string,
  branchId?: string
): Promise<{ refundCase: Record<string, unknown>; idempotentReplay?: boolean }> {
  const { data } = await apiClient.post<
    ApiResponse<{ refundCase: Record<string, unknown>; idempotentReplay?: boolean }>
  >(`/billing/invoices/${invoiceId}/refunds`, payload, {
    headers: { "Idempotency-Key": idempotencyKey },
    branchScope: branchId ? { type: "branch", branchId } : "current",
  });
  return data.data;
}

export async function settleRefundCase(
  invoiceId: string,
  refundCaseId: string,
  payload: Record<string, unknown>,
  idempotencyKey: string,
  branchId?: string
): Promise<{ refundCase: Record<string, unknown>; refundPayment: Record<string, unknown> }> {
  const { data } = await apiClient.post<
    ApiResponse<{ refundCase: Record<string, unknown>; refundPayment: Record<string, unknown> }>
  >(`/billing/invoices/${invoiceId}/refunds/${refundCaseId}/settle`, payload, {
    headers: { "Idempotency-Key": idempotencyKey },
    branchScope: branchId ? { type: "branch", branchId } : "current",
  });
  return data.data;
}

export async function retryRefundReversals(
  invoiceId: string,
  refundCaseId: string,
  branchId?: string
): Promise<{ refundCase: Record<string, unknown>; status: string }> {
  const { data } = await apiClient.post<
    ApiResponse<{ refundCase: Record<string, unknown>; status: string }>
  >(
    `/billing/invoices/${invoiceId}/refunds/${refundCaseId}/retry-reversals`,
    { branchId },
    { branchScope: branchId ? { type: "branch", branchId } : "current" }
  );
  return data.data;
}
