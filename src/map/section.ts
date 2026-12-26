import { Surface } from "../world/data";
import type { Street as Edge, StreetMap } from "../world/streets";
import { BAYS, bayRow, type Parking, type Space } from "./bays";
import { pointsOf as points } from "./graph";
import { GROUNDS, type Bay, type Ground, type Side } from "./edits";
import { paving, type Paving, type Shift, type Stripe } from "./repave";
import { along, boxOf, mitres, quad, type Box, type Pt } from "./shapes";

const STEP = 1.5, REACH = 9, CORNER = 5;
const TAR = Surface.Asphalt, WALKS = new Set<Surface>([Surface.Sidewalk, Surface.Plaza]);
const every = (...no: Surface[]) => new Set([Surface.Base, Surface.Asphalt, Surface.Sidewalk, Surface.Grass, Surface.Plaza, Surface.Pitch, Surface.Water, Surface.Track, Surface.Cycle, Surface.Rail, Surface.Yard].filter((s) => !no.includes(s)));
/** Modelo de acera de cada calle: el mismo reparto que hace tools/ground.py. */
export const slabOf = (name: string) => ([...name].reduce((a, c) => a + c.codePointAt(0)!, 0) * 13) % 251;

/** Cómo se pone un suelo junto a una calle: la acera y el firme llevan el modelo que le toca a ella. */
export const finish = (g: Ground, slab: number) => { const { cls, floor, color, variant } = GROUNDS[g]; return { cls, floor, color, variant: variant >= 0 ? variant : cls === TAR ? [0, 0, 2, 3][slab % 4] : slab }; };

/** Perfil de un lado en un punto: fondo del aparcamiento, borde exterior de la acera y qué hay detrás. Con `cross`, desemboca otra calle. */
interface Cut { bay: number; out: number; beyond: Surface; cross: boolean }
export interface Profile { /** Puntos medidos, los metros recorridos y la dirección hacia la derecha en cada uno. */ line: Pt[]; cum: number[]; right: Pt[]; cuts: [Cut[], Cut[]]; /** Lo que tiene la calle ahora. */ now: { bay: Bay; walk: number }[] }
/** Resultado de rehacer una calle. */
export interface Layout { ground: Paving[]; stripes: Stripe[]; cars: Parking[]; spaces: Space[]; box: Box; /** Farolas, señales y árboles; coches y rayas de aparcamiento. */ things: Shift; parked: Shift }

/** Puntos de una calle cada metro y medio, con sus vértices. */
function dense(p: Pt[]) {
  const out: { q: Pt; bend: boolean }[] = [{ q: p[0], bend: true }];
  for (let i = 1; i < p.length; i++) {
    const [ax, az] = p[i - 1], [bx, bz] = p[i], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / STEP));
    for (let k = 1; k <= n; k++) out.push({ q: [ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n], bend: k === n });
  }
  return out;
}
const mode = <T>(list: T[]): T => { const n = new Map<T, number>(); let best = list[0]; for (const v of list) { n.set(v, (n.get(v) ?? 0) + 1); if (n.get(v)! > n.get(best)!) best = v; } return best; };
const median = (list: number[]) => (list.length ? [...list].sort((a, b) => a - b)[list.length >> 1] : 0);
export { points };

/** Sigue la misma calle más allá de cada punta, si solo hay una: así las cintas de dos tramos seguidos casan en la esquina. */
function tips(m: StreetMap, e: Edge): [Pt | null, Pt | null] {
  return [e.a, e.b].map((node, k): Pt | null => {
    const [x, z] = k ? e.p.slice(-2) : e.p, next = m.near(x, z, 12).filter((o) => o !== e && (o.a === node || o.b === node));
    if (next.length !== 1) return null;
    const p = points(next[0]);
    return next[0].a === node ? p[1] : p[p.length - 2];
  }) as [Pt | null, Pt | null];
}

