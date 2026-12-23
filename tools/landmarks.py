"""Edificios emblemáticos: cubiertas y plazas trazadas a mano sobre la ortofoto (landmarks.json)."""
import json

import shapely
from shapely.geometry import Point, Polygon

from config import OX, OZ, ROOT

DATA = json.loads((ROOT / "tools" / "landmarks.json").read_text())
PARAPET = 0.8  # el tejado plano queda por debajo del pretil, igual que en src/world/buildings.ts


def utm(ring):
    return Polygon([(x + OX, OZ - z) for x, z in ring])


def ground(kind):
    return shapely.unary_union([utm(g["r"]) for g in DATA["ground"] if g["c"] == kind])


def build(pieces, terrain):
    """Colorea los tejados y apoya cada volumen sobre el edificio que tiene debajo."""
    for p in pieces:
        if p.get("n") in DATA["roofs"]:
            p["c"] = DATA["roofs"][p["n"]]
    shapes = [Polygon([(r[i] / 10, r[i + 1] / 10) for i in range(0, len(r), 2)]) for r in (p["r"][0] for p in pieces)]
    tree = shapely.STRtree(shapes)
    out = []
    for s in DATA["solids"]:
        poly = Polygon(s["r"])
        under = [i for i in tree.query(poly, predicate="intersects") if shapes[i].intersection(poly).area > 0.3 * min(poly.area, shapes[i].area)]
        if not under:
            print("aviso: volumen sin edificio debajo", s["r"][0])
            continue
        # los trazos se recortan al edificio para que nada vuele sobre la calle
        body = shapely.unary_union([shapes[i] for i in under]).buffer(-0.3)
        y = max(pieces[i]["t"] for i in under) - PARAPET
        for part in shapely.get_parts(poly.intersection(body)):
            if part.geom_type == "Polygon" and part.area > 0.5:
                ring = shapely.get_coordinates(shapely.orient_polygons(part).exterior)[:-1]
                out.append({"r": [round(float(v), 2) for v in ring.ravel()], "y": round(y, 2), "h": s["h"], "c": s["c"], "m": s["m"]})
    basins = [{**b, "y": round(float(terrain.height(b["x"] + OX, OZ - b["z"])) + 0.12, 2)} for b in DATA["basins"]]
    rounds = []
    for r in DATA["rounds"]:
        i = next(i for i in tree.query(Point(r["x"], r["z"]), predicate="intersects"))
        rounds.append({**r, "y": round(pieces[i]["t"] - PARAPET, 2)})
    letters = [{**s, "y": round(float(terrain.height(s["a"][0] + OX, OZ - s["a"][1])), 2)} for s in DATA["letters"]]
    return {"solids": out, "basins": basins, "rounds": rounds, "letters": letters}
