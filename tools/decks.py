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
