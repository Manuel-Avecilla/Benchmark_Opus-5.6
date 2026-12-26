"""Comprueba la fidelidad del mapa generado frente a las fuentes. Falla si algo se ha perdido."""
import gzip
import json
import sys

import numpy as np
import shapely
from scipy.ndimage import binary_erosion, gaussian_filter, sobel
from shapely.geometry import LineString, Point, Polygon

import ortho
from config import E0, E1, N0, N1, OUT, OX, OZ, PLAYABLE, ROOT
from sources import Mesh10, Osm, Terrain, overture_buildings
import looks
import sites
import street
from looks import DATA as LOOKS
from roads import DRIVE
from ground import ASPHALT, CYCLE, PLAZA, SIDEWALK, ruins


def load(name):
    return json.loads(gzip.decompress((OUT / name).read_bytes()))


def edge_offset(items, image):
    """Desplazamiento que mejor alinea las huellas con los bordes de la ortofoto (metros este, norte)."""
    grey = gaussian_filter(image.mean(2), 1)
    grad = np.hypot(sobel(grey, 0), sobel(grey, 1))
    pts = np.concatenate([shapely.get_coordinates(shapely.segmentize(b["geom"].exterior, 1)) for b in items])
    best, scores = None, {}
    for de in np.arange(-3, 3.1, 0.5):
        for dn in np.arange(-3, 3.1, 0.5):
            r, c = ortho.pixel(pts[:, 0] + de, pts[:, 1] + dn)
            ok = (r >= 0) & (r < grad.shape[0]) & (c >= 0) & (c < grad.shape[1])
            scores[(de, dn)] = grad[r[ok], c[ok]].mean()
    best = max(scores, key=scores.get)
    return [float(v) for v in best], round(float(scores[best] / np.mean(list(scores.values()))), 2)


def kerbside(world, solid, playable):
    """Recorre los dos lados de cada calle: qué hay al acabar el asfalto y cuánto falta hasta la fachada."""
    grid = np.frombuffer(gzip.decompress((OUT / "classes.bin").read_bytes()), np.uint8).reshape(N1 - N0, E1 - E0)
    at = lambda q: grid[(N1 - q[:, 1]).astype(int).clip(0, N1 - N0 - 1), (q[:, 0] - E0).astype(int).clip(0, E1 - E0 - 1)]
    pts, dirs = [], []
    for e in world["edges"]:
        if e["c"].startswith("motorway") or e["c"] == "service" or e["u"]:
            continue
        p = np.array(e["p"], float).reshape(-1, 2) / 10
        line = LineString(np.column_stack([p[:, 0] + OX, OZ - p[:, 1]]))
        for s in np.arange(8, line.length - 8, 8):
            a, b = (np.array(line.interpolate(s + k).coords[0]) for k in (-0.5, 0.5))
            if playable.contains(Point(a)):
                d = (b - a) / max(np.hypot(*(b - a)), 1e-6)
                pts += [a, a]
                dirs += [(d[1], -d[0]), (-d[1], d[0])]
    pts, dirs = np.array(pts), np.array(dirs)
    first, found = np.zeros(len(pts), int), np.zeros(len(pts), bool)
    edge = pts.copy()
    for r in np.arange(1, 30, 0.5):
        cls = at(pts + dirs * r)
        new = ~found & (cls != ASPHALT)
        first[new], edge[new] = cls[new], (pts + dirs * r)[new]
        found |= new
    gap = shapely.distance(shapely.points(edge[found]), solid)
    return float(np.isin(first[found], (SIDEWALK, PLAZA, CYCLE)).mean()), float((gap < 1).mean())


