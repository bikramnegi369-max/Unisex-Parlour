"use client";

import React, { useSyncExternalStore } from "react";
import { RefreshCw, Wifi, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";

export interface NetworkGuardProps {
  children?: React.ReactNode;
  /**
   * When true, blocks interaction with children while offline (ideal for POS checkout/payments).
   * When false (default), renders a non-intrusive bottom status banner without unmounting children.
   */
  blockWhenOffline?: boolean;
}

type NetworkSnapshot = {
  isOnline: boolean;
  showReconnected: boolean;
};

const SERVER_SNAPSHOT: NetworkSnapshot = {
  isOnline: true,
  showReconnected: false,
};

let clientSnapshot: NetworkSnapshot = SERVER_SNAPSHOT;
let wasOffline = false;
let reconnectedTimer: ReturnType<typeof setTimeout> | null = null;
let listenersBound = false;
const listeners = new Set<() => void>();

function emitChange() {
  for (const listener of listeners) {
    listener();
  }
}

function updateSnapshot(next: NetworkSnapshot) {
  if (
    clientSnapshot.isOnline === next.isOnline &&
    clientSnapshot.showReconnected === next.showReconnected
  ) {
    return;
  }
  clientSnapshot = next;
  emitChange();
}

function syncFromNavigator() {
  if (typeof navigator === "undefined") return;
  const online = navigator.onLine;
  if (!online) {
    wasOffline = true;
    if (reconnectedTimer) {
      clearTimeout(reconnectedTimer);
      reconnectedTimer = null;
    }
    updateSnapshot({ isOnline: false, showReconnected: false });
  } else if (wasOffline) {
    wasOffline = false;
    updateSnapshot({ isOnline: true, showReconnected: true });
    if (reconnectedTimer) clearTimeout(reconnectedTimer);
    reconnectedTimer = setTimeout(() => {
      updateSnapshot({ isOnline: true, showReconnected: false });
    }, 3500);
  } else {
    updateSnapshot({ isOnline: true, showReconnected: false });
  }
}

function handleOnlineEvent() {
  if (wasOffline) {
    wasOffline = false;
    updateSnapshot({ isOnline: true, showReconnected: true });
    if (reconnectedTimer) clearTimeout(reconnectedTimer);
    reconnectedTimer = setTimeout(() => {
      updateSnapshot({ isOnline: true, showReconnected: false });
    }, 3500);
  } else {
    updateSnapshot({ isOnline: true, showReconnected: false });
  }
}

function handleOfflineEvent() {
  wasOffline = true;
  if (reconnectedTimer) {
    clearTimeout(reconnectedTimer);
    reconnectedTimer = null;
  }
  updateSnapshot({ isOnline: false, showReconnected: false });
}

function subscribe(listener: () => void) {
  listeners.add(listener);

  if (typeof window !== "undefined" && !listenersBound) {
    listenersBound = true;
    window.addEventListener("online", handleOnlineEvent);
    window.addEventListener("offline", handleOfflineEvent);
    syncFromNavigator();
  }

  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && typeof window !== "undefined" && listenersBound) {
      listenersBound = false;
      window.removeEventListener("online", handleOnlineEvent);
      window.removeEventListener("offline", handleOfflineEvent);
      if (reconnectedTimer) {
        clearTimeout(reconnectedTimer);
        reconnectedTimer = null;
      }
      wasOffline = false;
      clientSnapshot = SERVER_SNAPSHOT;
    }
  };
}

function getClientSnapshot(): NetworkSnapshot {
  if (
    typeof navigator !== "undefined" &&
    navigator.onLine === false &&
    clientSnapshot.isOnline
  ) {
    wasOffline = true;
    clientSnapshot = { isOnline: false, showReconnected: false };
  }
  return clientSnapshot;
}

function getServerSnapshot(): NetworkSnapshot {
  return SERVER_SNAPSHOT;
}

/**
 * Connectivity guard that monitors browser online/offline transitions.
 * Uses useSyncExternalStore with a stable server snapshot so SSR and client
 * hydration always match without hydration mismatches.
 */
export default function NetworkGuard({
  children,
  blockWhenOffline = false,
}: NetworkGuardProps) {
  const { isOnline, showReconnected } = useSyncExternalStore(
    subscribe,
    getClientSnapshot,
    getServerSnapshot,
  );

  if (blockWhenOffline && !isOnline) {
    return (
      <div
        role="alert"
        aria-live="assertive"
        className="flex min-h-[45vh] items-center justify-center px-4"
      >
        <div className="max-w-md w-full rounded-2xl border border-border bg-card p-6 text-center shadow-sm">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
            <WifiOff className="h-6 w-6" />
          </div>
          <h2 className="text-base font-bold text-foreground">
            You are currently offline
          </h2>
          <p className="mt-1.5 text-xs text-muted-foreground leading-relaxed">
            This action requires an active network connection so billing and
            inventory remain consistent. Waiting for connection to resume...
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={syncFromNavigator}
            className="mt-5 cursor-pointer gap-2"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Check Connection
          </Button>
        </div>
      </div>
    );
  }

  return (
    <>
      {!isOnline && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-full border border-destructive/30 bg-destructive px-4 py-2 text-xs font-semibold text-white shadow-lg"
        >
          <WifiOff className="h-3.5 w-3.5 shrink-0" />
          <span>Offline — changes may not save until reconnected</span>
        </div>
      )}
      {isOnline && showReconnected && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-lg"
        >
          <Wifi className="h-3.5 w-3.5 shrink-0" />
          <span>Connection restored</span>
        </div>
      )}
      {children}
    </>
  );
}
