"""Edificios singulares hechos de varias piezas: cada una con su altura, su cubierta y su fachada (sites.json).

Las piezas parten la huella de la fuente, así que el contorno sigue siendo el real. Los emplazamientos con `trace` tienen
la huella de la fuente desplazada o incompleta y se han trazado de nuevo sobre la ortofoto.
"""
import json

import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon

from config import OX, OZ, ROOT

DATA = json.loads((ROOT / "tools" / "sites.json").read_text())
ANNEX, SCHOOL = 5, 3
ROOF_TOP = 0.15  # solape de la cubierta inclinada con el muro, igual que en src/world/buildings.ts


def utm(points):
    return [(x + OX, OZ - z) for x, z in points]


def solid(geom):
    """Trozos de una pieza sin las astillas que dejan los recortes."""
    parts = sorted((g for g in shapely.get_parts(geom) if g.geom_type == "Polygon"), key=lambda g: -g.area)
    return [g for i, g in enumerate(parts) if g.area > (4 if i else 0.5) and not g.buffer(-0.1).is_empty]


def outline(part):
    if "line" in part:
        return LineString(utm(part["line"])).buffer(part["w"] / 2, cap_style="flat", join_style="mitre")
    return Polygon(utm(part["r"])).buffer(part.get("grow", 0), join_style="mitre")


def source(items, x, z):
    p = Point(x + OX, OZ - z)
    b = min(items, key=lambda b: b["geom"].centroid.distance(p))
    if b["geom"].centroid.distance(p) > 4:
        raise SystemExit(f"ningún edificio en {x}, {z}")
    return b


def expand(items):
    """Piezas de cada emplazamiento: (edificios sustituidos, piezas apoyadas en el suelo, piezas elevadas)."""
    gone, ground, aerial = [], [], []
    for s in DATA["sites"]:
        olds = [source(items, *p) for p in s.get("at", [])]
        gone += olds
        rest = shapely.unary_union([b["geom"] for b in olds]) if olds else Polygon()
        whole = rest if olds and not s.get("trace") else shapely.unary_union([outline(p) for p in s["parts"] if "r" in p or "line" in p])
        # todas las piezas miden su altura desde el mismo suelo
        datum = np.array(whole.convex_hull.exterior.coords)[:, :2]
        own = []
        for n, part in enumerate(s["parts"]):
            free = s.get("trace") or part.get("free")
            if part.get("void"):  # suelo libre que la fuente da por edificado
                rest = rest.difference(outline(part))
                continue
            shape = outline(part) if "r" in part or "line" in part else rest
            geoms = solid(shape if free else shape.intersection(rest))
            if not geoms:
                raise SystemExit(f"pieza vacía: {s['name']} {n}")
            if not free:
                rest = rest.difference(shape)
            up = "y" in part
            plain = up or part.get("k") == ANNEX
            (aerial if up else own).extend({
                **dict.fromkeys(items[0]), "id": f"{s['name']}-{n}", "cls": None, "floors": part.get("f", 1), "height": part["h"], "h": part["h"], "est": False,
                "geom": geom, "look": part.get("look", None if plain else s.get("look")), "site": part, "datum": datum, "kind": part.get("k", ANNEX if up else SCHOOL)} for geom in geoms)
        # el rótulo va en el cuerpo principal
        if own:
            max(own, key=lambda b: b["geom"].area)["name"] = next((b["name"] for b in olds if b["name"]), None)
        ground += own
    return gone, ground, aerial


def extend(items):
    gone, ground, _ = expand(items)
    ids = {b["id"] for b in gone}
    return [b for b in items if b["id"] not in ids] + ground


def aerial(items):
    return expand(items)[2]


def apply(items):
    """La tipología de cada pieza manda sobre la deducida."""
    for b in items:
        if "site" in b:
            b["kind"], b["est"] = b["site"].get("k", SCHOOL), False


class Mesh:
    def __init__(self):
        self.verts, self.index = {}, []

    def tri(self, points):
        """Puntos (este, norte, alto sobre el alero en m)."""
        for e, n, y in points:
            key = round((e - OX) * 10), round((OZ - n) * 10), round(y * 100)
            self.index.append(self.verts.setdefault(key, len(self.verts)))

    def pack(self):
        return [[v for k in self.verts for v in k], self.index]


