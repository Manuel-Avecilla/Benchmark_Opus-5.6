#!/usr/bin/env python3
"""Genera todos los modelos propios del juego. Uso: python3 tools/modelado/modelos.py [filtro]

Estilo: juguete blando. Pocas piezas, gordas, de color liso y con los cantos muy redondos; si un
detalle no se distingue a cinco metros en la pantalla de un móvil, sobra.
"""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import Part, save

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../game/assets/models/propios')
os.makedirs(OUT, exist_ok=True)

WOOD, WOOD_D, WOOD_L = '#c0814a', '#8a5a34', '#e8b878'
STEEL, STEEL_D, DARK = '#bcc6d2', '#7d8998', '#454d5c'
RED, YEL, GRN, BLU, ORA = '#e85d4a', '#f7bd3e', '#5bb064', '#4f93dd', '#f28a3c'
CREAM, GLASS, RUB, STONE = '#f7ecd8', '#a9dff0', '#3a3f4b', '#a8adb6'
HOLE = '#2a2e38'
MODELS = {}


def model(fn):
    MODELS[fn.__name__] = fn
    return fn


# ---------------------------------------------------------------- herramientas
# Origen en la empuñadura, mango hacia +Y, filo hacia -Z.
def _axe(handle, head, edge, L, hw, hh, double=False):
    p = Part('tool')
    p.cyl((0, L * .30, 0), .042, L * 1.06, handle, n=12, bevel=.03)
    y = L * .72
    p.box((0, y, .01), (.13, hh * .9, .19), head, .045)
    def blade(s):
        p.prism([(s * .05, y - hh * .38), (s * .05, y + hh * .38), (s * hw * .82, y + hh * .68), (s * hw * .82, y - hh * .68)], .085, head, bevel=.03)
        p.prism([(s * hw * .74, y - hh * .68), (s * hw * .74, y + hh * .68), (s * (hw + .03), y + hh * .42), (s * (hw + .03), y - hh * .42)], .06, edge, bevel=.025)
    blade(-1)
    if double:
        blade(1)
    return [p]


@model
def hacha_vieja(): return _axe('#a07a52', '#9a8072', '#c4bcb0', .82, .20, .17)
@model
def hacha_acero(): return _axe('#d99a56', RED, '#eef3f7', .92, .25, .21)
@model
def hacha_forestal(): return _axe('#4d566a', YEL, '#f4f8fb', 1.05, .28, .27, True)


def _saw(body, L, big=False):
    p, k = Part('tool'), 1.22 if big else 1.0
    p.box((0, .03, .02), (.25 * k, .27 * k, .42 * k), body, .10)
    p.box((0, .19 * k, -.10), (.30 * k, .075, .075), DARK, .035)              # asa delantera
    p.box((0, .08, .32 * k), (.09, .26, .09), DARK, .04)                      # empuñadura
    p.box((0, .19, .24 * k), (.09, .08, .22), DARK, .04)
    p.box((0, .0, -.16 * k - L / 2), (.06, .16 * k, L), DARK, .028)           # espada
    p.box((0, .0, -.14 * k - L / 2), (.075, .085 * k, L * .92), STEEL, .03)
    return [p]


@model
def motosierra(): return _saw(ORA, .62)
@model
def motosierra_pro(): return _saw('#38a77d', .98, True)


# ---------------------------------------------------------------- gorros
# Origen en el cuello del muñeco: la cabeza va de y=.0 a y=.52, con radio .25.
@model
def gorro():
    p = Part('hat')
    p.ball((0, .27, .01), (.305, .285, .305), RED, 3)
    p.cyl((0, .27, .01), .325, .13, CREAM, n=24, bevel=.06)
    p.ball((0, .57, .01), .09, CREAM, 2)
    return [p]


@model
def gorra():
    p = Part('hat')
    p.ball((0, .27, 0), (.305, .275, .305), GRN, 3)
    p.cyl((0, .27, -.20), .23, .055, '#3d8048', n=24, bevel=.025)
    return [p]


@model
def casco():
    p = Part('hat')
    p.ball((0, .26, 0), (.325, .30, .34), YEL, 3)
    p.cyl((0, .27, -.02), .385, .06, YEL, n=28, bevel=.028)
    p.box((0, .49, 0), (.11, .12, .50), '#ffc94f', .055)
    return [p]


# ---------------------------------------------------------------- vehículos
def _wheel(name, pos, r, w, hub):
    p, s = Part(name, pos), math.copysign(1, pos[0])
    p.cyl(pos, r, w, RUB, 'x', n=20, bevel=.09)
    p.cyl((pos[0] + s * w * .42, pos[1], pos[2]), r * .5, w * .26, hub, 'x', n=14, bevel=.03)
    return p


def _wall(b, x, z0, z1, y0, y1, t, color, n=1):
    """Paredes de la caja: laterales (±x) y portón (z1), de una o varias tablas gordas."""
    h = (y1 - y0) / n
    for i in range(n):
        y, hh = y0 + h * (i + .5), h - (.05 if n > 1 else 0)
        for s in (-1, 1):
            b.box((s * x, y, (z0 + z1) / 2), (t, hh, z1 - z0), color, t * .42)
        b.box((0, y, z1 - t / 2), (x * 2, hh, t), color, t * .42)


