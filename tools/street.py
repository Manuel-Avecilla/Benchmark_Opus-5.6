"""Cerramientos y mobiliario de calle.

Reales (OSM): vallas y muros dibujados, perímetros de pistas, colegios, centros deportivos y juegos, fuentes, hidrantes, aparcabicis.
Deducidos: muretes de jardín delantero, donde queda hueco entre la acera y una vivienda; tapias entre casas vecinas, por el
punto medio (no hay parcelario libre); cierre de piscinas, vía del metro y bordes de autovía; reja de los parques de
tools/parks.json; setos. Los solares y los aparcamientos quedan abiertos: ahí no se inventa ningún cierre.
Inventados: bancos, farolas de parque y contenedores.
"""
import json
from pathlib import Path

import numpy as np
import shapely
import shapely.ops
from scipy.ndimage import binary_closing
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import linemerge

from buildings import BLOCK, HOUSE
import details
import ortho
from parking import bridge
from config import OX, OZ

ASPHALT, SIDEWALK, GRASS, PLAZA, PITCH, WATER, TRACK, CYCLE, RAILWAY, BASE = 1, 2, 3, 4, 5, 6, 7, 8, 9, 0

MESH, RAIL, FRONT, PLAY, WALL, HEDGE, GUARD, SCREEN, CLEAR, GREEN, STONE, LOW = range(12)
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


def plots(homes, reach):
    """Medianeras de patio: frontera entre lo que queda más cerca de una casa y lo que queda más cerca de la vecina."""
    pts, own = [], []
    for k, g in enumerate(homes):
        c = shapely.get_coordinates(shapely.segmentize(g.exterior if g.geom_type == "Polygon" else g.convex_hull.exterior, 2.5))[:-1]
        pts.append(c + k % 7 * 1e-4)
        own += [k] * len(c)
    points = shapely.points(np.concatenate(pts))
    cells = shapely.get_parts(shapely.voronoi_polygons(shapely.multipoints(points)))
    at, cell = shapely.STRtree(cells).query(points, predicate="intersects")
    mine = {}
    for p, c in zip(at, cell):
        mine.setdefault(own[p], set()).add(c)
    plot = {k: u(cells[list(c)]).intersection(homes[k].buffer(reach[k], quad_segs=2)) for k, c in mine.items()}
    keys = list(plot)
    tree = shapely.STRtree([plot[k] for k in keys])
    out = []
    for i, k in enumerate(keys):
        for j in tree.query(plot[k], predicate="intersects"):
            if j > i:
                edge = shapely.intersection(plot[k].boundary, plot[keys[j]].boundary)
                out += [g.simplify(0.5) for g in lines(edge) if g.length > 2.5]
    return out


def patios(rows, asphalt):
    """Murete del patio delantero de las casas en hilera, donde cabe con su acera por delante."""
    out = []
    for blob in shapely.get_parts(u([g.buffer(0.8, join_style="mitre") for g in rows])):
        ring = blob.buffer(1.8, join_style="mitre").exterior
        near = asphalt.around(ring.buffer(8))
        # con más de 4,5 m libres por delante es acera pública, no patio: contrastado con la ortofoto
        edge = ring.difference(near.buffer(2)).intersection(near.buffer(4.5))
        out += [k for g in lines(edge) if g.length > 9 for k in gates(g, 6.5, 1.2)]
    return out


def open_pavement(line, image):
    """¿Es el mismo pavimento gris a los dos lados? Entonces es acera pública, y ahí no hay murete."""
    n = max(3, int(line.length / 1.5))
    s = np.linspace(0, line.length, n + 2)[1:-1]
    a, b = (shapely.get_coordinates(shapely.line_interpolate_point(line, np.clip(s + k, 0, line.length))) for k in (-0.4, 0.4))
    d = (b - a) / np.maximum(np.hypot(*(b - a).T), 1e-6)[:, None]
    m, side = (a + b) / 2, np.column_stack([d[:, 1], -d[:, 0]])
    tone = []
    for k in (-1, 1):
        r, c = ortho.pixel(*np.concatenate([m + side * k * off for off in (1, 1.5, 2)]).T)
        rgb = np.median(image[r, c].astype(float), 0)
        tone.append((rgb[0] - rgb[2], rgb.mean()))
    (w0, l0), (w1, l1) = tone
    return max(w0, w1) < 18 and abs(w0 - w1) < 7 and abs(l0 - l1) < 22 and min(l0, l1) > 95


