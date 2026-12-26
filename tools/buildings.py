"""Edificios: altura con procedencia, tipología, pasajes, división de hileras y colores."""
import hashlib

import numpy as np
import shapely
import shapely.ops
from shapely.geometry import LineString, Polygon

import looks
import ortho
import sites
from config import OX, OZ

FLOOR = 3.0
YARD = [176, 168, 154]  # solería y toldos de los patios traseros
PATIO = 18  # fondo a partir del cual una hilera son dos, con patios en medio
SHADOW = 78  # brillo por debajo del cual un punto de la foto está en sombra
NAVE = 26  # frente de cada nave de un polígono que la fuente da en una pieza
HOUSE, BLOCK, SHOP, SCHOOL, HALL, ANNEX = range(6)  # tipologías que entiende el juego
HOUSES = {"house", "terrace", "detached", "semidetached_house", "residential_house", "bungalow"}
SCHOOLS = {"school", "college", "university", "kindergarten", "public", "civic", "library", "hospital", "government"}
SHOPS = {"retail", "commercial", "supermarket", "office", "sports_centre", "sports_hall", "train_station"}
HALLS = {"industrial", "warehouse", "hangar", "service", "parking"}


def polys(geom):
    return [g for g in getattr(geom, "geoms", [geom]) if isinstance(g, Polygon) and g.area > 3]


def width(poly):
    return 2 * poly.area / poly.length


def classify(items, school_area):
    """Asigna tipología y altura. `est` indica que la altura es estimada, no medida."""
    known = [b for b in items if (b["floors"] or 0) >= 4 and b["geom"].area > 300]
    kx = np.array([b["geom"].centroid.coords[0] for b in known])
    ka = np.array([b["geom"].area for b in known])
    kf = np.array([b["floors"] for b in known])

    def similar(poly):
        """Plantas del bloque conocido de tamaño parecido más cercano (a menos de 400 m)."""
        dist = np.hypot(*(kx - poly.centroid.coords[0]).T)
        ratio = np.maximum(ka / poly.area, poly.area / ka)
        ok = (dist < 400) & (ratio < 2)
        return int(kf[ok][np.argmin(dist[ok])]) if ok.any() else None

    for b in items:
        g, cls, floors = b["geom"], b["cls"], b["floors"]
        b["est"] = floors is None and b["height"] is None
        in_school = school_area.contains(g.centroid)
        if cls in SCHOOLS or in_school:
            kind = SCHOOL
        elif cls in SHOPS:
            kind = SHOP
        elif cls in HALLS or cls == "roof":
            kind = HALL
        elif cls == "apartments" or (floors or 0) >= 4:
            kind = BLOCK
        elif cls in HOUSES or (floors or 9) <= 3:
            kind = ANNEX if g.area < 35 and (floors or 1) == 1 else HOUSE
        elif g.area < 35:
            kind = ANNEX
        # sin clase ni plantas: una pieza ancha y grande es un bloque; el resto, viviendas en hilera
        elif g.area > 900 and width(g) > 11 and shapely.minimum_rotated_rectangle(g).area > 1.5 * g.area:
            kind = BLOCK
        else:
            kind = HOUSE
        if floors is None:
            floors = {HOUSE: 2, SCHOOL: 2, SHOP: 2, HALL: 1, ANNEX: 1}.get(kind) or similar(g) or 4
        b["kind"], b["floors"] = kind, floors
        b["h"] = b["height"] or floors * FLOOR + {HOUSE: 0.3, BLOCK: 1.0, SHOP: 1.5, SCHOOL: 1.0, HALL: 4.0, ANNEX: -0.4}[kind]


def split(poly, step):
    """Corta una hilera en tramos perpendiculares a su eje. Devuelve piezas y las líneas de corte."""
    box = np.array(shapely.minimum_rotated_rectangle(poly).exterior.coords)[:4]
    u, v = box[1] - box[0], box[3] - box[0]
    if np.hypot(*u) < np.hypot(*v):
        u, v = v, u
    length = np.hypot(*u)
    n = int(round(length / step))
    if n < 2:
        return [poly], []
    cuts = []
    for k in range(1, n):
        a = box[0] + u * k / n
        cuts.append(LineString([a - v * 0.1, a + v * 1.1]))
    return polys(shapely.ops.split(poly, shapely.geometry.MultiLineString(cuts))), cuts


def seed(text):
    return int(hashlib.md5(text.encode()).hexdigest()[:8], 16)


