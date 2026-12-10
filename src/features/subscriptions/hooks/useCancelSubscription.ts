import { useMutation, useQueryClient } from "@tanstack/react-query";
import { cancelSubscription, type CancelSubscriptionResult } from "../api/subscriptions.api";
import type { CancelSubscriptionPayload } from "../types/subscription.types";
import { invalidateSubscriptionCancellationCaches } from "../utils/invalidateSubscriptionCancellationCaches";

interface CancelSubscriptionVariables {
  id: string;
  payload: CancelSubscriptionPayload;
}

export function useCancelSubscription() {
  const queryClient = useQueryClient();

  return useMutation<CancelSubscriptionResult, Error, CancelSubscriptionVariables>({
    mutationFn: ({ id, payload }) => cancelSubscription(id, payload),
    onSuccess: (result, { id }) => {
      // Invalidate subscription preview cache
      queryClient.invalidateQueries({
        queryKey: ["subscriptions", "cancel-preview", id],
      });

      // If synchronous completion (HTTP 200), invalidate all related entity caches immediately
      if (!result.isAsync && result.status === "completed") {
        invalidateSubscriptionCancellationCaches(queryClient, id);
      }
    },
  });
}
