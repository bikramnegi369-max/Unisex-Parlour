import type { PaginatedResponse } from "@/types/api.types";

export type AppointmentStatus =
  | "scheduled"
  | "in_progress"
  | "completed"
  | "cancelled"
  | "no_show";

export type BookingType = "advance" | "walk_in";

export type ReminderChannelStatus =
  | "pending"
  | "scheduled"
  | "processing"
  | "sent"
  | "failed"
  | "cancelled";

export type ReminderAggregateStatus =
  | "pending"
  | "scheduled"
  | "processing"
  | "sent"
  | "partial_delivery"
  | "failed"
  | "cancelled";

export interface AppointmentReminderChannelState {
  status: ReminderChannelStatus;
  sentAt?: string | null;
  failedAt?: string | null;
  failureReason?: string | null;
}

export interface AppointmentServiceSnapshot {
  serviceId?: string | null;
  name: string;
  duration: number; // in minutes
  price: number;
  category?: string;
  isCustom?: boolean;
  serviceType?: "registered" | "custom";
  _id?: string;
  id?: string;
  appliedSubscriptionId?: string | null;
  subscriptionOptOut?: boolean;
  subscriptionCode?: string | null;
  subscriptionPlanName?: string | null;
  isRedeemedViaSubscription?: boolean;
  subscriptionUsageId?: string | null;
  appliedCustomerMembershipId?: string | null;
  membershipOptOut?: boolean;
  membershipCode?: string | null;
  membershipDiscountAmount?: number;
  membershipDiscountPercentage?: number;
  bufferMinutes?: number;
}

export interface AppointmentPricing {
  subtotal: number;
  discount?: number;
  total: number;
}

export interface AppointmentCancellation {
  cancelledAt?: string | null;
  cancelledBy?: string | null;
  reason?: string | null;
}

export interface AppointmentReminder {
  enabled: boolean;
  channel: "email" | "sms" | "both";
  offsetMinutes: number;
  sendAt?: string | null;
  status: ReminderAggregateStatus;
  sentAt?: string | null;
  failedAt?: string | null;
  failureReason?: string | null;
  email?: AppointmentReminderChannelState;
  sms?: AppointmentReminderChannelState;
}

export interface CustomerSummary {
  id: string;
  name: string;
  phone: string;
  email?: string;
}

export interface StaffSummary {
  id: string;
  name: string;
  role?: string;
}

export interface BranchSummary {
  id: string;
  name: string;
  timezone?: string;
}

export interface Appointment {
  id: string;
  appointmentCode?: string;
  organizationId: string;
  branchId: string;
  customerId: string;
  serviceIds: string[];
  services: AppointmentServiceSnapshot[];
  staffId?: string | null;
  bookingType: BookingType;
  status: AppointmentStatus;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime?: string; // HH:mm
  totalDuration?: number; // in minutes
  startAt?: string; // ISO Datetime
  endAt?: string; // ISO Datetime
  bufferMinutes?: number; // Turnaround/cleanup buffer after service end (minutes)
  blockedEndAt?: string | null; // Occupied end instant (endAt + bufferMinutes)
  bufferSource?: string;
  notes?: string;
  cancellationReason?: string;
  cancellation?: AppointmentCancellation;
  completedAt?: string;
  cancelledAt?: string;
  reminder?: AppointmentReminder;
  pricing?: AppointmentPricing;
  createdAt: string;
  updatedAt: string;
  // Populated optional references from backend
  customer?: CustomerSummary;
  staff?: StaffSummary | null;
  branch?: BranchSummary;
  invoiceId?: string;
  invoice?: {
    id?: string;
    _id?: string;
    invoiceNumber?: string;
    status?: string;
    paymentStatus?: string;
    grandTotal?: number;
    balanceDue?: number;
  };
}

export interface RegisteredServiceItem {
  serviceType: "registered";
  serviceId: string;
  customPrice?: number;
  appliedSubscriptionId?: string | null;
  appliedCustomerMembershipId?: string | null;
}

export interface CustomServiceItem {
  serviceType: "custom";
  name: string;
  duration: number; // in minutes (1–720)
  price: number; // Customer-agreed price (>= 0)
  appliedCustomerMembershipId?: string | null;
  _id?: string;
  id?: string;
}

export type AppointmentServiceItem = RegisteredServiceItem | CustomServiceItem;

