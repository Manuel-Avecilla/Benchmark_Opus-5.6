"""Convierte las fuentes de datos/ en los ficheros que carga el juego (public/world/)."""
import gzip
import json
import shutil
from concurrent.futures import ProcessPoolExecutor

import numpy as np
import shapely
from PIL import Image, ImageDraw
from shapely.geometry import Point, Polygon

import aerial as photo
import buildings as bd
import courts
import decks
import details
import landmarks
import looks
import sites
import street
import ground as gd
import nature
import ortho
import parking
import roads as rd
from config import E0, E1, N0, N1, OUT, OX, OZ, PLAYABLE
from sources import Mesh10, Osm, Terrain, overrides, overture_buildings, overture_places

STATE = {}


def local(e, n):
    return round((e - OX) * 10), round((OZ - n) * 10)


def save(name, data):
    raw = data if isinstance(data, bytes) else json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode()
    (OUT / name).write_bytes(gzip.compress(raw, 9, mtime=0))


def pieces_job():
    s = STATE
    return bd.build(s["items"] + s["aerial"], s["passages"], s["terrain"], s["image"], s["playable"], overrides())


def trees_job():
    return nature.trees(STATE["image"], STATE["raster"], STATE["roof"])


def street_job():
    s = STATE
    return street.build(s["osm"], s["classes"], s["items"], s["playable"], s["pools"], s["rails"], s["road"], s["image"])


def yards_job():
    s = STATE
    parks = [g for g, _ in s["osm"].areas(lambda t: t.get("leisure") == "park")]
    return gd.yards(s["image"], s["classes"], s["items"], s["playable"], parks)


def sector_job(key):
    ix, iy = key
    s = STATE
    pos, cls, col, firm = gd.sector_mesh(ix, iy, s["classes"], s["asphalt"], s["paint"], s["terrain"], s["tint"], s["pitches"], s["corner"])
    verts = np.zeros(len(pos), dtype=[("p", "<i2", 3), ("k", "<i2"), ("c", "u1", 4)])
    verts["p"] = np.round(pos * 100)
    verts["k"] = cls
    e, n = E0 + ix * gd.SECTOR + pos[:, 0], N1 - iy * gd.SECTOR - pos[:, 2]
    verts["c"][:, :3], verts["c"][:, 3] = col, gd.variants(cls, np.column_stack([e, n]), s["road_tree"], s["paving"], s["plots"]) + firm
    # vértices repetidos fuera: malla indexada
    uniq, index = np.unique(verts, return_inverse=True)
    head = np.array([len(uniq), len(index)], "<u4").tobytes()
    itype = "<u2" if len(uniq) < 65536 else "<u4"
    save(f"g_{ix}_{iy}.bin", head + uniq.tobytes() + index.astype(itype).tobytes())
    save(f"b_{ix}_{iy}.bin", s["by_sector"].get(key, []))
    return ix, iy, len(index) // 3


