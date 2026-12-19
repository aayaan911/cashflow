"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, ArrowLeftRight, Check, ClipboardPaste, Eraser } from "lucide-react";
import { Input, Textarea } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { SubmitButton } from "@/components/submit-button";
import { Select } from "@/components/cashflow/fields";
import { quickAdd } from "@/app/money/actions";
import { itemKey, parseQuickNote, unreadLines, type QuickKind, type QuickLine } from "@/lib/quick-parse";
import { readJson, writeJson } from "@/lib/safe-storage";
import { bdt, cn } from "@/lib/utils";

/*
 * Quick add (the WhatsApp replacement). Type or paste the day the way it went to WhatsApp; every line with
 * an amount shows below as an entry with its guessed kind, category and account, each one changeable,
 * then one Save writes them all. The category guess learns from history: an item you have logged before
 * ("Benson", "Nasta") gets the category you gave it most often. The draft stays on this phone until saved.
 */

type Cat = { id: string; name: string; kind: "income" | "expense" };
type Acct = { id: string; name: string; currency: "BDT" | "USD"; kind: string };
type Row = {
  kind: QuickKind;
  on: string;
  name: string;
  amount: string;
  categoryId: string;
  accountId: string;
  fromId: string;
  toId: string;
  received: string;
};

const DRAFT = "cf:quick-draft";
const KINDS: { k: QuickKind; label: string }[] = [
  { k: "expense", label: "Out" },
  { k: "income", label: "In" },
  { k: "transfer", label: "Move" },
  { k: "skip", label: "Skip" }
];

