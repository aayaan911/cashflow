/*
 * Quick add: the daily note you used to send to WhatsApp, read line by line.
 *
 *   Dec 6
 *   Benson - 500
 *   Nasta 120
 *   Withdraw DBBL 3000
 *   Bird sold 2 pairs = 13K
 *
 * A date line sets the day for the lines under it (no date line means today). Every other line with an
 * amount becomes an entry: the amount is the number at the end (or after "="), "k" means thousand, "$"
 * marks dollars, and "a + b" chains add up. Nothing is saved from here: the page shows every guess for
 * a check before one Save. Pure functions, safe in the browser and on the server.
 */

export type QuickKind = "expense" | "income" | "transfer" | "skip";

export interface QuickLine {
  key: string;
  on: string;
  line: string;
  name: string;
  /** Major units (taka or dollars), as typed. */
  amount: number;
  usd: boolean;
  /** "$200 = 23900": the taka that arrived, when a dollar withdrawal names both. */
  received: number | null;
  kind: QuickKind;
  /** A category NAME from the rules below; the page maps it to the user's own category. */
  category: string | null;
  /** Why this line needs a look, in plain words, or null. */
  check: string | null;
}

const MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
const MON_RE = "(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?";
const HEAD_MD = new RegExp(`^\\*?${MON_RE}\\s*(\\d{1,2})(?:st|nd|rd|th)?\\s*,?\\s*(\\d{4})?\\s*\\*?:?$`, "i");
const HEAD_DM = new RegExp(`^\\*?(\\d{1,2})(?:st|nd|rd|th)?\\s+${MON_RE}\\s*,?\\s*(\\d{4})?\\s*\\*?:?$`, "i");
const HEAD_NUM = /^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?:?$/;
const NUM = "(\\d+(?:[.,]\\d+)*)\\s*(k)?";
const TAIL = new RegExp(`(?:^|[\\s\\-–—=:(])\\s*(\\$\\s*)?${NUM}\\s*(tk|taka|bdt|/-|usd|\\$)?\\s*\\)?\\s*$`, "i");
const LEAD = new RegExp(`^(\\$\\s*)?${NUM}\\s*(tk|taka|bdt|usd|\\$)?\\s+(?=[a-z])`, "i");

/** "Paid 500 to Rafin": the amount sits mid-line, after a money word. Counts ("3 birds", "14 days") are not money. */
const MONEY_WORD =
  /\b(paid|pay|got|gave|give|received?|sent|send|took|lent|lend|borrowed?|spent|with\w{0,3}draw\w*|sold|bought)\b/i;
const MID = new RegExp(
  `(?:^|\\s)(\\$\\s*)?${NUM}\\s*(tk|taka|bdt|usd|\\$)?(?=\\s)(?!\\s*(?:pcs?|pieces?|pairs?|birds?|kg|gm|gram|ml|days?|times?|months?|years?|hours?|x)\\b)`,
  "gi"
);
/** "$200 = 23900": dollars out, taka in. */
const FX = new RegExp(`\\$\\s*${NUM}\\s*(?:usd)?\\s*=\\s*(?:৳\\s*)?${NUM}\\s*(?:tk|taka|bdt)?\\s*$`, "i");
/** "158K - 15K Debt paid back = 143K": a running balance, where the middle number is the money spent. */
const RUNNING = new RegExp(`^${NUM}\\s*[-–—]\\s*${NUM}\\s+([a-z].*?)\\s*=\\s*${NUM}\\s*(?:tk|taka|bdt)?\\s*$`, "i");
const SUMMARY = /^\W*((so|grand)\s+)?total\b|^\W*so i withdrew\b/i;
const DATE_WORD = `(?:${MON_RE}\\s*\\d{1,2}(?:st|nd|rd|th)?|\\d{1,2}(?:st|nd|rd|th)?\\s+${MON_RE})(?:,?\\s*\\d{4})?`;
const INLINE_DATE = new RegExp(`^(\\*?${DATE_WORD}\\*?)\\s*[-–—:,]\\s*(.*[a-z].*)$`, "i");

