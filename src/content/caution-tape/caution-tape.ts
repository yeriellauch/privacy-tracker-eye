// Caution tape — a speed bump *before* you type.
// -----------------------------------------------------------------------------
// The eye and the miners react while you are already typing, and then leave you
// with nothing to do. Caution tape steps in one moment earlier. When you click
// into a sensitive field (e-mail, phone, birthday, address, linked accounts,
// card or ID number) on a page that contacts tracking companies, yellow tape is
// stretched across the field, and a tag hangs off it:
//
//   ⚠ Before you type your e-mail address
//   This page has contacted 6 tracking companies: Google, Meta, Criteo +3.
//   What you can do: use an alias address …
//   This field is not marked as required — you may leave it empty.
//   [ Skip this field ]  [ Type anyway ]
//
// Typing simply rips the tape — it never blocks you. "Skip this field" moves you
// on to the next field. A tick box (e.g. "connect your account") is decided by
// the click itself, so there the tape goes up right after ticking — the form is
// not sent yet — and its button unticks the box again. Each kind of field is
// taped at most once per page, so it stays a speed bump and not a wall.
//
// HONESTY: the companies are the tracker organisations the extension actually
// observed on this page; "not required" is read from the field's own
// `required`/`aria-required` attributes; the hint is general advice for that
// kind of data, written by us.
//
// PRIVACY INVARIANT: this module looks at a field's type, label and attributes
// (via fields.ts) — never at its value.

import { describeField, isDisclosureField } from "../fields";
import type { DisclosureKind } from "../../shared/types";
import { ADVICE, FRIEND_ADVICE, FRIEND_PATTERN, type Advice } from "./advice";

const ROOT_ID = "tracker-eye-caution-tape";
/** Taping off anything less sensitive than an e-mail address would nag. */
const MIN_SENSITIVITY = 0.7;
const STRIP_H = 22;
const CARD_W = 330;

export interface TapeContext {
  /** The page is tracked (intensity above idle). */
  tracked: boolean;
  /** Tracker organisations on this page, heaviest first. */
  organizations: string[];
  /** How many tracker organisations there are in total. */
  total: number;
}

