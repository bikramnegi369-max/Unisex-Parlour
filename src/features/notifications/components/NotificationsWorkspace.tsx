"use client";

import { PageHeaderBanner } from "@/components/ui/page-header-banner";
import { useHorizontalHoverScroll } from "@/hooks/useHorizontalHoverScroll";
import { formatDateTime } from "@/lib/formatters";

import React, { useMemo, useState } from "react";
import type {
  NotificationItem,
  NotificationInboxItem,
  NotificationTemplateItem,
  NotificationAutomationItem,
} from "../types/notification.types";
import {
  Bell,
  Mail,
  MessageSquare,
  RefreshCw,
  Search,
  Sparkles,
  Clock,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Eye,
  Pencil,
  RotateCcw,
  Plus,
  Trash2,
  Pause,
  Play,
  Loader2,
  X,
} from "lucide-react";
import PermissionGate from "@/components/layout/PermissionGate";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import {
  useNotificationInbox,
  useMarkInboxItemRead,
  useMarkAllInboxRead,
  useNotificationsList,
  useNotificationDetail,
  useNotificationTemplates,
  useNotificationCatalog,
  useUpsertTemplate,
  usePreviewTemplate,
  useNotificationAutomations,
  useCreateAutomation,
  useToggleAutomation,
  useUpdateAutomationSchedule,
  useDeleteAutomation,
} from "../hooks/useNotifications";
import {
  getEventLabel,
  getSampleVariables,
  type NotificationCategory,
  type NotificationEventMeta,
} from "../types/notification.types";

type ActiveTab = "inbox" | "logs" | "templates" | "automations";

const CATEGORIES: Array<"All" | NotificationCategory> = [
  "All",
  "Appointments",
  "Billing & Invoices",
  "Finance & Expenses",
  "Memberships & Subscriptions",
  "Staff & HR",
  "Customers",
  "Account & Security",
  "Inventory",
  "Supplier & Procurement",
];

const SCHEDULE_PRESETS = [
  { label: "Every 15 minutes", cron: "*/15 * * * *" },
  { label: "Every hour", cron: "0 * * * *" },
  { label: "Daily at 9:00 AM", cron: "0 9 * * *" },
  { label: "Daily at 6:00 PM", cron: "0 18 * * *" },
];

function StatusBadge({ status }: { status: string }) {
  const normalized = String(status || "").toLowerCase();
  if (normalized === "sent" || normalized === "delivered") {
    return (
      <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200">
        <CheckCircle2 className="w-3 h-3 mr-1" />
        {status}
      </Badge>
    );
  }
  if (normalized === "failed" || normalized === "bounced") {
    return (
      <Badge className="bg-red-100 text-red-800 border-red-200">
        <XCircle className="w-3 h-3 mr-1" />
        {status}
      </Badge>
    );
  }
  return (
    <Badge className="bg-amber-100 text-amber-800 border-amber-200">
      <AlertCircle className="w-3 h-3 mr-1" />
      {status || "queued"}
    </Badge>
  );
}

