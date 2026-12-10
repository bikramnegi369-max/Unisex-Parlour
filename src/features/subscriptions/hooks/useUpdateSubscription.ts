import { useMutation, useQueryClient } from "@tanstack/react-query";
import { updateSubscription } from "../api/subscriptions.api";
import type { UpdateSubscriptionPayload } from "../types/subscription.types";
import { invalidateSubscriptionBenefitCaches } from "../utils/invalidateSubscriptionCancellationCaches";

export function useUpdateSubscription() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateSubscriptionPayload }) =>
      updateSubscription(id, payload),
    onSuccess: (_, { id }) => {
      invalidateSubscriptionBenefitCaches(queryClient, id);
    },
  });
}
