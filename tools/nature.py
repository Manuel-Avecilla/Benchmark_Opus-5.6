"""Arbolado detectado en la ortofoto y color medio del suelo."""
import numpy as np
import shapely
from scipy.ndimage import binary_dilation, binary_opening, distance_transform_edt, gaussian_filter, maximum_filter, uniform_filter

from config import E0, N1, ORTHO_RES
from ground import ASPHALT, BASE, GRASS, PITCH, PLAZA, SIDEWALK, TRACK, WATER, WILD, YARD


def dryness(image):
    """¿Está agostado el suelo de un punto? Con la foto difuminada: más rojo que verde."""
    small = np.stack([gaussian_filter(image[::8, ::8, k].astype(float), 2) for k in range(3)], -1).astype(np.uint8).astype(int)
    res = ORTHO_RES * 8

    def dry(e, n):
        r = np.clip(((N1 - n) / res).astype(int), 0, small.shape[0] - 1)
        c = np.clip(((e - E0) / res).astype(int), 0, small.shape[1] - 1)
        return small[r, c, 0] > small[r, c, 1] + 5
    return dry


# cada familia de suelos toma su color solo de sus propios píxeles: cuánto se acerca a la media de la familia y con qué radio (m)
FAMILIES = (((GRASS,), 0.55, 14), ((BASE, WILD, TRACK), 0.3, 12), ((YARD, PLAZA, SIDEWALK), 0.75, 20))


PLOUGHED = np.array((136, 101, 86))  # tierra de labor recién arada: la ortofoto es de verano y la da en rastrojo


def ground_tint(image, classes, solid, fields):
    """Color del suelo por familias. Sombras, copas y tejados no cuentan: manchaban de gris todo lo que tenían cerca."""
    step = int(2 / ORTHO_RES)
    small = image[::step, ::step].astype(np.float32)
    cls = classes[::2, ::2][:small.shape[0], :small.shape[1]]
    lum = small.mean(2)
    fair = ~binary_dilation(solid[::2, ::2][:small.shape[0], :small.shape[1]] | (lum < 72) | (lum > 214))
    layers = {}
    for family, pull, reach in FAMILIES:
        ok = fair & np.isin(cls, family)
        mean = np.median(small[ok], 0)
        # donde no hay muestra cerca, manda la media
        weight = gaussian_filter(ok.astype(np.float32), reach / 2)
        layer = np.stack([(gaussian_filter(np.where(ok, small[..., k], 0), reach / 2) + 0.02 * mean[k]) / (weight + 0.02) for k in range(3)], -1)
        layer = (layer * (1 - pull) + mean * pull).clip(0, 255).astype(np.uint8)
        layers.update(dict.fromkeys(family, layer))

    shapely.prepare(fields)

    def tint(e, n, kind):
        r = np.clip(((N1 - n) / 2).astype(int), 0, small.shape[0] - 1)
        c = np.clip(((e - E0) / 2).astype(int), 0, small.shape[1] - 1)
        out = layers[BASE][r, c]
        for k in np.unique(kind):
            if k in layers:
                out[kind == k] = layers[k][r[kind == k], c[kind == k]]
        farm = shapely.contains_xy(fields, e, n) & np.isin(kind, (BASE, WILD))
        light = out[farm].mean(1, keepdims=True) / 128  # se conserva el claroscuro de la foto
        out[farm] = np.clip(out[farm] * 0.2 + PLOUGHED * 0.8 * light, 0, 255)
        return out
    return tint


CROWNS = (6.5, 5, 4, 3.2, 2.5, 1.9, 1.4, 1)


def trees(image, classes, roofs):
    """Copas: manchas verdes y oscuras, que se llenan de mayor a menor. Devuelve este, norte y radio."""
    r, g, b = (gaussian_filter(image[..., k].astype(np.float32), 0.7) for k in range(3))
    value = np.maximum(np.maximum(r, g), b)
    lum = (r + g + b) / 3
    # las copas son oscuras y no azuladas como las sombras; las claras se distinguen del césped por lo rugosas
    rough = uniform_filter(lum * lum, 7) - uniform_filter(lum, 7) ** 2 > 81
    green = ((value < 84) & (value > 20) & (g > r * 0.94) & (g > b * 0.95)) | ((value < 106) & (g > r * 1.03) & (g > b * 1.1) & rough)
    # olivos y copas grises: mucho más oscuros que la tierra clara que los rodea
    around = gaussian_filter(lum, 9)
    green |= (lum < around * 0.76) & (value < 104) & (value > 20) & (g > b * 1.02) & (around > 88) & (around < 150)
    k = int(1 / ORTHO_RES)
    full = np.repeat(np.repeat(classes, k, 0), k, 1)
    green &= ~np.repeat(np.repeat(roofs, k, 0), k, 1) & (full != WATER) & (full != PITCH)
    rest = binary_opening(green)
    rows, cols, size = [], [], []
    for crown in CROWNS:
        dist = distance_transform_edt(rest) * ORTHO_RES
        smooth = gaussian_filter(dist, 1)
        y, x = np.nonzero((dist > crown * 0.88) & (smooth == maximum_filter(smooth, size=int(crown / ORTHO_RES * 1.5) | 1)))
        if not len(y):
            continue
        rows, cols, size = np.r_[rows, y], np.r_[cols, x], np.r_[size, np.minimum(dist[y, x] * 1.12 + 0.45, 7.5)]
        # la orla de una copa grande no son arbolillos
        trunk = np.ones(rest.shape, bool)
        trunk[y, x] = False
        rest &= distance_transform_edt(trunk) * ORTHO_RES > crown * 1.15 + 1.2
    rows, cols = rows.astype(int), cols.astype(int)
    # el tronco nunca queda en la calzada: se lleva al borde más próximo o se descarta
    road = classes == ASPHALT
    away, (nr, nc) = distance_transform_edt(road, return_indices=True)
    cr, cc = rows // k, cols // k
    ok = away[cr, cc] < 4
    tr, tc = nr[cr, cc], nc[cr, cc]
    moved = away[cr, cc] > 0
    e = np.where(moved, E0 + tc + 0.5, E0 + (cols + 0.5) * ORTHO_RES)
    n = np.where(moved, N1 - tr - 0.5, N1 - (rows + 0.5) * ORTHO_RES)
    return e[ok], n[ok], size[ok]
