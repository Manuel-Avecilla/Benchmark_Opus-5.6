"""Parámetros compartidos por la tubería de datos."""
from pathlib import Path
from pyproj import Transformer
from shapely.geometry import Polygon

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "datos"            # descargas, no se versionan
OUT = ROOT / "public" / "world"  # lo que consume el juego

# Rectángulo de trabajo en ETRS89 / UTM 30N (metros)
E0, N0, E1, N1 = 239000, 4134000, 242400, 4138800
# Recortes de OSM: el núcleo en 3 x 4 y, aparte, las franjas del golf y del canal
CUTS = [("", 3, 4, (239000, 4134000, 242000, 4138400)), ("n", 3, 1, (239000, 4138400, 242400, 4138800)), ("e", 1, 3, (242000, 4134000, 242400, 4138400))]
# Origen local del juego: x = E - OX, z = OZ - N (z crece hacia el sur)
OX, OZ = 240300, 4136400

OVERTURE = "2026-12-16.0"
ORTHO_RES = 0.5  # metros por píxel

to_utm = Transformer.from_crs(4326, 25830, always_xy=True)
to_geo = Transformer.from_crs(25830, 4326, always_xy=True)


def geo_bbox(rect=(E0, N0, E1, N1)):
    """Rectángulo en grados: oeste, sur, este, norte."""
    xs, ys = zip(*[to_geo.transform(e, n) for e in rect[::2] for n in rect[1::2]])
    return min(xs), min(ys), max(xs), max(ys)

# Límite jugable, en metros locales (x al este, z al sur), trazado sobre la ortofoto PNOA. Fuera de él solo hay paisaje.
# Al norte sigue la orilla del canal del Bajo Guadalquivir; lo demás va por campo abierto, apartado de las calles.
# Quedan fuera la UPO y Entrenúcleos.
EDGE = [
    # orilla sur del canal, de oeste a este
    (-1108, -760), (-951, -1018), (-896, -1072), (-762, -1175), (-660, -1233), (-469, -1334), (-309, -1418), (-275, -1435), (-221, -1466), (-191, -1498), (-159, -1553),
    (-97, -1675), (-88, -1691), (-70, -1727), (-50, -1754), (-29, -1776), (228, -1924), (496, -2076), (542, -2086), (788, -2128), (836, -2141), (905, -2182),
    # campo de golf y Residencial Sevilla-Golf
    (1010, -2150), (1180, -2075), (1390, -1985), (1520, -1955), (1650, -1895), (1775, -1770), (1800, -1620), (1805, -1470), (1720, -1360), (1590, -1235), (1555, -1130), (1530, -1010),
    # campo al este de la A-376, siguiendo el camino
    (1400, -850), (1215, -680), (1050, -565), (925, -470), (840, -330), (790, -170), (785, -40), (850, 70), (960, 120), (1100, 145), (1180, 250), (1225, 400), (1165, 530),
    # borde del olivar
    (1120, 650), (1090, 800), (1010, 960), (985, 1100), (1040, 1220), (1150, 1310), (1240, 1420), (1255, 1600), (1235, 1770),
    # sur
    (1130, 1850), (850, 1865), (520, 1838), (430, 1812), (330, 1835), (250, 1912), (150, 2010), (60, 2060), (-80, 2078), (-280, 2076), (-420, 1960), (-560, 1915), (-740, 1950), (-880, 2005), (-1010, 2035), (-1105, 2010), (-1135, 1900),
    # oeste
    (-1125, 1720), (-1165, 1530), (-1225, 1380), (-1215, 1220), (-1110, 1130), (-1000, 1010), (-870, 905), (-700, 820), (-610, 700), (-630, 520), (-690, 330), (-745, 190), (-825, 60),
    (-845, -200), (-870, -450), (-905, -580), (-1040, -655),
]


def rounded(points, radius=70):
    """El contorno sin esquinas: se abre y se cierra con un círculo, así que las rectas no se mueven."""
    shape = Polygon([(x + OX, OZ - z) for x, z in points])
    shape = shape.buffer(-radius).buffer(2 * radius).buffer(-radius).simplify(0.4)
    return [(round(e, 1), round(n, 1)) for e, n in shape.exterior.coords[:-1]]


PLAYABLE = rounded(EDGE)
