"""Arbolado detectado en la ortofoto y color medio del suelo."""
import numpy as np
from scipy.ndimage import distance_transform_edt, gaussian_filter, maximum_filter, binary_opening

from config import E0, N1, ORTHO_RES
from ground import ASPHALT, BASE, GRASS, PITCH, WATER


def ground_tint(image):
    """Color del suelo muy difuminado: da a cada zona su tono real sin mostrar la foto."""
    small = image[::8, ::8].astype(float)
    small = np.stack([gaussian_filter(small[..., k], 2) for k in range(3)], -1)
    res = ORTHO_RES * 8

    def tint(e, n):
        r = np.clip(((N1 - n) / res).astype(int), 0, small.shape[0] - 1)
        c = np.clip(((e - E0) / res).astype(int), 0, small.shape[1] - 1)
        return small[r, c].astype(np.uint8)
    return tint


def trees(image, classes, roofs):
    """Copas: manchas verdes y oscuras. Devuelve este, norte y radio."""
    r, g, b = (image[..., k].astype(float) for k in range(3))
    value = image.max(2)
    green = (g > r * 1.0) & (g > b * 1.04) & (value < 118) & (value > 22)
    k = int(1 / ORTHO_RES)
    full = np.repeat(np.repeat(classes, k, 0), k, 1)
    green &= ~np.repeat(np.repeat(roofs, k, 0), k, 1) & (full != WATER) & (full != PITCH)
    green = binary_opening(green, iterations=2)
    dist = distance_transform_edt(green) * ORTHO_RES
    smooth = gaussian_filter(dist, 1.5)
    peak = (smooth == maximum_filter(smooth, size=13)) & (dist > 1.2)
    rows, cols = np.nonzero(peak)
    # el tronco nunca queda en la calzada: se lleva al borde más próximo o se descarta
    road = classes == ASPHALT
    away, (nr, nc) = distance_transform_edt(road, return_indices=True)
    cr, cc = rows // k, cols // k
    ok = away[cr, cc] < 4
    tr, tc = nr[cr, cc], nc[cr, cc]
    moved = away[cr, cc] > 0
    e = np.where(moved, E0 + tc + 0.5, E0 + (cols + 0.5) * ORTHO_RES)
    n = np.where(moved, N1 - tr - 0.5, N1 - (rows + 0.5) * ORTHO_RES)
    return e[ok], n[ok], np.clip(dist[rows, cols][ok] * 1.25, 1.4, 6)
