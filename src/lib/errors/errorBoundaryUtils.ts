export type ErrorCategory =
  | "chunk_load"
  | "network"
  | "auth"
  | "permission"
  | "not_found"
  | "runtime";

export interface ErrorReportContext {
  errorId?: string;
  boundaryName?: string;
  pathname?: string;
  branchId?: string | null;
  userId?: string | null;
  digest?: string;
  source?: "react-boundary" | "window-error" | "unhandled-rejection";
}

export interface DiagnosticPayload {
  errorId: string;
  category: ErrorCategory;
  message: string;
  digest?: string;
  boundaryName?: string;
  pathname?: string;
  branchId?: string | null;
  timestamp: string;
  userAgent?: string;
}

/**
 * Generates a short, human-readable incident ID for support correlation.
 */
export function generateErrorId(): string {
  const timePart = Date.now().toString(36).toUpperCase();
  const randomPart = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `ERR-${timePart}-${randomPart}`;
}

/**
 * Detects Next.js / Webpack / Vite dynamic chunk failures caused by stale client tabs
 * after a new deployment.
 */
export function isChunkLoadError(error: unknown): boolean {
  if (!error) return false;
  const name = error instanceof Error ? error.name : "";
  const message =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : "";

  return (
    name === "ChunkLoadError" ||
    /loading chunk [\d\w-]+ failed/i.test(message) ||
    /loading css chunk [\d\w-]+ failed/i.test(message) ||
    /failed to fetch dynamically imported module/i.test(message) ||
    /importing a module script failed/i.test(message)
  );
}

/**
 * Classifies an arbitrary thrown value into a UI-actionable error category.
 */
export function classifyError(error: unknown): ErrorCategory {
  if (isChunkLoadError(error)) {
    return "chunk_load";
  }

  const message =
    error instanceof Error
      ? error.message.toLowerCase()
      : typeof error === "string"
        ? error.toLowerCase()
        : "";

  const status =
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    typeof (error as { status: unknown }).status === "number"
      ? (error as { status: number }).status
      : typeof error === "object" &&
          error !== null &&
          "response" in error &&
          typeof (error as { response?: { status?: unknown } }).response?.status === "number"
        ? (error as { response: { status: number } }).response.status
        : null;

  if (status === 401 || message.includes("status code 401") || message.includes("unauthorized")) {
    return "auth";
  }
  if (status === 403 || message.includes("status code 403") || message.includes("forbidden")) {
    return "permission";
  }
  if (status === 404 || message.includes("status code 404") || message.includes("not found")) {
    return "not_found";
  }
  if (
    message.includes("network error") ||
    message.includes("err_network") ||
    message.includes("failed to fetch") ||
    message.includes("networkerror")
  ) {
    return "network";
  }

  return "runtime";
}

/**
 * Returns a safe, user-facing description that avoids leaking internal stack traces
 * or sensitive backend details in production UI.
 */
export function getSafeDisplayMessage(
  error: unknown,
  category: ErrorCategory = classifyError(error),
): string {
  switch (category) {
    case "chunk_load":
      return "A newer version of the application was deployed. Please reload the page to load the latest assets.";
    case "network":
      return "We could not reach the server. Please check your internet connection and try again.";
    case "auth":
      return "Your session appears to have expired. Please sign in again to continue.";
    case "permission":
      return "You do not have sufficient permissions to complete this operation.";
    case "not_found":
      return "The requested record or resource could not be found.";
    case "runtime":
    default: {
      if (process.env.NODE_ENV !== "production" && error instanceof Error && error.message) {
        return error.message;
      }
      return "An unexpected error occurred while rendering this view. Our team can use the reference ID below to investigate.";
    }
  }
}

/**
 * Validates that a navigation path is strictly an internal relative route
 * to prevent open-redirect vulnerabilities.
 */
export function isSafeInternalPath(path: string | null | undefined): path is string {
  if (!path) return false;
  const trimmed = path.trim();
  return (
    trimmed.startsWith("/") &&
    !trimmed.startsWith("//") &&
    !trimmed.startsWith("/\\")
  );
}

/**
 * Builds a structured diagnostic snapshot suitable for support tickets or clipboard copy.
 */
export function buildErrorDiagnosticPayload(
  error: unknown,
  errorId: string,
  context: ErrorReportContext = {},
): DiagnosticPayload {
  const category = classifyError(error);
  const rawMessage =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : "Unknown error";

  return {
    errorId,
    category,
    message: rawMessage.slice(0, 500),
    digest: context.digest,
    boundaryName: context.boundaryName,
    pathname:
      context.pathname ??
      (typeof window !== "undefined" ? window.location.pathname : undefined),
    branchId: context.branchId,
    timestamp: new Date().toISOString(),
    userAgent:
      typeof navigator !== "undefined" ? navigator.userAgent : undefined,
  };
}

/**
 * Central error reporting hook. Logs structured diagnostics and dispatches a custom
 * browser event so external telemetry (Sentry, Datadog, OpenTelemetry) can subscribe
 * without coupling UI boundaries to a specific vendor SDK.
 */
export function reportBoundaryError(
  error: unknown,
  context: ErrorReportContext = {},
): string {
  const errorId = context.errorId ?? generateErrorId();
  const payload = buildErrorDiagnosticPayload(error, errorId, context);

  console.error(`[ERP ErrorBoundary:${context.boundaryName ?? "Global"}]`, {
    ...payload,
    userId: context.userId ?? undefined,
    error,
  });

  if (typeof window !== "undefined") {
    try {
      window.dispatchEvent(
        new CustomEvent("erp:boundary-error", {
          detail: {
            ...payload,
            source: context.source ?? "react-boundary",
          },
        }),
      );
    } catch {
      // Ignore CustomEvent failures in constrained environments
    }
  }

  return errorId;
}
