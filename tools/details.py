"""Detalles de calle: lo leído en capturas (details.json) y lo que se repite en todos los cruces del barrio.

Observado en todas las capturas y extendido por regla: bordillo amarillo en las esquinas y pavimento rojizo en los pasos.
"""
import json

import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import substring

from config import E0, N1, OX, OZ, ROOT

DATA = json.loads((ROOT / "tools" / "details.json").read_text())
WHITE, YELLOW, BLACK, RED, BRICK = (255, 255, 255), (226, 176, 44), (44, 44, 46), (176, 62, 58), (172, 98, 82)
GREEN = (118, 152, 128)
SLEEPER, STEEL = (112, 106, 98), (168, 166, 162)
RAISE = 0.12
FLAT, LOW = 0.045, 0.03  # las marcas blancas van por encima de las manchas de color


def utm(points):
    return [(x + OX, OZ - z) for x, z in points]


def zone(kind):
    """Isletas de tierra (`dirt`) o de césped (`lawn`), y terrizos que conservan sus árboles (`earth`), o tierras de labor sin etiquetar (`fields`)."""
    return shapely.unary_union([Polygon(utm(r)) for r in DATA[kind]])


def soft():
    """Isletas sin pavimentar, que por regla general serían acera."""
    return zone("dirt").union(zone("lawn"))


def paved():
    """Asfalto que falta en OSM."""
    return [Polygon(utm(r)) for r in DATA["paved"]] + [LineString(utm(r["line"])).buffer(1.05, cap_style="flat") for r in DATA["rows"] if isinstance(r, dict) and r.get("along")]


def concrete(osm):
    """Aparcamientos con firme de hormigón."""
    spots = [Point(q) for q in utm(DATA["concrete"])]
    return shapely.unary_union([g for g, _ in osm.areas(lambda t: t.get("amenity") == "parking") if any(g.contains(p) for p in spots)])


def fences(found):
    """Añade los cerramientos de details.json, cambia el modelo de los que se ven en capturas y abre las puertas."""
    zones = [(Polygon(utm(z["r"])), z) for z in DATA["restyle"]]
    gates = shapely.unary_union([Point(utm([(x, z)])[0]).buffer(r) for x, z, r in DATA["gaps"]])
    out = []
    for kind, line in found + [(f["k"], LineString(utm(f["line"]))) for f in DATA["fences"]]:
        rest = line.difference(gates)
        for area, z in zones:
            if kind in z["from"]:
                if z["to"] is not None:
                    out += [(z["to"], g) for g in shapely.get_parts(rest.intersection(area)) if g.length > 0.3]
                rest = rest.difference(area)
        out += [(kind, g) for g in shapely.get_parts(rest) if g.length > 0.3]
    return out


def trees(e, n, r, species):
    """Corrige especies por zona y planta los árboles señalados, quitando lo que haya debajo y en las isletas de tierra."""
    for s in DATA["species"]:
        species[shapely.contains_xy(Polygon(utm(s["r"])), e, n) & np.isin(species, s["from"])] = s["kind"]
    new = np.array([(*utm([p])[0], t["radius"], t["kind"]) for t in DATA["trees"] for p in t["points"]])
    far = np.hypot(e[:, None] - new[:, 0], n[:, None] - new[:, 1]).min(1) > 2.6
    far &= ~shapely.contains_xy(soft(), e, n)
    return [np.concatenate([a[far], new[:, k]]) for k, a in enumerate((e, n, r, species))]


def corners(roads, osm):
    """Entorno de cada cruce de calles, sin glorietas."""
    use, wide, ring = {}, {}, set()
    for r in roads:
        if r["cls"] == "service" or r["cls"].startswith(("motorway", "trunk")):
            continue
        for k, ref in enumerate(r["refs"]):
            use[ref] = use.get(ref, 0) + (1 if k in (0, len(r["refs"]) - 1) else 2)
            wide[ref] = max(wide.get(ref, 0), r["w"])
            if r["ring"]:
                ring.add(ref)
    return shapely.unary_union([Point(osm.nodes[k]).buffer(wide[k] / 2 + 7) for k, v in use.items() if v > 2 and k not in ring])


def ribbon(line, width):
    """Cinta recta por tramos."""
    c = shapely.get_coordinates(line)
    for a, b in zip(c, c[1:]):
        d = b - a
        l = np.hypot(*d)
        if l > 0.05:
            s = np.array([-d[1], d[0]]) / l * width / 2
            yield [a - s, b - s, b + s, a + s]


