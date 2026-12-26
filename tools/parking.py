"""Aparcamiento: bandas en batería junto a la calzada, plazas de los recintos y coches aparcados.

Los recintos son de OSM. Las bandas en batería se detectan en la ortofoto: una fila de coches se ve como una alternancia
regular de claros y oscuros paralela a la calle. Qué coche hay en cada plaza es inventado.
"""
import numpy as np
import shapely
import shapely.ops
from scipy.ndimage import binary_closing, binary_opening, uniform_filter1d
from shapely.geometry import LineString, Point, Polygon

import decks
import details
import ortho
import sites
from config import OX, OZ

DEPTH, PITCH, ALONG = 4.8, 2.5, 5.7
SKIP = ("motorway", "motorway_link", "trunk", "trunk_link", "primary", "primary_link", "secondary_link", "tertiary_link")
STEP = 0.5


def rail(line, offsets, step=STEP):
    """Puntos cada `step` metros a lo largo de la línea y desplazados a la derecha. (tramo, desplazamiento, 2) y dirección."""
    s = np.arange(step / 2, line.length, step)
    p = shapely.get_coordinates(shapely.line_interpolate_point(line, s))
    a, b = (shapely.get_coordinates(shapely.line_interpolate_point(line, np.clip(s + k, 0, line.length))) for k in (-1.5, 1.5))
    t = b - a
    t /= np.maximum(np.hypot(*t.T), 1e-6)[:, None]
    n = np.column_stack([t[:, 1], -t[:, 0]])
    return s, p[:, None] + n[:, None] * np.asarray(offsets)[None, :, None], t, n


def facades(line, tree, geoms, reach=16):
    """Distancia desde el eje a la primera fachada a cada lado (derecha, izquierda)."""
    s, p, _, n = rail(line, [0])
    out = []
    for side in (1, -1):
        rays = shapely.linestrings(np.stack([p[:, 0], p[:, 0] + n * side * reach], 1))
        d = np.full(len(s), float(reach))
        ri, hi = tree.query(rays, predicate="intersects")
        if len(ri):
            np.minimum.at(d, ri, shapely.distance(shapely.points(p[ri, 0]), shapely.intersection(rays[ri], geoms[hi])))
        out.append(d)
    return out


def rhythm(grey, green, line, side, start):
    """Fuerza de la alternancia de coches en la franja, en niveles de gris, y parte tapada por árboles."""
    _, p, _, _ = rail(line, side * (start + np.linspace(1, DEPTH - 0.8, 6)))
    r, c = ortho.pixel(p[..., 0], p[..., 1])
    r, c = r.clip(0, grey.shape[0] - 1), c.clip(0, grey.shape[1] - 1)
    profile = grey[r, c].mean(1)
    leaf = (green[r, c] > 7).mean(1)
    band = uniform_filter1d(profile, 2) - uniform_filter1d(profile, 9)
    return np.sqrt(uniform_filter1d(band ** 2, 31)), uniform_filter1d(leaf, 31)


def lots(osm, paved=None):
    """Aparcamientos en superficie de OSM: todos, solo los asfaltados o solo los de tierra."""
    found = osm.areas(lambda t: t.get("amenity") == "parking" and t.get("parking") not in ("underground", "multi-storey") and "building" not in t)
    return [g for g, t in found if paved is None or paved == (t.get("surface") not in ("ground", "dirt", "unpaved", "gravel", "earth"))]


def bridge():
    """Zona de la pasarela peatonal, con sus rampas."""
    return shapely.unary_union([shapely.LineString(sites.utm(w)).buffer(3.5) for w in decks.FOOTBRIDGE["ways"] + [decks.FOOTBRIDGE["deck"]]])


def unbuilt(r, tree, share=0.15):
    """¿Calle de un sector urbanizado pero sin edificar? Sus alcorques en fila se confunden con coches aparcados."""
    if r["cls"] not in ("residential", "tertiary", "secondary", "unclassified") or r["line"].length < 40:
        return False
    pts = shapely.line_interpolate_point(r["line"], np.arange(5, r["line"].length, 10))
    return len(np.unique(tree.query(pts, predicate="dwithin", distance=17)[0])) < share * len(pts)


