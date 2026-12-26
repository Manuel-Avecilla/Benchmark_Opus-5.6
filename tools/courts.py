"""Pistas deportivas: las que OSM no trae (tools/details.json, sobre la ortofoto), sus líneas, porterías y canastas."""
import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon

import details
from config import OX, OZ

LINE = 0.09


def missing():
    """Pistas con forma de área de OSM, para que el resto de la tubería las trate igual."""
    return [(Polygon(details.utm(p["r"])), {"leisure": "pitch", "sport": p["sport"], "color": p.get("c"), "open": p.get("open"), "fenced": p.get("fenced"), "id": "ortofoto"}) for p in details.DATA["pitches"]]


def plain(geom, tags):
    """Marco de la pista: centro, eje largo, eje corto y medidas. Nada si no es un rectángulo."""
    box = shapely.minimum_rotated_rectangle(geom)
    if geom.area / box.area < 0.82:
        return None
    c = shapely.get_coordinates(box)[:4]
    a, b = c[1] - c[0], c[2] - c[1]
    if np.hypot(*a) < np.hypot(*b):
        a, b = b, a
    la, lb = np.hypot(*a), np.hypot(*b)
    return c.mean(0), a / la, b / lb, la, lb


def layout(geom, tags):
    """Líneas en metros de pista, porterías y canastas. Cada juego, con su trazado reglamentario encajado en lo que hay."""
    f = plain(geom, tags)
    if not f:
        return [], []
    o, u, v, la, lb = f
    at = lambda x, y: o + u * x + v * y
    lines, props = [], []

    def path(*pts):
        lines.append(LineString([at(*p) for p in pts]))

    def rect(x0, y0, x1, y1):
        path((x0, y0), (x1, y0), (x1, y1), (x0, y1), (x0, y0))

    def arc(x, y, r, a0=0, a1=360):
        t = np.radians(np.linspace(a0, a1, max(5, int(abs(a1 - a0) / 24))))
        path(*zip(x + r * np.cos(t), y + r * np.sin(t)))

    face = np.arctan2(u[1], u[0])

    def tennis(x, y, flip=False):
        """Pista de 23,77 × 10,97 centrada en (x, y); `flip` si va a lo ancho."""
        t = (lambda p, q: (x + q, y + p)) if flip else (lambda p, q: (x + p, y + q))
        for a, b in (((-11.88, -5.48), (11.88, 5.48)),):
            path(t(a[0], a[1]), t(b[0], a[1]), t(b[0], b[1]), t(a[0], b[1]), t(a[0], a[1]))
        for q in (-4.11, 4.11):
            path(t(-11.88, q), t(11.88, q))
        for p in (-6.4, 6.4):
            path(t(p, -4.11), t(p, 4.11))
        path(t(-6.4, 0), t(6.4, 0))
        props.append(["red", *at(x, y), face + (0 if flip else np.pi / 2)])

    sport = (tags.get("sport") or "").split(";")[0]
    if sport in ("none", "swimming", "skateboard", "fitness"):
        return [], []
    if sport == "tennis" or sport == "badminton":
        if la > 27 and lb > 25:  # varias en paralelo, a lo ancho
            n = max(1, round(la / 17.5))
            for k in range(n):
                tennis((k + 0.5 - n / 2) * la / n, 0, True)
        elif la > 24.5 and lb > 11.5:
            tennis(0, 0)
        elif la > 14:  # minitenis o pádel
            rect(-la / 2 + 1, -lb / 2 + 1, la / 2 - 1, lb / 2 - 1)
            props.append(["red", *at(0, 0), face + np.pi / 2])
    elif sport == "padel":
        n = max(1, round(la / 11)) if lb > 17 else 1
        for k in range(n):
            x = (k + 0.5 - n / 2) * la / n if n > 1 else 0
            if n > 1 or lb > 17:
                rect(x - 4.9, -9.8, x + 4.9, 9.8)
                path((x - 4.9, -6.95), (x + 4.9, -6.95)), path((x - 4.9, 6.95), (x + 4.9, 6.95)), path((x, -6.95), (x, 6.95))
                props.append(["red", *at(x, 0), face])
            else:
                rect(-la / 2 + .3, -lb / 2 + .3, la / 2 - .3, lb / 2 - .3)
                path((-6.95, -lb / 2), (-6.95, lb / 2)), path((6.95, -lb / 2), (6.95, lb / 2)), path((-6.95, 0), (6.95, 0))
                props.append(["red", *at(0, 0), face + np.pi / 2])
    elif la > 11 and lb > 7:
        # fútbol, sala, baloncesto o patio de colegio sin especificar
        big, m = la > 55, min(1.2, lb * 0.06)
        a, b = la / 2 - m, lb / 2 - m
        rect(-a, -b, a, b)
        path((0, -b), (0, b))
        arc(0, 0, min(9.15 if big else 3, b * 0.3))
        basket, goals = sport == "basketball", sport in ("soccer", "futsal", "handball", "") and lb > 10
        for s in (-1, 1):
            if basket:
                w, d = min(2.45, b * 0.33), min(5.8, a * 0.42)
                path((s * a, -w), (s * (a - d), -w), (s * (a - d), w), (s * a, w))
                arc(s * (a - 1.6), 0, min(6.75, b * 0.9), *((90, 270) if s > 0 else (-90, 90)))
            elif big:
                for w, d in ((20.15, 16.5), (9.16, 5.5)):
                    w = min(w, b * 0.62 if d > 6 else b * 0.3)
                    path((s * a, -w), (s * (a - d), -w), (s * (a - d), w), (s * a, w))
            else:
                r = min(6, b * 0.62, a * 0.5)
                arc(s * a, 0, r, *((90, 270) if s > 0 else (-90, 90)))
            turn = face - np.pi / 2 if s > 0 else face + np.pi / 2
            if goals:
                props.append(["porteria" if big else "porteria_sala", *at(s * (a + 0.1), 0), turn])
            if basket or not sport:
                props.append(["canasta", *at(s * (a + (0.2 if basket else 0.75)), 0), turn])
    return lines, props


