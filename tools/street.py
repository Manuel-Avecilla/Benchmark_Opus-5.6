"""Cerramientos y mobiliario de calle.

Reales (OSM): vallas y muros dibujados, perímetros de pistas, colegios, centros deportivos y juegos, fuentes, hidrantes, aparcabicis.
Deducidos: el cierre de cada parcela y sus puertas (parcels.py); cierre de piscinas, vía del metro y bordes de autovía; reja de los parques de
tools/parks.json; setos. Los solares y los aparcamientos quedan abiertos: ahí no se inventa ningún cierre.
Inventados: bancos, farolas de parque y contenedores.
"""
import json
from pathlib import Path

import numpy as np
import shapely
import shapely.ops
from shapely.geometry import LineString, Point, Polygon

from buildings import BLOCK, HOUSE
import details
import ortho
import parcels
from parking import bridge
from config import OX, OZ, PLAYABLE
from parcels import lines

ASPHALT, SIDEWALK, GRASS, PLAZA, PITCH, WATER, TRACK, CYCLE, RAILWAY, BASE = 1, 2, 3, 4, 5, 6, 7, 8, 9, 0

MESH, RAIL, FRONT, PLAY, WALL, HEDGE, GUARD, SCREEN, CLEAR, GREEN, STONE, LOW, GATE, DOOR, CONCRETE, WICKET, LEAF = range(17)
u = shapely.unary_union


DOORS = (GATE, DOOR, WICKET, LEAF)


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


def trench(rails, asphalt):
    """Caja de la vía del metro, de muro a muro."""
    track = u([r.buffer(3.2, cap_style="flat") for r in rails]).buffer(4, join_style="mitre").buffer(-4, join_style="mitre")
    return track.difference(asphalt.intersection(track.buffer(1)).buffer(0.25))


def caged(osm):
    """Pistas con malla propia. En los patios de colegio no la hay, salvo en los pádeles y en las marcadas `fenced`: cierra el muro del recinto."""
    yards = u([g for g, _ in osm.areas(lambda t: t.get("amenity") == "school")])
    bare = [Point(q) for q in details.utm(details.DATA["open"])]
    shapely.prepare(yards)
    for g, t in osm.areas(lambda t: t.get("leisure") == "pitch" and not t.get("open")):
        if t.get("fenced") or t.get("sport") == "padel" or not (yards.contains(g.centroid) or any(g.contains(q) for q in bare)):
            yield g


def communes(osm, asphalt, items):
    """Jardín de las comunidades con piscina: el fondo de su manzana hasta la acera. Lo estrecho ante una fachada sigue siendo acera."""
    lone = u([b["geom"].buffer(12) for b in items if b.get("lone")])
    pools = shapely.STRtree([g for g, _ in osm.areas(lambda t: t.get("leisure") == "swimming_pool") if g.area > 40 and not lone.intersects(g)])
    zone = Polygon(PLAYABLE)
    blocks = [g for g in parcels.polygons(zone.difference(asphalt.intersection(zone.buffer(5)).buffer(2.4, quad_segs=2))) if g.area < 30000 and len(pools.query(g, predicate="intersects"))]
    solid = Near(u([b["geom"] for b in items]))
    return u([g.difference(solid.around(g)).buffer(-3.5, quad_segs=2).buffer(3.5, quad_segs=2) for g in blocks])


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


def bare(area, solid, image):
    """Parte del borde de una manzana que en la calle es pavimento seguido, sin nada que la cierre."""
    loop = LineString(area.exterior.coords)
    free = [q for g in lines(loop.difference(solid.around(loop).buffer(0.5))) for q in shapely.get_parts(shapely.segmentize(g, 12)) if q.length > 2]
    parts = [LineString(c) for g in free for c in zip(g.coords, g.coords[1:]) if np.hypot(*np.subtract(*c)) > 2]
    return sum(g.length for g in parts if open_pavement(g, image)) / max(sum(g.length for g in parts), 1)


