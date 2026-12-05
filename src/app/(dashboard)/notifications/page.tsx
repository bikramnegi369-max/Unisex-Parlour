import type { Metadata } from "next";
import { NotificationsWorkspace } from "@/features/notifications/components/NotificationsWorkspace";

export const metadata: Metadata = {
  title: "Notifications & Automation | Unisex Parlour ERP",
  description:
    "Manage notification templates, automated triggers, delivery channels, and communication logs.",
};

export default function NotificationsPage() {
  return <NotificationsWorkspace />;
}