def signs(osm, places, items, playable):
    """Rótulos con nombre real, apoyados en la fachada más próxima."""
    found = []
    for ref, t in osm.node_tags.items():
        if t.get("name") and ("shop" in t or t.get("amenity") in ("bar", "cafe", "restaurant", "pub", "fast_food", "pharmacy", "bank", "clinic", "dentist", "fuel") or t.get("leisure") == "fitness_centre"):
            found.append((t["name"], *osm.nodes[ref], t.get("shop") or t.get("amenity") or "", 1))
    for b in items:
        if b["name"] and b["geom"].area > 60:
            c = b["geom"].representative_point()
            found.append((b["name"], c.x, c.y, "edificio", 2))
    for p in places:
        if p["name"] and p["conf"] > 0.9:
            found.append((p["name"], p["x"], p["y"], p["cat"], 0))
    tree = shapely.STRtree([b["geom"].exterior for b in items])
    out, seen = [], []
    for name, e, n, cat, rank in sorted(found, key=lambda f: -f[4]):
        if name in details.DATA["signs"]:
            x, z = details.DATA["signs"][name]
            if np.hypot(x + OX - e, OZ - z - n) < 200:  # puede haber otro local con el mismo nombre
                e, n = x + OX, OZ - z
        p = Point(e, n)
        if name in details.DATA["signs_out"] or not playable.contains(p) or any(s[0] == name.lower() or p.distance(s[1]) < 4 for s in seen):
            continue
        i = tree.query_nearest(p, max_distance=60 if rank == 2 else 15)
        if not len(i):
            continue
        ring = items[int(i[0])]["geom"].exterior
        street = STATE["road_tree"].geometries[STATE["road_tree"].nearest(p)]
        # el tramo de fachada que mira a la calle más próxima
        best = None
        c = np.array(ring.coords)
        for a, b in zip(c, c[1:]):
            length = np.hypot(*(b - a))
            if length < 3:
                continue
            m = (a + b) / 2
            score = Point(m).distance(street) + 0.7 * Point(m).distance(p)
            if best is None or score < best[0]:
                best = (score, a, b, m, length)
        if best is None:
            continue
        _, a, b, m, length = best
        s = np.clip((np.array([e, n]) - a) @ (b - a) / length, 1.6, length - 1.4) if length > 3.2 else length / 2
        q = a + (b - a) * s / length
        normal = np.array([(b - a)[1], -(b - a)[0]]) / length
        if not ring.is_ccw:
            normal = -normal
        seen.append((name.lower(), p))
        x, z = local(*q)
        # si pisa a otro rótulo, se coloca una fila más arriba
        wide = min(length - 0.4, 9)
        clash = [o["u"] for o in out if np.hypot(o["x"] - x, o["z"] - z) / 10 < (o["w"] + wide) / 2]
        level = next(v for v in range(99) if v not in clash)
        if level > 2:
            continue
        out.append({"u": level, "n": name, "x": x, "z": z, "a": round(float(np.arctan2(normal[0], -normal[1])), 3), "w": round(float(min(length - 0.4, 9)), 1), "c": cat, "r": rank})
    return out


