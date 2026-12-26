"""Suelo: clases de superficie sin solapes, malla por sectores y mapa de clases de 1 m."""
import numpy as np
import shapely
from PIL import Image, ImageDraw
from shapely.geometry import box

import aerial
import details
import landmarks
import parcels
import parking
import street
from buildings import HOUSE
from config import E0, E1, N0, N1, OX, OZ

SECTOR = 200
BASE, ASPHALT, SIDEWALK, GRASS, PLAZA, PITCH, WATER, TRACK, CYCLE, RAIL, PAINT, KERB = range(12)
YARD = 13  # patio o terraza particular
WALK = 1.7  # acera mínima ante una fachada
WILD = 12  # solo en el mapa de clases
RAISE = 0.12  # todo lo que no es calzada queda un bordillo por encima


def gores(roads):
    """Cuñas entre una vía rápida y su ramal: en la calle son asfalto rayado."""
    lanes = shapely.unary_union([r["line"].buffer(r["w"] / 2, cap_style="flat", quad_segs=3) for r in roads if r["cls"].startswith("motorway")])
    return shapely.unary_union([g for g in shapely.get_parts(lanes.buffer(2.2, quad_segs=2).buffer(-2.2, quad_segs=2).difference(lanes).buffer(-0.15).buffer(0.15)) if g.area > 12])


def flush(roads):
    """Medianas que solo están pintadas: el carril bici verde del centro de la avenida (`flush` de details.json)."""
    return medians([r for r in roads if r["name"] in details.DATA["flush"]])


def medians(roads):
    """Mediana entre las dos calzadas de una avenida cuyos ejes van a menos de 11 m: OSM no la dibuja y el ancho por defecto la taparía."""
    pairs = {}
    for r in roads:
        if r["oneway"] and r["name"] and not r["ring"] and r["cls"] in ("secondary", "tertiary"):
            pairs.setdefault(r["name"], []).append(r["line"])
    out = []
    for name, lines in pairs.items():
        both = shapely.unary_union(lines)
        cross = shapely.unary_union([r["line"].buffer(r["w"] / 2 + 1.2, cap_style="flat") for r in roads if r["name"] != name and r["line"].intersects(both)])
        gap = both.buffer(5.5, cap_style="flat").buffer(-5.45).difference(both.buffer(2.6, cap_style="flat")).difference(cross).buffer(-0.5).buffer(0.5)
        out += [g for g in shapely.get_parts(gap) if g.area > 25]
    return shapely.unary_union(out)


def fast(r):
    """Vías rápidas: no tienen acera, así que no deciden el pavimento de las de al lado."""
    return r["cls"].startswith("motorway") or "Autovía" in r["name"]


def hedgerow(roads):
    """Mediana de la A-376: franja de tierra con adelfas entre las dos calzadas."""
    both = shapely.unary_union([r["line"] for r in roads if "Autovía" in r["name"]])
    lanes = shapely.unary_union([r["line"].buffer(r["w"] / 2 + 0.5, cap_style="flat", quad_segs=3) for r in roads if not r["cls"].startswith("motorway_link")])
    gap = both.buffer(10.5, quad_segs=3).buffer(-10.4, quad_segs=3).difference(lanes).buffer(-0.7).buffer(0.7, quad_segs=2)
    return shapely.unary_union([g for g in shapely.get_parts(gap) if g.area > 60])


def verge(r, tree):
    """Ancho de acera de una vía. En los sectores sin edificar la foto las muestra más anchas."""
    if r["cls"] == "service":
        return 1.5
    if parking.unbuilt(r, tree):
        return 3.4
    return 1.8 if r["w"] < 6 else 2.4


FAIRWAY, GREEN, TEE, SAND, SLAB = (84, 116, 54), (98, 144, 74), (92, 130, 62), (186, 172, 136), (132, 128, 119)


def ruins(osm):
    """Edificios derribados de los que solo queda la solera."""
    return [g for g, t in osm.areas(lambda t: t.get("building") == "ruins" and t.get("building:levels") == "0")]