def moored(found, anchors, reach=1.6):
    """Quita las tapias sueltas: cada extremo tiene que llegar a una casa, a la calle o a otro cierre."""
    while found:
        tree = shapely.STRtree(found)
        held = []
        for i, g in enumerate(found):
            ends = [Point(g.coords[0]), Point(g.coords[-1])]
            held.append(all(any(j != i for j in tree.query(p, predicate="dwithin", distance=reach)) or anchors.around(p.buffer(reach)).distance(p) < reach for p in ends))
        if all(held):
            return found
        found = [g for g, k in zip(found, held) if k]
    return found


def build(osm, classes, items, playable, pools, rails, roads, image):
    solid = u([b["geom"] for b in items if playable.intersects(b["geom"])])
    asphalt = classes[ASPHALT]
    paths = u([classes[PLAZA], classes[TRACK], classes[CYCLE]])
    walk = classes[SIDEWALK]
    keep_off = Near(asphalt.buffer(0.3, quad_segs=2), solid.buffer(0.35, quad_segs=2), paths.buffer(-0.35, quad_segs=1), walk.buffer(-0.35, quad_segs=1), classes[RAILWAY].buffer(1), bridge())
    shapely.prepare(playable)
    # ningún cierre corta un camino de OSM, vaya por donde vaya
    feet = [osm.line(r) for r, t in osm.ways.values() if t.get("highway") in ("footway", "pedestrian", "path", "steps", "cycleway") and t.get("tunnel") in (None, "no") and t.get("area") != "yes"]
    trails = Near(u([g.buffer(0.9, quad_segs=2) for g in feet if g is not None]))
    found, used = [], []
    private = lambda raw: [g for g in raw if not open_pavement(g, image)]

    def add(kind, raw, keep_off=keep_off, least=0.8):
        new, before = [], Near(*used)
        for g in raw:
            if g is None or not playable.intersects(g):
                continue
            for part in lines(g.intersection(playable).difference(keep_off.around(g)).difference(before.around(g)).difference(trails.around(g))):
                if part.length > least:
                    new.append(part.simplify(0.1))
        found.extend((kind, g) for g in new)
        used.extend(g.buffer(0.9, quad_segs=2) for g in new)

    # muros vistos en la ortofoto; van primero para que nada los duplique
    for w in json.loads((Path(__file__).parent / "walls.json").read_text())["walls"]:
        add(globals()[w["kind"]], [LineString([(x + OX, OZ - z) for x, z in w["points"]])], Near(solid.buffer(0.3)))
    used.extend([g.buffer(3) for _, g in found])
    add(RAIL, [osm.line(r) for r, t in osm.ways.values() if t.get("barrier") == "fence"])
    add(FRONT, [osm.line(r) for r, t in osm.ways.values() if t.get("barrier") in ("wall", "retaining_wall")])
    ring = lambda test, off: [LineString(p.exterior.coords) for g, _ in osm.areas(test) for p in shapely.get_parts(g.buffer(off, join_style="mitre")) if p.geom_type == "Polygon"]
    add(MESH, [k for g in ring(lambda t: t.get("leisure") == "pitch" and not t.get("open"), 0.8) for k in gates(g, 60, 1.6)])
    add(PLAY, [k for g in ring(lambda t: t.get("leisure") == "playground", 0.3) for k in gates(g, 25, 1.8)])
    # los recintos se recortan antes a su propia parcela, sin calle ni acera
    street = Near(asphalt, walk)
    grounds = [p for g, _ in osm.areas(lambda t: t.get("amenity") in ("school", "kindergarten") or t.get("leisure") in ("sports_centre", "stadium"))
               for p in shapely.get_parts(g.difference(street.around(g).buffer(0.1))) if p.geom_type == "Polygon" and p.area > 60]
    add(RAIL, [k for p in grounds for k in gates(LineString(p.exterior.coords), 70, 2.4)])
    # piscinas comunitarias: su jardín, ver pool_gardens
    add(RAIL, [k for p in shapely.get_parts(pools) if p.area > 60 for k in gates(LineString(p.exterior.coords), 45, 1.4)])
    homes = [b["geom"] for b in items if b.get("lone") and playable.intersects(b["geom"])]
    add(FRONT, fronts(classes, homes, Near(solid, paths, classes[GRASS], classes[PITCH]).parts), least=1.8)
    rows = [b["geom"] for b in items if b["kind"] == HOUSE and not b.get("lone") and playable.intersects(b["geom"])]
    # las casas que dan a una avenida tienen delante acera pública, no patio
    avenues = u([r["line"].buffer(r["w"] / 2 + 8) for r in roads if r["cls"] in ("primary", "secondary", "tertiary") and playable.intersects(r["line"])])
    add(FRONT, private(patios(rows, Near(asphalt))), Near(avenues, solid.buffer(0.35, quad_segs=2), paths, classes[GRASS], classes[PITCH], bridge()), 1.8)
    # las tapias acaban en la casa: aquí sí se tocan
    cells = plots(homes + rows, [16] * len(homes) + [9] * len(rows))
    add(WALL, moored(cells, Near(solid.buffer(0.3), asphalt.buffer(2.5), walk.buffer(1), paths)), Near(asphalt.buffer(1.7, quad_segs=2), solid.buffer(0.02), paths.buffer(0.6, quad_segs=1), walk, classes[GRASS], classes[PITCH], classes[WATER].buffer(0.5), classes[RAILWAY].buffer(1)), 3)
    # parques cerrados: reja por dentro de la acera, con puertas donde entran los caminos y, si no, cada 110 m
    names = json.loads((Path(__file__).parent / "parks.json").read_text())["fenced"]
    fenced = [p for g, _ in osm.areas(lambda t: t.get("leisure") == "park" and t.get("name") in names)
              for p in shapely.get_parts(g.difference(street.around(g).buffer(0.1))) if p.geom_type == "Polygon" and p.area > 250]
    add(RAIL, [k for p in fenced for k in gates(LineString(p.exterior.coords), 110, 3)])
    add(MESH, [k for r in rails for k in lines(r.buffer(3.2, cap_style="flat").exterior)])
    fast = u([r["line"].buffer(r["w"] / 2) for r in roads if r["cls"].startswith("motorway") and playable.intersects(r["line"])])
    add(GUARD, [k for g in lines(fast.buffer(0.7).boundary) for k in gates(g, 150, 4)])
    # setos: por dentro del cierre de las piscinas y en los bordes de los recintos y del césped entre bloques
    add(HEDGE, [k for p in shapely.get_parts(pools) for q in shapely.get_parts(p.buffer(-1.3)) if q.area > 60 for k in gates(LineString(q.exterior.coords), 45, 2)])
    # ni en rotondas ni en isletas
    islands = u([Polygon(h) for g in shapely.get_parts(asphalt) if g.geom_type == "Polygon" for h in g.interiors if Polygon(h).area < 1500])
    lawns = [p for g, t in osm.areas(lambda t: t.get("landuse") == "grass" or t.get("leisure") == "garden") for p in shapely.get_parts(g.difference(street.around(g).buffer(0.1)).buffer(-0.5)) if p.geom_type == "Polygon" and 80 < p.area < 6000 and not p.buffer(-3).is_empty and not islands.intersects(p)]
    lawns += [q for p in grounds for q in shapely.get_parts(p.buffer(-1.2)) if q.area > 400]
    add(HEDGE, [k for p in lawns for k in gates(LineString(p.exterior.coords), 22, 3)])
    # manzanas privadas: lo que queda entre aceras, plazas y caminos
    land = [p for p in shapely.get_parts(shapely.difference(playable, u([asphalt, walk, classes[PLAZA], classes[TRACK], classes[CYCLE], classes[RAILWAY]]))) if p.geom_type == "Polygon"]
    water = shapely.STRtree([g for g, t in osm.areas(lambda t: t.get("leisure") == "swimming_pool" and t.get("id") != "ortofoto") if g.area > 40])
    estates = [p for p in land if len(water.query(p, predicate="intersects")) and 300 < p.area < 30000]
    # comunidades con piscina, cerradas a la calle salvo donde dan a un aparcamiento abierto
    add(RAIL, private([k for p in estates for g in lines(p.exterior) for k in gates(g, 20, 1)]), least=2)
    # traseras y laterales de casas en hilera hacia la acera, donde quedó sin cerrar
    add(WALL, private(fronts(classes, rows, Near(solid, paths, classes[GRASS], classes[PITCH]).parts)), least=2)
    found = details.fences(found)
    fences = [[k, [round(v * 10) for e, n in g.coords for v in (e - OX, OZ - n)]] for k, g in found]
    names = ("malla", "reja de recinto", "murete de jardín", "valla de juegos", "tapia", "seto", "quitamiedos", "pantalla", "pantalla transparente", "verja sobre ladrillo", "malla sobre muro", "malla baja")
    print("cerramientos (m):", {names[k]: round(sum(g.length for j, g in found if j == k)) for k in range(len(names))})
    return fences, props(osm, classes, playable, solid, shapely.STRtree([g for _, g in found])) + details.spots(classes)


