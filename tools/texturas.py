#!/usr/bin/env python3
"""Genera las texturas de ruido propias del terreno y las nubes (repetibles, sin costuras).

Uso: python3 tools/texturas.py   → game/assets/world/{suelo,nubes}.png
"""
import os
import numpy as np
from PIL import Image

OUT = os.path.join(os.path.dirname(__file__), '..', 'game', 'assets', 'world')
rng = np.random.default_rng(12)


def norm(a):
    return (a - a.min()) / (a.max() - a.min())


def spectral(n, beta, lo, hi):
    """Ruido periódico con espectro 1/f^beta entre las frecuencias lo y hi."""
    f = np.hypot(np.fft.fftfreq(n)[:, None], np.fft.rfftfreq(n)[None]) * n
    amp = np.where((f >= lo) & (f <= hi), np.maximum(f, 1e-6) ** -beta, 0)
    return norm(np.fft.irfft2(amp * np.exp(2j * np.pi * rng.random(f.shape)), s=(n, n)))


def worley(n, cells):
    """Distancia (0..1) al punto más cercano en una rejilla que se repite."""
    pts = (np.stack(np.meshgrid(np.arange(cells), np.arange(cells)), -1).reshape(-1, 2) + rng.random((cells * cells, 2))) / cells
    g = (np.stack(np.meshgrid(np.arange(n), np.arange(n)), -1) + .5) / n
    d = np.full((n, n), 9.)
    for p in pts:
        q = np.abs(g - p)
        q = np.minimum(q, 1 - q)
        d = np.minimum(d, np.hypot(q[..., 0], q[..., 1]))
    return np.clip(d * cells, 0, 1.2) / 1.2


# suelo: RG = pendiente del microrrelieve, B = variación de tono
n = 256
h = spectral(n, 1.35, 3, 90)
gx, gy = (np.roll(h, -1, 1) - np.roll(h, 1, 1)), (np.roll(h, -1, 0) - np.roll(h, 1, 0))
k = 0.5 / np.percentile(np.abs(np.stack([gx, gy])), 99.5)
tone = norm(.6 * spectral(n, 1.1, 2, 100) + .4 * h)
soil = np.stack([.5 + gx * k, .5 + gy * k, np.clip((tone - .5) * 1.5 + .5, 0, 1)], -1)
Image.fromarray((np.clip(soil, 0, 1) * 255).astype('u1')).save(os.path.join(OUT, 'suelo.png'), optimize=True)

# nubes: R = masas grandes con bordes de coliflor, G = detalle fino
n = 512
puff = .55 * (1 - worley(n, 7)) + .28 * (1 - worley(n, 15)) + .17 * (1 - worley(n, 31))
shape = norm(.62 * spectral(n, 1.7, 1, 24) + .38 * norm(puff))
fine = norm(.6 * (1 - worley(n, 24)) + .4 * spectral(n, 1.2, 8, 128))
cl = np.stack([shape, fine, np.zeros_like(shape)], -1)
Image.fromarray((np.clip(cl, 0, 1) * 255).astype('u1')).save(os.path.join(OUT, 'nubes.png'), optimize=True)
print('percentiles nubes R', np.percentile(shape, [10, 50, 70, 90]).round(2))