def canal(osm):
    """Lámina de agua del canal: OSM solo da el eje y la ortofoto, unos 17 m de ancho."""
    lines = [osm.line(r) for r, t in osm.ways.values() if t.get("waterway") == "canal"]
    return shapely.unary_union([g.buffer(8.5, cap_style="flat", quad_segs=4) for g in lines if g is not None])


def ponds(osm):
    """Agua natural con su color: el canal baja turbio y las lagunas son verdosas. Las que OSM dibuja mal llevan la orilla trazada en la ortofoto."""
    fixed = details.zone("ponds")
    lakes = [g for g, t in osm.areas(lambda t: t.get("natural") == "water" and t.get("water") != "canal") if g.intersection(fixed).area < 100]
    return [(canal(osm), (100, 116, 104)), *((g, (70, 88, 80)) for g in (*lakes, fixed))]


def turf(osm):
    """Piezas del campo de golf y soleras, sin solapes y con su color: van sobre el césped como si fueran pistas."""
    kinds = ((("bunker",), SAND), (("green",), GREEN), (("tee",), TEE), (("fairway", "driving_range"), FAIRWAY))
    out, used = [(g, SLAB) for g in ruins(osm)], shapely.Polygon()
    for names, color in kinds:
        area = shapely.unary_union([g for g, _ in osm.areas(lambda t: t.get("golf") in names)])
        # un dedo más pequeñas, como las pistas: así el color no se mezcla con el de al lado
        out += [(p, color) for p in parcels.polygons(area.difference(used).buffer(-0.06)) if p.area > 4]
        used = used.union(area)
    return out