@model
def camioneta():
    b, C, C2 = Part('body'), RED, '#cc4a39'
    b.box((0, .60, 0), (1.55, .30, 4.45), DARK, .10)
    b.box((0, .86, -1.50), (1.92, .60, 1.60), C, .22, top=(.95, .97))         # capó
    b.box((0, .82, -.42), (1.94, .62, 1.20), C, .16)                          # cabina
    b.box((0, 1.38, -.44), (1.78, .82, 1.22), GLASS, .20, top=(.88, .78))
    b.box((0, 1.79, -.42), (1.66, .20, 1.04), C, .09)
    b.box((0, .75, 1.27), (1.80, .12, 2.42), '#6b7280', .03)                  # suelo, cara superior y=.81
    b.box((0, 1.10, .10), (1.86, .72, .14), C2, .06)
    _wall(b, .93, .10, 2.48, .80, 1.49, .14, C)                               # caja cerrada
    b.box((0, .60, -2.27), (1.86, .28, .26), STEEL, .11)
    b.box((0, .58, 2.46), (1.74, .22, .18), STEEL, .08)
    for sx in (-1, 1):
        b.ball((sx * .66, .92, -2.27), (.17, .17, .08), '#fff3c4')
        b.ball((sx * .74, .98, 2.49), (.10, .10, .05), '#ffb3a6', 1)
        for z in (-1.38, 1.38):
            b.box((sx * .90, .66, z), (.24, .36, 1.06), C2, .11)
    b.box((0, .44, 2.52), (.16, .12, .50), DARK, .05)                         # enganche
    b.ball((0, .52, 2.75), .09, STEEL, 1)
    return [b] + [_wheel(f'wheel_{n}', (sx * .84, .40, z), .40, .30, CREAM)
                  for n, sx, z in (('fl', -1, -1.38), ('fr', 1, -1.38), ('rl', -1, 1.38), ('rr', 1, 1.38))]


def _bed(b, z0, z1, color, stakes):
    """Plataforma cerrada con montantes gordos; cara superior del suelo en y=1.12."""
    L, c = z1 - z0, (z0 + z1) / 2
    b.box((0, 1.03, c), (2.46, .18, L), '#6b7280', .06)
    b.box((0, 1.64, z0 + .07), (2.44, 1.12, .16), color, .07)
    _wall(b, 1.17, z0 + .1, z1 - .01, 1.12, 2.10, .12, WOOD, 2)
    for sx in (-1, 1):
        for i in range(stakes):
            b.box((sx * 1.18, 1.62, z0 + .7 + i * (L - 1.2) / (stakes - 1)), (.16, 1.10, .20), color, .07)
        b.box((sx * 1.16, 1.62, z1 - .06), (.20, 1.12, .20), color, .08)
        b.ball((sx * .95, .98, z1), (.13, .09, .06), RED, 1)


def _truck(color, z0, z1, crane):
    b = Part('body')
    b.box((0, .76, (z0 + z1) / 2), (1.15, .32, z1 - z0 - .2), DARK, .10)
    cz = z0 + .95
    b.box((0, 1.22, cz), (2.34, 1.02, 1.88), color, .26)
    b.box((0, 2.04, cz + .04), (2.18, 1.04, 1.68), GLASS, .24, top=(.93, .86))
    b.box((0, 2.57, cz + .06), (2.12, .26, 1.52), color, .12)
    b.box((0, 1.10, z0 + .02), (1.15, .40, .16), DARK, .07)
    b.box((0, .66, z0 + .02), (2.34, .36, .32), STEEL, .14)
    for sx in (-1, 1):
        b.ball((sx * .86, 1.10, z0 + .02), (.20, .20, .09), '#fff3c4')
    b.cyl((.92, 2.30, cz + 1.12), .10, 1.6, STEEL, n=12, bevel=.03)
    bz0 = z0 + (3.55 if crane else 2.2)
    _bed(b, bz0, z1, color, 3 if z1 - bz0 < 6 else 4)
    b.box((0, .66, z1 + .10), (.24, .16, .40), DARK, .06)                     # enganche
    b.ball((0, .74, z1 + .25), .10, STEEL, 1)
    parts = [b]
    for n, z in (('f', z0 + 1.15), ('m', z1 - 2.35), ('r', z1 - 1.15)):
        for s, sx in (('l', -1), ('r', 1)):
            parts.append(_wheel(f'wheel_{n}{s}', (sx * .98, .50, z), .50, .38, YEL))
    if crane:
        pz = z0 + 2.75
        b.cyl((0, 1.25, pz), .46, .7, DARK, n=18, bevel=.12)
        c = Part('crane', (0, 1.6, pz))
        c.cyl((0, 2.1, pz), .28, 1.2, YEL, n=14, bevel=.08)
        c.box((0, 2.74, pz), (.60, .54, .70), YEL, .18)
        c.box((0, 3.32, pz + 1.55), (.36, .40, 3.7), YEL, .13, rot=(-20, 0, 0))
        c.box((0, 3.93, pz + 3.25), (.26, .38, .32), DARK, .10)
        parts.append(c)
    return parts


@model
def camion(): return _truck(BLU, -4.0, 4.1, False)
@model
def camion_grua(): return _truck('#48a877', -5.0, 5.6, True)


def _tongue(b, y, z0, z1, w):
    """Lanza en V desde la caja (z1, semiancho w) hasta el cabezal (z0)."""
    L, a = math.hypot(z1 - z0, w), math.degrees(math.atan2(w, z1 - z0))
    for s in (-1, 1):
        b.box((s * w / 2, y, (z0 + z1) / 2), (.13, .14, L), DARK, .05, rot=(0, s * a, 0))
    b.box((0, y + .03, z0 + .06), (.24, .20, .38), STEEL, .08)


def _leg(y, z):
    g = Part('leg')
    g.cyl((0, y / 2 + .02, z), .06, y, STEEL, n=10)
    g.cyl((0, .05, z), .16, .09, DARK, n=12, bevel=.03)
    return g