def props(osm, classes, playable, solid, fences):
    out = []
    spot = lambda kind, e, n, a=0.0: out.append([kind, round((e - OX) * 10), round((OZ - n) * 10), round(float(a), 2)])
    kinds = {"drinking_water": "fuente", "bicycle_parking": "aparcabicis", "recycling": "contenedor"}
    for ref, t in osm.node_tags.items():
        p = Point(osm.nodes[ref])
        kind = "hidrante" if t.get("emergency") == "fire_hydrant" else kinds.get(t.get("amenity"))
        if kind and playable.contains(p):
            spot(kind, p.x, p.y)
        if t.get("highway") == "crossing" and playable.contains(p):
            spot("paso", p.x, p.y)
    for g, _ in osm.areas(lambda t: t.get("leisure") == "playground"):
        c = g.representative_point()
        if playable.contains(c) and not solid.intersects(c.buffer(3)):
            r = shapely.minimum_rotated_rectangle(g).exterior.coords
            spot("juegos", c.x, c.y, np.arctan2(r[1][1] - r[0][1], r[1][0] - r[0][0]))
    # bancos y farolas junto a los caminos de los parques
    parks = u([g for g, _ in osm.areas(lambda t: t.get("leisure") in ("park", "garden"))]).intersection(playable)
    avoid = Near(solid.buffer(1, quad_segs=1), classes[ASPHALT].buffer(1.5, quad_segs=1), classes[WATER].buffer(1)).tree
    shapely.prepare(parks)
    for refs, t in osm.ways.values():
        if t.get("highway") not in ("footway", "path", "pedestrian") or refs[0] == refs[-1]:
            continue
        line = osm.line(refs)
        if line is None or not parks.intersects(line):
            continue
        for k, s in enumerate(np.arange(12, line.length - 6, 16)):
            a, b = line.interpolate(s), line.interpolate(s + 0.5)
            d = np.array([b.x - a.x, b.y - a.y]) / 0.5
            side = 1 if k % 4 < 2 else -1
            p = Point(a.x - d[1] * side * 1.9, a.y + d[0] * side * 1.9)
            if parks.contains(p) and not len(avoid.query(p, predicate="intersects")) and not len(fences.query(p, predicate="dwithin", distance=1)):
                # alternan; el asiento mira al camino
                spot("globo" if k % 2 else "banco", p.x, p.y, np.arctan2(d[1], d[0]) + (np.pi if side > 0 else 0))
    count = {}
    for p in out:
        count[p[0]] = count.get(p[0], 0) + 1
    print("mobiliario:", count)
    return out


