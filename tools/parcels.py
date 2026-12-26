"""Parcelas de las viviendas: no hay parcelario libre, así que cada una es lo que queda más cerca de su casa que de la vecina.

El cierre de una manzana es una sola línea continua; las puertas van dentro de ella y no son huecos.
"""
import numpy as np
import shapely
import shapely.ops
from shapely.ops import linemerge

DEEP, PATH = 4.0, 1.9  # fondo del patio delantero de una hilera y acera que siempre queda por delante


def u(geoms):
    """Unión en rejilla de un centímetro: las teselas casi tangentes no dejan astillas."""
    return shapely.union_all([shapely.make_valid(g) for g in geoms], grid_size=0.01)


def lines(geom):
    parts = [g for g in shapely.get_parts(shapely.get_parts(geom)) if g.geom_type in ("LineString", "LinearRing") and g.length > 0.05]
    if not parts:
        return []
    merged = linemerge([shapely.LineString(g.coords) for g in parts])
    return list(getattr(merged, "geoms", [merged]))


def polygons(geom):
    return [g for g in shapely.get_parts(shapely.get_parts(geom)) if g.geom_type == "Polygon" and not g.is_empty]


def gardens(rows, asphalt, keep, shops):
    """Patio ante las casas en hilera: hasta 4 m, y nunca a costa del último tramo de acera. Donde hay un local, no hay patio."""
    out = []
    blobs = shapely.get_parts(u([g.buffer(0.8, join_style="mitre") for g in rows]).buffer(-0.8, join_style="mitre"))
    for blob in blobs:
        ring = blob.buffer(DEEP, join_style="mitre")
        free = ring.difference(blob).difference(asphalt.around(ring.buffer(3)).buffer(PATH, quad_segs=2)).difference(keep.around(ring)).difference(shops)
        out += [g for g in polygons(free.buffer(-0.75, join_style="mitre").buffer(0.75, join_style="mitre")) if g.area > 6]
    return u(out)


def cells(homes, pools, reach, land):
    """Parcela de cada casa. Las piscinas cuentan como parte de la casa más próxima: ninguna tapia las parte."""
    tree = shapely.STRtree(homes)
    shapes = [[g] for g in homes]
    big = np.array([g.area > 45 for g in homes])
    owner = np.arange(len(homes))
    for k in np.flatnonzero(~big):  # un garaje o una caseta van con su vivienda
        near = [j for j in tree.query(homes[k], predicate="dwithin", distance=14) if big[j]]
        if near:
            owner[k] = min(near, key=lambda j: homes[j].distance(homes[k]))
            shapes[owner[k]].append(homes[k])
        shapes[k] = []  # suelta, o junto a una piscina de comunidad, no es una vivienda
    for p in pools:
        i = tree.query_nearest(p, max_distance=18)
        if len(i):
            shapes[owner[i[0]]].append(p)
    pts, own = [], []
    for k, group in enumerate(shapes):
        for g in group:
            c = shapely.get_coordinates(shapely.segmentize(g.convex_hull.exterior if g.geom_type != "Polygon" else g.exterior, 2))[:-1]
            pts.append(c + k % 7 * 1e-4)
            own += [k] * len(c)
    points = shapely.points(np.concatenate(pts))
    parts = shapely.get_parts(shapely.voronoi_polygons(shapely.multipoints(points)))
    at, cell = shapely.STRtree(parts).query(points, predicate="intersects")
    mine = {}
    for p, c in zip(at, cell):
        mine.setdefault(own[p], set()).add(c)
    out = {}
    for k, c in mine.items():
        zone = u([shapely.minimum_rotated_rectangle(g).buffer(reach[k], join_style="mitre") for g in shapes[k]])
        area = u(parts[list(c)]).intersection(zone)
        body = u(shapes[k])
        # solo el trozo que toca la casa: al otro lado de una calle o de un camino ya no es suyo
        keep = [g for g in polygons(area.difference(body).intersection(land.around(area))) if g.area > 3 and g.distance(body) < 0.6]
        if keep:
            out[k] = u([*keep, body])
    return out


def cut(line, marks):
    """Parte una línea en piezas: `marks` son puertas (centro, [(tipo, ancho), …]); lo demás es muro (tipo None)."""
    out, s = [], 0
    for c, doors in sorted(marks, key=lambda m: m[0]):
        wide = sum(w for _, w in doors)
        a = min(max(c - wide / 2, s + 0.3), line.length - wide - 0.3)
        if a < s:
            continue
        if a > s:
            out.append((None, shapely.ops.substring(line, s, a)))
        for kind, w in doors:
            out.append((kind, shapely.ops.substring(line, a, a + w)))
            a += w
        s = a
    out.append((None, shapely.ops.substring(line, s, line.length)))
    return [(k, g) for k, g in out if g.geom_type == "LineString" and g.length > 0.1]