@model
def remolque_ligero():
    b, C = Part('body'), YEL
    b.box((0, .60, .35), (1.5, .16, 2.6), DARK, .06)
    b.box((0, .69, .35), (1.72, .10, 2.7), '#6b7280', .03)                    # suelo, cara superior y=.74
    b.box((0, 1.05, -.95), (1.76, .66, .12), C, .05)
    _wall(b, .84, -1.0, 1.72, .72, 1.38, .12, C)
    for s in (-1, 1):
        b.box((s * .97, .84, .50), (.26, .14, 1.0), DARK, .06)                # guardabarros
        b.ball((s * .66, .90, 1.72), (.10, .08, .05), RED, 1)
    _tongue(b, .50, -2.22, -.95, .55)
    return [b, _leg(.46, -1.75)] + [_wheel(f'wheel_{n}', (s * .97, .34, .50), .34, .22, CREAM) for n, s in (('l', -1), ('r', 1))]


def _logtrailer(color, z0, z1, axles, tongue, stakes):
    b = Part('body')
    b.box((0, .80, (z0 + z1) / 2), (1.05, .28, z1 - z0 - .3), DARK, .10)
    _bed(b, z0, z1, color, stakes)
    _tongue(b, .72, tongue, z0 + .1, .5)
    parts = [b, _leg(.70, tongue + .75)]
    for i, z in enumerate(axles):
        for n, s in (('l', -1), ('r', 1)):
            parts.append(_wheel(f'wheel_{i}{n}', (s * .98, .5, z), .50, .38, CREAM))
    return parts


@model
def remolque_maderero(): return _logtrailer(RED, -2.9, 3.2, (.75, 1.9), -4.35, 3)
@model
def remolque_gondola(): return _logtrailer('#9172c9', -4.3, 4.6, (.9, 2.1, 3.3), -5.85, 4)


# ---------------------------------------------------------------- máquinas
# Entrada por +Z, salida por -Z, cinta a y=.75. Celda de 2 m.
C_IN, C_OUT = '#2fa84f', '#e8482f'          # verde: por aquí entra · rojo: por aquí sale


def _arrow(p, center, rot, l=.62, w=.62, color=CREAM, t=.10):
    """Flecha gorda que apunta a +Y antes de girarla."""
    h = l / 2
    p.prism([(-.17 * w, -h), (.17 * w, -h), (.17 * w, .02), (.5 * w, .02), (0, h), (-.5 * w, .02), (-.17 * w, .02)], t, color, center=center, axis='z', bevel=.025, rot=rot)


def _port(p, z, way, w=1.5, y0=.72, y1=1.75, l=.66, half=None):
    """Boca con marquesina del color de su función y una flecha que se ve desde arriba.
    La entrada se abre en embudo; la salida, no: se distinguen también sin el color."""
    col = C_IN if way == 'in' else C_OUT
    s = math.copysign(1, z)
    half = half or abs(z) + .69
    p.box((0, (y0 + y1) / 2, z), (w, y1 - y0, .10), HOLE, .02)
    for sx in (-1, 1):
        p.box((sx * (w / 2 + .05), (y0 + y1) / 2, z + s * .05), (.20, y1 - y0 + .22, .30), col, .08)
        if way == 'in':
            p.box((sx * (w / 2 + .06), .93, (z + s * half) / 2 + s * .04), (.13, .46, half - abs(z)), col, .05, rot=(0, sx * s * 13, 0))
    t = 32                                                        # la marquesina cae hacia fuera
    cz, cy = z + s * (l / 2 * .85 + .02), y1 + .27
    p.box((0, cy, cz), (w + .30, .14, l), col, .06, rot=(s * t, 0, 0))
    n = (.11 * math.cos(math.radians(t)), .11 * math.sin(math.radians(t)) * s)
    yaw = 0 if s > 0 else 180                                     # girada para que mire a su lado
    tilt = -(90 - t)
    _arrow(p, (0, cy + n[0], cz + n[1]), (tilt, yaw, 0 if way == 'in' else 180), l * .88, .80)


def _flow(p, x, y, l):
    """Flecha larga en cada costado, de la entrada a la salida."""
    for sx in (-1, 1):
        p.prism([(l / 2, y - .07), (l / 2, y + .07), (-l / 2 + .34, y + .07), (-l / 2 + .34, y + .2), (-l / 2, y), (-l / 2 + .34, y - .2), (-l / 2 + .34, y - .07)],
                .08, CREAM, center=(sx * x, 0, 0), bevel=.025)


def _tray(p, z, l=.62):
    p.box((0, .68, z), (1.50, .14, l), STEEL_D, .05)


def _base(p, w, l, color):
    p.box((0, .33, 0), (w, .66, l), color, .12)


def _blade(s, x, y, z, r, color=STEEL, teeth=8):
    s.cyl((x, y, z), r, .08, color, 'x', n=24, bevel=.02)
    for i in range(teeth):
        a = 2 * math.pi * i / teeth
        s.box((x, y + r * math.cos(a), z + r * math.sin(a)), (.08, .18, .18), color, .03, rot=(math.degrees(a) + 30, 0, 0))


@model
def cortadora():
    p = Part('body')
    _base(p, 1.94, 3.9, '#3f7cc0')
    p.box((0, 1.32, 0), (1.90, 1.44, 2.56), BLU, .30)
    _port(p, 1.26, 'in'); _port(p, -1.26, 'out')
    _tray(p, 1.62); _tray(p, -1.62); _flow(p, .97, .34, 2.6)
    s = Part('spin', (0, 2.08, 0))
    _blade(s, 0, 2.08, 0, .56)
    s.cyl((0, 2.08, 0), .17, .22, YEL, 'x', n=14, bevel=.05)
    return [p, s]


