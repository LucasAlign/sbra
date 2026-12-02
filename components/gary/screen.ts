/**
 * Lets Ask Gary see and operate whatever page the member is on: read the
 * visible text and interactive elements, then click, type and pick options by
 * ref. Gary's own panel and dock (marked data-gary-ui) are never included.
 */

const REF_ATTR = "data-gary-ref";
const MAX_ELEMENTS = 140;
const MAX_TEXT = 5000;

// Clicks with these labels change things for other people or can't be undone.
const NEEDS_CONFIRMATION = /\b(send|submit|post|publish|approve|deny|reject|delete|remove|reset|sign ?out|log ?out|cancel event|archive|import|pay|confirm)\b/i;

const INTERACTIVE = "button, a[href], input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab], [role=link], [role=menuitem], [role=checkbox], [role=switch]";

const clean = (text: string | null | undefined) => (text ?? "").replace(/\s+/g, " ").trim();

function visible(el: Element) {
  if (el.closest("[data-gary-ui]")) return false;
  const html = el as HTMLElement;
  const rect = html.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) return false;
  const style = getComputedStyle(html);
  return style.visibility !== "hidden" && style.display !== "none" && Number(style.opacity) > 0.05;
}

function labelFor(el: HTMLElement): string {
  const aria = el.getAttribute("aria-label");
  if (aria) return clean(aria);
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) {
    const labelEl = (el.id ? document.querySelector(`label[for="${CSS.escape(el.id)}"]`) : null) ?? el.closest("label");
    let text = "";
    if (labelEl) {
      // The label's own words, without the text of the control(s) inside it.
      const copy = labelEl.cloneNode(true) as HTMLElement;
      copy.querySelectorAll("input, select, textarea").forEach((node) => node.remove());
      text = clean(copy.textContent);
    }
    return text || clean(el.getAttribute("placeholder")) || el.name || el.type;
  }
  return clean(el.innerText || el.textContent || el.getAttribute("title") || "").slice(0, 80);
}

/** The region to describe: an open dialog if there is one, else the page. */
function scope(): { root: HTMLElement; dialog: string | null } {
  const dialogs = [...document.querySelectorAll<HTMLElement>("[role=dialog], [aria-modal=true], dialog[open]")].filter(visible);
  const dialog = dialogs[dialogs.length - 1];
  if (dialog) return { root: dialog, dialog: clean(dialog.querySelector("h1, h2, h3")?.textContent) || "Dialog" };
  return { root: (document.querySelector(".app-shell, main") as HTMLElement) ?? document.body, dialog: null };
}

/** The page's title: its largest visible h1/h2 outside the sidebar and Gary's panel. */
function pageHeading() {
  let best: { text: string; size: number } | null = null;
  for (const h of document.querySelectorAll<HTMLElement>("h1, h2")) {
    if (h.closest("aside, nav, [role=dialog], [data-gary-ui]") || !visible(h)) continue;
    const size = parseFloat(getComputedStyle(h).fontSize);
    if (!best || size > best.size) best = { text: clean(h.textContent), size };
  }
  return best?.text ?? "";
}

export function readScreen(): string {
  document.querySelectorAll(`[${REF_ATTR}]`).forEach((el) => el.removeAttribute(REF_ATTR));
  const { root, dialog } = scope();
  const heading = pageHeading();

  const elements: Array<Record<string, unknown>> = [];
  let n = 0;
  for (const el of root.querySelectorAll<HTMLElement>(INTERACTIVE)) {
    if (elements.length >= MAX_ELEMENTS) break;
    if (!visible(el)) continue;
    const ref = `e${++n}`;
    el.setAttribute(REF_ATTR, ref);
    const entry: Record<string, unknown> = { ref, label: labelFor(el) };
    if ((el as HTMLButtonElement).disabled) entry.disabled = true;
    if (el instanceof HTMLSelectElement) {
      entry.kind = "dropdown";
      entry.value = clean(el.selectedOptions[0]?.textContent);
      entry.options = [...el.options].slice(0, 25).map((o) => clean(o.textContent));
    } else if (el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio")) {
      entry.kind = el.type;
      entry.checked = el.checked;
    } else if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
      entry.kind = "field";
      entry.value = el.type === "password" ? (el.value ? "••••" : "") : el.value.slice(0, 200);
    } else {
      entry.kind = el.tagName === "A" ? "link" : el.getAttribute("role") === "tab" ? "tab" : "button";
      const pressed = el.getAttribute("aria-pressed") ?? el.getAttribute("aria-selected");
      if (pressed === "true" || el.classList.contains("active")) entry.selected = true;
    }
    if (!entry.label) continue;
    elements.push(entry);
  }

  const full = visibleText(root);
  return JSON.stringify({ heading, dialog, text: full.slice(0, MAX_TEXT), elements, truncated: elements.length >= MAX_ELEMENTS || full.length > MAX_TEXT });
}

/** The page's visible words, minus dropdown options (listed with their element) and Gary's own UI. */
function visibleText(root: HTMLElement) {
  const parts: string[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const parent = node.parentElement;
      if (!parent || !node.nodeValue?.trim()) return NodeFilter.FILTER_REJECT;
      if (parent.closest("select, script, style, [data-gary-ui]")) return NodeFilter.FILTER_REJECT;
      const shown = typeof parent.checkVisibility === "function" ? parent.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) : parent.offsetParent !== null;
      return shown ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
    }
  });
  while (walker.nextNode()) parts.push(walker.currentNode.nodeValue!);
  return clean(parts.join(" "));
}

function find(ref: unknown) {
  return document.querySelector<HTMLElement>(`[${REF_ATTR}="${CSS.escape(String(ref))}"]`);
}

const stale = "That element isn't on screen anymore. Call read_screen again for fresh refs.";

export function clickRef(ref: unknown, confirmed: unknown): string {
  const el = find(ref);
  if (!el || !visible(el)) return stale;
  const label = labelFor(el);
  if ((el as HTMLButtonElement).disabled) return `"${label}" is disabled. Something required is probably missing; read_screen to check the form.`;
  if (NEEDS_CONFIRMATION.test(label) && confirmed !== true) {
    return `Not clicked: "${label}" needs the member's go-ahead. Ask them, then call click again with confirmed true.`;
  }
  el.scrollIntoView({ block: "center", behavior: "smooth" });
  el.click();
  return `Clicked "${label}".`;
}

function setNativeValue(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
}

export function fillRef(ref: unknown, text: unknown): string {
  const el = find(ref);
  if (!el || !visible(el)) return stale;
  if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) return "That element isn't a text field.";
  if (el.disabled || el.readOnly) return "That field can't be edited right now.";
  if (el.type === "password") return "I don't type passwords. The member should enter it themselves.";
  el.focus();
  setNativeValue(el, String(text ?? ""));
  return `Typed into "${labelFor(el)}".`;
}

export function chooseRef(ref: unknown, option: unknown): string {
  const el = find(ref);
  if (!el || !visible(el)) return stale;
  if (!(el instanceof HTMLSelectElement)) return "That element isn't a dropdown.";
  const wanted = clean(String(option ?? "")).toLowerCase();
  const match =
    [...el.options].find((o) => clean(o.textContent).toLowerCase() === wanted) ??
    [...el.options].find((o) => clean(o.textContent).toLowerCase().includes(wanted) || o.value.toLowerCase() === wanted);
  if (!match) return `No option like "${String(option)}". Options: ${[...el.options].map((o) => clean(o.textContent)).slice(0, 25).join(", ")}`;
  setNativeValue(el, match.value);
  return `Chose "${clean(match.textContent)}" in "${labelFor(el)}".`;
}
