import React from "react";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, Clock, Ban, AlertTriangle } from "lucide-react";

interface FulfillmentBadgeProps {
  status: "pending" | "confirmed" | "corrected" | "cancelled" | "not_applicable" | string;
}

export const FulfillmentBadge: React.FC<FulfillmentBadgeProps> = ({ status }) => {
  switch (status) {
    case "confirmed":
      return (
        <Badge
          variant="outline"
          className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25 flex items-center gap-1 font-semibold text-[11px] py-0.5"
        >
          <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" /> Fulfilled
        </Badge>
      );
    case "not_applicable":
      return (
        <Badge
          variant="outline"
          className="bg-teal-500/10 text-teal-700 dark:text-teal-400 border-teal-500/25 flex items-center gap-1 font-semibold text-[11px] py-0.5"
        >
          <CheckCircle2 className="w-3 h-3 text-teal-600 dark:text-teal-400" /> No Service Gate
        </Badge>
      );
    case "pending":
      return (
        <Badge
          variant="outline"
          className="bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/25 flex items-center gap-1 font-semibold text-[11px] py-0.5"
        >
          <Clock className="w-3 h-3 text-amber-600 dark:text-amber-400" /> Pending Gate
        </Badge>
      );
    case "corrected":
      return (
        <Badge
          variant="outline"
          className="bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/25 flex items-center gap-1 font-semibold text-[11px] py-0.5"
        >
          <AlertTriangle className="w-3 h-3 text-blue-600 dark:text-blue-400" /> Corrected
        </Badge>
      );
    case "cancelled":
      return (
        <Badge
          variant="outline"
          className="bg-muted text-muted-foreground border-border flex items-center gap-1 font-semibold text-[11px] py-0.5"
        >
          <Ban className="w-3 h-3 text-muted-foreground" /> Cancelled
        </Badge>
      );
    default:
      return (
        <Badge variant="outline" className="text-muted-foreground border-border font-semibold text-[11px] py-0.5">
          {status}
        </Badge>
      );
  }
};
