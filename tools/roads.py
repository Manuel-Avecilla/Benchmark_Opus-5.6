"""Viario: anchos, superficies, grafo de tráfico y señalización."""
import numpy as np
import shapely
from shapely.geometry import Point

from config import OX, OZ

DRIVE = {"motorway", "motorway_link", "trunk", "trunk_link", "primary", "primary_link", "secondary", "secondary_link",
         "tertiary", "tertiary_link", "residential", "living_street", "unclassified", "service"}
FAST = {"motorway", "motorway_link", "trunk", "trunk_link", "primary", "primary_link"}
WIDTH = {"motorway": 8.5, "motorway_link": 5, "trunk": 8.5, "trunk_link": 5, "primary": 8, "primary_link": 5,
         "secondary": 8, "secondary_link": 5, "tertiary": 8, "tertiary_link": 5, "residential": 7.5,
         "living_street": 6, "unclassified": 6.5, "service": 4.5}
WALK = {"footway": 2, "pedestrian": 5, "path": 1.6, "steps": 2.2, "cycleway": 2.2, "track": 3}


def hidden(tags):
    """Vías que no se pintan en superficie: túneles de metro, pasos inferiores peatonales y obras."""
    tunnel = tags.get("tunnel") not in (None, "no", "building_passage")
    return tunnel and tags.get("highway") not in DRIVE


def collect(osm, walls):
    """Vías con su ancho. El ancho por tipo se recorta con el hueco real entre fachadas."""
    tree = shapely.STRtree(walls)
    roads, paths, rails, passages = [], [], [], []
    for wid, (refs, tags) in osm.ways.items():
        line = osm.line(refs)
        if line is None or hidden(tags):
            continue
        if tags.get("railway") == "subway":
            rails.append(line)
            continue
        cls = tags.get("highway")
        if tags.get("tunnel") == "building_passage":
            passages.append(line)
        if cls in DRIVE:
            if refs[0] == refs[-1] and tags.get("area") == "yes":
                continue
            lanes = int(tags["lanes"]) if tags.get("lanes", "").isdigit() else None
            oneway = tags.get("oneway") == "yes" or tags.get("junction") == "roundabout" or cls == "motorway"
            w = WIDTH[cls]
            if lanes and cls not in ("residential", "living_street", "service"):
                w = lanes * 3.3 + 0.8
            elif oneway and cls in ("residential", "living_street", "tertiary"):
                w -= 1.5
            pts = shapely.points([line.interpolate(d).coords[0] for d in np.arange(3, max(line.length - 3, 3.1), 8)])
            near = tree.query_nearest(pts, max_distance=9, return_distance=True, all_matches=False)
            if len(near[1]) > 0.3 * len(pts) and "tunnel" not in tags:
                w = min(w, max(3.4, 2 * (np.percentile(near[1], 25) - 1.1)))
            roads.append({"id": wid, "line": line, "refs": refs, "w": float(w), "cls": cls, "oneway": oneway,
                          "rev": tags.get("oneway") == "-1", "name": tags.get("name", ""), "lanes": lanes or (1 if oneway else 2),
                          "ring": tags.get("junction") == "roundabout",
                          "under": tags.get("tunnel") == "yes"})
        elif cls in WALK:
            paths.append({"line": line, "w": WIDTH.get(cls) or WALK[cls], "cls": cls, "refs": refs,
                          "area": refs[0] == refs[-1] and tags.get("area") == "yes"})
    return roads, paths, rails, passages


def graph(roads, osm):
    """Divide las vías en cruces y devuelve nodos y tramos en decímetros locales."""
    use = {}
    for r in roads:
        for k, ref in enumerate(r["refs"]):
            use[ref] = use.get(ref, 0) + (2 if k in (0, len(r["refs"]) - 1) else 1)
    index, nodes, edges = {}, [], []

    def node(ref):
        if ref not in index:
            e, n = osm.nodes[ref]
            index[ref] = len(nodes)
            nodes.append([round((e - OX) * 10), round((OZ - n) * 10)])
        return index[ref]

    for r in roads:
        refs = r["refs"][::-1] if r["rev"] else r["refs"]
        start = 0
        for k in range(1, len(refs)):
            if k == len(refs) - 1 or use[refs[k]] > 1:
                pts = [v for ref in refs[start:k + 1] for v in (round((osm.nodes[ref][0] - OX) * 10), round((OZ - osm.nodes[ref][1]) * 10))]
                edges.append({"a": node(refs[start]), "b": node(refs[k]), "p": pts, "w": round(r["w"], 1), "o": int(r["oneway"] or r["rev"]),
                              "c": r["cls"], "n": r["name"], "l": r["lanes"], "u": int(r["under"])})
                start = k
    return nodes, edges