export function NotificationsWorkspace() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("inbox");
  const { containerProps: tabScrollProps } =
    useHorizontalHoverScroll<HTMLDivElement>();

  // Logs state
  const [page, setPage] = useState(1);
  const [searchQuery, setSearchQuery] = useState("");
  const [channelFilter, setChannelFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [eventFilter, setEventFilter] = useState<string>("all");
  const [selectedNotificationId, setSelectedNotificationId] = useState<
    string | null
  >(null);

  // Template Studio state
  const [selectedCategory, setSelectedCategory] = useState<
    "All" | NotificationCategory
  >("All");
  const [templateChannel, setTemplateChannel] = useState<"email" | "sms">(
    "email",
  );
  const [editingEvent, setEditingEvent] =
    useState<NotificationEventMeta | null>(null);
  const [editorSubject, setEditorSubject] = useState("");
  const [editorBody, setEditorBody] = useState("");
  const [previewResult, setPreviewResult] = useState<{
    subject?: string;
    body?: string;
    html?: string;
  } | null>(null);

  // Automations state
  const [newAutoName, setNewAutoName] = useState("");
  const [newAutoEvent, setNewAutoEvent] = useState("appointment.reminder_due");
  const [newAutoChannel, setNewAutoChannel] = useState<"email" | "sms">(
    "email",
  );
  const [newAutoCron, setNewAutoCron] = useState("0 9 * * *");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Inbox pagination state
  const [inboxPage, setInboxPage] = useState(1);
  const [inboxPageSize, setInboxPageSize] = useState(10);

  // Queries
  const inboxQuery = useNotificationInbox(
    { page: inboxPage, limit: inboxPageSize },
    activeTab === "inbox",
  );
  const markOneRead = useMarkInboxItemRead();
  const markAllRead = useMarkAllInboxRead();
  const logsQuery = useNotificationsList({
    page,
    limit: 20,
    ...(channelFilter !== "all" ? { channel: channelFilter } : {}),
    ...(statusFilter !== "all" ? { status: statusFilter } : {}),
    ...(eventFilter !== "all" ? { eventType: eventFilter } : {}),
    ...(searchQuery.trim() ? { search: searchQuery.trim() } : {}),
  });
  const detailQuery = useNotificationDetail(selectedNotificationId || "");
  const templatesQuery = useNotificationTemplates();
  const automationsQuery = useNotificationAutomations();

  // Mutations
  const upsertTemplate = useUpsertTemplate();
  const previewTemplate = usePreviewTemplate();
  const createAutomation = useCreateAutomation();
  const toggleAutomation = useToggleAutomation();
  const updateSchedule = useUpdateAutomationSchedule();
  const deleteAutomation = useDeleteAutomation();

  const logs = logsQuery.data?.data ?? [];
  const totalLogs = logsQuery.data?.pagination?.total ?? logs.length;
  const totalPages = Math.max(1, Math.ceil(totalLogs / 20));

  const savedTemplateMap = useMemo(() => {
    const savedTemplates =
      templatesQuery.data?.data ?? templatesQuery.data ?? [];
    const map = new Map<string, NotificationTemplateItem>();
    if (Array.isArray(savedTemplates)) {
      for (const tpl of savedTemplates) {
        map.set(`${tpl.eventType}:${tpl.channel}`, tpl);
      }
    }
    return map;
  }, [templatesQuery.data]);

  const catalogQuery = useNotificationCatalog();

  const mergedCatalog = useMemo<NotificationEventMeta[]>(() => {
    const backendItems = catalogQuery.data?.data;
    if (!Array.isArray(backendItems) || backendItems.length === 0) {
      return [];
    }
    return backendItems.map((b) => ({
      eventType: b.eventType,
      label: b.label,
      category: b.category as NotificationCategory,
      description: b.description,
      recipient: b.recipient,
      variables: b.variables,
      defaultEmailSubject: b.email?.subject ?? "",
      defaultEmailBody: b.email?.body ?? "",
      defaultSmsBody: b.sms?.body ?? "",
      portalLinkOnly: b.portalLinkOnly,
    }));
  }, [catalogQuery.data]);

  const catalogByType = useMemo(
    () => new Map(mergedCatalog.map((item) => [item.eventType, item])),
    [mergedCatalog],
  );

  const filteredCatalog = useMemo(() => {
    if (selectedCategory === "All") return mergedCatalog;
    return mergedCatalog.filter((item) => item.category === selectedCategory);
  }, [selectedCategory, mergedCatalog]);

  const openTemplateEditor = async (
    meta: NotificationEventMeta,
    channel: "email" | "sms",
  ) => {
    setEditingEvent(meta);
    setTemplateChannel(channel);
    const existing = savedTemplateMap.get(`${meta.eventType}:${channel}`);
    const subject =
      existing?.subject ??
      (channel === "email" ? meta.defaultEmailSubject : "");
    const body =
      existing?.body ??
      (channel === "email" ? meta.defaultEmailBody : meta.defaultSmsBody);
    setEditorSubject(subject);
    setEditorBody(body);
    try {
      const res = await previewTemplate.mutateAsync({
        eventType: meta.eventType,
        channel,
        variables: getSampleVariables(meta),
      });
      setPreviewResult(res?.data ?? res);
    } catch {
      setPreviewResult({ subject, body });
    }
  };

  const handleSaveTemplate = async () => {
    if (!editingEvent) return;
    await upsertTemplate.mutateAsync({
      eventType: editingEvent.eventType,
      channel: templateChannel,
      purpose: "transactional",
      subject: templateChannel === "email" ? editorSubject : "",
      body: editorBody,
      allowedVariables: editingEvent.variables.map((v) => v.key),
      isActive: true,
    });
    const res = await previewTemplate.mutateAsync({
      eventType: editingEvent.eventType,
      channel: templateChannel,
      variables: getSampleVariables(editingEvent),
    });
    setPreviewResult(res?.data ?? res);
  };

  const handleResetToDefault = () => {
    if (!editingEvent) return;
    setEditorSubject(
      templateChannel === "email" ? editingEvent.defaultEmailSubject : "",
    );
    setEditorBody(
      templateChannel === "email"
        ? editingEvent.defaultEmailBody
        : editingEvent.defaultSmsBody,
    );
  };

  const handleInsertVariable = (key: string) => {
    setEditorBody(
      (prev) => `${prev}${prev.endsWith(" ") || !prev ? "" : " "}{{${key}}}`,
    );
  };

  const handleCreateAutomation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAutoName.trim()) return;
    await createAutomation.mutateAsync({
      name: newAutoName.trim(),
      eventType: newAutoEvent,
      channel: newAutoChannel,
      scheduleCron: newAutoCron,
      isEnabled: true,
    });
    setNewAutoName("");
  };

  const automations = Array.isArray(automationsQuery.data)
    ? automationsQuery.data
    : (automationsQuery.data?.data ?? []);

  return (
    <div className="space-y-6 p-6">
      <PageHeaderBanner
        title="Notifications & Automation"
        description="Manage customer & staff messages, customize email/SMS templates, and schedule automated reminders."
        icon={Bell}
        actions={
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="text-xs">
              Email &amp; SMS Active
            </Badge>
            <Badge variant="secondary" className="text-xs">
              WhatsApp: Pending / Not Configured
            </Badge>
          </div>
        }
      />

      {/* Navigation Tabs */}
      <div className="border-b border-border bg-card/60 backdrop-blur-xs rounded-2xl p-1.5 shadow-xs">
        <div
          {...tabScrollProps}
          className="flex space-x-1 overflow-x-auto no-scrollbar scroll-smooth"
        >
          <button
            type="button"
            onClick={() => setActiveTab("inbox")}
            className={`flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl transition-all duration-150 whitespace-nowrap shrink-0 ${
              activeTab === "inbox"
                ? "bg-primary text-primary-foreground shadow-xs shadow-primary/25"
                : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
            }`}
          >
            <Bell className="w-4 h-4" />
            <span>My Inbox</span>
          </button>
          <PermissionGate permission="logs.view">
            <button
              type="button"
              onClick={() => setActiveTab("logs")}
              className={`flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl transition-all duration-150 whitespace-nowrap shrink-0 ${
                activeTab === "logs"
                  ? "bg-primary text-primary-foreground shadow-xs shadow-primary/25"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
              }`}
            >
              <Bell className="w-4 h-4" />
              <span>Notification Logs</span>
            </button>
          </PermissionGate>
          <PermissionGate permission="notifications.templates.view">
            <button
              type="button"
              onClick={() => setActiveTab("templates")}
              className={`flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl transition-all duration-150 whitespace-nowrap shrink-0 ${
                activeTab === "templates"
                  ? "bg-primary text-primary-foreground shadow-xs shadow-primary/25"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
              }`}
            >
              <Sparkles className="w-4 h-4" />
              <span>Template Studio</span>
            </button>
          </PermissionGate>
          <PermissionGate permission="notifications.automations.manage">
            <button
              type="button"
              onClick={() => setActiveTab("automations")}
              className={`flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl transition-all duration-150 whitespace-nowrap shrink-0 ${
                activeTab === "automations"
                  ? "bg-primary text-primary-foreground shadow-xs shadow-primary/25"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
              }`}
            >
              <Clock className="w-4 h-4" />
              <span>Automations</span>
            </button>
          </PermissionGate>
        </div>
      </div>

      {/* TAB 0: MY INBOX */}
      {activeTab === "inbox" &&
        (() => {
          const items = inboxQuery.data?.data ?? [];
          const unreadCount = inboxQuery.data?.unreadCount ?? 0;
          const totalItems = inboxQuery.data?.pagination?.total ?? 0;
          const totalPages = Math.max(1, Math.ceil(totalItems / inboxPageSize));

          return (
            <Card>
              <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    My Inbox
                    {unreadCount > 0 && (
                      <Badge variant="default" className="text-xs">
                        {unreadCount} Unread
                      </Badge>
                    )}
                  </CardTitle>
                  <p className="text-sm text-muted-foreground">
                    Your personal notifications, newest first.
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={unreadCount === 0 || markAllRead.isPending}
                  onClick={() => markAllRead.mutate()}
                >
                  Mark all read
                </Button>
              </CardHeader>
              <CardContent className="space-y-3">
                {inboxQuery.isLoading ? (
                  <div className="flex items-center justify-center py-12 text-muted-foreground">
                    <Loader2 className="w-5 h-5 animate-spin mr-2" />
                    Loading your inbox...
                  </div>
                ) : inboxQuery.isError ? (
                  <div className="text-center py-10 space-y-2 border rounded-lg">
                    <p className="text-sm text-destructive">
                      Failed to load your inbox.
                    </p>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => inboxQuery.refetch()}
                    >
                      Retry
                    </Button>
                  </div>
                ) : items.length === 0 ? (
                  <div className="text-center py-12 text-muted-foreground border rounded-lg">
                    You&apos;re all caught up! No notifications yet.
                  </div>
                ) : (
                  <div className="divide-y border rounded-lg">
                    {items.map((item: NotificationInboxItem) => {
                      const meta = catalogByType.get(item.eventType);
                      return (
                        <div
                          key={item._id}
                          className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                            item.isRead ? "opacity-75" : "bg-primary/5"
                          }`}
                        >
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              {!item.isRead && (
                                <span className="h-2 w-2 rounded-full bg-primary shrink-0" />
                              )}
                              <span className="font-semibold text-sm">
                                {getEventLabel(item.eventType)}
                              </span>
                              <Badge
                                variant="outline"
                                className="text-[10px] uppercase"
                              >
                                {item.channel}
                              </Badge>
                            </div>
                            <p className="text-xs text-muted-foreground">
                              {meta?.description || "Notification update"}
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              {formatDateTime(item.createdAt)}
                            </p>
                          </div>
                          {!item.isRead && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={markOneRead.isPending}
                              onClick={() => markOneRead.mutate(item._id)}
                            >
                              Mark as read
                            </Button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {totalItems > 0 && (
                  <div className="pt-2">
                    <Pagination
                      currentPage={inboxPage}
                      totalPages={totalPages}
                      totalItems={totalItems}
                      onPageChange={setInboxPage}
                      pageSize={inboxPageSize}
                      pageSizeOptions={[10, 20, 50, 100]}
                      onPageSizeChange={(newPageSize) => {
                        setInboxPageSize(newPageSize);
                        setInboxPage(1);
                      }}
                      itemLabel="notifications"
                    />
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })()}

      {/* TAB 1: NOTIFICATION LOGS */}
      {activeTab === "logs" && (
        <PermissionGate permission="logs.view">
          <Card>
            <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>Delivery History</CardTitle>
                <p className="text-sm text-muted-foreground">
                  Track every email and SMS sent by your salon.
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => logsQuery.refetch()}
                disabled={logsQuery.isFetching}
              >
                <RefreshCw
                  className={`w-4 h-4 mr-2 ${logsQuery.isFetching ? "animate-spin" : ""}`}
                />
                Refresh
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Filters */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <div className="relative">
                  <Search className="w-4 h-4 absolute left-3 top-3 text-muted-foreground" />
                  <Input
                    placeholder="Search recipient..."
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setPage(1);
                    }}
                    className="pl-9"
                  />
                </div>
                <select
                  aria-label="Filter by channel"
                  className="h-9 rounded-md border bg-background px-3 text-sm"
                  value={channelFilter}
                  onChange={(e) => {
                    setChannelFilter(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="all">All Channels</option>
                  <option value="email">Email</option>
                  <option value="sms">SMS</option>
                </select>
                <select
                  aria-label="Filter by status"
                  className="h-9 rounded-md border bg-background px-3 text-sm"
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="all">All Statuses</option>
                  <option value="sent">Sent</option>
                  <option value="delivered">Delivered</option>
                  <option value="queued">Queued</option>
                  <option value="failed">Failed</option>
                </select>
                <select
                  aria-label="Filter by event"
                  className="h-9 rounded-md border bg-background px-3 text-sm"
                  value={eventFilter}
                  onChange={(e) => {
                    setEventFilter(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="all">All Events</option>
                  {mergedCatalog.map((ev) => (
                    <option key={ev.eventType} value={ev.eventType}>
                      {ev.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Table */}
              {logsQuery.isLoading ? (
                <div className="flex items-center justify-center py-12 text-muted-foreground">
                  <Loader2 className="w-5 h-5 animate-spin mr-2" />
                  Loading notification logs...
                </div>
              ) : logs.length === 0 ? (
                <div className="text-center py-12 text-muted-foreground border rounded-lg">
                  No notifications found matching your filters.
                </div>
              ) : (
                <div className="overflow-x-auto border rounded-lg">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/50 text-left">
                      <tr>
                        <th className="p-3 font-medium">Event</th>
                        <th className="p-3 font-medium">Recipient</th>
                        <th className="p-3 font-medium">Channel</th>
                        <th className="p-3 font-medium">Status</th>
                        <th className="p-3 font-medium">Sent At</th>
                        <th className="p-3 font-medium text-right">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {logs.map((log: NotificationItem) => (
                        <tr key={log._id} className="hover:bg-muted/30">
                          <td className="p-3 font-medium">
                            {getEventLabel(log.eventType)}
                          </td>
                          <td className="p-3 text-muted-foreground">
                            {log.recipientName || log.recipientId || "—"}
                          </td>
                          <td className="p-3 uppercase text-xs font-semibold">
                            {log.channel}
                          </td>
                          <td className="p-3">
                            <StatusBadge status={log.status} />
                          </td>
                          <td className="p-3 text-muted-foreground">
                            {log.createdAt
                              ? formatDateTime(log.createdAt)
                              : "—"}
                          </td>
                          <td className="p-3 text-right">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setSelectedNotificationId(log._id)}
                            >
                              <Eye className="w-4 h-4 mr-1" />
                              View
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Pagination */}
              <div className="flex items-center justify-between pt-2">
                <span className="text-xs text-muted-foreground">
                  Page {page} of {totalPages} ({totalLogs} total)
                </span>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Detail Drawer */}
          <Dialog
            isOpen={Boolean(selectedNotificationId)}
            onClose={() => setSelectedNotificationId(null)}
            maxWidth="2xl"
            title={
              getEventLabel(detailQuery.data?.data?.eventType || "") ||
              "Notification Details"
            }
          >
            <div className="max-h-[75vh] overflow-y-auto pr-1">
              {detailQuery.isLoading ? (
                <div className="flex items-center justify-center py-12">
                  <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
                </div>
              ) : (
                (() => {
                  const d: Partial<NotificationItem> & {
                    subject?: string;
                    errorMessage?: string;
                    notificationId?: string;
                    sourceEventId?: string;
                    idempotencyKey?: string;
                    sentAt?: string | null;
                    deliveredAt?: string | null;
                    readAt?: string | null;
                  } = detailQuery.data?.data ?? {};
                  const metadataEntries = Object.entries(d.metadata || {});

                  return (
                    <>
                      <div className="flex flex-wrap items-center gap-2 pb-3 border-b border-border/60">
                        <StatusBadge status={d.status || "pending"} />
                        {d.channel && (
                          <Badge
                            variant="outline"
                            className="uppercase text-[10px] font-semibold"
                          >
                            {d.channel}
                          </Badge>
                        )}
                        {d.purpose && (
                          <Badge
                            variant="secondary"
                            className="capitalize text-[10px]"
                          >
                            {d.purpose}
                          </Badge>
                        )}
                        <span className="font-mono text-xs text-muted-foreground ml-auto">
                          {d.eventType || "—"}
                        </span>
                      </div>

                      <div className="space-y-4 text-sm pt-2">
                        {d.errorMessage && (
                          <div className="flex items-start gap-2 text-destructive bg-destructive/10 border border-destructive/30 p-3 rounded-lg text-xs">
                            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                            <div>
                              <p className="font-semibold">Delivery Error</p>
                              <p className="mt-0.5">{d.errorMessage}</p>
                            </div>
                          </div>
                        )}

                        {/* Recipient */}
                        <div className="rounded-lg border bg-muted/20 p-3 space-y-1.5">
                          <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                            Recipient
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-foreground">
                                {d.recipientName || d.recipientId || "—"}
                              </span>
                              {d.recipientType && (
                                <Badge
                                  variant="outline"
                                  className="capitalize text-[10px]"
                                >
                                  {d.recipientType}
                                </Badge>
                              )}
                            </div>
                            {d.recipientId && (
                              <span className="font-mono text-[11px] text-muted-foreground">
                                ID: {d.recipientId}
                              </span>
                            )}
                          </div>
                          {d.subject && (
                            <div className="text-xs text-muted-foreground pt-1 border-t border-border/50">
                              <span className="font-medium text-foreground">
                                Subject:
                              </span>{" "}
                              {d.subject}
                            </div>
                          )}
                        </div>

                        {/* Delivery Timeline */}
                        <div className="rounded-lg border bg-muted/20 p-3 space-y-2">
                          <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                            Delivery Timeline
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                            {[
                              { label: "Queued", value: d.createdAt },
                              { label: "Sent", value: d.sentAt },
                              { label: "Delivered", value: d.deliveredAt },
                              { label: "Read", value: d.readAt },
                            ].map((step) => (
                              <div key={step.label} className="space-y-0.5">
                                <span className="text-[10px] text-muted-foreground block">
                                  {step.label}
                                </span>
                                <span className="font-medium text-foreground">
                                  {step.value
                                    ? formatDateTime(step.value)
                                    : "—"}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Metadata */}
                        {metadataEntries.length > 0 && (
                          <div className="rounded-lg border bg-muted/20 p-3 space-y-2">
                            <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                              Event Metadata
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                              {metadataEntries.map(([key, val]) => {
                                const isIsoDate =
                                  typeof val === "string" &&
                                  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(
                                    val,
                                  ) &&
                                  !Number.isNaN(Date.parse(val));
                                const formattedValue = isIsoDate
                                  ? formatDateTime(val)
                                  : typeof val === "object" && val !== null
                                    ? JSON.stringify(val)
                                    : String(val ?? "—");
                                const formattedKey = key
                                  .replace(/([A-Z])/g, " $1")
                                  .replace(/^./, (c) => c.toUpperCase())
                                  .trim();

                                return (
                                  <div
                                    key={key}
                                    className="flex flex-col bg-background border rounded px-2.5 py-1.5"
                                  >
                                    <span className="text-[10px] font-medium text-muted-foreground">
                                      {formattedKey}
                                    </span>
                                    <span className="font-medium text-foreground break-all">
                                      {formattedValue}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* Traceability */}
                        <div className="rounded-lg border bg-muted/10 p-3 space-y-1.5">
                          <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                            Traceability
                          </div>
                          <div className="space-y-1 text-[11px] font-mono text-muted-foreground">
                            <div className="break-all">
                              <span className="text-foreground font-semibold">
                                Notification ID:
                              </span>{" "}
                              {d.notificationId || d._id || "—"}
                            </div>
                            {d.sourceEventId && (
                              <div className="break-all">
                                <span className="text-foreground font-semibold">
                                  Source Event ID:
                                </span>{" "}
                                {d.sourceEventId}
                              </div>
                            )}
                            {d.idempotencyKey && (
                              <div className="break-all">
                                <span className="text-foreground font-semibold">
                                  Idempotency Key:
                                </span>{" "}
                                {d.idempotencyKey}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </>
                  );
                })()
              )}
            </div>
          </Dialog>
        </PermissionGate>
      )}

      {/* TAB 2: TEMPLATE STUDIO */}
      {activeTab === "templates" && (
        <PermissionGate permission="notifications.templates.view">
          <div className="space-y-6">
            {/* Category & Channel Controls */}
            <div className="flex flex-col gap-4 rounded-xl border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1.5">
                <div className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Filter by Category
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                        selectedCategory === cat
                          ? "bg-primary text-primary-foreground shadow-sm"
                          : "bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground"
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5 shrink-0">
                <div className="text-xs font-medium uppercase tracking-wider text-muted-foreground sm:text-right">
                  Channel
                </div>
                <div className="inline-flex rounded-lg bg-muted p-1">
                  <button
                    type="button"
                    onClick={() => setTemplateChannel("email")}
                    className={`inline-flex items-center px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                      templateChannel === "email"
                        ? "bg-background text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <Mail className="w-3.5 h-3.5 mr-1.5" />
                    Email Templates
                  </button>
                  <button
                    type="button"
                    onClick={() => setTemplateChannel("sms")}
                    className={`inline-flex items-center px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                      templateChannel === "sms"
                        ? "bg-background text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <MessageSquare className="w-3.5 h-3.5 mr-1.5" />
                    SMS Templates
                  </button>
                </div>
              </div>
            </div>

            {/* Editor + Live Preview Panel */}
            {editingEvent && (
              <Card className="border-primary/40">
                <CardHeader className="flex flex-row items-start justify-between">
                  <div>
                    <CardTitle className="text-lg">
                      {editingEvent.label} ({templateChannel.toUpperCase()})
                    </CardTitle>
                    <p className="text-sm text-muted-foreground">
                      {editingEvent.description} • Sent to:{" "}
                      <strong>{editingEvent.recipient}</strong>
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setEditingEvent(null)}
                  >
                    <X className="w-4 h-4" />
                  </Button>
                </CardHeader>
                <CardContent className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Left: Guided Editor */}
                  <div className="space-y-4">
                    {templateChannel === "email" && (
                      <div className="space-y-1.5">
                        <label className="text-sm font-medium">
                          Email Subject
                        </label>
                        <Input
                          value={editorSubject}
                          onChange={(e) => setEditorSubject(e.target.value)}
                          placeholder="Enter email subject..."
                        />
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <label className="text-sm font-medium">
                        {templateChannel === "email"
                          ? "Email Body"
                          : "SMS Message"}
                      </label>
                      <textarea
                        className="w-full min-h-40 rounded-md border bg-background p-3 text-sm"
                        value={editorBody}
                        onChange={(e) => setEditorBody(e.target.value)}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <span className="text-xs font-medium text-muted-foreground">
                        Insert Dynamic Field:
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {editingEvent.variables.map((v) => (
                          <Button
                            key={v.key}
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-7 text-xs"
                            onClick={() => handleInsertVariable(v.key)}
                          >
                            + {v.label}
                          </Button>
                        ))}
                      </div>
                    </div>

                    <PermissionGate permission="notifications.templates.update">
                      <div className="flex items-center gap-2 pt-2">
                        <Button
                          onClick={handleSaveTemplate}
                          disabled={upsertTemplate.isPending}
                        >
                          {upsertTemplate.isPending && (
                            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                          )}
                          Save Template
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={handleResetToDefault}
                        >
                          <RotateCcw className="w-4 h-4 mr-1.5" />
                          Reset to Default
                        </Button>
                      </div>
                    </PermissionGate>
                  </div>

                  {/* Right: Live Preview */}
                  <div className="space-y-2">
                    <div className="text-sm font-medium">Live Preview</div>
                    {templateChannel === "email" ? (
                      <div className="border rounded-lg overflow-hidden bg-zinc-50">
                        <div className="px-3 py-2 bg-muted text-xs border-b">
                          <strong>Subject:</strong>{" "}
                          {previewResult?.subject || editorSubject}
                        </div>
                        <iframe
                          title="Email preview"
                          className="w-full h-80 bg-white"
                          srcDoc={
                            previewResult?.html ||
                            previewResult?.body ||
                            editorBody
                          }
                        />
                      </div>
                    ) : (
                      <div className="border rounded-lg p-4 bg-muted/30 space-y-2">
                        <div className="bg-primary text-primary-foreground rounded-2xl rounded-bl-sm p-3 text-sm max-w-sm">
                          {previewResult?.body || editorBody}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {(previewResult?.body || editorBody).length}{" "}
                          characters
                        </div>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Template Gallery */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredCatalog.map((meta) => {
                const isCustomized = savedTemplateMap.has(
                  `${meta.eventType}:${templateChannel}`,
                );
                return (
                  <Card
                    key={meta.eventType}
                    className="flex flex-col justify-between"
                  >
                    <CardHeader className="pb-3">
                      <div className="flex items-start justify-between gap-2">
                        <Badge variant="outline" className="text-xs">
                          {meta.category}
                        </Badge>
                        <Badge
                          variant={isCustomized ? "default" : "secondary"}
                          className="text-xs"
                        >
                          {isCustomized ? "Customized" : "Built-in Default"}
                        </Badge>
                      </div>
                      <CardTitle className="text-base pt-2">
                        {meta.label}
                      </CardTitle>
                      <p className="text-xs text-muted-foreground">
                        {meta.description}
                      </p>
                    </CardHeader>
                    <CardContent className="pt-0 flex items-center justify-between">
                      <span className="text-xs text-muted-foreground">
                        To: {meta.recipient}
                      </span>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          openTemplateEditor(meta, templateChannel)
                        }
                      >
                        <Pencil className="w-3.5 h-3.5 mr-1.5" />
                        Customize / Preview
                      </Button>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </div>
        </PermissionGate>
      )}

      {/* TAB 3: AUTOMATIONS */}
      {activeTab === "automations" && (
        <PermissionGate permission="notifications.automations.manage">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Create Automation */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  New Scheduled Automation
                </CardTitle>
                <p className="text-sm text-muted-foreground">
                  Automatically send reminders or alerts on a recurring
                  schedule.
                </p>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleCreateAutomation} className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium">
                      Automation Name
                    </label>
                    <Input
                      placeholder="e.g. Morning Appointment Reminders"
                      value={newAutoName}
                      onChange={(e) => setNewAutoName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium">
                      Notification Event
                    </label>
                    <select
                      className="w-full h-9 rounded-md border bg-background px-3 text-sm"
                      value={newAutoEvent}
                      onChange={(e) => setNewAutoEvent(e.target.value)}
                    >
                      {mergedCatalog.map((ev) => (
                        <option key={ev.eventType} value={ev.eventType}>
                          {ev.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium">Channel</label>
                    <select
                      className="w-full h-9 rounded-md border bg-background px-3 text-sm"
                      value={newAutoChannel}
                      onChange={(e) =>
                        setNewAutoChannel(e.target.value as "email" | "sms")
                      }
                    >
                      <option value="email">Email</option>
                      <option value="sms">SMS</option>
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium">Schedule</label>
                    <select
                      className="w-full h-9 rounded-md border bg-background px-3 text-sm"
                      value={newAutoCron}
                      onChange={(e) => setNewAutoCron(e.target.value)}
                    >
                      {SCHEDULE_PRESETS.map((p) => (
                        <option key={p.cron} value={p.cron}>
                          {p.label} ({p.cron})
                        </option>
                      ))}
                    </select>
                  </div>
                  <Button
                    type="submit"
                    className="w-full"
                    disabled={createAutomation.isPending}
                  >
                    <Plus className="w-4 h-4 mr-2" />
                    Create Automation
                  </Button>
                </form>
              </CardContent>
            </Card>

            {/* Active Automations List */}
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle className="text-base">
                  Configured Automations
                </CardTitle>
                <p className="text-sm text-muted-foreground">
                  Pause, resume, or update schedules for your active workflows.
                </p>
              </CardHeader>
              <CardContent className="space-y-3">
                {automationsQuery.isLoading ? (
                  <div className="flex items-center py-8 text-muted-foreground">
                    <Loader2 className="w-4 h-4 animate-spin mr-2" />
                    Loading automations...
                  </div>
                ) : automations.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground border rounded-lg">
                    No automations configured yet.
                  </div>
                ) : (
                  automations.map((auto: NotificationAutomationItem) => {
                    const id = auto._id;
                    const meta = catalogByType.get(auto.eventType);
                    return (
                      <div
                        key={id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 border rounded-lg"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-medium">{auto.name}</span>
                            <Badge
                              variant={auto.isEnabled ? "default" : "secondary"}
                            >
                              {auto.isEnabled ? "Active" : "Paused"}
                            </Badge>
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {meta?.label || auto.eventType} •{" "}
                            {String(auto.channel || "").toUpperCase()} •
                            Schedule: <code>{auto.scheduleCron}</code>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              toggleAutomation.mutate({
                                id,
                                isEnabled: !auto.isEnabled,
                              })
                            }
                          >
                            {auto.isEnabled ? (
                              <>
                                <Pause className="w-3.5 h-3.5 mr-1" />
                                Pause
                              </>
                            ) : (
                              <>
                                <Play className="w-3.5 h-3.5 mr-1" />
                                Resume
                              </>
                            )}
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              updateSchedule.mutate({
                                id,
                                scheduleCron:
                                  auto.scheduleCron === "0 9 * * *"
                                    ? "0 18 * * *"
                                    : "0 9 * * *",
                              })
                            }
                          >
                            <Clock className="w-3.5 h-3.5 mr-1" />
                            Switch Time
                          </Button>
                          {confirmDeleteId === id ? (
                            <Button
                              size="sm"
                              variant="destructive"
                              onClick={() => {
                                deleteAutomation.mutate(id);
                                setConfirmDeleteId(null);
                              }}
                            >
                              Confirm Delete
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setConfirmDeleteId(id)}
                            >
                              <Trash2 className="w-4 h-4 text-destructive" />
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </CardContent>
            </Card>
          </div>
        </PermissionGate>
      )}
    </div>
  );
}