/** Category rules, first match wins. Names are the ones the Notion and WhatsApp imports use. */
const RULES: [string, RegExp][] = [
  [
    "Bird",
    /\bbirds?\b|\bdna\b|cage|seed ?mix|canary|lovebird|budgie|\bring\b|vutta|shipment|\bnest\b|synbiotic|aviary|parrot|eggfood|aviform|virkon|hand ?feed|nekton|calcivet|bird room/
  ],
  ["Bike", /\bbike\b|fuel|octane|octain|petrol|mobil\b|helmet|tyre|servic|\bpark(ing)?\b|\bwash\b/],
  ["Cigar", /benson|cigar|\bbiri\b|smoke|\bpack\b/],
  [
    "Family",
    /baburchi|shohag|ammu|abbu|\bmom\b|\beggs?\b|home rent|\brent\b|milk|bazar|bajar|family|iftar|grocer|fruit/
  ],
  ["Monthly cost", /carnival|internet|wifi|router|recharge|mobile bill|electric|hair ?cut|saloon|salon|dominno/],
  [
    "Snacks & meal",
    /nasta|tehari|biryani|biriyani|burger|pizza|food ?panda|kfc|coffee|\btea\b|\bcha\b|singara|samosa|fuchka|chap|kabab|kebab|halim|momo|juice|coke|cake|cookies|biscuit|\brice\b|chicken|naan|lunch|dinner|breakfast|snack|polao|boba|pasta|ruti|ice ?cream|chips/
  ],
  ["Transport", /toll|rickshaw|richshaw|uber|pathao|\bcng\b|\bbus\b|train|vara|fare|transport/],
  ["Health & fitness", /medicine|doctor|hospital|pharma|vitamin|cream|cerave|\bgym\b|clinic|barbell|face ?wash/],
  [
    "Shopping",
    /shopping|daraz|hoodie|shirt|t-?shirt|\bpant|pajama|panjabi|jacket|shoe|watch|wallet|glass|jersey|\btoys?\b|cloth|\bcap\b|socks|\bbag\b|\bmall\b|tailor|fabric/
  ],
  ["Charity", /charity|donat|zakat|mosque|masjid|madrasa|milad/],
  ["Tools & software", /shopify|elementor|notion|chatgpt|claude|canva|figma|hosting|domain|software|subscription/],
  ["Tour", /\btour\b|saint martin|\btrip\b|\bcox|hotel|resort/],
  ["Friends & hangout", /friend|hangout|birthday|wedding|marriage|gift|treat|party/]
];
const INCOME_CATS: [string, RegExp][] = [
  ["Fiverr", /fiverr/],
  ["Upwork", /upwork/],
  ["AED Leader", /\baed\b/],
  ["Peter", /peter/],
  ["Bird", /bird|sold|\bsell|chick|pair/]
];
const TRANSFER =
  /with\w{0,3}d\w{0,2}aw|cash ?out|convert|bkash (?:add|recharge)|added from|transfer to|\batm\b|cash ?in\b/i;
const INCOME =
  /paid (me|to me)|paid back to me|repaid|received|receive|\bgot\b|gave me|\bsold\b|\bsell\b|payment from|salary from|income|\bbonus\b/i;
const DEBT = /debt|debr|loan|\blend|\blent|borrow|\bowe|dhar/i;

function num(s: string, k?: string) {
  return parseFloat(s.replace(/,/g, "")) * (k ? 1000 : 1);
}

/** The amount on a line: [value, isDollars], or null when the line carries no amount. */
export function amountOf(raw: string): [number, boolean] | null {
  // A closing remark in brackets is not the amount: "Paid - 2000 (10 times = 20K)" is 2000.
  const bare = raw.replace(/\s*\([^()]*\)\s*$/, "");
  return (bare !== raw && bare.trim() ? readAmount(bare) : null) ?? readAmount(raw);
}

function midAmount(l: string): RegExpMatchArray | null {
  if (!MONEY_WORD.test(l)) return null;
  return [...l.matchAll(MID)].find((m) => num(m[2], m[3]) >= 20) ?? null;
}