def surfaces(osm, roads, paths, rails, items, bands):
    """Polígonos por clase, de mayor a menor prioridad y mutuamente excluyentes."""
    u = shapely.unary_union
    lane = [r["line"].buffer(r["w"] / 2, cap_style="round", quad_segs=4) for r in roads]
    lots = parking.lots(osm, True) + parking.strips(roads, bands) + details.paved() + [gores(roads)]
    asphalt = u(lane + lots)
    # se rellenan las rendijas entre calzadas casi pegadas
    asphalt = asphalt.buffer(0.8, quad_segs=2).buffer(-0.8, quad_segs=2)
    island = medians([r for r in roads if r["name"] not in details.DATA["flush"]]).difference(details.soft().union(u(details.paved())))
    asphalt = u([asphalt, flush(roads).buffer(1)])
    asphalt = asphalt.difference(island)
    # ante una fachada siempre queda acera: el asfalto solo pasa de ahí por el carril imprescindible
    walls = u([b["geom"] for b in items]).buffer(WALK, join_style="mitre")
    core = u([r["line"].buffer(min(r["w"] / 2, 1.7 if r["oneway"] else 2.5), cap_style="flat") for r in roads])
    asphalt = asphalt.difference(walls.difference(core)).buffer(-0.7, quad_segs=2).buffer(0.7, quad_segs=2).simplify(0.12)
    # islotes minúsculos entre calzadas: se asfaltan
    asphalt = u([shapely.Polygon(g.exterior, [h for h in g.interiors if shapely.Polygon(h).area > 14]) for g in shapely.get_parts(asphalt) if g.area > 12])
    homes = shapely.STRtree([b["geom"] for b in items])
    urban = [r["line"].buffer(r["w"] / 2 + verge(r, homes), quad_segs=4) for r in roads
             if not r["cls"].startswith("motorway") and not r["aisle"]]
    urban += [g.buffer(1.8, join_style="mitre") for g in lots + parking.lots(osm, False)]
    urban.append(island)
    middle = hedgerow(roads)
    asphalt = asphalt.difference(middle)
    field = u([*parking.lots(osm, False), details.soft(), middle])

    def ways(*cls):
        return u([p["line"].buffer(p["w"] / 2, quad_segs=3) for p in paths if p["cls"] in cls and not p["area"]])

    def area(test):
        return u([g for g, _ in osm.areas(test)])

    plaza = area(lambda t: t.get("highway") == "pedestrian" or t.get("place") == "square")
    lawn = landmarks.ground("grass")
    dirt = landmarks.ground("dirt").difference(lawn)
    plaza = plaza.difference(lawn.union(dirt))
    layers = [
        (ASPHALT, asphalt),
        (RAIL, u([*(r.buffer(1.7) for r in rails), street.trench(rails, asphalt)]) if rails else shapely.Polygon()),
        (WATER, u([area(lambda t: t.get("leisure") == "swimming_pool"), *(g for g, _ in ponds(osm))])),
        (CYCLE, ways("cycleway")),
        (SIDEWALK, u(urban).difference(field).simplify(0.15)),
        # un dedo más pequeñas: si dos se tocan, sus triángulos se mezclarían y el color también
        (PITCH, u([*(g.buffer(-0.06) for g, _ in osm.areas(lambda t: t.get("leisure") == "pitch")), *(g for g, _ in turf(osm))])),
        (PLAZA, u([plaza, ways("footway", "pedestrian", "steps")])),
        (TRACK, u([ways("track", "path"), dirt, details.zone("dirt"), details.zone("earth"), middle, *parking.lots(osm, False)])),
        (GRASS, area(lambda t: t.get("leisure") in ("park", "garden", "golf_course") or t.get("landuse") == "grass" or t.get("natural") in ("grassland", "scrub")).union(lawn).union(details.zone("lawn")).union(details.zone("turf"))),
    ]
    used, out = shapely.Polygon(), {}
    for cls, geom in layers:
        out[cls] = shapely.make_valid(geom.difference(used)) if not used.is_empty else geom
        used = used.union(geom)
    # relleno final: jardines de piscina y pavimento hasta las fachadas
    solid = shapely.unary_union([b["geom"] for b in items]).buffer(0.05)
    garden = street.pool_gardens(osm, items).difference(shapely.union_all([out[c] for c in (ASPHALT, RAIL, CYCLE, SIDEWALK, PITCH, PLAZA, TRACK)] + [solid]))
    lawn = garden.difference(used)
    out[GRASS] = u([out[GRASS], lawn])
    out[SIDEWALK] = u([out[SIDEWALK], street.frontage(u([out[ASPHALT], out[SIDEWALK]]), items).simplify(0.2).difference(u([used, lawn, street.communes(osm, out[ASPHALT], items)]))])
    # patio delantero de las hileras: la acera no llega hasta su puerta
    rows = [b["geom"] for b in items if b["kind"] == HOUSE and not b.get("lone") and "site" not in b]
    shops = u([shapely.Point(osm.nodes[r]).buffer(9) for r, t in osm.node_tags.items() if "shop" in t or t.get("amenity") in ("bar", "cafe", "restaurant", "pub", "fast_food", "pharmacy", "bank")])
    keep = street.Near(*(out[c] for c in (RAIL, WATER, CYCLE, PITCH, PLAZA, TRACK, GRASS)), u([b["geom"] for b in items]))
    out[SIDEWALK] = shapely.make_valid(out[SIDEWALK].difference(parcels.gardens(rows, street.Near(out[ASPHALT]), keep, shops)))
    return out, garden


def class_raster(classes):
    """Una celda por metro, para saber en el juego qué se pisa."""
    img = Image.new("L", (E1 - E0, N1 - N0), BASE)
    draw = ImageDraw.Draw(img)
    for cls in (YARD, GRASS, TRACK, PLAZA, PITCH, SIDEWALK, CYCLE, WATER, RAIL, ASPHALT):
        if cls not in classes:
            continue
        layer = Image.new("1", img.size, 0)
        d = ImageDraw.Draw(layer)
        # de fuera adentro: el hueco de un anillo de calles no puede borrar el aparcamiento que tiene dentro
        rings = [g for g in shapely.get_parts(shapely.get_parts(classes[cls])) if g.geom_type == "Polygon" and not g.is_empty]
        for g in sorted(rings, key=lambda g: -shapely.Polygon(g.exterior).area):
            d.polygon([(e - E0, N1 - n) for e, n in g.exterior.coords], fill=1)
            for hole in g.interiors:
                d.polygon([(e - E0, N1 - n) for e, n in hole.coords], fill=0)
        img.paste(cls, (0, 0), layer)
    return np.array(img)


