"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import type { SiteConfig, Route } from "@/lib/site-config";

/* ---------------------------------------------------------------------------
   Mashup Maker chrome — deep pine green header and footer on the cream page.
   The header keeps one short row: brand, nav links, primary action on the
   right; on a phone the links fold into a drawer.
--------------------------------------------------------------------------- */

type NavLike = { label: string; href: string };

export function SiteHeader({
  config,
  route,
}: {
  config: SiteConfig;
  route: Route;
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const currentPath = pathname ?? route.canonical ?? route.path;

  return (
    <header className="site-header">
      <div className="mx-auto flex w-full max-w-[1120px] items-center justify-between gap-6 px-6 py-4">
        <Link href="/" aria-label="Mashup Maker — home" className="flex items-center gap-3 no-underline">
          {config.brandLogo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={config.brandLogo} alt="" width={28} height={28} />
          ) : (
            <svg aria-hidden="true" width={28} height={28} viewBox="0 0 28 28"><circle cx="10" cy="14" r="7" fill="none" stroke="var(--amber)" strokeWidth="2" /><circle cx="19" cy="14" r="7" fill="none" stroke="currentColor" strokeWidth="2" /></svg>
          )}
          <span className="font-heading text-lg font-bold">Mashup Maker</span>
        </Link>

        <nav aria-label="Site" className="hidden items-center gap-8 md:flex">
          {(config.nav as NavLike[]).map((item) => {
            const active = currentPath === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className="text-[17px] no-underline hover:underline"
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-4">
          <Link href="/" className="btn btn-primary hidden no-underline md:inline-flex">
            Mix two songs
          </Link>
          <button
            type="button"
            className="inline-flex min-h-[48px] items-center gap-2 rounded-[10px] border-2 border-[var(--text-on-pine-muted)] bg-transparent px-4 text-[17px] font-bold md:hidden"
            aria-expanded={open}
            aria-controls="mobile-nav"
            onClick={() => setOpen(!open)}
          >
            Menu
          </button>
        </div>
      </div>

      {open ? (
        <nav id="mobile-nav" aria-label="Site menu" className="border-t-2 border-[var(--pine-soft)] px-6 pb-6 md:hidden">
          <ul className="flex flex-col gap-2 pt-4">
            {(config.nav as NavLike[]).map((item) => (
              <li key={item.href}>
                <Link href={item.href} className="block min-h-[48px] text-[18px] leading-[48px] no-underline">
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
    </header>
  );
}

export function SiteFooter({ config }: { config: SiteConfig }) {
  return (
    <footer className="site-footer">
      <div className="mx-auto grid w-full max-w-[1120px] gap-10 px-6 py-14 sm:grid-cols-2 lg:grid-cols-4">
        {(config.footerGroups as { title: string; links: NavLike[] }[]).map((group) => (
          <div key={group.title}>
            <h2 className="mb-4 font-heading text-[17px] text-[var(--text-on-pine)]">{group.title}</h2>
            <ul className="flex flex-col gap-3">
              {group.links.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className="text-[15px] no-underline hover:underline">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="mx-auto w-full max-w-[1120px] px-6 pb-12">
        <p className="max-w-[80ch] text-[13px] leading-relaxed text-[var(--text-on-pine-muted)]">{config.footerNote}</p>
      </div>
    </footer>
  );
}
