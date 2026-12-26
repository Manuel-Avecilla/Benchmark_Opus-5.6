"""Lectura de las fuentes descargadas, ya en coordenadas UTM."""
import json
import xml.etree.ElementTree as ET

import numpy as np
import pyarrow.parquet as pq
import shapely
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates
from shapely.geometry import LineString, Polygon

from config import E0, E1, N0, N1, OX, OZ, RAW, ROOT, to_utm


def to_metric(geom):
    return shapely.transform(geom, lambda a: np.column_stack(to_utm.transform(a[:, 0], a[:, 1])))


class Osm:
    """Nodos y vías de OpenStreetMap de todos los recortes, sin duplicados."""

    def __init__(self):
        self.nodes, self.node_tags, self.ways, self.drawn = {}, {}, {}, []
        for path in sorted((RAW / "osm").glob("*.xml")):
            root = ET.parse(path).getroot()
            for n in root.iter("node"):
                self.nodes[n.get("id")] = to_utm.transform(float(n.get("lon")), float(n.get("lat")))
                tags = {t.get("k"): t.get("v") for t in n.iter("tag")}
                if tags:
                    self.node_tags[n.get("id")] = tags
            for w in root.iter("way"):
                self.ways[w.get("id")] = ([d.get("ref") for d in w.iter("nd")],
                                          {t.get("k"): t.get("v") for t in w.iter("tag")})
        extra = json.loads((ROOT / "tools" / "details.json").read_text())
        for (x, z), (to_x, to_z) in extra["nudges"]:
            near = [k for k, (e, n) in self.nodes.items() if abs(e - OX - x) < 0.3 and abs(OZ - n - z) < 0.3]
            if len(near) != 1:
                raise SystemExit(f"nudo sin identificar en {x}, {z}")
            self.nodes[near[0]] = (to_x + OX, OZ - to_z)
        for way, tags in extra["retag"].items():
            self.ways[way][1].update(tags)
        for _, tags in self.ways.values():
            if tags.get("golf") == "path":
                tags["highway"] = "track"  # caminos de tierra rojiza por los que van los carritos
        for i, (x, z) in enumerate(extra["crossings"]):
            self.nodes[f"paso{i}"], self.node_tags[f"paso{i}"] = (x + OX, OZ - z), {"highway": "crossing"}

    def line(self, refs):
        pts = [self.nodes[r] for r in refs if r in self.nodes]
        return LineString(pts) if len(pts) > 1 else None

    def areas(self, test):
        """Polígonos cerrados cuyas etiquetas cumplen `test`, más los leídos en la ortofoto (`drawn`)."""
        out = []
        for refs, tags in self.ways.values():
            if len(refs) > 3 and refs[0] == refs[-1] and test(tags):
                out.append((shapely.make_valid(Polygon([self.nodes[r] for r in refs])), tags))
        return out + [(g, t) for g, t in self.drawn if test(t)]


def overture_buildings():
    out = []
    for r in pq.read_table(RAW / "overture" / "building.parquet").to_pylist():
        geom = to_metric(shapely.from_wkb(r["geometry"]))
        for k, poly in enumerate(getattr(geom, "geoms", [geom])):
            c = poly.centroid
            if poly.area < 6 or not (E0 < c.x < E1 and N0 < c.y < N1):
                continue
            out.append({"id": f"{r['id']}#{k}" if k else r["id"], "geom": poly, "floors": r["num_floors"],
                        "height": r["height"], "cls": r["class"], "name": (r["names"] or {}).get("primary"),
                        "source": r["sources"][0]["dataset"]})
    return out


def overture_places():
    out = []
    for r in pq.read_table(RAW / "overture" / "place.parquet").to_pylist():
        p = to_metric(shapely.from_wkb(r["geometry"]))
        out.append({"name": (r["names"] or {}).get("primary"), "x": p.x, "y": p.y,
                    "conf": r["confidence"] or 0, "cat": r["basic_category"] or ""})
    return out


class Terrain:
    """Relieve del MDT de 5 m. El servicio entrega metros enteros: se suaviza para quitar los escalones."""

    def __init__(self):
        raw = np.asarray(Image.open(RAW / "ign" / "mdt5.tif")).astype(float)
        self.grid = gaussian_filter(raw, 3)
        self.west, self.north, self.res = E0 - 100, N1 + 100, 5.0

    def smooth(self, e, n):
        col = (np.asarray(e, float) - self.west) / self.res - 0.5
        row = (self.north - np.asarray(n, float)) / self.res - 0.5
        return map_coordinates(self.grid, [np.atleast_1d(row), np.atleast_1d(col)], order=1, mode="nearest")


class Mesh10:
    """Malla de 10 m que ve el juego. La altura se interpola igual aquí que en el navegador."""
    CELL = 10

    def __init__(self, terrain):
        self.nx, self.ny = (E1 - E0) // self.CELL + 1, (N1 - N0) // self.CELL + 1
        e, n = np.meshgrid(E0 + np.arange(self.nx) * self.CELL, N1 - np.arange(self.ny) * self.CELL)
        self.h = np.round(terrain.smooth(e.ravel(), n.ravel()).reshape(self.ny, self.nx) * 100) / 100

    def level(self, area, top):
        """Rebaja a `top` los nudos que caen dentro."""
        e, n = np.meshgrid(E0 + np.arange(self.nx) * self.CELL, N1 - np.arange(self.ny) * self.CELL)
        self.h = np.where(shapely.contains_xy(area, e, n), np.minimum(self.h, top), self.h)

    def height(self, e, n):
        u = np.clip((np.asarray(e, float) - E0) / self.CELL, 0, self.nx - 1.0001)
        v = np.clip((N1 - np.asarray(n, float)) / self.CELL, 0, self.ny - 1.0001)
        i, j = u.astype(int), v.astype(int)
        fu, fv = u - i, v - j
        a, b, c, d = self.h[j, i], self.h[j, i + 1], self.h[j + 1, i], self.h[j + 1, i + 1]
        # la celda se divide por la diagonal noreste-suroeste (b-c)
        return np.where(fu + fv <= 1, a + (b - a) * fu + (c - a) * fv, d + (c - d) * (1 - fu) + (b - d) * (1 - fv))


def overrides():
    """Correcciones manuales por identificador; sobreviven a regenerar el mapa."""
    path = ROOT / "tools" / "overrides.json"
    return json.loads(path.read_text()) if path.exists() else {}