def bays(osm, roads, items, image):
    """Bandas en batería: lista de (vía, lado, s0, s1, ángulo). Las de las zonas revisadas están anotadas calle a calle en details.json;
    en el resto se detectan. Se descartan parques, pistas, piscinas y jardines de chalés, que también dan rayas."""
    index = {r["id"]: i for i, r in enumerate(roads)}
    read = [(index[b[0]], 1 if b[1] == "R" else -1, float(b[2]), min(float(b[3]), roads[index[b[0]]]["line"].length), b[4] if len(b) > 4 else 0) for b in details.DATA["bays"]]
    seen = shapely.unary_union([Polygon(sites.utm(r)) for r in details.DATA["seen"]])
    taken = lots(osm) + [g for g, _ in osm.areas(lambda t: t.get("leisure") in ("pitch", "swimming_pool", "park", "playground", "garden") or t.get("landuse") == "grass")]
    taken += [Polygon(sites.utm(r)) for r in details.DATA["no_bays"]]
    taken += [b["geom"].buffer(9, quad_segs=1) for b in items if b.get("lone")] + [bridge().buffer(4)]
    grey = image.mean(2, dtype=np.float32)
    green = image[..., 1] - (image[..., 0].astype(np.float32) + image[..., 2]) / 2
    geoms = np.array([b["geom"] for b in items])
    tree = shapely.STRtree(geoms)
    lanes = [r["line"].buffer(r["w"] / 2 + 0.3, cap_style="flat") for r in roads]
    lane_tree, taken = shapely.STRtree(lanes), shapely.STRtree(taken)
    shapely.prepare(seen)
    out, marked = read, {b[:2] for b in read}  # lo anotado de una acera manda sobre lo detectado en ella
    room = {}  # por acera, dónde cabría una fila
    for i, r in enumerate(roads):
        if r["cls"] in SKIP or r["ring"] or r["under"] or r["line"].length < 14 or r["aisle"] or unbuilt(r, tree):
            continue
        gaps = facades(r["line"], tree, geoms)
        s, mid, _, _ = rail(r["line"], [-(r["w"] / 2 + DEPTH / 2), r["w"] / 2 + DEPTH / 2])
        for k, side in enumerate((1, -1)):
            start = r["w"] / 2
            spots = shapely.points(mid[:, 1 if side > 0 else 0])
            hit, other = lane_tree.query(spots, predicate="dwithin", distance=DEPTH / 2)
            free = gaps[k] > start + DEPTH + 1.2
            free[hit[other != i]] = False
            free[taken.query(spots, predicate="dwithin", distance=1.5)[0]] = False
            room[i, side] = free.copy()
            if (i, side) in marked:
                continue
            force, leaf = rhythm(grey, green, r["line"], side, start)
            ok = (force > 13) & (leaf < 0.3)
            free[shapely.contains(seen, spots)] = False
            # la fila sigue aunque falten coches o los tape un árbol, hasta 9 m
            ok = binary_opening(binary_closing(np.pad(ok & free, 20), iterations=9)[20:-20] & free, iterations=8)
            out += [(i, side, float(s[a]), float(s[b]), 0) for a, b in whole(ok, free)]
    return out + complete(roads, out, {k: v for k, v in room.items() if not unbuilt(roads[k[0]], tree, 0.4)})


def spans(m):
    c = np.flatnonzero(np.diff(np.r_[0, np.asarray(m).astype(int), 0]))
    return list(zip(c[::2], c[1::2] - 1))


def complete(roads, bands, room, share=0.2, corner=4):
    """Una fila de aparcamiento recorre su acera entera: si se ve en un trozo de la calle, sigue por los demás donde quepa.
    Los tramos de OSM con el mismo nombre que se continúan son una sola calle. Devuelve lo que falta."""
    group = {k: k for k in room}

    def head(k):
        while group[k] != k:
            k = group[k]
        return k

    ends = {}
    for i in {i for i, _ in room}:
        if roads[i]["name"]:
            for last, ref in enumerate((roads[i]["refs"][0], roads[i]["refs"][-1])):
                ends.setdefault((roads[i]["name"], roads[i]["oneway"], ref), []).append((i, last))
    for tips in ends.values():
        if len(tips) == 2 and tips[0][0] != tips[1][0]:
            (i, a), (j, b) = tips
            for side in (1, -1):  # dos tramos dibujados en sentidos opuestos cambian de mano
                group[head((i, side))] = head((j, side if a != b else -side))
    streets, known = {}, {}
    for k in room:
        streets.setdefault(head(k), []).append(k)
    for b in bands:
        known.setdefault(b[:2], []).append(b[2:])
    out = []
    for members in streets.values():
        seen = [b for k in members for b in known.get(k, ())]
        long = sum(b - a for a, b, _ in seen)
        if long < 14 or long < share * STEP * sum(room[k].sum() for k in members):
            continue
        skew = max(seen, key=lambda b: b[1] - b[0])[2]
        for k in members:
            left = room[k].copy()
            s = np.arange(len(left)) * STEP + STEP / 2
            for a, b in spans(left):  # las esquinas quedan libres
                left[a:a + int(corner / STEP)] = left[max(a, b + 1 - int(corner / STEP)):b + 1] = False
            for a, b, _ in known.get(k, ()):
                left[(s > a - 0.3) & (s < b + 0.3)] = False
            for a, b in spans(left):
                near = min(known.get(k, ()), key=lambda q: max(q[0] - s[b], s[a] - q[1]), default=(-99, -99, skew))
                # un trozo suelto de menos de tres coches no es una fila
                if s[b] - s[a] > (PITCH * 1.6 if max(near[0] - s[b], s[a] - near[1]) < 3 else PITCH * 3.2):
                    out.append((*k, float(s[a]), float(s[b]), near[2]))
    print("aparcamiento en calle (m):", round(sum(b[3] - b[2] for b in bands)), "leídos o detectados y", round(sum(b[3] - b[2] for b in out)), "por continuidad de la fila")
    return out


