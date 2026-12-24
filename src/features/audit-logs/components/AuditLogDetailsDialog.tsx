"use client";

import React, { useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { formatDateTime } from "@/lib/formatters";
import type { AuditLog } from "../types/auditLog.types";
import {
  getActionVariant,
  formatActionLabel,
} from "../columns/auditLogColumns";
import {
  Clock,
  User,
  Layers,
  Building2,
  Copy,
  Check,
  Globe,
  Monitor,
  Braces,
  ArrowRight,
  FileText,
  Terminal,
} from "lucide-react";
import { toast } from "sonner";

interface AuditLogDetailsDialogProps {
  auditLog: AuditLog | null;
  isOpen: boolean;
  onClose: () => void;
  branchName?: string;
}

function isMongoBuffer(value: unknown): boolean {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const obj = value as Record<string, unknown>;
  if ("buffer" in obj && obj.buffer && typeof obj.buffer === "object") {
    return true;
  }
  if (obj.type === "Buffer" && Array.isArray(obj.data)) {
    return true;
  }
  return false;
}

function isEmptyNoise(value: unknown): boolean {
  if (value === null || value === undefined || value === "") return true;
  if (isMongoBuffer(value)) return true;
  if (Array.isArray(value)) {
    if (value.length === 0) return true;
    return value.every((item) => isEmptyNoise(item));
  }
  return false;
}

const OBJECT_ID_REGEX = /^[a-f\d]{24}$/i;

function isObjectIdString(value: unknown): value is string {
  return typeof value === "string" && OBJECT_ID_REGEX.test(value.trim());
}

const ACTOR_ID_KEYS = new Set([
  "reviewedBy",
  "approvedBy",
  "rejectedBy",
  "cancelledBy",
  "createdBy",
  "updatedBy",
  "deletedBy",
  "staffUserId",
]);

const HIDDEN_BUSINESS_KEYS = new Set([
  "coverageHash",
  "timestamp",
  "authorizationId",
  "idempotencyKey",
  "staffUserId",
  "invoiceId",
  "customerId",
  "appointmentId",
  "subscriptionIds",
  "subscriptionPlanIds",
]);

function humanizeKey(key: string): string {
  const withoutPaise = key.replace(/Paise$/i, "");
  return withoutPaise
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase())
    .replace(/\bId\b/g, "ID")
    .replace(/\bIp\b/g, "IP")
    .replace(/\bUrl\b/g, "URL")
    .replace(/\bOtp\b/g, "OTP")
    .replace(/\bSms\b/g, "SMS");
}

function humanizeEnumString(value: string): string {
  // Only humanize snake_case identifiers like "sms_delivery_failed" or "manual_override"
  if (/^[a-z0-9]+(_[a-z0-9]+)+$/.test(value)) {
    return value
      .split("_")
      .map((word) => {
        if (["otp", "sms", "api", "id", "upi"].includes(word)) {
          return word.toUpperCase();
        }
        return word.charAt(0).toUpperCase() + word.slice(1);
      })
      .join(" ");
  }
  return value;
}

function formatINR(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
  }).format(amount);
}

function formatReadableValue(value: unknown, key = ""): string {
  if (value === null || value === undefined || value === "") return "—";
  if (isMongoBuffer(value)) return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number") {
    if (/Paise$/i.test(key)) {
      return formatINR(value / 100);
    }
    if (/Amount$/i.test(key)) {
      return formatINR(value);
    }
    return value.toLocaleString("en-IN");
  }
  if (typeof value === "string") {
    return humanizeEnumString(value);
  }
  if (Array.isArray(value)) {
    const clean = value.filter((item) => !isEmptyNoise(item));
    if (clean.length === 0) return "None";
    return clean.map((item) => formatReadableValue(item, key)).join(", ");
  }
  return JSON.stringify(value);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(
    value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    !isMongoBuffer(value),
  );
}