def roof_color(image, poly):
    inner = poly.buffer(-0.8)
    poly = inner if inner.area > 4 else poly
    x0, y0, x1, y1 = poly.bounds
    e, n = np.meshgrid(np.arange(x0, x1, 0.7), np.arange(y0, y1, 0.7))
    ok = shapely.contains_xy(poly, e.ravel(), n.ravel())
    if not ok.any():
        return [170, 150, 135]
    r, c = ortho.pixel(e.ravel()[ok], n.ravel()[ok])
    r, c = np.clip(r, 0, image.shape[0] - 1), np.clip(c, 0, image.shape[1] - 1)
    seen = image[r, c]
    # la sombra que un edificio echa sobre otro no es el color de su cubierta
    lit = seen[seen.mean(1) > SHADOW]
    return [int(v) for v in np.median(lit if len(lit) > 0.2 * len(seen) else seen, axis=0)]


def build(items, passages, terrain, image, playable, fixes):
    """Piezas finales en coordenadas locales (decímetros)."""
    out = []
    tunnel = shapely.unary_union([p.buffer(2.6, cap_style="square") for p in passages]) if passages else Polygon()
    for b in items:
        fix = fixes.get(b["id"], {})
        if "floors" in fix:
            b["floors"], b["est"] = fix["floors"], False
            b["h"] = b["floors"] * FLOOR + 1
        g = shapely.make_valid(b["geom"].simplify(0.1 if "site" in b else 0.25))
        inside = playable.intersects(g)
        for part in [g] if "site" in b else [q for part in polys(g) for q in looks.straight(part)]:
            step = None if b.get("lone") or "site" in b else {HOUSE: 7.5, BLOCK: 21, SCHOOL: 24, HALL: NAVE if part.area > 1500 else None}.get(b["kind"])
            pieces, cuts = split(part, step) if step and part.area > 160 and inside else ([part], [])
            line = shapely.unary_union(cuts).buffer(0.05) if cuts else None
            back = None
            if cuts and b["kind"] == HOUSE:
                pieces, back = patios(pieces, line)
            for piece in pieces:
                # los pasajes bajo edificio dejan hueco en planta baja y edificio por encima
                through = "site" not in b and piece.intersects(tunnel)
                sections = [(q, 0) for q in polys(piece.difference(tunnel))] if through else [(piece, 0)]
                if through:
                    sections += [(q, 4.8) for q in polys(piece.intersection(tunnel))]
                if "y" in b.get("site", ()):
                    sections = [(piece, b["site"]["y"])]
                for sec, base in sections:
                    out.append(record(b, sec, base, line, tunnel if through else None, terrain, image, inside))
            for piece in back or []:
                out.append({**record({**b, "floors": 1, "h": 3.1}, piece, 0, back_line(piece), None, terrain, image, inside), "c": YARD})
    return even(out)


def even(pieces):
    """Las casas de una promoción llevan la misma cubierta: la anotada en looks.json o, si no hay, un color cercano a la mediana de
    todas; y todas de teja o ninguna (el juego lo decide por lo cálido del color)."""
    groups = {}
    for p in pieces:
        roof = p.pop("roof", None)
        if p["k"] != HOUSE or p["c"] is YARD:
            continue
        if roof:
            p["c"] = cover(p, **roof)
        elif "y" in p:
            groups.setdefault(p["y"], []).append(p)
    for group in groups.values():
        mean = np.median([p["c"] for p in group], 0)
        for p in group:
            r, g, b = mean * 0.8 + np.array(p["c"]) * 0.2
            p["c"] = [round(float(v)) for v in ((r, min(g, r * 0.83), min(b, r * 0.74)) if mean[0] > mean[2] * 1.05 else (r, g, max(b, r / 1.2)))]
    tiled = []
    for p in pieces:
        if p["k"] == HOUSE and p["c"] is not YARD and p["c"][0] > p["c"][2] * TILED and "q" not in p and "b" not in p and len(p["r"]) == 1:
            tiled.append(p)
    # las casas que la fuente da una a una no saben cuáles de sus muros son medianeros: se ve en las vecinas
    shape = lambda p: Polygon(np.array(p["r"][0]).reshape(-1, 2) / 10)
    near = shapely.STRtree([shape(p).buffer(0.5) for p in pieces if p["k"] == HOUSE and p["c"] is not YARD])
    for p in tiled:
        c = np.array(p["r"][0]).reshape(-1, 2) / 10
        mids = shapely.points((c + np.roll(c, -1, 0)) / 2)
        touch = np.bincount(near.query(mids, predicate="intersects")[0], minlength=len(mids)) > 1
        saddle(p, touch | (np.array(p.get("p", [0] * len(mids))) == 1))
    return pieces


def modern(c):
    """¿Azotea de chalé moderno? La teja es cálida u oscura; las azoteas, claras y casi grises."""
    return sum(c) > 345 and c[0] < c[2] * 1.2