@model
def cortadora_xl():
    p = Part('body')
    _base(p, 1.96, 5.9, '#c98a2f')
    p.box((0, 1.70, 0), (1.94, 2.24, 3.8), YEL, .34)
    _port(p, 1.87, 'in', 1.62, .72, 2.35, .95, 2.9); _port(p, -1.87, 'out', 1.56, .72, 2.0, .95)
    _tray(p, 2.4, 1.0); _tray(p, -2.4, 1.0); _flow(p, .98, .34, 4.2)
    p.cyl((.55, 3.05, 1.0), .19, .8, STEEL, n=14, bevel=.06)
    s = Part('spin', (0, 2.82, 0))
    for x in (-.24, .24):
        _blade(s, x, 2.82, 0, .70)
    s.cyl((0, 2.82, 0), .20, .74, DARK, 'x', n=14, bevel=.05)
    return [p, s]


@model
def refinadora():
    p = Part('body')
    _base(p, 1.94, 3.9, '#8a6fb8')
    p.box((0, 1.34, 0), (1.90, 1.44, 2.56), '#b39ae0', .42)
    _port(p, 1.26, 'in'); _port(p, -1.26, 'out')
    _tray(p, 1.62); _tray(p, -1.62); _flow(p, .97, .34, 2.6)
    p.cyl((.5, 2.25, -.35), .20, .8, STEEL, n=14, bevel=.07)
    s = Part('spin', (0, 2.12, .35))
    s.cyl((0, 2.12, .35), .30, 1.0, WOOD_L, 'x', n=8, bevel=.07)
    return [p, s]


@model
def trituradora():
    p = Part('body')
    _base(p, 1.94, 1.94, '#5a6478')
    p.box((0, 1.05, 0), (1.76, 1.0, 1.50), '#8290a8', .22)
    p.box((0, 1.86, 0), (1.05, .80, 1.0), C_IN, .14, top=(1.62, 1.62))          # la tolva también es entrada
    p.box((0, 2.25, 0), (1.40, .06, 1.34), HOLE, .02)
    _port(p, .72, 'in', 1.2, .72, 1.28, .46, .97)
    _port(p, -.72, 'out', 1.1, .72, 1.12, .46)
    _flow(p, .97, .34, 1.5)
    s = Part('spin', (0, 2.2, 0))
    for i in range(3):
        s.box((-.42 + i * .42, 2.2, 0), (.22, .56, .22), STEEL, .08, rot=(i * 60, 0, 0))
    s.cyl((0, 2.2, 0), .13, 1.3, DARK, 'x', n=12)
    return [p, s]


@model
def prensa():
    p = Part('body')
    _base(p, 1.94, 3.9, '#b5658f')
    p.box((0, 1.0, .68), (1.86, .90, 1.48), '#e08bb5', .24)
    p.box((0, .95, -.7), (1.7, .6, 1.3), DARK, .14)
    for sx in (-1, 1):
        p.cyl((sx * .72, 1.7, -.6), .15, 1.6, STEEL, n=14)
    p.box((0, 2.52, -.6), (1.88, .50, 1.3), YEL, .20)
    _port(p, 1.36, 'in', 1.4, .72, 1.45)
    _port(p, -1.36, 'out', 1.2, .72, 1.2)
    _tray(p, 1.68, .55); _tray(p, -1.68, .55); _flow(p, .97, .34, 2.6)
    s = Part('piston', (0, 1.95, -.6))
    s.box((0, 1.70, -.6), (1.25, .34, 1.0), STEEL, .12)
    s.cyl((0, 2.1, -.6), .20, .7, STEEL_D, n=14)
    return [p, s]


@model
def clasificadora():
    p = Part('body')
    p.box((0, .36, 0), (1.94, .72, 1.94), '#3a9ca4', .12)
    for sx in (-1, 1):
        for sz in (-1, 1):
            p.cyl((sx * .84, 1.25, sz * .84), .12, 1.3, '#3a9ca4', n=12)
    p.box((0, 1.93, 0), (1.96, .40, 1.96), '#5cc7d0', .16)
    for r, col, way in ((180, None, 'in'), (0, YEL, 'out'), (90, BLU, 'out'), (-90, GRN, 'out')):
        a = math.radians(r)
        x, z = -math.sin(a), -math.cos(a)
        c = C_IN if way == 'in' else C_OUT
        p.box((.90 * x, 1.93, .90 * z), (1.16 if x == 0 or abs(x) < .1 else .26, .34, 1.16 if abs(x) > .1 else .26), c, .07)
        _arrow(p, (.62 * x, 2.17, .62 * z), (-90, r, 180 if way == 'in' else 0), .54, .60, c)
        if col:
            p.ball((1.02 * x, 1.93, 1.02 * z), (.13, .13, .13), col)           # color de la salida en el panel de filtros
    s = Part('spin', (0, .74, 0))
    s.cyl((0, .74, 0), .75, .06, CREAM, n=24, bevel=.02)
    s.box((0, .79, -.35), (.20, .07, .6), ORA, .03)
    return [p, s]


RAIL = '#8d95cf'


@model
def cinta():
    p = Part('body')
    for sx in (-1, 1):
        p.box((sx * .90, .64, 0), (.18, .30, 2.0), RAIL, .07)
        p.box((sx * .82, .27, 0), (.18, .54, .30), DARK, .06)
    b = Part('belt')
    b.box((0, .69, 0), (1.66, .12, 2.0), '#565d70', .0)
    return [p, b]