def build(osm, classes, items, playable, pools, rails, roads, image):
    solid = u([b["geom"] for b in items if playable.intersects(b["geom"])])
    asphalt = classes[ASPHALT]
    paths = u([classes[PLAZA], classes[TRACK], classes[CYCLE]])
    walk = classes[SIDEWALK]
    keep_off = Near(asphalt.buffer(0.3, quad_segs=2), solid.buffer(0.35, quad_segs=2), paths.buffer(-0.35, quad_segs=1), walk.buffer(-0.35, quad_segs=1), classes[RAILWAY].buffer(1), bridge())
    shapely.prepare(playable)
    # ningún cierre corta un camino de OSM, vaya por donde vaya
    feet = [osm.line(r) for r, t in osm.ways.values() if t.get("highway") in ("footway", "pedestrian", "path", "steps", "cycleway") and t.get("tunnel") in (None, "no") and t.get("area") != "yes"]
    feet = [g for g in feet if g is not None]
    trails = Near(u([g.buffer(0.9, quad_segs=2) for g in feet]))
    ways, solids, kerb = shapely.STRtree(feet), Near(solid), Near(asphalt.buffer(0.3, quad_segs=2))
    # los recintos cerrados: su línea es continua y los caminos entran por una puerta, así que solo se apartan de casas y calzada
    tight = Near(solid.buffer(0.05), asphalt.buffer(0.25, quad_segs=2), bridge())
    closed = []

    def seal(areas, kind, door, wide, every=90, before=True, least=0.8):
        """Cierra unos recintos y apunta sus puertas, que los setos de dentro respetan."""
        new = [q for p in areas for q in parcels.ring(p, kind, door, wide, solids, ways, every)]
        closed.extend(g.interpolate(0.5, normalized=True).buffer(g.length / 2 + 1.6) for k, g in new if k == door)
        add(None, new, tight, least, before=before, cross=True)

    found, used = [], []

    def add(kind, raw, keep_off=keep_off, least=0.8, zone=playable, before=True, cross=False):
        """`cross`: puede cruzar un camino, porque lleva puerta. `before`: no repite lo que ya cierra otra valla."""
        new, before = [], Near(*(used if before else ()))
        for g in raw:
            k, g = g if kind is None else (kind, g)
            if g is None or not zone.intersects(g):
                continue
            rest = g.intersection(zone).difference(keep_off.around(g)).difference(before.around(g))
            for part in lines(rest if cross else rest.difference(trails.around(g))):
                if part.length > (0.3 if k in DOORS else least):
                    new.append((k, part.simplify(0.1)))
        found.extend(new)
        used.extend(g.buffer(0.9, quad_segs=2) for _, g in new)

    # muros vistos en la ortofoto; van primero para que nada los duplique
    for w in json.loads((Path(__file__).parent / "walls.json").read_text())["walls"]:
        add(globals()[w["kind"]], [LineString([(x + OX, OZ - z) for x, z in w["points"]])], Near(solid.buffer(0.3)))
    used.extend([g.buffer(3) for _, g in found])
    marked = u([g.buffer(0.3) for _, g in found])  # entre dos aparcamientos: pisan asfalto porque así son
    add(RAIL, [osm.line(r) for r, t in osm.ways.values() if t.get("barrier") == "fence"])
    add(FRONT, [osm.line(r) for r, t in osm.ways.values() if t.get("barrier") in ("wall", "retaining_wall")])
    used.extend([g.buffer(2.6) for k, g in found if k in (RAIL, FRONT)])  # tampoco un paso más allá
    ring = lambda test, off: [LineString(p.exterior.coords) for g, _ in osm.areas(test) for p in shapely.get_parts(g.buffer(off, join_style="mitre")) if p.geom_type == "Polygon"]
    courts = [g.buffer(0.8, join_style="mitre") for g in caged(osm)]
    cage = u(courts).buffer(1, join_style="mitre").buffer(-1, join_style="mitre")
    seal([cage.difference(kerb.around(cage))], MESH, WICKET, 1.2, 60)
    inside, seen = cage.buffer(-1.2, join_style="mitre"), []
    for g in courts:  # entre dos pistas pegadas, una sola malla
        split = [q for q in lines(g.boundary.intersection(inside).difference(u([q.buffer(3.2) for q in seen]))) if q.length > 6]
        add(None, [(MESH if k is None else k, h) for q in split for k, h in parcels.cut(q, [(q.length / 2, [(WICKET, 1.2)])])], tight, cross=True)
        seen += split
    add(PLAY, [k for g in ring(lambda t: t.get("leisure") == "playground", 0.3) for k in gates(g, 200, 1.8)])
    # los recintos se recortan antes a su propia parcela, sin calle ni acera
    street = Near(asphalt, walk)
    grounds = [p for g, _ in osm.areas(lambda t: "building" not in t and (t.get("amenity") in ("school", "kindergarten") or t.get("leisure") in ("sports_centre", "stadium")))
               for p in shapely.get_parts(g.difference(street.around(g).buffer(0.1))) if p.geom_type == "Polygon" and p.area > 60]
    grounds = [q for p in grounds for q in parcels.polygons(p.buffer(-0.6, join_style="mitre").buffer(0.6, join_style="mitre")) if q.area > 60]
    seal(grounds, RAIL, LEAF, 2.4)
    # piscinas comunitarias: su jardín, ver pool_gardens
    basins = [p for p in shapely.get_parts(pools) if p.area > 60]
    seal(basins, RAIL, LEAF, 1.2)
    # viviendas: cada parcela con su muro continuo, su portón y su puerta
    campus = u(grounds)
    shapely.prepare(campus)
    dwell = [b for b in items if playable.intersects(b["geom"]) and "site" not in b and (b.get("lone") or b["kind"] == HOUSE) and not campus.contains(b["geom"].representative_point())]
    public = u([asphalt, walk, *(classes[k] for k in (PLAZA, TRACK, CYCLE, RAILWAY, GRASS, PITCH))])
    others = solid.difference(u([b["geom"].buffer(0.01) for b in dwell]))
    land = Near(playable.difference(public).difference(others))
    private = [g for g, t in osm.areas(lambda t: t.get("leisure") == "swimming_pool") if g.area < 120]
    communal = shapely.STRtree([g for g, t in osm.areas(lambda t: t.get("leisure") == "swimming_pool") if g.area >= 120])
    dwell = [b for b in dwell if b["geom"].area > 110 or not len(communal.query(b["geom"], predicate="dwithin", distance=45))]
    homes, lone = [b["geom"] for b in dwell], [bool(b.get("lone")) for b in dwell]
    plots = parcels.cells(homes, private, [15 if k else 6 for k in lone], land)
    add(None, parcels.enclose(plots, lone, solids, Near(solid, *private), private, Near(asphalt), Near(asphalt, walk, classes[PLAZA], classes[TRACK], classes[CYCLE]), (FRONT, WALL, GATE, DOOR)), Near(asphalt.buffer(0.2, quad_segs=1), classes[PITCH]), 0.3)
    # parques cerrados: reja por dentro de la acera, con puertas donde entran los caminos y, si no, cada 110 m
    names = json.loads((Path(__file__).parent / "parks.json").read_text())["fenced"]
    fenced = [p for g, _ in osm.areas(lambda t: t.get("leisure") == "park" and t.get("name") in names)
              for p in shapely.get_parts(g.difference(street.around(g).buffer(0.1))) if p.geom_type == "Polygon" and p.area > 1000]  # los retales sueltos de un parque quedan abiertos
    seal(fenced, RAIL, LEAF, 3, 110)
    # comunidades con piscina: manzanas entre aceras, plazas y caminos, cerradas enteras; las que son casi todas de pavimento abierto, no
    land = shapely.difference(playable, u([asphalt, walk, classes[PLAZA], classes[TRACK], classes[CYCLE], classes[RAILWAY]]))
    water = shapely.STRtree([g for g, t in osm.areas(lambda t: t.get("leisure") == "swimming_pool" and t.get("id") != "ortofoto") if g.area > 40])
    estates = [p for p in parcels.polygons(land.buffer(-2.5, join_style="mitre").buffer(2.5, join_style="mitre")) if len(water.query(p, predicate="intersects")) and 300 < p.area < 30000]
    # sin los corros sueltos que quedan entre dos bloques
    estates = [u([solid.intersection(p), *(g for g in parcels.polygons(p.difference(solids.around(p)).buffer(-1.5).buffer(1.5)) if g.area > 350 or len(water.query(g, predicate="intersects")))]).buffer(0.2, join_style="mitre").buffer(-0.2, join_style="mitre") for p in estates]
    seal([q for p in estates for q in parcels.polygons(p) if len(water.query(q, predicate="intersects")) and bare(q, solids, image) < 0.6], RAIL, LEAF, 1.4, least=2)
    # la vía en trinchera va entre dos muros de hormigón corridos con malla encima, uno por lado aunque dentro se abran las vías
    add(CONCRETE, [LineString(p.exterior.coords) for p in parcels.polygons(trench(rails, asphalt)) if p.area > 30], Near(solid.buffer(0.35, quad_segs=2), bridge()), zone=playable.buffer(12))  # el muro del otro lado cae fuera del límite
    fast = u([r["line"].buffer(r["w"] / 2) for r in roads if r["cls"].startswith("motorway") and playable.intersects(r["line"])])
    add(GUARD, [k for g in lines(fast.buffer(0.7).boundary) for k in gates(g, 600, 4)])
    # setos: por dentro del cierre de las piscinas y en los bordes de los recintos y del césped entre bloques
    gone = u(closed)
    hedge = lambda areas: add(HEDGE, [LineString(q.exterior.coords).difference(gone) for q in areas])
    hedge([q for p in basins for q in parcels.polygons(p.buffer(-1.3)) if q.area > 60])
    # ni en rotondas ni en isletas
    islands = u([Polygon(h) for g in shapely.get_parts(asphalt) if g.geom_type == "Polygon" for h in g.interiors if Polygon(h).area < 1500])
    lawns = [p for g, t in osm.areas(lambda t: t.get("landuse") == "grass" or t.get("leisure") == "garden") for p in shapely.get_parts(g.difference(street.around(g).buffer(0.1)).buffer(-0.5)) if p.geom_type == "Polygon" and 80 < p.area < 6000 and not p.buffer(-3).is_empty and not islands.intersects(p)]
    lawns += [q for p in grounds for q in parcels.polygons(p.buffer(-1.2)) if q.area > 400]
    hedge(lawns)
    found = parcels.join([(k, q) for k, g in details.fences(found) for q in ([g] if k in (SCREEN, CLEAR, GUARD, CONCRETE) or marked.contains(g) else parcels.skirt(g, kerb))],
                         Near(asphalt, bridge(), u([g.buffer(0.9, quad_segs=2) for g in feet])), solids, (PLAY, GUARD, SCREEN, CLEAR, CONCRETE))
    fences = [[k, [round(v * 10) for e, n in g.coords for v in (e - OX, OZ - n)]] for k, g in found]
    names = ("malla", "reja de recinto", "murete de jardín", "valla de juegos", "tapia", "seto", "quitamiedos", "pantalla", "pantalla transparente", "verja sobre ladrillo", "malla sobre muro", "malla baja", "portón", "puerta", "malla sobre hormigón", "puerta de malla", "puerta de reja")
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


