"""Descarga las fuentes abiertas a datos/. Lo ya descargado no se repite."""
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import pyarrow.compute as pc
import pyarrow.dataset as ds
import pyarrow.fs as fs
import pyarrow.parquet as pq

from config import CUTS, E0, E1, N0, N1, ORTHO_RES, OVERTURE, RAW, geo_bbox

UA = {"User-Agent": "map-research/1.0"}


def get(url, path):
    if path.exists():
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    data = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=90).read()
    path.write_bytes(data)
    print(path.relative_to(RAW), len(data))


def overture(theme, kind):
    path = RAW / "overture" / f"{kind}.parquet"
    if path.exists():
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    w, s, e, n = geo_bbox()
    s3 = fs.S3FileSystem(anonymous=True, region="us-west-2")
    hit = ((pc.field("bbox", "xmin") < e) & (pc.field("bbox", "xmax") > w)
           & (pc.field("bbox", "ymin") < n) & (pc.field("bbox", "ymax") > s))
    root = f"overturemaps-us-west-2/release/{OVERTURE}/theme={theme}/type={kind}/"
    table = ds.dataset(root, filesystem=s3, format="parquet").to_table(filter=hit)
    pq.write_table(table, path)
    print(kind, table.num_rows)


def main():
    jobs = []
    for name, nx, ny, rect in CUTS:
        w, s, e, n = geo_bbox(rect)
        for i in range(nx):
            for j in range(ny):
                b = (w + (e - w) * i / nx, s + (n - s) * j / ny, w + (e - w) * (i + 1) / nx, s + (n - s) * (j + 1) / ny)
                jobs.append((get, "https://www.openstreetmap.org/api/0.6/map?bbox=" + ",".join(f"{v:.6f}" for v in b),
                             RAW / "osm" / f"{name}{i}_{j}.xml"))
    # margen de 100 m para poder suavizar y muestrear los bordes
    jobs.append((get, "https://servicios.idee.es/wcs-inspire/mdt?service=WCS&version=2.0.1&request=GetCoverage"
                 f"&coverageId=Elevacion25830_5&subset=x({E0-100},{E1+100})&subset=y({N0-100},{N1+100})&format=image/tiff",
                 RAW / "ign" / "mdt5.tif"))
    step = 1000
    for x in range(E0, E1, step):
        for y in range(N0, N1, step):
            px = int(step / ORTHO_RES)
            jobs.append((get, "https://www.ign.es/wms-inspire/pnoa-ma?service=WMS&version=1.3.0&request=GetMap"
                         f"&layers=OI.OrthoimageCoverage&styles=&crs=EPSG:25830&bbox={x},{y},{x+step},{y+step}"
                         f"&width={px}&height={px}&format=image/jpeg", RAW / "orto" / f"{x}_{y}.jpg"))
    for theme, kind in (("buildings", "building"), ("base", "land_use"), ("places", "place")):
        jobs.append((overture, theme, kind))
    with ThreadPoolExecutor(4) as pool:
        for f in [pool.submit(j[0], *j[1:]) for j in jobs]:
            f.result()


if __name__ == "__main__":
    main()