def main():
    shutil.rmtree(OUT, ignore_errors=True)
    OUT.mkdir(parents=True)
    playable = Polygon(PLAYABLE)
    shapely.prepare(playable)
    osm, terrain, image = Osm(), Mesh10(Terrain()), ortho.load()
    for area, top in details.DATA["pads"]:
        terrain.level(shapely.Polygon(details.utm(area)), top)
    osm.drawn += courts.missing()
    fallen = gd.ruins(osm)
    raw = [b for b in looks.open_courts(looks.move(overture_buildings())) if not any(g.contains(b["geom"].representative_point()) for g in fallen)]
    items, aerial = looks.extend(sites.extend(raw)), sites.aerial(raw)
    school = shapely.unary_union([g for g, _ in osm.areas(lambda t: t.get("amenity") == "school")])
    items = bd.absorb(items)
    bd.classify(items, school)
    looks.apply(items)
    sites.apply(items)
    street.styles(items)
    print("nudos de calle apartados de fachadas:", rd.settle(osm, [b["geom"] for b in items]))
    rd.fit(osm)
    road, paths, rails, passages = rd.collect(osm, [b["geom"] for b in items])
    bands = parking.bays(osm, road, items, image)
    private = photo.pools(osm, image, items, playable)
    osm.drawn += [(g, {"leisure": "swimming_pool", "id": "ortofoto"}) for g in private]
    classes, pools = gd.surfaces(osm, road, paths, rails, items, bands)
    slots = parking.stalls(osm, road, bands, classes[gd.ASPHALT], items)
    raster = gd.class_raster(classes)
    roof = Image.new("1", (E1 - E0, N1 - N0))
    d = ImageDraw.Draw(roof)
    for b in items:
        d.polygon([(e - E0, N1 - n) for e, n in b["geom"].exterior.coords], fill=1)
    # cuatro trabajos independientes a la vez
    STATE.update(items=items, aerial=aerial, passages=passages, playable=playable, image=image, raster=raster, roof=np.asarray(roof), osm=osm, classes=classes, terrain=terrain, pools=pools, rails=rails, road=road)
    with ProcessPoolExecutor(4) as pool:
        jobs = [pool.submit(job) for job in (pieces_job, trees_job, street_job, yards_job)]
        pieces, (te, tn, tr), (fences, extras), grounds = (j.result() for j in jobs)
    special = landmarks.build(pieces, terrain)

    dry = nature.dryness(image)
    species = looks.trees(street.tree_kinds(osm, te, tn, tr, raster, playable, road, dry(te, tn)), te, tn, tr)
    extra = np.concatenate([looks.planted(raster), street.planting(classes, image, np.column_stack([te, tn]), road), street.oleanders(gd.hedgerow(road), playable)])
    te, tn, tr, species = (np.concatenate([a, extra[:, k]]) for k, a in enumerate((te, tn, tr, species)))

    te, tn, tr, species = details.trees(te, tn, tr, species)

    classes, turf = grounds, raster == gd.GRASS
    raster = gd.class_raster(classes)

    clear = shapely.unary_union([shapely.LineString(sites.utm(w)).buffer(3) for w in decks.FOOTBRIDGE["ways"] + [decks.FOOTBRIDGE["deck"]]] + [b["geom"].buffer(0.5) for b in aerial] + [classes[gd.RAIL].buffer(0.8)])  # ni árboles en la zanja del metro
    keep = ~shapely.contains_xy(clear, te, tn)
    te, tn, tr, species = (a[keep] for a in (te, tn, tr, species))

    e, n = np.meshgrid(np.arange(E0, E1) + 0.5, N1 - np.arange(N1 - N0) - 0.5)
    # el césped de los patios, aunque esté seco, no es descampado
    raster = gd.wild(raster, STATE["roof"], turf & dry(e.ravel(), n.ravel()).reshape(raster.shape))
    # ni el fondo de la parcela de un chalé, por lejos que quede de la casa
    own = [b["geom"] for b in items if b.get("lone")] + [g for g, t in osm.areas(lambda t: t.get("leisure") == "swimming_pool") if g.area < 120]
    garden = shapely.unary_union([shapely.minimum_rotated_rectangle(g).buffer(16, join_style="mitre") for g in own])
    shapely.prepare(garden)
    raster[(raster == gd.WILD) & shapely.contains_xy(garden, e, n)] = gd.BASE
    fields = shapely.unary_union([g for g, _ in osm.areas(lambda t: t.get("landuse") == "farmland")]).union(details.zone("fields"))
    shapely.prepare(fields)
    raster[(raster == gd.WILD) & shapely.contains_xy(fields, e, n)] = gd.BASE  # la tierra arada no es un descampado con hierba
    tint = nature.ground_tint(image, raster, STATE["roof"], fields)
    cars = parking.cars(slots, np.column_stack([te, tn]), playable, [shapely.LineString([(x / 10 + OX, OZ - z / 10) for x, z in zip(f[::2], f[1::2])]) for _, f in fences], [b["geom"] for b in items], road)
    by_sector = {}
    for p in pieces:
        x, z = p["r"][0][0] / 10 + OX - E0, p["r"][0][1] / 10 + N1 - OZ
        by_sector.setdefault((int(x // gd.SECTOR), int(z // gd.SECTOR)), []).append(p)
    corner = details.corners(road, osm)
    shapely.prepare(corner)
    white = [(q, details.WHITE, details.FLAT) for q in rd.markings(road, osm, classes[gd.ASPHALT]) + parking.lines(slots)]
    walked = [r for r in road if not gd.fast(r)]
    STATE.update(classes=classes, terrain=terrain, tint=tint, corner=corner, paving=np.array([gd.paving(r["name"]) for r in walked]), asphalt=gd.lanes(road, classes[gd.ASPHALT], details.concrete(osm)), plots=shapely.STRtree(shapely.get_parts(classes[gd.YARD])), pitches=gd.pitch_colors(osm, image), by_sector=by_sector,
                 paint=white + details.paint(road, paths, osm, classes, corner, gd.flush(road), gd.gores(road)) + details.tracks([r.intersection(classes[gd.RAIL]).intersection(playable) for r in rails]) + courts.paint(osm) + photo.rims(osm, playable), road_tree=shapely.STRtree([r["line"] for r in walked]))
    keys = [(i, j) for i in range((E1 - E0) // gd.SECTOR) for j in range((N1 - N0) // gd.SECTOR)]
    with ProcessPoolExecutor() as pool:  # fork: los procesos heredan STATE
        sectors = list(pool.map(sector_job, keys, chunksize=4))

    nodes, edges = rd.graph(road, osm)
    # líneas de alta tensión: apoyos reales a menos de un kilómetro
    pylons = [[v for ref in refs if ref in osm.nodes and playable.distance(Point(osm.nodes[ref])) < 1000 for v in local(*osm.nodes[ref])] for refs, t in osm.ways.values() if t.get("power") == "line"]
    props = []
    for ref, t in osm.node_tags.items():
        kind = {"bus_stop": "bus", "traffic_signals": "semaforo", "stop": "stop", "give_way": "ceda"}.get(t.get("highway"))
        if kind == "bus" and t.get("shelter") == "no":
            kind = "parada"  # solo el poste
        if kind and playable.contains(Point(osm.nodes[ref])):
            props.append([kind, *local(*osm.nodes[ref]), t.get("name", "")])
    foot, rails = decks.footbridge(terrain)
    metro = []
    for ref, t in osm.node_tags.items():
        if t.get("railway") == "station" or (t.get("railway") == "subway_entrance"):
            metro.append([t.get("railway"), *local(*osm.nodes[ref]), t.get("name", "")])
    save("terrain.bin", np.round(terrain.h * 100).astype("<u2").tobytes())
    save("classes.bin", raster.tobytes())
    save("trees.bin", np.column_stack([np.round((te - OX) * 10), np.round((OZ - tn) * 10), species * 1000 + np.round(tr * 10)]).astype("<i2").tobytes())
    save("cars.bin", cars.tobytes())
    save("world.bin", {
        "origin": [OX, OZ], "west": E0 - OX, "north": OZ - N1, "size": [E1 - E0, N1 - N0], "cell": terrain.CELL, "sector": gd.SECTOR,
        "fences": fences, "extras": extras + courts.furniture(osm, playable) + street.closures(road, playable, edges, nodes) + street.links(osm, fallen, playable), **details.extras(terrain), "landmarks": special, "decks": decks.build(osm, road, terrain) + foot, "rails": rails, "pylons": [p for p in pylons if len(p) > 2], "playable": [local(*p) for p in PLAYABLE], "nodes": nodes, "edges": edges, "props": props, "metro": metro,
        "signs": signs(osm, overture_places(), items, playable), "sectors": sectors,
        # zonas con nombre propio: las dice el rótulo de la calle y salen en el mapa
        "places": [[t["name"], *local(*g.representative_point().coords[0]), [v for p in (g.buffer(25) if "building" in t else g).simplify(3).exterior.coords[:-1] for v in local(*p)], "#7fa653" if t.get("leisure") else "#bdb7aa"]
                   for g, t in osm.areas(lambda t: "name" in t and (t.get("leisure") == "golf_course" or t.get("landuse") == "industrial" or t.get("building") == "ruins")) if playable.contains(g.representative_point()) and playable.intersection(g).area > g.area / 2],
        "parks": [[t["name"], *local(*g.centroid.coords[0])] for g, t in osm.areas(lambda t: "name" in t and (t.get("leisure") == "park" or t.get("place") == "square"))],
    })
    inside = [b for b in items if playable.contains(b["geom"].representative_point())]
    area = sum(b["geom"].area for b in inside)
    est = sum(b["geom"].area for b in inside if b["est"])
    report = {
        "edificios_fuente": len(items), "edificios_en_limite": len(inside), "piezas": len(pieces),
        "alturas_estimadas": sum(b["est"] for b in inside), "superficie_con_altura_estimada_pct": round(100 * est / area, 1),
        "vias": len(road), "piscinas_ortofoto": len(private), "km_vias": round(sum(r["line"].length for r in road) / 1000, 1), "tramos_grafo": len(edges),
        "arboles": len(te), "plazas": len(slots), "coches_aparcados": len(cars), "km_bateria": round(sum(b[3] - b[2] for b in bands) / 1000, 1), "triangulos_suelo": sum(s[2] for s in sectors),
        "relieve_m": [float(terrain.h.min()), float(terrain.h.max())], "pasajes": len(passages),
        "MB": round(sum(f.stat().st_size for f in OUT.iterdir()) / 1e6, 2),
    }
    print(json.dumps({k: v for k, v in report.items() if v is not None}, indent=1, ensure_ascii=False))


if __name__ == "__main__":
    main()