def strays(world, utm, solid, playable):
    """Metros de cierre sobre la calzada y parte de sus extremos que no llegan a otro cierre ni a un edificio."""
    skip = (street.GUARD, street.SCREEN, street.CLEAR, street.CONCRETE, street.PLAY, street.HEDGE)
    every = [(k, utm(p)) for k, p in world["fences"]]
    # la tapia entre dos aparcamientos está medida y pisa asfalto
    known = shapely.unary_union([LineString([(x + OX, OZ - z) for x, z in w["points"]]).buffer(1) for w in json.loads((ROOT / "tools" / "walls.json").read_text())["walls"]])
    grid = np.frombuffer(gzip.decompress((OUT / "classes.bin").read_bytes()), np.uint8).reshape(N1 - N0, E1 - E0)
    deep = binary_erosion(grid == ASPHALT, np.ones((3, 3)))  # la celda es de un metro: solo cuenta si todo alrededor es calzada
    lines = [g for k, g in every if k not in skip and playable.intersects(g)]
    pts = np.concatenate([shapely.get_coordinates(shapely.line_interpolate_point(g, np.arange(0.5, g.length, 1))) for g in lines if g.length > 1])
    pts = pts[~shapely.contains_xy(known, *pts.T)]
    on_road = int(deep[(N1 - pts[:, 1]).astype(int), (pts[:, 0] - E0).astype(int)].sum())
    tree = shapely.STRtree([g for _, g in every])
    tips = shapely.points([c for g in lines for c in (g.coords[0], g.coords[-1])])
    touch = np.bincount(tree.query(tips, predicate="dwithin", distance=0.5)[0], minlength=len(tips))
    ring = np.repeat([g.is_closed for g in lines], 2)
    return on_road, float(((touch < 2) & ~ring & ~shapely.dwithin(solid, tips, 1)).mean())