function readAmount(raw: string): [number, boolean] | null {
  const l = raw.replace(/৳/g, " ").trim();
  if (l.includes("=")) {
    const r = l.slice(l.lastIndexOf("=") + 1);
    const m = r.match(new RegExp(`(\\$)?\\s*${NUM}\\s*(tk|taka|bdt|usd|\\$)?`, "i"));
    if (m) return [num(m[2], m[3]), !!m[1] || /^(usd|\$)$/i.test(m[4] ?? "")];
  }
  const m = l.match(TAIL);
  if (m && m.index !== undefined) {
    let v = num(m[2], m[3]);
    const before = l.slice(0, m.index + m[0].indexOf(m[2]));
    if (/\+\s*\$?\s*$/.test(before)) {
      const chain = [...before.matchAll(/(\d+(?:\.\d+)?)\s*(k)?\s*\+/gi)];
      v += chain.reduce((s, c) => s + num(c[1], c[2]), 0);
    }
    return [v, !!m[1] || /^(usd|\$)$/i.test(m[4] ?? "")];
  }
  const lead = l.match(LEAD);
  if (lead) return [num(lead[2], lead[3]), !!lead[1] || /^(usd|\$)$/i.test(lead[4] ?? "")];
  const mid = midAmount(l);
  if (mid) return [num(mid[2], mid[3]), !!mid[1] || /^(usd|\$)$/i.test(mid[4] ?? "")];
  return null;
}

/** The line without its bullet and its amount: "Benson - 500" → "Benson". */
export function itemOf(raw: string): string {
  let t = raw.replace(/^[\s\-•*·⁠]+/, "").replace(/৳/g, "");
  const bare = t.replace(/\s*\([^()]*\)\s*$/, "");
  if (bare !== t && bare.trim() && readAmount(bare)) t = bare;
  if (!t.includes("=") && !TAIL.test(t) && !LEAD.test(t)) {
    const mid = midAmount(t);
    if (mid) t = t.replace(mid[0], " ");
  }
  if (t.includes("=")) t = t.slice(0, t.lastIndexOf("="));
  t = t
    .replace(/[\s\-–—=:]*\$?\s*\d[\d,.]*\s*k?\s*(tk|taka|bdt|\/-|usd|\$)?\s*\)?\s*$/i, "")
    .replace(/(\s*\$?\d[\d,.]*\s*k?\s*\+\s*)+$/i, "")
    .replace(new RegExp(`^\\$?\\s*${NUM}\\s*(tk|taka|bdt|usd|\\$)?\\s+`, "i"), "");
  return t.replace(/\s+/g, " ").replace(/^[\s\-–:]+|[\s\-–:+]+$/g, "");
}

function dateHead(l: string, today: string): string | null {
  const s = l.trim().replace(/\*/g, "");
  const low = s.toLowerCase().replace(/:$/, "");
  if (low === "today") return today;
  if (low === "yesterday") return shiftDay(today, -1);
  const [ty, tm] = today.split("-").map(Number);
  let mon = 0;
  let day = 0;
  let year = 0;
  let m = s.match(HEAD_MD);
  if (m) [mon, day, year] = [MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()) + 1, +m[2], +(m[3] ?? 0)];
  else if ((m = s.match(HEAD_DM)))
    [mon, day, year] = [MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()) + 1, +m[1], +(m[3] ?? 0)];
  else if ((m = s.match(HEAD_NUM))) [day, mon, year] = [+m[1], +m[2], m[3] ? +m[3] : 0];
  else return null;
  if (year && year < 100) year += 2000;
  // No year: this year, unless the month is still ahead of us (a December note typed in January).
  if (!year) year = mon > tm + 1 ? ty - 1 : ty;
  const d = new Date(Date.UTC(year, mon - 1, day));
  if (!mon || d.getUTCMonth() !== mon - 1 || d.getUTCDate() !== day) return null;
  return d.toISOString().slice(0, 10);
}

function shiftDay(iso: string, by: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + by);
  return d.toISOString().slice(0, 10);
}

