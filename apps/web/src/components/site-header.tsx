"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useAuth } from "./auth-provider";

const links = [
  { href: "/how-it-works", label: "How it works" },
  { href: "/explore", label: "Explore" },
  { href: "/directory", label: "Directory" },
  { href: "/guidelines", label: "Guidelines" },
];

export function SiteHeader() {
  const pathname = usePathname();
  const { user, loading, signOut } = useAuth();
  // Remember which page the menu was opened on, so navigating closes it.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const open = openOn === pathname;
  const account = loading ? [] : user
    ? [{ href: "/dashboard", label: "Dashboard" }, { href: "/settings", label: "Settings" }]
    : [{ href: "/sign-in", label: "Sign in" }, { href: "/sign-up", label: "Create account" }];
  const item = (l: { href: string; label: string }) => (
    <li key={l.href}>
      <Link href={l.href} onClick={() => setOpenOn(null)} aria-current={pathname === l.href ? "page" : undefined}
        className="block rounded-control px-3 py-2 font-medium hover:bg-indigo-soft aria-[current=page]:bg-indigo-soft aria-[current=page]:text-indigo">
        {l.label}
      </Link>
    </li>
  );
  return (
    <header className="border-b border-line bg-surface" onKeyDown={(e) => e.key === "Escape" && setOpenOn(null)}>
      <a href="#main" className="sr-only focus:not-sr-only focus:block focus:p-3">Skip to content</a>
      <nav aria-label="Main" className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-3">
        <Link href="/" className="font-display text-xl font-bold text-indigo">Ikole Life</Link>
        <button type="button" className="min-h-11 rounded-control border border-line px-4 font-semibold md:hidden"
          aria-expanded={open} aria-controls="menu" onClick={() => setOpenOn(open ? null : pathname)}>
          {open ? "Close" : "Menu"}
        </button>
        <div id="menu" className={`${open ? "block" : "hidden"} w-full md:flex md:w-auto md:items-center md:gap-4`}>
          <ul className="md:flex">{links.map(item)}</ul>
          <ul className="border-t border-line pt-2 md:flex md:border-0 md:pt-0">
            {account.map(item)}
            {user && (
              <li>
                <button type="button" className="block w-full rounded-control px-3 py-2 text-left font-medium hover:bg-indigo-soft"
                  onClick={() => { setError(false); signOut().catch(() => setError(true)); }}>
                  Sign out
                </button>
              </li>
            )}
          </ul>
        </div>
      </nav>
      {error && <p role="alert" className="px-4 pb-2 text-center text-danger">Sign-out failed. Check your connection and try again.</p>}
    </header>
  );
}