def main():
    playable = Polygon(PLAYABLE)
    fallen = ruins(Osm())  # derribados: la fuente todavía los da en pie
    items = [b for b in looks.open_courts(looks.move(overture_buildings())) if not any(g.contains(b["geom"].representative_point()) for g in fallen)]
    gone, ground, aerial = sites.expand(items)
    # los edificios trazados de nuevo sobre la ortofoto se comprueban por sus piezas
    redrawn = {b["id"] for s in sites.DATA["sites"] if s.get("trace") for b in (sites.source(items, *p) for p in s.get("at", []))}
    items = [b for b in items if b["id"] not in redrawn]
    pieces = []
    for path in OUT.glob("b_*.bin"):
        pieces += load(path.name)
    geoms = []
    for p in pieces:
        rings = [np.array(r).reshape(-1, 2) / 10 for r in p["r"]]
        rings = [np.column_stack([r[:, 0] + OX, OZ - r[:, 1]]) for r in rings]
        geoms.append(shapely.make_valid(Polygon(rings[0], rings[1:])))
    tree = shapely.STRtree(geoms)
    lost, iou = [], []
    for b in items:
        near = shapely.unary_union([geoms[i] for i in tree.query(b["geom"], predicate="intersects")])
        cover = near.intersection(b["geom"]).area / b["geom"].area
        iou.append(cover)
        if cover < 0.9:
            lost.append((b["id"], round(cover, 2), round(b["geom"].area)))
    # cada promoción anotada debe estar en el mapa con su fachada y sus plantas
    centers = shapely.points([(b["geom"].centroid.x, b["geom"].centroid.y) for b in items])
    wrong = []
    for rule in LOOKS["blocks"]:
        for x, z in rule["at"]:
            b = items[int(np.argmin(shapely.distance(centers, Point(x + OX, OZ - z))))]
            near = [pieces[i] for i in tree.query(b["geom"].buffer(-1), predicate="intersects")]
            if not any(p.get("l") == rule["look"] and p["f"] == rule.get("floors", p["f"]) for p in near):
                wrong.append((rule["look"], x, z))
    # cada pieza de los edificios singulares, en su sitio, con su fachada y su material
    faulty = []
    for b in ground + aerial:
        near = [i for i in tree.query(b["geom"], predicate="intersects") if geoms[i].intersection(b["geom"]).area > 0.95 * max(b["geom"].area, geoms[i].area) - 0.1 * b["geom"].length]
        if not any(pieces[i].get("l") == b["look"] and pieces[i].get("m") == b["site"].get("tex", None if "roof" in b["site"] else "flat") and ("b" in pieces[i]) == bool(b["site"].get("y")) for i in near):
            faulty.append(b["id"])
    world = load("world.bin")
    osm = Osm()
    names = {t["name"] for refs, t in osm.ways.values() if t.get("highway") in DRIVE and "name" in t
             and any(playable.contains(Point(osm.nodes[r])) for r in refs)}
    missing = names - {e["n"] for e in world["edges"]}
    inside = [b for b in items if playable.contains(b["geom"].representative_point())]
    offset, contrast = edge_offset(inside, ortho.load())
    raw, mesh = Terrain(), Mesh10(Terrain())
    rng = np.random.default_rng(0)
    e, n = rng.uniform(E0, E1, 20000), rng.uniform(N0, N1, 20000)
    dz = np.abs(raw.smooth(e, n) - mesh.height(e, n))
    result = {"huellas": len(items), "huellas_cubiertas_menos_del_90pct": len(lost), "cobertura_media_pct": round(100 * float(np.mean(iou)), 2),
              "calles_con_nombre": len(names), "calles_perdidas": sorted(missing),
              "desfase_medio_con_ortofoto_m": offset, "contraste": contrast,
              "error_malla_relieve_m_p95": round(float(np.percentile(dz, 95)), 2)}
    print(json.dumps(result, indent=1, ensure_ascii=False))
    print("sin cubrir:", lost[:10])
    print("promociones mal aplicadas:", wrong)
    print("edificios singulares:", len(sites.DATA["sites"]), "con", len(ground + aerial), "piezas; mal aplicadas:", faulty)
    solid = shapely.unary_union([g for g, p in zip(geoms, pieces) if "b" not in p])
    walk, tight = kerbside(world, solid, playable)
    print(f"bordes de calle con acera: {walk:.1%}; con la fachada a menos de 1 m del asfalto: {tight:.1%}")
    # ningún muro cruza una calle ni un camino, y ningún coche aparcado pisa un edificio o el eje de una calle
    utm = lambda p: LineString([(x / 10 + OX, OZ - z / 10) for x, z in zip(p[::2], p[1::2])])
    axes = [utm(e["p"]) for e in world["edges"] if not e["u"]] + [g for refs, t in osm.ways.values() if t.get("highway") in ("footway", "pedestrian", "path", "steps", "cycleway")
                                                    and t.get("tunnel") in (None, "no") and t.get("bridge") in (None, "no") and t.get("area") != "yes" and (g := osm.line(refs)) is not None]
    # las puertas de parcela, de malla y de reja se abren: esas sí pueden estar en mitad de un camino
    walls = [utm(p) for k, p in world["fences"] if k not in (street.DOOR, street.WICKET, street.LEAF)]
    crossed = len(np.unique(shapely.STRtree(walls).query(axes, predicate="intersects")[1]))
    cars = np.frombuffer(gzip.decompress((OUT / "cars.bin").read_bytes()), "<i2").reshape(-1, 4)
    spots = shapely.points(cars[:, 0] / 10 + OX, OZ - cars[:, 1] / 10)
    bad = len(np.unique(np.r_[shapely.STRtree(spots).query(solid, predicate="dwithin", distance=0.8), shapely.STRtree(axes[:len(world["edges"])]).query(spots, predicate="dwithin", distance=1.5)[0]]))
    on_road, loose = strays(world, utm, solid, playable)
    print(f"cierres sobre la calzada: {on_road:.0f} m; extremos sueltos: {loose:.1%}")
    print(f"muros que cortan un paso: {crossed} de {len(walls)}; coches aparcados mal puestos: {bad} de {len(cars)}")
    sys.exit(walk < 0.9 or tight > 0.05 or crossed > 0 or on_road > 5 or loose > 0.03 or bad > 0 or bool(missing) or bool(wrong) or bool(faulty) or len(lost) > 0.002 * len(items))


if __name__ == "__main__":
    main()