def draw(osm):
    """(líneas, porterías) de todas las pistas."""
    lines, props = [], []
    for geom, tags in osm.areas(lambda t: t.get("leisure") == "pitch"):
        a, b = layout(geom, tags)
        lines += a
        props += b
    return lines, props


def paint(osm):
    inner = []
    geoms = [(g, t) for g, t in osm.areas(lambda t: t.get("leisure") == "pitch")]
    tree = shapely.STRtree([g for g, _ in geoms])
    for fix in details.DATA["pitch_colors"]:
        if "inner" in fix:  # la zona de juego, de otro color que el marco
            f = plain(*geoms[int(tree.nearest(Point(details.utm([fix["at"]])[0])))])
            o, u, v, la, lb = f
            n = max(1, round(la / 17.5)) if la > 27 and lb > 25 else 1  # las mismas pistas que en `layout`
            wide, deep = (6.2, 12.6) if n > 1 else (12.6, 6.2)
            for k in range(n):
                c = o + u * ((k + 0.5 - n / 2) * la / n)
                area = Polygon([c + u * a + v * b for a, b in ((-wide, -deep), (wide, -deep), (wide, deep), (-wide, deep))])
                inner += [(q, tuple(fix["inner"]), 0.127) for q in details.drape(area)]
    return inner + [(q, (236, 236, 230), 0.135) for g in draw(osm)[0] for q in details.ribbon(shapely.segmentize(g, 8), LINE * 1.3)]


def furniture(osm, playable):
    return [[k, round((e - OX) * 10), round((OZ - n) * 10), round(float(a), 2)] for k, e, n, a in draw(osm)[1] if playable.contains(Point(e, n))]