def profiled(poly, across, profile):
    """Cubierta de sección constante. `profile`: [posición de -1 a 1 en la dirección `across`, alto]. Devuelve malla y remates de muro."""
    n = np.array([across[0], -across[1]], float)
    n /= np.hypot(*n)
    t = np.array([-n[1], n[0]])
    ring = np.array(poly.exterior.coords)[:-1, :2]
    d = ring @ n
    lo, hi = d.min(), d.max()
    cuts = [lo + (v + 1) / 2 * (hi - lo) for v, _ in profile]
    rises = [h for _, h in profile]
    rise = lambda e, m: float(np.interp(np.dot((e, m), n), cuts, rises))
    mesh, far = Mesh(), 1000
    centre = t * (ring @ t).mean()
    for a, b in zip(cuts, cuts[1:]):
        strip = Polygon([n * a + centre - t * far, n * b + centre - t * far, n * b + centre + t * far, n * a + centre + t * far])
        for piece in shapely.get_parts(poly.intersection(strip)):
            if piece.geom_type == "Polygon" and piece.area > 0.05:
                for tr in shapely.constrained_delaunay_triangles(piece).geoms:
                    mesh.tri([(e, m, rise(e, m)) for e, m in tr.exterior.coords[:3]])
    walls = []
    closed = np.vstack([ring, ring[:1]])
    for p, q in zip(closed, closed[1:]):
        dp, dq = p @ n, q @ n
        stops = sorted({0.0, 1.0, *((c - dp) / (dq - dp) for c in cuts if abs(dq - dp) > 0.01 and 0 < (c - dp) / (dq - dp) < 1)})
        for s0, s1 in zip(stops, stops[1:]):
            a, b = p + (q - p) * s0, p + (q - p) * s1
            ha, hb = rise(*a), rise(*b)
            if max(ha, hb) > 0.05:
                walls += [a[0] - OX, OZ - a[1], ha, b[0] - OX, OZ - b[1], hb]
    return mesh.pack(), [round(float(v), 2) for v in walls]


def grid(poly, g):
    """Módulos piramidales o de lona. `o`, `u`, `v`: origen y lados del módulo; `p`: perfil [escala, alto]; el resto queda plano."""
    mesh, cells = Mesh(), []
    o, u, v = (np.array(g[k], float) for k in "ouv")
    skip = {tuple(c) for c in g.get("skip", [])}
    inside = poly.buffer(0.6)
    for i in range(-12, 13):
        for j in range(-12, 13):
            corner = o + u * i + v * j
            ring = [corner, corner + u, corner + u + v, corner + v]
            cell = Polygon(utm(ring))
            if (i, j) in skip or not inside.contains(cell):
                continue
            cells.append(cell)
            mid = corner + (u + v) / 2
            at = lambda k, s, h: (*utm([mid + (ring[k % 4] - mid) * s])[0], h)
            for (s0, h0), (s1, h1) in zip(g["p"], g["p"][1:]):
                for k in range(4):
                    mesh.tri([at(k, s0, h0), at(k + 1, s0, h0), at(k + 1, s1, h1)])
                    if s1 > 0:
                        mesh.tri([at(k, s0, h0), at(k + 1, s1, h1), at(k, s1, h1)])
    if not cells:
        raise SystemExit("cuadrícula sin módulos")
    flat = poly.difference(shapely.unary_union(cells).buffer(0.02))
    for piece in shapely.get_parts(flat):
        if piece.geom_type == "Polygon" and piece.area > 0.3:
            for tr in shapely.constrained_delaunay_triangles(piece).geoms:
                mesh.tri([(e, n, 0) for e, n in tr.exterior.coords[:3]])
    return mesh.pack()


def decorate(rec, b, poly, terrain):
    """Añade a la pieza exportada su cubierta, su material, sus pilares y su color de muro."""
    from buildings import hipped
    part = b["site"]
    roof = part.get("roof")
    if roof:
        if "hip" in roof:
            rec["q"] = hipped(poly, roof["hip"], 2.5)
        elif "grid" in roof:
            rec["q"] = grid(poly, roof["grid"])
        else:
            rec["q"], walls = profiled(poly, roof["n"], roof["p"])
            if walls:
                rec["u"] = walls
    elif "tex" not in part:
        rec["m"] = "flat"
    if "c" in part:
        rec["c"] = part["c"]
    for key, name in (("m", "tex"), ("w", "wall"), ("a", "parapet")):
        if name in part:
            rec[key] = part[name]
    if "post" in part:
        rec["oc"] = part["post"]
    if "posts" in part:
        line = poly.buffer(-0.35, join_style="mitre").exterior
        corners = [line.project(Point(c)) for c in line.simplify(0.5).coords[:-1]] + [line.length]
        spots = [a + (z - a) * k / m for a, z in zip(corners, corners[1:]) for m in [max(1, round((z - a) / part["posts"]))] for k in range(m)]
        rec["o"] = [v for s in spots for e, n in [line.interpolate(s).coords[0][:2]] for v in (round(e - OX, 1), round(OZ - n, 1), round(float(terrain.height(e, n)) - 0.3, 2))]
