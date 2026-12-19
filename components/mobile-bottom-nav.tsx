"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { GROUPS } from "@/components/sidebar";
import { Menu, Plus, Settings, X } from "lucide-react";

/**
 * Phone bottom nav: four thumb tabs (44px+ targets) and More, which opens every other page.
 * Steps aside on form routes (`/new`, `/edit`) so a form's sticky Save bar owns the bottom.
 */
const FORM_ROUTE = /\/(new|edit)$/;

export function MobileBottomNav() {
  const pathname = usePathname() ?? "/";
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  if (pathname.startsWith("/auth") || FORM_ROUTE.test(pathname)) return null;
  const seg = pathname === "/" ? "/" : "/" + pathname.split("/")[1];
  // Five thumb tabs: Dashboard, Transactions, the raised + for Quick add in the middle (the daily WhatsApp
  // note), Expenses, and More for every page that has no tab of its own.
  const all = GROUPS.flatMap((g) => g.items);
  const pick = (href: string) => all.find((i) => i.href === href)!;
  const tabs = [pick("/"), pick("/transactions"), pick("/add"), pick("/expenses")];
  const more = [
    ...all.filter((i) => !tabs.includes(i)),
    { href: "/settings", label: "Settings", hint: "Account", icon: Settings }
  ];
  const moreOn = more.some((i) => i.href === seg);

  return (
    <>
      {open && (
        <div className="fixed inset-0 z-30 bg-black/50 lg:hidden" onClick={() => setOpen(false)} aria-hidden="true" />
      )}
      <nav
        aria-label="Main"
        className="lg:hidden fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 backdrop-blur pb-[env(safe-area-inset-bottom)]"
      >
        {open && (
          <ul
            id="more-pages"
            className="grid max-h-[65vh] grid-cols-3 gap-1.5 overflow-y-auto border-b border-border p-3"
          >
            {more.map((t) => {
              const Icon = t.icon;
              const on = seg === t.href;
              return (
                <li key={t.href}>
                  <Link
                    href={t.href}
                    prefetch={false}
                    onClick={() => setOpen(false)}
                    aria-current={on ? "page" : undefined}
                    className={cn(
                      "flex min-h-[64px] flex-col items-center justify-center gap-1.5 rounded-[12px] border border-border bg-card text-[12.5px] font-medium",
                      on ? "text-[hsl(var(--primary-dark))]" : "text-foreground"
                    )}
                  >
                    <Icon className="h-5 w-5" />
                    {t.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        <ul className="flex">
          {tabs.map((t) => {
            const Icon = t.icon;
            const on = seg === t.href;
            if (t.href === "/add")
              return (
                <li key={t.href} className="flex flex-1 justify-center">
                  <Link
                    href="/add"
                    prefetch={false}
                    aria-current={on ? "page" : undefined}
                    aria-label="Quick add"
                    className="flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-[hsl(var(--primary-dark))]"
                  >
                    <span className="-mt-3 grid h-11 w-11 place-items-center rounded-[14px] bg-[hsl(var(--primary-fill))] text-primary-foreground shadow-[0_6px_16px_hsl(var(--primary)/0.35)]">
                      <Plus className="h-6 w-6" strokeWidth={2.4} />
                    </span>
                    Add
                  </Link>
                </li>
              );
            return (
              <li key={t.href} className="flex-1">
                <Link
                  href={t.href}
                  prefetch={false}
                  aria-current={on ? "page" : undefined}
                  className={cn(
                    "flex min-h-[56px] flex-col items-center justify-center gap-1 text-[11px] font-medium",
                    on ? "text-[hsl(var(--primary-dark))]" : "text-muted-foreground"
                  )}
                >
                  <Icon className="h-5 w-5" />
                  {t.label}
                </Link>
              </li>
            );
          })}
          <li className="flex-1">
            <button
              type="button"
              onClick={() => setOpen((o) => !o)}
              aria-expanded={open}
              aria-controls="more-pages"
              className={cn(
                "flex min-h-[56px] w-full flex-col items-center justify-center gap-1 text-[11px] font-medium",
                open || moreOn ? "text-[hsl(var(--primary-dark))]" : "text-muted-foreground"
              )}
            >
              {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              {open ? "Close" : "More"}
            </button>
          </li>
        </ul>
      </nav>
    </>
  );
}