def enclose(plots, lone, houses, solid, pools, road, street, kinds):
    """Cierres de todas las parcelas: (tipo, línea). `kinds` = muro de calle, tapia, portón y puerta."""
    FRONT, WALL, GATE, DOOR = kinds
    keys = list(plots)
    # la piscina pegada a la calle también queda dentro
    near = shapely.STRtree([plots[k] for k in keys])
    edge = [p for p in pools if len(near.query(p, predicate="dwithin", distance=0.1)) and not road.around(p).contains(p.representative_point())]
    whole = u([*(plots[k].buffer(0.05) for k in keys), *(p.buffer(0.6, join_style="mitre").difference(road.around(p.buffer(2)).buffer(0.35)) for p in edge)]).buffer(1, join_style="mitre").buffer(-1.05, join_style="mitre")
    whole = u([shapely.Polygon(g.exterior, [h for h in g.interiors if shapely.Polygon(h).area > 25]) for g in polygons(whole)])
    tree = shapely.STRtree([plots[k] for k in keys])
    front, side, wants = [], [], {}
    for g in polygons(whole):
        g = g.simplify(0.45)
        for ring in (g.exterior, *g.interiors):
            ring = shapely.LineString(ring.coords)
            open_ = ring.difference(houses.around(ring.buffer(1)).buffer(0.5))
            near = street.around(ring.buffer(2)).buffer(1.3, quad_segs=2)
            side += [s.simplify(1.2) for s in lines(open_.difference(near)) if s.length > 0.8]
            front += [s for s in lines(open_.intersection(near)) if s.length > 0.8]
    for i, line in enumerate(front):
        for j in tree.query(line, predicate="dwithin", distance=0.6):
            mine = max(lines(line.intersection(plots[keys[j]].buffer(0.7))), key=lambda g: g.length, default=None)
            if mine is not None and mine.length > 2.2 and mine.length > wants.get(j, (0,))[0]:
                wants[j] = mine.length, i, line.project(mine.interpolate(0.5, normalized=True))
    marks = {}
    for j, (long, i, s) in wants.items():
        marks.setdefault(i, []).append((s, [(GATE, 3.2), (DOOR, 1.1)] if lone[keys[j]] and long > 7 else [(DOOR, 1.1)]))
    out = [(FRONT if k is None else k, g) for i, line in enumerate(front) for k, g in cut(line, marks.get(i, []))]
    inner = []
    for i, k in enumerate(keys):
        for j in tree.query(plots[k], predicate="dwithin", distance=0.05):
            if j > i:
                edge = shapely.intersection(plots[k].boundary, plots[keys[j]].boundary)
                inner += [q for g in lines(edge) if g.length > 1.2 for q in lines(straight(g, solid).difference(solid.around(g).buffer(-0.1))) if q.length > 0.9]
    inner = reach_out(inner, front + side, solid)
    for _ in range(4):  # una tapia que no llega a ninguna parte no cierra nada
        tree = shapely.STRtree(front + side + inner)
        kept = [g for i, g in enumerate(inner) if all(solid.around(shapely.Point(p).buffer(1)).distance(shapely.Point(p)) < 0.8 or any(j != i + len(front) + len(side) for j in tree.query(shapely.Point(p), predicate="dwithin", distance=0.5)) for p in (g.coords[0], g.coords[-1]))]
        if len(kept) == len(inner):
            break
        inner = kept
    return out + [(WALL, g) for g in side + inner]


def ring(area, kind, door, wide, solid, trails, every=90):
    """Cierre continuo de un recinto: (tipo, línea). Solo lo interrumpen los edificios; donde entra un camino lleva puerta y,
    si no entra ninguno, una cada `every` metros."""
    out = []
    for g in polygons(area):
        loop = shapely.LineString(g.exterior.coords)
        parts = [p for p in lines(loop.difference(solid.around(loop).buffer(0.1))) if p.length > 0.4]
        ways = trails.query(loop, predicate="intersects")
        marks = []
        for part in parts:
            cross = shapely.get_parts(shapely.get_parts(part.intersection(u_lines(trails.geometries[ways])))) if len(ways) else []
            at = sorted(part.project(p.centroid) for p in cross if not p.is_empty)
            marks.append([s for k, s in enumerate(at) if not k or s - at[k - 1] > wide * 2])
        if not any(marks) and parts:
            for k in sorted(range(len(parts)), key=lambda k: -parts[k].length)[:max(1, round(loop.length / every))]:
                n = max(1, round(parts[k].length / every))
                marks[k] = [(j + 0.5) * parts[k].length / n for j in range(n)] if parts[k].length > wide + 1 else []
        path = u_lines(trails.geometries[ways]).buffer(0.8)  # si la puerta no cabe donde entra el camino, queda el paso
        for part, m in zip(parts, marks):
            for k, q in cut(part, [(s, [(door, wide)]) for s in m]):
                out += [(door, q)] if k else [(kind, h) for h in lines(q.difference(path))]
    return out


def u_lines(geoms):
    return shapely.unary_union(list(geoms))