export type CreateAppointmentServiceItem =
  | AppointmentServiceItem
  | {
      serviceType?: "registered";
      serviceId: string;
      customPrice?: number;
      appliedSubscriptionId?: string | null;
      appliedCustomerMembershipId?: string | null;
    }
  | {
      serviceType: "custom";
      name: string;
      duration: number;
      price: number;
      appliedCustomerMembershipId?: string | null;
      _id?: string;
      id?: string;
    };

export interface CreateAppointmentPayload {
  branchId: string; // Authoritative mutation target branch
  customerId: string;
  services?: CreateAppointmentServiceItem[];
  serviceIds?: string[];
  staffId?: string | null;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  bookingType: BookingType;
  allowAfterHours?: boolean;
  discount?: number;
  notes?: string;
  reminder?: {
    enabled: boolean;
    channel: "email" | "sms" | "both";
    offsetMinutes: number;
  };
}

export interface TriggerReminderPayload {
  branchId: string;
}

export interface UpdateAppointmentPayload {
  branchId: string;
  notes?: string;
  customerId?: string;
}

export interface RescheduleAppointmentPayload {
  branchId: string; // Same-branch check invariant
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  reason?: string;
}

export interface AssignStaffPayload {
  branchId: string;
  staffId: string | null;
}

export interface UpdateAppointmentStatusPayload {
  branchId: string;
  status: AppointmentStatus;
  cancellationReason?: string;
  reason?: string;
  forceEarlyStart?: boolean;
  allowOverdueStaffOverride?: boolean;
}

export interface StaffOverdueConflictData {
  conflictType: "STAFF_OVERDUE_APPOINTMENT";
  overdueAppointmentCode?: string;
  overdueScheduledEndTime?: string;
  overdueMinutes?: number;
  requiresOverride?: boolean;
  message?: string;
}

export interface RegisteredServiceModificationItem {
  serviceType?: "registered";
  serviceId: string;
  customPrice?: number;
  appliedSubscriptionId?: string | null;
  appliedCustomerMembershipId?: string | null;
}

export interface CustomServiceModificationItem {
  serviceType: "custom";
  name: string;
  duration: number;
  price: number;
  appliedCustomerMembershipId?: string | null;
  _id?: string;
  id?: string;
}

export type ServiceModificationItem =
  | RegisteredServiceModificationItem
  | CustomServiceModificationItem
  | {
      serviceType?: "registered" | "custom";
      serviceId?: string;
      name?: string;
      duration?: number;
      price?: number;
      customPrice?: number;
      appliedSubscriptionId?: string | null;
      _id?: string;
      id?: string;
    };

export interface ServiceModificationPreviewPayload {
  branchId: string;
  services: ServiceModificationItem[];
  discount?: number;
}

export interface CascadeAffectedAppointment {
  id: string;
  appointmentCode?: string;
  originalStartTime: string;
  proposedStartTime: string;
  originalEndTime?: string;
  proposedEndTime?: string;
  customerName?: string;
  staffName?: string;
}

export interface CascadeConflict {
  type?: "staff_leave" | "operating_hours" | "overlap" | "buffer_violation" | "other" | string;
  message?: string;
  reason?: string;
  actionRequired?: string;
  appointmentId?: string;
  appointmentCode?: string;
  isBlocking?: boolean;
  code?: string;
  field?: string;
  details?: string;
}

export interface ServiceModificationPreviewData {
  previewToken: string;
  appointmentId?: string;
  canCommit: boolean;
  requiresManagerOverride?: boolean;
  initiatingAppointment: {
    id: string;
    totalDuration: number;
    proposedStartTime: string;
    proposedEndTime: string;
    pricing: {
      subtotal: number;
      discount?: number;
      total: number;
    };
    services?: Array<{
      serviceId?: string | null;
      name: string;
      duration: number;
      price: number;
      appliedSubscriptionId?: string | null;
      serviceType?: "registered" | "custom";
      isCustom?: boolean;
      appliedCustomerMembershipId?: string | null;
      membershipCode?: string | null;
      membershipDiscountAmount?: number;
      membershipDiscountPercentage?: number;
    }>;
  };
  duration?: number;
  endTime?: string;
  pricing?: {
    subtotal: number;
    discount?: number;
    total: number;
  };
  services?: Array<{
    serviceId?: string | null;
    name: string;
    duration: number;
    price: number;
    appliedSubscriptionId?: string | null;
    serviceType?: "registered" | "custom";
    isCustom?: boolean;
    appliedCustomerMembershipId?: string | null;
    membershipCode?: string | null;
    membershipDiscountAmount?: number;
    membershipDiscountPercentage?: number;
  }>;
  affectedAppointments?: CascadeAffectedAppointment[];
  shiftedAppointments?: CascadeAffectedAppointment[];
  conflicts?: CascadeConflict[];
}

