export type NotificationChannel = "email" | "sms" | "whatsapp" | "in_app";
export type NotificationStatus =
  | "pending"
  | "queued"
  | "processing"
  | "sent"
  | "delivered"
  | "failed"
  | "cancelled";
export type NotificationPurpose =
  | "transactional"
  | "reminder"
  | "operational"
  | "marketing"
  | "payroll";

export interface NotificationItem {
  _id: string;
  notificationId: string;
  organizationId: string;
  branchId?: string | null;
  eventType: string;
  purpose: NotificationPurpose;
  recipientType: string;
  recipientId: string;
  recipientName?: string | null;
  channel: NotificationChannel;
  status: NotificationStatus;
  isRead?: boolean;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface NotificationInboxItem {
  _id: string;
  notificationId: string;
  eventType: string;
  purpose: NotificationPurpose;
  channel: NotificationChannel;
  branchId: string | null;
  createdAt: string;
  readAt: string | null;
  isRead: boolean;
  metadata?: Record<string, unknown>;
}

export interface NotificationTemplateItem {
  _id: string;
  organizationId?: string | null;
  eventType: string;
  channel: "email" | "sms";
  purpose: NotificationPurpose;
  subject?: string;
  body: string;
  allowedVariables: string[];
  isActive: boolean;
}

export interface NotificationAutomationItem {
  _id: string;
  organizationId: string;
  branchId?: string | null;
  name: string;
  description?: string;
  triggerType: "event" | "schedule";
  eventType: string;
  scheduleCron?: string | null;
  channel: "email" | "sms";
  purpose: NotificationPurpose;
  isEnabled: boolean;
  createdAt: string;
}

export type NotificationCategory =
  | "Appointments"
  | "Billing & Invoices"
  | "Finance & Expenses"
  | "Memberships & Subscriptions"
  | "Staff & HR"
  | "Account & Security"
  | "Customers"
  | "Inventory"
  | "Supplier & Procurement";

export interface NotificationVariableMeta {
  key: string;
  label: string;
  sampleValue: string;
}

export interface NotificationEventMeta {
  eventType: string;
  label: string;
  category: NotificationCategory;
  description: string;
  recipient: string;
  variables: NotificationVariableMeta[];
  defaultEmailSubject: string;
  defaultEmailBody: string;
  defaultSmsBody: string;
  portalLinkOnly?: boolean;
}

export function getEventLabel(
  eventType: string,
  catalog?: NotificationEventMeta[],
): string {
  const found = catalog?.find((c) => c.eventType === eventType);
  if (found) return found.label;
  return eventType
    .split(/[._]/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

export function getSampleVariables(
  eventOrMeta: string | NotificationEventMeta,
  catalog?: NotificationEventMeta[],
): Record<string, string> {
  const meta =
    typeof eventOrMeta === "string"
      ? catalog?.find((c) => c.eventType === eventOrMeta)
      : eventOrMeta;
  const out: Record<string, string> = { brandName: "Luxe Unisex Parlour" };
  for (const v of meta?.variables || []) {
    out[v.key] = v.sampleValue;
  }
  return out;
}
