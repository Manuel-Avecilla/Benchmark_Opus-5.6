"""Viario: anchos, superficies, grafo de tráfico y señalización."""
import numpy as np
import shapely
from shapely.geometry import Point

import details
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


def settle(osm, walls, limit=2.6):
    """Aparta de las fachadas los ejes que pasan demasiado cerca para que quepan calzada y acera; entre dos fachadas, los centra.

    Mueve los nodos de OSM, así que calzada, cruces y tráfico siguen encajando. Devuelve cuántos se han movido más de medio metro.
    """
    tree = shapely.STRtree(walls)
    home, segs = {}, []
    for refs, tags in osm.ways.values():
        cls = tags.get("highway")
        if cls not in DRIVE or cls.startswith("motorway") or tags.get("bridge") or tags.get("tunnel") or tags.get("layer") or tags.get("area") == "yes":
            continue
        half = 2.4 if tags.get("oneway") in ("yes", "-1") or tags.get("junction") == "roundabout" else 3.2
        for a, b in zip(refs, refs[1:]):
            if a in osm.nodes and b in osm.nodes and a != b:
                segs.append((a, b, half + 1.8))
                home[a], home[b] = np.array(osm.nodes[a], float), np.array(osm.nodes[b], float)
    fixed = {r for refs, tags in osm.ways.values() if tags.get("highway") in DRIVE and (tags.get("bridge") or tags.get("tunnel")) for r in refs}
    now = {k: v.copy() for k, v in home.items()}
    need = np.array([s[2] for s in segs])
    for _ in range(14):
        ends = np.array([(now[a], now[b]) for a, b, _ in segs])
        lines = shapely.linestrings(ends)
        i, j = tree.query(lines, predicate="dwithin", distance=need)
        push = {}
        for k, w in zip(i, j):
            a, b, want = segs[k]
            hit = shapely.shortest_line(walls[w], lines[k])
            c = shapely.get_coordinates(hit)
            gap = np.hypot(*(c[1] - c[0]))
            if gap < 0.05:
                # el eje pisa la huella: se sale por el lado corto, salvo que la atraviese de verdad (pasajes)
                inner = lines[k].intersection(walls[w])
                if inner.is_empty:
                    continue
                m = inner.interpolate(0.5, normalized=True) if inner.geom_type == "LineString" else inner.representative_point()
                edge = shapely.get_coordinates(shapely.shortest_line(m, walls[w].exterior))
                depth = np.hypot(*(edge[1] - edge[0]))
                if depth > 2.5:
                    continue
                d = ends[k][1] - ends[k][0]
                out = np.array([d[1], -d[0]]) / max(np.hypot(*d), 1e-6)
                far = np.array(walls[w].centroid.coords[0])
                out *= np.sign(out @ (np.array([m.x, m.y]) - far)) or 1
                at, move = np.array([m.x, m.y]), out * (want + depth)
            else:
                at, move = c[1], (c[1] - c[0]) / gap * (want - gap)
            d = ends[k][1] - ends[k][0]
            t = float(np.clip((at - ends[k][0]) @ d / max(d @ d, 1e-6), 0, 1))
            for node, share in ((a, 1 - t), (b, t)):
                if share > 0.02:
                    push.setdefault(node, []).append(move * share / ((1 - t) ** 2 + t ** 2))
        for node, moves in push.items():
            if node in fixed:
                continue
            m = np.array(moves)
            # lo más que pide cada sentido, y el equilibrio entre ambos
            step = (m.max(0).clip(0) + m.min(0).clip(None, 0)) * 0.5
            shift = now[node] + step - home[node]
            now[node] = home[node] + shift * min(1, limit / max(np.hypot(*shift), 1e-6))
    for node, p in now.items():
        osm.nodes[node] = (float(p[0]), float(p[1]))
    return sum(np.hypot(*(now[k] - home[k])) > 0.5 for k in home)