TILED = 1.22  # rojo entre azul a partir del cual el juego pone teja


def cover(p, tile=None, flat=None):
    """Cubierta anotada: teja de un tono, con leves diferencias de casa en casa, o azoteas, con alguna de barro y alguna encalada."""
    rnd = np.random.default_rng(p["s"] + sum(p["r"][0][:2]) % 9973)
    base = np.array(tile or flat, float)
    if flat:
        pick = rnd.random()
        base = np.array([168, 140, 130]) if pick < 0.2 else np.array([196, 190, 180]) if pick < 0.32 else base
    r, g, b = base * rnd.uniform(0.92, 1.08)
    return [round(v) for v in ((r, g, b) if tile else (r, max(g, r * 0.88), max(b, r / 1.2)))]


def saddle(p, shared, slope=0.42):
    """Tejado a dos aguas de una casa en hilera con entrantes: la cumbrera corre a lo largo de la calle, a media casa, y los hastiales
    cierran lo que asoma sobre el alero. Deja `q` (faldones) y `u` (hastiales), que el juego ya sabe dibujar."""
    ring = np.array(p["r"][0], float).reshape(-1, 2) / 10 * [1, -1]
    side = np.roll(ring, -1, 0) - ring
    long = np.hypot(*side.T)
    if not shared.any():
        return
    # de las dos direcciones de la casa, la que suma más medianera es la que va de calle a patio
    k = int(np.argmax(np.where(shared, long, 0)))
    v = side[k] / long[k]
    along = np.abs(side @ v) > 0.7 * long
    if long[shared & ~along].sum() > long[shared & along].sum():
        v = np.array([-v[1], v[0]])
    if np.ptp(ring @ v) > 17 > np.ptp(ring @ [-v[1], v[0]]):  # la fila de testero, que la fuente da en una pieza
        v = np.array([-v[1], v[0]])
    t = ring @ v
    low, high = t.min(), t.max()
    if not 4 < high - low < 17:
        return
    lift = lambda c: slope * np.minimum(c @ v - low, high - c @ v)
    axis = np.array([-v[1], v[0]])
    o = ring[0] + v * ((low + high) / 2 - t[0])
    verts, index, ends = [], [], []
    for half in shapely.get_parts(shapely.ops.split(Polygon(ring), LineString([o - axis * 60, o + axis * 60]))):
        half = shapely.geometry.polygon.orient(half, 1.0)
        for tri in shapely.get_parts(shapely.constrained_delaunay_triangles(half)):
            c = shapely.get_coordinates(tri)[:3]
            index += range(len(verts), len(verts) + 3)
            verts += [(round(x * 10), round(-y * 10), round(h * 100)) for (x, y), h in zip(c, lift(c))]
        c = shapely.get_coordinates(half.exterior)
        h = lift(c)
        for i in range(len(c) - 1):
            ridge = abs((c[i] - o) @ v) < 0.02 and abs((c[i + 1] - o) @ v) < 0.02
            if not ridge and max(h[i], h[i + 1]) > 0.1 and np.hypot(*(c[i + 1] - c[i])) > 0.1:
                ends += [round(float(n), 2) for n in (c[i][0], -c[i][1], h[i], c[i + 1][0], -c[i + 1][1], h[i + 1])]
    p["q"], p["u"] = [[n for q in verts for n in q], index], ends


def patios(pieces, cuts):
    """Dos hileras espalda con espalda que la fuente da como un solo macizo: entre las casas de cada calle quedan patios y cuerpos de una planta."""
    houses, back = [], []
    for piece in pieces:
        box = np.array(shapely.minimum_rotated_rectangle(piece).exterior.coords)[:4]
        side = max(((box[i], box[(i + 1) % 4], box[(i + 3) % 4]) for i in range(4)), key=lambda s: cuts.intersection(LineString([s[0], s[1]]).buffer(0.8)).area)
        o, u, v = side[0], side[1] - side[0], side[2] - side[0]
        if not PATIO <= np.hypot(*u) <= 40 or np.hypot(*v) > 12 or piece.area < 0.85 * np.hypot(*u) * np.hypot(*v):
            houses.append(piece)
            continue
        depth = min(0.38, 11 / np.hypot(*u))
        strip = lambda a, b: Polygon([o + u * a - v, o + u * b - v, o + u * b + 2 * v, o + u * a + 2 * v])
        houses += polys(piece.intersection(strip(-1, depth))) + polys(piece.intersection(strip(1 - depth, 2)))
        back += polys(piece.intersection(strip(depth, 1 - depth)))
    return houses, back


def back_line(piece):
    """Los patios no tienen fachada: todo su contorno son medianeras."""
    return piece.exterior.buffer(0.05)