# especies, en el orden de src/world/props.ts
SHADE, ORANGE, PINE, PALM, OLIVE, JACARANDA, PLANE, CYPRESS, YOUNG, MELIA, OLEANDER, SHRUB, LAVENDER, PLUM = range(14)
AVENUES = (ORANGE, JACARANDA, PLANE, MELIA, ORANGE, PLUM, SHADE)


def tree_kinds(osm, e, n, r, raster, playable, roads, dry):
    """Especie plausible según el sitio: no consta en los datos. Cada calle lleva la suya; parques y jardines, mezcla."""
    from config import E0, N1
    rnd = np.random.default_rng(7).random(len(e))
    cls = raster[np.clip((N1 - n).astype(int), 0, raster.shape[0] - 1), np.clip((e - E0).astype(int), 0, raster.shape[1] - 1)]
    pick = lambda *steps: np.select([rnd < s for s, _ in steps[:-1]], [k for _, k in steps[:-1]], steps[-1][1])
    paved = np.isin(cls, (SIDEWALK, PLAZA, ASPHALT))
    # parques y césped
    kind = np.where(r > 2.4, pick((0.38, PINE), (0.52, PLANE), (0.57, JACARANDA), (0.72, MELIA), (0, SHADE)),
                    pick((0.16, CYPRESS), (0.3, PLUM), (0.42, ORANGE), (0.5, PALM), (0.55, JACARANDA), (0.7, YOUNG), (0, SHADE)))
    # las copas que pasan de diez metros son de pino, ficus o plátano
    kind = np.where(r > 4.6, pick((0.6, PINE), (0.75, PLANE), (0, SHADE)), kind)
    # jardines de las casas
    garden = cls == BASE
    kind = np.where(garden, np.where(r > 2.4, pick((0.2, PINE), (0.36, MELIA), (0.5, PALM), (0, SHADE)),
                                     pick((0.2, CYPRESS), (0.42, ORANGE), (0.52, PALM), (0.62, PLUM), (0.74, OLIVE), (0, SHADE))), kind)
    names = np.array([sum(map(ord, w["name"])) * 7 + 3 for w in roads])
    street = np.array(AVENUES)[names[shapely.STRtree([w["line"] for w in roads]).nearest(shapely.points(e, n))] % len(AVENUES)]
    kind = np.where(paved, np.where(r < 1.5, YOUNG, np.where((street == ORANGE) & (r > 2.3), PLANE, street)), kind)
    kind[(r < 1.25) & ~paved] = SHRUB
    kind[(r < 1.25) & ~paved & (rnd < 0.4)] = OLEANDER
    grove = u([g for g, _ in osm.areas(lambda t: t.get("landuse") in ("orchard", "farmland"))])
    shapely.prepare(grove)
    kind[shapely.contains_xy(grove, e, n) | (~shapely.contains_xy(playable, e, n) & (cls == BASE)) | (dry & (cls == GRASS))] = OLIVE
    return kind


