import { useMutation, useQueryClient } from "@tanstack/react-query";
import { renewSubscription } from "../api/subscriptions.api";
import type { RenewSubscriptionPayload } from "../types/subscription.types";
import { invalidateSubscriptionBenefitCaches } from "../utils/invalidateSubscriptionCancellationCaches";

export function useRenewSubscription() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload?: RenewSubscriptionPayload }) =>
      renewSubscription(id, payload),
    onSuccess: (renewed, { id }) => {
      invalidateSubscriptionBenefitCaches(queryClient, renewed?.id || id);
    },
  });
}