def drape(area, cell=10):
    """Triángulos de un polígono partidos por la malla del relieve, para que ninguno se hunda entre dos nudos."""
    w, s, e, n = area.bounds
    out = []
    for x in np.arange(E0 + (w - E0) // cell * cell, e, cell):
        for y in np.arange(N1 - np.ceil((N1 - s) / cell) * cell, n, cell):
            for half in ([(x, y), (x + cell, y + cell), (x, y + cell)], [(x, y), (x + cell, y), (x + cell, y + cell)]):
                for g in shapely.get_parts(area.intersection(Polygon(half))):
                    if g.geom_type == "Polygon" and g.area > 0.001:
                        out += [shapely.get_coordinates(t)[:3] for t in shapely.get_parts(shapely.constrained_delaunay_triangles(g))]
    return [[*t, t[2]] for t in out]


def beds():
    """Bancales de los huertos: polígono UTM y color. La foto da verdes, tierra roja y tierra seca; cuál toca a cada uno es inventado."""
    rnd = np.random.default_rng(5)
    tones = [(78, 96, 58), (92, 106, 64), (66, 84, 54), (142, 96, 72), (128, 104, 78), (156, 136, 104)]
    for quad in DATA["plots"]:
        a, b, c, d = np.array(utm(quad))
        at = lambda u, v: (a + (b - a) * u) * (1 - v) + (d + (c - d) * u) * v
        across, down = max(1, round(np.hypot(*(b - a)) / 9)), max(1, round(np.hypot(*(d - a)) / 2.6))
        for i in range(across):
            for j in range(down):
                if j % 4 == 0:
                    tone = rnd.integers(len(tones))
                e, f = 0.5 / 9, 0.35 / 2.6
                u0, u1, v0, v1 = (i + e) / across, (i + 1 - e) / across, (j + f) / down, (j + 1 - f) / down
                yield Polygon([at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)]), tuple(int(v) for v in np.clip(np.array(tones[tone if rnd.random() < 0.7 else rnd.integers(len(tones))]) + rnd.integers(-8, 9), 0, 255))


def tracks(rails):
    """Traviesas y carriles de la vía."""
    out = []
    for r in (g for r in rails for g in shapely.get_parts(r) if g.geom_type == "LineString"):
        for k in np.arange(0.5, r.length, 1):
            a, b = (np.array(r.interpolate(v).coords[0]) for v in (k - 0.15, k + 0.15))
            s = np.array([a[1] - b[1], b[0] - a[0]]) / 0.3 * 1.25
            out.append(([a - s, b - s, b + s, a + s], SLEEPER, 0.02))
        for side in (-0.72, 0.72):
            line = r.offset_curve(side)
            out += [(q, STEEL, 0.06) for g in shapely.get_parts(line) for q in ribbon(shapely.segmentize(g, 6), 0.12)]
    return out


def paint(roads, paths, osm, classes, near, flush, gores):
    """Marcas de color: cuadrilátero UTM, color y altura sobre la rasante. `near` son las esquinas."""
    asphalt, walk = classes[1], classes[2]
    near = shapely.unary_union([near, *(Polygon(utm(r)) for r in DATA["yellow"])])
    shapely.prepare(asphalt)
    shapely.prepare(walk)
    out = []
    # canto de los bordillos amarillos
    for part in shapely.get_parts(shapely.segmentize(asphalt.boundary.intersection(near), 3)):
        c = shapely.get_coordinates(part)
        for a, b in zip(c, c[1:]):
            d = b - a
            l = np.hypot(*d)
            if l < 0.1:
                continue
            s = np.array([-d[1], d[0]]) / l * 0.2
            mid = (a + b) / 2
            for side in (s, -s):
                if shapely.contains_xy(walk, *(mid + side)):
                    out.append(([a, b, b + side, a + side], YELLOW, RAISE + 0.012))
    # rebaje rojizo a cada lado de los pasos de peatones
    tree = shapely.STRtree([r["line"] for r in roads])
    for ref, tags in osm.node_tags.items():
        if tags.get("highway") != "crossing" or tags.get("crossing") == "unmarked":
            continue
        p = Point(osm.nodes[ref])
        i = tree.query_nearest(p, max_distance=3)
        if not len(i):
            continue
        line = roads[int(i[0])]["line"]
        s = line.project(p)
        a, b = (np.array(line.interpolate(np.clip(s + k, 0, line.length)).coords[0]) for k in (-1, 1))
        d = (b - a) / (np.hypot(*(b - a)) or 1)
        for side in (np.array([-d[1], d[0]]), np.array([d[1], -d[0]])):
            for off in np.arange(1.5, 11, 0.25):
                m = np.array([p.x, p.y]) + side * off
                if shapely.contains_xy(walk, *m):
                    quad = [m - d * 1.6 + side * 0.1, m + d * 1.6 + side * 0.1, m + d * 1.6 + side * 1.3, m - d * 1.6 + side * 1.3]
                    if all(shapely.contains_xy(walk, *q) for q in quad):
                        out.append((quad, BRICK, RAISE + 0.01))
                    break
    # el carril bici sigue en rojo al cruzar la calzada
    zebra = shapely.unary_union([Point(osm.nodes[k]).buffer(2.4) for k, t in osm.node_tags.items() if t.get("highway") == "crossing"])
    for w in paths:
        if w["cls"] == "cycleway":
            for g in shapely.get_parts(w["line"].intersection(asphalt).difference(zebra)):
                if g.geom_type == "LineString" and 1 < g.length < 40:
                    out += [(q, RED, LOW) for q in ribbon(shapely.segmentize(g, 5), w["w"])]
    for b in DATA["boxes"]:
        area = Polygon(utm(b["r"])).intersection(asphalt)
        out += hatch(area, 2.2, 0.16, YELLOW, (0.7854, 2.3562)) + [(q, YELLOW, FLAT) for g in shapely.get_parts(area) for q in ribbon(g.exterior, 0.18)]
    for f in DATA["fills"]:
        up = f.get("up", 0)  # con `up`, sobre la acera, y por capas
        area = Polygon(utm(f["r"]))
        if f.get("floor"):  # solo donde no hay césped ni agua
            area = area.difference(classes[3]).difference(classes[6])
        out += [(q, tuple(f["c"]), 0.12 + 0.012 * up if up else LOW if f.get("low") else FLAT) for q in drape(area if up else area.intersection(asphalt))]
    out += [(q, tone, 0.13) for bed, tone in beds() for q in drape(bed)]
    for s in DATA["strokes"]:
        out += [(q, YELLOW, FLAT) for q in ribbon(LineString(utm(s)), 0.14)]
    for h in DATA["humps"]:
        line = LineString(utm([h["a"], h["b"]]))
        for k in range(round(line.length / 0.5)):
            piece = substring(line, k * 0.5, (k + 1) * 0.5)
            out += [(q, YELLOW if k % 2 else BLACK, FLAT + 0.01) for q in ribbon(piece, 0.9)]
    outline = lambda area, wide: [(q, WHITE, FLAT) for g in shapely.get_parts(area) if g.geom_type == "Polygon" for q in ribbon(g.exterior, wide)]
    for g in shapely.get_parts(flush.buffer(-0.7).simplify(0.4)):
        out += [(q, GREEN, LOW) for q in drape(g)] + outline(g, 0.16)
    for g in shapely.get_parts(gores):
        out += hatch(g, 2.6, 0.5, WHITE, (0.7,)) + outline(g, 0.15)
    for i in DATA["islets"]:
        area = Polygon(utm(i["r"])).intersection(asphalt)
        out += hatch(area, 1.7, 0.6, WHITE, (i.get("turn", 0.5),)) + [(q, WHITE, FLAT) for g in shapely.get_parts(area) if g.geom_type == "Polygon" for q in ribbon(g.exterior, 0.15)]
    return out