def _tips(p, zi, yi, zo, yo, l=.34):
    """Remates de las barandas: verdes donde entra, rojos donde sale."""
    for sx in (-1, 1):
        p.box((sx * .90, yi + .02, zi - l / 2), (.24, .42, l), C_IN, .08)
        p.box((sx * .90, yo + .02, zo + l / 2), (.24, .42, l), C_OUT, .08)


def _ramp(points, legs, flip=False):
    """Cinta inclinada. points: [(z, y)] de la superficie, de la entrada a la salida."""
    p, b = Part('body'), Part('belt')
    for (z0, y0), (z1, y1) in zip(points, points[1:]):
        L, a = math.hypot(z1 - z0, y1 - y0), math.degrees(math.atan2(y1 - y0, z0 - z1))
        c = ((z0 + z1) / 2, (y0 + y1) / 2)
        n = (math.sin(math.radians(a)), math.cos(math.radians(a)))
        for sx in (-1, 1):
            p.box((sx * .90, c[1] - .09 * n[1], c[0] - .09 * n[0]), (.18, .32, L + .10), RAIL, .07, rot=(a, 0, 0))
        b.box((0, c[1] - .06 * n[1], c[0] - .06 * n[0]), (1.66, .12, L + .02), '#565d70', .0, rot=(a, 0, 0))
    for z in legs:
        y = next(y0 + (y1 - y0) * (z0 - z) / (z0 - z1) for (z0, y0), (z1, y1) in zip(points, points[1:]) if z1 <= z <= z0)
        for sx in (-1, 1):
            p.box((sx * .82, (y - .2) / 2, z), (.20, y - .2, .30), DARK, .07)
        if y > 1.6:
            p.box((0, y * .5, z), (1.6, .16, .16), DARK, .06)
    _tips(p, points[0][0], points[0][1] - .09, points[-1][0], points[-1][1] - .09)
    return p, b


def _slope_arrows(p, pts, a):
    """Flecha en cada costado que sube o baja con la rampa."""
    for z, y in pts:
        for sx in (-1, 1):
            p.prism([(.42, -.07), (.42, .07), (-.05, .07), (-.05, .22), (-.42, 0), (-.05, -.22), (-.05, -.07)], .10, CREAM, center=(sx * 1.0, y, z), bevel=.025, rot=(a, 0, 0))


@model
def cinta_sube():
    p, b = _ramp([(3.0, .75), (2.5, .75), (-2.5, 3.55), (-3.0, 3.55)], (2.3, 0, -2.4))
    _slope_arrows(p, ((1.3, 1.34), (-1.3, 2.79)), 29.2)
    return [p, b]


@model
def cinta_baja():
    p, b = _ramp([(3.0, 3.55), (2.5, 3.55), (-2.5, .75), (-3.0, .75)], (2.4, 0, -2.3))
    _slope_arrows(p, ((1.3, 2.79), (-1.3, 1.34)), -29.2)
    return [p, b]


@model
def cargador():
    """Rampa que acaba en alto y suelta la madera en la caja de un vehículo."""
    p, b = _ramp([(2.0, .75), (1.6, .75), (-1.9, 2.5)], (1.45, -.1, -1.35))
    for sx in (-1, 1):                                                           # brazos que asoman sobre la caja
        p.box((sx * .90, 2.56, -1.98), (.26, .44, .50), C_OUT, .09, rot=(26, 0, 0))
        p.cyl((sx * .90, 2.95, -1.75), .07, .6, DARK, n=10)
        p.ball((sx * .90, 3.28, -1.75), .15, YEL)
    p.box((0, .03, -4), (9.94, .07, 3.94), '#6f7787', .02)                       # zona del vehículo
    for z in (-2.2, -5.8):
        p.box((0, .068, z), (9.6, .03, .16), YEL, .01)
    for sx in (-1, 1):
        for i in range(3):
            p.box((sx * 4.72, .068, -2.85 - i * 1.15), (.16, .03, .7), YEL, .01)
        _arrow(p, (sx * 3.6, .045, -4), (-90, 90, 0), 1.3, 1.5, CREAM, .09)      # se entra y se sale en línea recta
    return [p, b]


def _curve(s):
    """Cuadrado de 4×4 m con la cinta en arco. s=-1 gira a la izquierda, s=1 a la derecha."""
    p, b = Part('body'), Part('belt')
    p.box((0, .28, 0), (3.96, .56, 3.96), '#6d76b5', .14)
    N, R = 7, 3.0
    def at(a, r):                                                                # a: 0 en la entrada, 90° en la salida
        return s * (2 - r * math.cos(a)), 2 - r * math.sin(a)
    for i in range(N):
        a0, a1 = (math.pi / 2 * (i + k) / N for k in (0, 1))
        am = (a0 + a1) / 2
        rot = -s * math.degrees(am)
        for r, w, l in ((R - .90, .18, .32), (R + .90, .18, .55)):
            x, z = at(am, r)
            p.box((x, .66, z), (w, .30, l), RAIL, .06, rot=(0, rot, 0))
        x, z = at(am, R)
        b.box((x, .69, z), (1.66, .12, 2 * (R + .83) * math.tan(math.pi / 4 / N) + .01), '#565d70', 0, rot=(0, rot, 0))
    # ruedas dentadas que acompañan al tronco por dentro y por fuera del giro
    for r, rad, angs in ((R - 1.42, .42, (45,)), (R + 1.28, .36, (28, 62))):
        for g in angs:
            x, z = at(math.radians(g), r)
            p.cyl((x, .74, z), rad * .74, .34, YEL, n=18, bevel=.06)
            for i in range(7):
                q = 2 * math.pi * i / 7
                p.box((x + rad * .80 * math.cos(q), .74, z + rad * .80 * math.sin(q)), (.22, .26, .16), YEL, .05, rot=(0, -math.degrees(q), 0))
            p.cyl((x, .94, z), .12, .12, DARK, n=12, bevel=.03)
    for sx in (-1, 1):
        x, z = at(0, R + sx * .90)
        p.box((x, .67, 1.82), (.24, .42, .36), C_IN, .08)
        x, z = at(math.pi / 2, R + sx * .90)
        p.box((s * 1.82, .67, z), (.36, .42, .24), C_OUT, .08)
    return p, b


