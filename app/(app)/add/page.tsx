import { PageTitle } from "@/components/page-title";
import { Page, Card } from "@/components/cashflow/shell";
import { QuickAdd } from "@/components/cashflow/quick-add";
import { TxTable } from "@/components/cashflow/tx-table";
import { FirstRun } from "@/components/cashflow/first-run";
import { getLedger } from "@/lib/ledger";
import { itemKey } from "@/lib/quick-parse";
import { todayLocalISO } from "@/lib/utils";

export const metadata = { title: "Quick add" };

/**
 * Quick add: paste or type the day the way it used to go to WhatsApp, check the guesses, save once.
 * The category guesses learn from every entry already in the ledger (most used category per item name).
 */
export default async function AddPage({ searchParams }: { searchParams?: { message?: string; tone?: string } }) {
  const ledger = await getLedger();
  const today = todayLocalISO();

  // item name → the category it was given most often, per kind. Capped so the page stays light.
  const counts = new Map<string, Map<string, number>>();
  for (const t of ledger.tx) {
    if (!t.categoryId) continue;
    const words = itemKey(t.name).split(" ").filter(Boolean);
    for (let n = Math.min(words.length, 3); n >= 1; n--) {
      const k = words.slice(0, n).join(" ");
      if (k.length < 3) continue;
      const key = `${t.kind}:${k}`;
      const m = counts.get(key) ?? new Map<string, number>();
      m.set(t.categoryId, (m.get(t.categoryId) ?? 0) + (n === words.length ? 3 : 1));
      counts.set(key, m);
    }
  }
  const learned = [...counts.entries()]
    .map(([key, m]) => {
      const [cat, hits] = [...m.entries()].sort((a, b) => b[1] - a[1])[0];
      return { key, cat, hits };
    })
    .filter((x) => x.hits >= 2)
    .sort((a, b) => b.hits - a.hits)
    .slice(0, 1500)
    .map((x) => [x.key, x.cat] as [string, string]);

  const recent = [...ledger.tx].sort((a, b) => (a.on < b.on ? 1 : a.on > b.on ? -1 : 0)).slice(0, 12);
  const empty = ledger.accounts.length === 0 && ledger.categories.length === 0;
  const saved = searchParams?.tone === "success" ? (searchParams.message ?? "") : "";

  return (
    <Page title="Quick add">
      <PageTitle
        title="Quick add"
        line="Write your day the way you sent it to WhatsApp. Every line with an amount becomes an entry, already sorted into a category."
      />
      {empty && <FirstRun returnTo="/add" />}
      <QuickAdd
        key={saved || "draft"}
        clearDraft={!!saved}
        today={today}
        learned={learned}
        categories={ledger.categories.map((c) => ({ id: c.id, name: c.name, kind: c.kind }))}
        accounts={ledger.accounts
          .filter((a) => !a.archived)
          .map((a) => ({ id: a.id, name: a.name, currency: a.currency, kind: a.kind }))}
      />
      {recent.length > 0 && (
        <Card title="Latest entries" sub="Tap one to fix it." bodyClass="px-0 pb-0 pt-3">
          <TxTable rows={recent} ledger={ledger} returnTo="/add" />
        </Card>
      )}
    </Page>
  );
}
