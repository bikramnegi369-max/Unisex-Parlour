"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import { useForm, Controller, useWatch, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { format } from "date-fns";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { MutationBranchSelector } from "@/components/branch/MutationBranchSelector";
import {
  createAppointmentSchema,
  type CreateAppointmentSchemaType,
} from "../schemas/appointment.schema";
import { CustomerSelector } from "@/features/customers/components/CustomerSelector";
import type {
  AppointmentCustomerLookup,
  Customer,
} from "@/features/customers/types/customer.types";
import { useAppointmentBookingServices } from "@/features/services/hooks/services/useAppointmentBookingServices";
import type { Service } from "@/features/services/types/service.types";
import type { AppointmentBookingServiceCategory } from "@/features/services/types/service.types";
import { useAppointmentBookingStaff } from "@/features/employees/hooks/useEmployeeQueries";
import type { AppointmentBookingStaff } from "@/features/employees/types/employee.types";
import type { Appointment } from "../types/appointment.types";
import { useBranchContext } from "@/hooks/useBranchContext";
import { useEffectiveSettings } from "@/features/settings/hooks/useSettings";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { hasPermission } from "@/lib/permissions";
import { formatCurrency } from "@/lib/formatters";
import { toast } from "sonner";
import {
  Bell,
  AlertTriangle,
  Search,
  MapPin,
  Loader2,
  Sparkles,
  Layers,
  CheckCircle2,
  Calendar,
  Clock,
  User,
  Scissors,
  Check,
  ShieldCheck,
  X,
  Trash2,
  UserCheck,
  ChevronDown,
  ChevronRight,
  Plus,
  AlertCircle,
  CreditCard,
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useSubscriptions } from "@/features/subscriptions/hooks/useSubscriptions";
import { useCreateSubscription } from "@/features/subscriptions/hooks/useCreateSubscription";
import { CreateSubscriptionDialog } from "@/features/subscriptions/components/CreateSubscriptionDialog";
import { buildSubscriptionPurchasePayload } from "@/features/subscriptions/utils/buildSubscriptionPurchasePayload";
import type {
  Subscription,
} from "@/features/subscriptions/types/subscription.types";
import type { ActiveMembershipBenefitItem } from "@/features/memberships/types/membership.types";
import type { Leave } from "@/features/leaves/types/leaves.types";
import { useStaffAvailability } from "../hooks/useStaffAvailability";
import { useResolvedCalendarDay } from "@/features/settings/hooks/useSettings";
import {
  REASON_LABELS,
  type AvailabilityStatus,
  type AvailabilityReasonCode,
} from "../api/staffAvailability.api";
import {
  useCustomerActiveBenefits,
  useMembershipPlans,
  useCreateMembershipPlan,
  useSellMembership,
} from "@/features/memberships/hooks/useMemberships";
import { isServiceEligibleForMembershipBenefits } from "@/features/memberships/utils/membershipEligibility";
import { SellMembershipDialog } from "@/features/memberships/components/SellMembershipDialog";

const EMPTY_SERVICES: Service[] = [];
const EMPTY_EMPLOYEES: AppointmentBookingStaff[] = [];
const EMPTY_APPOINTMENTS: Appointment[] = [];
const EMPTY_LEAVES: Leave[] = [];

// Pre-defined quick start time chips for high-velocity front desk booking
const POPULAR_SLOTS = [
  "09:00",
  "10:00",
  "11:00",
  "12:00",
  "13:00",
  "14:00",
  "15:00",
  "16:00",
  "17:00",
  "18:00",
  "19:00",
  "20:00",
];