def fit(osm):
    """Lleva el eje de las calles medidas (details.json) al centro de su carril. En un cruce manda lo que pide cada calle a lo ancho."""
    ask = {}
    for way, left, right in details.DATA["sections"]:
        refs = [r for r in osm.ways[way][0] if r in osm.nodes]
        p = np.array([osm.nodes[r] for r in refs])
        ring = refs[0] == refs[-1]
        for k, ref in enumerate(refs):
            a, b = (p[k - 1] if k else p[-2] if ring else p[0]), (p[k + 1] if k + 1 < len(p) else p[1] if ring else p[-1])
            t = (b - a) / np.hypot(*(b - a))
            ask.setdefault(ref, []).append((t[1], -t[0], (left + right) / 2))
    for ref, want in ask.items():
        m = np.array(want)
        d = np.linalg.lstsq(m[:, :2], m[:, 2], rcond=0.4)[0]
        osm.nodes[ref] = tuple(float(v) for v in np.array(osm.nodes[ref]) + d)


def collect(osm, walls):
    """Vías con su ancho. El ancho por tipo se recorta con el hueco real entre fachadas."""
    tree = shapely.STRtree(walls)
    wide = {way: right - left for way, left, right in details.DATA["sections"]}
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
                w = min(w, max(3.4, 2 * (np.percentile(near[1], 25) - 1.6)))
            roads.append({"id": wid, "line": line, "refs": refs, "w": float(wide.get(wid, w)), "cls": cls, "oneway": oneway,
                          "rev": tags.get("oneway") == "-1", "name": tags.get("name", ""), "lanes": lanes or (1 if oneway else 2),
                          "ring": tags.get("junction") == "roundabout", "aisle": tags.get("service") == "parking_aisle",
                          "under": tags.get("tunnel") == "yes"})
        elif cls in WALK:
            paths.append({"line": line, "w": WIDTH.get(cls) or WALK[cls], "cls": cls, "refs": refs,
                          "area": refs[0] == refs[-1] and tags.get("area") == "yes"})
    even(roads, wide)
    return roads, paths, rails, passages


def even(roads, fixed):
    """Una calle no cambia de ancho de un tramo al siguiente: se toma la media de los que se tocan. Lo medido a mano no se toca."""
    group = list(range(len(roads)))

    def head(i):
        while group[i] != i:
            i = group[i]
        return i

    ends = {}
    for i, r in enumerate(roads):
        if r["ring"] or r["id"] in fixed or not r["name"]:
            continue
        for ref in (r["refs"][0], r["refs"][-1]):
            j = ends.setdefault((ref, r["name"], r["oneway"], r["lanes"]), i)
            group[head(i)] = head(j)
    same = {}
    for i in range(len(roads)):
        same.setdefault(head(i), []).append(i)
    for members in same.values():
        if len(members) > 1:
            w = np.average([roads[i]["w"] for i in members], weights=[roads[i]["line"].length for i in members])
            for i in members:
                roads[i]["w"] = float(w)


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
    # las franjas no se meten en la acera ni en los edificios
    quads = [q for q, k in zip(quads, shapely.contains_xy(asphalt, *np.array([np.mean(q, 0) for q in quads]).T)) if k]
    clear = shapely.unary_union([p.buffer(4) for p in zebra_pts]) if zebra_pts else None
    if clear is not None:
        shapely.prepare(clear)
    junction = {}
    for r in roads:
        for ref in set(r["refs"]):
            junction[ref] = junction.get(ref, 0) + 1
    knots = shapely.STRtree([Point(osm.nodes[k]) for k, v in junction.items() if v > 1])
    for r in roads:
        if r["cls"].startswith("motorway"):  # línea de arcén, que se corta donde entra otro carril
            other = shapely.unary_union([q["line"].buffer(q["w"] / 2 + 0.2) for q in roads if q is not r and q["cls"].startswith("motorway") and q["line"].intersects(r["line"].buffer(12))])
            for side in (1, -1):
                edge = r["line"].offset_curve(side * (r["w"] / 2 - 0.35)).difference(other)
                quads += [q for g in shapely.get_parts(edge) if g.length > 4 for q in details.ribbon(shapely.segmentize(g, 8), 0.16)]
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
    return quads