/** Mide la calle sobre el mapa de clases original. */
export function measure(m: StreetMap, e: Edge, floor: (x: number, z: number) => Surface): Profile {
  const p = points(e), d = dense(p), n = mitres(d.map((q) => q.q)), half = e.w / 2, others = m.near(p[0][0], p[0][1], e.len + 30).filter((o) => o !== e);
  const cuts = [1, -1].map((side) => {
    const raw = d.map(({ q }, i) => {
      const at = (r: number): Pt => [q[0] + n[i][0] * r * side, q[1] + n[i][1] * r * side];
      let r = Math.max(0.3, half - 0.6);
      while (r < half + REACH && floor(...at(r)) === TAR) r += 0.25;
      const tar = r;
      while (r < half + REACH + 4 && WALKS.has(floor(...at(r)))) r += 0.25;
      const [x, z] = at(half + 1), cross = others.some((o) => near(o, x, z) < o.w / 2 + 0.3);
      return { tar, out: r, beyond: floor(...at(r + 0.8)), cross };
    });
    // hay fila de aparcamiento donde el asfalto pasa del ancho de la calzada durante varios metros
    const wide = raw.map((c) => !c.cross && c.tar > half + 1.5), deep = new Array<number>(raw.length).fill(0);
    for (let i = 0; i < raw.length;) {
      if (!wide[i]) { i++; continue; }
      let j = i; while (j < raw.length && wide[j]) j++;
      if (j - i > 2) deep.fill(Math.min(median(raw.slice(i, j).map((c) => c.tar)) - half, REACH), i, j);
      i = j;
    }
    return raw.map((c, i): Cut => {
      const around = raw.slice(Math.max(0, i - 3), i + 4);
      return { bay: deep[i], out: Math.max(half + deep[i], median(around.map((o) => o.out))), beyond: mode(around.map((o) => (o.beyond === TAR || WALKS.has(o.beyond) ? Surface.Base : o.beyond))), cross: c.cross };
    });
  }) as [Cut[], Cut[]];
  const now = cuts.map((side) => {
    const open = side.filter((c) => !c.cross), bays = open.filter((c) => c.bay > 0), depth = median(bays.map((c) => c.bay));
    return { bay: (bays.length < open.length * 0.4 ? "no" : depth > 3.4 ? "bateria" : "linea") as Bay, walk: Math.round(Math.max(0, median(open.map((c) => c.out - half - c.bay))) * 10) / 10 };
  });
  const line = d.map((q) => q.q);
  return { line, cum: run(line), right: n, cuts, now };
}
const run = (line: Pt[]) => { const cum = [0]; line.forEach((q, i) => i && cum.push(cum[i - 1] + Math.hypot(q[0] - line[i - 1][0], q[1] - line[i - 1][1]))); return cum; };
/** Distancia de un punto al eje de una calle. */
export function near(o: Edge, x: number, z: number) {
  let best = Infinity;
  for (let i = 2; i < o.p.length; i += 2) {
    const ax = o.p[i - 2], az = o.p[i - 1], dx = o.p[i] - ax, dz = o.p[i + 1] - az, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}

/** Metros que una calle comparte con la calzada de las que cruza en una punta. La que sigue recta al otro lado no cuenta. */
function clearance(m: StreetMap, e: Edge, end: boolean) {
  const node = end ? e.b : e.a, line = end ? points(e).reverse() : points(e), out = (o: Edge, last: boolean): Pt => { const p = last ? points(o).reverse() : points(o), l = Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]) || 1; return [(p[1][0] - p[0][0]) / l, (p[1][1] - p[0][1]) / l]; }, mine = out(e, end);
  const across = m.near(line[0][0], line[0][1], 12).filter((o) => o !== e && (o.a === node || o.b === node) && (() => { const u = out(o, o.a !== node); return u[0] * mine[0] + u[1] * mine[1] > -0.8; })());
  if (!across.length) return 0;
  for (const q of along(line, 0.25, 0)) if (across.every((o) => near(o, q.x, q.z) > o.w / 2)) return q.s;
  return e.len;
}

