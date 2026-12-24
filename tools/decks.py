"""Tableros elevados: vías que pasan por encima de otras. El MDT describe el suelo desnudo y no los recoge."""
import numpy as np
import shapely
from shapely.geometry import LineString

from config import OX, OZ

# way de OSM que cruza por arriba, way que pasa por debajo, altura libre + canto (m), medio vano y rampa (m)
CROSSINGS = [
    {"over": "48597952", "under": ["23067338", "172020430"], "clear": 5.8, "span": 19, "ramp": 105},
    # paso inferior con gálibo de 2,7 m: se eleva la calzada de la autovía en vez de excavar el terreno
    {"over": "194889326", "under": ["80562154", "1229272305"], "clear": 3.1, "span": 9, "ramp": 85},
    {"over": "1109164684", "under": ["80562154", "1229272305"], "clear": 3.1, "span": 9, "ramp": 85},
]


def chain(osm, wid, length):
    """Prolonga una vía por su continuación más recta hasta `length` metros a cada lado."""
    ends = {}
    for k, (refs, tags) in osm.ways.items():
        if "highway" in tags and tags["highway"] not in ("footway", "cycleway", "path", "steps"):
            for ref in {refs[0], refs[-1]}:
                ends.setdefault(ref, []).append(k)
    refs = list(osm.ways[wid][0])
    for _ in range(2):
        used, added = {wid}, 0
        while added < length:
            a, b = (np.array(osm.nodes[r]) for r in refs[-2:])
            best = None
            for k in ends.get(refs[-1], []):
                r = osm.ways[k][0]
                if k in used or r[0] == r[-1]:
                    continue
                r = r if r[0] == refs[-1] else r[::-1]
                d = np.array(osm.nodes[r[1]]) - b
                cos = d @ (b - a) / (np.hypot(*d) * np.hypot(*(b - a)) or 1)
                if cos > 0.8 and (best is None or cos > best[0]):
                    best = (cos, k, r)
            if best is None:
                break
            used.add(best[1])
            added += osm.line(best[2]).length
            refs += best[2][1:]
        refs.reverse()
    return LineString([osm.nodes[r] for r in refs])


def build(osm, roads, terrain):
    width = {r["id"]: r["w"] for r in roads}
    out = []
    for c in CROSSINGS:
        line = chain(osm, c["over"], c["ramp"] + c["span"] + 20)
        hits = [line.intersection(osm.line(osm.ways[u][0])).centroid for u in c["under"]]
        at = [line.project(p) for p in hits if not p.is_empty]
        mid, span = (min(at) + max(at)) / 2, (max(at) - min(at)) / 2 + c["span"]
        s = np.arange(max(0, mid - span - c["ramp"]), min(line.length, mid + span + c["ramp"]) + 0.01, 5.0)
        pts = shapely.get_coordinates(shapely.line_interpolate_point(line, s))
        ground = terrain.height(pts[:, 0], pts[:, 1])
        low = max(float(terrain.height(p.x, p.y)) for p in hits if not p.is_empty)
        inner = np.abs(s - mid) <= span
        rise = low + c["clear"] - float(ground[inner].min())
        # cada lado usa la rampa disponible, para llegar siempre a ras de suelo
        left, right = max(mid - span - s[0], 1), max(s[-1] - mid - span, 1)
        t = np.where(s < mid, (mid - span - s) / left, (s - mid - span) / right).clip(0, 1)
        y = ground + rise * (1 - t * t * (3 - 2 * t))
        out.append({"p": [round(float(v), 2) for e, n in pts for v in (e - OX, OZ - n)], "y": [round(float(v), 2) for v in y],
                    "w": round(width[c["over"]] + 1.0, 1), "o": [int(np.argmax(inner)), int(len(s) - 1 - np.argmax(inner[::-1]))]})
        print("tablero", c["over"], "elevación", round(rise, 1), "m, pendiente máx.", round(100 * float(np.max(np.abs(np.diff(y)))) / 5, 1), "%")
    return out


# pasarela peatonal del metro de Condequinto sobre la A-376: ejes de OpenStreetMap en metros locales
FOOTBRIDGE = {"clear": 6.0, "w": 2.6, "deck": [[-429, -961], [-382, -1015]], "ways": [
    [[-429, -961], [-378, -919], [-382, -915], [-424, -952]], [[-382, -1015], [-332, -972], [-329, -975], [-363, -1006]],
    [[-429, -961], [-441, -974], [-444, -971], [-434, -962]], [[-382, -1015], [-387, -1020], [-384, -1024], [-374, -1015]]]}


def footbridge(terrain):
    """Tablero, rampas y escaleras por las que se puede andar, con barandilla solo en el contorno exterior del conjunto."""
    f, step = FOOTBRIDGE, 2.0
    at = lambda x, z: float(terrain.height(np.array([x + OX]), np.array([OZ - z]))[0])
    span = LineString(f["deck"])
    top = max(at(*span.interpolate(s).coords[0]) for s in np.arange(0, span.length, 2)) + f["clear"]
    decks, shapes, mouths = [], [], []
    for n, way in enumerate([f["deck"], *f["ways"]]):
        line = LineString(way)
        end = at(*way[-1]) + 0.12
        stops = sorted({*np.arange(0, line.length, step), *(line.project(shapely.Point(p)) for p in way[1:])})
        pts = [line.interpolate(s).coords[0] for s in stops]
        ys = [top if n == 0 else top + (end - top) * s / line.length for s in stops]
        decks.append({"p": [round(v, 2) for p in pts for v in p], "y": [round(y, 2) for y in ys], "w": f["w"], "o": [0, len(pts) - 1], "foot": 1 if n == 0 else 2})
        shapes += [(LineString([a, b]).buffer(f["w"] / 2, cap_style="square"), a, b, ya, yb) for a, b, ya, yb in zip(pts, pts[1:], ys, ys[1:])]
        if n:
            mouths.append(LineString([pts[-2], pts[-1]]).interpolate(1.2, normalized=True).buffer(f["w"] / 2 + 0.5))
    whole = shapely.unary_union([s[0] for s in shapes]).buffer(0.02).simplify(0.05)

    def level(p):
        """Altura del tramo que toca el punto; en los solapes de un descansillo todos están casi a la misma."""
        shape, a, b, ya, yb = min(shapes, key=lambda s: LineString(s[1:3]).distance(p))
        return ya + (yb - ya) * LineString([a, b]).project(p, normalized=True)
    rails = []
    for ring in [g for q in shapely.get_parts(whole) for g in (q.exterior, *q.interiors)]:
        c = shapely.segmentize(ring.difference(shapely.unary_union(mouths)), step)
        for part in shapely.get_parts(c):
            q = list(part.coords)
            for a, b in zip(q, q[1:]):
                rails.append([round(float(v), 2) for v in (*a, level(shapely.Point(a)), *b, level(shapely.Point(b)))])
    return decks, rails