def hipped(poly, slope=0.42, step=1.2):
    """Tejado a cuatro aguas: la altura crece con la distancia al alero. Vértices (dm, dm, cm) e índices."""
    ring = poly.simplify(0.4).buffer(0.35, join_style="mitre")
    edge, level, k = ring.exterior, ring, 0
    corners = []
    while not level.is_empty:
        inner = ring.buffer(-(k + 1) * step, join_style="mitre")
        # cada anillo entre dos retranqueos cae sobre los faldones
        for part in polys(level.difference(inner)):
            for t in shapely.constrained_delaunay_triangles(part).geoms:
                corners += t.exterior.coords[:3]
        level, k = inner, k + 1
    p = np.array(corners)
    rise = 100 * slope * shapely.distance(edge, shapely.points(p))
    verts, index = np.unique(np.round(np.column_stack([(p[:, 0] - OX) * 10, (OZ - p[:, 1]) * 10, rise])).astype(int), axis=0, return_inverse=True)
    return [verts.ravel().tolist(), index.ravel().tolist()]


def record(b, poly, base, cuts, tunnel, terrain, image, inside):
    poly = shapely.geometry.polygon.orient(poly, 1.0)
    rings, party = [], []
    for ring in (poly.exterior, *poly.interiors):
        c = np.array(ring.coords)[:-1, :2]
        rings.append([v for e, n in c for v in (round((e - OX) * 10), round((OZ - n) * 10))])
        mids = (c + np.roll(c, -1, axis=0)) / 2
        party += [int(cuts is not None and cuts.contains(shapely.Point(m))) for m in mids]
        if "court" in b:  # fachadas que dan al patio interior
            party[-len(mids):] = [v or 2 * int(b["court"].distance(shapely.Point(m)) < 0.3) for v, m in zip(party[-len(mids):], mids)]
    c = np.array(poly.exterior.coords)[:, :2]
    h = terrain.height(c[:, 0], c[:, 1])
    ref = float(np.mean(terrain.height(b["datum"][:, 0], b["datum"][:, 1]) if "site" in b else h[:-1]))
    rec = {"r": rings, "g": round(float(h.min()) - 0.6, 2), "t": round(ref + b["h"], 2), "f": b["floors"],
           "k": b["kind"], "c": b.get("paint") or roof_color(image, poly), "s": seed(b["id"]) % 100000, "e": int(b["est"])}
    if base:
        rec["b"] = round(ref + base, 2)
    if b.get("lone") and b["kind"] == HOUSE and "site" not in b and inside and not base and not b.get("look") and modern(rec["c"]):
        b = {**b, "look": "casa_moderna"}
        rec["c"] = [round(v * 0.25 + w * 0.75) for v, w in zip(rec["c"], (196, 192, 186))]
    elif b.get("lone") and not b.get("gable") and "site" not in b and inside and not base and 45 < poly.area < 450 and rec["c"][0] > rec["c"][2] * 1.12:
        rec["q"] = hipped(poly)
    if any(party):
        rec["p"] = party
    if b.get("roof"):
        rec["roof"] = b["roof"]
    if "style" in b:
        rec["y"] = b["style"]
    if b.get("look"):
        rec["l"] = "espana_puerta" if base and b["look"] == "espana" else b["look"]
        ring = looks.penthouse(poly) if b["kind"] == BLOCK and b["floors"] >= 4 and b["look"] != "espana" and not base else None
        if ring:
            rec["x"] = [round(float(v), 1) for e, n in ring for v in (e - OX, OZ - n)]
    if b["name"]:
        rec["n"] = b["name"]
    if "site" in b:
        sites.decorate(rec, b, poly, terrain)
    return rec


def absorb(items):
    """Une a su vecino las astillas de menos de 25 m² pegadas a él: sus muros coinciden y parpadean al dibujarse."""
    tree = shapely.STRtree([b["geom"] for b in items])
    gone = set()
    for i, b in enumerate(items):
        if b["geom"].area > 25 or "site" in b:
            continue
        near = b["geom"].buffer(0.15, join_style="mitre")
        best = max((j for j in tree.query(near, predicate="intersects") if j != i and j not in gone and "site" not in items[j] and items[j]["geom"].area > 60),
                   key=lambda j: near.intersection(items[j]["geom"]).area, default=None)
        if best is None or near.intersection(items[best]["geom"]).area < 0.15 * 0.3 * b["geom"].length:
            continue
        whole = shapely.unary_union([near, items[best]["geom"]])
        if whole.geom_type == "Polygon":
            items[best]["geom"] = whole
            gone.add(i)
    return [b for i, b in enumerate(items) if i not in gone]