export interface Wish { w: number; l?: Side; r?: Side; gone?: Ground; /** Metros que se le quitan en cada punta, y el suelo que queda ahí. */ ends?: [number, number]; rest?: Ground; /** Metros que se aparta hacia la derecha en cada punto, y si las aceras se van con ella. */ off?: number[]; carry?: 1; /** Está girada. */ turned?: boolean }

/**
 * Rehace una calle con otras medidas. Trabaja por secciones: en cada una sabe dónde acababan el asfalto y la acera y dónde
 * tienen que acabar. Donde desemboca otra calle no toca nada de ese lado. En una calle nueva no hay nada medido.
 */
export function layout(m: StreetMap, e: Edge, wish: Wish, old: Profile | null, gate: (x: number, z: number) => boolean): Layout {
  const d = dense(points(e)), line = d.map((q) => q.q), [from, to] = tips(m, e), n = mitres([...(from ? [from] : []), ...line, ...(to ? [to] : [])]).slice(from ? 1 : 0).slice(0, line.length);
  const w0 = old ? e.w : 0, half = wish.w / 2, grow = half - w0 / 2, slab = slabOf(e.n), at = (i: number, r: number): Pt => [line[i][0] + n[i][0] * r, line[i][1] + n[i][1] * r];
  const tar: Pt[][] = [], walk: Pt[][] = [], wider: Pt[][] = [], back = new Map<Surface, Pt[][]>(), stripes: Stripe[] = [], cars: Parking[] = [], spaces: Space[] = [], lost: Pt[][] = [];
  // las distancias se siguen midiendo desde el eje original: una calle apartada tiene un lado más hondo y otro menos
  const cum = run(line), off = wish.off && !wish.gone ? wish.off : line.map(() => 0), carry = !!wish.carry && off.some((v) => Math.abs(v) > 0.02);
  // girada, cada sección la corta en diagonal: ahí mide más
  const lean = line.map((_, i) => { const a = Math.max(0, i - 1), b = Math.min(line.length - 1, i + 1); return wish.turned && b > a ? Math.hypot(1, (off[b] - off[a]) / (cum[b] - cum[a] || 1)) : 1; });
  const [head, tail] = wish.ends ?? [0, 0], span: Pt = wish.gone ? [Infinity, Infinity] : [head, cum[cum.length - 1] - tail], kept = (s: number) => s > span[0] - 1e-6 && s < span[1] + 1e-6;
  // lo que se quita empieza donde acaba la calzada de las calles con las que se cruza
  const mouth: Pt = old && (wish.gone || head || tail) ? [clearance(m, e, false), cum[cum.length - 1] - clearance(m, e, true)] : [0, Infinity];
  const others = old ? [] : m.near(line[0][0], line[0][1], cum[cum.length - 1] + 30).filter((o) => o !== e);
  const plan = ([1, -1] as const).map((side) => {
    const want = (side > 0 ? wish.r : wish.l) ?? {}, now = old?.cuts[side > 0 ? 0 : 1];
    const cross = line.map((_, i) => now ? now[i].cross : others.some((o) => near(o, ...at(i, side * (half + 1))) < o.w / 2 + 0.3));
    /** Dónde acaba la acera: lo pedido, lo que medía o, si no, donde acababa. */
    const edge = (out0: number, tar0: number, tar1: number) => (want.walk !== undefined ? tar1 + want.walk : carry ? tar1 + out0 - tar0 : Math.max(out0, tar1));
    const s = line.map((_, i) => {
      const was = now?.[i] ?? { bay: 0, out: 0, beyond: Surface.Base, cross: cross[i] };
      // las filas nuevas dejan libres las esquinas
      const corner = !!want.bay && cross.some((c, k) => c && Math.abs(cum[k] - cum[i]) < CORNER);
      const bay = want.bay ? (want.bay === "no" || corner ? 0 : BAYS[want.bay].deep) : was.bay, tar1 = half * lean[i] + off[i] * side + bay, tar0 = w0 / 2 + was.bay;
      return { cross: cross[i], tar0, out0: was.out, beyond: was.beyond, bay, tar1, out1: edge(was.out, tar0, tar1) };
    });
    for (let i = 1; i < line.length; i++) {
      const a = s[i - 1], b = s[i], c = a.bay <= b.bay ? a : b;
      let t0 = 0, t1 = 1;
      const strip = (list: Pt[][], [p0, q0]: Pt, [p1, q1]: Pt) => {
        if (Math.max(p1 - p0, q1 - q0) <= 0.02) return;
        const mid = (p: number, q: number, t: number): Pt => { const a = at(i - 1, p * side), b = at(i, q * side); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }, p2 = Math.max(p0, p1), q2 = Math.max(q0, q1);
        list.push(...quad(mid(p0, q0, t0), mid(p0, q0, t1), mid(p2, q2, t1), mid(p2, q2, t0)));
      };
      /** Una medida en los dos extremos de la sección. */
      const both = (f: (tar1: number, shift: number, half: number) => number): Pt => [i - 1, i].map((k) => f(half * lean[k] + off[k] * side + c.bay, off[k] * side, half * lean[k])) as Pt, flat = (r: number): Pt => [r, r];
      // una sección en la que empieza o acaba la calle se hace a trozos
      const l = cum[i] - cum[i - 1] || 1, stops = [0, ...[...span, ...mouth].map((s) => (s - cum[i - 1]) / l).filter((t) => t > 1e-3 && t < 1 - 1e-3).sort((p, q) => p - q), 1];
      for (let k = 1; k < stops.length; k++) {
        t0 = stops[k - 1]; t1 = stops[k];
        const middle = cum[i - 1] + (l * (t0 + t1)) / 2;
        if (!kept(middle)) { if (middle > mouth[0] && middle < mouth[1]) strip(lost, flat(0), flat(a.cross || b.cross ? w0 / 2 : c.out0 + 0.4)); continue; }
        strip(tar, both((_, o, w) => Math.max(0, o - w)), a.cross || b.cross ? both((_, o, w) => w + o) : both((t) => t));
        if (a.cross || b.cross) continue;
        const q = back.get(c.beyond) ?? []; back.set(c.beyond, q);
        const end = both((t) => edge(c.out0, c.tar0, t));
        if (end.some((o) => c.out0 > o + 0.05)) strip(q, end, end.map((o) => (c.out0 > o + 0.05 ? c.out0 + 0.8 : o)) as Pt);
        if (want.walk !== undefined || carry) strip(walk, both((t) => t), end); else strip(wider, both((t) => t), both((t) => Math.max(c.tar0 + 0.3, Math.min(c.out0, t))));
      }
    }
    if (want.bay && want.bay !== "no" && !wish.gone) {
      // una fila por cada frente seguido
      for (let i = 0; i < s.length;) {
        const open = (k: number) => k < s.length && s[k].bay && !s[k].cross && kept(cum[k]);
        if (!open(i)) { i++; continue; }
        let j = i; while (open(j + 1)) j++;
        const front = Array.from({ length: j - i + 1 }, (_, k) => at(i + k, side * half * lean[i + k] + off[i + k]));
        if (front.length > 2) { const r = bayRow(front, side, want.bay, 0.85, `${e.p[0]},${e.p[1]},${side},${i}`, (x, z) => !gate(x, z), e.o ? 1 : side); cars.push(...r.cars); stripes.push(...r.stripes); spaces.push(...r.spaces); }
        i = j + 1;
      }
    }
    return { s, want };
  });

  const ground: Paving[] = [], lay = (g: Ground, pieces: Pt[][], over: Set<Surface>, marks = false) => { if (pieces.length) { ground.push(paving({ ...finish(g, slab), pieces, over, marks })); } };
  const natural = (s: Surface): Ground => (Object.keys(GROUNDS) as Ground[]).find((k) => (GROUNDS[k].floor ?? GROUNDS[k].cls) === s) ?? "tierra";
  lay(wish.gone ?? wish.rest ?? "tierra", lost, every(Surface.Water, Surface.Rail));
  if (!wish.gone) {
    for (const [s, pieces] of back) lay(natural(s), pieces, new Set([TAR, ...WALKS]));
    // la acera de una calle nueva no tapa el asfalto de las que cruza
    lay("acera", walk, old ? every(Surface.Water, Surface.Rail) : every(TAR, Surface.Water, Surface.Rail));
    lay("acera", wider, new Set([TAR]));
    lay("asfalto", tar, every(TAR), true);
  }

  /** Dónde cae un punto: sección, lado y distancia al eje. */
  const find = (x: number, z: number) => {
    let best = Infinity, i = 0, k = 0;
    for (let j = 1; j < line.length; j++) { const [ax, az] = line[j - 1], dx = line[j][0] - ax, dz = line[j][1] - az, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), q = Math.hypot(x - ax - dx * t, z - az - dz * t); if (q < best) { best = q; i = j; k = t; } }
    const [ax, az] = line[i - 1], dx = line[i][0] - ax, dz = line[i][1] - az, l = Math.hypot(dx, dz) || 1, side = dx * (z - az) - dz * (x - ax) >= 0 ? 1 : -1, beyond = (i === 1 && (x - ax) * dx + (z - az) * dz < -0.3 * l) || (i === line.length - 1 && k === 1 && (x - line[i][0]) * dx + (z - line[i][1]) * dz > 0.3 * l);
    const c = plan[side > 0 ? 0 : 1], push = (r: number): Pt => [x + (-dz / l) * side * (r - best), z + (dx / l) * side * (r - best)];
    return beyond ? null : { cut: !kept(cum[i - 1] + (cum[i] - cum[i - 1]) * k), r: best, c: c.s[i], want: c.want, push, shift: (off[i - 1] + (off[i] - off[i - 1]) * k) * side };
  };
  const things: Shift = (x, z) => {
    const f = find(x, z);
    if (!f || f.c.cross || f.r > f.c.out0 + 0.6 && f.r > f.c.tar1 + 0.4 || f.cut) return undefined;
    // lo que ya estaba en la calzada, como los hitos, se queda
    if (old && f.r < f.c.tar0 - 0.3) return Math.abs(f.shift) > 0.02 ? f.push(f.r + f.shift) : undefined;
    const edge = f.c.tar1 + 0.35, r = old && f.r <= f.c.out0 + 0.6 ? f.c.tar1 + (f.r - f.c.tar0) : Math.max(f.r, edge), end = Math.max(edge, f.c.out1 - 0.2);
    const to = Math.min(end, Math.max(edge, r));
    return Math.abs(to - f.r) < 0.05 ? undefined : f.push(to);
  };
  const parked: Shift = (x, z) => {
    const f = find(x, z);
    if (!f || (old ? f.r > f.c.tar0 + 0.6 : f.r > f.c.out1)) return undefined;
    const moved = Math.abs(f.shift) > 0.02;
    // lo pintado en la calzada va con ella; en la boca de otra calle, solo lo que es de esta
    if (f.r < w0 / 2 - (f.c.cross ? 0.2 : 1)) return moved ? f.push(f.r + f.shift) : undefined;
    if (f.c.cross) return undefined;
    if (f.cut || f.want.bay || !old) return null;
    const by = f.shift + (f.c.tar0 > w0 / 2 + 1 ? grow : 0);
    return Math.abs(by) > 0.02 ? f.push(f.r + by) : undefined;
  };
  const reach = Math.max(...plan.flatMap((q) => q.s.flatMap((c) => [c.out0, c.out1])));
  return { ground, stripes, cars, spaces, box: boxOf(line, reach + 1.5), things, parked };
}
