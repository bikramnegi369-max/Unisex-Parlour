"use client";

import { useEffect } from "react";

export interface UseUnsavedChangesGuardOptions {
  /** Whether there are unsaved changes that should trigger navigation protection. */
  when: boolean;
  /** Confirmation message shown on browser history back/forward navigation. */
  message?: string;
}

/**
 * Guards against accidental data loss when a form, POS basket, or settings editor has unsaved edits:
 * - Intercepts tab close / page reload via `beforeunload`
 * - Intercepts browser back/forward button via `popstate`
 */
export function useUnsavedChangesGuard({
  when,
  message = "You have unsaved changes. Are you sure you want to leave this page?",
}: UseUnsavedChangesGuardOptions) {
  useEffect(() => {
    if (!when || typeof window === "undefined") return;

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      // Required for cross-browser native confirmation prompt
      event.returnValue = message;
      return message;
    };

    const currentHref = window.location.href;
    // Push a sentinel state so Back button triggers popstate on the same URL first
    window.history.pushState({ __unsavedGuard: true }, "", currentHref);

    const handlePopState = () => {
      const confirmed = window.confirm(message);
      if (confirmed) {
        window.removeEventListener("popstate", handlePopState);
        window.history.back();
      } else {
        window.history.pushState({ __unsavedGuard: true }, "", currentHref);
      }
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    window.addEventListener("popstate", handlePopState);

    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      window.removeEventListener("popstate", handlePopState);
    };
  }, [when, message]);
}
