"""Convierte las capturas en láminas entintadas en sepia. Uso: python3 tools/galeria/entintar.py carpeta salida [ancho]"""
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, label, maximum_filter, uniform_filter

# por debajo, no hay nada dibujado: es cielo
SKY = 1.7e-4
# de la tinta al papel
RAMP = np.array([[28, 17, 10], [74, 46, 25], [128, 84, 46], [184, 134, 80], [226, 184, 126], [246, 224, 180], [252, 240, 212]], float)


def smooth(img, r):
    """Kuwahara: cada píxel toma la media del cuadrante más uniforme. Aplana el color sin borrar los bordes."""
    lum = img.mean(2)
    best, out = np.full(lum.shape, np.inf), img.copy()
    size = r + 1
    for oy in (-1, 1):
        for ox in (-1, 1):
            origin = (oy * (r // 2), ox * (r // 2))
            mean = uniform_filter(lum, size, origin=origin)
            var = uniform_filter(lum * lum, size, origin=origin) - mean * mean
            pick = var < best
            best = np.where(pick, var, best)
            for k in range(3):
                out[..., k] = np.where(pick, uniform_filter(img[..., k], size, origin=origin), out[..., k])
    return out


def solid(mask, least):
    """Quita los trazos sueltos: un bordillo lejano, más fino que un píxel, sale a puntos."""
    marks, _ = label(mask, np.ones((3, 3)))
    keep = np.bincount(marks.ravel()) >= least
    keep[0] = False
    return keep[marks]


def ink(img, w, scale):
    """Trazo: siluetas y aristas por la profundidad, y dibujo de las fachadas por el color."""
    d = max(1, round(scale))
    bend = lambda a, ax: np.abs(np.roll(a, d, ax) + np.roll(a, -d, ax) - 2 * a)
    crease = np.maximum(bend(w, 0), bend(w, 1)) / np.maximum(w, 1e-5)
    # de cerca el trazo es grueso; a lo lejos se afina para no emborronar
    near = np.clip(w * 60, 0, 1)
    line = np.clip((crease - 0.012) / 0.03, 0, 1) * (0.35 + 0.65 * np.clip(w * 160, 0, 1))
    bold = np.clip((crease - 0.10) / 0.12, 0, 1) * near
    bold *= solid(bold > 0.2, 90 * scale * scale)
    line *= 0.35 + 0.65 * solid(line > 0.2, 60 * scale * scale)
    line = np.maximum(line, maximum_filter(bold, size=2 * d + 1))
    lum = gaussian_filter(img.mean(2), 0.8 * scale)
    gy, gx = np.gradient(lum)
    detail = np.clip((np.hypot(gx, gy) * scale - 13) / 26, 0, 1) * 0.6 * (w > SKY)
    return np.clip(np.maximum(line, detail), 0, 1)


def grade(img, w):
    lum = (img @ [0.3, 0.59, 0.11]) / 255
    lo, hi = np.percentile(lum, [1, 98.5])
    t = np.clip((lum - lo) / max(hi - lo, 0.05), 0, 1) ** 0.92
    # tintas planas, con el salto entre una y otra suavizado
    n = 7
    s = t * n
    f = s - np.floor(s)
    t = (np.floor(s) + np.clip((f - 0.5) * 4 + 0.5, 0, 1)) / n * 0.75 + t * 0.25
    x = t * (len(RAMP) - 1)
    sepia = np.stack([np.interp(x, np.arange(len(RAMP)), RAMP[:, k]) for k in range(3)], -1)
    # conserva parte del color propio, llevado hacia el ocre
    tone = img - img.mean(2, keepdims=True)
    tone[..., 2] = np.minimum(tone[..., 2], 0) * 0.8 + np.maximum(tone[..., 2], 0) * 0.15
    out = sepia + tone * 0.62
    sky = w <= SKY
    if sky.any() and np.median(lum[sky]) > 0.4:
        # el fuego y el humo no dejan profundidad: de día se reconocen por no ser azules ni blancos
        warm = img[..., 0] - img[..., 2]
        sky &= ~((warm > 40) | ((warm > -45) & (img.max(2) < 200)))
    if sky.any():
        # cielo de papel: más claro hacia el horizonte, con las nubes recortadas
        rows = np.linspace(0, 1, img.shape[0])[:, None, None]
        dark = lum[sky].mean() < 0.3
        base = (RAMP[1] * 1.0, RAMP[3] * 0.92) if dark else (np.array([238, 205, 148.]), np.array([252, 238, 208.]))
        paper = base[0] * (1 - np.clip(rows * 1.7, 0, 1)) + base[1] * np.clip(rows * 1.7, 0, 1)
        cloud = np.clip((img.min(2) - (60 if dark else 205)) / 14, 0, 1)[..., None]
        out = np.where(sky[..., None], paper * (1 - cloud) + (paper * 0.6 + np.array([255, 248, 230]) * 0.4) * cloud, out)
    return out


def sheet(job):
    src, out, width = job
    img = np.asarray(Image.open(src).convert("RGB"), float)
    p = np.asarray(Image.open(str(src).replace("_color", "_depth")).convert("RGB"), float) / 255
    w = p @ [1, 1 / 255, 1 / 65025]
    scale = img.shape[1] / 1920
    # el inverso de la distancia vale 1 en el plano cercano; el cielo, casi 0
    line = ink(img, w, scale)
    flat = smooth(smooth(img, round(4 * scale)), round(3 * scale))
    art = grade(flat, w)
    art = art * (1 - line[..., None]) + RAMP[0] * line[..., None]
    # viñeta ligera y grano de papel
    h, k = img.shape[:2]
    y, x = np.mgrid[-1:1:h * 1j, -1:1:k * 1j]
    art *= (1 - 0.16 * np.clip(x * x + y * y - 0.7, 0, 1.3))[..., None]
    art += gaussian_filter(np.random.default_rng(3).normal(0, 9, (h, k)), 1.2)[..., None]
    size = (width, round(width * h / k))
    dest = out / (src.name.replace("_color.png", ".jpg"))
    Image.fromarray(art.clip(0, 255).astype(np.uint8)).resize(size, Image.LANCZOS).save(dest, quality=90)
    return dest.name


if __name__ == "__main__":
    src, out = Path(sys.argv[1]), Path(sys.argv[2])
    out.mkdir(parents=True, exist_ok=True)
    width = int(sys.argv[3]) if len(sys.argv) > 3 else 1920
    with ProcessPoolExecutor(3) as pool:
        print(*pool.map(sheet, [(f, out, width) for f in sorted(src.glob("*_color.png"))]), sep="\n")
