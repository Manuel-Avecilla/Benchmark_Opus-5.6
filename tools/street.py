"""Cerramientos y mobiliario de calle.

Reales (OSM): vallas y muros dibujados, perímetros de pistas, colegios, centros deportivos y juegos, fuentes, hidrantes, aparcabicis.
Deducidos: muretes de jardín delantero, donde queda hueco entre la acera y una vivienda, y cierre de las parcelas con piscina.
Inventados: bancos y contenedores.
"""
import numpy as np
import shapely
import shapely.ops
from scipy.ndimage import binary_closing
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import linemerge

from buildings import BLOCK, HOUSE
from config import OX, OZ

ASPHALT, SIDEWALK, GRASS, PLAZA, PITCH, WATER, TRACK, CYCLE, RAILWAY, BASE = 1, 2, 3, 4, 5, 6, 7, 8, 9, 0

MESH, RAIL, FRONT, PLAY = range(4)
u = shapely.unary_union


class Near:
    """Geometría enorme troceada: las operaciones usan solo lo que hay alrededor."""

    def __init__(self, *geoms):
        self.parts = [q for g in geoms for p in shapely.get_parts(g) for q in self.split(p)]
        self.tree = shapely.STRtree(self.parts)

    @classmethod
    def split(cls, g):
        if g.is_empty:
            return []
        if shapely.get_num_coordinates(g) < 160:
            return [g]
        x0, y0, x1, y1 = g.bounds
        if x1 - x0 > y1 - y0:
            m = (x0 + x1) / 2
            halves = (x0, y0, m, y1), (m, y0, x1, y1)
        else:
            m = (y0 + y1) / 2
            halves = (x0, y0, x1, m), (x0, m, x1, y1)
        return [q for h in halves for p in shapely.get_parts(shapely.clip_by_rect(g, *h)) if p.geom_type == "Polygon" for q in cls.split(p)]

    def around(self, g):
        return u([self.parts[i] for i in self.tree.query(g)])


def pool_gardens(osm, items):
    """Césped alrededor de las piscinas de comunidad: se ve en la ortofoto, pero OSM solo dibuja el vaso."""
    lone = u([b["geom"].buffer(12) for b in items if b.get("lone")])
    pools = [g for g, _ in osm.areas(lambda t: t.get("leisure") == "swimming_pool") if g.area > 40 and not lone.intersects(g)]
    return u([g.buffer(8, join_style="mitre") for g in pools]).buffer(4, join_style="mitre").buffer(-4, join_style="mitre")


def frontage(walk, items):
    """Franja entre acera y edificio de hasta 9 m delante de hileras y bloques: es pavimento público, no parcela."""
    built = [b["geom"] for b in items if not b.get("lone") and b["geom"].area > 90]
    tree = shapely.STRtree(built)
    out = []
    for part in Near(walk).parts:
        zone = part.buffer(9, quad_segs=1)
        near = [built[i] for i in tree.query(zone, predicate="intersects")]
        if near:
            both = u([part, *near])
            # cierre morfológico: rellena solo los huecos estrechos entre ambos
            out.append(both.buffer(4.6, quad_segs=2).buffer(-4.6, quad_segs=2).intersection(zone))
    return u(out)


def lines(geom):
    parts = [g for g in shapely.get_parts(shapely.get_parts(geom)) if g.geom_type in ("LineString", "LinearRing") and g.length > 0.05]
    if not parts:
        return []
    merged = linemerge([LineString(g.coords) for g in parts])
    return list(getattr(merged, "geoms", [merged]))


def gates(line, every, width):
    """Trocea una valla dejando pasos regulares."""
    if line.length < width * 3:
        return [line]
    n = max(1, round(line.length / every))
    cuts = [(k + 0.5) * line.length / n for k in range(n)]
    out, s = [], 0
    for c in cuts:
        out.append(shapely.ops.substring(line, s, c - width / 2))
        s = c + width / 2
    out.append(shapely.ops.substring(line, s, line.length))
    return [g for g in out if g.length > 0.4]