@model
def curva_izq(): return list(_curve(-1))
@model
def curva_der(): return list(_curve(1))


@model
def almacen():
    p = Part('body')
    p.box((0, .10, 0), (5.9, .20, 3.9), STONE, .08)
    p.box((0, 1.70, 0), (5.64, 3.1, 3.10), '#f0a050', .28)
    p.prism([(-1.98, 3.02), (1.98, 3.02), (0, 4.25)], 6.0, '#66708a', bevel=.16)
    _port(p, 1.54, 'in', 1.8, .30, 2.15, .62, 1.97); _port(p, -1.54, 'out', 1.6, .30, 1.85, .62)
    _tray(p, 1.76, .44); _tray(p, -1.76, .44)
    for sz in (-1, 1):
        p.cyl((0, 3.45, sz * 1.34), .34, .24, WOOD, 'z', n=18, bevel=.07)     # un tronco por emblema
        p.cyl((0, 3.45, sz * 1.42), .25, .16, WOOD_L, 'z', n=18, bevel=.04)
    return [p]


def _bay(L):
    """Plaza de 4×L m. La cabeza del vehículo mira a -Z."""
    h = L / 2
    p = Part('body')
    p.box((0, .03, 0), (3.96, .08, L - .04), '#6f7787', .03)
    for sx in (-1, 1):
        p.box((sx * 1.80, .075, 0), (.16, .03, L - .7), CREAM, .01)
    p.box((0, .075, h - .43), (3.76, .03, .16), CREAM, .01)
    _arrow(p, (0, .05, 1.7 - h), (-90, 0, 0), 1.9, 1.7, CREAM, .09)
    p.box((0, .14, h - .75), (2.4, .20, .26), YEL, .08)                          # tope de las ruedas
    x, z = -1.72, h - .28
    p.cyl((x, 1.15, z), .07, 2.3, DARK, n=12)
    p.box((x, 2.45, z), (.98, .98, .14), BLU, .10)
    for k in (-1, 1):                                                         # una P legible por cada cara
        p.box((x - .17 * k, 2.45, z + k * .08), (.13, .66, .05), CREAM, .02)
        for dx, dy, w, h in ((.0, .27, .36, .12), (.0, .0, .36, .12), (.17, .135, .13, .38)):
            p.box((x + dx * k, 2.45 + dy, z + k * .08), (w, h, .05), CREAM, .02)
    return [p]


@model
def aparcamiento(): return _bay(10)


@model
def aparcamiento_grande():
    p = _bay(22)
    for z in (-.6, .6):                                                       # dos tramos: vehículo y remolque
        p[0].box((0, .075, z), (2.2, .03, .16), CREAM, .01)
    return p


# ---------------------------------------------------------------- construcción (celda 2 m, altura 2.8 m)
def _planks(p, x0, x1, y0, y1, n=1):
    """Tablones anchos, a hueso para que las paredes contiguas casen."""
    h = (y1 - y0) / n
    for i in range(n):
        p.box(((x0 + x1) / 2, y0 + h * (i + .5), 0), (x1 - x0, h, .15), WOOD_L if i % 2 else '#dfab69', .035)


@model
def suelo():
    p = Part('body')
    for i in range(2):
        p.box((-.5 + i, .035, 0), (1.0, .07, 2.0), WOOD_L if i else '#dfab69', .02)
    return [p]


@model
def pared():
    p = Part('body')
    _planks(p, -1, 1, 0, 2.8, 4)
    return [p]


@model
def pared_ventana():
    p = Part('body')
    _planks(p, -1, 1, 0, 1.0, 2); _planks(p, -1, 1, 2.05, 2.8)
    _planks(p, -1, -.62, 1.0, 2.05); _planks(p, .62, 1, 1.0, 2.05)
    for y in (1.0, 2.05):
        p.box((0, y, 0), (1.46, .16, .24), CREAM, .06)
    for x in (-.65, .65):
        p.box((x, 1.52, 0), (.16, 1.15, .24), CREAM, .06)
    p.box((0, 1.52, 0), (1.24, 1.0, .04), GLASS, 0)
    return [p]


@model
def pared_puerta():
    p = Part('body')
    _planks(p, -1, -.66, 0, 2.8); _planks(p, .66, 1, 0, 2.8); _planks(p, -.66, .66, 2.3, 2.8)
    for x in (-.66, .66):
        p.box((x, 1.18, 0), (.17, 2.36, .24), CREAM, .06)
    p.box((0, 2.32, 0), (1.48, .18, .24), CREAM, .06)
    d = Part('door', (-.60, 0, 0))
    d.box((0, 1.13, 0), (1.18, 2.2, .12), '#5aa9ab', .05)
    d.ball((.42, 1.1, 0), (.08, .08, .14), YEL)
    return [p, d]


