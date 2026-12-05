import React from "react";
import { Badge } from "@/components/ui/badge";
import { SchemeStatus } from "../types/incentives.types";

interface SchemeStatusBadgeProps {
  status: SchemeStatus;
}

export const SchemeStatusBadge: React.FC<SchemeStatusBadgeProps> = ({ status }) => {
  switch (status) {
    case "active":
      return (
        <Badge variant="outline" className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25 font-medium">
          Active
        </Badge>
      );
    case "draft":
      return (
        <Badge variant="outline" className="bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/25 font-medium">
          Draft
        </Badge>
      );
    case "paused":
      return (
        <Badge variant="outline" className="bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/25 font-medium">
          Paused
        </Badge>
      );
    case "archived":
      return (
        <Badge variant="outline" className="bg-muted text-muted-foreground border-border font-medium">
          Archived
        </Badge>
      );
    default:
      return <Badge variant="secondary">{status}</Badge>;
  }
};
