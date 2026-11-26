// Data receipt — the bill for what you handed over.
// -----------------------------------------------------------------------------
// The eye says *somebody is watching*, the miners say *something is taken*. The
// receipt says *what exactly, to whom, and what for*. Every time you finish a
// field on a tracked page, a till receipt in the bottom-left corner prints one
// more line: the item you gave (the field's own label), how long it was, and
// which tracking companies were loaded on the page at that moment. Underneath,
// it groups those companies by what such companies typically do with data,
// and it totals the bill: price 0.00, paid with your data.
//
// A receipt is an everyday object everybody can read, it is a *summary*
// (afterwards, not while you type), and it keeps adding up across the pages of
// one site — a four-step sign-up ends with one long bill.
//
// HONESTY: items come from the extension's own disclosure detection (field
// kind, visible label, character count). Companies are the tracker
// organisations actually observed on the page when the item was entered. The
// purposes are generic descriptions of the company's tracker *category* and
// are labelled "typically".
//
// PRIVACY INVARIANT: the typed value is never seen here. The receipt is kept
// per site in the extension's own local storage (not the page's), holds only
// labels, kinds and counts, expires after two hours of inactivity, and is
// deleted for good when you tear it off.

import type { DisclosureKind, TrackerCategory } from "../../shared/types";
import { CATEGORY_ORDER, KIND_NAME, PURPOSE } from "./purposes";

const ROOT_ID = "tracker-eye-receipt";
const STORE_PREFIX = "receipt:";
const EXPIRE_MS = 2 * 60 * 60 * 1000;

interface ReceiptItem {
  kind: DisclosureKind;
  label: string;
  chars: number;
  /** Tracker organisations on the page when this was entered, heaviest first. */
  organizations: string[];
  t: number;
}

interface ReceiptData {
  site: string;
  started: number;
  updated: number;
  items: Record<string, ReceiptItem>;
  /** Categories each organisation's trackers were observed under. */
  categories: Record<string, TrackerCategory[]>;
}

export interface ReceiptContext {
  /** Tracker organisations on the page right now, heaviest first. */
  organizations: string[];
  categories: Record<string, TrackerCategory[]>;
}

/**
 * Kinds whose name says it better than the site's label (labels often carry a
 * hint, e.g. "Date of birth — for your birthday voucher"). Address parts,
 * preferences and "other" keep the site's own label.
 */
const NAME_BY_KIND = new Set<DisclosureKind>(["email", "password", "birthday", "phone", "gender", "payment", "identifier", "account-link"]);

const STYLE = `
:host { all: initial; }
.wrap {
  position: fixed; left: 16px; bottom: 0; width: 292px;
  font: 11.5px/1.45 ui-monospace, "SF Mono", Menlo, Consolas, monospace;
  color: #23211c; pointer-events: none; z-index: 2147483646;
}
.paper {
  pointer-events: auto; position: relative; margin: 0 14px;
  background: #fffdf5; box-shadow: 0 2px 14px rgba(0,0,0,.22);
  transform-origin: bottom center; transition: transform .35s ease;
}
.paper::before {
  content: ""; position: absolute; left: 0; right: 0; top: -7px; height: 7px;
  background:
    linear-gradient(135deg, transparent 50%, #fffdf5 50%) 0 0 / 10px 7px repeat-x,
    linear-gradient(225deg, transparent 50%, #fffdf5 50%) 0 0 / 10px 7px repeat-x;
}
.paper.printing { animation: feed .32s ease-out; }
@keyframes feed { from { transform: translateY(10px); } to { transform: none; } }
.scroll { position: relative; max-height: min(58vh, 520px); overflow-y: auto; padding: 10px 12px 8px; }
.head { text-align: center; }
.title { font-weight: 700; letter-spacing: .12em; font-size: 12.5px; }
.muted { color: #6c675c; }
.rule { border: 0; border-top: 1px dashed #9b9586; margin: 7px 0; }
.row { display: flex; justify-content: space-between; gap: 8px; }
.row > span:first-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.row > span:last-child { white-space: nowrap; }
.sub { color: #6c675c; padding-left: 10px; font-size: 10.5px; }
.item.new { animation: print .9s ease-out; }
@keyframes print {
  0% { opacity: 0; max-height: 0; background: #ffe98a; }
  35% { opacity: 1; max-height: 60px; background: #ffe98a; }
  100% { background: transparent; max-height: 60px; }
}
.item.bump { animation: bump .9s ease-out; }
@keyframes bump { 0%, 40% { background: #ffe98a; } 100% { background: transparent; } }
.big { font-weight: 700; font-size: 12.5px; }
.cat { margin-top: 3px; }
.cat b { text-transform: uppercase; font-size: 10.5px; letter-spacing: .05em; }
.foot { text-align: center; font-size: 10px; color: #6c675c; margin-top: 4px; }
.bar {
  display: flex; justify-content: space-between; align-items: center;
  padding: 5px 8px 5px 12px; border-bottom: 1px dashed #9b9586; background: #fff8e2;
}
.bar .t { font-weight: 700; letter-spacing: .04em; font-size: 11px; white-space: nowrap; }
.bar > span:last-child { white-space: nowrap; }
.bar button {
  all: unset; cursor: pointer; font: 13px ui-monospace, Menlo, monospace;
  padding: 0 6px; border-radius: 3px; color: #4a463d;
}
.bar button:hover { background: #efe5c4; }
.collapsed .scroll { display: none; }
.slot {
  pointer-events: none; height: 14px; border-radius: 7px 7px 0 0;
  background: linear-gradient(#3a3b40, #1d1e22); position: relative;
  box-shadow: 0 -1px 0 rgba(255,255,255,.15) inset;
}
.slot::after {
  content: ""; position: absolute; right: 12px; top: 4px; width: 6px; height: 6px;
  border-radius: 50%; background: #3fbf5f; opacity: .35;
}
.slot.busy::after { animation: led .25s steps(2) 4; opacity: 1; }
@keyframes led { 50% { opacity: .2; } }
.tear { transition: transform .5s ease-in, opacity .5s ease-in; transform: translateY(-40px) rotate(-6deg); opacity: 0; }
`;

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text; // textContent => no HTML injection
  return node;
}

