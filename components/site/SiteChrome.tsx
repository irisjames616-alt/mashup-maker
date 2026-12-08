"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import type { SiteConfig } from "@/lib/site-config";
import { uiStringsFor } from "@/lib/ui-strings";

function BrandMark() {
  return (
    <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true">
      <rect x="1" y="1" width="24" height="24" rx="7" fill="#133a35" />
      <rect x="5.5" y="10" width="6" height="6" rx="1.5" fill="#8fd6c6" />
      <rect x="14.5" y="10" width="6" height="6" rx="1.5" fill="#f2a51d" />
      <rect x="11" y="5" width="4" height="16" rx="1.5" fill="#f8f4ec" opacity="0.85" />
    </svg>
  );
}

export function SiteHeader({ config, currentPath }: { config: SiteConfig; currentPath?: string }) {
  const t = uiStringsFor(config.language);
  const routedPath = usePathname();
  const pathname = currentPath ?? routedPath;
  const [open, setOpen] = useState(false);
  const nav = config.nav ?? [];
  return (
    <>
      <a className="mm-skip" href="#main">Skip to content</a>
      <header className="mm-header">
        <div className="mm-shell mm-header-inner">
          <Link href="/" className="mm-brand" aria-label={t.homeLink}>
            {config.brandLogo ? (
              <img className="brand-logo" src={config.brandLogo} alt="" width={26} height={26} />
            ) : (
              <BrandMark />
            )}
            {config.brandName}
          </Link>
        <nav className="mm-nav" aria-label="Main">
          {nav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={pathname === item.href || (item.href !== "/" && pathname.startsWith(item.href)) ? "page" : undefined}
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <button
          type="button"
          className="mm-menu-btn"
          aria-expanded={open}
          aria-controls="mm-mobile-nav"
          onClick={() => setOpen((v) => !v)}
        >
          {open ? t.closeMenu : t.openMenu}
        </button>
      </div>
      {open ? (
        <nav id="mm-mobile-nav" className="mm-shell mm-mobile-nav" aria-label="Main">
          {nav.map((item) => (
            <Link key={item.href} href={item.href} onClick={() => setOpen(false)}>
              {item.label}
            </Link>
          ))}
        </nav>
      ) : null}
    </header>
    </>
  );
}

export function SiteFooter({ config }: { config: SiteConfig }) {
  const t = uiStringsFor(config.language);
  const groups = config.footerGroups ?? [];
  return (
    <footer className="mm-footer">
      <div className="mm-shell">
        <div className="mm-footer-grid">
          <div className="mm-footer-brand">
            <span className="mm-brand">
              <BrandMark />
              {t.footerHeading}
            </span>
            <p className="mm-footer-note" style={{ marginTop: 12, borderTop: "none", paddingTop: 0 }}>
              {t.footerNote}
            </p>
          </div>
          {groups.map((group) => (
            <div key={group.title}>
              <h3>{group.title}</h3>
              <ul>
                {group.links.map((link) => (
                  <li key={link.href}>
                    <Link href={link.href}>{link.label}</Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <p className="mm-footer-note">© {new Date().getFullYear()} {config.brandName}</p>
      </div>
    </footer>
  );
}
