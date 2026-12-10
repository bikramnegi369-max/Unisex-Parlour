import type { QueryClient } from "@tanstack/react-query";
import { broadcastCrossTabInvalidation } from "@/lib/api/crossTabSync";

/**
 * Invalidates all subscription, appointment, checkout-queue, invoice, and membership
 * benefit caches after any subscription lifecycle mutation (sale, update, branch-access
 * edit, renewal, redemption, or cancellation) so Appointment Details, POS Checkout Queue,
 * and Unified Sales Workspace reflect the latest recalculated state.
 */
export function invalidateSubscriptionBenefitCaches(
  queryClient: QueryClient,
  subscriptionId?: string,
) {
  queryClient.invalidateQueries({ queryKey: ["subscriptions"] });
  if (subscriptionId) {
    queryClient.invalidateQueries({
      queryKey: ["subscriptions", "detail", subscriptionId],
    });
    queryClient.invalidateQueries({
      queryKey: ["subscriptions", "usage", subscriptionId],
    });
  }
  queryClient.invalidateQueries({
    queryKey: ["subscriptions", "list"],
  });

  queryClient.invalidateQueries({ queryKey: ["appointments"] });
  queryClient.invalidateQueries({ queryKey: ["appointment"] });
  queryClient.invalidateQueries({ queryKey: ["checkout-queue"] });
  queryClient.invalidateQueries({ queryKey: ["invoices"] });
  queryClient.invalidateQueries({ queryKey: ["invoice"] });
  queryClient.invalidateQueries({ queryKey: ["billing"] });
  queryClient.invalidateQueries({ queryKey: ["customers"] });
  queryClient.invalidateQueries({ queryKey: ["customer"] });
  queryClient.invalidateQueries({
    queryKey: ["memberships", "customer-benefits"],
  });

  broadcastCrossTabInvalidation("subscriptions");
  broadcastCrossTabInvalidation("appointments");
  broadcastCrossTabInvalidation("invoices");
  broadcastCrossTabInvalidation("memberships");
  broadcastCrossTabInvalidation("customers");
}

export function invalidateSubscriptionCancellationCaches(
  queryClient: QueryClient,
  subscriptionId: string,
) {
  invalidateSubscriptionBenefitCaches(queryClient, subscriptionId);
}