function kindOf(low: string): { kind: QuickKind; category: string | null; check: string | null } {
  const head = low.replace(/\(.*/, "") || low;
  if (TRANSFER.test(head)) return { kind: "transfer", category: null, check: null };
  if (DEBT.test(head)) {
    if (!/^paid (?!back to me)/.test(head) && /(debt|debr|loan) back|paid back to me|back to me|repaid/.test(head))
      return { kind: "income", category: "Debt back", check: null };
    if (/(debt|loan) from|took (debt|loan)|borrow/.test(head))
      return { kind: "income", category: "Debt I took", check: null };
    if (/paid back|^paid .*(debt|loan) back|repay|clear(ed)? debt|loan paid/.test(head))
      return { kind: "expense", category: "Debt I paid back", check: null };
    if (/(debt|loan|lend|lent) to|\blent\b|\blend\b/.test(head))
      return { kind: "expense", category: "Debt", check: null };
    return { kind: "expense", category: "Debt", check: "Lent or borrowed? Pick the right category." };
  }
  if (INCOME.test(head)) {
    const c = INCOME_CATS.find(([, re]) => re.test(head));
    return { kind: "income", category: c ? c[0] : null, check: null };
  }
  if (!/\bbill paid\b/.test(head) && /^[a-z][a-z .]{1,25} paid\b/.test(head) && !head.startsWith("paid"))
    return { kind: "income", category: null, check: "Someone paid you: income, a sale or a debt coming back?" };
  const c = RULES.find(([, re]) => re.test(head));
  return { kind: "expense", category: c ? c[0] : null, check: null };
}

/** Read a pasted note into entries. `today` is YYYY-MM-DD in Dhaka. */
export function parseQuickNote(text: string, today: string): QuickLine[] {
  return readNote(text, today).entries;
}

/** Lines that carry a number but no amount we could read: shown so nothing is dropped in silence. */
export function unreadLines(text: string, today: string): string[] {
  return readNote(text, today).unread;
}

function readNote(text: string, today: string): { entries: QuickLine[]; unread: string[] } {
  const out: QuickLine[] = [];
  const unread: string[] = [];
  let day = today;
  text.split(/\r?\n/).forEach((rawLine, i) => {
    const line = rawLine.replace(/‎|<This message was edited>/g, "").trim();
    if (!line) return;
    // "Dec 18 / Dec 19" heads a note for two days: the first one.
    const parts = line.split(/\s+[/&]\s+/);
    const head =
      dateHead(line, today) ??
      (parts.length > 1 && parts.every((x) => dateHead(x, today)) ? dateHead(parts[0], today) : null);
    if (head) {
      day = head;
      return;
    }
    // "Dec 19 - Tea 20": the date belongs to this line only.
    const inline = line.match(INLINE_DATE);
    const own = inline ? dateHead(inline[1], today) : null;
    const body = own && inline ? inline[inline.length - 1] : line;
    const miss = () => {
      if (/\d/.test(line) && /[a-zঀ-৿]{2}/i.test(line) && !/https?:/i.test(line)) unread.push(line);
    };
    const bareFx = /^\W*\$/.test(body) && FX.test(body);
    const run = body.match(RUNNING);
    const guess = kindOf((run ? run[5] : body).toLowerCase().replace(/^[\s\-•*·⁠]+/, ""));
    const { category, check } = guess;
    const kind: QuickKind = SUMMARY.test(body) ? "skip" : bareFx ? "transfer" : guess.kind;
    const fx = kind === "transfer" ? body.match(FX) : null;
    const a: [number, boolean] | null = fx
      ? [num(fx[1], fx[2]), true]
      : run
        ? [num(run[3], run[4]), false]
        : amountOf(body);
    if (!a) return miss();
    const [amount, usd] = a;
    const name = bareFx ? "Withdraw dollars" : run ? run[5] : itemOf(fx ? body.replace(FX, "") : body);
    // "Cage 06" is a label, not six taka.
    if (/\s0\d+\s*$/.test(body)) return miss();
    if (amount <= 0 || !/[a-zঀ-৿]{2}/i.test(name)) return miss();
    out.push({
      key: `${i}`,
      on: own ?? day,
      line,
      name: name.slice(0, 120),
      amount: Math.round(amount * 100) / 100,
      usd,
      received: fx ? num(fx[3], fx[4]) : null,
      kind,
      category,
      check:
        check ??
        (/\d\s*[x×*]\s*\d/.test(line)
          ? "Has a multiplication: check the amount."
          : /\dk\b.*[a-z]{3}.*\dk\b/i.test(body) && !body.includes("=")
            ? "More than one amount here: check it."
            : amount >= 50000
              ? "Large amount: check it."
              : null)
    });
  });
  return { entries: out, unread };
}

/** The key the history map uses for an item name: lower case, letters only. */
export function itemKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-zঀ-৿ ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