def wild(raster, solid, dry):
    """Marca en el mapa de clases el suelo con hierba seca: descampados, campo y parques sin riego, no los jardines de las casas."""
    from scipy.ndimage import binary_opening, distance_transform_edt
    open_land = binary_opening((raster == BASE) & (distance_transform_edt(~solid) > 11), iterations=3)
    raster[open_land | ((raster == GRASS) & dry)] = WILD
    return raster


def yards(image, classes, items, playable, parks):
    """Reparte lo que queda sin clase junto a los edificios según la ortofoto: césped, patio o tierra."""
    u = shapely.unary_union
    solid = u([b["geom"] for b in items]).buffer(0.02)
    near = u([b["geom"].buffer(40, quad_segs=2) for b in items if playable.intersects(b["geom"])])
    free = near.intersection(playable).difference(u([*classes.values(), solid])).buffer(-0.3).buffer(0.3)
    small = aerial.tones(image)
    lawn, paved = aerial.cover(small, free, u([b["geom"].buffer(14, quad_segs=2) for b in items if b.get("lone")]))
    albero = aerial.bare(small, shapely.make_valid(classes[GRASS]).intersection(u(parks)).intersection(playable))
    # los claros se cierran alrededor de cada copa: debajo de un olivo no hay una isla de césped
    albero = albero.buffer(4.5, quad_segs=2).buffer(-4.5, quad_segs=2)
    # la parcela de un chalé es jardín salvo lo que la foto muestra pavimentado
    leafy = aerial.leafy(small, u([b["geom"].buffer(16, quad_segs=2) for b in items if b.get("lone")]).intersection(free))
    paved, lawn = paved.difference(leafy), u([lawn, leafy])
    # pegado a una casa y sin verde, es terraza: las de barro cocido se confunden con tierra en la foto
    porch = u([b["geom"].buffer(2.2 if b.get("lone") else 4.5, quad_segs=2) for b in items if b["kind"] == HOUSE])
    paved = u([paved, porch.intersection(free).difference(lawn)])
    # sigue por debajo de los edificios y sin rendijas de tierra: recortarlo casa por casa costaba 200.000 triángulos
    taken = u([*classes.values(), lawn])
    paved = u([paved, solid.intersection(paved.buffer(1))]).buffer(1.2, quad_segs=1, join_style="mitre").buffer(-1.6, quad_segs=1, join_style="mitre").buffer(0.8, quad_segs=1, join_style="mitre").simplify(0.4)
    paved = u([shapely.Polygon(g.exterior, [h for h in g.interiors if shapely.Polygon(h).area > 40]) for g in shapely.get_parts(paved) if g.area > 12])
    paved = paved.difference(taken).intersection(playable)
    paved = u([g for g in shapely.get_parts(paved) if g.area > 3 and g.buffer(-0.25).area > 0])
    return {**classes, GRASS: u([classes[GRASS].difference(albero), lawn]), TRACK: u([classes[TRACK], albero]), YARD: paved}


def lanes(roads, asphalt, pale):
    """Asfalto partido por calle, de la más importante a la menor: el cambio de firme cae en el borde de la vía y no a saltos de triángulo."""
    rank = {"motorway": 0, "trunk": 0, "primary": 1, "secondary": 1, "tertiary": 2, "service": 4}
    groups = {}
    for r in roads:
        k = rank.get(r["cls"].split("_")[0], 3)
        v = 0 if k == 0 else PAVED[paving(r["name"]) % 4]
        groups.setdefault((k, v), []).append(r["line"].buffer(r["w"] / 2 + 0.4, cap_style="flat", quad_segs=3))
    out, left = [(CONCRETE, asphalt.intersection(pale))], asphalt.difference(pale)
    for (_, v), geoms in sorted(groups.items()):
        zone = shapely.union_all(geoms).buffer(1.5, quad_segs=2).buffer(-1.5, quad_segs=2)  # sin cuñas en las curvas, entre un tramo y el siguiente
        out.append((v, left.intersection(zone)))
        left = left.difference(zone)
    return out + [(0, left)]


