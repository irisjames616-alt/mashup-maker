"use client";

// The site's one event helper (owner-accounts.md "Events"): every report goes
// through track() at the moment it happens — never on page load, never
// batched. page_view fires when a page is shown; task_start, task_complete
// and export fire from the tool's own handlers.

export function track(name: string, props?: Record<string, unknown>): void {
  if (typeof window === "undefined") return;
  const payload = {
    name,
    path: window.location.pathname,
    props: props ?? {},
  };
  const body = JSON.stringify(payload);
  try {
    if (typeof navigator !== "undefined" && navigator.sendBeacon) {
      if (navigator.sendBeacon("/api/_site/events", new Blob([body], { type: "application/json" }))) return;
    }
  } catch {
    // fall through to fetch
  }
  void fetch("/api/_site/events", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
    keepalive: true,
  }).catch(() => {});
}