function renderStructuredValue(value: unknown, key: string): React.ReactNode {
  // Nested plain object (e.g. cashRegisterSummary)
  if (isPlainObject(value)) {
    const entries = Object.entries(value).filter(
      ([k, v]) => !HIDDEN_BUSINESS_KEYS.has(k) && !isEmptyNoise(v),
    );
    if (entries.length === 0) return "—";
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-0.5">
        {entries.map(([k, v]) => (
          <div
            key={k}
            className="flex flex-col sm:flex-row sm:items-start justify-between gap-1 sm:gap-2 rounded-lg bg-muted/40 border border-border/50 px-2.5 py-1.5 min-w-0 overflow-hidden"
          >
            <span className="text-[11px] text-muted-foreground shrink-0">
              {humanizeKey(k)}
            </span>
            <span className="text-[11px] font-semibold text-foreground break-all min-w-0 sm:text-right">
              {formatReadableValue(v, k)}
            </span>
          </div>
        ))}
      </div>
    );
  }

  // Array of objects (e.g. coveredServices)
  if (
    Array.isArray(value) &&
    value.length > 0 &&
    value.every((item) => isPlainObject(item))
  ) {
    return (
      <div className="space-y-2 pt-0.5">
        {value.map((item, idx) => {
          const obj = item as Record<string, unknown>;
          const title =
            typeof obj.serviceName === "string"
              ? obj.serviceName
              : typeof obj.name === "string"
                ? obj.name
                : `Item ${idx + 1}`;
          const metaPairs = Object.entries(obj).filter(
            ([k, v]) =>
              k !== "serviceName" &&
              k !== "name" &&
              !k.endsWith("Id") &&
              !isEmptyNoise(v),
          );
          return (
            <div
              key={idx}
              className="rounded-lg bg-muted/40 border border-border/50 px-3 py-2 space-y-1"
            >
              <p className="text-xs font-semibold text-foreground">{title}</p>
              <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                {metaPairs.map(([k, v]) => (
                  <span key={k}>
                    {humanizeKey(k)}:{" "}
                    <strong className="text-foreground font-medium">
                      {formatReadableValue(v, k)}
                    </strong>
                  </span>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  return formatReadableValue(value, key);
}

function formatIpAddress(ip: string): string {
  const cleaned = ip.trim();
  if (cleaned === "::1") return "Localhost (::1)";
  if (cleaned === "127.0.0.1") return "Localhost (127.0.0.1)";
  if (cleaned.startsWith("::ffff:")) {
    const ipv4 = cleaned.slice(7);
    return ipv4 === "127.0.0.1" ? "Localhost (127.0.0.1)" : ipv4;
  }
  return cleaned;
}

function parseUserAgent(ua: string): string {
  if (!ua) return "Unknown device";
  let browser = "Browser";
  if (ua.includes("Edg/")) browser = "Edge";
  else if (ua.includes("Chrome/")) browser = "Chrome";
  else if (ua.includes("Firefox/")) browser = "Firefox";
  else if (ua.includes("Safari/") && !ua.includes("Chrome/"))
    browser = "Safari";

  let os = "";
  if (ua.includes("Windows")) os = "Windows";
  else if (ua.includes("iPhone")) os = "iPhone";
  else if (ua.includes("iPad")) os = "iPad";
  else if (ua.includes("Android")) os = "Android";
  else if (ua.includes("Mac OS X")) os = "macOS";
  else if (ua.includes("Linux")) os = "Linux";

  return os ? `${browser} on ${os}` : browser;
}

interface ChangeRow {
  field: string;
  before: unknown;
  after: unknown;
}

interface DetailRow {
  key: string;
  value: unknown;
}

function extractAuditMetadata(
  metadata: Record<string, unknown>,
  actor?: AuditLog["actor"],
): {
  changes: ChangeRow[];
  details: DetailRow[];
} {
  const changes: ChangeRow[] = [];
  const details: DetailRow[] = [];
  const consumed = new Set<string>();

  // 1. Detect before/after or previous/current nested objects
  const oldObj = (metadata.before ?? metadata.previous) as
    | Record<string, unknown>
    | undefined;
  const newObj = (metadata.after ?? metadata.current) as
    | Record<string, unknown>
    | undefined;

  if (
    oldObj &&
    newObj &&
    typeof oldObj === "object" &&
    typeof newObj === "object" &&
    !Array.isArray(oldObj) &&
    !Array.isArray(newObj)
  ) {
    if ("before" in metadata) consumed.add("before");
    if ("previous" in metadata) consumed.add("previous");
    if ("after" in metadata) consumed.add("after");
    if ("current" in metadata) consumed.add("current");

    const allKeys = new Set([...Object.keys(oldObj), ...Object.keys(newObj)]);
    allKeys.forEach((k) => {
      if (JSON.stringify(oldObj[k]) !== JSON.stringify(newObj[k])) {
        changes.push({ field: k, before: oldObj[k], after: newObj[k] });
      }
    });
  }

  // 2. Detect oldX / newX paired keys (e.g., oldPrice & newPrice)
  for (const key of Object.keys(metadata)) {
    if (consumed.has(key)) continue;
    const oldMatch = key.match(/^(old|previous)([A-Z].*)$/);
    if (oldMatch) {
      const baseName = oldMatch[2];
      const newKey =
        `new${baseName}` in metadata
          ? `new${baseName}`
          : `current${baseName}` in metadata
            ? `current${baseName}`
            : null;
      if (newKey && !consumed.has(newKey)) {
        changes.push({
          field: baseName.charAt(0).toLowerCase() + baseName.slice(1),
          before: metadata[key],
          after: metadata[newKey],
        });
        consumed.add(key);
        consumed.add(newKey);
      }
    }
  }

  // 3. Remaining keys become clean key-value detail rows (skip internal IDs / Buffers / empty noise)
  for (const [key, value] of Object.entries(metadata)) {
    if (consumed.has(key)) continue;
    if (HIDDEN_BUSINESS_KEYS.has(key)) continue;
    if (isEmptyNoise(value)) continue;

    // Resolve actor reference IDs (e.g. reviewedBy: "6b04...") to the actor's readable name when it matches
    if (ACTOR_ID_KEYS.has(key) && isObjectIdString(value)) {
      if (actor && actor.id === value && actor.name) {
        details.push({
          key,
          value: actor.email ? `${actor.name} (${actor.email})` : actor.name,
        });
      }
      continue;
    }

    // Hide raw standalone 24-hex MongoDB ObjectIds from business view (still visible in Raw JSON)
    if (isObjectIdString(value)) continue;

    details.push({ key, value });
  }

  return { changes, details };
}

function CopyButton({
  value,
  label,
  toastMessage,
  variant = "ghost",
  showLabel = false,
}: {
  value: string;
  label: string;
  toastMessage: string;
  variant?: "ghost" | "outline";
  showLabel?: boolean;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast.success(toastMessage);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Failed to copy to clipboard");
    }
  };

  return (
    <Button
      type="button"
      variant={variant}
      size="sm"
      onClick={handleCopy}
      aria-label={label}
      title={label}
      className={
        showLabel
          ? "h-7 px-2.5 text-xs gap-1.5 cursor-pointer text-muted-foreground hover:text-foreground"
          : "h-6 w-6 p-0 cursor-pointer text-muted-foreground hover:text-foreground shrink-0"
      }
    >
      {copied ? (
        <>
          <Check className="h-3.5 w-3.5 text-emerald-500" />
          {showLabel && <span>Copied</span>}
        </>
      ) : (
        <>
          <Copy className="h-3.5 w-3.5" />
          {showLabel && <span>{label}</span>}
        </>
      )}
    </Button>
  );
}

export function AuditLogDetailsDialog({
  auditLog,
  isOpen,
  onClose,
  branchName,
}: AuditLogDetailsDialogProps) {
  if (!auditLog) return null;

  const metadataObj =
    auditLog.metadata && typeof auditLog.metadata === "object"
      ? auditLog.metadata
      : null;
  const metadataKeys = metadataObj ? Object.keys(metadataObj) : [];
  const hasMetadata = metadataKeys.length > 0;
  const formattedMetadata = hasMetadata
    ? JSON.stringify(metadataObj, null, 2)
    : "";

  const { changes, details } = hasMetadata
    ? extractAuditMetadata(metadataObj!, auditLog.actor)
    : { changes: [], details: [] };

  const actorName = auditLog.actor?.name || "System";
  const actionVariant = getActionVariant(auditLog.action);
  const actionLabel = formatActionLabel(auditLog.action);
  const readableDevice = auditLog.userAgent
    ? parseUserAgent(auditLog.userAgent)
    : null;

  const hasContextDetails = Boolean(
    branchName ||
    auditLog.branchId ||
    auditLog.actorType ||
    auditLog.source ||
    auditLog.ipAddress ||
    readableDevice,
  );

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      title="Audit Log Details"
      maxWidth="3xl"
    >
      <div className="space-y-5 pt-1 text-sm">
        {/* Plain-English Summary ("What happened?") */}
        <div className="rounded-xl border border-border/80 bg-muted/30 p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={actionVariant} className="text-xs font-semibold">
                {actionLabel}
              </Badge>
              <Badge
                variant="outline"
                className="text-xs bg-card border-border/80"
              >
                {auditLog.entityType}
              </Badge>
            </div>
            <span
              suppressHydrationWarning
              className="text-xs text-muted-foreground flex items-center gap-1.5"
            >
              <Clock className="h-3.5 w-3.5 text-primary shrink-0" />
              {formatDateTime(auditLog.createdAt)}
            </span>
          </div>

          <p className="text-sm font-medium text-foreground leading-relaxed wrap-break-word">
            {auditLog.description ||
              `${actorName} performed "${actionLabel}" on ${auditLog.entityType}.`}
          </p>
        </div>

        {/* Who / Where / Device Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Performed By */}
          <div className="rounded-xl border border-border/70 bg-card p-4 space-y-2.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <User className="h-3.5 w-3.5 text-primary" /> Who Performed This
            </span>
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 text-primary text-sm font-semibold shrink-0">
                {actorName.charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <p className="font-semibold text-foreground wrap-break-word">
                    {actorName}
                  </p>
                  {auditLog.actorType && (
                    <Badge variant="muted" className="text-[10px] capitalize">
                      {auditLog.actorType}
                    </Badge>
                  )}
                </div>
                {auditLog.actor?.email ? (
                  <p className="text-xs text-muted-foreground break-all">
                    {auditLog.actor.email}
                  </p>
                ) : (
                  <p className="text-xs text-muted-foreground italic">
                    Automated or system action
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Where & From */}
          <div className="rounded-xl border border-border/70 bg-card p-4 space-y-2.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <Layers className="h-3.5 w-3.5 text-primary" /> Location & Device
            </span>
            {hasContextDetails ? (
              <div className="space-y-1.5 text-xs">
                {(branchName || auditLog.branchId) && (
                  <div className="flex items-center gap-2 text-foreground">
                    <Building2 className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                    <span className="truncate font-medium">
                      {branchName || auditLog.branchId}
                    </span>
                  </div>
                )}
                {auditLog.source && (
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <span>Via</span>
                    <span className="font-medium text-foreground capitalize">
                      {humanizeKey(auditLog.source)}
                    </span>
                  </div>
                )}
                {readableDevice && (
                  <div
                    className="flex items-center gap-2 text-foreground"
                    title={auditLog.userAgent || undefined}
                  >
                    <Monitor className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                    <span>{readableDevice}</span>
                  </div>
                )}
                {auditLog.ipAddress && (
                  <div className="flex items-center gap-2 text-foreground">
                    <Globe className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                    <span
                      className="font-mono text-[11px]"
                      title={auditLog.ipAddress}
                    >
                      {formatIpAddress(auditLog.ipAddress)}
                    </span>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground italic">
                No branch or device context recorded for this event.
              </p>
            )}
          </div>
        </div>

        {/* Changes Made (Before -> After) */}
        {changes.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <ArrowRight className="h-3.5 w-3.5 text-primary" /> What Changed
              </label>
              <Badge variant="muted" className="text-[10px] font-mono">
                {changes.length} {changes.length === 1 ? "field" : "fields"}
              </Badge>
            </div>
            <div className="rounded-xl border border-border/80 overflow-hidden bg-card">
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-muted/40 border-b border-border/70 text-muted-foreground">
                    <tr>
                      <th className="text-left font-semibold px-3.5 py-2.5">
                        Field
                      </th>
                      <th className="text-left font-semibold px-3.5 py-2.5">
                        Before
                      </th>
                      <th className="text-left font-semibold px-3.5 py-2.5">
                        After
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {changes.map((change) => (
                      <tr key={change.field}>
                        <td className="px-3.5 py-2.5 font-medium text-foreground whitespace-nowrap">
                          {humanizeKey(change.field)}
                        </td>
                        <td className="px-3.5 py-2.5 text-muted-foreground line-through decoration-destructive/50 wrap-break-word">
                          {formatReadableValue(change.before, change.field)}
                        </td>
                        <td className="px-3.5 py-2.5 font-semibold text-emerald-700 dark:text-emerald-400 wrap-break-word">
                          {formatReadableValue(change.after, change.field)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Human-Readable Additional Details */}
        {details.length > 0 && (
          <div className="space-y-2">
            <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <FileText className="h-3.5 w-3.5 text-primary" /> Recorded Details
            </label>
            <div className="rounded-xl border border-border/80 bg-card divide-y divide-border/60">
              {details.map(({ key, value }) => (
                <div
                  key={key}
                  className="grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-4 px-3.5 py-2.5 text-xs"
                >
                  <span className="font-medium text-muted-foreground">
                    {humanizeKey(key)}
                  </span>
                  <div className="sm:col-span-2 text-foreground wrap-break-word">
                    {renderStructuredValue(value, key)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Technical Reference & Raw Data */}
        <div className="rounded-xl border border-border/70 bg-muted/20 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <Terminal className="h-3.5 w-3.5 text-primary" /> Technical
              Reference
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <div className="sm:col-span-2 rounded-lg bg-background/60 border border-border/50 px-3 py-2 flex items-center justify-between gap-3">
              <div className="min-w-0 space-y-0.5">
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Action Code
                </span>
                <code className="block font-mono text-[11px] text-foreground break-all">
                  {auditLog.action}
                </code>
              </div>
              <CopyButton
                value={auditLog.action}
                label="Copy Action Code"
                toastMessage="Action code copied"
              />
            </div>

            <div className="rounded-lg bg-background/60 border border-border/50 px-3 py-2 flex items-center justify-between gap-2 min-w-0">
              <div className="min-w-0 space-y-0.5">
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Log ID
                </span>
                <code
                  className="block font-mono text-[11px] text-foreground truncate"
                  title={auditLog.id}
                >
                  {auditLog.id}
                </code>
              </div>
              <CopyButton
                value={auditLog.id}
                label="Copy Log ID"
                toastMessage="Audit log ID copied"
              />
            </div>

            {auditLog.entityId && (
              <div className="rounded-lg bg-background/60 border border-border/50 px-3 py-2 flex items-center justify-between gap-2 min-w-0">
                <div className="min-w-0 space-y-0.5">
                  <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Entity ID
                  </span>
                  <code
                    className="block font-mono text-[11px] text-foreground truncate"
                    title={auditLog.entityId}
                  >
                    {auditLog.entityId}
                  </code>
                </div>
                <CopyButton
                  value={auditLog.entityId}
                  label="Copy Entity ID"
                  toastMessage="Entity ID copied"
                />
              </div>
            )}

            {auditLog.actor?.id && (
              <div className="rounded-lg bg-background/60 border border-border/50 px-3 py-2 flex items-center justify-between gap-2 min-w-0">
                <div className="min-w-0 space-y-0.5">
                  <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Actor ID
                  </span>
                  <code
                    className="block font-mono text-[11px] text-foreground truncate"
                    title={auditLog.actor.id}
                  >
                    {auditLog.actor.id}
                  </code>
                </div>
                <CopyButton
                  value={auditLog.actor.id}
                  label="Copy Actor ID"
                  toastMessage="Actor ID copied"
                />
              </div>
            )}
          </div>

          {hasMetadata && (
            <div className="space-y-1.5 pt-2 border-t border-border/50">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-muted-foreground flex items-center gap-1.5">
                  <Braces className="h-3.5 w-3.5" /> Raw Metadata (JSON)
                </span>
                <CopyButton
                  value={formattedMetadata}
                  label="Copy JSON"
                  toastMessage="Metadata copied to clipboard"
                  variant="outline"
                  showLabel
                />
              </div>
              <pre className="p-3 bg-muted/40 dark:bg-slate-950/80 text-foreground dark:text-slate-100 rounded-lg text-[11px] font-mono overflow-auto max-h-56 border border-border/70 leading-relaxed whitespace-pre-wrap wrap-break-word">
                {formattedMetadata}
              </pre>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 pt-2 border-t border-border/60">
          <p className="text-[11px] font-mono text-muted-foreground truncate">
            {auditLog.organizationId ? `Org: ${auditLog.organizationId}` : ""}
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={onClose}
            className="cursor-pointer px-4"
          >
            Close
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