def whole(ok, free, gap=44, end=30, least=40):
    """Tramos enteros: en la calle la banda va de esquina a esquina, no a trozos. Une lo que dista menos de `gap` celdas dentro del
    mismo frente libre, la lleva hasta el final si le faltan menos de `end` y descarta lo que no llega a ocho coches."""
    out = []
    for a, b in spans(free):
        runs = []
        for x, y in spans(ok[a:b + 1]):
            if runs and x - runs[-1][1] < gap:
                runs[-1][1] = y
                runs[-1][2] += y - x
            else:
                runs.append([x, y, y - x])
        for x, y, seen in runs:
            x, y = 0 if x < end else x, b - a if b - a - y < end else y
            if seen >= least and seen > 0.35 * (y - x):
                out.append((a + x, a + y))
    return out


def strips(roads, bands):
    """Suelo de cada banda."""
    out = []
    for i, side, s0, s1, _ in bands:
        r = roads[i]
        _, p, _, _ = rail(shapely.ops.substring(r["line"], s0, s1), [side * (r["w"] / 2 - 0.2), side * (r["w"] / 2 + DEPTH)], 1)
        if len(p) > 2:
            out.append(shapely.make_valid(Polygon(np.vstack([p[:, 0], p[::-1, 1]]))))
    return out


