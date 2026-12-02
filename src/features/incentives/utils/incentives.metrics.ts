import type {
  IncentiveLedgerEntry,
  IncentiveRecoveryObligation,
} from "../types/incentives.types";

/**
 * Fulfillment statuses whose accrual entries are eligible for earnings totals and payroll.
 * Service commissions require "confirmed"; non-service sales and bonuses have no service gate ("not_applicable").
 */
export const PAYABLE_FULFILLMENT_STATUSES: ReadonlyArray<
  IncentiveLedgerEntry["fulfillmentStatus"]
> = ["confirmed", "not_applicable"];

export interface StaffIncentiveSummary {
  confirmedEarningsPaise: number;
  pendingFulfillmentPaise: number;
  outstandingClawbackPaise: number;
  netCommissionPositionPaise: number;
  totalTransactions: number;
}

/**
 * Extracts the string ID from either a raw ID string or a populated reference object.
 */
export function getIncentiveReferenceId(
  reference:
    | IncentiveLedgerEntry["staffId"]
    | IncentiveRecoveryObligation["staffId"]
    | null
    | undefined,
): string {
  if (!reference) return "";
  return typeof reference === "string" ? reference : reference._id;
}

/**
 * Returns true when a ledger entry is a payable accrual (service-confirmed or non-gated).
 */
export function isPayableLedgerAccrual(entry: IncentiveLedgerEntry): boolean {
  return (
    entry.entryType === "ACCRUAL" &&
    PAYABLE_FULFILLMENT_STATUSES.includes(entry.fulfillmentStatus)
  );
}

/**
 * Returns true when an accrual is settled but awaiting service completion sign-off.
 */
export function isPendingFulfillmentAccrual(
  entry: IncentiveLedgerEntry,
): boolean {
  return entry.entryType === "ACCRUAL" && entry.fulfillmentStatus === "pending";
}

/**
 * Aggregates ledger earnings and open recovery obligations into integer-paise summary totals.
 */
export function summarizeStaffIncentives(
  entries: IncentiveLedgerEntry[],
  obligations: IncentiveRecoveryObligation[],
): StaffIncentiveSummary {
  let confirmedEarningsPaise = 0;
  let pendingFulfillmentPaise = 0;

  for (const entry of entries) {
    if (isPayableLedgerAccrual(entry)) {
      confirmedEarningsPaise += entry.amountInPaise || 0;
    } else if (isPendingFulfillmentAccrual(entry)) {
      pendingFulfillmentPaise += entry.amountInPaise || 0;
    }
  }

  let outstandingClawbackPaise = 0;
  for (const obligation of obligations) {
    if (
      obligation.status === "pending" ||
      obligation.status === "partially_recovered"
    ) {
      outstandingClawbackPaise += Math.max(
        0,
        obligation.originalClawbackInPaise - obligation.totalRecoveredInPaise,
      );
    }
  }

  return {
    confirmedEarningsPaise,
    pendingFulfillmentPaise,
    outstandingClawbackPaise,
    netCommissionPositionPaise:
      confirmedEarningsPaise - outstandingClawbackPaise,
    totalTransactions: entries.length,
  };
}