export interface ServiceModificationPreviewResponse {
  success: boolean;
  message?: string;
  data: ServiceModificationPreviewData;
}

export interface ServiceModificationCommitPayload {
  branchId: string;
  previewToken: string;
  services: ServiceModificationItem[];
  discount?: number;
  managerOverrideReason?: string;
}

export interface ServiceModificationCommitResponse {
  success: boolean;
  message?: string;
  data: Appointment;
  affectedAppointmentIds?: string[];
  shiftedAppointments?: CascadeAffectedAppointment[];
}

export interface DeleteAppointmentPayload {
  branchId: string;
}

export interface AppointmentListQuery {
  page?: number;
  limit?: number;
  search?: string;
  branchId?: string;
  status?: AppointmentStatus | "all";
  bookingType?: BookingType | "all";
  customerId?: string;
  staffId?: string;
  serviceId?: string;
  serviceIds?: string[];
  date?: string;
  startDate?: string;
  endDate?: string;
}

export type AppointmentListResponse = PaginatedResponse<Appointment>;

export interface AppointmentDetailsResponse {
  success: boolean;
  status: string;
  message: string;
  data: Appointment;
}

export interface AppointmentMutateResponse {
  success: boolean;
  status: string;
  message: string;
  data: Appointment;
}

export interface RequestConsumptionOtpPayload {
  branchId: string;
}

export interface RequestConsumptionOtpData {
  challengeId?: string | null;
  maskedPhone?: string | null;
  dispatchStatus?: string;
  attemptsRemaining?: number;
  maxAttempts?: number;
  expiresIn: number;
  resendAfter: number;
}

export interface RequestConsumptionOtpResponse {
  success: boolean;
  message: string;
  data: RequestConsumptionOtpData;
}

export type AppointmentManualOverrideReasonCode =
  | "customer_no_phone"
  | "sms_delivery_failed"
  | "sms_delayed"
  | "customer_unable_to_verify"
  | "otp_attempts_exhausted"
  | "operational_exception";

export interface CompleteWithSubscriptionPayload {
  branchId: string;
  otp?: string;
  manualOverride?: {
    reasonCode: AppointmentManualOverrideReasonCode;
    reasonText?: string;
  };
}

export interface UpsellSubscriptionPayload {
  branchId?: string;
  planId?: string;
  soldByStaffId?: string | null;
  price: number;
  entitlements: Array<{ serviceId: string; quantity: number }>;
  permittedBranchIds?: string[];
  startDate: string;
  endDate: string;
  notes?: string;
  billImmediately?: boolean;
}

export interface UpsellSubscriptionResponseData {
  subscription: import("@/features/subscriptions/types/subscription.types").Subscription;
  invoice?: import("@/features/billing/types/billing.types").Invoice;
  invoiceId?: string;
  summary?: Record<string, unknown>;
}

export interface UpsellSubscriptionResponse {
  success: boolean;
  status: string;
  message?: string;
  data: UpsellSubscriptionResponseData;
}

export interface UpsellMembershipPayload {
  branchId?: string;
  planId?: string | null;
  payerCustomerId?: string | null;
  beneficiaryCustomerIds?: string[];
  beneficiaries?: Array<{
    customerId: string;
    benefits?: Partial<import("@/features/memberships/types/membership.types").MembershipBenefits>;
  }>;
  soldByStaffId?: string | null;
  notes?: string;
  billImmediately?: boolean;
  customPlan?: {
    name: string;
    price: number;
    validityMonths?: number;
    maxBeneficiaries?: number;
    benefits?: Partial<import("@/features/memberships/types/membership.types").MembershipBenefits>;
  };
}

export interface UpsellMembershipResponseData {
  customerMembership: import("@/features/memberships/types/membership.types").CustomerMembership;
  customerMemberships: import("@/features/memberships/types/membership.types").CustomerMembership[];
  invoice?: import("@/features/billing/types/billing.types").Invoice;
  invoiceId?: string;
  appointment?: Appointment;
  summary?: {
    appliedMembershipCode?: string;
    newlyDiscountedServicesCount?: number;
    totalMembershipDiscount?: number;
  };
}

export interface UpsellMembershipResponse {
  success: boolean;
  status: string;
  message?: string;
  data: UpsellMembershipResponseData;
}


