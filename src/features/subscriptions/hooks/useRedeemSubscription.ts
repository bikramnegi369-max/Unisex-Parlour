import { useMutation, useQueryClient } from "@tanstack/react-query";
import { redeemSubscription } from "../api/subscriptions.api";
import type { RedeemSubscriptionPayload } from "../types/subscription.types";
import { invalidateSubscriptionBenefitCaches } from "../utils/invalidateSubscriptionCancellationCaches";

export function useRedeemSubscription() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: RedeemSubscriptionPayload }) =>
      redeemSubscription(id, payload),
    onSuccess: (_, { id }) => {
      invalidateSubscriptionBenefitCaches(queryClient, id);
    },
  });
}
