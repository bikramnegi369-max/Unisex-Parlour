"use client";

import React, { useEffect, useId, useState } from "react";
import { AlertTriangle, Check, Copy, LogIn, RefreshCw } from "lucide-react";
import {
  buildErrorDiagnosticPayload,
  classifyError,
  getSafeDisplayMessage,
  reportBoundaryError,
} from "@/lib/errors/errorBoundaryUtils";

interface GlobalErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

/**
 * Root-level emergency error boundary for Next.js App Router.
 * Catches errors thrown inside app/layout.tsx or Providers itself.
 *
 * IMPORTANT:
 * - Must render its own <html> and <body> because it replaces RootLayout.
 * - Must NOT depend on Redux, React Query, or Auth context (which may have failed).
 */
export default function GlobalError({ error, reset }: GlobalErrorProps) {
  const reactId = useId();
  const errorId = error?.digest
    ? `ERR-${error.digest}`
    : `ERR-${reactId.replace(/[^a-zA-Z0-9]/g, "").toUpperCase() || "GLOBAL"}`;
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    // Preserve theme preference if possible without assuming DOM state
    try {
      const savedTheme = localStorage.getItem("theme");
      const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      if (savedTheme === "dark" || (!savedTheme && prefersDark)) {
        document.documentElement.classList.add("dark");
      }
    } catch {
      // Ignore storage access failures
    }

    reportBoundaryError(error, {
      errorId,
      boundaryName: "GlobalRootError",
      digest: error?.digest,
      source: "react-boundary",
    });
  }, [error, errorId]);

  const category = classifyError(error);
  const displayMessage = getSafeDisplayMessage(error, category);

  const handleCopyDetails = async () => {
    const payload = buildErrorDiagnosticPayload(error, errorId, {
      boundaryName: "GlobalRootError",
      digest: error?.digest,
    });
    try {
      await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <html lang="en" className="h-full antialiased">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "1.5rem",
          fontFamily:
            'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
          backgroundColor: "#f8fafc",
          color: "#0f172a",
        }}
      >
        <main
          role="alert"
          aria-live="assertive"
          style={{
            width: "100%",
            maxWidth: "34rem",
            borderRadius: "1rem",
            border: "1px solid #e2e8f0",
            backgroundColor: "#ffffff",
            padding: "2rem",
            boxShadow: "0 20px 45px -15px rgba(15, 23, 42, 0.14)",
            textAlign: "center",
          }}
        >
          <div
            style={{
              width: "3.5rem",
              height: "3.5rem",
              margin: "0 auto 1rem",
              borderRadius: "1rem",
              backgroundColor: "rgba(239, 68, 68, 0.1)",
              color: "#dc2626",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <AlertTriangle size={28} />
          </div>

          <p
            style={{
              margin: "0 0 0.5rem",
              fontSize: "0.75rem",
              fontWeight: 700,
              letterSpacing: "0.08em",
              textTransform: "uppercase",
              color: "#64748b",
            }}
          >
            Critical Application Error
          </p>

          <h1
            style={{
              margin: 0,
              fontSize: "1.5rem",
              fontWeight: 700,
              lineHeight: 1.25,
            }}
          >
            Unisex Parlour ERP encountered an unexpected issue
          </h1>

          <p
            style={{
              margin: "0.75rem auto 0",
              fontSize: "0.9375rem",
              lineHeight: 1.6,
              color: "#475569",
              maxWidth: "28rem",
            }}
          >
            {displayMessage}
          </p>

          <div
            style={{
              marginTop: "1.25rem",
              display: "inline-flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "center",
              gap: "0.5rem",
              padding: "0.5rem 0.75rem",
              borderRadius: "0.75rem",
              backgroundColor: "#f1f5f9",
              border: "1px solid #e2e8f0",
              fontSize: "0.75rem",
            }}
          >
            <span style={{ color: "#64748b" }}>Reference ID:</span>
            <code style={{ fontWeight: 700 }}>{errorId}</code>
            {error?.digest && (
              <span style={{ color: "#64748b" }}>({error.digest})</span>
            )}
            <button
              type="button"
              onClick={handleCopyDetails}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "0.25rem",
                border: "none",
                background: "transparent",
                color: "#4f46e5",
                fontWeight: 600,
                cursor: "pointer",
                padding: "0.125rem 0.375rem",
              }}
            >
              {copied ? <Check size={12} /> : <Copy size={12} />}
              {copied ? "Copied" : "Copy Details"}
            </button>
          </div>

          <div
            style={{
              marginTop: "1.5rem",
              display: "flex",
              flexWrap: "wrap",
              gap: "0.75rem",
              justifyContent: "center",
            }}
          >
            <button
              type="button"
              onClick={() => {
                if (typeof window !== "undefined") {
                  window.location.reload();
                } else {
                  reset();
                }
              }}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "0.5rem",
                height: "2.5rem",
                padding: "0 1.25rem",
                borderRadius: "0.5rem",
                border: "none",
                backgroundColor: "#4f46e5",
                color: "#ffffff",
                fontSize: "0.875rem",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              <RefreshCw size={16} />
              Reload Application
            </button>

            <button
              type="button"
              onClick={reset}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "0.5rem",
                height: "2.5rem",
                padding: "0 1rem",
                borderRadius: "0.5rem",
                border: "1px solid #cbd5e1",
                backgroundColor: "#ffffff",
                color: "#0f172a",
                fontSize: "0.875rem",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Try Recovery
            </button>

            <button
              type="button"
              onClick={() => window.location.assign("/login")}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "0.5rem",
                height: "2.5rem",
                padding: "0 1rem",
                borderRadius: "0.5rem",
                border: "1px solid transparent",
                backgroundColor: "transparent",
                color: "#475569",
                fontSize: "0.875rem",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              <LogIn size={16} />
              Sign In
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}