// Helper to convert "HH:mm" to minutes from midnight
function timeToMinutes(timeStr: string): number {
  if (!timeStr || !timeStr.includes(":")) return 0;
  const [h, m] = timeStr.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

// Helper to convert minutes from midnight to "HH:mm"
function minutesToTime(totalMinutes: number): string {
  const norm = ((totalMinutes % 1440) + 1440) % 1440;
  const h = Math.floor(norm / 60);
  const m = norm % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

interface CreateAppointmentDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (payload: CreateAppointmentSchemaType) => Promise<void>;
  isLoading: boolean;
  defaultBookingType?: "advance" | "walk_in";
  defaultStaffId?: string | null;
  defaultStartTime?: string;
}

interface CustomServiceBookingSummaryRowProps {
  item: {
    serviceType: "custom";
    name: string;
    duration: number | string;
    price: number | string;
    appliedCustomerMembershipId?: string | null;
    id?: string;
    _id?: string;
  };
  index: number;
  onPriceChange: (index: number, val: string) => void;
  onRemove: (index: number) => void;
  eligibleMemberships?: ActiveMembershipBenefitItem[];
  onSelectMembership?: (index: number, membershipId: string | null) => void;
}

const CustomServiceBookingSummaryRow = React.memo(
  function CustomServiceBookingSummaryRow({
    item,
    index,
    onPriceChange,
    onRemove,
    eligibleMemberships = [],
    onSelectMembership,
  }: CustomServiceBookingSummaryRowProps) {
    const customName = item.name || "Custom Service";
    const customDuration = Number(item.duration) || 0;
    const customPrice = Number(item.price) || 0;

    const selectedMemId = item.appliedCustomerMembershipId;
    const activeMembership = useMemo(() => {
      if (selectedMemId === null || eligibleMemberships.length === 0) {
        return null;
      }
      if (selectedMemId && selectedMemId !== "auto") {
        return (
          eligibleMemberships.find((m) => m.membershipId === selectedMemId) ||
          null
        );
      }
      return eligibleMemberships[0] || null;
    }, [eligibleMemberships, selectedMemId]);

    const memberDiscountPercentage =
      activeMembership?.planSnapshot?.benefits?.serviceDiscountPercentage || 0;
    const isMemberEligible = Boolean(
      activeMembership && memberDiscountPercentage > 0,
    );
    const discountedPrice =
      isMemberEligible && memberDiscountPercentage > 0
        ? Math.max(
            0,
            Number((customPrice * (1 - memberDiscountPercentage / 100)).toFixed(2)),
          )
        : customPrice;

    return (
      <div className="rounded-xl px-3.5 py-2.5 border transition-all text-xs bg-purple-500/5 border-purple-500/30 ring-1 ring-purple-500/15">
        {/* Row 1: Custom Name, Duration & Price Input */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-bold text-foreground text-xs leading-snug wrap-break-word">
                {customName}
              </span>
              <span className="text-[10px] font-bold text-purple-700 dark:text-purple-300 bg-purple-500/15 px-1.5 py-0.2 rounded border border-purple-500/30 shrink-0 whitespace-nowrap">
                Custom Service
              </span>
              {isMemberEligible && memberDiscountPercentage > 0 && (
                <span className="text-[10px] text-amber-700 dark:text-amber-300 font-semibold bg-amber-500/10 border border-amber-500/30 px-1.5 py-0.2 rounded-full inline-flex items-center gap-1 shrink-0">
                  <Sparkles className="h-2.5 w-2.5 text-amber-600 dark:text-amber-400" />
                  Member: -{memberDiscountPercentage}%
                </span>
              )}
            </div>
            <span className="text-[11px] text-muted-foreground block pt-0.5">
              {customDuration} mins • One-off agreed service
            </span>
          </div>

          {/* Price Input & Remove Action */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-1 bg-background border border-border rounded-lg px-2 py-0.5 shadow-2xs">
              <span className="text-[11px] font-semibold text-muted-foreground">
                ₹
              </span>
              <input
                type="number"
                min="0"
                step="any"
                value={customPrice}
                placeholder="0"
                onChange={(e) => onPriceChange(index, e.target.value)}
                className="w-18 text-xs font-bold text-right bg-transparent text-foreground focus:outline-none"
                title="Agreed base price for this custom service"
              />
            </div>

            <button
              type="button"
              onClick={() => onRemove(index)}
              className="h-7 w-7 rounded-lg border border-border/80 flex items-center justify-center text-muted-foreground hover:text-destructive hover:bg-destructive/10 hover:border-destructive/30 transition-colors cursor-pointer"
              title="Remove custom service from booking"
              aria-label={`Remove ${customName}`}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Row 2: Note that subscription cannot be applied, plus member pricing breakdown */}
        <div className="flex items-center justify-between pt-2 mt-2 border-t border-border/40 text-[11px] text-muted-foreground">
          <span className="text-[10px] italic">
            Custom services cannot consume subscription entitlements
          </span>
          <div className="text-right shrink-0 flex flex-col items-end justify-center min-w-16">
            {isMemberEligible && memberDiscountPercentage > 0 ? (
              <>
                <span className="line-through text-muted-foreground text-[10px] font-normal leading-none whitespace-nowrap">
                  {formatCurrency(customPrice)}
                </span>
                <span className="text-amber-600 dark:text-amber-400 font-extrabold text-xs leading-tight whitespace-nowrap mt-0.5">
                  {formatCurrency(discountedPrice)}
                </span>
              </>
            ) : (
              <span className="font-extrabold text-foreground text-xs leading-tight whitespace-nowrap">
                {formatCurrency(customPrice)}
              </span>
            )}
          </div>
        </div>

        {/* Row 3: Dedicated Membership Discount Control & Line */}
        {eligibleMemberships.length > 0 && (
          <div
            className={`mt-2 rounded-lg border px-2.5 py-2 text-[11px] transition-colors ${
              isMemberEligible
                ? "bg-amber-500/8 dark:bg-amber-500/10 border-amber-500/25"
                : "bg-muted/30 border-border/60"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
            {eligibleMemberships.length > 1 ? (
              <div className="relative flex-1 max-w-xs min-w-44">
                <select
                  value={selectedMemId ?? ""}
                  onChange={(e) => {
                    const val = e.target.value;
                    onSelectMembership?.(index, val ? val : null);
                  }}
                  className={`w-full h-7 text-[0.625rem] font-semibold rounded-lg border px-2 pr-7 appearance-none cursor-pointer transition-colors ${
                    isMemberEligible
                      ? "bg-amber-500/15 border-amber-500/40 text-amber-800 dark:text-amber-200"
                      : "bg-muted/40 border-border text-muted-foreground hover:border-border/80"
                  }`}
                >
                  <option value="">No Membership (Standard Billing)</option>
                  <option value="auto">
                    ⚡ Auto: Best Eligible (
                    {eligibleMemberships[0]?.planSnapshot?.benefits
                      ?.serviceDiscountPercentage || 0}
                    % off)
                  </option>
                  {eligibleMemberships.map((m) => (
                    <option key={m.membershipId} value={m.membershipId}>
                      {m.membershipCode || m.planSnapshot?.name || "Membership"}{" "}
                      (-
                      {m.planSnapshot?.benefits?.serviceDiscountPercentage || 0}
                      %)
                    </option>
                  ))}
                </select>
                <ChevronDown className="h-3 w-3 absolute right-2 top-2 pointer-events-none text-muted-foreground" />
              </div>
            ) : (
              <button
                type="button"
                title={`${eligibleMemberships[0]?.membershipCode || "Membership"} (-${eligibleMemberships[0]?.planSnapshot?.benefits?.serviceDiscountPercentage || 0}%)`}
                onClick={() => {
                  const singleMem = eligibleMemberships[0];
                  if (!singleMem) return;
                  const currentlyApplied = Boolean(activeMembership);
                  onSelectMembership?.(
                    index,
                    currentlyApplied ? null : singleMem.membershipId,
                  );
                }}
                className={`h-6 inline-flex items-center gap-1 px-2 rounded-md text-[0.6875rem] font-semibold transition-all cursor-pointer border whitespace-nowrap shrink-0 ${
                  isMemberEligible
                    ? "bg-amber-600 text-white border-amber-600 shadow-2xs hover:bg-amber-700"
                    : "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30 hover:bg-amber-500/20"
                }`}
              >
                <Sparkles className="h-3 w-3 shrink-0" />
                <span>
                  {isMemberEligible ? "Member Applied" : "Apply Member"}
                </span>
                {!isMemberEligible && (
                  <span className="font-mono opacity-85 font-medium">
                    (-
                    {eligibleMemberships[0]?.planSnapshot?.benefits
                      ?.serviceDiscountPercentage || 0}
                    %)
                  </span>
                )}
              </button>
            )}

              {isMemberEligible && memberDiscountPercentage > 0 && (
                <span className="ml-auto inline-flex items-center px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-800 dark:text-amber-200 text-[0.6875rem] font-bold tabular-nums whitespace-nowrap">
                  -{memberDiscountPercentage}% (-
                  {formatCurrency(
                    Math.max(
                      0,
                      Number((customPrice - discountedPrice).toFixed(2)),
                    ),
                  )}
                  )
                </span>
              )}
            </div>
            {isMemberEligible &&
              eligibleMemberships.length === 1 &&
              eligibleMemberships[0]?.membershipCode && (
                <div className="mt-1.5 pt-1 border-t border-amber-500/15 flex items-center justify-between gap-2 text-[0.625rem] text-muted-foreground">
                  <span className="truncate font-medium text-foreground/80">
                    {eligibleMemberships[0]?.planSnapshot?.name || "Membership"}
                  </span>
                  <span className="font-mono shrink-0">
                    {eligibleMemberships[0].membershipCode}
                  </span>
                </div>
              )}
          </div>
        )}
      </div>
    );
  },
);

interface RegisteredServiceBookingSummaryRowProps {
  registeredItem: {
    serviceType?: "registered";
    serviceId: string;
    customPrice?: number;
    appliedSubscriptionId?: string | null;
    appliedCustomerMembershipId?: string | null;
  };
  serviceObj?: Service;
  subQuota?: {
    subscriptionId: string;
    subscriptionCode: string;
    remaining: number;
    total: number;
    used: number;
    endDate?: string;
    status?: string;
    paymentStatus?: string;
    amountDue?: number;
    isPaid?: boolean;
    isRedeemable: boolean;
    candidates: Array<{
      subscriptionId: string;
      subscriptionCode: string;
      remaining: number;
      used: number;
      total: number;
      endDate?: string;
      status?: string;
      paymentStatus?: string;
      amountDue?: number;
      isPaid?: boolean;
      isRedeemable: boolean;
    }>;
  };
  onCustomPriceChange: (serviceId: string, val: string) => void;
  onRemoveService: (serviceId: string) => void;
  onToggleSubscription: (serviceId: string, subId: string | null) => void;
  onSelectSubscription: (serviceId: string, subId: string | null) => void;
  eligibleMemberships?: ActiveMembershipBenefitItem[];
  onSelectMembership?: (serviceId: string, membershipId: string | null) => void;
}

const RegisteredServiceBookingSummaryRow = React.memo(
  function RegisteredServiceBookingSummaryRow({
    registeredItem,
    serviceObj,
    subQuota,
    onCustomPriceChange,
    onRemoveService,
    onToggleSubscription,
    onSelectSubscription,
    eligibleMemberships = [],
    onSelectMembership,
  }: RegisteredServiceBookingSummaryRowProps) {
    const srvName = serviceObj?.name || registeredItem.serviceId;
    const basePrice = serviceObj?.pricing?.basePrice ?? 0;
    const currentEffectivePrice =
      registeredItem.customPrice !== undefined &&
      registeredItem.customPrice !== null
        ? registeredItem.customPrice
        : basePrice;
    const hasSub = Boolean(registeredItem.appliedSubscriptionId);
    const canRedeemPlan = Boolean(subQuota && subQuota.remaining > 0);

    const selectedMemId = registeredItem.appliedCustomerMembershipId;
    const activeMembership = useMemo(() => {
      if (hasSub || selectedMemId === null || eligibleMemberships.length === 0) {
        return null;
      }
      if (selectedMemId && selectedMemId !== "auto") {
        return (
          eligibleMemberships.find((m) => m.membershipId === selectedMemId) ||
          null
        );
      }
      return eligibleMemberships[0] || null;
    }, [hasSub, eligibleMemberships, selectedMemId]);

    const memberDiscountPercentage =
      activeMembership?.planSnapshot?.benefits?.serviceDiscountPercentage || 0;
    const isMemberEligible = Boolean(
      !hasSub && activeMembership && memberDiscountPercentage > 0,
    );

    return (
      <div
        className={`rounded-xl px-3.5 py-2.5 border transition-all text-xs ${
          hasSub
            ? "bg-emerald-500/5 border-emerald-500/30 ring-1 ring-emerald-500/20"
            : "bg-muted/20 border-border hover:border-border/80"
        }`}
      >
        {/* Row 1: Service Name, Badges, Duration & Action */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-bold text-foreground text-xs leading-snug wrap-break-word">
                {srvName}
              </span>
              {hasSub && (
                <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-1.5 py-0.2 rounded border border-emerald-500/20 shrink-0 whitespace-nowrap">
                  Plan Applied
                </span>
              )}
              {/* If plan payment is pending / partial, show badge neatly next to service title */}
              {canRedeemPlan &&
                (subQuota!.paymentStatus === "partially_paid" ? (
                  <span
                    className="text-[9px] bg-orange-500/20 text-orange-700 dark:text-orange-300 border border-orange-500/30 font-bold px-1.5 py-0.2 rounded uppercase shrink-0 whitespace-nowrap"
                    title={
                      subQuota!.amountDue != null && subQuota!.amountDue > 0
                        ? `Partial payment (Due: ₹${subQuota!.amountDue})`
                        : "Partial payment"
                    }
                  >
                    Partial
                  </span>
                ) : subQuota!.paymentStatus === "unpaid" ||
                  subQuota!.paymentStatus === "pending_payment" ||
                  subQuota!.status === "pending_payment" ||
                  subQuota!.isPaid === false ||
                  (subQuota!.amountDue != null && subQuota!.amountDue > 0) ? (
                  <span
                    className="text-[9px] bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30 font-bold px-1.5 py-0.2 rounded uppercase shrink-0 whitespace-nowrap"
                    title={
                      subQuota!.amountDue != null && subQuota!.amountDue > 0
                        ? `Plan payment pending: ₹${subQuota!.amountDue}`
                        : "Plan payment pending"
                    }
                  >
                    Payment Pending
                  </span>
                ) : null)}
            </div>
            <span className="text-[11px] text-muted-foreground block pt-0.5">
              {serviceObj?.duration || 0} mins • Standard:{" "}
              {formatCurrency(basePrice)}
            </span>
          </div>

          {/* Remove Button */}
          <button
            type="button"
            onClick={() => onRemoveService(registeredItem.serviceId)}
            className="h-7 w-7 rounded-lg border border-border/80 flex items-center justify-center text-muted-foreground hover:text-destructive hover:bg-destructive/10 hover:border-destructive/30 transition-colors cursor-pointer shrink-0"
            title="Remove service from booking"
            aria-label={`Remove ${srvName}`}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Row 2: Stable Plan Toggle / Custom Price on Left, Anchored Cost on Right */}
        <div className="flex items-center justify-between pt-2 mt-2 border-t border-border/40 text-[11px] gap-3">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            {canRedeemPlan ? (
              subQuota!.candidates.length > 1 ? (
                /* Multi-subscription dropdown selector: clean, compact, and fixed height */
                <div className="relative flex-1 max-w-xs min-w-44">
                  <select
                    value={registeredItem.appliedSubscriptionId || ""}
                    onChange={(e) => {
                      const val = e.target.value;
                      onSelectSubscription(
                        registeredItem.serviceId,
                        val ? val : null,
                      );
                    }}
                    className={`w-full h-7 text-[0.625rem] font-semibold rounded-lg border px-2 pr-7 appearance-none cursor-pointer transition-colors ${
                      hasSub
                        ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-800 dark:text-emerald-200"
                        : "bg-muted/40 border-border text-muted-foreground hover:border-border/80"
                    }`}
                  >
                    <option value="">No Plan (Standard Billing)</option>
                    <option value="auto">
                      ⚡ Auto: Earliest Expiring ({subQuota!.remaining} left)
                    </option>
                    {subQuota!.candidates.map((cand) => {
                      const paymentLabel =
                        cand.paymentStatus === "unpaid" ||
                        cand.paymentStatus === "pending_payment"
                          ? " • Unpaid"
                          : cand.paymentStatus === "partially_paid"
                            ? " • Partial"
                            : "";
                      return (
                        <option
                          key={cand.subscriptionId}
                          value={cand.subscriptionId}
                        >
                          {cand.subscriptionCode} ({cand.remaining}/{cand.total}{" "}
                          left{paymentLabel})
                        </option>
                      );
                    })}
                  </select>
                  <ChevronDown className="h-3 w-3 absolute right-2 top-2 pointer-events-none text-muted-foreground" />
                </div>
              ) : (
                /* Single subscription toggle button: stable fixed height and clear text */
                <button
                  type="button"
                  onClick={() =>
                    onToggleSubscription(
                      registeredItem.serviceId,
                      subQuota!.subscriptionId,
                    )
                  }
                  className={`h-7 inline-flex items-center gap-1.5 px-2 rounded-lg text-[0.625rem] font-semibold transition-all cursor-pointer border whitespace-nowrap shrink-0 shadow-2xs ${
                    hasSub
                      ? "bg-emerald-600 text-white border-emerald-600 shadow-xs hover:bg-emerald-700"
                      : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/20"
                  }`}
                  title={
                    hasSub
                      ? `Covered by plan ${subQuota!.subscriptionCode} (${subQuota!.remaining} remaining)`
                      : `Apply plan ${subQuota!.subscriptionCode} (${subQuota!.remaining} left)`
                  }
                >
                  {hasSub ? (
                    <>
                      <Check className="h-3.5 w-3.5 stroke-3 shrink-0" />
                      <span>Plan Applied</span>
                      <span className="font-mono opacity-90 font-medium">
                        ({subQuota!.subscriptionCode} • {subQuota!.remaining}{" "}
                        left)
                      </span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      <span>Apply Plan</span>
                      <span className="font-mono opacity-80 font-medium">
                        ({subQuota!.subscriptionCode} • {subQuota!.remaining}{" "}
                        left)
                      </span>
                    </>
                  )}
                </button>
              )
            ) : (
              /* Non-subscribed: Editable Custom Price Input */
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-muted-foreground">
                  Price:
                </span>
                <div className="flex items-center gap-1 bg-background border border-border rounded-lg px-2 py-0.5 shadow-2xs h-7">
                  <span className="text-[11px] font-semibold text-muted-foreground">
                    ₹
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={registeredItem.customPrice ?? ""}
                    placeholder={String(basePrice)}
                    onChange={(e) =>
                      onCustomPriceChange(
                        registeredItem.serviceId,
                        e.target.value,
                      )
                    }
                    className="w-16 text-xs font-bold text-right bg-transparent text-foreground focus:outline-none"
                    title="Custom agreed price for non-subscribed service"
                    aria-label={`Custom price for ${srvName}`}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Final Effective Line Amount: Anchored right */}
          <div className="text-right shrink-0 flex flex-col items-end justify-center min-w-16">
            {hasSub ? (
              <>
                <span className="line-through text-muted-foreground text-[10px] font-normal leading-none whitespace-nowrap">
                  {formatCurrency(currentEffectivePrice)}
                </span>
                <span className="text-emerald-600 dark:text-emerald-400 font-extrabold text-xs leading-tight whitespace-nowrap mt-0.5">
                  ₹0.00
                </span>
              </>
            ) : isMemberEligible && memberDiscountPercentage > 0 ? (
              <>
                <span className="line-through text-muted-foreground text-[10px] font-normal leading-none whitespace-nowrap">
                  {formatCurrency(currentEffectivePrice)}
                </span>
                <span className="text-amber-600 dark:text-amber-400 font-extrabold text-xs leading-tight whitespace-nowrap mt-0.5">
                  {formatCurrency(
                    Math.max(
                      0,
                      Number(
                        (
                          currentEffectivePrice *
                          (1 - memberDiscountPercentage / 100)
                        ).toFixed(2),
                      ),
                    ),
                  )}
                </span>
              </>
            ) : (
              <span className="font-extrabold text-foreground text-xs leading-tight whitespace-nowrap">
                {formatCurrency(currentEffectivePrice)}
              </span>
            )}
          </div>
        </div>

        {/* Row 3: Dedicated Membership Discount Control & Line */}
        {!hasSub && eligibleMemberships.length > 0 && (
          <div
            className={`mt-2 rounded-lg border px-2.5 py-2 text-[11px] transition-colors ${
              isMemberEligible
                ? "bg-amber-500/8 dark:bg-amber-500/10 border-amber-500/25"
                : "bg-muted/30 border-border/60"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
            {eligibleMemberships.length > 1 ? (
              <div className="relative flex-1 max-w-xs min-w-44">
                <select
                  value={selectedMemId ?? ""}
                  onChange={(e) => {
                    const val = e.target.value;
                    onSelectMembership?.(
                      registeredItem.serviceId,
                      val ? val : null,
                    );
                  }}
                  className={`w-full h-7 text-[0.625rem] font-semibold rounded-lg border px-2 pr-7 appearance-none cursor-pointer transition-colors ${
                    isMemberEligible
                      ? "bg-amber-500/15 border-amber-500/40 text-amber-800 dark:text-amber-200"
                      : "bg-muted/40 border-border text-muted-foreground hover:border-border/80"
                  }`}
                >
                  <option value="">No Membership (Standard Billing)</option>
                  <option value="auto">
                    ⚡ Auto: Best Eligible (
                    {eligibleMemberships[0]?.planSnapshot?.benefits
                      ?.serviceDiscountPercentage || 0}
                    % off)
                  </option>
                  {eligibleMemberships.map((m) => (
                    <option key={m.membershipId} value={m.membershipId}>
                      {m.membershipCode || m.planSnapshot?.name || "Membership"}{" "}
                      (-
                      {m.planSnapshot?.benefits?.serviceDiscountPercentage || 0}
                      %)
                    </option>
                  ))}
                </select>
                <ChevronDown className="h-3 w-3 absolute right-2 top-2 pointer-events-none text-muted-foreground" />
              </div>
            ) : (
              <button
                type="button"
                title={`${eligibleMemberships[0]?.membershipCode || "Membership"} (-${eligibleMemberships[0]?.planSnapshot?.benefits?.serviceDiscountPercentage || 0}%)`}
                onClick={() => {
                  const singleMem = eligibleMemberships[0];
                  if (!singleMem) return;
                  const currentlyApplied = Boolean(activeMembership);
                  onSelectMembership?.(
                    registeredItem.serviceId,
                    currentlyApplied ? null : singleMem.membershipId,
                  );
                }}
                className={`h-6 inline-flex items-center gap-1 px-2 rounded-md text-[0.6875rem] font-semibold transition-all cursor-pointer border whitespace-nowrap shrink-0 ${
                  isMemberEligible
                    ? "bg-amber-600 text-white border-amber-600 shadow-2xs hover:bg-amber-700"
                    : "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30 hover:bg-amber-500/20"
                }`}
              >
                <Sparkles className="h-3 w-3 shrink-0" />
                <span>
                  {isMemberEligible ? "Member Applied" : "Apply Member"}
                </span>
                {!isMemberEligible && (
                  <span className="font-mono opacity-85 font-medium">
                    (-
                    {eligibleMemberships[0]?.planSnapshot?.benefits
                      ?.serviceDiscountPercentage || 0}
                    %)
                  </span>
                )}
              </button>
            )}

              {isMemberEligible && memberDiscountPercentage > 0 && (
                <span className="ml-auto inline-flex items-center px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-800 dark:text-amber-200 text-[0.6875rem] font-bold tabular-nums whitespace-nowrap">
                  -{memberDiscountPercentage}% (-
                  {formatCurrency(
                    Math.max(
                      0,
                      Number(
                        (
                          (currentEffectivePrice * memberDiscountPercentage) /
                          100
                        ).toFixed(2),
                      ),
                    ),
                  )}
                  )
                </span>
              )}
            </div>
            {isMemberEligible &&
              eligibleMemberships.length === 1 &&
              eligibleMemberships[0]?.membershipCode && (
                <div className="mt-1.5 pt-1 border-t border-amber-500/15 flex items-center justify-between gap-2 text-[0.625rem] text-muted-foreground">
                  <span className="truncate font-medium text-foreground/80">
                    {eligibleMemberships[0]?.planSnapshot?.name || "Membership"}
                  </span>
                  <span className="font-mono shrink-0">
                    {eligibleMemberships[0].membershipCode}
                  </span>
                </div>
              )}
          </div>
        )}
      </div>
    );
  },
);

export function CreateAppointmentDialog({
  isOpen,
  onClose,
  onSubmit,
  isLoading,
  defaultBookingType = "advance",
  defaultStaffId = null,
  defaultStartTime,
}: CreateAppointmentDialogProps) {
  const { user } = useAuth();
  const {
    currentBranchId,
    currentBranch,
    isAllBranchesSelected,
    availableBranches,
  } = useBranchContext();
  const { data: effectiveSettings } = useEffectiveSettings(
    currentBranchId ?? null,
    Boolean(currentBranchId) && hasPermission(user, "settings.view"),
  );
  const canViewSubscriptions = hasPermission(user, "subscriptions.view");
  const canViewMemberships = hasPermission(user, "memberships.view");
  const canSellSubscription =
    canViewSubscriptions && hasPermission(user, "subscriptions.sell");
  const canSellMembership =
    canViewMemberships && hasPermission(user, "memberships.sell");
  const allowWalkIns = effectiveSettings?.appointments?.allowWalkIns?.value ?? true;
  const allowAdvanceBookings =
    effectiveSettings?.appointments?.allowAdvanceBookings?.value ?? true;
  const queryClient = useQueryClient();
  const [conflictError, setConflictError] = useState<string | null>(null);
  const [serviceSearch, setServiceSearch] = useState("");
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("all");
  const [collapsedCategories, setCollapsedCategories] = useState<
    Record<string, boolean>
  >({});
  const [showAddCustomModal, setShowAddCustomModal] = useState(false);
  const [customServiceName, setCustomServiceName] = useState("");
  const [customServiceDuration, setCustomServiceDuration] = useState("30");
  const [customServicePrice, setCustomServicePrice] = useState("");
  const [customServiceError, setCustomServiceError] = useState<string | null>(
    null,
  );

  const activeBranches = availableBranches.map((b) => ({
    id: b.id,
    name: b.name,
    isActive: b.isActive,
  }));

  const {
    register,
    handleSubmit,
    control,
    setValue,
    getValues,
    reset,
    formState: { errors },
  } = useForm<CreateAppointmentSchemaType>({
    resolver: zodResolver(
      createAppointmentSchema,
    ) as unknown as Resolver<CreateAppointmentSchemaType>,
    defaultValues: {
      branchId: currentBranchId || "",
      customerId: "",
      services: [],
      serviceIds: [],
      staffId: null,
      date: format(new Date(), "yyyy-MM-dd"),
      startTime: "10:00",
      bookingType: defaultBookingType,
      allowAfterHours: false,
      notes: "",
      reminder: {
        enabled: true,
        channel: "both",
        offsetMinutes: 60,
      },
    },
  });

  const bookingType = useWatch({ control, name: "bookingType" });
  const watchedCustomerId = useWatch({ control, name: "customerId" });
  const watchedServices = useWatch({ control, name: "services" });
  const selectedStartTime = useWatch({ control, name: "startTime" });
  const selectedDate = useWatch({ control, name: "date" });
  const reminderEnabled = useWatch({ control, name: "reminder.enabled" });
  const selectedBranchId = useWatch({ control, name: "branchId" });
  const selectedStaffId = useWatch({ control, name: "staffId" });

  const effectiveBranchId = useMemo(() => {
    if (selectedBranchId) return selectedBranchId;
    if (currentBranchId && currentBranchId !== "all") return currentBranchId;
    return undefined;
  }, [selectedBranchId, currentBranchId]);

  // True if user is in "All Branches" mode and has not picked a branch yet
  const isBranchSelectionRequired = isAllBranchesSelected && !selectedBranchId;

  const { data: selectedCalendarDay } = useResolvedCalendarDay(
    effectiveBranchId,
    selectedDate,
    Boolean(isOpen && effectiveBranchId && selectedDate),
  );
  const isBranchClosedDay = Boolean(
    selectedCalendarDay && !selectedCalendarDay.isWorkingDay,
  );

  const selectedServices = useMemo(
    () => watchedServices || [],
    [watchedServices],
  );
  const selectedServiceIds = useMemo(
    () =>
      selectedServices
        .filter(
          (s): s is Extract<typeof s, { serviceType: "registered" }> =>
            s.serviceType === "registered",
        )
        .map((s) => s.serviceId),
    [selectedServices],
  );

  // Store selected customer summary directly from CustomerSelector
  const [selectedCustomer, setSelectedCustomer] = useState<
    Customer | AppointmentCustomerLookup | null
  >(null);

  // Fetch customer subscriptions if customer is selected
  const { data: customerSubsDataRaw, refetch: refetchCustomerSubs } =
    useSubscriptions(
      { customerId: watchedCustomerId, limit: 50 },
      {
        enabled:
          isOpen && Boolean(watchedCustomerId) && canViewSubscriptions,
      },
    );
  const customerSubsData = canViewSubscriptions
    ? customerSubsDataRaw
    : undefined;
  const createSubMutation = useCreateSubscription();
  const [isSellSubscriptionOpen, setIsSellSubscriptionOpen] = useState(false);

  // Fetch active membership benefits for customer if selected
  const {
    data: customerMembershipBenefitsRaw,
    refetch: refetchCustomerBenefits,
  } =
    useCustomerActiveBenefits(
      watchedCustomerId || "",
      effectiveBranchId || undefined,
      { enabled: isOpen && canViewMemberships },
    );
  const customerMembershipBenefits = canViewMemberships
    ? customerMembershipBenefitsRaw
    : undefined;
  const { data: membershipPlansData } = useMembershipPlans(
    { limit: 100 },
    { enabled: isOpen && canViewMemberships },
  );
  const membershipPlans = membershipPlansData?.data || [];
  const createMembershipPlanMutation = useCreateMembershipPlan();
  const sellMembershipMutation = useSellMembership();
  const [isSellMembershipOpen, setIsSellMembershipOpen] = useState(false);

  const activeSubscriptions: Subscription[] = useMemo(() => {
    return (customerSubsData?.data || []).filter((sub: Subscription) => {
      // Include both 'active' and 'pending_payment' subscriptions when backend considers entitlements redeemable
      return sub.status === "active" || sub.status === "pending_payment";
    });
  }, [customerSubsData?.data]);

  // Map of serviceId -> list of eligible active subscriptions covering this service (sorted by earliest expiration FIFO)
  const subscriptionsByService = useMemo(() => {
    const map = new Map<
      string,
      Array<{
        subscriptionId: string;
        subscriptionCode: string;
        remaining: number;
        used: number;
        total: number;
        endDate?: string;
        status?: string;
        paymentStatus?: string;
        amountDue?: number;
        isPaid?: boolean;
        isRedeemable: boolean;
      }>
    >();

    for (const sub of activeSubscriptions) {
      // Find the specific entitlements applicable to the appointment customer (as beneficiary member or primary customer)
      const members = sub.members;
      const hasMembersArray = Array.isArray(members);
      const memberEntry = hasMembersArray
        ? members.find((m) => m.customerId === watchedCustomerId)
        : undefined;

      // If subscription has a members array defined:
      // - Must contain the appointment customer as a member.
      // - If customer is not a member, exclude this subscription entirely from eligible coverage.
      if (hasMembersArray && !memberEntry) {
        continue;
      }

      // Subscription-level branch restriction check:
      if (
        effectiveBranchId &&
        sub.permittedBranchIds &&
        sub.permittedBranchIds.length > 0 &&
        !sub.permittedBranchIds.includes(effectiveBranchId)
      ) {
        continue;
      }

      // Member-level branch restriction check:
      if (
        effectiveBranchId &&
        memberEntry?.permittedBranchIds &&
        memberEntry.permittedBranchIds.length > 0 &&
        !memberEntry.permittedBranchIds.includes(effectiveBranchId)
      ) {
        continue;
      }

      // Determine candidate entitlements:
      // - For member-based subscriptions, strictly use the matching customer's own member entitlements. Never fall back to root entitlements.
      // - For genuine legacy single-customer subscriptions (where members array is absent), fall back to sub.entitlements.
      const candidateEntitlements = memberEntry
        ? memberEntry.entitlements || []
        : sub.entitlements || [];

      for (const ent of candidateEntitlements) {
        const isRedeemable = ent.isRedeemable !== false;
        if (ent.remainingQuantity > 0 && isRedeemable) {
          const list = map.get(ent.serviceId) || [];
          list.push({
            subscriptionId: sub.id,
            subscriptionCode: sub.subscriptionCode,
            remaining: ent.remainingQuantity,
            used: ent.usedQuantity || 0,
            total: ent.totalQuantity,
            endDate: sub.endDate,
            status: sub.status,
            paymentStatus: sub.paymentStatus,
            amountDue: sub.amountDue,
            isPaid: sub.isPaid,
            isRedeemable,
          });
          map.set(ent.serviceId, list);
        }
      }
    }

    // Sort each list deterministically by earliest expiration date (FIFO)
    map.forEach((list) => {
      list.sort((a, b) => {
        const timeA = a.endDate ? new Date(a.endDate).getTime() : Infinity;
        const timeB = b.endDate ? new Date(b.endDate).getTime() : Infinity;
        return timeA - timeB;
      });
    });

    return map;
  }, [activeSubscriptions, effectiveBranchId, watchedCustomerId]);

  // Active membership options for the selected customer & branch (supports multiple active memberships)
  const activeMembershipOptions = useMemo<ActiveMembershipBenefitItem[]>(() => {
    if (
      customerMembershipBenefits?.activeMemberships &&
      customerMembershipBenefits.activeMemberships.length > 0
    ) {
      return customerMembershipBenefits.activeMemberships;
    }
    if (
      customerMembershipBenefits?.hasActiveMembership &&
      customerMembershipBenefits.membershipId
    ) {
      return [
        {
          membershipId: customerMembershipBenefits.membershipId,
          status: customerMembershipBenefits.status,
          membershipCode: customerMembershipBenefits.membershipCode,
          planSnapshot: customerMembershipBenefits.planSnapshot,
          startDate: customerMembershipBenefits.startDate,
          endDate: customerMembershipBenefits.endDate,
          permittedBranchIds: customerMembershipBenefits.permittedBranchIds,
        },
      ];
    }
    return [];
  }, [customerMembershipBenefits]);

  const getEligibleMembershipsForService = React.useCallback(
    (srv: Service | undefined, isCustom = false): ActiveMembershipBenefitItem[] => {
      return activeMembershipOptions.filter((m) => {
        const benefits = m.planSnapshot?.benefits;
        const pct = benefits?.serviceDiscountPercentage || 0;
        if (pct <= 0) return false;
        if (isCustom) return true;
        if (!srv) return false;
        return isServiceEligibleForMembershipBenefits(srv, benefits);
      });
    },
    [activeMembershipOptions],
  );

  // Clear invalid appliedSubscriptionId / appliedCustomerMembershipId when customer or effective branch changes
  useEffect(() => {
    const currentServices = (getValues("services") || []) as NonNullable<
      CreateAppointmentSchemaType["services"]
    >;
    let hasChanged = false;

    const validMembershipIds = new Set(
      activeMembershipOptions.map((m) => m.membershipId),
    );

    const sanitized = currentServices.map((s) => {
      if (s.serviceType === "registered") {
        let nextReg = s;
        if (s.appliedSubscriptionId) {
          const subCandidates = subscriptionsByService.get(s.serviceId) || [];
          const isStillValid =
            s.appliedSubscriptionId === "auto"
              ? subCandidates.some((c) => c.remaining > 0)
              : subCandidates.some(
                  (c) =>
                    c.subscriptionId === s.appliedSubscriptionId &&
                    c.remaining > 0,
                );
          if (!isStillValid) {
            hasChanged = true;
            nextReg = {
              ...nextReg,
              appliedSubscriptionId: null,
            };
          }
        }
        if (
          nextReg.appliedCustomerMembershipId &&
          nextReg.appliedCustomerMembershipId !== "auto" &&
          !validMembershipIds.has(nextReg.appliedCustomerMembershipId)
        ) {
          hasChanged = true;
          nextReg = {
            ...nextReg,
            appliedCustomerMembershipId: null,
          };
        }
        return nextReg;
      }

      if (
        s.appliedCustomerMembershipId &&
        s.appliedCustomerMembershipId !== "auto" &&
        !validMembershipIds.has(s.appliedCustomerMembershipId)
      ) {
        hasChanged = true;
        return {
          ...s,
          appliedCustomerMembershipId: null,
        };
      }

      return s;
    });

    if (hasChanged) {
      setValue("services", sanitized, { shouldValidate: true });
    }
  }, [
    activeMembershipOptions,
    effectiveBranchId,
    getValues,
    setValue,
    subscriptionsByService,
    watchedCustomerId,
  ]);

  // Diagnose ineligible active subscriptions for the selected customer to provide clear UX explanation
  const subscriptionIneligibilityNotice = useMemo(() => {
    if (!watchedCustomerId || activeSubscriptions.length === 0) return null;

    // Check if customer has active subscriptions that are blocked specifically by branch restriction
    const branchBlockedSubs = activeSubscriptions.filter((sub) => {
      const members = sub.members;
      const hasMembersArray = Array.isArray(members);
      const memberEntry = hasMembersArray
        ? members.find((m) => m.customerId === watchedCustomerId)
        : undefined;

      // Must be a member (or legacy sub)
      if (hasMembersArray && !memberEntry) return false;

      // Check if blocked by subscription branch or member branch
      const isSubBranchBlocked = Boolean(
        effectiveBranchId &&
        sub.permittedBranchIds &&
        sub.permittedBranchIds.length > 0 &&
        !sub.permittedBranchIds.includes(effectiveBranchId),
      );

      const isMemberBranchBlocked = Boolean(
        effectiveBranchId &&
        memberEntry?.permittedBranchIds &&
        memberEntry.permittedBranchIds.length > 0 &&
        !memberEntry.permittedBranchIds.includes(effectiveBranchId),
      );

      return isSubBranchBlocked || isMemberBranchBlocked;
    });

    if (branchBlockedSubs.length > 0 && subscriptionsByService.size === 0) {
      return "This customer's subscription plan is not permitted for redemption at the current branch.";
    }

    return null;
  }, [
    activeSubscriptions,
    effectiveBranchId,
    subscriptionsByService.size,
    watchedCustomerId,
  ]);

  // Set of all registered service IDs for which this customer has at least 1 remaining entitlement
  const subscribedServiceIds = useMemo(() => {
    const set = new Set<string>();
    subscriptionsByService.forEach((candidates, serviceId) => {
      if (candidates.some((c) => c.remaining > 0)) {
        set.add(serviceId);
      }
    });
    return set;
  }, [subscriptionsByService]);

  // Aggregate quota helper for backward compatibility
  const subscriptionQuotaByService = useMemo(() => {
    const map = new Map<
      string,
      {
        subscriptionId: string;
        subscriptionCode: string;
        remaining: number;
        total: number;
        used: number;
        endDate?: string;
        status?: string;
        paymentStatus?: string;
        amountDue?: number;
        isPaid?: boolean;
        isRedeemable: boolean;
        candidates: Array<{
          subscriptionId: string;
          subscriptionCode: string;
          remaining: number;
          used: number;
          total: number;
          endDate?: string;
          status?: string;
          paymentStatus?: string;
          amountDue?: number;
          isPaid?: boolean;
          isRedeemable: boolean;
        }>;
      }
    >();

    subscriptionsByService.forEach((candidates, serviceId) => {
      if (candidates.length > 0) {
        const primary = candidates[0]; // Earliest expiring
        const totalRemaining = candidates.reduce((s, c) => s + c.remaining, 0);
        const totalAllocated = candidates.reduce((s, c) => s + c.total, 0);
        const totalUsed = candidates.reduce((s, c) => s + c.used, 0);
        map.set(serviceId, {
          subscriptionId: primary.subscriptionId,
          subscriptionCode: primary.subscriptionCode,
          remaining: totalRemaining,
          total: totalAllocated,
          used: totalUsed,
          endDate: primary.endDate,
          status: primary.status,
          paymentStatus: primary.paymentStatus,
          amountDue: primary.amountDue,
          isPaid: primary.isPaid,
          isRedeemable: primary.isRedeemable,
          candidates,
        });
      }
    });

    return map;
  }, [subscriptionsByService]);

  const effectiveBranchTimezone = useMemo(() => {
    if (selectedBranchId) {
      const match = availableBranches.find((b) => b.id === selectedBranchId);
      if (match?.timezone) return match.timezone;
    }
    return currentBranch?.timezone || "Asia/Kolkata";
  }, [selectedBranchId, availableBranches, currentBranch]);

  const effectiveCustomerGender = useMemo(() => {
    const g = selectedCustomer?.gender;
    if (
      g === "male" ||
      g === "female" ||
      g === "other" ||
      g === "prefer_not_to_say"
    ) {
      return g;
    }
    return undefined;
  }, [selectedCustomer?.gender]);

  // Booking-only lookups return the fields needed by this workflow.
  const {
    data: bookingServicesData,
    isLoading: isLoadingServices,
    isFetching: isFetchingServices,
    isSuccess: isSuccessServices,
    isError: isErrorServices,
  } = useAppointmentBookingServices(
    {
      branchId: selectedBranchId || "",
      customerGender: effectiveCustomerGender,
    },
    Boolean(isOpen && selectedBranchId),
  );
  const categories: AppointmentBookingServiceCategory[] = useMemo(
    () =>
      [...(bookingServicesData?.categories || [])].sort((a, b) =>
        a.name.localeCompare(b.name),
      ),
    [bookingServicesData?.categories],
  );

  const services: Service[] = useMemo(
    () => bookingServicesData?.services || EMPTY_SERVICES,
    [bookingServicesData?.services],
  );

  const {
    data: bookingStaffData,
    isLoading: isLoadingEmployees,
  } = useAppointmentBookingStaff(
    {
      branchId: selectedBranchId || "",
      serviceIds: [],
    },
    { enabled: Boolean(isOpen && selectedBranchId) },
  );

  const employees: AppointmentBookingStaff[] = useMemo(
    () => bookingStaffData || EMPTY_EMPLOYEES,
    [bookingStaffData],
  );

  // Compute service count per category for current eligible services catalog
  const serviceCategoryCountMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of services) {
      const rawCatId =
        typeof s.categoryId === "object" ? s.categoryId?._id : s.categoryId;
      const catId = rawCatId || "uncategorized";
      map.set(catId, (map.get(catId) || 0) + 1);
    }
    return map;
  }, [services]);

  // Identify any selected registered services that are no longer available in the eligible service result set.
  // Incompatibility is ONLY established when:
  // 1. The query has completed successfully (isSuccessServices === true)
  // 2. The query is neither loading nor refetching in-flight (isLoadingServices === false && isFetchingServices === false)
  // 3. No query error occurred (isErrorServices === false)
  // Query errors, stale data, and loading transitions must never falsely mark a service as incompatible.
  const incompatibleServices = useMemo(() => {
    if (
      !isSuccessServices ||
      isLoadingServices ||
      isFetchingServices ||
      isErrorServices ||
      services.length === 0
    ) {
      return [];
    }
    const availableServiceIdSet = new Set(services.map((s) => s.id));
    return selectedServices.filter(
      (s): s is Extract<typeof s, { serviceType: "registered" }> =>
        s.serviceType === "registered" &&
        !availableServiceIdSet.has(s.serviceId),
    );
  }, [
    isSuccessServices,
    isLoadingServices,
    isFetchingServices,
    isErrorServices,
    services,
    selectedServices,
  ]);

  const hasIncompatibleServices = incompatibleServices.length > 0;

  const handleRemoveIncompatibleServices = () => {
    const availableServiceIdSet = new Set(services.map((s) => s.id));
    const prunedServices = selectedServices.filter((s) => {
      if (s.serviceType === "custom") return true;
      return availableServiceIdSet.has(s.serviceId);
    });
    setValue("services", prunedServices, { shouldValidate: true });
    toast.info("Incompatible services removed from appointment.");
  };

  // Scoped availability API (GET /appointments/availability/staff) handles conflicts and leaves
  const dayAppointments: Appointment[] = EMPTY_APPOINTMENTS;

  // Calculate requested total duration
  const requestedDuration = useMemo(() => {
    return selectedServices.reduce((acc, item) => {
      if (item.serviceType === "custom") {
        return acc + (Number(item.duration) || 0);
      }
      const srv = services.find((s) => s.id === item.serviceId);
      return acc + (srv?.duration || 0);
    }, 0);
  }, [selectedServices, services]);

  const appointmentDate = selectedDate || format(new Date(), "yyyy-MM-dd");
  const dayLeaves: Leave[] = EMPTY_LEAVES;

  // Quick lookup map: staffId -> active leave on selected date
  const staffLeaveMap = useMemo(() => {
    const map = new Map<string, Leave>();
    for (const leave of dayLeaves) {
      if (leave.status === "approved" && leave.staffId) {
        // Double-check date range inclusion: leave.startDate <= appointmentDate <= leave.endDate
        const start = leave.startDate;
        const end = leave.endDate || leave.startDate;
        if (appointmentDate >= start && appointmentDate <= end) {
          map.set(leave.staffId, leave);
        }
      }
    }
    return map;
  }, [dayLeaves, appointmentDate]);

  // Authoritative real-time staff availability query from backend
  const { data: slotAvailabilityData } = useStaffAvailability(
    {
      branchId: effectiveBranchId,
      date: appointmentDate || format(new Date(), "yyyy-MM-dd"),
      startTime: selectedStartTime || "09:00",
      duration: requestedDuration > 0 ? requestedDuration : 30,
      serviceIds: selectedServiceIds,
    },
    {
      enabled: Boolean(
        isOpen &&
        effectiveBranchId &&
        appointmentDate &&
        selectedStartTime,
      ),
    },
  );

  // Map of staffId -> availability info for the chosen slot, duration & leave status
  const staffAvailabilityMap = useMemo(() => {
    const map = new Map<
      string,
      {
        isAvailable: boolean;
        isOnLeave: boolean;
        leaveReason?: string;
        conflictSlot?: string;
        status?: AvailabilityStatus;
        reasons?: AvailabilityReasonCode[];
        warnings?: AvailabilityReasonCode[];
        statusLabel?: string;
      }
    >();

    if (slotAvailabilityData?.staff && slotAvailabilityData.staff.length > 0) {
      for (const evalItem of slotAvailabilityData.staff) {
        const isAvail = evalItem.status === "available";
        const isLeave =
          evalItem.reasons.includes("APPROVED_LEAVE") ||
          evalItem.reasons.includes("PARTIAL_DAY_LEAVE_CONFLICT");

        // Primary reason label derived from authoritative REASON_LABELS
        let label = "";
        if (evalItem.reasons && evalItem.reasons.length > 0) {
          const primaryReason = evalItem.reasons[0] as AvailabilityReasonCode;
          label = (primaryReason in REASON_LABELS)
            ? REASON_LABELS[primaryReason]
            : String(primaryReason);
        } else if (evalItem.status === "requires_review") {
          label = "Attendance Review Required";
        } else if (!isAvail) {
          label = "Unavailable";
        }

        map.set(evalItem.staffId, {
          isAvailable: isAvail,
          isOnLeave: isLeave,
          leaveReason: isLeave ? label : undefined,
          status: evalItem.status,
          reasons: evalItem.reasons,
          warnings: evalItem.warnings,
          statusLabel: label,
        });
      }
      return map;
    }

    for (const emp of employees) {
      // 1. Check if employee is on approved leave today
      const leave = staffLeaveMap.get(emp.id);
      if (leave) {
        map.set(emp.id, {
          isAvailable: false,
          isOnLeave: true,
          leaveReason: leave.leaveType || leave.reason || "On Leave",
          status: "unavailable",
          reasons: ["APPROVED_LEAVE"],
          statusLabel: "On Leave",
        });
        continue;
      }

      if (!selectedStartTime) {
        map.set(emp.id, { isAvailable: true, isOnLeave: false, status: "available", reasons: [] });
        continue;
      }

      const requestedStart = timeToMinutes(selectedStartTime);
      const duration = requestedDuration > 0 ? requestedDuration : 30;
      const requestedEnd = requestedStart + duration;

      // 2. Check any overlapping appointment for this employee
      const conflict = dayAppointments.find((app) => {
        if (!app.staffId || app.staffId !== emp.id) return false;
        const appStart = timeToMinutes(app.startTime);
        const appDuration = app.totalDuration || 30;
        const appEnd = app.endTime
          ? timeToMinutes(app.endTime)
          : appStart + appDuration;

        return (
          Math.max(requestedStart, appStart) < Math.min(requestedEnd, appEnd)
        );
      });

      if (conflict) {
        const appStart = conflict.startTime;
        const appDuration = conflict.totalDuration || 30;
        const appEnd =
          conflict.endTime ||
          minutesToTime(timeToMinutes(appStart) + appDuration);
        map.set(emp.id, {
          isAvailable: false,
          isOnLeave: false,
          conflictSlot: `${appStart} - ${appEnd}`,
          status: "unavailable",
          reasons: ["APPOINTMENT_CONFLICT"],
          statusLabel: `Busy: ${appStart} - ${appEnd}`,
        });
      } else {
        map.set(emp.id, { isAvailable: true, isOnLeave: false, status: "available", reasons: [] });
      }
    }

    return map;
  }, [
    slotAvailabilityData,
    employees,
    staffLeaveMap,
    dayAppointments,
    selectedStartTime,
    requestedDuration,
  ]);

  // Filter and sort staff: available first, then unavailable, ensuring service qualification
  const qualifiedEmployees = useMemo(() => {
    let list = employees;
    if (selectedServiceIds.length > 0) {
      list = employees.filter((emp) => {
        const avail = staffAvailabilityMap.get(emp.id);
        if (avail?.reasons?.includes("SERVICE_NOT_SUPPORTED")) {
          return false;
        }
        return selectedServiceIds.every((reqServiceId) =>
          emp.serviceIds.includes(reqServiceId),
        );
      });
    }

    return [...list].sort((a, b) => {
      const aAvail = staffAvailabilityMap.get(a.id)?.isAvailable ? 0 : 1;
      const bAvail = staffAvailabilityMap.get(b.id)?.isAvailable ? 0 : 1;
      if (aAvail !== bAvail) return aAvail - bAvail;
      return a.name.localeCompare(b.name);
    });
  }, [employees, selectedServiceIds, staffAvailabilityMap]);

  // Derived restricted membership eligible service IDs (only when membership has allowlist restrictions)
  const restrictedMembershipServiceIds = useMemo<Set<string>>(() => {
    const benefits = customerMembershipBenefits?.hasActiveMembership
      ? customerMembershipBenefits.planSnapshot?.benefits
      : null;
    if (!benefits || !(benefits.serviceDiscountPercentage > 0)) {
      return new Set();
    }
    const hasAllowlist =
      (benefits.eligibleServiceIds?.length ?? 0) > 0 ||
      (benefits.eligibleServiceCategoryIds?.length ?? 0) > 0;
    if (!hasAllowlist) {
      return new Set();
    }
    const ids = new Set<string>();
    for (const s of services) {
      if (isServiceEligibleForMembershipBenefits(s, benefits)) {
        ids.add(s.id);
      }
    }
    return ids;
  }, [services, customerMembershipBenefits]);

  // Derived active category: if "subscribed" or "membership" is selected but empty, fall back to "all"
  const activeCategoryId =
    (selectedCategoryId === "subscribed" && subscribedServiceIds.size === 0) ||
    (selectedCategoryId === "membership" &&
      restrictedMembershipServiceIds.size === 0)
      ? "all"
      : selectedCategoryId;

  // Filter services by category pill + search text + selected filter + subscribed/membership filter
  const filteredServices = useMemo<Service[]>(() => {
    let result = services;
    if (activeCategoryId === "selected") {
      result = result.filter((s: Service) => selectedServiceIds.includes(s.id));
    } else if (activeCategoryId === "subscribed") {
      result = result.filter((s: Service) => subscribedServiceIds.has(s.id));
    } else if (activeCategoryId === "membership") {
      result = result.filter((s: Service) =>
        restrictedMembershipServiceIds.has(s.id),
      );
    } else if (activeCategoryId !== "all") {
      result = result.filter((s: Service) => {
        const catId =
          typeof s.categoryId === "object" ? s.categoryId?._id : s.categoryId;
        return catId === activeCategoryId;
      });
    }
    if (serviceSearch.trim()) {
      const lower = serviceSearch.toLowerCase();
      result = result.filter((s: Service) =>
        s.name.toLowerCase().includes(lower),
      );
    }
    return result;
  }, [
    services,
    activeCategoryId,
    serviceSearch,
    selectedServiceIds,
    subscribedServiceIds,
    restrictedMembershipServiceIds,
  ]);

  // Pricing & duration totals with accurate subscription and membership discount deductions
  const selectedServicesSummary = useMemo(() => {
    let totalDuration = 0;
    let grossSubtotal = 0;
    let subscriptionDeduction = 0;
    let membershipDeduction = 0;
    let coveredCount = 0;
    let appliedMembershipLabel: string | null = null;

    const resolveLineMembership = (
      explicitMemId: string | null | undefined,
      eligibleList: ActiveMembershipBenefitItem[],
    ) => {
      if (explicitMemId === null || eligibleList.length === 0) return null;
      if (explicitMemId && explicitMemId !== "auto") {
        return eligibleList.find((m) => m.membershipId === explicitMemId) || null;
      }
      return eligibleList[0] || null;
    };

    for (const item of selectedServices) {
      if (item.serviceType === "custom") {
        const duration = Number(item.duration) || 0;
        const price = Number(item.price) || 0;
        totalDuration += duration;
        grossSubtotal += price;
        const eligibleMems = getEligibleMembershipsForService(undefined, true);
        const chosenMem = resolveLineMembership(
          item.appliedCustomerMembershipId,
          eligibleMems,
        );
        const pct = chosenMem?.planSnapshot?.benefits?.serviceDiscountPercentage || 0;
        if (pct > 0) {
          const disc = Number(((price * pct) / 100).toFixed(2));
          membershipDeduction += disc;
          if (!appliedMembershipLabel) {
            appliedMembershipLabel = chosenMem?.planSnapshot?.name || "Member";
          }
        }
      } else {
        const srv = services.find((s: Service) => s.id === item.serviceId);
        if (srv) {
          totalDuration += srv.duration || 0;
          const itemPrice =
            item.customPrice !== undefined && item.customPrice !== null
              ? Number(item.customPrice)
              : (srv.pricing?.basePrice ?? 0);

          grossSubtotal += itemPrice;

          if (item.appliedSubscriptionId) {
            coveredCount += 1;
            subscriptionDeduction += itemPrice;
          } else {
            const eligibleMems = getEligibleMembershipsForService(srv, false);
            const chosenMem = resolveLineMembership(
              item.appliedCustomerMembershipId,
              eligibleMems,
            );
            const pct =
              chosenMem?.planSnapshot?.benefits?.serviceDiscountPercentage || 0;
            if (pct > 0) {
              const disc = Number(((itemPrice * pct) / 100).toFixed(2));
              membershipDeduction += disc;
              if (!appliedMembershipLabel) {
                appliedMembershipLabel =
                  chosenMem?.planSnapshot?.name || "Member";
              }
            }
          }
        }
      }
    }

    const netTotal = Math.max(
      0,
      Number(
        (grossSubtotal - subscriptionDeduction - membershipDeduction).toFixed(
          2,
        ),
      ),
    );

    return {
      count: selectedServices.length,
      totalDuration,
      grossSubtotal,
      subscriptionDeduction,
      membershipDeduction,
      netTotal,
      coveredCount,
      hasMembershipDiscount: membershipDeduction > 0,
      membershipTierName:
        appliedMembershipLabel ||
        customerMembershipBenefits?.planSnapshot?.name ||
        "Member",
    };
  }, [
    services,
    selectedServices,
    customerMembershipBenefits,
    getEligibleMembershipsForService,
  ]);

  // Group filtered services by category for clean accordion navigation when 100s of services exist
  const categorizedServices = useMemo(() => {
    const groups: {
      categoryId: string;
      categoryName: string;
      services: Service[];
    }[] = [];

    // Special category grouping when filtered directly to "subscribed" or "membership"
    if (activeCategoryId === "subscribed") {
      if (filteredServices.length > 0) {
        groups.push({
          categoryId: "subscribed",
          categoryName: "Subscribed Services",
          services: filteredServices,
        });
      }
      return groups;
    }

    if (activeCategoryId === "membership") {
      if (filteredServices.length > 0) {
        groups.push({
          categoryId: "membership",
          categoryName: "Membership Eligible Services",
          services: filteredServices,
        });
      }
      return groups;
    }

    const categoryMap = new Map<string, string>();
    for (const cat of categories) {
      categoryMap.set(cat.id, cat.name);
    }

    const groupedMap = new Map<string, Service[]>();

    for (const srv of filteredServices) {
      const rawCatId =
        typeof srv.categoryId === "object"
          ? srv.categoryId?._id
          : srv.categoryId;
      const catId = rawCatId || "uncategorized";
      if (!groupedMap.has(catId)) {
        groupedMap.set(catId, []);
      }
      groupedMap.get(catId)!.push(srv);
    }

    // Preserve category order as given by categories query
    for (const cat of categories) {
      const list = groupedMap.get(cat.id);
      if (list && list.length > 0) {
        groups.push({
          categoryId: cat.id,
          categoryName: cat.name,
          services: list,
        });
        groupedMap.delete(cat.id);
      }
    }

    // Append any remaining categories
    for (const [catId, list] of groupedMap.entries()) {
      if (list.length > 0) {
        groups.push({
          categoryId: catId,
          categoryName:
            categoryMap.get(catId) ||
            (catId === "uncategorized" ? "General / Other" : "Category"),
          services: list,
        });
      }
    }

    // Sort services alphabetically within each group and sort groups alphabetically by categoryName
    for (const group of groups) {
      group.services.sort((a, b) => a.name.localeCompare(b.name));
    }
    groups.sort((a, b) => a.categoryName.localeCompare(b.categoryName));

    return groups;
  }, [filteredServices, categories, activeCategoryId]);

  const toggleCategoryCollapse = (catId: string) => {
    setCollapsedCategories((prev) => {
      const isCurrentlyOpen = prev[catId] === false;
      return {
        ...prev,
        [catId]: isCurrentlyOpen ? true : false,
      };
    });
  };

  // Synchronize dialog open/reset
  const prevIsOpen = useRef(isOpen);
  useEffect(() => {
    if (isOpen && !prevIsOpen.current) {
      setConflictError(null);
      setServiceSearch("");
      setSelectedCategoryId("all");
      setCollapsedCategories({});
      setSelectedCustomer(null);
      reset({
        branchId: currentBranchId || "",
        customerId: "",
        services: [],
        serviceIds: [],
        staffId: defaultStaffId ?? null,
        date: format(new Date(), "yyyy-MM-dd"),
        startTime: defaultStartTime || format(new Date(), "HH:mm"),
        bookingType: defaultBookingType,
        notes: "",
        reminder: {
          enabled: defaultBookingType === "advance",
          channel: "both",
          offsetMinutes: 60,
        },
      });
    }
    prevIsOpen.current = isOpen;
  }, [isOpen, currentBranchId, defaultBookingType, defaultStaffId, defaultStartTime, reset]);

  // Synchronize branch changes while dialog is open:
  // If staff was assigned for branch A, but target branch changes to B, reset staffId to prevent cross-branch leaks.
  const prevBranchIdRef = useRef(effectiveBranchId);
  useEffect(() => {
    if (!isOpen) {
      prevBranchIdRef.current = effectiveBranchId;
      return;
    }

    if (
      prevBranchIdRef.current !== undefined &&
      prevBranchIdRef.current !== effectiveBranchId
    ) {
      // Branch changed while dialog open
      if (selectedStaffId) {
        setValue("staffId", null);
        toast.info(
          "Assigned staff was cleared because the target branch changed.",
        );
      }
    }
    prevBranchIdRef.current = effectiveBranchId;
  }, [effectiveBranchId, selectedStaffId, setValue, isOpen]);

  // Use a callback ref so that the wheel listener is reliably attached to Quick Slots
  const setQuickSlotsRef = React.useCallback((node: HTMLDivElement | null) => {
    if (node) {
      const onWheelHandler = (e: WheelEvent) => {
        if (e.deltaY !== 0) {
          e.preventDefault();
          e.stopPropagation();
          node.scrollLeft += e.deltaY;
        }
      };

      node.addEventListener("wheel", onWheelHandler, { passive: false });
      (node as unknown as { _cleanupWheel?: () => void })._cleanupWheel =
        () => {
          node.removeEventListener("wheel", onWheelHandler);
        };
    }
  }, []);

  // Use a callback ref so that horizontal mouse wheel scrolling works seamlessly on Category Filter Tabs
  const setCategoryTabsRef = React.useCallback(
    (node: HTMLDivElement | null) => {
      if (node) {
        const onWheelHandler = (e: WheelEvent) => {
          if (e.deltaY !== 0) {
            e.preventDefault();
            e.stopPropagation();
            node.scrollLeft += e.deltaY;
          }
        };

        node.addEventListener("wheel", onWheelHandler, { passive: false });
        (node as unknown as { _cleanupWheel?: () => void })._cleanupWheel =
          () => {
            node.removeEventListener("wheel", onWheelHandler);
          };
      }
    },
    [],
  );

  const handleFormSubmit = async (data: CreateAppointmentSchemaType) => {
    setConflictError(null);

    if (hasIncompatibleServices) {
      const msg =
        "Please remove or replace incompatible services before booking.";
      setConflictError(msg);
      toast.error(msg);
      return;
    }

    const formattedServices = (data.services || []).map((s) => {
      if (s.serviceType === "custom") {
        return {
          serviceType: "custom" as const,
          name: s.name.trim(),
          duration: Math.max(
            1,
            Math.min(720, Math.round(Number(s.duration) || 1)),
          ),
          price: Math.max(0, Number(s.price) || 0),
          appliedCustomerMembershipId:
            s.appliedCustomerMembershipId === undefined
              ? undefined
              : s.appliedCustomerMembershipId,
          _id: s._id,
          id: s.id,
        };
      }
      return {
        serviceType: "registered" as const,
        serviceId: s.serviceId,
        customPrice:
          s.customPrice !== undefined && s.customPrice !== null
            ? Number(s.customPrice)
            : undefined,
        // Preserve explicit null (opt-out) instead of coercing to undefined!
        appliedSubscriptionId:
          s.appliedSubscriptionId === undefined ? null : s.appliedSubscriptionId,
        appliedCustomerMembershipId:
          s.appliedCustomerMembershipId === undefined
            ? undefined
            : s.appliedCustomerMembershipId,
      };
    });

    const registeredServiceIds = formattedServices
      .map((s) => ("serviceId" in s ? s.serviceId : undefined))
      .filter((id): id is string => Boolean(id));

    // Enforce production invariants: walk-in appointments are strictly today and require no reminders.
    // If there are no registered services (e.g. custom-only appointment), omit serviceIds completely
    // so the backend validation doesn't reject empty serviceIds array ([]) while services is populated.
    const serviceIdsPayload =
      registeredServiceIds.length > 0
        ? { serviceIds: registeredServiceIds }
        : {};

    const payload: CreateAppointmentSchemaType =
      data.bookingType === "walk_in"
        ? {
            ...data,
            services: formattedServices,
            ...serviceIdsPayload,
            date: format(new Date(), "yyyy-MM-dd"),
            reminder: {
              enabled: false,
              channel: "both",
              offsetMinutes: 60,
            },
          }
        : {
            ...data,
            services: formattedServices,
            ...serviceIdsPayload,
          };
    if (registeredServiceIds.length === 0) {
      delete (payload as { serviceIds?: string[] }).serviceIds;
    }

    // Validate that the appointment does not spill past calendar midnight (1440 minutes)
    if (data.startTime && selectedServicesSummary.totalDuration > 0) {
      const startMin = timeToMinutes(data.startTime);
      const endMin = startMin + selectedServicesSummary.totalDuration;
      if (endMin > 1440) {
        toast.error(
          `Overnight appointments across calendar midnight are not supported. This booking starts at ${data.startTime} and takes ${selectedServicesSummary.totalDuration} mins (ends past midnight at ${minutesToTime(endMin)}). Please adjust the start time or split into multiple appointments.`,
        );
        return;
      }
    }

    // Validate that the selected staff is available
    if (data.staffId) {
      const avail = staffAvailabilityMap.get(data.staffId);
      if (avail && avail.status === "requires_review") {
        const msg = `Selected staff member availability requires manager review (${avail.statusLabel || "Attendance Review Required"}). Cannot confirm booking.`;
        setConflictError(msg);
        toast.error(msg);
        return;
      }
      if (avail && !avail.isAvailable) {
        const msg = `Selected staff member is unavailable (${avail.statusLabel || "Unavailable"}). Please reassign to an available staff member.`;
        setConflictError(msg);
        toast.error(msg);
        return;
      }
    }

    try {
      await onSubmit(payload);
      onClose();
    } catch (err: unknown) {
      const axiosError = err as {
        response?: { status?: number; data?: { message?: string } };
      };
      if (axiosError.response?.status === 409) {
        const msg =
          axiosError.response.data?.message ||
          "Scheduling conflict: The selected staff or time slot is unavailable.";
        setConflictError(msg);
        toast.error(msg);
      } else {
        toast.error(
          axiosError.response?.data?.message || "Failed to create appointment.",
        );
      }
    }
  };

  // Measure available height inside the Summary Card so the services list fills the entire card down to the action buttons before scrolling
  const summaryCardRef = useRef<HTMLDivElement>(null);
  const [servicesMaxHeight, setServicesMaxHeight] = useState<number | null>(
    null,
  );

  useEffect(() => {
    if (!isOpen) return;
    const cardEl = summaryCardRef.current;
    if (!cardEl) return;

    const measureCardSpace = () => {
      // The card's rendered height (stretched by flex-1 to fill the column)
      const cardHeight = cardEl.clientHeight;
      if (cardHeight > 100) {
        // Find header and discount elements inside the card to compute exact remaining height
        const headerEl = cardEl.querySelector(".booking-summary-header");
        const discountEl = cardEl.querySelector(".booking-summary-discount");
        const headerHeight = headerEl
          ? (headerEl as HTMLElement).offsetHeight
          : 60;
        const discountHeight = discountEl
          ? (discountEl as HTMLElement).offsetHeight
          : 0;
        // Total internal padding (p-4 is 16px top + 16px bottom = 32px) + flex gap (gap-3 is 12px)
        const innerPaddingAndGaps = 32 + 16;
        const exactAvailable =
          cardHeight - headerHeight - discountHeight - innerPaddingAndGaps;
        setServicesMaxHeight(Math.max(160, exactAvailable));
      }
    };

    // Run initial measurement
    measureCardSpace();

    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(() => {
        measureCardSpace();
      });

      observer.observe(cardEl);
      return () => observer.disconnect();
    }
  }, [isOpen, selectedServicesSummary.coveredCount]);

  const handleRemoveServiceByIndex = React.useCallback(
    (index: number) => {
      const current = (getValues("services") || []) as NonNullable<
        CreateAppointmentSchemaType["services"]
      >;
      const updated = current.filter((_, i: number) => i !== index);
      const updatedSelectedServiceIds = updated
        .filter(
          (s): s is Extract<typeof s, { serviceType: "registered" }> =>
            s.serviceType === "registered",
        )
        .map((s) => s.serviceId);
      setValue("services", updated, { shouldValidate: true });
      setValue("serviceIds", updatedSelectedServiceIds);

      // Verify assigned staff capability
      const currStaffId = getValues("staffId");
      if (currStaffId && updatedSelectedServiceIds.length > 0) {
        const assignedServices =
          employees.find((employee) => employee.id === currStaffId)?.serviceIds ||
          [];
        const isStillQualified = updatedSelectedServiceIds.every(
          (srvId: string) => assignedServices.includes(srvId),
        );
        if (!isStillQualified) {
          setValue("staffId", null);
          const assignedStaffObj = employees.find((e) => e.id === currStaffId);
          toast.info(
            `${assignedStaffObj?.name || "Selected staff"} was unassigned because they do not offer all selected services.`,
          );
        }
      }
    },
    [getValues, setValue, employees],
  );

  const handleRemoveService = React.useCallback(
    (serviceId: string) => {
      const current = (getValues("services") || []) as NonNullable<
        CreateAppointmentSchemaType["services"]
      >;
      const idx = current.findIndex(
        (s) => s.serviceType === "registered" && s.serviceId === serviceId,
      );
      if (idx !== -1) {
        handleRemoveServiceByIndex(idx);
      }
    },
    [getValues, handleRemoveServiceByIndex],
  );

  const handleServiceToggle = (service: Service) => {
    const isSelected = selectedServices.some(
      (s) => s.serviceType === "registered" && s.serviceId === service.id,
    );

    if (isSelected) {
      handleRemoveService(service.id);
    } else {
      // Auto-attach active subscription entitlement if available for this customer (explicit subscriptionId ensures WYSIWYG binding for both primary and beneficiary members)
      const subQuota = subscriptionQuotaByService.get(service.id);
      const appliedSubscriptionId =
        subQuota && subQuota.remaining > 0 ? subQuota.subscriptionId : null;
      const eligibleMems = getEligibleMembershipsForService(service, false);
      const appliedCustomerMembershipId =
        eligibleMems.length > 0 ? eligibleMems[0].membershipId : undefined;

      const updated = [
        ...selectedServices,
        {
          serviceType: "registered" as const,
          serviceId: service.id,
          customPrice: undefined,
          appliedSubscriptionId,
          appliedCustomerMembershipId,
        },
      ];
      const updatedSelectedServiceIds = updated
        .filter(
          (s): s is Extract<typeof s, { serviceType: "registered" }> =>
            s.serviceType === "registered",
        )
        .map((s) => s.serviceId);
      setValue("services", updated, { shouldValidate: true });
      setValue("serviceIds", updatedSelectedServiceIds);

      // Verify assigned staff capability
      if (selectedStaffId && updatedSelectedServiceIds.length > 0) {
        const assignedServices =
          employees.find((employee) => employee.id === selectedStaffId)
            ?.serviceIds || [];
        const isStillQualified = updatedSelectedServiceIds.every((srvId) =>
          assignedServices.includes(srvId),
        );
        if (!isStillQualified) {
          setValue("staffId", null);
          const assignedStaffObj = employees.find(
            (e) => e.id === selectedStaffId,
          );
          toast.info(
            `${assignedStaffObj?.name || "Selected staff"} was unassigned because they do not offer all selected services.`,
          );
        }
      }
    }
  };

  const handleCustomPriceChange = React.useCallback(
    (serviceId: string, rawPrice: string) => {
      const current = (getValues("services") || []) as NonNullable<
        CreateAppointmentSchemaType["services"]
      >;
      const updated = current.map((s) => {
        if (s.serviceType !== "registered" || s.serviceId !== serviceId)
          return s;
        // Subscribed services cannot have custom/editable prices (covered by subscription plan)
        if (s.appliedSubscriptionId) return s;
        if (rawPrice.trim() === "") {
          return { ...s, customPrice: undefined };
        }
        const parsed = parseFloat(rawPrice);
        return {
          ...s,
          customPrice: isNaN(parsed) ? 0 : Math.max(0, parsed),
        };
      });
      setValue("services", updated, { shouldValidate: true });
    },
    [getValues, setValue],
  );

  const handleCustomServicePriceChange = React.useCallback(
    (index: number, rawPrice: string) => {
      const current = (getValues("services") || []) as NonNullable<
        CreateAppointmentSchemaType["services"]
      >;
      const updated = current.map((s, i: number) => {
        if (i !== index) return s;
        const parsed = parseFloat(rawPrice);
        const newPrice = isNaN(parsed) ? 0 : Math.max(0, parsed);
        return {
          ...s,
          price: newPrice,
        };
      });
      setValue("services", updated, { shouldValidate: true });
    },
    [getValues, setValue],
  );

  const handleToggleSubscriptionCoverage = React.useCallback(
    (serviceId: string, subId: string | null) => {
      const current = (getValues("services") || []) as NonNullable<
        CreateAppointmentSchemaType["services"]
      >;
      const updated = current.map((s) => {
        if (s.serviceType !== "registered" || s.serviceId !== serviceId)
          return s;
        const currentlyApplied =
          s.appliedSubscriptionId === subId ||
          (s.appliedSubscriptionId === "auto" && subId === "auto");
        const nextApplied = currentlyApplied ? null : subId;
        return {
          ...s,
          appliedSubscriptionId: nextApplied,
          // When covered by subscription, clear custom price override
          ...(nextApplied ? { customPrice: undefined } : {}),
        };
      });
      setValue("services", updated, { shouldValidate: true });
    },
    [getValues, setValue],
  );

  const handleSelectSubscriptionCoverage = React.useCallback(
    (serviceId: string, subId: string | null) => {
      const current = (getValues("services") || []) as NonNullable<
        CreateAppointmentSchemaType["services"]
      >;
      const updated = current.map((s) => {
        if (s.serviceType !== "registered" || s.serviceId !== serviceId)
          return s;
        return {
          ...s,
          appliedSubscriptionId: subId,
          ...(subId ? { customPrice: undefined } : {}),
        };
      });
      setValue("services", updated, { shouldValidate: true });
    },
    [getValues, setValue],
  );

  const handleSelectRegisteredMembership = React.useCallback(
    (serviceId: string, membershipId: string | null) => {
      const current = (getValues("services") || []) as NonNullable<
        CreateAppointmentSchemaType["services"]
      >;
      const updated = current.map((s) => {
        if (s.serviceType !== "registered" || s.serviceId !== serviceId)
          return s;
        return {
          ...s,
          appliedCustomerMembershipId: membershipId,
        };
      });
      setValue("services", updated, { shouldValidate: true });
    },
    [getValues, setValue],
  );

  const handleSelectCustomMembership = React.useCallback(
    (index: number, membershipId: string | null) => {
      const current = (getValues("services") || []) as NonNullable<
        CreateAppointmentSchemaType["services"]
      >;
      const updated = current.map((s, i: number) => {
        if (i !== index || s.serviceType !== "custom") return s;
        return {
          ...s,
          appliedCustomerMembershipId: membershipId,
        };
      });
      setValue("services", updated, { shouldValidate: true });
    },
    [getValues, setValue],
  );

  const handleAddCustomService = () => {
    const trimmedName = customServiceName.trim();
    if (!trimmedName) {
      setCustomServiceError("Service name is required.");
      return;
    }
    if (trimmedName.length > 120) {
      setCustomServiceError("Service name cannot exceed 120 characters.");
      return;
    }
    const durationNum = parseInt(customServiceDuration, 10);
    if (isNaN(durationNum) || durationNum < 1 || durationNum > 720) {
      setCustomServiceError("Duration must be between 1 and 720 minutes.");
      return;
    }
    const priceNum =
      customServicePrice === "" ? 0 : parseFloat(customServicePrice);
    if (isNaN(priceNum) || priceNum < 0) {
      setCustomServiceError("Agreed price must be 0 or higher.");
      return;
    }

    const eligibleCustomMems = getEligibleMembershipsForService(undefined, true);
    const newCustomService = {
      serviceType: "custom" as const,
      name: trimmedName,
      duration: durationNum,
      price: priceNum,
      appliedCustomerMembershipId:
        eligibleCustomMems.length > 0
          ? eligibleCustomMems[0].membershipId
          : undefined,
      id: `custom_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    };

    const updated = [...selectedServices, newCustomService];
    setValue("services", updated, { shouldValidate: true });
    toast.success(`Custom service "${trimmedName}" added.`);

    // Reset inputs & close modal
    setCustomServiceName("");
    setCustomServiceDuration("30");
    setCustomServicePrice("");
    setCustomServiceError(null);
    setShowAddCustomModal(false);
  };

  const dialogTitle =
    bookingType === "walk_in"
      ? "New Walk-In Appointment"
      : "New Advance Booking";

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      title={dialogTitle}
      maxWidth="4xl"
      className="h-[92vh] max-h-[92vh] w-full flex flex-col p-0 overflow-hidden"
    >
      <div className="flex flex-col h-full min-h-0 text-left">
        {/* Top Control Bar: Booking Type Selector & Branch / Timezone Context */}
        <div className="flex items-center justify-between px-6 py-3 border-b border-border bg-muted/30">
          <div className="flex items-center gap-1.5 p-1 bg-muted rounded-lg border border-border">
            <button
              type="button"
              disabled={!allowAdvanceBookings}
              title={
                allowAdvanceBookings
                  ? "Schedule an advance appointment"
                  : "Advance bookings are disabled in branch settings"
              }
              onClick={() => {
                setValue("bookingType", "advance", { shouldValidate: true });
                setValue("reminder.enabled", true);
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                !allowAdvanceBookings
                  ? "opacity-50 cursor-not-allowed text-muted-foreground"
                  : "cursor-pointer"
              } ${
                bookingType === "advance"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Calendar className="h-3.5 w-3.5 text-primary" />
              Advance Booking
            </button>
            <button
              type="button"
              disabled={!allowWalkIns}
              title={
                allowWalkIns
                  ? "Create a walk-in booking"
                  : "Walk-in bookings are disabled in branch settings"
              }
              onClick={() => {
                setValue("bookingType", "walk_in", { shouldValidate: true });
                setValue("date", format(new Date(), "yyyy-MM-dd"), {
                  shouldValidate: true,
                });
                setValue("startTime", format(new Date(), "HH:mm"), {
                  shouldValidate: true,
                });
                setValue("reminder.enabled", false);
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                !allowWalkIns
                  ? "opacity-50 cursor-not-allowed text-muted-foreground"
                  : "cursor-pointer"
              } ${
                bookingType === "walk_in"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <UserCheck className="h-3.5 w-3.5 text-purple-600" />
              Walk-In (Now)
            </button>
          </div>

          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            {isAllBranchesSelected && (
              <div className="w-56">
                <Controller
                  name="branchId"
                  control={control}
                  render={({ field }) => (
                    <MutationBranchSelector
                      value={field.value}
                      onChange={field.onChange}
                      branches={activeBranches}
                      error={errors.branchId?.message}
                    />
                  )}
                />
              </div>
            )}
            {!isAllBranchesSelected && (
              <div className="flex items-center gap-1 font-medium text-foreground text-xs">
                <MapPin className="h-3.5 w-3.5 text-primary" />
                <span>{currentBranch?.name || "Active Branch"}</span>
              </div>
            )}
            <span className="text-[11px] text-muted-foreground hidden sm:inline">
              ({effectiveBranchTimezone})
            </span>
          </div>
        </div>

        {/* Global Branch Requirement Banner if in "All Branches" mode */}
        {isBranchSelectionRequired && (
          <div className="mx-6 mt-3 p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl flex items-center gap-2.5 text-xs text-amber-700 dark:text-amber-400">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              Please select a specific <strong>Target Branch</strong> in the
              top-right before scheduling to view branch-specific staff
              availability and localized slots.
            </span>
          </div>
        )}

        {/* Conflict Notice Alert */}
        {conflictError && (
          <div className="mx-6 mt-4 p-3 bg-destructive/10 border border-destructive/30 rounded-xl space-y-1.5 text-xs text-destructive animate-in fade-in duration-200">
            <div className="flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">Scheduling Conflict: </span>
                {conflictError}
              </div>
            </div>
            {selectedStaffId && (
              <div className="flex items-center gap-2 pt-1 border-t border-destructive/20 text-[11px] text-foreground">
                <span>Stylist occupied?</span>
                <button
                  type="button"
                  onClick={() => {
                    setValue("staffId", null);
                    setConflictError(null);
                  }}
                  className="font-semibold text-primary underline hover:text-primary/80 cursor-pointer"
                >
                  Place into &quot;Unassigned Floor Queue&quot;
                </button>
              </div>
            )}
          </div>
        )}

        {/* 2-Column Responsive Body with balanced 6/6 width ratio */}
        <form
          onSubmit={handleSubmit(handleFormSubmit)}
          className="flex-1 min-h-0 overflow-y-auto lg:overflow-hidden px-6 py-5 grid grid-cols-1 lg:grid-cols-12 gap-7 items-stretch"
        >
          {/* LEFT COLUMN: Customer Selection, Catalog Browser & Scheduling (6 Cols) */}
          <div className="lg:col-span-6 space-y-5 flex flex-col justify-start lg:overflow-y-auto lg:pr-2 min-h-0">
            {/* Step 1: Customer Card & Selector */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <User className="h-3.5 w-3.5 text-primary" />
                  1. Customer Details{" "}
                  <span className="text-destructive">*</span>
                </label>
                {watchedCustomerId && (
                  <button
                    type="button"
                    onClick={() => {
                      setValue("customerId", "", { shouldValidate: true });
                      setSelectedCustomer(null);
                    }}
                    className="text-[11px] text-muted-foreground hover:text-foreground underline cursor-pointer"
                  >
                    Change Customer
                  </button>
                )}
              </div>

              {!watchedCustomerId ? (
                <Controller
                  name="customerId"
                  control={control}
                  render={({ field }) => (
                    <CustomerSelector
                      value={field.value}
                      appointmentLookup
                      onBookingChange={(id, customer) => {
                        field.onChange(id);
                        if (customer) {
                          setSelectedCustomer(customer);
                        } else {
                          setSelectedCustomer(null);
                        }
                      }}
                      branchId={selectedBranchId || undefined}
                      error={errors.customerId?.message}
                      disabled={isLoading}
                    />
                  )}
                />
              ) : (
                <div className="p-3 bg-card border border-border rounded-xl flex items-center justify-between gap-3 shadow-xs">
                  {/* Left: Unobstructed Customer Data */}
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="h-10 w-10 shrink-0 rounded-full bg-primary/10 text-primary font-bold flex items-center justify-center text-sm border border-primary/20">
                      {selectedCustomer?.name
                        ? selectedCustomer.name.slice(0, 2).toUpperCase()
                        : "CU"}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-foreground text-xs leading-snug wrap-break-word">
                        {selectedCustomer?.name || "Selected Customer"}
                      </div>
                      <div className="text-[11px] text-muted-foreground pt-0.5 space-y-0.5">
                        <div className="font-medium text-foreground/80 wrap-break-word">
                          {selectedCustomer?.phone || "No phone registered"}
                        </div>
                        {selectedCustomer?.email && (
                          <div className="text-muted-foreground wrap-break-word">
                            {selectedCustomer.email}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right Column: Badges stacked neatly one above each other */}
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    {/* 1. Active Plan */}
                    {activeSubscriptions.length > 0 && (
                      <div className="flex flex-col items-end gap-0.5">
                        <span className="text-[10px] bg-primary/10 text-primary font-bold px-2 py-0.5 rounded-md border border-primary/25 inline-flex items-center gap-1 shadow-2xs whitespace-nowrap">
                          <Layers className="h-3 w-3 text-primary shrink-0" />
                          {activeSubscriptions.length}{" "}
                          {activeSubscriptions.length === 1
                            ? "Active Plan"
                            : "Active Plans"}
                        </span>
                        {(() => {
                          const unpaidCount = activeSubscriptions.filter(
                            (s) =>
                              s.paymentStatus === "unpaid" ||
                              s.isPaid === false,
                          ).length;
                          const partialCount = activeSubscriptions.filter(
                            (s) => s.paymentStatus === "partially_paid",
                          ).length;
                          if (unpaidCount > 0) {
                            return (
                              <span className="text-[9px] bg-amber-500/15 text-amber-700 dark:text-amber-300 font-semibold px-1.5 py-0.2 rounded border border-amber-500/30 whitespace-nowrap">
                                {unpaidCount} Pending Payment
                              </span>
                            );
                          }
                          if (partialCount > 0) {
                            return (
                              <span className="text-[9px] bg-orange-500/15 text-orange-700 dark:text-orange-300 font-semibold px-1.5 py-0.2 rounded border border-orange-500/30 whitespace-nowrap">
                                {partialCount} Partially Paid
                              </span>
                            );
                          }
                          return null;
                        })()}
                      </div>
                    )}

                    {/* 2. Client Branch Status */}
                    {selectedCustomer?.homeBranchId && effectiveBranchId && (
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-md font-semibold border whitespace-nowrap ${
                          selectedCustomer.homeBranchId === effectiveBranchId
                            ? "text-blue-600 dark:text-blue-400 bg-blue-500/10 border-blue-500/20"
                            : "text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/20"
                        }`}
                        title={
                          selectedCustomer.homeBranchId === effectiveBranchId
                            ? "This branch is the customer's home branch"
                            : "Visiting client from another branch in your organization"
                        }
                      >
                        {selectedCustomer.homeBranchId === effectiveBranchId
                          ? "Home Client"
                          : "Visiting Client"}
                      </span>
                    )}

                    {/* 3. Verified Status */}
                    <span className="text-[10px] text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-md font-semibold border border-emerald-500/20 inline-flex items-center gap-1 whitespace-nowrap">
                      <Check className="h-2.5 w-2.5 stroke-3 shrink-0" />
                      Verified
                    </span>
                  </div>
                </div>
              )}

              {/* Customer Membership Privileges / Upsell Banner */}
              {watchedCustomerId && canViewMemberships && (
                <div className="p-2.5 rounded-xl border border-amber-500/30 bg-linear-to-r from-amber-500/10 via-amber-500/5 to-transparent text-xs flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <div className="p-1.5 rounded-lg bg-amber-500/20 text-amber-700 dark:text-amber-300">
                      <CreditCard className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="font-bold text-foreground block">
                        {customerMembershipBenefits?.hasActiveMembership
                          ? `Active Member: ${customerMembershipBenefits.planSnapshot?.name || "Member"}`
                          : "Customer has no active membership"}
                      </span>
                      <span className="text-[11px] text-muted-foreground block">
                        {customerMembershipBenefits?.hasActiveMembership
                          ? `${customerMembershipBenefits.planSnapshot?.benefits?.serviceDiscountPercentage ?? 0}% off salon services automatically applied to this booking.`
                          : "Upsell a membership to unlock exclusive service & product discounts."}
                      </span>
                    </div>
                  </div>

                  {canSellMembership && (
                    <button
                      type="button"
                      onClick={() => {
                        if (!watchedCustomerId) {
                          toast.error(
                            "Please select a customer first to sell a membership.",
                          );
                          return;
                        }
                        setIsSellMembershipOpen(true);
                      }}
                      className="h-7 px-2.5 rounded-lg text-xs font-semibold text-amber-700 dark:text-amber-300 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 flex items-center gap-1 transition-all cursor-pointer shadow-2xs whitespace-nowrap"
                    >
                      <Sparkles className="h-3 w-3 text-amber-600 dark:text-amber-400" />
                      <span>
                        {customerMembershipBenefits?.hasActiveMembership
                          ? "Upgrade / Add Plan"
                          : "Sell Membership"}
                      </span>
                    </button>
                  )}
                </div>
              )}

              {/* Branch restriction notice for customer subscriptions */}
              {canViewSubscriptions && subscriptionIneligibilityNotice && (
                <div className="p-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400 text-xs flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
                  <span>{subscriptionIneligibilityNotice}</span>
                </div>
              )}
            </div>

            {/* Step 2: Service Catalog Selector (Production-Grade High-Density Master-Detail UX) */}
            <div className="space-y-3">
              {/* Header: Label + Selected Counter Badge */}
              <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                <div className="flex items-center gap-2 flex-wrap min-w-0">
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5 leading-none">
                    <Scissors className="h-3.5 w-3.5 text-primary shrink-0" />
                    <span>2. Select Services</span>
                    <span className="text-destructive">*</span>
                  </label>

                  {selectedServicesSummary.count > 0 ? (
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-primary/10 border border-primary/25 text-[11px] font-semibold text-primary animate-in fade-in duration-150 leading-none">
                      <span className="font-bold">
                        {selectedServicesSummary.count}
                      </span>
                      <span>
                        {selectedServicesSummary.count === 1
                          ? "service"
                          : "services"}
                      </span>
                      <span className="text-muted-foreground/60">•</span>
                      <span className="font-medium text-foreground">
                        {selectedServicesSummary.totalDuration}m
                      </span>
                    </div>
                  ) : (
                    <span className="text-[11px] text-muted-foreground/80 font-medium leading-none">
                      None selected
                    </span>
                  )}
                </div>
              </div>

              {/* Action Buttons Row: Wrapping flex layout allowing text to wrap naturally instead of truncating */}
              <div className="flex flex-wrap items-stretch gap-2 min-w-0 w-full">
                {canSellMembership && (
                <button
                  type="button"
                  onClick={() => {
                    if (!watchedCustomerId) {
                      toast.error(
                        "Please select a customer first to sell a membership.",
                      );
                      return;
                    }
                    setIsSellMembershipOpen(true);
                  }}
                  className="flex-1 min-w-35 min-h-8.5 py-1.5 px-3 rounded-lg text-xs font-semibold text-amber-700 dark:text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 active:bg-amber-500/25 border border-amber-500/30 flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-2xs hover:shadow-xs text-center"
                  title="Sell or configure a membership plan for this customer"
                >
                  <Sparkles className="h-3.5 w-3.5 stroke-2 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span className="whitespace-normal leading-tight">
                    Sell Membership
                  </span>
                </button>
                )}

                {canSellSubscription && <button
                  type="button"
                  onClick={() => {
                    if (!watchedCustomerId) {
                      toast.error(
                        "Please select a customer first to sell a subscription.",
                      );
                      return;
                    }
                    if (isBranchSelectionRequired) {
                      toast.error(
                        "Please select a branch for this appointment before selling a subscription package.",
                      );
                      return;
                    }
                    setIsSellSubscriptionOpen(true);
                  }}
                  className="flex-1 min-w-35 min-h-8.5 py-1.5 px-3 rounded-lg text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 active:bg-emerald-500/25 border border-emerald-500/30 flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-2xs hover:shadow-xs text-center"
                  title="Sell a subscription package to this customer"
                >
                  <CreditCard className="h-3.5 w-3.5 stroke-2 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span className="whitespace-normal leading-tight">
                    Sell Subscription
                  </span>
                </button>}

                <button
                  type="button"
                  onClick={() => {
                    setCustomServiceName("");
                    setCustomServiceDuration("30");
                    setCustomServicePrice("");
                    setCustomServiceError(null);
                    setShowAddCustomModal(true);
                  }}
                  className="flex-1 min-w-35 min-h-8.5 py-1.5 px-3 rounded-lg text-xs font-semibold text-purple-700 dark:text-purple-300 bg-purple-500/10 hover:bg-purple-500/20 active:bg-purple-500/25 border border-purple-500/30 flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-2xs hover:shadow-xs text-center"
                  title="Add a custom one-off service for this appointment"
                >
                  <Plus className="h-3.5 w-3.5 stroke-3 text-purple-600 dark:text-purple-400 shrink-0" />
                  <span className="whitespace-normal leading-tight">
                    Custom Service
                  </span>
                </button>
              </div>

              {/* Incompatible Service Alert Banner (when customer change makes selected services incompatible) */}
              {hasIncompatibleServices && (
                <div
                  data-testid="incompatible-services-banner"
                  className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-amber-900 dark:text-amber-200">
                        Incompatible Services Detected
                      </p>
                      <p className="text-[11px] text-amber-800/90 dark:text-amber-300/90 leading-snug">
                        {incompatibleServices.length === 1
                          ? "1 selected service is not eligible for this customer's gender category."
                          : `${incompatibleServices.length} selected services are not eligible for this customer's gender category.`}{" "}
                        Please resolve before confirming.
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleRemoveIncompatibleServices}
                    className="h-7 text-xs border-amber-500/30 text-amber-800 dark:text-amber-200 hover:bg-amber-500/20 shrink-0 font-semibold"
                  >
                    Remove Incompatible
                  </Button>
                </div>
              )}

              {/* Sticky Service Catalog Header: 100% Dedicated Full-Width Search + Category Pills */}
              <div className="space-y-2 sticky top-0 bg-background/95 backdrop-blur-sm z-10 pb-1">
                {/* Dedicated 100% Full-Width Search Bar */}
                <div className="relative w-full">
                  <Search className="h-4 w-4 absolute left-3 top-2.5 text-muted-foreground" />
                  <Input
                    type="text"
                    placeholder="Search services by name..."
                    value={serviceSearch}
                    onChange={(e) => setServiceSearch(e.target.value)}
                    className="h-9 text-xs pl-9 pr-8 rounded-lg bg-card border-border shadow-2xs w-full focus-visible:ring-1"
                  />
                  {serviceSearch && (
                    <button
                      type="button"
                      onClick={() => setServiceSearch("")}
                      className="absolute right-2.5 top-2.5 text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
                      title="Clear search"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>

                {/* Horizontal Category Pill Carousel with Dedicated 'Subscribed' & 'Selected' Quick Filters */}
                <div
                  ref={setCategoryTabsRef}
                  onWheel={(e) => {
                    if (e.deltaY !== 0) {
                      e.currentTarget.scrollLeft += e.deltaY;
                    }
                  }}
                  className="flex items-center gap-1.5 overflow-x-auto pb-1 scroll-smooth scrollbar-none overscroll-x-contain overscroll-y-contain text-xs"
                >
                  {/* Dedicated Subscribed Filter Pill */}
                  {subscribedServiceIds.size > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedCategoryId("subscribed")}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap transition-colors cursor-pointer border flex items-center gap-1 shrink-0 ${
                        activeCategoryId === "subscribed"
                          ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                          : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/25"
                      }`}
                      title="View services covered by active subscription plan quota"
                    >
                      <ShieldCheck className="h-3 w-3 stroke-2 text-emerald-600 dark:text-emerald-300" />
                      <span>Subscribed ({subscribedServiceIds.size})</span>
                    </button>
                  )}

                  {/* Dedicated Membership Eligible Filter Pill (only for restricted memberships) */}
                  {restrictedMembershipServiceIds.size > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedCategoryId("membership")}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap transition-colors cursor-pointer border flex items-center gap-1 shrink-0 ${
                        activeCategoryId === "membership"
                          ? "bg-amber-600 text-white border-amber-600 shadow-xs"
                          : "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30 hover:bg-amber-500/25"
                      }`}
                      title={`View services eligible for ${customerMembershipBenefits?.membershipCode || "membership"} discount`}
                    >
                      <Sparkles
                        className={`h-3 w-3 stroke-2 ${
                          activeCategoryId === "membership"
                            ? "text-white"
                            : "text-amber-600 dark:text-amber-300"
                        }`}
                      />
                      <span>
                        Membership ({restrictedMembershipServiceIds.size})
                      </span>
                    </button>
                  )}

                  {selectedServiceIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedCategoryId("selected")}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap transition-colors cursor-pointer border flex items-center gap-1 shrink-0 ${
                        activeCategoryId === "selected"
                          ? "bg-primary text-primary-foreground border-primary shadow-xs"
                          : "bg-primary/10 text-primary border-primary/30 hover:bg-primary/20"
                      }`}
                    >
                      <Check className="h-3 w-3 stroke-3" />
                      <span>Selected ({selectedServiceIds.length})</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setSelectedCategoryId("all")}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap transition-colors cursor-pointer border shrink-0 ${
                      activeCategoryId === "all"
                        ? "bg-primary text-primary-foreground border-primary shadow-xs"
                        : "bg-muted/50 text-muted-foreground border-border hover:bg-muted hover:text-foreground"
                    }`}
                  >
                    All Services ({services.length})
                  </button>

                  {categories.map((cat: AppointmentBookingServiceCategory) => {
                    const count = serviceCategoryCountMap.get(cat.id) || 0;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setSelectedCategoryId(cat.id)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap transition-colors cursor-pointer border shrink-0 ${
                          activeCategoryId === cat.id
                            ? "bg-primary text-primary-foreground border-primary shadow-xs"
                            : "bg-muted/50 text-muted-foreground border-border hover:bg-muted hover:text-foreground"
                        }`}
                      >
                        {cat.name} ({count})
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Subscribed Plan Active Banner (Special Quick Section when customer has active subscription) */}
              {watchedCustomerId &&
                subscribedServiceIds.size > 0 &&
                activeCategoryId !== "subscribed" &&
                !serviceSearch.trim() && (
                  <div className="p-3 bg-linear-to-r from-emerald-500/10 via-emerald-500/5 to-transparent border border-emerald-500/25 rounded-xl shadow-2xs">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
                      {/* Left Side: Shield Icon + Title + Covered Badge + Description */}
                      <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
                        <div className="h-8 w-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0 mt-0.5 sm:mt-0">
                          <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400 stroke-2" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-foreground text-xs leading-tight">
                              Active Subscription
                            </span>
                            <span className="text-[10px] bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-bold px-1.5 py-0.5 rounded-md border border-emerald-500/30 shrink-0 whitespace-nowrap">
                              {subscribedServiceIds.size} covered services
                            </span>
                          </div>
                          <p className="text-[11px] text-muted-foreground mt-0.5 leading-snug wrap-break-word">
                            Client holds prepaid quota • ₹0 billable line total
                          </p>
                        </div>
                      </div>

                      {/* Right Side Action Button */}
                      <button
                        type="button"
                        onClick={() => setSelectedCategoryId("subscribed")}
                        className="self-start sm:self-center px-2.5 py-1 rounded-lg text-xs font-semibold text-emerald-800 dark:text-emerald-200 bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/35 shrink-0 cursor-pointer transition-colors shadow-2xs whitespace-nowrap"
                      >
                        Filter Subscribed
                      </button>
                    </div>
                  </div>
                )}

              {/* Service Cards Grid - Upgraded High-Density Rows with Zero Truncation */}
              {isLoadingServices ? (
                <div className="p-8 text-center text-xs text-muted-foreground border border-border rounded-xl bg-card flex flex-col items-center justify-center gap-2">
                  <Loader2 className="h-5 w-5 animate-spin text-primary" />
                  <span>Loading services catalog...</span>
                </div>
              ) : categorizedServices.length === 0 ? (
                <div className="p-6 text-center text-xs text-muted-foreground border border-dashed border-border rounded-xl bg-muted/20">
                  {selectedCategoryId === "selected"
                    ? "No services selected yet. Pick from the catalog to see them here."
                    : selectedCategoryId === "subscribed"
                      ? "No subscribed services found for this customer."
                      : selectedCategoryId === "membership"
                        ? "No membership-eligible services found for this customer."
                      : "No services found matching your filter."}
                </div>
              ) : (
                <div className="space-y-2.5 max-h-95 overflow-y-auto pr-1 rounded-lg">
                  {categorizedServices.map((group) => {
                    // Default behavior: All categories are CLOSED on start when viewing "All Services".
                    // Active search, explicit click, selecting a specific category pill, or "subscribed"/"selected" filter opens them.
                    const isSearchingActively = Boolean(serviceSearch.trim());
                    const isSubscribedView =
                      selectedCategoryId === "subscribed" ||
                      selectedCategoryId === "membership" ||
                      selectedCategoryId === "selected";
                    const isSingleCategoryView =
                      selectedCategoryId !== "all" &&
                      selectedCategoryId !== "subscribed" &&
                      selectedCategoryId !== "selected";
                    // When un-collapsed explicitly, collapsedCategories[id] === false.
                    // By default (undefined), categories remain closed unless active view warrants open.
                    const isExplicitlyOpen =
                      collapsedCategories[group.categoryId] === false;
                    const isCollapsed =
                      isSearchingActively ||
                      isSubscribedView ||
                      isSingleCategoryView
                        ? collapsedCategories[group.categoryId] === true
                        : !isExplicitlyOpen;

                    const selectedCountInGroup = group.services.filter((s) =>
                      selectedServiceIds.includes(s.id),
                    ).length;

                    const isSubscribedGroup = group.categoryId === "subscribed";

                    return (
                      <div
                        key={group.categoryId}
                        className={`rounded-xl border overflow-hidden shadow-xs transition-colors ${
                          isSubscribedGroup
                            ? "border-emerald-500/30 bg-card ring-1 ring-emerald-500/15"
                            : "border-border bg-card"
                        }`}
                      >
                        {/* Category Header: Clean, balanced, production-grade layout with no overlapping */}
                        <button
                          type="button"
                          aria-expanded={!isCollapsed}
                          aria-label={`Toggle category ${group.categoryName}`}
                          onClick={() =>
                            toggleCategoryCollapse(group.categoryId)
                          }
                          className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 transition-colors text-xs font-semibold cursor-pointer select-none ${
                            isSubscribedGroup
                              ? "bg-emerald-500/10 hover:bg-emerald-500/15 text-foreground"
                              : "bg-muted/30 hover:bg-muted/60 text-foreground"
                          }`}
                        >
                          {/* Left: Indicator Chevron, Optional Shield & Full Category Name */}
                          <div className="flex items-center gap-2 min-w-0 flex-1 text-left">
                            {isCollapsed ? (
                              <ChevronRight className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                            )}
                            {isSubscribedGroup && (
                              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                            )}
                            <span className="font-bold text-foreground text-xs leading-snug">
                              {group.categoryName}
                            </span>
                          </div>

                          {/* Right: Badges & Count neatly grouped without overlapping */}
                          <div className="flex items-center gap-1.5 shrink-0 text-right">
                            {isSubscribedGroup && (
                              <span className="text-[9px] bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-bold px-1.5 py-0.5 rounded border border-emerald-500/30 whitespace-nowrap">
                                Active Plan
                              </span>
                            )}
                            <span className="text-[10px] text-muted-foreground bg-muted/60 border border-border/60 px-1.5 py-0.5 rounded font-medium whitespace-nowrap">
                              {group.services.length}{" "}
                              {group.services.length === 1
                                ? "service"
                                : "services"}
                            </span>
                            {selectedCountInGroup > 0 && (
                              <span className="text-[10px] bg-primary/15 text-primary px-2 py-0.5 rounded-full font-bold whitespace-nowrap">
                                {selectedCountInGroup} selected
                              </span>
                            )}
                          </div>
                        </button>

                        {/* High-Density Service List Rows with Full Text Visibility (No Truncation) */}
                        {!isCollapsed && (
                          <div className="divide-y divide-border/40">
                            {group.services.map((srv: Service) => {
                              const isChecked = selectedServiceIds.includes(
                                srv.id,
                              );
                              const basePrice = srv.pricing?.basePrice ?? 0;
                              const subQuota = subscriptionQuotaByService.get(
                                srv.id,
                              );
                              const isCovered = Boolean(
                                subQuota && subQuota.remaining > 0,
                              );

                              return (
                                <div
                                  key={srv.id}
                                  role="checkbox"
                                  aria-checked={isChecked}
                                  tabIndex={0}
                                  aria-label={srv.name}
                                  onClick={() => handleServiceToggle(srv)}
                                  onKeyDown={(e) => {
                                    if (e.key === " " || e.key === "Enter") {
                                      e.preventDefault();
                                      handleServiceToggle(srv);
                                    }
                                  }}
                                  className={`px-3.5 py-2.5 text-xs cursor-pointer transition-colors flex items-center justify-between gap-3 select-none focus-visible:outline-none focus-visible:bg-accent/40 ${
                                    isChecked
                                      ? "bg-primary/5 hover:bg-primary/10"
                                      : "hover:bg-muted/40"
                                  }`}
                                >
                                  {/* Left: Checkbox + Full Name (No Truncation) + Badges */}
                                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                                    <div
                                      aria-hidden="true"
                                      className={`h-4 w-4 rounded-md border flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                                        isChecked
                                          ? "bg-primary text-primary-foreground border-primary"
                                          : "border-muted-foreground/40 bg-background"
                                      }`}
                                    >
                                      {isChecked && (
                                        <Check className="h-3 w-3 stroke-3" />
                                      )}
                                    </div>

                                    <div className="min-w-0 flex-1">
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <span
                                          className={`font-semibold leading-snug wrap-break-word ${
                                            isChecked
                                              ? "text-primary"
                                              : "text-foreground"
                                          }`}
                                        >
                                          {srv.name}
                                        </span>
                                        {isCovered && (
                                          <span className="text-[9px] bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 px-1.5 py-0.2 rounded font-bold whitespace-nowrap">
                                            Plan Quota
                                          </span>
                                        )}
                                      </div>
                                      <span className="text-[10px] text-muted-foreground block pt-0.5">
                                        {srv.duration} mins • Standard:{" "}
                                        {formatCurrency(basePrice)}
                                      </span>
                                      {srv.description && (
                                        <p className="text-[10px] text-muted-foreground/80 pt-0.5 leading-normal wrap-break-word whitespace-normal">
                                          {srv.description}
                                        </p>
                                      )}
                                    </div>
                                  </div>

                                  {/* Right: Base Price + Quick Action Indicator */}
                                  <div className="flex items-center gap-2.5 shrink-0 text-right pl-2">
                                    <span className="font-extrabold text-foreground text-xs">
                                      {formatCurrency(basePrice)}
                                    </span>
                                    <span
                                      className={`text-[10px] font-semibold px-2.5 py-1 rounded-md transition-colors ${
                                        isChecked
                                          ? "bg-primary text-primary-foreground shadow-2xs"
                                          : "bg-muted text-muted-foreground hover:bg-primary/10 hover:text-primary"
                                      }`}
                                    >
                                      {isChecked ? "Added" : "+ Add"}
                                    </span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {(errors.services || errors.serviceIds) && (
                <span className="text-[11px] text-destructive font-medium block">
                  {errors.services?.message || errors.serviceIds?.message}
                </span>
              )}
            </div>

            {/* Step 3: Schedule Time (Date, Time, Quick Slots) */}
            <div className="p-3.5 bg-card rounded-xl border border-border space-y-3">
              <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-primary" />
                3. Schedule Time
              </label>

              {/* Date Selection */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[11px] font-semibold text-muted-foreground">
                    Date
                  </span>
                  {bookingType === "walk_in" && (
                    <span className="text-[10px] font-semibold text-purple-600 bg-purple-500/10 px-1.5 py-0.5 rounded">
                      Today Only
                    </span>
                  )}
                </div>
                <Input
                  type="date"
                  {...register("date")}
                  disabled={bookingType === "walk_in"}
                  className={`h-8 text-xs ${
                    bookingType === "walk_in"
                      ? "opacity-75 bg-muted/50 cursor-not-allowed"
                      : "bg-background"
                  }`}
                />
                {errors.date && (
                  <span className="text-[11px] text-destructive">
                    {errors.date.message}
                  </span>
                )}
                {selectedCalendarDay && !selectedCalendarDay.isWorkingDay && (
                  <div
                    role="alert"
                    className="p-2 bg-destructive/10 border border-destructive/30 rounded-lg flex items-start gap-2 text-[11px] text-destructive"
                  >
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold">
                        Branch Closed
                        {selectedCalendarDay.event?.name
                          ? ` — ${selectedCalendarDay.event.name}`
                          : ""}
                        :{" "}
                      </span>
                      {selectedCalendarDay.status === "branch_closure"
                        ? "This branch is closed on this date."
                        : selectedCalendarDay.status === "holiday"
                          ? `Holiday${selectedCalendarDay.isPaid ? " (Paid)" : ""}. Appointments cannot be booked on this date.`
                          : "Weekly off day. Please select a working day."}
                    </div>
                  </div>
                )}
                {selectedCalendarDay &&
                  selectedCalendarDay.status === "special_working_day" && (
                    <div className="p-2 bg-emerald-500/10 border border-emerald-500/30 rounded-lg flex items-start gap-2 text-[11px] text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-semibold">
                          Special Working Day
                          {selectedCalendarDay.event?.name
                            ? ` — ${selectedCalendarDay.event.name}`
                            : ""}
                        </span>
                        {selectedCalendarDay.operatingHoursOverride?.isOpen &&
                          selectedCalendarDay.operatingHoursOverride.openTime &&
                          selectedCalendarDay.operatingHoursOverride
                            .closeTime && (
                            <span>
                              {" "}
                              (
                              {
                                selectedCalendarDay.operatingHoursOverride
                                  .openTime
                              }
                              –
                              {
                                selectedCalendarDay.operatingHoursOverride
                                  .closeTime
                              }
                              )
                            </span>
                          )}
                      </div>
                    </div>
                  )}
              </div>

              {/* Time Selection */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[11px] font-semibold text-muted-foreground">
                    Start Time
                  </span>
                  {bookingType === "walk_in" && (
                    <div className="flex items-center gap-1 text-[10px]">
                      <button
                        type="button"
                        onClick={() =>
                          setValue("startTime", format(new Date(), "HH:mm"), {
                            shouldValidate: true,
                          })
                        }
                        className="text-primary hover:underline font-bold"
                      >
                        Now
                      </button>
                      <span>•</span>
                      <button
                        type="button"
                        onClick={() => {
                          const d = new Date();
                          d.setMinutes(d.getMinutes() + 15);
                          setValue("startTime", format(d, "HH:mm"), {
                            shouldValidate: true,
                          });
                        }}
                        className="text-primary hover:underline font-bold"
                      >
                        +15m
                      </button>
                    </div>
                  )}
                </div>
                <Input
                  type="time"
                  {...register("startTime")}
                  className="h-8 text-xs bg-background"
                />
                {/* Calculated End Time & Midnight Spillage Warning */}
                {selectedStartTime &&
                  selectedServicesSummary.totalDuration > 0 &&
                  (() => {
                    const startMin = timeToMinutes(selectedStartTime);
                    const endMin =
                      startMin + selectedServicesSummary.totalDuration;
                    const isPastMidnight = endMin > 1440;
                    return isPastMidnight ? (
                      <div className="flex items-center gap-1.5 p-2 rounded-lg bg-destructive/10 border border-destructive/30 text-destructive text-[11px] font-medium leading-tight">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          Ends at {minutesToTime(endMin)} (+1 day). Salons
                          cannot book across midnight. Please pick an earlier
                          time or fewer services.
                        </span>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-0.5">
                        <span>Est. End Time:</span>
                        <span className="font-semibold text-foreground">
                          {minutesToTime(endMin)} (
                          {selectedServicesSummary.totalDuration} mins)
                        </span>
                      </div>
                    );
                  })()}
                {errors.startTime && (
                  <span className="text-[11px] text-destructive">
                    {errors.startTime.message}
                  </span>
                )}
                <label className="flex items-center gap-2 pt-1 text-xs text-muted-foreground cursor-pointer select-none">
                  <input
                    type="checkbox"
                    className="h-3.5 w-3.5 rounded border-input accent-primary"
                    {...register("allowAfterHours")}
                  />
                  Allow after-hours booking (outside branch hours)
                </label>
              </div>

              {/* Quick Start Time Chips with Mouse-Wheel Horizontal Scroll & Container Lock */}
              {bookingType === "advance" && (
                <div className="space-y-1 pt-1 border-t border-border/40">
                  <div className="flex items-center justify-between text-[10px] text-muted-foreground font-semibold uppercase">
                    <span>Quick Slots</span>
                    <span className="text-[9px] lowercase font-normal opacity-70">
                      scroll horizontally ↔
                    </span>
                  </div>
                  <div
                    ref={setQuickSlotsRef}
                    onWheel={(e) => {
                      if (e.deltaY !== 0) {
                        e.currentTarget.scrollLeft += e.deltaY;
                      }
                    }}
                    className="flex items-center gap-1.5 overflow-x-auto pb-1 scroll-smooth scrollbar-none overscroll-x-contain overscroll-y-contain"
                  >
                    {POPULAR_SLOTS.map((slot) => (
                      <button
                        key={slot}
                        type="button"
                        onClick={() =>
                          setValue("startTime", slot, {
                            shouldValidate: true,
                          })
                        }
                        className={`px-2 py-0.5 rounded text-[10px] font-mono font-medium border cursor-pointer whitespace-nowrap transition-colors ${
                          selectedStartTime === slot
                            ? "bg-primary text-primary-foreground border-primary"
                            : "bg-muted/40 text-muted-foreground border-border hover:bg-muted"
                        }`}
                      >
                        {slot}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Step 4: Staff Assignment (With real-time slot conflict tags evaluated for the chosen time above) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-primary" />
                  4. Assign Stylist / Staff
                </label>
                {selectedServiceIds.length > 0 && (
                  <span className="text-[11px] text-primary font-medium">
                    {qualifiedEmployees.length}{" "}
                    {qualifiedEmployees.length === 1
                      ? "staff qualified"
                      : "staff qualified"}
                  </span>
                )}
              </div>

              {isBranchSelectionRequired ? (
                <div className="p-2.5 border border-dashed border-border rounded-lg bg-muted/20 text-xs text-muted-foreground">
                  Select a branch first to inspect employee availability.
                </div>
              ) : (
                <Select
                  value={selectedStaffId || ""}
                  onChange={(e) =>
                    setValue("staffId", e.target.value ? e.target.value : null)
                  }
                  className="w-full h-9 text-xs bg-card"
                  disabled={isLoadingEmployees}
                >
                  <option value="">
                    {selectedServiceIds.length > 0 &&
                    qualifiedEmployees.length === 0
                      ? "-- No staff assigned to chosen services (Floor Queue) --"
                      : "-- Unassigned (Floor Queue) --"}
                  </option>
                  {qualifiedEmployees.map((e) => {
                    const avail = staffAvailabilityMap.get(e.id);
                    const isAvail = avail ? avail.isAvailable : true;
                    const statusLabel = avail?.statusLabel;

                    let statusTag = "";
                    if (statusLabel) {
                      statusTag = ` [${statusLabel}]`;
                    } else if (!isAvail) {
                      statusTag = ` [Unavailable]`;
                    } else if (avail?.warnings && avail.warnings.length > 0) {
                      statusTag = ` [${avail.warnings.map((w) => REASON_LABELS[w] || w).join(", ")}]`;
                    }

                    return (
                      <option
                        key={e.id}
                        value={e.id}
                        disabled={!isAvail}
                        className={
                          !isAvail
                            ? "text-muted-foreground bg-muted/40 italic"
                            : ""
                        }
                      >
                        {e.name} {e.designation ? `(${e.designation})` : ""}
                        {statusTag}
                      </option>
                    );
                  })}
                </Select>
              )}
              {selectedStaffId &&
                staffAvailabilityMap.get(selectedStaffId) &&
                !staffAvailabilityMap.get(selectedStaffId)?.isAvailable && (
                  <p className="text-[11px] text-destructive flex items-center gap-1 font-medium mt-1">
                    <AlertTriangle className="h-3 w-3 shrink-0" />
                    Selected staff member is unavailable ({staffAvailabilityMap.get(selectedStaffId)?.statusLabel || "Unavailable"}).
                    Please reassign to available staff.
                  </p>
                )}
              {selectedStaffId &&
                staffAvailabilityMap.get(selectedStaffId)?.isAvailable &&
                (staffAvailabilityMap.get(selectedStaffId)?.warnings?.length ?? 0) > 0 && (
                  <p className="text-[11px] text-amber-600 dark:text-amber-400 flex items-center gap-1 font-medium mt-1">
                    <AlertTriangle className="h-3 w-3 shrink-0" />
                    Note:{" "}
                    {staffAvailabilityMap
                      .get(selectedStaffId)
                      ?.warnings?.map((w) => REASON_LABELS[w] || w)
                      .join(", ")}
                    . Please verify staff availability.
                  </p>
                )}
            </div>
          </div>

          {/* RIGHT COLUMN: Reminders & Live Ledger Summary (6 Cols) */}
          <div className="lg:col-span-6 flex flex-col h-full min-h-0">
            <div className="flex-1 flex flex-col min-h-0 space-y-4">
              {/* Step 5: Notification Reminders */}
              {bookingType === "advance" ? (
                <div className="p-3.5 bg-muted/30 rounded-xl border border-border space-y-2.5 text-xs shrink-0">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Bell className="h-4 w-4 text-primary" />
                      <div>
                        <span className="font-bold text-foreground block">
                          Customer Reminder
                        </span>
                        <span className="text-[10px] text-muted-foreground block">
                          Automated multi-channel notification
                        </span>
                      </div>
                    </div>
                    <Controller
                      name="reminder.enabled"
                      control={control}
                      render={({ field }) => (
                        <Switch
                          checked={!!field.value}
                          onCheckedChange={field.onChange}
                        />
                      )}
                    />
                  </div>

                  {reminderEnabled && (
                    <div className="grid grid-cols-2 gap-2.5 pt-2.5 border-t border-border/50 text-xs">
                      <div>
                        <label className="text-[10px] font-semibold text-muted-foreground block mb-1">
                          Channel
                        </label>
                        <Controller
                          name="reminder.channel"
                          control={control}
                          render={({ field }) => (
                            <Select
                              value={field.value}
                              onChange={(e) =>
                                field.onChange(
                                  e.target.value as "sms" | "email" | "both",
                                )
                              }
                              className="h-8 text-xs bg-background py-0"
                            >
                              <option value="both">📱 + ✉️ Both</option>
                              <option value="sms">📱 SMS</option>
                              <option value="email">✉️ Email</option>
                            </Select>
                          )}
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-semibold text-muted-foreground block mb-1">
                          Timing
                        </label>
                        <Controller
                          name="reminder.offsetMinutes"
                          control={control}
                          render={({ field }) => (
                            <Select
                              value={String(field.value ?? 60)}
                              onChange={(e) =>
                                field.onChange(Number(e.target.value))
                              }
                              className="h-8 text-xs bg-background py-0"
                            >
                              <option value="30">30 mins before</option>
                              <option value="60">1 hour before</option>
                              <option value="120">2 hours before</option>
                              <option value="1440">1 day before</option>
                            </Select>
                          )}
                        />
                      </div>
                    </div>
                  )}
                </div>
              ) : null}

              {/* Step 6: Notes */}
              <div className="space-y-1 shrink-0">
                <label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground block">
                  Internal Notes
                </label>
                <Textarea
                  {...register("notes")}
                  placeholder="Preferences, allergy cautions, requests..."
                  className="text-xs resize-none h-14 bg-card rounded-lg"
                />
              </div>

              {/* Order Ledger & Summary Card - Takes Full Height Available Matching Left Column */}
              <div
                ref={summaryCardRef}
                className="flex-1 min-h-0 p-4 bg-card rounded-xl border border-border shadow-xs flex flex-col gap-3 text-xs"
              >
                {/* Header: Net Payable & Duration Overview */}
                <div className="booking-summary-header flex items-center justify-between pb-3 border-b border-border shrink-0">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground block">
                      Booking Summary
                    </span>
                    <span className="text-xs font-semibold text-foreground">
                      {selectedServicesSummary.count} service(s) •{" "}
                      {selectedServicesSummary.totalDuration} mins total
                      duration
                    </span>
                  </div>

                  <div className="text-right">
                    <span className="text-[10px] uppercase font-bold text-muted-foreground block">
                      Net Payable
                    </span>
                    <span className="text-base font-extrabold text-primary">
                      {formatCurrency(selectedServicesSummary.netTotal)}
                    </span>
                    {selectedServicesSummary.subscriptionDeduction > 0 && (
                      <span className="block text-[10px] text-muted-foreground line-through font-normal">
                        Gross:{" "}
                        {formatCurrency(selectedServicesSummary.grossSubtotal)}
                      </span>
                    )}
                  </div>
                </div>

                {/* Itemized Service Lines - Stretches to Fill Available Card Height, Then Scrolls */}
                {selectedServices.length === 0 ? (
                  <div className="flex-1 min-h-35 flex items-center justify-center p-6 text-center text-xs text-muted-foreground border border-dashed border-border rounded-lg bg-muted/20">
                    No services selected yet. Pick services from the left
                    catalog to itemize pricing and plan coverage.
                  </div>
                ) : (
                  <div
                    style={
                      servicesMaxHeight
                        ? { maxHeight: `${servicesMaxHeight}px` }
                        : undefined
                    }
                    className="space-y-2 flex-1 min-h-0 overflow-y-auto pr-1"
                  >
                    {selectedServices.map((item, idx) => {
                      if (item.serviceType === "custom") {
                        const eligibleCustomMems =
                          getEligibleMembershipsForService(undefined, true);
                        return (
                          <CustomServiceBookingSummaryRow
                            key={item.id || item._id || `custom-line-${idx}`}
                            item={item}
                            index={idx}
                            onPriceChange={handleCustomServicePriceChange}
                            onRemove={handleRemoveServiceByIndex}
                            eligibleMemberships={eligibleCustomMems}
                            onSelectMembership={handleSelectCustomMembership}
                          />
                        );
                      }

                      const registeredItem = item as {
                        serviceType?: "registered";
                        serviceId: string;
                        customPrice?: number;
                        appliedSubscriptionId?: string | null;
                        appliedCustomerMembershipId?: string | null;
                      };

                      const srv = services.find(
                        (s: Service) => s.id === registeredItem.serviceId,
                      );
                      const subQuota = subscriptionQuotaByService.get(
                        registeredItem.serviceId,
                      );
                      const eligibleRegMems = getEligibleMembershipsForService(
                        srv,
                        false,
                      );

                      return (
                        <RegisteredServiceBookingSummaryRow
                          key={registeredItem.serviceId}
                          registeredItem={registeredItem}
                          serviceObj={srv}
                          subQuota={subQuota}
                          onCustomPriceChange={handleCustomPriceChange}
                          onRemoveService={handleRemoveService}
                          onToggleSubscription={
                            handleToggleSubscriptionCoverage
                          }
                          onSelectSubscription={
                            handleSelectSubscriptionCoverage
                          }
                          eligibleMemberships={eligibleRegMems}
                          onSelectMembership={handleSelectRegisteredMembership}
                        />
                      );
                    })}
                  </div>
                )}

                {/* Membership Discount Callout */}
                {selectedServicesSummary.hasMembershipDiscount && (
                  <div className="booking-summary-discount p-3 rounded-xl bg-linear-to-r from-amber-500/15 via-amber-500/10 to-orange-500/10 border border-amber-500/30 shadow-xs shrink-0">
                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <div className="h-8 w-8 rounded-lg bg-amber-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                          <CreditCard className="h-4.5 w-4.5" />
                        </div>
                        <div className="min-w-0 flex flex-col gap-0.5">
                          <span className="font-bold text-xs text-foreground leading-snug">
                            Membership Discount Applied
                          </span>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-500/20 text-amber-700 dark:text-amber-300">
                              {selectedServicesSummary.membershipTierName}{" "}
                              Benefits
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0 ml-auto">
                        <span className="text-[10px] uppercase font-bold tracking-wider text-amber-600 dark:text-amber-400 block">
                          Savings
                        </span>
                        <span className="font-extrabold text-base text-amber-600 dark:text-amber-400 tracking-tight">
                          -
                          {formatCurrency(
                            selectedServicesSummary.membershipDeduction,
                          )}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Plan Total Discount Callout - Upgraded Savings Card UI/UX */}
                {selectedServicesSummary.coveredCount > 0 && (
                  <div className="booking-summary-discount relative overflow-hidden p-3 rounded-xl bg-linear-to-r from-emerald-500/15 via-emerald-500/10 to-teal-500/10 border border-emerald-500/30 shadow-xs shrink-0">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="h-8 w-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                          <ShieldCheck className="h-4.5 w-4.5" />
                        </div>
                        <div className="min-w-0 flex flex-col gap-0.5">
                          <span className="font-bold text-xs text-foreground">
                            Subscription Plan Applied
                          </span>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 whitespace-nowrap shrink-0">
                              {selectedServicesSummary.coveredCount} covered
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0 pl-2">
                        <span className="text-[10px] uppercase font-bold tracking-wider text-emerald-600 dark:text-emerald-400 block">
                          Total Waived
                        </span>
                        <span className="font-extrabold text-base text-emerald-600 dark:text-emerald-400 tracking-tight">
                          -
                          {formatCurrency(
                            selectedServicesSummary.subscriptionDeduction,
                          )}
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Bottom Actions */}
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-border mt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onClose}
                disabled={isLoading}
                className="text-xs h-8"
              >
                Cancel
              </Button>
              {/* Midnight boundary spill validation flag */}
              {(() => {
                const startMin = selectedStartTime
                  ? timeToMinutes(selectedStartTime)
                  : 0;
                const endMin = startMin + selectedServicesSummary.totalDuration;
                const isOvernightSpill = Boolean(
                  selectedStartTime &&
                  selectedServicesSummary.totalDuration > 0 &&
                  endMin > 1440,
                );

                return (
                  <Button
                    type="submit"
                    size="sm"
                    disabled={
                      isLoading ||
                      selectedServices.length === 0 ||
                      isOvernightSpill ||
                      hasIncompatibleServices ||
                      isBranchClosedDay
                    }
                    title={
                      isBranchClosedDay
                        ? "Branch is closed on the selected date"
                        : undefined
                    }
                    className="text-xs h-8 px-4 gap-1.5 font-bold"
                  >
                    {isLoading ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Creating Booking...
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Book Appointment
                      </>
                    )}
                  </Button>
                );
              })()}
            </div>
          </div>
        </form>
      </div>

      {/* Add Custom Service Modal Sub-Dialog */}
      <Dialog
        isOpen={showAddCustomModal}
        onClose={() => {
          setShowAddCustomModal(false);
          setCustomServiceError(null);
        }}
        title="Add Custom Appointment Service"
        maxWidth="md"
      >
        <div className="space-y-4 pt-1 text-xs">
          <p className="text-muted-foreground text-xs leading-relaxed">
            Add a one-off custom service agreed with the customer for this
            specific appointment. It will not be added to the global service
            catalog.
          </p>
          {customServiceError && (
            <div className="p-2.5 bg-destructive/10 border border-destructive/20 text-destructive rounded-lg text-xs font-medium flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{customServiceError}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="font-semibold text-foreground flex items-center justify-between">
              <span>Service Name *</span>
              <span className="text-[10px] text-muted-foreground font-normal">
                Max 120 chars
              </span>
            </label>
            <Input
              type="text"
              placeholder="e.g. Special Beard Sculpting & Styling"
              value={customServiceName}
              maxLength={120}
              onChange={(e) => {
                setCustomServiceName(e.target.value);
                setCustomServiceError(null);
              }}
              className="h-9 text-xs"
              autoFocus
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="font-semibold text-foreground">
                Duration (minutes) *
              </label>
              <Input
                type="number"
                min="1"
                max="720"
                step="1"
                placeholder="30"
                value={customServiceDuration}
                onChange={(e) => {
                  setCustomServiceDuration(e.target.value);
                  setCustomServiceError(null);
                }}
                className="h-9 text-xs"
              />
              <span className="text-[10px] text-muted-foreground block">
                Allowed range: 1–720 mins
              </span>
            </div>

            <div className="space-y-1.5">
              <label className="font-semibold text-foreground">
                Customer-Agreed Price (₹) *
              </label>
              <Input
                type="number"
                min="0"
                step="any"
                placeholder="0"
                value={customServicePrice}
                onChange={(e) => {
                  setCustomServicePrice(e.target.value);
                  setCustomServiceError(null);
                }}
                className="h-9 text-xs"
              />
              <span className="text-[10px] text-muted-foreground block">
                Agreed price (can be 0)
              </span>
            </div>
          </div>

          <div className="p-3 bg-muted/40 rounded-xl border border-border/80 text-[11px] text-muted-foreground space-y-1">
            <div className="font-semibold text-foreground flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-purple-600" />
              Custom Service Characteristics
            </div>
            <ul className="list-disc pl-4 space-y-0.5 text-[10px]">
              <li>Never saved to the general services catalog.</li>
              <li>Cannot consume customer subscription plan entitlements.</li>
              <li>
                Calculates directly into appointment duration and collision
                detection.
              </li>
            </ul>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setShowAddCustomModal(false);
                setCustomServiceError(null);
              }}
              className="text-xs h-8"
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleAddCustomService}
              className="text-xs h-8 px-4 font-bold bg-purple-600 hover:bg-purple-700 text-white"
            >
              <Plus className="h-3.5 w-3.5 mr-1" />
              Add Service
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Subscription Upsell Dialog */}
      {canSellSubscription && <Dialog
        isOpen={isSellSubscriptionOpen}
        onClose={() => setIsSellSubscriptionOpen(false)}
        maxWidth="5xl"
        title="Sell Subscription Package"
      >
        <CreateSubscriptionDialog
          isOpen={isSellSubscriptionOpen}
          onClose={() => setIsSellSubscriptionOpen(false)}
          initialCustomerId={watchedCustomerId}
          branchId={effectiveBranchId}
          isLoading={createSubMutation.isPending}
          onSubmit={async (values) => {
            try {
              const canonicalPayload = buildSubscriptionPurchasePayload({
                values,
                effectiveBranchId,
                defaultCustomerId: watchedCustomerId,
              });

              const createdSub = await createSubMutation.mutateAsync({
                payload: canonicalPayload,
                branchId: effectiveBranchId || undefined,
              });

              setIsSellSubscriptionOpen(false);
              await queryClient.invalidateQueries({
                queryKey: ["subscriptions"],
              });
              await queryClient.invalidateQueries({ queryKey: ["customers"] });
              await queryClient.invalidateQueries({ queryKey: ["invoices"] });
              await refetchCustomerSubs();
              setSelectedCategoryId("subscribed");

              const invoiceId = createdSub.invoiceId || createdSub.invoice?.id;
              const invoiceNumber =
                createdSub.invoiceNumber ||
                createdSub.invoice?.invoiceNumber ||
                "";

              if (invoiceId) {
                toast.success(
                  `Subscription package sold! Separate invoice ${invoiceNumber} created.`,
                  {
                    action: {
                      label: "Open Invoice",
                      onClick: () =>
                        window.open(`/billing/${invoiceId}`, "_blank"),
                    },
                    duration: 6000,
                  },
                );
              } else {
                toast.success("Subscription sold and created successfully.");
              }
            } catch (err: unknown) {
              const errorObj = err as Record<string, unknown> | null;
              const responseObj = errorObj?.response as Record<
                string,
                unknown
              > | null;
              const msg =
                ((responseObj?.data as Record<string, unknown> | null)
                  ?.message as string) ||
                (errorObj?.message as string) ||
                "Failed to sell subscription.";
              toast.error(msg);
            }
          }}
        />
      </Dialog>
      }
      {/* Membership Upsell / Sale Dialog */}
      {canSellMembership && isSellMembershipOpen && (
        <SellMembershipDialog
          isOpen={isSellMembershipOpen}
          onClose={() => setIsSellMembershipOpen(false)}
          isLoading={
            sellMembershipMutation.isPending ||
            createMembershipPlanMutation.isPending
          }
          plans={membershipPlans}
          initialCustomerId={watchedCustomerId}
          onCreateCustomPlanAndSell={async (
            customPlanPayload,
            checkoutData,
          ) => {
            try {
              if (!effectiveBranchId) {
                toast.error(
                  "Please select a specific branch before selling a membership.",
                );
                return;
              }

              const createdPlan =
                await createMembershipPlanMutation.mutateAsync(
                  customPlanPayload,
                );

              const res = await sellMembershipMutation.mutateAsync({
                membershipPlanId: createdPlan.id,
                payerCustomerId: checkoutData.payerCustomerId,
                beneficiaryCustomerIds: checkoutData.beneficiaryCustomerIds,
                beneficiaries: checkoutData.beneficiaries,
                branchId: effectiveBranchId,
                soldByStaffId: checkoutData.soldByStaffId || undefined,
                notes:
                  checkoutData.notes ||
                  `Membership sold during booking setup for customer`,
                // Defer invoice generation to Unified Sales Workspace checkout
                billImmediately: false,
              });

              setIsSellMembershipOpen(false);
              await queryClient.invalidateQueries({
                queryKey: ["memberships"],
              });
              await queryClient.invalidateQueries({
                queryKey: ["customer-benefits"],
              });
              await queryClient.invalidateQueries({ queryKey: ["invoices"] });
              await refetchCustomerBenefits();

              const memberCount =
                res?.customerMemberships?.length ||
                checkoutData.beneficiaryCustomerIds?.length ||
                1;
              const memCode = res?.customerMembership?.membershipCode || "";

              const customInvId = res?.invoice?.id;
              toast.success(
                `Membership created and sold! Enrolled ${memberCount} member(s). ${memCode ? `Code: ${memCode}` : ""}`.trim(),
                {
                  action: customInvId
                    ? {
                        label: "View Invoice",
                        onClick: () =>
                          window.open(`/billing/${customInvId}`, "_blank"),
                      }
                    : undefined,
                  duration: 6000,
                },
              );
            } catch (err: unknown) {
              const msg =
                err instanceof Error
                  ? err.message
                  : (err as { response?: { data?: { message?: string } } })
                      ?.response?.data?.message ||
                    "Failed to sell custom membership.";
              toast.error(msg);
            }
          }}
          onSubmit={async (values) => {
            try {
              if (!effectiveBranchId) {
                toast.error(
                  "Please select a specific branch before selling a membership.",
                );
                return;
              }

              const res = await sellMembershipMutation.mutateAsync({
                membershipPlanId: values.membershipPlanId,
                payerCustomerId: values.payerCustomerId,
                beneficiaryCustomerIds: values.beneficiaryCustomerIds,
                beneficiaries: values.beneficiaries,
                branchId: effectiveBranchId,
                soldByStaffId: values.soldByStaffId || undefined,
                notes: values.notes || `Membership sold during booking setup`,
                // Defer invoice generation to Unified Sales Workspace checkout
                billImmediately: false,
              });

              setIsSellMembershipOpen(false);
              await queryClient.invalidateQueries({
                queryKey: ["memberships"],
              });
              await queryClient.invalidateQueries({
                queryKey: ["customer-benefits"],
              });
              await queryClient.invalidateQueries({ queryKey: ["invoices"] });
              await refetchCustomerBenefits();

              const memberCount =
                res?.customerMemberships?.length ||
                values.beneficiaryCustomerIds?.length ||
                1;
              const memCode = res?.customerMembership?.membershipCode || "";

              const sellInvId = res?.invoice?.id;
              toast.success(
                `Membership sold successfully! Enrolled ${memberCount} member(s). ${memCode ? `Code: ${memCode}` : ""}`.trim(),
                {
                  action: sellInvId
                    ? {
                        label: "View Invoice",
                        onClick: () =>
                          window.open(`/billing/${sellInvId}`, "_blank"),
                      }
                    : undefined,
                  duration: 6000,
                },
              );
            } catch (err: unknown) {
              const msg =
                err instanceof Error
                  ? err.message
                  : (err as { response?: { data?: { message?: string } } })
                      ?.response?.data?.message || "Failed to sell membership.";
              toast.error(msg);
            }
          }}
        />
      )}
    </Dialog>
  );
}
