export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Suavizado independiente de los FPS. */
export const damp = (a: number, b: number, rate: number, dt: number) => lerp(a, b, 1 - Math.exp(-rate * dt));
export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export const dampAngle = (a: number, b: number, rate: number, dt: number) => a + wrap(b - a) * (1 - Math.exp(-rate * dt));

/** Muelle sin rebote hacia un ángulo: arranca y frena suave. `lag` son los segundos que va por detrás. Devuelve el ángulo y su velocidad. */
export function springAngle(a: number, to: number, speed: number, lag: number, dt: number): [number, number] {
  // de muy lejos no corre más: así media vuelta no marea
  const w = 2 / lag, k = Math.exp(-w * dt), gap = clamp(wrap(a - to), -1.9, 1.9), pull = (speed + w * gap) * dt;
  return [a - gap + (gap + pull) * k, (speed - w * pull) * k];
}

/** Generador pseudoaleatorio con semilla: el mismo sitio siempre da el mismo resultado. */
export function random(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