@model
def pared_porton():
    """Hueco ancho de 2 m para cintas y vehículos pequeños."""
    p = Part('body')
    for x in (-.93, .93):
        p.box((x, 1.4, 0), (.14, 2.8, .24), WOOD, .05)
    _planks(p, -.86, .86, 2.3, 2.8)
    p.box((0, 2.32, 0), (1.9, .18, .24), YEL, .06)
    return [p]


@model
def pilar():
    p = Part('body')
    p.cyl((0, 1.4, 0), .15, 2.8, WOOD, n=14)
    for y, c in ((.10, STONE), (2.70, WOOD_D)):
        p.cyl((0, y, 0), .21, .20, c, n=14, bevel=.05)
    return [p]


@model
def techo_plano():
    p = Part('body')
    p.box((0, .05, 0), (2.02, .18, 2.02), '#66708a', .05)
    return [p]


@model
def techo_inclinado():
    """Sube 1.1 m hacia -Z. Dos enfrentados forman un tejado a dos aguas."""
    p = Part('body')
    p.prism([(1.14, -.08), (1.14, .10), (-1.0, 1.20), (-1.0, 1.02)], 2.02, RED, bevel=.04)
    return [p]


@model
def techo_hastial():
    """Triángulo que cierra el lateral de un techo inclinado (borde de celda)."""
    p = Part('body')
    p.prism([(-1.0, 0), (1.0, 0), (-1.0, 1.04)], .14, WOOD_L, axis='z', bevel=.02)
    return [p]


@model
def escalera():
    p = Part('body')
    for i in range(11):
        p.box((0, (i + 1) * 2.8 / 11 - .06, 2 - (i + .5) * 4 / 11), (1.6, .12, .44), WOOD_L, .035)
    for sx in (-1, 1):
        p.prism([(2.0, 0), (1.72, 0), (-2.0, 2.52), (-2.0, 2.8)], .14, WOOD, center=(sx * .84, 0, 0), bevel=.04)
        p.prism([(2.0, .92), (2.0, 1.06), (-2.0, 3.86), (-2.0, 3.72)], .12, WOOD_D, center=(sx * .84, 0, 0), bevel=.04)
        for t in (.05, .95):
            p.box((sx * .84, 2.8 * t + .5, 2 - 4 * t), (.13, 1.0, .13), WOOD_D, .05)
    return [p]


@model
def valla():
    p = Part('body')
    for x in (-.5, .5):                       # repartidos a 1 m también entre tramos contiguos
        p.box((x, .5, 0), (.14, 1.0, .16), WOOD, .06)
    p.box((0, .62, 0), (2.0, .26, .09), WOOD_L, .035)
    return [p]


@model
def farol():
    p = Part('body')
    p.cyl((0, .10, 0), .22, .20, STONE, n=14, bevel=.07)
    p.cyl((0, 1.25, 0), .075, 2.3, DARK, n=12)
    p.ball((0, 2.56, 0), .25, '#ffe9ad')
    p.cyl((0, 2.78, 0), .21, .12, DARK, n=14, bevel=.05)
    return [p]


@model
def banco():
    p = Part('body')
    p.box((0, .46, 0), (1.6, .13, .50), WOOD_L, .055)
    p.box((0, .82, .27), (1.6, .34, .12), WOOD_L, .055, rot=(8, 0, 0))
    for x in (-.6, .6):
        p.box((x, .22, .02), (.16, .44, .42), DARK, .06)
    return [p]


@model
def maceta():
    p = Part('body')
    p.box((0, .24, 0), (1.3, .48, .52), WOOD, .12, top=(1.06, 1.06))
    for x, c in ((-.38, RED), (0, YEL), (.38, '#d18ae0')):
        p.ball((x, .56, 0), (.23, .20, .20), GRN)
        p.ball((x, .78, .0), .11, c, 1)
    return [p]


# ---------------------------------------------------------------- edificios del mundo
def _logwall(p, a, b, h, n=5):
    """Pared de troncos gordos."""
    ax, az = a; bx, bz = b
    L, r = math.hypot(bx - ax, bz - az), h / n / 1.82
    axis = 'x' if abs(bx - ax) > abs(bz - az) else 'z'
    for i in range(n):
        p.cyl(((ax + bx) / 2, .1 + r + i * h / n, (az + bz) / 2), r, L, WOOD if i % 2 else '#b67945', axis, n=12, bevel=.06)


@model
def cabana():
    p, W, D, H = Part('body'), 5.0, 4.2, 2.6
    x, z = W / 2, D / 2
    p.box((0, .09, 0), (W + .5, .20, D + .5), STONE, .08)
    _logwall(p, (-x - .2, z), (x + .2, z), H)
    _logwall(p, (-x, -z - .2), (-x, z + .2), H); _logwall(p, (x, -z - .2), (x, z + .2), H)
    _logwall(p, (-x - .2, -z), (-.75, -z), H); _logwall(p, (.75, -z), (x + .2, -z), H)
    p.box((0, 2.44, -z), (1.9, .40, .46), WOOD_D, .10)
    for s in (-1, 1):
        p.box((s * .80, 1.2, -z), (.24, 2.3, .46), WOOD_D, .09)
        p.box((s * 1.7, 1.45, -z - .22), (.98, .92, .20), CREAM, .09)
        p.box((s * 1.7, 1.45, -z - .27), (.66, .6, .16), GLASS, .05)
        p.prism([(-2.7, 2.36), (-2.7, 2.66), (0, 4.50), (0, 4.20)], W + 1.2, RED, bevel=.10, center=(0, 0, 0), rot=(0, 180 if s > 0 else 0, 0))
        p.prism([(-z, 2.5), (z, 2.5), (0, 4.15)], .24, WOOD_L, center=(s * x, 0, 0), bevel=.02)
    p.box((1.5, 3.95, .9), (.80, 2.1, .80), STONE, .16)
    p.box((0, .09, -z - .95), (2.6, .16, 1.4), WOOD_L, .06)
    p.box((-1.6, .50, 1.2), (1.35, .6, 1.95), CREAM, .14); p.box((-1.6, .76, .98), (1.40, .26, 1.45), BLU, .11)
    return [p]


