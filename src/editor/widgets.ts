import { icon } from "./names";

export type Child = Node | string | null | false | undefined;
/** Crea un elemento con sus propiedades y lo que lleva dentro. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<Omit<HTMLElementTagNameMap[K], "style">> & { style?: string; data?: string } = {}, ...children: Child[]) {
  const e = document.createElement(tag), { data, style, ...rest } = props;
  Object.assign(e, rest);
  if (style) e.style.cssText = style;
  if (data) e.dataset.k = data;
  e.append(...children.filter((c): c is Node | string => !!c || c === ""));
  return e;
}
export const num = (v: number, d = 1) => v.toLocaleString("es-ES", { maximumFractionDigits: d });
export function button(name: string, label: string, act: () => void, o: { on?: boolean; off?: boolean; bare?: boolean; key?: string; loud?: boolean } = {}) {
  const b = h("button", { onclick: act, disabled: !!o.off, title: o.key ? `${label} (${o.key})` : label, className: [o.on && "on", o.loud && "loud", o.bare && "bare"].filter(Boolean).join(" "), data: label }, name && icon(name), !o.bare && h("span", {}, label));
  if (o.bare) b.setAttribute("aria-label", label);
  if (o.on !== undefined) b.setAttribute("aria-pressed", String(o.on));
  return b;
}
/** Mando deslizante con su valor escrito al lado. Mientras se arrastra solo enseña; al soltar, aplica. */
export function slider(label: string, value: number, min: number, max: number, step: number, unit: string, set: (v: number, done: boolean) => void, shown = label) {
  const show = (v: number) => (unit === "%" ? String(Math.round(v * 100)) : String(Math.round(v * 100) / 100)), read = (s: string) => { const v = Number(s) / (unit === "%" ? 100 : 1); return Number.isFinite(v) && s !== "" ? Math.min(max, Math.max(min, v)) : Math.max(min, 0); };
  const bar = h("input", { type: "range", min: String(min), max: String(max), step: String(step), value: String(value), data: label }), box = h("input", { type: "number", min: show(min), max: show(max), step: show(step), value: show(value), data: `${label}#` });
  bar.setAttribute("aria-label", label); box.setAttribute("aria-label", `${label} (${unit})`);
  bar.oninput = () => { box.value = show(Number(bar.value)); set(Number(bar.value), false); }; bar.onchange = () => set(Number(bar.value), true);
  box.onchange = () => { const v = read(box.value); bar.value = String(v); box.value = show(v); set(v, true); };
  return h("div", { className: "slide" }, h("span", {}, shown), bar, h("label", {}, box, unit));
}
export function choice<T extends string | number>(label: string, list: [T, string, string?][], now: T, set: (v: T) => void, id = label) {
  const g = h("div", { className: "choice" }, ...list.map(([v, name, sign]) => { const b = h("button", { onclick: () => set(v), className: v === now ? "on" : "", title: name, data: `${id}${v}` }, sign ? icon(sign) : null, h("span", {}, name)); b.setAttribute("aria-pressed", String(v === now)); return b; }));
  g.setAttribute("role", "group"); g.setAttribute("aria-label", label);
  return h("div", { className: "field" }, label && h("span", {}, label), g);
}
export function check(label: string, on: boolean, set: (v: boolean) => void) { const c = h("input", { type: "checkbox", checked: on, data: label }); c.onchange = () => set(c.checked); return h("label", { className: "check" }, c, label); }
/** Catálogo con una foto de cada pieza. */
export function shelf<T extends string | number>(list: [T, string][], now: T, prefix: string, set: (v: T) => void, photo: (v: T) => string | undefined, kind = "") {
  return h("div", { className: `shelf ${kind}` }, ...list.map(([v, name]) => { const src = photo(v), b = h("button", { onclick: () => set(v), className: v === now ? "on" : "", title: name, data: `${prefix}${v}` }, src ? h("img", { src, alt: "" }) : null, h("span", {}, name)); b.setAttribute("aria-pressed", String(v === now)); return b; }));
}
/** Muestrario de colores, con uno libre al final. */
export function paints(label: string, now: string, list: string[], set: (c: string) => void) {
  const own = h("input", { type: "color", value: now, data: `${label}*` }), known = list.includes(now.toLowerCase());
  own.setAttribute("aria-label", `${label}: otro color`); own.title = "Otro color"; own.onchange = () => set(own.value);
  return h("div", { className: "field" }, h("span", {}, label), h("div", { className: "paints" }, ...list.map((c) => { const b = h("button", { onclick: () => set(c), style: `background:${c}`, className: c === now.toLowerCase() ? "on" : "", title: c, data: `${label}${c}` }); b.setAttribute("aria-label", `${label} ${c}`); b.setAttribute("aria-pressed", String(c === now.toLowerCase())); return b; }), h("label", { className: known ? "own" : "own on" }, own, h("span", {}, "Otro"))));
}