def planting(classes, image, trees, roads):
    """Arbustos sueltos en rotondas y medianas, donde la ortofoto no muestra pavimento. Este, norte, radio y especie."""
    rnd = np.random.default_rng(23)
    out = []
    rings = [Polygon(h) for g in shapely.get_parts(classes[ASPHALT]) if g.geom_type == "Polygon" for h in g.interiors]
    axes = shapely.STRtree([w["line"] for w in roads if w["cls"] != "service"])
    for island in rings:
        if not 45 < island.area < 4000 or island.distance(axes.geometries[axes.nearest(island)]) > 9:
            continue
        inner = island.buffer(-2.5 if island.area > 200 else -1.2)
        if inner.is_empty:
            continue
        shapely.prepare(inner)
        x0, y0, x1, y1 = inner.bounds
        # corros de una misma planta, de porte parecido
        kinds = rnd.permutation([OLEANDER, SHRUB, LAVENDER])
        for cx, cy in zip(rnd.uniform(x0, x1, int(island.area / 22) + 3), rnd.uniform(y0, y1, int(island.area / 22) + 3)):
            kind = kinds[0 if rnd.random() < 0.5 else 1 if rnd.random() < 0.6 else 2]
            for _ in range(rnd.integers(2, 5)):
                out.append((cx + rnd.normal(0, 1.1), cy + rnd.normal(0, 1.1), rnd.uniform(0.35, 0.55) if kind == LAVENDER else rnd.uniform(0.5, 0.95), kind, inner))
    ok = [shapely.contains_xy(o[4], o[0], o[1]) for o in out]
    out = np.array([o[:4] for o, k in zip(out, ok) if k])
    r, c = ortho.pixel(out[:, 0], out[:, 1])
    out = out[image[r, c].mean(1) < 142]
    near = shapely.STRtree(shapely.points(trees)).query(shapely.points(out[:, :2]), predicate="dwithin", distance=0.9)[0]
    out = np.delete(out, np.unique(near), 0)
    # sin amontonar: cada mata deja su hueco
    keep, at = [], {}
    for i, (e, n, *_ ) in enumerate(out):
        k = (int(e // 0.9), int(n // 0.9))
        if k not in at:
            at[k] = keep.append(i)
    return out[keep]


def oleanders(strip, playable):
    """Adelfas de la mediana de la autovía, en fila por su eje y algo desiguales."""
    rnd, out = np.random.default_rng(376), []
    for g in shapely.get_parts(strip.intersection(playable).buffer(-1)):
        if g.geom_type != "Polygon" or g.area < 4:
            continue
        x0, y0, x1, y1 = g.bounds
        e, n = np.meshgrid(np.arange(x0, x1, 2.6), np.arange(y0, y1, 2.6))
        p = np.column_stack([e.ravel(), n.ravel()]) + rnd.uniform(-0.5, 0.5, (e.size, 2))
        out += [(a, b, rnd.uniform(1, 1.5), OLEANDER if rnd.random() < 0.3 else SHRUB) for a, b in p[shapely.contains_xy(g, *p.T)]]
    return np.array(out).reshape(-1, 4)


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
