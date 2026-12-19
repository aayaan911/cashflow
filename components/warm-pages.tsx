"use client";

import { useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

/**
 * Pages load before they are tapped. Once a page has settled, the main tabs are fetched in the background one
 * after another, and any other in-app link is fetched the moment a finger or pointer reaches it, so a tap
 * shows the page from memory instead of waiting on the network. A save drops the router cache (every write
 * revalidates), and the next pass fills it again. Skipped on data saver and 2G.
 */
const MAIN = ["/", "/transactions", "/add", "/expenses", "/income", "/stats", "/decisions", "/transfers", "/accounts"];
const FIRST_MS = 700;
const STEP_MS = 350;

type Connection = { saveData?: boolean; effectiveType?: string };

function slowLine(): boolean {
  const c = (navigator as Navigator & { connection?: Connection }).connection;
  return Boolean(c?.saveData || c?.effectiveType?.includes("2g"));
}

export function WarmPages() {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams().toString();

  useEffect(() => {
    if (slowLine()) return;
    const timers = MAIN.filter((p) => p !== pathname).map((p, i) =>
      window.setTimeout(() => router.prefetch(p), FIRST_MS + i * STEP_MS)
    );
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [router, pathname, search]);

  useEffect(() => {
    const reach = (e: Event) => {
      const a = (e.target as HTMLElement | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.origin !== window.location.origin) return;
      const href = a.pathname + a.search;
      if (href !== window.location.pathname + window.location.search) router.prefetch(href);
    };
    const opts = { passive: true } as const;
    document.addEventListener("pointerover", reach, opts);
    document.addEventListener("touchstart", reach, opts);
    document.addEventListener("focusin", reach);
    return () => {
      document.removeEventListener("pointerover", reach);
      document.removeEventListener("touchstart", reach);
      document.removeEventListener("focusin", reach);
    };
  }, [router]);

  return null;
}
