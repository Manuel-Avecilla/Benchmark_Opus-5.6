"""Parámetros compartidos por la tubería de datos."""
from pathlib import Path
from pyproj import Transformer

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "datos"            # descargas, no se versionan
OUT = ROOT / "public" / "world"  # lo que consume el juego

# Rectángulo de trabajo en ETRS89 / UTM 30N (metros)
E0, N0, E1, N1 = 239000, 4134000, 242000, 4138400
# Origen local del juego: x = E - OX, z = OZ - N (z crece hacia el sur)
OX, OZ = 240300, 4136400

OVERTURE = "2026-12-16.0"
ORTHO_RES = 0.5  # metros por píxel

to_utm = Transformer.from_crs(4326, 25830, always_xy=True)
to_geo = Transformer.from_crs(25830, 4326, always_xy=True)


def geo_bbox(margin=0):
    """Rectángulo de trabajo en grados: oeste, sur, este, norte."""
    xs, ys = zip(*[to_geo.transform(e, n) for e in (E0 - margin, E1 + margin) for n in (N0 - margin, N1 + margin)])
    return min(xs), min(ys), max(xs), max(ys)

# Límite jugable (UTM), trazado sobre la ortofoto PNOA. Fuera de él solo hay paisaje.
# Excluye el polígono Fuentequintillo (salvo el supermercado de la esquina con la calle Numa), la UPO, el campo de golf y Entrenúcleos.
PLAYABLE = [
    (239700, 4137600), (239880, 4137700), (239990, 4137770), (240660, 4138200), (240880, 4138290),
    (241140, 4137690), (241180, 4137620), (241260, 4137430), (241420, 4137480), (241560, 4137660),
    (241760, 4137500), (241740, 4137420), (241470, 4137130), (241140, 4136870), (241010, 4136430),
    (241180, 4136240), (241420, 4136250), (241450, 4135990), (241310, 4135900), (241340, 4135740),
    (241250, 4135420), (241210, 4135300), (241320, 4135120), (241490, 4134980), (241500, 4134640),
    (241430, 4134590), (240780, 4134620), (240700, 4134680), (240400, 4134430), (240220, 4134330),
    (240030, 4134370), (239900, 4134560), (239560, 4134540), (239400, 4134480), (239240, 4134480),
    (239230, 4134680), (239150, 4135060), (239240, 4135170), (239520, 4135390), (239840, 4135610),
    (239840, 4135800), (239720, 4136050), (239630, 4136330), (239560, 4136300), (239530, 4136700),
    (239490, 4137010), (239598, 4137040), (239602, 4137084), (239671, 4137066), (239676, 4137094), (239692, 4137092), (239770, 4137060), (239790, 4137330), (239740, 4137500),
]
