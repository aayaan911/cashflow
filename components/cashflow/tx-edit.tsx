"use client";

import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { Trash2, X } from "lucide-react";
import { Input, MoneyInput, Textarea } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { FormPendingBridge, SubmitButton } from "@/components/submit-button";
import { Select } from "@/components/cashflow/fields";
import { deleteTransaction, updateTransaction } from "@/app/money/actions";
import { cn } from "@/lib/utils";

/*
 * Tap a row, edit it in a popup (the KinBird expense popup): every field of the entry, Save, or Delete
 * with a second tap to confirm. One editor per table: rows carry their own data in data-tx, and a click
 * anywhere on a row opens it (the bin opens it with Delete armed). A native <dialog>, so Esc, the phone's Back
 * gesture and focus all behave without extra code; on a phone it is a bottom sheet.
 */

export interface EditableTx {
  id: string;
  kind: "income" | "expense";
  on: string;
  name: string;
  note: string | null;
  amount: string;
  currency: "BDT" | "USD";
  categoryId: string | null;
  accountId: string | null;
  source: string | null;
}
type Opt = { id: string; name: string };

export function TxEditScope({
  children,
  categories,
  accounts,
  returnTo
}: {
  children: ReactNode;
  categories: (Opt & { kind: "income" | "expense" })[];
  accounts: (Opt & { currency: "BDT" | "USD" })[];
  returnTo: string;
}) {
  const [tx, setTx] = useState<EditableTx | null>(null);
  const [removing, setRemoving] = useState(false);
  const open = (e: MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest("form, a, dialog")) return;
    const row = target.closest<HTMLElement>("[data-tx]");
    if (!row?.dataset.tx) return;
    try {
      setRemoving(Boolean(target.closest("[data-remove]")));
      setTx(JSON.parse(row.dataset.tx) as EditableTx);
    } catch {
      /* a row without readable data simply does not open */
    }
  };
  return (
    <div onClick={open}>
      {children}
      {tx && (
        <TxDialog
          key={tx.id}
          tx={tx}
          removing={removing}
          categories={categories}
          accounts={accounts}
          returnTo={returnTo}
          onClose={() => setTx(null)}
        />
      )}
    </div>
  );
}