def fronts(classes, homes, blocked):
    """Tramos del borde de la acera con una casa a entre 1,5 y 9 m y suelo privado en medio."""
    walk = classes[SIDEWALK].union(classes[ASPHALT]).simplify(0.15)
    tree, walls = shapely.STRtree(homes), blocked
    near = shapely.STRtree(walls)
    out = []
    for poly in shapely.get_parts(walk):
        if poly.geom_type != "Polygon":
            continue
        for ring in (poly.exterior, *poly.interiors):
            length = ring.length
            s = np.arange(0, length, 1.5)
            p = shapely.get_coordinates(shapely.line_interpolate_point(ring, s))
            q = shapely.get_coordinates(shapely.line_interpolate_point(ring, np.minimum(s + 0.2, length)))
            d = q - p
            d /= np.maximum(np.hypot(*d.T), 1e-6)[:, None]
            # orientado: exterior antihorario, el lado de fuera queda a la derecha
            side = np.column_stack([d[:, 1], -d[:, 0]]) * (1 if ring.is_ccw == (ring is poly.exterior) else -1)
            rays = shapely.linestrings(np.stack([p + side * 0.2, p + side * 9], 1))
            depth = np.full(len(s), np.inf)
            ri, hi = tree.query(rays, predicate="intersects")
            if len(ri):
                hit = shapely.distance(shapely.points(p[ri]), shapely.intersection(rays[ri], np.array(homes)[hi]))
                np.minimum.at(depth, ri, hit)
            ok = (depth > 1.5) & (depth < 9)
            # el muro sigue por delante del hueco entre dos casas vecinas
            free = np.ones(len(s), bool)
            free[near.query(shapely.linestrings(np.stack([p + side * 0.3, p + side * 1.4], 1)), predicate="intersects")[0]] = False
            ok = (binary_closing(np.pad(ok, 8), iterations=7)[8:-8] | ok) & free
            edges = np.flatnonzero(np.diff(np.r_[0, ok.astype(int), 0]))
            for a, b in zip(edges[::2], edges[1::2]):
                if b - a >= 3:
                    out += gates(shapely.ops.substring(ring, s[a], s[b - 1]), 13, 1.2)
    return out


def build(osm, classes, items, playable, pools):
    solid = u([b["geom"] for b in items if playable.intersects(b["geom"])])
    asphalt = classes[ASPHALT]
    paths = u([classes[PLAZA], classes[TRACK], classes[CYCLE]])
    walk = classes[SIDEWALK]
    keep_off = Near(asphalt.buffer(0.3, quad_segs=2), solid.buffer(0.35, quad_segs=2), paths.buffer(-0.35, quad_segs=1), walk.buffer(-0.35, quad_segs=1), classes[RAILWAY].buffer(1))
    shapely.prepare(playable)
    found, used = [], []

    def add(kind, raw):
        new, before = [], Near(*used)
        for g in raw:
            if g is None or not playable.intersects(g):
                continue
            for part in lines(g.intersection(playable).difference(keep_off.around(g)).difference(before.around(g))):
                if part.length > 0.8:
                    new.append(part.simplify(0.1))
        found.extend((kind, g) for g in new)
        used.extend(g.buffer(0.9, quad_segs=2) for g in new)

    add(RAIL, [osm.line(r) for r, t in osm.ways.values() if t.get("barrier") == "fence"])
    add(FRONT, [osm.line(r) for r, t in osm.ways.values() if t.get("barrier") in ("wall", "retaining_wall")])
    ring = lambda test, off: [LineString(p.exterior.coords) for g, _ in osm.areas(test) for p in shapely.get_parts(g.buffer(off, join_style="mitre")) if p.geom_type == "Polygon"]
    add(MESH, [k for g in ring(lambda t: t.get("leisure") == "pitch", 0.8) for k in gates(g, 60, 1.6)])
    add(PLAY, [k for g in ring(lambda t: t.get("leisure") == "playground", 0.3) for k in gates(g, 25, 1.8)])
    # los recintos se recortan antes a su propia parcela, sin calle ni acera
    street = Near(asphalt, walk)
    grounds = [p for g, _ in osm.areas(lambda t: t.get("amenity") in ("school", "kindergarten") or t.get("leisure") in ("sports_centre", "stadium"))
               for p in shapely.get_parts(g.difference(street.around(g).buffer(0.1))) if p.geom_type == "Polygon" and p.area > 60]
    add(RAIL, [k for p in grounds for k in gates(LineString(p.exterior.coords), 70, 2.4)])
    # piscinas comunitarias: su jardín, ver pool_gardens
    add(RAIL, [k for p in shapely.get_parts(pools) if p.area > 60 for k in gates(LineString(p.exterior.coords), 45, 1.4)])
    homes = [b["geom"] for b in items if b.get("lone") and playable.intersects(b["geom"])]
    add(FRONT, fronts(classes, homes, Near(solid, paths, classes[GRASS], classes[PITCH]).parts))
    fences = [[k, [round(v * 10) for e, n in g.coords for v in (e - OX, OZ - n)]] for k, g in found]
    names = ("malla de pista", "reja de recinto", "murete de jardín", "valla de juegos")
    print("cerramientos (m):", {names[k]: round(sum(g.length for j, g in found if j == k)) for k in range(4)})
    return fences, props(osm, classes, playable, solid, u([g for _, g in found]))


