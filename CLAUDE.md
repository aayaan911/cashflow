# Cashflow: Claude Code operating manual

**Cashflow, Private Financial Intelligence.** A personal-finance app for Ayaan and friends first, then Play Store and
App Store (free or about $1/month). Owner: Ayaan Ahmed Shohan. Premium feel is a requirement, not a polish pass.

Started 2026-10-31 from KinBird Pro's shell (`aayaan911/kinbird-pro-app`, untouched): design tokens, fonts,
`components/ui`, sidebar, topbar, PageTitle, KpiStrip, auth, middleware, CSP. No bird code, no KinBird data,
fresh git history.

## Scope (Ayaan, 2026-10-31, non-negotiable)
Work ONLY on Cashflow: GitHub `aayaan911/cashflow`, Vercel project `kin-bird/cashflow` (prod: `cashflow.ranksells.com`, an A record to 76.76.21.21 at Hostinger: Bangladeshi ISPs time out on the CNAME target IPs; cashflow-ayaan.vercel.app and ciflow-seven.vercel.app 308 to it), Supabase project `cashflow-mumbai`
`uyugcrsvunilouylqxbf` (ap-south-1, since 2026-12-06; the old Stockholm project `znqxbjukyrhzxeqlfcrg` is paused as a
fallback, never write to it). Never read, write, deploy, redeploy, roll back or change settings on any other repo,
Vercel project or Supabase project, KinBird Pro included, even when a token could. Every API call names
Cashflow's own project id. If a task seems to need another project, stop and ask.

## Stack (locked)
Next.js 14 App Router, TypeScript strict, Tailwind + CSS variable tokens (`app/globals.css`), Lucide icons,
Supabase (its own project, see `supabase/SETUP.md`), npm. Server Components + Server Actions; native
`<form action>`; no chart libraries (hand-rolled SVG); no client data fetching for lists.

## Rules
- `npm run verify` must pass before every push. Unused imports are a lint ERROR and break the Vercel build.
- Tokens only: `hsl(var(--...))`, no hex in app UI. Mobile-first (375px), tap targets 44px+.
- Never show a number the data cannot back; never put a page in the nav before it exists (`GROUPS` in
  `components/sidebar.tsx`).
- Every table: RLS on, owner policy `(select auth.uid()) = owner_id`, `deleted_at` soft delete, write the
  `.sql` into `supabase/manual-run/` first.
- The Vercel function region in `vercel.json` must match the Supabase project region (`supabase/SETUP.md`). The live
  database is in Mumbai with the `bom1` function (moved 2026-12-06; it was Stockholm, 300 ms a query). Every page read is one round trip (`getLedger` plus the page's own reads in one `Promise.all`,
  `budgetsFor(month, getLedger())`), and every write action starts its auth check and lookups together.
- Keep-alive (Supabase Free pauses after 7 days without DATABASE activity; it paused on 2026-12-05): `/api/health`
  must run a real query (REST select), never only Auth's health endpoint. It is hit daily by the Vercel cron
  (`vercel.json`) and twice a day by `.github/workflows/keepalive.yml`, which fails and emails Ayaan when down.
  If it ever pauses again: Supabase dashboard, project cashflow-mumbai, Resume project.
- Money is stored as integer minor units (paisa / cents), never floats.
- Notion import (Finance 21 to 26) is DONE and live, keyed by `import_ref` = `notion:<page id>` (`003_import_ref.sql`).
  `002_notion_import_2025_2026.sql` is superseded and refuses to run; never run both, it would double 2025 and 2026.
- Middleware writes all session cookies on ONE response (getAll / setAll). Never go back to per-cookie handlers.
- Never commit `.env.local`, the service_role key or tokens. No em-dashes in user-visible copy.
- `app/globals.css` still carries KinBird's page-specific classes (`kb-room-*`, `npk-*`, `iso-*` ...); prune
  them as screens are built.