def hatch(area, step, width, color, angles):
    """Rayado de un polígono."""
    out, c, R = [], np.array(area.centroid.coords[0]), 40
    for ang in angles:
        t, n = np.array([np.cos(ang), np.sin(ang)]), np.array([-np.sin(ang), np.cos(ang)])
        for o in np.arange(-R, R, step):
            cut = area.intersection(LineString([c + n * o - t * R, c + n * o + t * R]))
            out += [(q, color, FLAT) for g in shapely.get_parts(cut) if g.geom_type == "LineString" and g.length > 0.6 for q in ribbon(g, width)]
    return out


def spots(classes):
    """Mobiliario colocado a mano, en el formato de street.props."""
    out = [[s["k"], round(x * 10), round(z * 10), s["a"]] for s in DATA["spots"] for x, z in s["at"]]
    edge = classes[1].boundary

    def along(geom, step, kind, inward):
        for part in shapely.get_parts(geom):
            if part.geom_type != "LineString" and part.geom_type != "LinearRing":
                continue
            for s in np.arange(step / 2, part.length, step):
                a, b = (np.array(part.interpolate(np.clip(s + k, 0, part.length)).coords[0]) for k in (-0.3, 0.3))
                d = (b - a) / (np.hypot(*(b - a)) or 1)
                for side in (np.array([-d[1], d[0]]), np.array([d[1], -d[0]])):
                    m = (a + b) / 2 + side * 0.4
                    if inward.contains(Point(m)):
                        out.append([kind, round((m[0] - OX) * 10), round((OZ - m[1]) * 10), round(float(np.arctan2(d[1], d[0])), 2)])
                        break
    for x, z, r in DATA["domes"]:
        along(shapely.line_merge(edge.intersection(Point(utm([(x, z)])[0]).buffer(r))), 1.6, "media_esfera", classes[2])
    for i in (k for k in DATA["islets"] if not k.get("bare")):
        ring = Polygon(utm(i["r"])).intersection(classes[1])
        ring = max(shapely.get_parts(ring), key=lambda g: g.area)
        along(ring.exterior, 4.4, "hito", ring)
        if i.get("blocks"):
            along(substring(ring.exterior, 2.2, ring.exterior.length), 4.4, "separador", ring)
    return out


def extras(terrain):
    """Murales y letras sobre fachada, con la altura del terreno."""
    ground = lambda p: round(float(terrain.height(p[0] + OX, OZ - p[1])), 2)
    return {"murals": [[*w["a"], ground(w["a"]), *w["b"], ground(w["b"])] for w in DATA["walls"]],
            "words": [{**w, "y": round(ground(w["a"]) + w["y"], 2)} for w in DATA["letters"]]}