export function QuickAdd({
  categories,
  accounts,
  learned,
  today,
  clearDraft = false
}: {
  categories: Cat[];
  accounts: Acct[];
  learned: [string, string][];
  today: string;
  /** True right after a successful save: the saved note leaves this phone's draft. */
  clearDraft?: boolean;
}) {
  const [text, setText] = useState("");
  const [ready, setReady] = useState(false);
  const [edits, setEdits] = useState<Record<string, Partial<Row>>>({});
  const cash = accounts.find((a) => a.kind === "cash") ?? accounts[0];
  const [payFrom, setPayFrom] = useState(cash?.id ?? "");

  useEffect(() => {
    if (clearDraft) writeJson(DRAFT, "");
    else setText(readJson<string>(DRAFT, ""));
    setReady(true);
  }, [clearDraft]);
  useEffect(() => {
    if (ready) writeJson(DRAFT, text);
  }, [text, ready]);

  const learnMap = useMemo(() => new Map(learned), [learned]);
  const byName = useMemo(() => {
    const m = new Map<string, string>();
    for (const c of categories) m.set(`${c.kind}:${c.name.toLowerCase()}`, c.id);
    return m;
  }, [categories]);

  const parsed = useMemo(() => parseQuickNote(text, today), [text, today]);
  const unread = useMemo(() => unreadLines(text, today), [text, today]);

  const guessCategory = (kind: "income" | "expense", name: string, rule: string | null) => {
    const words = itemKey(name).split(" ").filter(Boolean);
    for (let n = words.length; n >= 1; n--) {
      const k = words.slice(0, n).join(" ");
      if (n < words.length && k.length < 4) break;
      const hit = learnMap.get(`${kind}:${k}`);
      if (hit) return hit;
    }
    return (
      (rule && byName.get(`${kind}:${rule.toLowerCase()}`)) ||
      byName.get(`${kind}:other`) ||
      categories.find((c) => c.kind === kind)?.id ||
      ""
    );
  };
  const mentioned = (line: string) => {
    const low = line.toLowerCase();
    return accounts
      .map((a) => ({ a, at: low.search(new RegExp(`\\b${a.name.toLowerCase().replace(/[^a-z0-9 ]/g, ".")}\\b`)) }))
      .filter((x) => x.at >= 0)
      .sort((x, y) => x.at - y.at)
      .map((x) => x.a);
  };

  const rowKey = (p: QuickLine) => `${p.key}:${p.line}`;
  const rows = parsed.map((p) => {
    const e = edits[rowKey(p)] ?? {};
    const kind = e.kind ?? p.kind;
    const hits = mentioned(p.line);
    const usdAcct = accounts.find((a) => a.currency === "USD");
    const bank = accounts.find((a) => a.kind === "bank");
    // Dollars leave a dollar wallet and land in the bank; taka leaves the bank and lands in hand.
    const from = p.usd ? (hits.find((a) => a.currency === "USD") ?? usdAcct) : (hits[0] ?? bank ?? accounts[0]);
    const to =
      hits.find((a) => a.id !== from?.id) ??
      (from?.currency === "USD" ? bank : from?.id === cash?.id ? accounts.find((a) => a.id !== cash?.id) : cash);
    const catKind = kind === "income" ? "income" : "expense";
    const base: Row = {
      kind,
      on: p.on,
      name: p.name,
      amount: String(p.amount),
      categoryId: guessCategory(catKind, p.name, kind === p.kind ? p.category : null),
      accountId: (hits[0] ?? (p.usd ? usdAcct : undefined))?.id ?? payFrom,
      fromId: from?.id ?? "",
      toId: to?.id ?? "",
      received: p.received ? String(p.received) : ""
    };
    return { p, key: rowKey(p), row: { ...base, ...e, kind } as Row };
  });

  const edit = (key: string, patch: Partial<Row>) =>
    setEdits((all) => {
      const next = { ...all[key], ...patch };
      // A new kind starts from that kind's own category guess, not the old one.
      if (patch.kind) delete next.categoryId;
      return { ...all, [key]: next };
    });

  const live = rows.filter((r) => r.row.kind !== "skip");
  const curOf = (id: string) => accounts.find((a) => a.id === id)?.currency ?? "BDT";
  const total = (k: QuickKind) =>
    live
      .filter((r) => r.row.kind === k && curOf(k === "transfer" ? r.row.fromId : r.row.accountId) === "BDT")
      .reduce((s, r) => s + (Number(r.row.amount) || 0), 0);
  const checks = live.filter((r) => r.p.check).length;
  const payload = JSON.stringify(
    live.map(({ row }) => ({
      kind: row.kind,
      on: row.on,
      name: row.name,
      amount: row.amount,
      categoryId: row.categoryId || null,
      accountId: row.accountId || null,
      fromId: row.fromId || null,
      toId: row.toId || null,
      received: row.received || null
    }))
  );

  const paste = async () => {
    try {
      const t = await navigator.clipboard.readText();
      if (t) setText((old) => (old.trim() ? `${old.trim()}\n${t}` : t));
    } catch {
      /* the browser refused clipboard access: the user can still long-press and paste */
    }
  };

  return (
    <form action={quickAdd} className="space-y-3.5 sm:space-y-[18px]">
      <input type="hidden" name="rows" value={payload} />
      <input type="hidden" name="return_to" value="/add" />

      <section className="rounded-[14px] border border-border bg-card p-3.5 shadow-[var(--shadow-1)] sm:p-[18px]">
        <div className="mb-2.5 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-[15px] font-semibold tracking-[-0.01em]">Your day, as you would text it</h2>
            <p className="mt-0.5 text-[12.5px] text-muted-foreground">
              One line per item. A date line like <b className="font-semibold text-foreground">Dec 6</b> sets the day;
              no date means today.
            </p>
          </div>
          <div className="flex gap-1.5">
            <Button type="button" variant="outline" size="sm" onClick={paste} className="h-9">
              <ClipboardPaste className="h-3.5 w-3.5" /> Paste
            </Button>
            {text && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setText("");
                  setEdits({});
                }}
                className="h-9"
              >
                <Eraser className="h-3.5 w-3.5" /> Clear
              </Button>
            )}
          </div>
        </div>
        <Textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={7}
          spellCheck={false}
          autoCapitalize="sentences"
          aria-label="Your note"
          placeholder={"Dec 6\nBenson - 500\nNasta 120\nBike fuel 300\nWithdraw DBBL 3000\nBird sold 2 pairs = 13K"}
          className="min-h-[168px] font-mono text-[15px] leading-[1.6] sm:text-[13.5px]"
        />
        <div className="mt-2.5 grid gap-1.5 sm:max-w-[320px]">
          <span className="text-[12.5px] font-semibold text-muted-foreground">Paid from (unless a line names one)</span>
          <Select value={payFrom} onChange={(e) => setPayFrom(e.target.value)} aria-label="Paid from" className="h-10">
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
                {a.currency === "USD" ? " (USD)" : ""}
              </option>
            ))}
          </Select>
        </div>
      </section>

      {rows.length > 0 && (
        <section className="rounded-[14px] border border-border bg-card shadow-[var(--shadow-1)]">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-border px-3.5 py-3 text-[13px] sm:px-[18px]">
            <b className="text-[15px] font-semibold">
              {live.length} {live.length === 1 ? "entry" : "entries"}
            </b>
            {total("expense") > 0 && <span className="font-mono text-destructive">−{bdt(total("expense"))}</span>}
            {total("income") > 0 && (
              <span className="font-mono text-[hsl(var(--primary-dark))]">+{bdt(total("income"))}</span>
            )}
            {total("transfer") > 0 && (
              <span className="font-mono text-muted-foreground">⇄ {bdt(total("transfer"))}</span>
            )}
            {checks > 0 && (
              <span className="inline-flex items-center gap-1 font-semibold text-[hsl(var(--amber-text))]">
                <AlertTriangle className="h-3.5 w-3.5" /> {checks} to check
              </span>
            )}
          </div>
          <ul className="divide-y divide-border">
            {rows.map(({ p, key, row }) => (
              <QuickRow
                key={key}
                p={p}
                row={row}
                categories={categories}
                accounts={accounts}
                onEdit={(patch) => edit(key, patch)}
              />
            ))}
          </ul>
        </section>
      )}

      {unread.length > 0 && (
        <section className="rounded-[14px] border border-border bg-[hsl(var(--amber-soft))] px-3.5 py-3 text-[13px] text-[hsl(var(--amber-text))] sm:px-[18px]">
          <b className="flex items-center gap-1.5 font-semibold">
            <AlertTriangle className="h-4 w-4 shrink-0" /> {unread.length}{" "}
            {unread.length === 1 ? "line was" : "lines were"} not read
          </b>
          <p className="mt-0.5">These will not be saved. If one is money, put the amount at the end of the line.</p>
          <ul className="mt-1.5 space-y-0.5 font-mono text-[12px]">
            {unread.map((l, i) => (
              <li key={i} className="truncate">
                {l}
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="sticky bottom-[72px] z-10 lg:bottom-3">
        <div className="flex items-center justify-between gap-3 rounded-[14px] border border-border bg-card/95 px-3.5 py-2.5 shadow-[var(--shadow-2,0_8px_24px_rgba(0,0,0,.12))] backdrop-blur">
          <span className="text-[13px] text-muted-foreground">
            {live.length ? "Check the guesses, then save them all." : "Lines with an amount show here."}
          </span>
          <SubmitButton pendingText="Saving…" disabled={!live.length} className="min-h-[44px] px-5">
            <Check className="h-4 w-4" /> Save {live.length || ""}
          </SubmitButton>
        </div>
      </div>
    </form>
  );
}

function QuickRow({
  p,
  row,
  categories,
  accounts,
  onEdit
}: {
  p: QuickLine;
  row: Row;
  categories: Cat[];
  accounts: Acct[];
  onEdit: (patch: Partial<Row>) => void;
}) {
  const skip = row.kind === "skip";
  const list = categories.filter((c) => c.kind === (row.kind === "income" ? "income" : "expense"));
  const cur = (id: string) => accounts.find((a) => a.id === id)?.currency ?? "BDT";
  const needsReceived = row.kind === "transfer" && cur(row.fromId) !== cur(row.toId);
  const usd = row.kind === "transfer" ? cur(row.fromId) === "USD" : cur(row.accountId) === "USD";
  return (
    <li className={cn("grid gap-2 px-3.5 py-3 sm:px-[18px]", skip && "opacity-55")}>
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 truncate font-mono text-[12px] text-muted-foreground" title={p.line}>
          {p.line}
        </p>
        <div className="flex shrink-0 gap-0.5 rounded-[9px] bg-[hsl(var(--surface-muted))] p-0.5" role="radiogroup">
          {KINDS.map(({ k, label }) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={row.kind === k}
              onClick={() => onEdit({ kind: k })}
              className={cn(
                "h-8 min-w-[42px] rounded-[7px] px-2 text-[12px] font-semibold",
                row.kind === k
                  ? cn(
                      "bg-card shadow-[var(--shadow-1)]",
                      k === "expense" && "text-destructive",
                      k === "income" && "text-[hsl(var(--primary-dark))]",
                      k === "transfer" && "text-[hsl(var(--info-text))]"
                    )
                  : "text-muted-foreground"
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {p.check && !skip && (
        <p className="flex items-center gap-1.5 rounded-[8px] bg-[hsl(var(--amber-soft))] px-2.5 py-1.5 text-[12.5px] text-[hsl(var(--amber-text))]">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" /> {p.check}
        </p>
      )}
      {!skip && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,1.6fr)_120px_140px_minmax(0,1fr)_minmax(0,1fr)]">
          <Input
            value={row.name}
            onChange={(e) => onEdit({ name: e.target.value })}
            aria-label="Item"
            className="col-span-2 h-10 sm:col-span-1"
          />
          <div className="relative">
            <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[14px] font-semibold text-muted-foreground">
              {usd ? "$" : "৳"}
            </span>
            <Input
              value={row.amount}
              onChange={(e) => onEdit({ amount: e.target.value })}
              inputMode="decimal"
              aria-label="Amount"
              className="h-10 pl-7 font-semibold tabular-nums"
            />
          </div>
          <Input
            type="date"
            value={row.on}
            onChange={(e) => onEdit({ on: e.target.value })}
            aria-label="Date"
            className="h-10"
          />
          {row.kind === "transfer" ? (
            <>
              <Select
                value={row.fromId}
                onChange={(e) => onEdit({ fromId: e.target.value })}
                aria-label="From"
                className="h-10"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    From {a.name}
                  </option>
                ))}
              </Select>
              <Select
                value={row.toId}
                onChange={(e) => onEdit({ toId: e.target.value })}
                aria-label="To"
                className="h-10"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    To {a.name}
                  </option>
                ))}
              </Select>
              {needsReceived && (
                <div className="col-span-2 flex items-center gap-2 sm:col-span-full">
                  <ArrowLeftRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <Input
                    value={row.received}
                    onChange={(e) => onEdit({ received: e.target.value })}
                    inputMode="decimal"
                    placeholder={`${cur(row.toId) === "BDT" ? "Taka" : "Dollars"} that arrived (blank uses the last rate)`}
                    aria-label="Amount received"
                    className="h-10"
                  />
                </div>
              )}
            </>
          ) : (
            <>
              <Select
                value={row.categoryId}
                onChange={(e) => onEdit({ categoryId: e.target.value })}
                aria-label="Category"
                className="h-10"
              >
                {list.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
              <Select
                value={row.accountId}
                onChange={(e) => onEdit({ accountId: e.target.value })}
                aria-label="Account"
                className="h-10"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                    {a.currency === "USD" ? " (USD)" : ""}
                  </option>
                ))}
              </Select>
            </>
          )}
        </div>
      )}
    </li>
  );
}