function TxDialog({
  tx,
  removing,
  categories,
  accounts,
  returnTo,
  onClose
}: {
  tx: EditableTx;
  /** Opened from the bin: the Delete button is already armed, one tap away. */
  removing: boolean;
  categories: (Opt & { kind: "income" | "expense" })[];
  accounts: (Opt & { currency: "BDT" | "USD" })[];
  returnTo: string;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [kind, setKind] = useState(tx.kind);
  const [accountId, setAccountId] = useState(tx.accountId ?? "");
  const [confirmDelete, setConfirmDelete] = useState(removing);
  const usd = accounts.find((a) => a.id === accountId)?.currency === "USD";
  const list = categories.filter((c) => c.kind === kind);
  const catDefault = list.some((c) => c.id === tx.categoryId) ? (tx.categoryId ?? "") : (list[0]?.id ?? "");

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    d.showModal();
    const root = document.documentElement;
    const before = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = before;
    };
  }, []);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current?.close()}
      aria-label={`Edit ${tx.name}`}
      className={cn(
        "m-0 mt-auto w-full max-w-full rounded-t-[18px] border border-border bg-card p-0 text-foreground shadow-[var(--shadow-3,0_24px_60px_rgba(0,0,0,.2))]",
        "backdrop:bg-black/45 backdrop:backdrop-blur-[2px]",
        "sm:m-auto sm:max-w-[480px] sm:rounded-[16px]"
      )}
    >
      <form action={updateTransaction} className="flex max-h-[88vh] flex-col">
        <input type="hidden" name="id" value={tx.id} />
        <input type="hidden" name="return_to" value={returnTo} />
        <input type="hidden" name="kind" value={kind} />
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <p className="text-[12px] font-semibold text-muted-foreground">
              {kind === "income" ? "Income" : "Expense"}
            </p>
            <h2 className="truncate text-[17px] font-bold tracking-[-0.02em]">Edit entry</h2>
          </div>
          <button
            type="button"
            onClick={() => ref.current?.close()}
            className="grid h-11 w-11 place-items-center rounded-[10px] text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid gap-3 overflow-y-auto px-4 py-4 sm:px-5">
          <div className="grid grid-cols-2 gap-1 rounded-[11px] bg-[hsl(var(--surface-muted))] p-1" role="radiogroup">
            {(["expense", "income"] as const).map((k) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={kind === k}
                onClick={() => setKind(k)}
                className={cn(
                  "h-10 rounded-[8px] text-[13.5px] font-semibold transition-colors",
                  kind === k
                    ? k === "expense"
                      ? "bg-card text-destructive shadow-[var(--shadow-1)]"
                      : "bg-card text-[hsl(var(--primary-dark))] shadow-[var(--shadow-1)]"
                    : "text-muted-foreground"
                )}
              >
                {k === "expense" ? "Money out" : "Money in"}
              </button>
            ))}
          </div>

          <Field label="Item">
            <Input name="name" defaultValue={tx.name} required autoComplete="off" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={usd ? "Amount in $" : "Amount"}>
              {usd ? (
                <Input
                  name="amount"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  defaultValue={tx.amount}
                  required
                  className="font-semibold tabular-nums"
                />
              ) : (
                <MoneyInput name="amount" step="0.01" min="0" defaultValue={tx.amount} required />
              )}
            </Field>
            <Field label="Date">
              <Input type="date" name="occurred_on" defaultValue={tx.on} required />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Category">
              <Select key={kind} name="category_id" defaultValue={catDefault} aria-label="Category">
                {list.length === 0 && <option value="">No category</option>}
                {list.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Account">
              <Select
                name="account_id"
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                aria-label="Account"
              >
                <option value="">No account</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                    {a.currency === "USD" ? " (USD)" : ""}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          {kind === "income" && (
            <Field label="Source">
              <Input name="source" defaultValue={tx.source ?? ""} placeholder="Who paid, e.g. Fiverr" />
            </Field>
          )}
          <Field label="Note">
            <Textarea name="note" defaultValue={tx.note ?? ""} className="min-h-[72px]" placeholder="Optional" />
          </Field>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-border px-4 py-3 pb-[max(12px,env(safe-area-inset-bottom))] sm:px-5">
          {confirmDelete ? (
            <SubmitButton form={`del-${tx.id}`} variant="destructive" pendingText="Removing…" className="min-h-[44px]">
              Delete this entry
            </SubmitButton>
          ) : (
            <Button
              type="button"
              variant="ghost"
              onClick={() => setConfirmDelete(true)}
              className="min-h-[44px] text-destructive hover:bg-[hsl(var(--destructive-soft))] hover:text-destructive"
            >
              <Trash2 className="h-4 w-4" /> Delete
            </Button>
          )}
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" onClick={() => ref.current?.close()} className="min-h-[44px]">
              Cancel
            </Button>
            <SubmitButton pendingText="Saving…" className="min-h-[44px] px-5">
              Save
            </SubmitButton>
          </div>
        </div>
      </form>
      {confirmDelete && <DeleteBridge id={tx.id} returnTo={returnTo} />}
    </dialog>
  );
}

/**
 * The confirmed delete is its own form, so Save can never post a delete by mistake. The red footer button
 * points at it with form="del-…" and FormPendingBridge gives that button its spinner.
 */
function DeleteBridge({ id, returnTo }: { id: string; returnTo: string }) {
  return (
    <form action={deleteTransaction} id={`del-${id}`} hidden>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="return_to" value={returnTo} />
      <FormPendingBridge form={`del-${id}`} />
    </form>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="grid min-w-0 gap-1.5">
      <span className="text-[12.5px] font-semibold text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}
