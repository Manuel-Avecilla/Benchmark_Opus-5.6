"""Comprueba la fidelidad del mapa generado frente a las fuentes. Falla si algo se ha perdido."""
import gzip
import json
import sys

import numpy as np
import shapely
from scipy.ndimage import gaussian_filter, sobel
from shapely.geometry import Point, Polygon

import ortho
from config import E0, E1, N0, N1, OUT, OX, OZ, PLAYABLE
from sources import Mesh10, Osm, Terrain, overture_buildings
import looks
import sites
from looks import DATA as LOOKS
from roads import DRIVE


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


def main():
    playable = Polygon(PLAYABLE)
    items = looks.open_courts(overture_buildings())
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
    sys.exit(bool(missing) or bool(wrong) or bool(faulty) or len(lost) > 0.002 * len(items))


if __name__ == "__main__":
    main()