def markings(roads, osm, asphalt):
    """Cebras de OSM y líneas discontinuas: lista de cuadriláteros UTM."""
    quads = []
    lines = [r["line"] for r in roads]
    tree = shapely.STRtree(lines)
    zebra_pts = []
    for ref, tags in osm.node_tags.items():
        if tags.get("highway") != "crossing" or tags.get("crossing") == "unmarked":
            continue
        p = Point(osm.nodes[ref])
        i = tree.query_nearest(p, max_distance=3)
        if not len(i):
            continue
        r = roads[int(i[0])]
        s = r["line"].project(p)
        a, b = r["line"].interpolate(max(s - 1, 0)), r["line"].interpolate(min(s + 1, r["line"].length))
        d = np.array([b.x - a.x, b.y - a.y])
        d /= np.hypot(*d) or 1
        side = np.array([-d[1], d[0]])
        c = np.array([p.x, p.y])
        zebra_pts.append(p)
        for off in np.arange(-r["w"] / 2 + 0.5, r["w"] / 2 - 0.4, 1.0):
            m = c + side * off
            quads.append([m - d * 1.7 - side * 0.25, m + d * 1.7 - side * 0.25, m + d * 1.7 + side * 0.25, m - d * 1.7 + side * 0.25])
    clear = shapely.unary_union([p.buffer(4) for p in zebra_pts]) if zebra_pts else None
    if clear is not None:
        shapely.prepare(clear)
    junction = {}
    for r in roads:
        for ref in set(r["refs"]):
            junction[ref] = junction.get(ref, 0) + 1
    knots = shapely.STRtree([Point(osm.nodes[k]) for k, v in junction.items() if v > 1])
    for r in roads:
        big = r["cls"] in FAST or r["cls"].split("_")[0] in ("secondary", "tertiary")
        if r["ring"] or r["w"] < 5.5 or not (big or (r["cls"] in ("residential", "unclassified") and not r["oneway"] and r["w"] >= 7)):
            continue
        if r["oneway"] and r["lanes"] < 2:
            continue
        n = r["lanes"] if r["oneway"] else max(2, r["lanes"])
        offs = [r["w"] * (k / n - 0.5) for k in range(1, n)]
        for s in np.arange(4, r["line"].length - 5, 6):
            a, b = r["line"].interpolate(s), r["line"].interpolate(s + 2.2)
            if len(knots.query(a, predicate="dwithin", distance=9)) and not r["cls"].startswith("motorway"):
                continue
            if clear is not None and clear.contains(a):
                continue
            d = np.array([b.x - a.x, b.y - a.y])
            d /= np.hypot(*d) or 1
            side = np.array([-d[1], d[0]])
            for o in offs:
                p, q = np.array([a.x, a.y]) + side * o, np.array([b.x, b.y]) + side * o
                quads.append([p - side * 0.07, q - side * 0.07, q + side * 0.07, p + side * 0.07])
    # plazas de aparcamiento: el recinto es real; la disposición de las plazas, supuesta
    for area, tags in osm.areas(lambda t: t.get("amenity") == "parking" and "building" not in t and t.get("parking") not in ("underground", "multi-storey")):
        if area.geom_type != "Polygon" or area.area < 250:
            continue
        c = shapely.get_coordinates(shapely.minimum_rotated_rectangle(area))
        a, b = sorted((c[1] - c[0], c[2] - c[1]), key=lambda v: -np.hypot(*v))
        long, wide = np.hypot(*a), np.hypot(*b)
        a, b = a / long, b / wide
        inner = area.buffer(-0.3)
        shapely.prepare(inner)
        rows = [v for k in range(int(wide // 16) + 1) for v in (k * 16, k * 16 + 11)]
        for v in rows:
            for s in np.arange(1.5, long - 1, 2.5):
                p = c[0] + a * s + b * v
                q = p + b * 5
                if inner.contains(Point(p)) and inner.contains(Point(q)):
                    quads.append([p - a * 0.06, q - a * 0.06, q + a * 0.06, p + a * 0.06])
    return quads