function row(left: string, right: string, cls = "row"): HTMLElement {
  const r = el("div", cls);
  r.append(el("span", undefined, left), el("span", undefined, right));
  return r;
}

/** "Google, Meta +3" */
function shortList(names: readonly string[], max: number): string {
  if (names.length === 0) return "no known tracker";
  const head = names.slice(0, max).join(", ");
  return names.length > max ? `${head} +${names.length - max}` : head;
}

function clip(text: string, n: number): string {
  const t = text.replace(/\s+/g, " ").trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
}

function stamp(t: number): string {
  const d = new Date(t);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export class DataReceipt {
  private enabled = false;
  private context: ReceiptContext = { organizations: [], categories: {} };
  private data: ReceiptData | null = null;
  private loaded = false;
  private collapsed = false;
  private host: HTMLElement | null = null;
  private shadow: ShadowRoot | null = null;
  private readonly site = location.host || location.hostname || "this page";
  private readonly key = STORE_PREFIX + (location.host || location.hostname);

  /** Turn the receipt on or off (the panel switch). */
  setEnabled(on: boolean): void {
    if (on === this.enabled) return;
    this.enabled = on;
    if (!on) {
      this.unmount();
      return;
    }
    void this.load().then(() => this.render());
  }

  /** Who is on the page right now — stamped onto the next item. */
  setContext(context: ReceiptContext): void {
    this.context = context;
  }

  /** A field was filled in (kind, visible label and length — never the value). */
  add(kind: DisclosureKind, label: string, chars: number): void {
    if (!this.enabled || chars <= 0) return;
    void this.load().then(() => {
      const now = Date.now();
      const data = (this.data ??= this.fresh(now));
      const id = `${kind}:${label}`;
      const known = data.items[id];
      const orgs = [...this.context.organizations];
      // Remember everyone who was present at any time this item was entered.
      const merged = known ? [...new Set([...known.organizations, ...orgs])] : orgs;
      data.items[id] = { kind, label, chars, organizations: merged, t: known?.t ?? now };
      for (const org of orgs) {
        const seen = new Set([...(data.categories[org] ?? []), ...(this.context.categories[org] ?? [])]);
        if (seen.size) data.categories[org] = [...seen];
      }
      data.updated = now;
      void this.save();
      this.collapsed = false;
      this.render(known ? { bump: id } : { fresh: id });
    });
  }

  /** Remove everything immediately (feature switched off). */
  destroy(): void {
    this.enabled = false;
    this.unmount();
  }

  // --- storage -----------------------------------------------------------------
  private fresh(now: number): ReceiptData {
    return { site: this.site, started: now, updated: now, items: {}, categories: {} };
  }

  private async load(): Promise<void> {
    if (this.loaded) return;
    this.loaded = true;
    try {
      const stored = (await browser.storage.local.get(this.key))[this.key] as ReceiptData | undefined;
      if (stored && Date.now() - stored.updated < EXPIRE_MS) this.data = stored;
      else if (stored) await browser.storage.local.remove(this.key);
    } catch {
      /* storage unavailable — keep the receipt for this page only */
    }
  }

  private async save(): Promise<void> {
    if (!this.data) return;
    try {
      await browser.storage.local.set({ [this.key]: this.data });
    } catch {
      /* ignore */
    }
  }

  private async tearOff(): Promise<void> {
    this.data = null;
    try {
      await browser.storage.local.remove(this.key);
    } catch {
      /* ignore */
    }
    const wrap = this.shadow?.querySelector(".paper");
    wrap?.classList.add("tear");
    window.setTimeout(() => this.unmount(), 520);
  }

  // --- view --------------------------------------------------------------------
  private mount(): ShadowRoot {
    if (this.shadow && this.host?.isConnected) return this.shadow;
    const host = document.createElement("div");
    host.id = ROOT_ID;
    // Inline styles on the host so the page cannot restyle or hide it easily.
    host.style.cssText = "all: initial; position: fixed; z-index: 2147483646;";
    const shadow = host.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = STYLE;
    shadow.appendChild(style);
    (document.body || document.documentElement).appendChild(host);
    this.host = host;
    this.shadow = shadow;
    return shadow;
  }

  private unmount(): void {
    this.host?.remove();
    this.host = null;
    this.shadow = null;
  }

  private render(highlight: { fresh?: string; bump?: string } = {}): void {
    const data = this.data;
    if (!this.enabled || !data || Object.keys(data.items).length === 0) {
      this.unmount();
      return;
    }
    const shadow = this.mount();
    shadow.querySelector(".wrap")?.remove();

    const items = Object.entries(data.items).sort((a, b) => a[1].t - b[1].t);
    const companies = [...new Set(items.flatMap(([, i]) => i.organizations))];

    const wrap = el("div", "wrap");
    const paper = el("div", `paper${this.collapsed ? " collapsed" : ""}`);
    if (highlight.fresh || highlight.bump) paper.classList.add("printing");

    // Toolbar: collapse + tear off.
    const bar = el("div", "bar");
    bar.append(el("span", "t", `🧾 ${items.length} item${items.length === 1 ? "" : "s"} · ${companies.length} compan${companies.length === 1 ? "y" : "ies"}`));
    bar.title = "Data receipt by Tracker Eye";
    const buttons = el("span");
    const toggle = el("button", undefined, this.collapsed ? "▴" : "▾");
    toggle.title = this.collapsed ? "Show the whole receipt" : "Fold the receipt away";
    toggle.addEventListener("click", () => {
      this.collapsed = !this.collapsed;
      this.render();
    });
    const tear = el("button", undefined, "✂");
    tear.title = "Throw this receipt away (deletes it from the extension)";
    tear.addEventListener("click", () => void this.tearOff());
    buttons.append(toggle, tear);
    bar.append(buttons);
    paper.append(bar);

    const scroll = el("div", "scroll");
    const head = el("div", "head");
    head.append(
      el("div", "title", "DATA RECEIPT"),
      el("div", "muted", data.site),
      el("div", "muted", stamp(data.started)),
    );
    scroll.append(head, el("hr", "rule"), row("ITEM YOU GAVE", "SIZE"));

    for (const [id, item] of items) {
      const block = el("div", "item");
      if (id === highlight.fresh) block.classList.add("new");
      if (id === highlight.bump) block.classList.add("bump");
      const name = NAME_BY_KIND.has(item.kind) || !item.label ? KIND_NAME[item.kind] : clip(item.label, 26);
      block.append(
        row(name, item.kind === "preferences" || item.kind === "account-link" || (item.kind === "gender" && item.chars === 1) ? "choice" : `${item.chars} ch`),
        el("div", "sub", `on page: ${shortList(item.organizations, 2)}`),
      );
      scroll.append(block);
    }

    scroll.append(
      el("hr", "rule"),
      row("ITEMS HANDED OVER", String(items.length)),
      row("COMPANIES ON THE PAGE", String(companies.length)),
      el("hr", "rule"),
      el("div", undefined, "WHAT SUCH COMPANIES TYPICALLY DO"),
    );

    const byCategory = new Map<TrackerCategory, string[]>();
    for (const org of companies) {
      const cats = data.categories[org]?.length ? data.categories[org] : (["unknown"] as TrackerCategory[]);
      for (const cat of cats) byCategory.set(cat, [...(byCategory.get(cat) ?? []), org]);
    }
    for (const cat of CATEGORY_ORDER) {
      const orgs = byCategory.get(cat);
      if (!orgs) continue;
      const block = el("div", "cat");
      const line = el("div");
      line.append(el("b", undefined, cat), document.createTextNode(` · ${shortList(orgs, 3)}`));
      block.append(line, el("div", "sub", PURPOSE[cat]));
      scroll.append(block);
    }
    if (companies.length === 0) scroll.append(el("div", "sub", "no known tracker company was seen"));

    scroll.append(
      el("hr", "rule"),
      row("PRICE", "0.00", "row big"),
      row("PAID WITH", "YOUR DATA", "row big"),
      el("hr", "rule"),
      el("div", "foot", "Made on your device by Tracker Eye. It counts characters; it never reads or sends what you typed."),
    );
    paper.append(scroll);

    const slot = el("div", `slot${highlight.fresh || highlight.bump ? " busy" : ""}`);
    wrap.append(paper, slot);
    shadow.append(wrap);

    // Keep the newest line in view while it prints.
    if (highlight.fresh) {
      // Scroll only the receipt itself, never the page underneath.
      const fresh = scroll.querySelector<HTMLElement>(".item.new");
      if (fresh) scroll.scrollTop = Math.max(0, fresh.offsetTop - 60);
    }
  }
}