CONCRETE = 4  # hormigón claro
PAVED = (0, 0, 2, 3)  # las dos primeras variantes de asfalto comparten textura


def paving(name):
    return sum(map(ord, name)) * 13 % 251


def variants(cls, pts, tree, names, plots):
    """Modelo de pavimento de cada triángulo: cada calle tiene el suyo, y no cambia a mitad de tramo."""
    out = np.zeros(len(pts), np.uint8)
    yard = np.nonzero(cls == YARD)[0]
    if len(yard):
        out[yard] = np.repeat(plots.nearest(shapely.points(pts[yard].reshape(-1, 3, 2).mean(1))) * 7 % 251, 3)
    paved = np.nonzero(np.isin(cls, (SIDEWALK, PLAZA)))[0]
    if len(paved):
        mid = pts[paved].reshape(-1, 3, 2).mean(1)
        out[paved] = np.repeat(names[tree.nearest(shapely.points(mid))], 3)
    return out


def pitch_colors(osm, image):
    """Color real de cada pista: la mediana de la ortofoto dentro de ella."""
    from buildings import roof_color
    areas = osm.areas(lambda t: t.get("leisure") == "pitch")
    geoms = [g for g, _ in areas]
    inner = [g if g.geom_type == "Polygon" else max(g.geoms, key=lambda p: p.area) for g in geoms]
    color = np.array([roof_color(image, g) for g in inner], float)
    # la foto las da oscuras y apagadas: más saturación y brillo acotado, mismo tono
    grey = color.mean(1, keepdims=True)
    color = np.clip(grey + (color - grey) * 1.7, 5, 255)
    top = color.max(1, keepdims=True)
    color *= np.clip(top, 75, 140) / top
    known = [t.get("color") for _, t in areas]
    for fix in details.DATA["pitch_colors"]:
        known[int(shapely.STRtree(geoms).nearest(shapely.Point(details.utm([fix["at"]])[0])))] = fix["c"]
    for k, c in enumerate(known):
        if c:
            color[k] = c
    links = turf(osm)
    return shapely.STRtree(geoms + [g for g, _ in links]), np.concatenate([color.clip(0, 255), [c for _, c in links]]).astype(np.uint8), ponds(osm)


