"""Aspecto real de las promociones: plantas, fachada, edificios que faltan en la fuente y especies singulares."""
import json

import numpy as np
import shapely
import shapely.ops
from shapely.affinity import translate
from shapely.geometry import LineString, Point, Polygon

from config import OX, OZ, ROOT

DATA = json.loads((ROOT / "tools" / "looks.json").read_text())


def utm(points):
    return [(x + OX, OZ - z) for x, z in points]


def move(items):
    """Lleva a su sitio las huellas que la fuente da desplazadas respecto a la ortofoto."""
    for m in DATA["moved"]:
        for at in m["at"]:
            p = Point(utm([at])[0])
            b = min(items, key=lambda b: b["geom"].centroid.distance(p))
            b["geom"] = translate(b["geom"], m["by"][0], -m["by"][1])
    return items


def open_courts(items):
    """Abre los patios interiores que la fuente da por macizos y la ortofoto muestra descubiertos."""
    for c in DATA["courts"]:
        (x, z), = utm([c["at"]])
        b = min(items, key=lambda b: b["geom"].centroid.distance(shapely.Point(x, z)))
        b["court"] = Polygon(utm(c["r"])).exterior
        b["geom"] = b["geom"].difference(Polygon(b["court"]))
    return items


def extend(items):
    """Sustituye o añade los edificios trazados sobre la ortofoto."""
    out = [b for b in items if b["name"] not in DATA["replaced"]]
    for x in DATA["extra"]:
        blank = dict.fromkeys(items[0])
        out.append({**blank, "id": x["id"], "name": x.get("name"), "cls": "apartments", "floors": x["floors"], "geom": Polygon(utm(x["r"])), "look": x["look"]})
    return homes(out)


def homes(items):
    """Cambia los macizos de casas sueltas por sus casas, una a una."""
    spots = [Point(q) for q in utm(DATA["homes_in"])]
    blank = dict.fromkeys(items[0])
    out = [b for b in items if not any(b["geom"].contains(p) for p in spots)]
    for k, (axis, count, long, wide) in enumerate(DATA["homes"]):
        line = LineString(utm(axis))
        for i, s in enumerate(np.linspace(0, line.length, count)):
            a, b = (np.array(line.interpolate(np.clip(s + d, 0, line.length)).coords[0]) for d in (-2, 2))
            u = (b - a) / np.hypot(*(b - a)) * long / 2
            v, c = np.array([-u[1], u[0]]) / long * wide, np.array(line.interpolate(s).coords[0])
            out.append({**blank, "id": f"x-casa-{k}-{i}", "cls": "semidetached_house", "floors": 2, "geom": Polygon([c - u - v, c + u - v, c + u + v, c - u + v])})
    return out


def straight(poly):
    """Tramos rectos de una hilera en ángulo."""
    parts = [poly]
    for line in DATA["bends"]:
        parts = [q for part in parts for q in shapely.get_parts(shapely.ops.split(part, LineString(utm(line))))]
    return parts


def apply(items):
    """Asigna estilo y plantas. Va después de clasificar, porque corrige la clasificación."""
    from buildings import FLOOR, HOUSE
    tree = shapely.STRtree([b["geom"] for b in items])
    for rule in DATA["blocks"]:
        for x, z in rule["at"]:
            p = Point(x + OX, OZ - z)
            # el punto es el centroide: en los edificios en U puede caer en el patio
            near = min((items[i] for i in tree.query(p.buffer(60))), key=lambda b: b["geom"].centroid.distance(p) - (5 if b["geom"].area > 400 else 0))
            if near["geom"].centroid.distance(p) > 8:
                c = near["geom"].centroid
                print("aviso: ningún edificio en", x, z, "; el más próximo está en", round(c.x - OX), round(OZ - c.y))
                continue
            near["look"] = rule["look"]
            near["kind"] = rule.get("kind", 1)
            if "c" in rule:
                near["paint"] = rule["c"]
            if "roof" in rule:
                near["roof"] = rule["roof"]
            if "floors" in rule:
                near["floors"], near["est"] = rule["floors"], False
                near["h"] = rule["floors"] * FLOOR + 1
    for zone in DATA["zones"]:
        area = Polygon(utm(zone["r"]))
        for i in tree.query(area, predicate="intersects"):
            b = items[i]
            if b["kind"] == HOUSE and "look" not in b and area.contains(b["geom"].centroid):
                b["look"] = zone["look"]
                if "roof" in zone:
                    b["roof"] = zone["roof"]
                b["gable"] = zone.get("gable")


def trees(kind, e, n, r):
    """Palmeras, olivos y pinos donde se ven."""
    for t in DATA["trees"]:
        area = LineString(utm(t["line"])).buffer(t["width"])
        shapely.prepare(area)
        kind[shapely.contains_xy(area, e, n) & (r >= t.get("min", 0))] = t["kind"]
    return kind


def planted(raster):
    """Árboles que la detección no ve: rotondas y alineaciones a ambos lados de una avenida. Este, norte, radio y especie."""
    from config import E0, N1
    from ground import SIDEWALK
    out = [(*utm([p])[0], t["radius"], t["kind"]) for t in DATA["planted"] for p in t.get("points", [])]
    for t in DATA["planted"]:
        if "line" not in t:
            continue
        line = LineString(utm(t["line"]))
        for d in np.arange(4, line.length, t["every"]):
            a, b = (np.array(line.interpolate(v).coords[0]) for v in (d - 1, d + 1))
            normal = np.array([a[1] - b[1], b[0] - a[0]]) / np.hypot(*(b - a))
            for side in (-1, 1):
                # el primer punto de acera desde el eje
                for off in np.arange(4, 15, 0.5):
                    e, n = (a + b) / 2 + normal * side * off
                    if raster[int(N1 - n), int(e - E0)] == SIDEWALK:
                        out.append((e, n, t["radius"], t["kind"]))
                        break
    return np.array(out)


def penthouse(poly):
    """Casetón de escalera sobre la cubierta, alineado con el edificio. Metros UTM, o None si no cabe."""
    box = np.array(shapely.minimum_rotated_rectangle(poly).exterior.coords)[:4]
    u, v = box[1] - box[0], box[2] - box[1]
    u, v = (u, v) if np.hypot(*u) > np.hypot(*v) else (v, u)
    u, v = u / np.hypot(*u), v / np.hypot(*v)
    inner = poly.buffer(-1.6)
    for c in (poly.centroid, poly.representative_point()):
        for a, b in ((4.2, 2.4), (2.6, 1.8)):
            c0 = np.array(c.coords[0])
            block = shapely.geometry.polygon.orient(Polygon([c0 + u * a * s + v * b * t for s, t in ((-1, -1), (1, -1), (1, 1), (-1, 1))]), 1.0)
            if inner.contains(block):
                return list(block.exterior.coords)[:4]
    return None
