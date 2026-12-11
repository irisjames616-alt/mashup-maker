"use client";

// The site's shared chrome: the header (brand, nav, phone menu) and the
// footer (link groups, smallprint). Every page renders both. All words come
// from lib/ui-strings.ts via the `strings` prop; the layout comes from the
// site's config (nav, footerGroups, footerNote).

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { track } from "../../lib/track";
import type { SiteConfig } from "../../lib/site-config";
import type { UiStrings } from "../../lib/ui-strings";

function normalize(path: string): string {
  const trimmed = path.replace(/\/+$/, "");
  return trimmed === "" ? "/" : trimmed;
}

export function SiteHeader({
  config,
  strings: t,
  currentPath,
}: {
  config: SiteConfig;
  strings: UiStrings;
  currentPath?: string;
}) {
  const hookPath = usePathname();
  const pathname = currentPath ?? hookPath ?? "/";
  const [open, setOpen] = useState(false);

  useEffect(() => setOpen(false), [pathname]);

  // A page_view is reported when the page is shown, never on load of anything
  // else. The visit's first page view of a tab carries entrance (plus the
  // referrer host and utm_source), like the measurement kit's own pageView:
  // the kit drops its duplicate when this report lands within its window, so
  // the visit's entrance must be on this one or it is never recorded.
  useEffect(() => {
    const w = window as any;
    const first = !(w.__mmPageViews > 0);
    w.__mmPageViews = (w.__mmPageViews || 0) + 1;
    const props: Record<string, unknown> = {};
    if (first) {
      let host = "";
      try {
        host = document.referrer ? new URL(document.referrer).hostname : "";
      } catch {
        host = "";
      }
      const navigation = w.performance?.getEntriesByType?.("navigation")?.[0] as { type?: string } | undefined;
      if (host !== window.location.hostname && navigation?.type !== "reload") {
        props.entrance = true;
        if (host) props.referrer = host;
        const utm = new URLSearchParams(window.location.search).get("utm_source");
        if (utm && /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/.test(utm)) props.utm_source = utm.toLowerCase();
      }
    }
    track("page_view", props);
  }, [pathname]);

  return (
    <header className="mm-header">
      <a className="mm-skip" href="#main">
        {t.skipToContent}
      </a>
      <div className="container mm-header-row">
        <Link href="/" className="mm-brand" aria-label={config.brandName}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={config.brandLogo ?? "/brand/logo.svg"} alt="" width={30} height={30} />
          <span className="mm-brand-name">{config.brandName}</span>
        </Link>
        <nav className="mm-nav" aria-label={config.brandName}>
          {config.nav.map((item) => {
            const current = normalize(pathname) === normalize(item.href);
            return (
              <Link key={item.href} href={item.href} aria-current={current ? "page" : undefined}>
                {item.label}
              </Link>
            );
          })}
        </nav>
        <a className="mm-header-cta" href="/contact/">
          {t.contactLink}
        </a>
        <button
          type="button"
          className="mm-menu-btn"
          aria-expanded={open}
          aria-label={open ? t.menuClose : t.menuOpen}
          onClick={() => setOpen((v) => !v)}
        >
          <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
          </svg>
        </button>
      </div>
      {open && (
        <nav className="mm-mobile-nav" aria-label={config.brandName}>
          {config.nav.map((item) => {
            const current = normalize(pathname) === normalize(item.href);
            return (
              <Link key={item.href} href={item.href} aria-current={current ? "page" : undefined}>
                {item.label}
              </Link>
            );
          })}
          <Link href="/contact/">{t.contactLink}</Link>
        </nav>
      )}
    </header>
  );
}

export function SiteFooter({ config, strings: t }: { config: SiteConfig; strings: UiStrings }) {
  return (
    <footer className="mm-footer">
      <div className="container mm-footer-grid">
        <div className="mm-footer-brand">
          <Link href="/" className="mm-brand">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={config.brandLogo ?? "/brand/logo.svg"} alt="" width={26} height={26} />
            <span className="mm-brand-name">{config.brandName}</span>
          </Link>
          <p className="mm-footer-tagline">{t.brandTagline}</p>
        </div>
        {(config.footerGroups ?? []).map((group) => (
          <nav className="mm-footer-col" key={group.title} aria-label={group.title}>
            <p className="mm-footer-title">{group.title}</p>
            <ul>
              {group.links.map((link) => (
                <li key={link.href}>
                  <Link href={link.href}>{link.label}</Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="container mm-footer-small">
        <p>{t.footerMadeWith}</p>
        {config.footerNote && <p>{config.footerNote}</p>}
      </div>
    </footer>
  );
}