def grid(area):
    """Plazas de una explanada: filas a 16 m, con la orientación y el arranque que mejor caben."""
    c = shapely.get_coordinates(shapely.minimum_rotated_rectangle(area))
    sides = sorted((c[1] - c[0], c[3] - c[0]), key=lambda v: -np.hypot(*v))
    best = []
    for a, b in (sides, sides[::-1]):
        long, wide = np.hypot(*a), np.hypot(*b)
        a, b = a / long, b / wide
        for shift in range(0, 16, 2):
            s, v = np.meshgrid(np.arange(1.4, long - 1.4, PITCH), [k * 16 + o - shift + 0.3 for k in range(int(wide // 16) + 2) for o in (0, 11)])
            m = c[0] + a * (s.ravel()[:, None] + PITCH / 2) + b * (v.ravel()[:, None] + 2.5)
            row = np.repeat(np.arange(v.shape[0]), v.shape[1])
            keep = shapely.contains_xy(area, *m.T)
            m, row, at = m[keep], row[keep], s.ravel()[keep]
            if not len(m):
                continue
            box = [m + a * x + b * y for x, y in ((-1.2, -2.4), (1.2, -2.4), (1.2, 2.4), (-1.2, 2.4))]
            ok = shapely.contains(area, shapely.polygons(np.stack(box, 1)))
            m, row, at = m[ok], row[ok], at[ok]
            # las filas sueltas de una o dos plazas no se pintan
            run = np.cumsum((np.diff(row, prepend=-1) != 0) | (np.diff(at, prepend=-9) > PITCH + 0.1))
            m = m[np.bincount(run)[run] > 2] if len(m) else m
            if len(m) > len(best):
                best, axes = m, (a, b)
    return [(p, axes[0], axes[1]) for p in best]


def stalls(osm, roads, bands, asphalt, items):
    """Todas las plazas: (centro, a lo ancho, a lo largo, asfaltada, ocupación)."""
    tree = shapely.STRtree([r["line"] for r in roads])
    out = []
    dirt = lots(osm, False)
    # filas anotadas: van primero y vacían su entorno del reparto automático
    rows = [r if isinstance(r, dict) else {"line": r} for r in details.DATA["rows"]]
    marked = [LineString(sites.utm(r["line"])) for r in rows]
    for row, r in zip(marked, rows):
        if r.get("along"):  # en línea, sin rayas
            _, p, t, n = rail(row, [0], ALONG)
            out += [(q[0], b, a, False, 0.9) for q, a, b in zip(p, t, n)]
            continue
        k = np.radians(r.get("skew", 0))  # en ángulo: el morro, girado hacia donde avanza la fila
        _, p, t, n = rail(row, [0], PITCH / np.cos(k))
        t, n = t * np.cos(k) - n * np.sin(k), n * np.cos(k) + t * np.sin(k)
        out += [(q[0], a, b, True, 0.9) for q, a, b in zip(p, t, n)]
    ours, near = len(out), shapely.union_all(marked).buffer(9)
    plain = [Point(q) for q in sites.utm(details.DATA["plain"])]
    for area in lots(osm):
        if any(area.contains(q) for q in plain):
            continue
        paved = area not in dirt
        # los viales de OSM parten el recinto, y cada trozo ordena sus propias filas
        aisles = shapely.unary_union([roads[i]["line"].buffer(2.6, cap_style="flat") for i in tree.query(area)])
        for part in shapely.get_parts((area.intersection(asphalt) if paved else area.buffer(-1)).difference(aisles)):
            if part.geom_type == "Polygon" and part.area > 60:
                shapely.prepare(part)
                spots = grid(part)
                # las explanadas se ven medio vacías; las bandas junto a la calle, llenas
                if not paved:  # en los de tierra se aparca por los bordes
                    spots = [s for s in spots if part.exterior.distance(Point(s[0])) < 12]
                full = 0.42 if len(spots) > 60 else 0.6
                out += [(*s, paved, full) for s in spots]
    for i, side, s0, s1, skew in bands:
        r, k = roads[i], np.radians(skew)
        _, p, t, n = rail(shapely.ops.substring(r["line"], s0, s1), [side * (r["w"] / 2 + DEPTH / 2)], PITCH / np.cos(k))
        # en ángulo, el morro entra hacia la acera y hacia donde va el tráfico de ese lado
        ahead, side_out = t * (1 if r["oneway"] or side > 0 else -1), n * side
        nose = side_out * np.cos(k) + ahead * np.sin(k)
        out += [(q[0], np.array([b[1], -b[0]]), b, True, 0.88) for q, b in zip(p, nose)]
    out = out[:ours] + [o for o in out[ours:] if not near.contains(Point(o[0]))]
    # fuera las que pisan un paso de cebra, un edificio o a otra plaza
    centre = shapely.points([o[0] for o in out])
    zebra = [Point(osm.nodes[k]) for k, t in osm.node_tags.items() if t.get("highway") == "crossing"]
    ok = np.ones(len(out), bool)
    ok[shapely.STRtree(zebra).query(centre, predicate="dwithin", distance=5.5)[0]] = False
    ok[shapely.STRtree([b["geom"] for b in items]).query(centre, predicate="dwithin", distance=2.6)[0]] = False
    a, b = shapely.STRtree(centre).query(centre, predicate="dwithin", distance=2.2)
    ok[a[(a > b) & ok[b]]] = False
    return [o for o, k in zip(out, ok) if k]


def lines(slots):
    """Rayas entre plazas, como cuadriláteros."""
    seen, out = set(), []
    for p, a, b, paved, _ in slots:
        for x in (-PITCH / 2, PITCH / 2) if paved else ():
            m = p + a * x
            if tuple(np.round(m * 2)) not in seen:
                seen.add(tuple(np.round(m * 2)))
                out.append([m - a * 0.05 - b * 2.4, m + a * 0.05 - b * 2.4, m + a * 0.05 + b * 2.4, m - a * 0.05 + b * 2.4])
    return out


def cars(slots, trees, playable, fences, walls, roads):
    """Coches que llenan las plazas: x, z (dm), rumbo (milésimas) y semilla."""
    centre = shapely.points([s[0] for s in slots])
    ok = shapely.contains(playable, centre)
    ok[shapely.STRtree(shapely.points(trees)).query(centre, predicate="dwithin", distance=1.5)[0]] = False
    ok[shapely.STRtree(fences).query(centre, predicate="dwithin", distance=1.4)[0]] = False
    ok[shapely.STRtree(walls).query(centre, predicate="dwithin", distance=1.2)[0]] = False
    ok[shapely.STRtree([r["line"] for r in roads if not r["aisle"]]).query(centre, predicate="dwithin", distance=2.2)[0]] = False
    ok[shapely.STRtree([r["line"] for r in roads]).query(centre, predicate="dwithin", distance=1.8)[0]] = False
    ok &= ~shapely.dwithin(bridge(), centre, 2)
    rnd = np.random.default_rng(11)
    out = []
    for (p, _, b, _, full), k in zip(slots, ok):
        free, turn, slip, seed = rnd.random(), rnd.random(), rnd.normal(0, 0.12, 2), rnd.integers(32000)
        # la ocupación varía por zonas de unos 20 m, para que no parezca sal y pimienta
        wave = 0.14 * np.sin(p[0] / 9) * np.cos(p[1] / 11) if full < 0.8 else 0
        if not k or free > full + wave:
            continue
        d = b * (1 if turn < 0.7 else -1)
        x, z = p[0] - OX + slip[0], OZ - p[1] + slip[1]
        out.append((round(x * 10), round(z * 10), round(float(np.arctan2(-d[0], d[1])) * 1000), seed))
    return np.array(out, "<i2")
