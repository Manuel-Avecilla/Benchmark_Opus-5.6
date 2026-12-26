"""Lo que la ortofoto PNOA enseña y OSM no dibuja: piscinas particulares y con qué está cubierto el suelo de patios y jardines."""
import numpy as np
import shapely
from PIL import Image, ImageDraw
from scipy.ndimage import binary_closing, binary_dilation, binary_fill_holes, binary_opening, distance_transform_edt, find_objects, gaussian_filter, label
from shapely.geometry import MultiPoint

import details
from config import E0, E1, N0, N1, ORTHO_RES

PER = round(1 / ORTHO_RES)  # píxeles por metro


def burn(geoms, scale=PER):
    """Máscara de polígonos UTM a `scale` celdas por metro."""
    img = Image.new("1", ((E1 - E0) * scale, (N1 - N0) * scale))
    draw = ImageDraw.Draw(img)
    for g in shapely.get_parts(shapely.get_parts(geoms)):
        if g.geom_type == "Polygon" and not g.is_empty:
            for k, ring in enumerate((g.exterior, *g.interiors)):
                draw.polygon([((e - E0) * scale, (N1 - n) * scale) for e, n in ring.coords], fill=int(k == 0))
    return np.asarray(img)


def pools(osm, image, items, playable):
    """Vasos azules o turquesa que no están en OSM: rectángulo mínimo de cada mancha, o su contorno si es curva."""
    r, g, b = (image[..., k].astype(float) for k in range(3))
    top, low = image.max(2).astype(float), image.min(2).astype(float)
    known = [q.buffer(1.5) for q, _ in osm.areas(lambda t: t.get("leisure") in ("swimming_pool", "pitch") or t.get("natural") == "water")]
    known += [q.buffer(8) for q, _ in osm.areas(lambda t: t.get("amenity") in ("school", "kindergarten"))]  # sus cubiertas azules asoman de la huella
    blue = (b > r * 1.16) & (g > r * 1.1) & (top > 105) & (top - low > 24)
    blue &= ~burn(known) & ~burn([q["geom"].buffer(0.6) for q in items]) & burn([playable])
    blue = binary_fill_holes(binary_closing(binary_opening(blue), iterations=2))
    marks, _ = label(blue)
    out = []
    for k, box in enumerate(find_objects(marks), 1):
        spot = marks[box] == k
        size = spot.sum() / PER ** 2
        if not 7 < size < 420:
            continue
        rows, cols = np.nonzero(spot)
        e, n = E0 + (box[1].start + cols + 0.5) / PER, N1 - (box[0].start + rows + 0.5) / PER
        hull = MultiPoint(np.column_stack([e, n])).convex_hull
        if hull.geom_type != "Polygon":
            continue
        rect = shapely.minimum_rotated_rectangle(hull).buffer(0.2, join_style="mitre")
        x, y = rect.exterior.xy
        sides = sorted((np.hypot(x[1] - x[0], y[1] - y[0]), np.hypot(x[2] - x[1], y[2] - y[1])))
        # agua: compacta y ni muy estrecha ni muy larga; lo demás son toldos, coches o sombras
        if size / rect.area < 0.62 or sides[0] < 2 or sides[1] > sides[0] * 4.5:
            continue
        out.append(rect if size / rect.area > 0.74 else hull.buffer(0.3).simplify(0.35))
    return out


def rims(osm, playable):
    """Borde de piedra clara de cada piscina, en el formato de las marcas pintadas."""
    stone, out = (228, 222, 208), []
    for g, _ in osm.areas(lambda t: t.get("leisure") == "swimming_pool"):
        for p in shapely.get_parts(g):
            if p.geom_type == "Polygon" and playable.intersects(p):
                out += [(q, stone, 0.13) for q in details.ribbon(p.buffer(0.15, join_style="mitre").simplify(0.15).exterior, 0.6)]
    return out


def tones(image):
    """Color medio de cada metro cuadrado."""
    return np.stack([gaussian_filter(image[..., k].astype(float), 1.6)[::PER, ::PER] for k in range(3)], -1)


def cover(small, free, private):
    """Suelo real de `free`: (césped, pavimento); lo demás es tierra. Dentro de `private` hay jardines pequeños."""
    r, g, b = (small[..., k] for k in range(3))
    light, inside = small.mean(2), burn([free], 1)
    green = (g > r + 1) & (g > b * 1.03) & inside
    # una mancha verde estrecha y oscura en suelo público es la copa de un árbol, no césped
    lawn = green & (burn([private], 1) | (binary_dilation(binary_opening(green, iterations=5), iterations=4)))
    # gris y claro: baldosa u hormigón; la tierra tira a ocre
    paved = ~green & inside & (r - b < 27) & (light > 82)
    # ni las copas ni las sombras dicen qué hay debajo: se deja lo que haya al lado
    known = inside & (lawn | paved | (~green & (light > 82)))
    kind = np.where(lawn, 1, np.where(paved, 2, 0))
    near = distance_transform_edt(~known, return_distances=False, return_indices=True)
    kind = np.where(inside, kind[tuple(near)], 0)
    out = [outline(smooth(kind == k) & inside).intersection(free) for k in (1, 2)]
    out[1] = out[1].difference(out[0])
    return out


def leafy(small, plots):
    """Parte de las parcelas de chalé cubierta de vegetación: todo lo que no es claramente solería, teja o tierra clara."""
    r, g, b = (small[..., k] for k in range(3))
    return outline(smooth(((g > r - 5) & (small.mean(2) < 112) & (g > b * 0.99)) & burn([plots], 1)), 12).intersection(plots)


def bare(small, parks):
    """Claros de albero de los parques: ni verdes ni en sombra."""
    r, g, b = (small[..., k] for k in range(3))
    return outline(smooth((r > g + 3) & (r - b > 16) & (small.mean(2) > 112) & burn([parks], 1)), 40).intersection(parks)


def smooth(mask):
    return gaussian_filter(binary_opening(binary_closing(mask, iterations=2)).astype(float), 1.2) > 0.5


def outline(mask, least=24):
    """Contorno de una máscara de una celda por metro: tiras por fila unidas y con los escalones limados."""
    step = np.diff(np.pad(mask.astype(np.int8), ((0, 0), (1, 1))), axis=1)
    (row, a), (_, b) = np.nonzero(step == 1), np.nonzero(step == -1)
    runs = shapely.box(E0 + a, N1 - row - 1, E0 + b, N1 - row)
    # mancha a mancha: de una vez, limar los escalones de todo el barrio cuesta un minuto
    parts = shapely.get_parts(shapely.union_all(runs))
    parts = shapely.simplify(parts[shapely.area(parts) > least], 0.8)
    parts = shapely.get_parts(shapely.simplify(shapely.buffer(shapely.buffer(shapely.buffer(parts, -0.7, quad_segs=2), 1.4, quad_segs=2), -0.7, quad_segs=2), 0.8))
    return shapely.union_all([shapely.Polygon(g.exterior, [h for h in g.interiors if shapely.Polygon(h).area > least]) for g in parts if g.area > least])
