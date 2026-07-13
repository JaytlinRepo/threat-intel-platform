"use client";

/**
 * Lookup product-analytics client — session duration, page views, clicks, sign-out.
 */

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import type { LookupAnalyticsClientEvent, LookupAnalyticsKind } from "@/lib/ide/product-analytics";

const STORAGE_KEY = "lookup_analytics_session_id";
const FLUSH_MS = 5_000;
const HEARTBEAT_MS = 30_000;
const ENDPOINT = "/api/lookup/analytics";

function getOrCreateClientSessionId(): string {
  try {
    const existing = window.sessionStorage.getItem(STORAGE_KEY);
    if (existing) return existing;
    const id =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `las_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    window.sessionStorage.setItem(STORAGE_KEY, id);
    return id;
  } catch {
    return `las_${Date.now()}`;
  }
}

function queueKey(sessionId: string): string {
  return `lookup_analytics_queue:${sessionId}`;
}

function readQueue(sessionId: string): LookupAnalyticsClientEvent[] {
  try {
    const raw = window.sessionStorage.getItem(queueKey(sessionId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as LookupAnalyticsClientEvent[]) : [];
  } catch {
    return [];
  }
}

function writeQueue(sessionId: string, events: LookupAnalyticsClientEvent[]): void {
  try {
    window.sessionStorage.setItem(queueKey(sessionId), JSON.stringify(events.slice(-80)));
  } catch {
    // ignore quota errors
  }
}

function enqueue(sessionId: string, event: LookupAnalyticsClientEvent): void {
  const next = [...readQueue(sessionId), { ...event, at: event.at ?? new Date().toISOString() }];
  writeQueue(sessionId, next);
}

async function flushQueue(sessionId: string, options?: { keepalive?: boolean }): Promise<void> {
  const events = readQueue(sessionId);
  if (events.length === 0) return;
  writeQueue(sessionId, []);

  const body = JSON.stringify({ clientSessionId: sessionId, events });
  try {
    if (options?.keepalive && typeof navigator !== "undefined" && "sendBeacon" in navigator) {
      const blob = new Blob([body], { type: "application/json" });
      const ok = navigator.sendBeacon(ENDPOINT, blob);
      if (ok) return;
    }
    await fetch(ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
      credentials: "same-origin",
      keepalive: options?.keepalive === true,
    });
  } catch {
    writeQueue(sessionId, [...events, ...readQueue(sessionId)]);
  }
}

function clickTargetLabel(element: Element): string | null {
  const analyticsId = element.getAttribute("data-analytics");
  if (analyticsId?.trim()) return analyticsId.trim();

  const aria = element.getAttribute("aria-label")?.trim();
  if (aria) return aria.slice(0, 120);

  const tag = element.tagName.toLowerCase();
  const text = (element.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
  if (text) return `${tag}:${text}`;
  return tag;
}

function isTrackableClickTarget(element: Element | null): element is Element {
  if (!element || !(element instanceof Element)) return false;
  if (element.closest("input, textarea, select, [contenteditable='true']")) return false;
  return Boolean(
    element.closest("a, button, [role='button'], [data-analytics], summary")
  );
}

export function trackLookupAnalytics(
  kind: LookupAnalyticsKind,
  detail?: { path?: string; target?: string; metadata?: Record<string, unknown> }
): void {
  if (typeof window === "undefined") return;
  const sessionId = getOrCreateClientSessionId();
  enqueue(sessionId, {
    kind,
    path: detail?.path ?? window.location.pathname,
    target: detail?.target,
    metadata: detail?.metadata,
  });
  if (kind === "sign_out" || kind === "session_end") {
    void flushQueue(sessionId, { keepalive: true });
  }
}

/** Call before next-auth signOut so duration ends cleanly. */
export function trackLookupSignOut(): void {
  trackLookupAnalytics("sign_out");
}

export function LookupAnalyticsProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const sessionIdRef = useRef<string>("");
  const startedRef = useRef(false);

  useEffect(() => {
    const sessionId = getOrCreateClientSessionId();
    sessionIdRef.current = sessionId;

    if (!startedRef.current) {
      startedRef.current = true;
      enqueue(sessionId, {
        kind: "session_start",
        path: window.location.pathname,
      });
      void flushQueue(sessionId);
    }

    const flushTimer = window.setInterval(() => {
      void flushQueue(sessionId);
    }, FLUSH_MS);

    const heartbeatTimer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      enqueue(sessionId, { kind: "heartbeat", path: window.location.pathname });
    }, HEARTBEAT_MS);

    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        enqueue(sessionId, { kind: "heartbeat", path: window.location.pathname });
        void flushQueue(sessionId, { keepalive: true });
      }
    };

    const onPageHide = () => {
      enqueue(sessionId, { kind: "session_end", path: window.location.pathname });
      void flushQueue(sessionId, { keepalive: true });
    };

    const onClick = (event: MouseEvent) => {
      const raw = event.target;
      if (!(raw instanceof Element)) return;
      const trackable = raw.closest("a, button, [role='button'], [data-analytics], summary");
      if (!isTrackableClickTarget(trackable)) return;
      const target = clickTargetLabel(trackable);
      if (!target) return;
      enqueue(sessionId, {
        kind: "click",
        path: window.location.pathname,
        target,
      });
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onPageHide);
    document.addEventListener("click", onClick, true);

    return () => {
      window.clearInterval(flushTimer);
      window.clearInterval(heartbeatTimer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onPageHide);
      document.removeEventListener("click", onClick, true);
      void flushQueue(sessionId, { keepalive: true });
    };
  }, []);

  useEffect(() => {
    if (!pathname) return;
    const sessionId = sessionIdRef.current || getOrCreateClientSessionId();
    sessionIdRef.current = sessionId;
    enqueue(sessionId, { kind: "page_view", path: pathname });
  }, [pathname]);

  return <>{children}</>;
}