def closures(roads, playable, edges, nodes):
    """Vallas de corte donde una calle sale del mapa, unos metros antes del límite. La autovía sigue abierta: su tráfico va y viene."""
    out, rim = [], playable.exterior
    for r in roads:
        if r["name"].find("Autovía") >= 0 or r["cls"].startswith(("motorway", "trunk")) or r["under"]:
            continue
        for part in lines(r["line"].intersection(playable)):
            for end, inner in ((0, 1), (part.length, -1)):
                p = part.interpolate(end)
                if p.distance(rim) > 0.01 or part.length < 12:
                    continue
                at, ahead = part.interpolate(end + 6 * inner), part.interpolate(end + 8 * inner)
                t = np.array([ahead.x - at.x, ahead.y - at.y]) / 2
                n, a = max(2, int(np.ceil((r["w"] + 1.2) / 2.1))), float(np.arctan2(-t[0], t[1]))
                for k in range(n):
                    s = (k - (n - 1) / 2) * 2.1
                    out.append(["corte", round((at.x + t[1] * s - OX) * 10), round((OZ - at.y + t[0] * s) * 10), round(a, 2)])
                out.append(["cortada", round((at.x + t[0] * 1.1 - OX) * 10), round((OZ - at.y - t[1] * 1.1) * 10), round(a, 2)])
    # el tráfico no entra en los tramos que acaban en una valla
    inside = lambda n: playable.contains(Point(nodes[n][0] / 10 + OX, OZ - nodes[n][1] / 10))
    for e in edges:
        if inside(e["a"]) != inside(e["b"]) and "Autovía" not in e["n"] and not e["c"].startswith(("motorway", "trunk")):
            e["x"] = 1
    print("vallas de corte:", sum(k == "cortada" for k, *_ in out))
    return out


def links(osm, fallen, playable):
    """Banderas de los hoyos, en su nudo de OSM, y cascotes sobre las soleras (estos, inventados)."""
    rnd, out = np.random.default_rng(18), []
    spot = lambda kind, e, n, a: out.append([kind, round((e - OX) * 10), round((OZ - n) * 10), round(float(a), 2)])
    for ref, t in osm.node_tags.items():
        if t.get("golf") == "pin" and playable.contains(Point(osm.nodes[ref])):
            spot("bandera", *osm.nodes[ref], 0.6)
    for g in fallen:
        x0, y0, x1, y1 = g.bounds
        p = rnd.uniform((x0, y0), (x1, y1), (int(g.area / 60), 2))
        for e, n in p[shapely.contains_xy(g, *p.T)]:
            spot("escombro", e, n, rnd.uniform(0, 6.3))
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
