"""Acceso a la ortofoto PNOA como un único mosaico en UTM."""
import numpy as np
from PIL import Image

from config import E0, E1, N0, N1, ORTHO_RES, RAW


def load():
    """Mosaico RGB (fila 0 = norte)."""
    h, w = int((N1 - N0) / ORTHO_RES), int((E1 - E0) / ORTHO_RES)
    out = np.zeros((h, w, 3), np.uint8)
    for path in (RAW / "orto").glob("*.jpg"):
        x, y = map(int, path.stem.split("_"))
        tile = np.asarray(Image.open(path).convert("RGB"))
        c = int((x - E0) / ORTHO_RES)
        r = int((N1 - y - 1000) / ORTHO_RES)
        cut = max(0, -r)
        spot = out[r + cut:r + len(tile), c:c + tile.shape[1]]
        spot[:] = tile[cut:cut + spot.shape[0], :spot.shape[1]]
    return out


def pixel(e, n):
    """Coordenadas UTM a (fila, columna)."""
    return ((N1 - np.asarray(n)) / ORTHO_RES).astype(int), ((np.asarray(e) - E0) / ORTHO_RES).astype(int)