def skirt(line, road, far=26):
    """Aparta de la calzada el cierre que la pisa: el trozo que cae dentro se cambia por el borde. Si la cruza de verdad, se corta."""
    near = road.around(line.buffer(far))
    if near.is_empty or not near.intersects(line):
        return [line]
    out = [g for g in shapely.get_parts(line.difference(near)) if g.length > 0.05]
    if len(out) < 2:
        return out
    out.sort(key=lambda g: line.project(shapely.Point(g.coords[0])))
    done = [list(out[0].coords)]
    for g in out[1:]:
        a, b = shapely.Point(done[-1][-1]), shapely.Point(g.coords[0])
        way = None
        for p in polygons(near):
            for edge in (p.exterior, *p.interiors):
                if edge.distance(a) < 0.05 and edge.distance(b) < 0.05:
                    edge = shapely.LineString(edge.coords)
                    s, t = sorted((edge.project(a), edge.project(b)))
                    inner = list(shapely.ops.substring(edge, s, t).coords)
                    outer = list(shapely.ops.substring(edge, t, edge.length).coords) + list(shapely.ops.substring(edge, 0, s).coords)[1:]
                    way = min((c for c in (inner, outer) if len(c) > 1), key=lambda c: shapely.LineString(c).length, default=None)
        if way is not None and shapely.LineString(way).length < min(far, 2 * a.distance(b) + 4):
            if shapely.Point(way[0]).distance(a) > shapely.Point(way[-1]).distance(a):
                way = way[::-1]
            done[-1] += way[1:-1] + list(g.coords)
        else:
            done.append(list(g.coords))
    return [shapely.LineString(c) for c in done if len(c) > 1]


def straight(line, solid):
    """Un lindero es recto si puede: solo se dobla cuando atajar pasaría por una casa o una piscina."""
    direct = shapely.LineString([line.coords[0], line.coords[-1]])
    if direct.length > 1 and line.hausdorff_distance(direct) < 4 and not solid.around(direct).buffer(0.4).intersects(shapely.ops.substring(direct, 0.5, direct.length - 0.5)):
        return direct
    return line.simplify(0.9)


def reach_out(inner, edges, solid, far=25):
    """Alarga el lindero que se queda a medias hasta el cierre, la casa o el lindero que tenga delante."""
    fixed = shapely.STRtree(edges)
    tree = shapely.STRtree(inner)
    out = []
    for i, g in enumerate(inner):
        c = list(g.coords)
        for end, before in ((0, 1), (-1, -2)):
            p, q = np.array(c[end]), np.array(c[before])
            tip = shapely.Point(p)
            if len(fixed.query(tip, predicate="dwithin", distance=0.5)) or any(j != i for j in tree.query(tip, predicate="dwithin", distance=0.5)) or solid.around(tip.buffer(1)).distance(tip) < 0.6:
                continue
            d = (p - q) / max(np.hypot(*(p - q)), 1e-6)
            tip = shapely.Point(p - d * min(2, g.length / 2))  # desde un poco antes: el lindero también puede pasarse del cierre
            ray = shapely.LineString([tip, p + d * far])
            hits = [ray.intersection(edges[j]) for j in fixed.query(ray, predicate="intersects")] + [ray.intersection(inner[j]) for j in tree.query(ray, predicate="intersects") if j != i]
            wall = solid.around(ray).intersection(ray)
            hits = [tip.distance(h) for h in [*hits, wall] if not h.is_empty]
            if hits:
                c[end] = tuple(np.array(tip.coords[0]) + d * (min(hits) + 0.02))
        out.append(shapely.LineString(c))
    return out


def join(found, blocked, solid, free, reach=3.2):
    """Cose los cierres que se quedan a un paso de otro o de una casa: alarga el extremo hasta tocarlo. Los pasos son puertas dibujadas, así que
    un hueco es un fallo, salvo en los tipos `free`. Lo que aun así queda suelto y mide un par de metros sobra."""
    geoms = [g for _, g in found]
    tree = shapely.STRtree(geoms)
    out = []
    for i, (kind, g) in enumerate(found):
        c = list(g.coords)
        for end in (0, -1) if kind not in free and g.length > 0.5 else ():
            tip = shapely.Point(c[end])
            near = [geoms[j] for j in tree.query(tip, predicate="dwithin", distance=reach) if j != i and found[j][0] not in free]
            house = solid.around(tip.buffer(reach))
            if not house.is_empty:
                near += [house] if house.distance(tip) < reach else []
            if not near or min(q.distance(tip) for q in near) < 0.12:
                continue
            q = shapely.ops.nearest_points(min(near, key=lambda q: q.distance(tip)), tip)[0]
            if blocked.around(tip.buffer(reach)).intersects(shapely.LineString([tip, q])):
                continue
            c = [q.coords[0], *c] if end == 0 else [*c, q.coords[0]]
        out.append((kind, shapely.LineString(c)))
    tree = shapely.STRtree([g for _, g in out])
    loose = lambda i, p: not any(j != i for j in tree.query(p, predicate="dwithin", distance=0.3)) and solid.around(p.buffer(1)).distance(p) > 0.6
    return [(k, g) for i, (k, g) in enumerate(out) if k in free or g.length > 3 or not all(loose(i, shapely.Point(p)) for p in (g.coords[0], g.coords[-1]))]