def sector_mesh(ix, iy, classes, asphalt, paint, terrain, tint, pitches, corner):
    """Vértices (x, y, z, clase), color y variante de asfalto de un sector de 200 m. x, z relativos a su esquina noroeste."""
    e0, n1 = E0 + ix * SECTOR, N1 - iy * SECTOR
    zone = box(e0, n1 - SECTOR, e0 + SECTOR, n1)
    c = terrain.CELL
    tris = []
    for i in range(SECTOR // c):
        for j in range(SECTOR // c):
            x, y = e0 + i * c, n1 - j * c
            tris.append([(x, y), (x, y - c), (x + c, y)])
            tris.append([(x + c, y), (x, y - c), (x + c, y - c)])
    cells = shapely.polygons(np.array(tris, float))
    xy, kind = [], []
    left = cells
    # el asfalto entra por tramos de firme: su código lleva la variante a cuestas
    for cls, geom in [(ASPHALT + 100 * (v + 1), g) for v, g in asphalt] + [(k, g) for k, g in classes.items() if k != ASPHALT]:
        local = shapely.make_valid(shapely.clip_by_rect(geom, *zone.bounds)) if geom.intersects(zone) else None
        if local is None or local.is_empty:
            continue
        shapely.prepare(local)
        hit = shapely.intersects(local, left)
        parts = shapely.intersection(left[hit], local)
        emit(parts, cls, xy, kind)
        left = np.concatenate([left[~hit], shapely.difference(left[hit], local)])
        left = left[~shapely.is_empty(left)]
    emit(left, BASE, xy, kind)
    pts = np.array(xy).reshape(-1, 2)
    code = np.repeat(np.array(kind, int), 3)
    cls, firm = (code % 100).astype(np.uint8), np.maximum(code // 100 - 1, 0).astype(np.uint8)
    y = terrain.height(pts[:, 0], pts[:, 1]) + np.where((cls == ASPHALT) | (cls == RAIL), 0, RAISE)
    y -= np.where(cls == WATER, 0.1, 0)

    # marcas y bordillos: blancos salvo que traigan color
    quads = [p for p in paint if zone.contains(shapely.Point(p[0][0]))]
    shade = np.full((0, 3), 255, np.uint8)
    if quads:
        q = np.array([p[0] for p in quads])[:, [0, 1, 2, 0, 2, 3]].reshape(-1, 2)
        pts, cls = np.concatenate([pts, q]), np.concatenate([cls, np.full(len(q), PAINT, np.uint8)])
        y = np.concatenate([y, terrain.height(q[:, 0], q[:, 1]) + np.repeat([p[2] for p in quads], 6)])
        shade = np.repeat(np.array([p[1] for p in quads], np.uint8), 6, 0)
    kp, ky = kerbs(classes[ASPHALT], zone, terrain)
    if len(kp):
        pts, y = np.concatenate([pts, kp]), np.concatenate([y, ky])
        cls = np.concatenate([cls, np.full(len(kp), KERB, np.uint8)])
        yellow = np.repeat(shapely.contains_xy(corner, kp.reshape(-1, 6, 2)[:, :2].mean(1)), 6)
        shade = np.concatenate([shade, np.where(yellow[:, None], details.YELLOW, details.WHITE).astype(np.uint8)])
    color = tint(pts[:, 0], pts[:, 1], cls)
    color[len(color) - len(shade):] = shade
    play = np.nonzero(cls == PITCH)[0]
    if len(play):
        # por triángulo, para que el color no se mezcle entre pistas vecinas
        mid = pts[play].reshape(-1, 3, 2).mean(1)
        color[play] = np.repeat(pitches[1][pitches[0].nearest(shapely.points(mid))], 3, 0)
    # las piscinas se quedan en blanco: su azul lo pone la textura
    color[cls == WATER] = 255
    for body, shade in pitches[2]:
        near = shapely.clip_by_rect(body, *zone.buffer(1).bounds).buffer(0.1)
        if not near.is_empty:
            shapely.prepare(near)
            color[(cls == WATER) & shapely.contains_xy(near, pts[:, 0], pts[:, 1])] = shade
    return np.column_stack([pts[:, 0] - e0, y, n1 - pts[:, 1]]), cls, color, np.pad(firm, (0, len(cls) - len(firm)))


def emit(geoms, cls, xy, kind):
    flat = shapely.get_parts(shapely.get_parts(geoms))
    flat = flat[(shapely.get_type_id(flat) == 3) & (shapely.area(flat) > 0.02)]
    simple = (shapely.get_num_coordinates(flat) == 4)
    for t in flat[simple]:
        xy.append(ccw(shapely.get_coordinates(t)[:3]))
        kind.append(cls)
    for t in shapely.get_parts(shapely.constrained_delaunay_triangles(flat[~simple])):
        xy.append(ccw(shapely.get_coordinates(t)[:3]))
        kind.append(cls)


def ccw(t):
    """Orden que deja la cara hacia arriba una vez pasado a x = este, z = sur."""
    a, b, c = t
    return t if (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0 else t[::-1]


def kerbs(asphalt, zone, terrain):
    line = shapely.segmentize(shapely.clip_by_rect(asphalt.boundary, *zone.bounds), 5)
    pts = []
    for part in shapely.get_parts(line):
        c = shapely.get_coordinates(part)
        for a, b in zip(c, c[1:]):
            pts.append((a, b))
    if not pts:
        return np.zeros((0, 2)), np.zeros(0)
    p = np.array(pts)
    a, b = p[:, 0], p[:, 1]
    ya, yb = terrain.height(a[:, 0], a[:, 1]), terrain.height(b[:, 0], b[:, 1])
    out = np.stack([a, b, b, a, b, a], 1).reshape(-1, 2)
    y = np.stack([ya, yb, yb + RAISE, ya, yb + RAISE, ya + RAISE], 1).reshape(-1)
    return out, y