@model
def tienda():
    """Tienda abierta por delante (-Z) con mostrador."""
    p, W, D, H = Part('body'), 8.0, 5.0, 3.2
    x, z = W / 2, D / 2
    p.box((0, .06, 0), (W + .6, .20, D + .6), STONE, .08)
    p.box((0, H / 2 + .1, z), (W, H, .28), '#6fb7bd', .08)
    for s in (-1, 1):
        p.box((s * x, H / 2 + .1, .6), (.28, H, D - 1.2), '#6fb7bd', .08)
        p.cyl((s * x, H / 2 + .1, -z + .1), .17, H, CREAM, n=14)
    p.box((0, H + .25, 0), (W + .8, .46, D + 1.0), '#4b6a86', .18)
    for i in range(5):
        p.box((-3.34 + i * 1.67, H - .02, -z - .55), (1.67, .20, 1.2), CREAM if i % 2 else RED, .08, rot=(-22, 0, 0))
    p.box((0, H + .85, -z - .12), (4.7, 1.1, .34), WOOD, .14)
    p.box((0, H + .85, -z - .24), (4.2, .76, .16), CREAM, .06)
    p.box((0, .60, -.55), (6.3, 1.0, .9), WOOD, .14)                          # mostrador, cara y=1.16
    p.box((0, 1.09, -.55), (6.6, .15, 1.1), WOOD_L, .06)
    p.box((0, 1.9, z - .35), (7.0, .14, .6), WOOD, .05)
    for i, c in enumerate((RED, YEL, BLU, GRN, ORA)):
        p.box((-2.8 + i * 1.4, 2.24, z - .35), (.62, .54, .46), c, .14)
    return [p]


@model
def puesto_venta():
    """Caseta del comprador. La báscula es una losa aparte."""
    p = Part('body')
    p.box((0, .06, 0), (3.6, .20, 3.2), STONE, .08)
    p.box((0, .75, -1.2), (3.0, 1.3, .6), WOOD, .12)
    p.box((0, 1.37, -1.2), (3.3, .15, .85), WOOD_L, .06)
    p.box((0, 1.5, 1.3), (3.2, 2.9, .28), GRN, .08)
    for s in (-1, 1):
        p.cyl((s * 1.5, 1.5, -1.3), .13, 2.9, CREAM, n=14)
        p.box((s * 1.52, 1.5, .4), (.26, 2.9, 1.8), GRN, .08)
    p.box((0, 3.05, 0), (4.0, .36, 3.6), '#4b6a86', .15)
    p.box((0, 3.62, -1.58), (2.6, .98, .34), YEL, .15)
    return [p]


@model
def barrera():
    p = Part('body')
    for s in (-1, 1):
        p.box((s * 3.6, .85, 0), (.60, 1.7, .60), STONE, .18)
        p.ball((s * 3.6, 1.80, 0), .27, YEL)
    a = Part('arm', (-3.6, 1.1, 0))
    for i in range(6):
        a.box((-2.92 + i * 1.167, 1.1, 0), (1.17, .32, .24), RED if i % 2 else CREAM, .09)
    a.box((0, .55, 0), (6.7, .20, .16), STEEL, .07)
    for x in (-1.75, 1.75):
        a.box((x, .82, 0), (.16, .5, .14), STEEL, .05)
    return [p, a]


@model
def cartel():
    p = Part('body')
    p.box((0, .9, .02), (.22, 1.8, .18), WOOD_D, .08)
    p.box((0, 1.45, -.02), (1.96, 1.10, .16), WOOD, .07)
    p.box((0, 1.45, -.10), (1.66, .82, .08), CREAM, .03)
    return [p]


@model
def puente():
    """Tramo de 4 m de largo (Z) y 6 m de ancho; tablero en y=0."""
    p = Part('body')
    for i in range(5):
        p.box((0, -.09, -1.6 + i * .8), (6.0, .18, .79), WOOD_L if i % 2 else '#dfab69', .035)
    for s in (-1, 1):
        p.box((s * 2.2, -.32, 0), (.40, .34, 4.0), WOOD_D, .06)
        p.cyl((s * 2.9, .86, 0), .11, 4.0, WOOD, 'z', n=12)
        for z in (-1.9, 0):
            p.cyl((s * 2.9, .4, z), .14, 1.2, WOOD_D, n=12, bevel=.05)
        p.cyl((s * 2.2, -3.2, 0), .30, 6.0, WOOD_D, n=12)
    return [p]


@model
def esquina_parcela():
    p = Part('body')
    p.cyl((0, .45, 0), .11, .9, CREAM, n=12)
    p.ball((0, .96, 0), .17, ORA)
    return [p]


if __name__ == '__main__':
    flt = sys.argv[1:]
    for name, fn in MODELS.items():
        if not flt or any(f in name for f in flt):
            save(os.path.join(OUT, name + '.glb'), fn(), ground=name not in ('puente', 'gorro', 'gorra', 'casco') and 'hacha' not in name and 'moto' not in name)