def props(osm, classes, playable, solid, fences):
    out = []
    spot = lambda kind, e, n, a=0.0: out.append([kind, round((e - OX) * 10), round((OZ - n) * 10), round(float(a), 2)])
    kinds = {"drinking_water": "fuente", "bicycle_parking": "aparcabicis", "recycling": "contenedor"}
    for ref, t in osm.node_tags.items():
        p = Point(osm.nodes[ref])
        kind = "hidrante" if t.get("emergency") == "fire_hydrant" else kinds.get(t.get("amenity"))
        if kind and playable.contains(p):
            spot(kind, p.x, p.y)
    for g, _ in osm.areas(lambda t: t.get("leisure") == "playground"):
        c = g.representative_point()
        if playable.contains(c) and not solid.intersects(c.buffer(3)):
            r = shapely.minimum_rotated_rectangle(g).exterior.coords
            spot("juegos", c.x, c.y, np.arctan2(r[1][1] - r[0][1], r[1][0] - r[0][0]))
    # bancos junto a los caminos de los parques
    parks = u([g for g, _ in osm.areas(lambda t: t.get("leisure") in ("park", "garden"))]).intersection(playable)
    avoid = Near(solid.buffer(1, quad_segs=1), classes[ASPHALT].buffer(1.5, quad_segs=1), classes[WATER].buffer(1), fences.buffer(1, quad_segs=1)).tree
    shapely.prepare(parks)
    for refs, t in osm.ways.values():
        if t.get("highway") not in ("footway", "path", "pedestrian") or refs[0] == refs[-1]:
            continue
        line = osm.line(refs)
        if line is None or not parks.intersects(line):
            continue
        for k, s in enumerate(np.arange(12, line.length - 6, 32)):
            a, b = line.interpolate(s), line.interpolate(s + 0.5)
            d = np.array([b.x - a.x, b.y - a.y]) / 0.5
            side = 1 if k % 2 else -1
            p = Point(a.x - d[1] * side * 1.9, a.y + d[0] * side * 1.9)
            if parks.contains(p) and not len(avoid.query(p, predicate="intersects")):
                # el asiento mira al camino
                spot("banco", p.x, p.y, np.arctan2(d[1], d[0]) + (0 if side > 0 else np.pi))
    count = {}
    for p in out:
        count[p[0]] = count.get(p[0], 0) + 1
    print("mobiliario:", count)
    return out


def tree_kinds(osm, e, n, r, raster, playable):
    """Especie plausible según el sitio: no consta en los datos. 0 frondoso, 1 naranjo, 2 pino, 3 palmera, 4 olivo."""
    from config import E0, N1
    rnd = np.random.default_rng(7).random(len(e))
    cls = raster[np.clip((N1 - n).astype(int), 0, raster.shape[0] - 1), np.clip((e - E0).astype(int), 0, raster.shape[1] - 1)]
    kind = np.zeros(len(e), int)
    paved = np.isin(cls, (SIDEWALK, PLAZA, ASPHALT))
    kind[paved & (r < 2.6) & (rnd < 0.65)] = 1
    kind[~paved & (r > 2.4) & (rnd < 0.45)] = 2
    kind[(r < 3.2) & (rnd > 0.95)] = 3
    grove = u([g for g, _ in osm.areas(lambda t: t.get("landuse") in ("orchard", "farmland"))])
    shapely.prepare(grove)
    kind[shapely.contains_xy(grove, e, n) | (~shapely.contains_xy(playable, e, n) & (cls == BASE))] = 4
    return kind


def styles(items):
    """Las viviendas pegadas o casi pegadas son una misma promoción y comparten estilo de fachada."""
    for kind, gap in ((HOUSE, 1.6), (BLOCK, 0.4)):
        group = [b for b in items if b["kind"] == kind]
        blobs = list(shapely.get_parts(u([b["geom"].buffer(gap, quad_segs=1) for b in group])))
        tree = shapely.STRtree(blobs)
        for b in group:
            blob = blobs[int(tree.nearest(b["geom"].representative_point()))]
            b["lone"] = kind == HOUSE and blob.area < 620  # casa aislada o pareada, con parcela propia
            c = blob.centroid
            b["style"] = int(abs(c.x * 7.3 + c.y * 3.1)) % 9973