const STYLE = `
:host { all: initial; }
.layer { position: fixed; inset: 0; pointer-events: none; z-index: 2147483645; }
.strip {
  position: fixed; left: 0; top: 0; height: ${STRIP_H}px; box-sizing: border-box;
  background: #ffd21f; border-top: 3px solid #141414; border-bottom: 3px solid #141414;
  color: #141414; font: 800 10.5px/16px system-ui, -apple-system, "Segoe UI", sans-serif;
  letter-spacing: .08em; white-space: nowrap; overflow: hidden;
  box-shadow: 0 2px 6px rgba(0,0,0,.25); transform-origin: center;
  animation: stretch .38s cubic-bezier(.2,.8,.3,1) both;
  transition: transform .6s cubic-bezier(.5,0,.9,.6), opacity .6s ease-in;
}
.strip.b { animation-delay: .14s; }
@keyframes stretch { from { clip-path: inset(0 100% 0 0); } to { clip-path: inset(0 0 0 0); } }
.strip.torn { opacity: 0; }
.card {
  position: fixed; left: 0; top: 0; width: ${CARD_W}px; box-sizing: border-box;
  pointer-events: auto; background: #fffbea; color: #1d1d1d;
  border: 2px solid #141414; border-radius: 8px; padding: 10px 12px 10px;
  font: 13px/1.4 system-ui, -apple-system, "Segoe UI", sans-serif;
  box-shadow: 0 8px 24px rgba(0,0,0,.22);
  animation: drop .35s .25s cubic-bezier(.2,.9,.3,1.3) both;
  transition: opacity .3s ease, transform .3s ease;
}
.card::before {
  content: ""; position: absolute; left: 22px; width: 12px; height: 12px;
  background: #fffbea; border: 2px solid #141414; transform: rotate(45deg);
}
.card.below::before { top: -8px; border-right: 0; border-bottom: 0; }
.card.above::before { bottom: -8px; border-left: 0; border-top: 0; }
@keyframes drop { from { opacity: 0; transform: translateY(-8px) rotate(-2deg); } to { opacity: 1; transform: none; } }
.card.gone { animation: none; opacity: 0; transform: translateY(6px); pointer-events: none; }
.h { font-weight: 800; font-size: 13.5px; display: flex; gap: 6px; align-items: baseline; }
.h .sign { background: #ffd21f; border: 2px solid #141414; border-radius: 4px; padding: 0 4px; font-size: 12px; }
p { margin: 6px 0 0; }
.who b { white-space: nowrap; }
.tip { background: #fff; border-left: 4px solid #2f9e44; padding: 5px 8px; border-radius: 3px; }
.tip b { color: #2f7a3a; }
.opt { color: #555; font-size: 12px; }
.btns { display: flex; gap: 8px; justify-content: flex-end; margin-top: 9px; }
button {
  all: unset; cursor: pointer; font: 600 12.5px system-ui, -apple-system, sans-serif;
  padding: 5px 10px; border-radius: 6px; border: 1.5px solid #141414;
}
button.skip { background: #2f9e44; color: #fff; border-color: #2f9e44; }
button.skip:hover { background: #26843a; }
button.go { background: #fff; }
button.go:hover { background: #f1f1f1; }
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

function companies(orgs: readonly string[], total: number): string {
  const shown = orgs.slice(0, 3);
  const rest = Math.max(0, total - shown.length);
  return rest > 0 ? `${shown.join(", ")} +${rest} more` : shown.join(", ");
}

function isTickBox(field: EventTarget | null): field is HTMLInputElement {
  return field instanceof HTMLInputElement && (field.type === "checkbox" || field.type === "radio");
}

/**
 * What the tape goes across: the field itself, or for a tick box the whole
 * option row it sits in (a 16 px box is too small to tape off).
 */
function anchorRect(field: HTMLElement): DOMRect {
  let rect = field.getBoundingClientRect();
  if (!isTickBox(field)) return rect;
  let node = field.parentElement;
  for (let i = 0; i < 4 && node && node !== document.body; i++, node = node.parentElement) {
    rect = node.getBoundingClientRect();
    if (rect.width >= 240) break;
  }
  return rect;
}

function isRequired(field: HTMLElement): boolean {
  return (
    (field as HTMLInputElement).required === true ||
    field.getAttribute("aria-required") === "true"
  );
}

/** One taped-off field. */
interface Tape {
  field: HTMLElement;
  a: HTMLElement;
  b: HTMLElement;
  card: HTMLElement;
  /** True once the tape is coming off. */
  removing: boolean;
}

export class CautionTape {
  private enabled = false;
  private context: TapeContext = { tracked: false, organizations: [], total: 0 };
  /** Kinds already taped on this page — once each, then we trust you. */
  private readonly shownKinds = new Set<DisclosureKind | "friend">();
  private host: HTMLElement | null = null;
  private layer: HTMLElement | null = null;
  private active: Tape | null = null;
  private raf = 0;

  /** Attach the listeners (capturing, so a page cannot stop them). */
  install(): void {
    document.addEventListener("focusin", this.onFocusIn, true);
    document.addEventListener("focusout", this.onFocusOut, true);
    document.addEventListener("input", this.onInput, true);
    document.addEventListener("change", this.onInput, true);
  }

  setEnabled(on: boolean): void {
    if (on === this.enabled) return;
    this.enabled = on;
    if (!on) this.destroy();
  }

  setContext(context: TapeContext): void {
    this.context = context;
  }

  /** Remove everything immediately (feature switched off). */
  destroy(): void {
    this.active = null;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.host?.remove();
    this.host = null;
    this.layer = null;
  }

  // --- events ----------------------------------------------------------------
  private readonly onFocusIn = (event: Event): void => {
    const field = event.target;
    if (!this.enabled || !isDisclosureField(field)) return;
    if (this.active?.field === field) return;
    if (this.active) this.remove(this.active, false);
    if (isTickBox(field)) return; // taped after the tick instead, see onInput
    this.maybeTape(field);
  };

  private readonly onInput = (event: Event): void => {
    const field = event.target;
    // Typing rips the tape. It never blocks anything.
    if (this.active && field === this.active.field) {
      if (!isTickBox(field)) this.remove(this.active, true);
      else if (!(field as HTMLInputElement).checked) this.remove(this.active, false);
      return;
    }
    if (!this.enabled || !isDisclosureField(field) || !isTickBox(field)) return;
    if (!(field as HTMLInputElement).checked) return;
    if (this.active) this.remove(this.active, false);
    this.maybeTape(field);
  };

  /** Tape the field off if it is sensitive, the page is tracked, and it is new. */
  private maybeTape(field: HTMLElement): void {
    const { tracked, organizations, total } = this.context;
    if (!tracked || organizations.length === 0) return; // honest: nobody seen, no tape

    const info = describeField(field);
    if (info.sensitivity < MIN_SENSITIVITY) return;
    const friend = info.kind === "email" && FRIEND_PATTERN.test(info.label);
    const advice: Advice | undefined = friend ? FRIEND_ADVICE : ADVICE[info.kind];
    if (!advice) return;
    const once = friend ? "friend" : info.kind;
    if (this.shownKinds.has(once)) return;
    this.shownKinds.add(once);

    this.active = this.build(field, advice, organizations, total);
    this.loop();
  }

  private readonly onFocusOut = (event: Event): void => {
    const tape = this.active;
    if (!tape || event.target !== tape.field) return;
    // Wait a tick: focus may just be moving to one of the card's buttons.
    window.setTimeout(() => {
      if (this.active === tape && document.activeElement !== tape.field) this.remove(tape, false);
    }, 0);
  };

  // --- building --------------------------------------------------------------
  private ensureLayer(): HTMLElement {
    if (this.layer && this.host?.isConnected) return this.layer;
    const host = document.createElement("div");
    host.id = ROOT_ID;
    host.style.cssText = "all: initial; position: fixed; z-index: 2147483645;";
    const shadow = host.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = STYLE;
    const layer = el("div", "layer");
    shadow.append(style, layer);
    (document.body || document.documentElement).appendChild(host);
    this.host = host;
    this.layer = layer;
    return layer;
  }

  private build(field: HTMLElement, advice: Advice, orgs: string[], total: number): Tape {
    const layer = this.ensureLayer();
    const n = Math.max(total, orgs.length);
    const banner = ` ⚠ CAUTION · ${n} TRACKING COMPAN${n === 1 ? "Y" : "IES"} ON THIS PAGE `;
    const a = el("div", "strip a", banner.repeat(8));
    const b = el("div", "strip b", banner.repeat(8));

    const card = el("div", "card below");
    // Clicking the card must not take focus away from the field.
    card.addEventListener("mousedown", (e) => e.preventDefault());

    const h = el("div", "h");
    const heading = isTickBox(field) ? `Think twice about ${advice.noun}` : `Before you type ${advice.noun}`;
    h.append(el("span", "sign", "⚠"), el("span", undefined, heading));
    const who = el("p", "who");
    who.append(
      document.createTextNode(`This page has contacted ${n} tracking compan${n === 1 ? "y" : "ies"}: `),
      el("b", undefined, companies(orgs, n)),
      document.createTextNode("."),
    );
    const tip = el("p", "tip");
    tip.append(el("b", undefined, "What you can do: "), document.createTextNode(advice.tip));
    card.append(h, who, tip);
    if (!isRequired(field)) {
      const leave = isTickBox(field) ? "unticked" : "empty";
      card.append(el("p", "opt", `This field is not marked as required — you may leave it ${leave}.`));
    }

    const tick = isTickBox(field);
    const btns = el("div", "btns");
    const skip = el("button", "skip", tick ? "Untick it" : "Skip this field");
    const go = el("button", "go", tick ? "Keep it" : "Type anyway");
    btns.append(skip, go);
    card.append(btns);
    layer.append(a, b, card);

    const tape: Tape = { field, a, b, card, removing: false };
    skip.addEventListener("click", () => (tick ? this.untick(tape) : this.skip(tape)));
    go.addEventListener("click", () => {
      this.remove(tape, true);
      field.focus();
    });
    return tape;
  }

  /** Take back a tick (the page hears about it like a normal click). */
  private untick(tape: Tape): void {
    this.remove(tape, false);
    const box = tape.field as HTMLInputElement;
    if (box.checked) box.click();
  }

  /** Move on to the next field of the form (or just leave this one). */
  private skip(tape: Tape): void {
    this.remove(tape, false);
    const scope: ParentNode = (tape.field as HTMLInputElement).form ?? document;
    const fields = Array.from(scope.querySelectorAll<HTMLElement>("input, select, textarea")).filter(
      (f) => isDisclosureField(f) && !(f as HTMLInputElement).disabled && f.getClientRects().length > 0,
    );
    const next = fields[fields.indexOf(tape.field) + 1];
    if (next) next.focus();
    else tape.field.blur();
  }

  /** Take the tape down: ripped (typed through) or folded away. */
  private remove(tape: Tape, ripped: boolean): void {
    if (tape.removing) return;
    tape.removing = true;
    if (this.active === tape) this.active = null;
    tape.card.classList.add("gone");
    for (const [strip, dir] of [[tape.a, -1], [tape.b, 1]] as const) {
      const base = strip.style.transform;
      strip.classList.add("torn");
      strip.style.transform = ripped
        ? `${base} translateY(${30 * dir}px) rotate(${14 * dir}deg) scaleX(.6)`
        : `${base} scaleX(0)`;
    }
    window.setTimeout(() => {
      tape.a.remove();
      tape.b.remove();
      tape.card.remove();
    }, 650);
  }

  // --- layout loop -------------------------------------------------------------
  private loop(): void {
    if (this.raf) return;
    const tick = () => {
      const tape = this.active;
      if (!tape) {
        this.raf = 0;
        return;
      }
      if (!tape.field.isConnected) {
        this.remove(tape, false);
        this.raf = 0;
        return;
      }
      this.place(tape);
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  private place(tape: Tape): void {
    const r = anchorRect(tape.field);
    const vw = document.documentElement.clientWidth || window.innerWidth;
    const vh = document.documentElement.clientHeight || window.innerHeight;

    // Two strips crossing the field like an X, a little wider than the field.
    const w = Math.max(r.width + 28, 170);
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const angle = (Math.atan2(Math.min(r.height, 40) * 0.55, w) * 180) / Math.PI;
    for (const [strip, sign] of [[tape.a, 1], [tape.b, -1]] as const) {
      strip.style.width = `${w}px`;
      strip.style.transform = `translate(${cx - w / 2}px, ${cy - STRIP_H / 2}px) rotate(${sign * angle}deg)`;
    }

    // The tag hangs below the field, or above it when there is no room.
    const cardH = tape.card.offsetHeight || 170;
    const below = r.bottom + 12 + cardH < vh || r.top - 12 - cardH < 0;
    tape.card.classList.toggle("below", below);
    tape.card.classList.toggle("above", !below);
    const left = Math.min(Math.max(8, r.left), vw - CARD_W - 8);
    const top = below ? r.bottom + 12 : r.top - 12 - cardH;
    tape.card.style.left = `${left}px`;
    tape.card.style.top = `${top}px`;
  }
}
