import type { Appointment } from "@/features/appointments/types/appointment.types";
import type { BasketAppointmentLine, BasketCustomer } from "@/store/slices/saleBasketSlice";

export interface BasketAppointmentPayload {
  appointmentId: string;
  appointmentCode: string;
  customer: BasketCustomer;
  services: BasketAppointmentLine[];
  existingDraftInvoice: { id: string; invoiceNumber: string } | null;
}

type ResolveSubscriptionCodeFn = (
  appliedSubscriptionId: string | null,
  serviceId?: string | null,
) => string | null;

/**
 * Builds a canonical Redux `setBasketAppointment` payload from an Appointment,
 * preserving subscription coverage/opt-out and membership discount/opt-out snapshots.
 */
export function buildBasketAppointmentPayload(
  apt: Appointment,
  resolveSubscriptionCode?: ResolveSubscriptionCodeFn,
): BasketAppointmentPayload {
  const cust: BasketCustomer = {
    id: apt.customerId || apt.customer?.id || "",
    name: apt.customer?.name || "Walk-in Customer",
    phone: apt.customer?.phone || "",
    email: apt.customer?.email || null,
  };

  const appointmentCode =
    apt.appointmentCode || apt.id.slice(-6).toUpperCase();

  const services: BasketAppointmentLine[] = (apt.services || []).map((s) => {
    const appliedSubId = s.appliedSubscriptionId || null;
    let subCode = s.subscriptionCode || null;

    if (appliedSubId && !subCode && resolveSubscriptionCode) {
      subCode = resolveSubscriptionCode(appliedSubId, s.serviceId);
    }

    const isCovered = Boolean(
      appliedSubId || s.subscriptionUsageId || s.isRedeemedViaSubscription,
    );

    const rawCat =
      (
        s as {
          categoryId?: string | { _id?: string; id?: string };
          category?: string | { _id?: string; id?: string };
        }
      ).categoryId ?? s.category;
    const aptCatId =
      typeof rawCat === "object" && rawCat !== null
        ? rawCat._id || rawCat.id || undefined
        : rawCat || undefined;

    const appliedCustomerMembershipId =
      typeof s.appliedCustomerMembershipId === "string"
        ? s.appliedCustomerMembershipId
        : (
            s.appliedCustomerMembershipId as {
              _id?: string;
              id?: string;
            } | null
          )?._id ||
          (
            s.appliedCustomerMembershipId as {
              _id?: string;
              id?: string;
            } | null
          )?.id ||
          null;

    return {
      appointmentId: apt.id,
      appointmentCode,
      serviceId: s.serviceId || undefined,
      categoryId: aptCatId,
      name: s.name,
      duration: s.duration,
      unitPrice: s.price,
      quantity: 1,
      isCoveredBySubscription: isCovered,
      appliedSubscriptionId: appliedSubId,
      subscriptionOptOut: Boolean(s.subscriptionOptOut) || !isCovered,
      subscriptionCode: isCovered ? subCode : null,
      appliedCustomerMembershipId,
      membershipOptOut: Boolean(s.membershipOptOut),
      membershipCode: s.membershipCode || null,
      membershipDiscountAmount: s.membershipDiscountAmount || 0,
      membershipDiscountPercentage: s.membershipDiscountPercentage || 0,
    };
  });

  const aptWithInvoice = apt as Appointment & {
    invoiceId?: string;
    invoiceNumber?: string;
  };
  const existingDraftInvoice = aptWithInvoice.invoiceId
    ? {
        id: aptWithInvoice.invoiceId,
        invoiceNumber: aptWithInvoice.invoiceNumber || "DRAFT",
      }
    : null;

  return {
    appointmentId: apt.id,
    appointmentCode,
    customer: cust,
    services,
    existingDraftInvoice,
  };
}
