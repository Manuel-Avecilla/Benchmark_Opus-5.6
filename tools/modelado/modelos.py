#!/usr/bin/env python3
"""Genera todos los modelos propios del juego. Uso: python3 tools/modelado/modelos.py [filtro]"""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import Part, save

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../game/assets/models/propios')
os.makedirs(OUT, exist_ok=True)

WOOD, WOOD_D, WOOD_L = '#b5793f', '#7d4f2a', '#e0ae6c'
STEEL, STEEL_D, DARK = '#aeb9c4', '#6b7886', '#343b46'
RED, YEL, GRN, BLU, ORA = '#d9503f', '#f2b134', '#4f9a57', '#3f7fbf', '#ee7d33'
CREAM, GLASS, RUB, STONE = '#f3e6cf', '#9fd6e8', '#2b2e35', '#9a9ea3'
MODELS = {}


def model(fn):
    MODELS[fn.__name__] = fn
    return fn


# ---------------------------------------------------------------- herramientas
# Origen en la empuñadura, mango hacia +Y, filo hacia -Z.
def _axe(handle, head, edge, L, hw, hh, double=False):
    p = Part('tool')
    p.box((0, L * .32, 0), (.055, L, .075), handle, .025)
    p.box((0, -L * .18, .012), (.065, .10, .10), handle, .03)
    y = L * .72
    p.box((0, y, -.005), (.10, hh * .75, .15), head, .02)
    def blade(s):
        p.prism([(s * .05, y - hh * .32), (s * .05, y + hh * .32), (s * hw * .8, y + hh * .62), (s * hw * .8, y - hh * .62)], .055, head, bevel=.012)
        p.prism([(s * hw * .78, y - hh * .62), (s * hw * .78, y + hh * .62), (s * hw, y + hh * .5), (s * (hw + .03), y), (s * hw, y - hh * .5)], .03, edge, bevel=.008)
    blade(-1)
    if double:
        blade(1)
    else:
        p.box((0, y, .10), (.085, hh * .55, .08), head, .02)
    return [p]


@model
def hacha_vieja(): return _axe('#8a6642', '#8a6f5e', '#a8a096', .82, .20, .17)
@model
def hacha_acero(): return _axe('#c98b4a', RED, '#e4ecf2', .92, .25, .21)
@model
def hacha_forestal(): return _axe('#3f4654', YEL, '#eef4f8', 1.05, .28, .27, True)


def _saw(body, L, big=False):
    p, k = Part('tool'), 1.22 if big else 1.0
    p.box((0, .02, .02), (.22 * k, .24 * k, .40 * k), body, .06)
    p.box((0, .15 * k, .05), (.17 * k, .06, .28 * k), DARK, .025)
    p.box((0, .10, .30 * k), (.07, .20, .06), DARK, .025)
    p.box((0, .19, .25 * k), (.07, .06, .16), DARK, .025)
    p.box((0, -.02, .25 * k), (.07, .06, .16), DARK, .025)
    p.box((.0, .22 * k, -.10), (.26 * k, .045, .05), DARK, .02)
    for s in (-1, 1):
        p.box((s * .115 * k, .14 * k, -.10), (.04, .18, .05), DARK, .015)
    p.cyl((.115 * k, .03, .05), .075 * k, .03, CREAM, 'x', n=14)
    p.box((0, .0, -.18 * k - L / 2), (.028, .125 * k, L), STEEL, .012)
    p.box((0, .0, -.18 * k - L / 2 - .01), (.05, .155 * k, L), '#4a4f58', .02)
    p.box((0, .0, -.18 * k - L / 2), (.054, .09 * k, L * .96), STEEL, .01)
    return [p]


@model
def motosierra(): return _saw(ORA, .62)
@model
def motosierra_pro(): return _saw('#2f8f6b', .98, True)


# ---------------------------------------------------------------- vehículos
def _wheel(name, pos, r, w, hub):
    p, s = Part(name, pos), math.copysign(1, pos[0])
    p.cyl(pos, r, w, RUB, 'x', n=20, bevel=.05)
    p.cyl((pos[0] + s * w * .42, pos[1], pos[2]), r * .58, w * .28, hub, 'x', n=16, bevel=.02)
    p.cyl((pos[0] + s * w * .58, pos[1], pos[2]), r * .2, w * .12, DARK, 'x', n=10)
    return p


def _slats(b, x, z0, z1, ys, h, color=WOOD, t=.05):
    """Tablas de la caja: a los lados (±x) y en el portón trasero (z1)."""
    for y in ys:
        for s in (-1, 1):
            b.box((s * x, y, (z0 + z1) / 2), (t, h, z1 - z0), color, .015)
        b.box((0, y, z1 - t / 2), (x * 2, h, t), color, .015)


@model
def camioneta():
    b, C, C2 = Part('body'), '#d9583f', '#b8442f'
    b.box((0, .56, 0), (1.5, .22, 4.4), DARK, .05)
    b.box((0, .83, -1.55), (1.86, .50, 1.45), C, .13, top=(.96, .97))        # capó
    b.box((0, .80, -.42), (1.9, .56, 1.15), C, .10)                           # cabina baja
    b.box((0, 1.40, -.46), (1.74, .78, 1.12), GLASS, .12, top=(.86, .74))
    b.box((0, 1.80, -.44), (1.58, .13, .92), C, .06)
    for sx in (-1, 1):
        for z, t in ((-.98, 14), (.08, -9)):
            b.box((sx * .80, 1.42, z + .02), (.10, .76, .11), C, .03, rot=(t, 0, sx * 5))
        b.box((sx * .93, 1.03, 1.27), (.12, .42, 2.42), C, .05)               # laterales caja
        for z in (.22, 1.27, 2.42):
            b.box((sx * .93, 1.36, z), (.08, .30, .09), C2, .02)
        b.box((sx * .82, .98, -2.20), (.30, .18, .12), '#fff3c4', .05)
        b.box((sx * .84, .74, 2.49), (.16, .16, .06), RED, .03)
        b.box((sx * .90, .62, -1.38), (.20, .30, 1.02), DARK, .09)
        b.box((sx * .90, .62, 1.38), (.20, .30, 1.02), DARK, .09)
        b.box((sx * 1.04, 1.18, -.86), (.16, .18, .08), DARK, .04)
    b.box((0, .76, 1.27), (1.80, .10, 2.42), '#5b616c', .03)                  # suelo, cara superior y=.81
    for i in range(5):
        b.box((-.6 + i * .3, .812, 1.27), (.07, .015, 2.2), '#737a86', .005)
    b.box((0, 1.03, .10), (1.80, .46, .10), C2, .04)
    b.box((0, .60, -2.28), (1.80, .24, .20), STEEL, .07)
    b.box((0, .88, -2.24), (.95, .22, .10), DARK, .04)
    b.box((0, .58, 2.46), (1.70, .18, .14), STEEL, .05)
    b.box((0, 1.03, 2.43), (1.80, .46, .10), C2, .04)                         # portón cerrado
    _slats(b, .93, .14, 2.46, (1.42,), .14)
    b.box((0, .44, 2.52), (.14, .10, .50), DARK, .03)                         # enganche
    b.ball((0, .52, 2.75), .075, STEEL)
    return [b] + [_wheel(f'wheel_{n}', (sx * .84, .40, z), .40, .28, CREAM)
                  for n, sx, z in (('fl', -1, -1.38), ('fr', 1, -1.38), ('rl', -1, 1.38), ('rr', 1, 1.38))]


def _truck(color, z0, z1, crane):
    b = Part('body')
    b.box((0, .78, (z0 + z1) / 2), (1.1, .26, z1 - z0 - .2), DARK, .05)
    cz = z0 + .95
    b.box((0, 1.22, cz), (2.3, .92, 1.8), color, .14)
    b.box((0, 2.05, cz + .06), (2.16, .95, 1.6), GLASS, .13, top=(.92, .84))
    b.box((0, 2.56, cz + .08), (2.06, .18, 1.42), color, .08)
    for sx in (-1, 1):
        for z, t in ((cz - .70, 9), (cz + .80, -5)):
            b.box((sx * 1.01, 2.06, z), (.13, .95, .14), color, .04, rot=(t, 0, sx * 4))
        b.box((sx * .86, 1.05, z0 + .02), (.36, .22, .12), '#fff3c4', .05)
        b.box((sx * 1.26, 2.0, z0 + .30), (.12, .46, .10), DARK, .04)
        b.cyl((sx * .92, 2.35, cz + 1.12), .07, 1.6, STEEL, n=12)
    b.box((0, 1.12, z0 + .02), (1.1, .42, .12), DARK, .05)
    for i in range(3):
        b.box((0, .98 + i * .14, z0 - .03), (1.0, .05, .06), STEEL, .02)
    b.box((0, .66, z0 + .02), (2.3, .30, .26), STEEL, .09)
    bz0 = z0 + (3.55 if crane else 2.2)
    L = z1 - bz0
    b.box((0, 1.05, bz0 + L / 2), (2.44, .14, L), '#5b616c', .04)             # suelo, cara superior y=1.12
    for i in range(7):
        b.box((-.99 + i * .33, 1.122, bz0 + L / 2), (.09, .015, L - .2), WOOD_D, .005)
    b.box((0, 1.72, bz0 + .06), (2.44, 1.2, .12), color, .05)
    k = 3 if L < 6 else 4
    _slats(b, 1.17, bz0 + .1, z1 - .02, (1.29, 1.62, 1.95), .22)               # caja cerrada
    for sx in (-1, 1):
        for i in range(k):
            b.box((sx * 1.19, 1.62, bz0 + .7 + i * (L - 1.2) / (k - 1)), (.10, 1.05, .14), YEL, .03)
        b.box((sx * 1.17, 1.62, z1 - .05), (.14, 1.08, .14), YEL, .03)
        b.box((sx * .40, 1.62, z1 - .01), (.12, 1.02, .06), YEL, .02)
        b.box((sx * 1.0, .95, z1 + .01), (.22, .14, .08), RED, .03)
    b.box((0, .66, z1 + .10), (.22, .14, .40), DARK, .04)                     # enganche
    b.ball((0, .74, z1 + .25), .09, STEEL)
    parts = [b]
    r = .50
    for n, z in (('f', z0 + 1.15), ('m', z1 - 2.35), ('r', z1 - 1.15)):
        for s, sx in (('l', -1), ('r', 1)):
            parts.append(_wheel(f'wheel_{n}{s}', (sx * .98, r, z), r, .36, YEL))
    if crane:
        pz = z0 + 2.75
        b.cyl((0, 1.25, pz), .42, .7, DARK, n=18, bevel=.05)
        c = Part('crane', (0, 1.6, pz))
        c.cyl((0, 2.1, pz), .24, 1.1, YEL, n=14, bevel=.04)
        c.box((0, 2.72, pz), (.5, .42, .6), YEL, .08)
        c.box((0, 3.32, pz + 1.55), (.28, .32, 3.6), YEL, .06, rot=(-20, 0, 0))
        c.box((0, 2.75, pz + .95), (.12, .12, 1.7), STEEL, .04, rot=(-32, 0, 0))
        c.box((0, 3.95, pz + 3.25), (.18, .30, .24), DARK, .05)
        parts.append(c)
    return parts


@model
def camion(): return _truck('#3f7fbf', -4.0, 4.1, False)
@model
def camion_grua(): return _truck('#3d8f63', -5.0, 5.6, True)


# ---------------------------------------------------------------- máquinas
# Entrada por +Z, salida por -Z, cinta a y=.75. Celda de 2 m.
def _mouth(p, z, w=1.5, y0=.72, y1=1.75, color=DARK):
    p.box((0, (y0 + y1) / 2, z), (w, y1 - y0, .10), '#1d2027', .02)
    s = math.copysign(1, z)
    for sx in (-1, 1):
        p.box((sx * (w / 2 + .05), (y0 + y1) / 2, z + s * .05), (.12, y1 - y0 + .16, .22), color, .04)
    p.box((0, y1 + .05, z + s * .05), (w + .2, .12, .22), color, .04)


def _tray(p, z, color=STEEL):
    p.box((0, .69, z), (1.62, .10, .62), color, .04)
    for i in range(3):
        p.cyl((0, .74, z - .2 + i * .2), .045, 1.45, STEEL_D, 'x', n=10)


def _base(p, w, l, color):
    p.box((0, .12, 0), (w, .24, l), DARK, .06)
    p.box((0, .42, 0), (w - .16, .44, l - .16), color, .06)


@model
def cortadora():
    p = Part('body')
    _base(p, 1.94, 3.9, BLU)
    p.box((0, 1.28, 0), (1.86, 1.30, 2.5), BLU, .14)
    p.box((0, 2.02, 0), (1.5, .24, 1.7), DARK, .08)
    _mouth(p, 1.26, color=YEL); _mouth(p, -1.26, color=YEL)
    _tray(p, 1.62); _tray(p, -1.62)
    for sx in (-1, 1):
        p.box((sx * .95, 1.25, 0), (.05, .7, 1.4), YEL, .02)
    s = Part('spin', (0, 2.12, 0))
    s.cyl((0, 2.12, 0), .56, .05, STEEL, 'x', n=24)
    for i in range(12):
        a = 2 * math.pi * i / 12
        s.box((0, 2.12 + .57 * math.cos(a), .57 * math.sin(a)), (.05, .12, .12), STEEL, .01, rot=(math.degrees(a) + 30, 0, 0))
    s.cyl((0, 2.12, 0), .14, .16, RED, 'x', n=12, bevel=.02)
    return [p, s]


@model
def cortadora_xl():
    p = Part('body')
    _base(p, 1.96, 5.9, '#c9582f')
    p.box((0, 1.65, 0), (1.94, 2.05, 3.7), '#e0673a', .16)
    p.box((0, 2.76, 0), (1.6, .30, 2.7), DARK, .08)
    _mouth(p, 1.87, 1.72, .72, 2.5, YEL); _mouth(p, -1.87, 1.6, .72, 2.0, YEL)
    _tray(p, 2.4); _tray(p, -2.4)
    for sx in (-1, 1):
        for z in (-1, 0, 1):
            p.box((sx * .97, 1.6, z), (.06, 1.1, .5), CREAM, .02)
        p.cyl((sx * .6, 3.1, .9), .12, .7, STEEL, n=12)
    s = Part('spin', (0, 2.9, 0))
    for z in (-.55, .55):
        s.cyl((z * .4, 2.9, 0), .72, .05, STEEL, 'x', n=24)
        for i in range(12):
            a = 2 * math.pi * i / 12
            s.box((z * .4, 2.9 + .73 * math.cos(a), .73 * math.sin(a)), (.05, .13, .13), STEEL, .01, rot=(math.degrees(a) + 30, 0, 0))
    s.cyl((0, 2.9, 0), .16, .7, DARK, 'x', n=12)
    return [p, s]


@model
def refinadora():
    p = Part('body')
    _base(p, 1.94, 3.9, '#3d8f63')
    p.box((0, 1.30, 0), (1.86, 1.34, 2.5), '#4fa878', .30, seg=3)
    _mouth(p, 1.26, color=CREAM); _mouth(p, -1.26, color=CREAM)
    _tray(p, 1.62); _tray(p, -1.62)
    p.box((0, 2.02, .55), (1.1, .20, .7), DARK, .06)
    p.cyl((.55, 2.25, -.7), .16, .7, STEEL, n=14, bevel=.03)
    p.cyl((.55, 2.62, -.7), .22, .10, DARK, n=14, bevel=.02)
    for sx in (-1, 1):
        p.cyl((sx * .95, 1.35, 0), .30, .06, CREAM, 'x', n=18, bevel=.01)
    s = Part('spin', (0, 2.2, .55))
    s.cyl((0, 2.2, .55), .22, .95, WOOD_L, 'x', n=8, bevel=.02)
    return [p, s]


@model
def trituradora():
    p = Part('body')
    _base(p, 1.94, 1.94, '#8a4fa0')
    p.box((0, 1.05, 0), (1.7, .85, 1.5), '#a566bd', .12)
    p.box((0, 1.86, .10), (1.05, .80, 1.05), YEL, .06, top=(1.62, 1.62))
    p.box((0, 2.255, .10), (1.48, .03, 1.48), '#1d2027', .01)
    _mouth(p, -.74, 1.1, .72, 1.25, CREAM)
    p.box((0, .69, -.86), (1.2, .08, .24), STEEL, .03)
    _mouth(p, .74, 1.2, .72, 1.4, CREAM)
    s = Part('spin', (0, 2.2, .10))
    for i in range(5):
        a = i * 72
        s.box((-.5 + i * .25, 2.2, .10), (.12, .50, .14), STEEL, .03, rot=(a, 0, 0))
    s.cyl((0, 2.2, .10), .10, 1.3, DARK, 'x', n=10)
    return [p, s]


@model
def prensa():
    p = Part('body')
    _base(p, 1.94, 3.9, '#c94f4f')
    p.box((0, 1.0, .75), (1.8, .75, 1.6), '#d96a5f', .10)
    p.box((0, .95, -.7), (1.7, .6, 1.4), DARK, .08)
    for sx in (-1, 1):
        for z in (-1.15, -.25):
            p.cyl((sx * .72, 1.7, z), .09, 1.5, STEEL, n=12)
    p.box((0, 2.5, -.7), (1.8, .36, 1.4), YEL, .09)
    p.cyl((0, 2.85, -.7), .30, .5, DARK, n=16, bevel=.05)
    _mouth(p, 1.56, 1.4, .72, 1.4, CREAM)
    _mouth(p, -1.42, 1.2, .72, 1.2, CREAM)
    _tray(p, 1.72); _tray(p, -1.64)
    s = Part('piston', (0, 1.95, -.7))
    s.box((0, 1.70, -.7), (1.25, .26, 1.0), STEEL, .05)
    s.cyl((0, 2.1, -.7), .16, .7, STEEL_D, n=12)
    return [p, s]


@model
def clasificadora():
    p = Part('body')
    _base(p, 1.94, 1.94, '#3aa0a8')
    p.box((0, .67, 0), (1.9, .10, 1.9), STEEL_D, .04)
    for sx in (-1, 1):
        for sz in (-1, 1):
            p.box((sx * .86, 1.25, sz * .86), (.18, 1.2, .18), '#3aa0a8', .05)
    p.box((0, 1.92, 0), (1.94, .30, 1.94), '#46b9c2', .10)
    for r, col in ((0, YEL), (90, BLU), (-90, GRN)):
        a = math.radians(r)
        p.box((-.985 * math.sin(a), 1.92, -.985 * math.cos(a)), (.5, .16, .06), col, .03, rot=(0, r, 0))
    s = Part('spin', (0, .74, 0))
    s.cyl((0, .74, 0), .75, .06, CREAM, n=24)
    s.box((0, .78, -.35), (.14, .05, .6), ORA, .02)
    return [p, s]


@model
def cinta():
    p = Part('body')
    for sx in (-1, 1):
        p.box((sx * .90, .62, 0), (.14, .30, 2.0), '#7b83b8', .03)
        for z in (-.72, .72):
            p.box((sx * .84, .26, z), (.14, .52, .14), DARK, .03)
    p.box((0, .40, .72), (1.6, .08, .08), DARK, .02)
    p.box((0, .40, -.72), (1.6, .08, .08), DARK, .02)
    b = Part('belt')
    b.box((0, .69, 0), (1.66, .12, 2.0), '#4a5061', .0)
    return [p, b]


@model
def almacen():
    p = Part('body')
    p.box((0, .10, 0), (5.9, .20, 3.9), STONE, .05)
    p.box((0, 1.70, 0), (5.6, 3.0, 3.3), '#e08a3c', .08)
    for i in range(9):
        for sz in (-1, 1):
            p.box((-2.5 + i * .625, 1.70, sz * 1.66), (.16, 2.9, .06), '#c97530', .02)
    p.prism([(-2.05, 3.1), (2.05, 3.1), (0, 4.25)], 6.0, '#5a6270', bevel=.06)
    _mouth(p, 1.70, 1.9, .30, 2.5, CREAM); _mouth(p, -1.70, 1.9, .30, 2.0, CREAM)
    _tray(p, 1.72); _tray(p, -1.72)
    for sz in (-1, 1):
        p.box((0, 2.95, sz * 1.72), (1.5, .42, .08), CREAM, .04)
        for i in range(3):
            p.cyl((-.35 + i * .35, 2.95, sz * 1.76), .13, .05, WOOD, 'z', n=12)
    return [p]


# ---------------------------------------------------------------- construcción (celda 2 m, altura 2.8 m)
def _planks_wall(p, x0, x1, y0, y1, col=WOOD_L):
    n = max(1, round((y1 - y0) / .35))
    h = (y1 - y0) / n
    for i in range(n):
        k = .94 + .06 * (i % 2)
        c = tuple(int(col[j:j + 2], 16) / 255 * k for j in (1, 3, 5))
        p.box(((x0 + x1) / 2, y0 + h * (i + .5), 0), (x1 - x0, h * .97, .12), c, .02, seg=1)


@model
def suelo():
    p = Part('body')
    p.box((0, .02, 0), (2, .04, 2), WOOD_D, 0)
    for i in range(5):
        p.box((-.8 + i * .4, .045, 0), (.385, .05, 1.985), WOOD_L if i % 2 else '#d6a363', .012, seg=1)
    return [p]


@model
def pared():
    p = Part('body')
    _planks_wall(p, -1, 1, 0, 2.8)
    p.box((0, 1.4, 0), (.12, 2.8, .17), WOOD, .02)
    return [p]


@model
def pared_ventana():
    p = Part('body')
    _planks_wall(p, -1, 1, 0, 1.0); _planks_wall(p, -1, 1, 2.05, 2.8)
    _planks_wall(p, -1, -.62, 1.0, 2.05); _planks_wall(p, .62, 1, 1.0, 2.05)
    for y in (1.0, 2.05):
        p.box((0, y, 0), (1.40, .10, .2), CREAM, .03)
    for x in (-.65, 0, .65):
        p.box((x, 1.52, 0), (.09, 1.05, .18), CREAM, .03)
    p.box((0, 1.52, 0), (1.24, 1.0, .03), GLASS, 0)
    return [p]


@model
def pared_puerta():
    p = Part('body')
    _planks_wall(p, -1, -.66, 0, 2.8); _planks_wall(p, .66, 1, 0, 2.8); _planks_wall(p, -.66, .66, 2.3, 2.8)
    for x in (-.66, .66):
        p.box((x, 1.15, 0), (.12, 2.3, .2), CREAM, .03)
    p.box((0, 2.3, 0), (1.44, .12, .2), CREAM, .03)
    d = Part('door', (-.60, 0, 0))
    d.box((0, 1.13, 0), (1.18, 2.2, .08), '#4f8a8b', .03)
    for y in (.6, 1.65):
        d.box((0, y, 0), (.86, .8, .11), '#5fa3a4', .03)
    d.ball((.46, 1.1, -.08), .05, YEL); d.ball((.46, 1.1, .08), .05, YEL)
    return [p, d]


@model
def pared_porton():
    """Hueco ancho de 2 m para cintas y vehículos pequeños."""
    p = Part('body')
    for x in (-.93, .93):
        p.box((x, 1.4, 0), (.14, 2.8, .2), WOOD, .03)
    _planks_wall(p, -.86, .86, 2.3, 2.8)
    p.box((0, 2.3, 0), (1.9, .12, .2), YEL, .03)
    return [p]


@model
def pilar():
    p = Part('body')
    p.box((0, 1.4, 0), (.24, 2.8, .24), WOOD, .05)
    p.box((0, .08, 0), (.34, .16, .34), STONE, .04)
    p.box((0, 2.70, 0), (.34, .16, .34), WOOD_D, .04)
    return [p]


@model
def techo_plano():
    p = Part('body')
    p.box((0, .06, 0), (2.02, .12, 2.02), '#5a6270', .03)
    p.box((0, -.02, 0), (1.9, .08, 1.9), WOOD, .02)
    return [p]


@model
def techo_inclinado():
    """Sube 1.1 m hacia -Z. Dos enfrentados forman un tejado a dos aguas."""
    p = Part('body')
    p.prism([(1.12, -.06), (1.12, .08), (-1.0, 1.18), (-1.0, 1.04)], 2.02, RED, bevel=.02)
    for i in range(4):
        z = .95 - i * .52
        p.box((0, .12 + (1.0 - z) * .52, z), (2.03, .06, .10), '#b8402f', .02, rot=(27.5, 0, 0), seg=1)
    return [p]


@model
def techo_hastial():
    """Triángulo que cierra el lateral de un techo inclinado (borde de celda)."""
    p = Part('body')
    p.prism([(-1.0, 0), (1.0, 0), (-1.0, 1.04)], .12, WOOD_L, axis='z', bevel=.015)
    return [p]


@model
def escalera():
    p = Part('body')
    for i in range(11):
        y = (i + 1) * 2.8 / 11
        z = 2 - (i + .5) * 4 / 11
        p.box((0, y - .05, z), (1.6, .10, .42), WOOD_L, .02, seg=1)
    for sx in (-1, 1):
        p.prism([(2.0, 0), (1.72, 0), (-2.0, 2.52), (-2.0, 2.8)], .12, WOOD, center=(sx * .84, 0, 0), bevel=.02)
        p.prism([(2.0, .95), (2.0, 1.05), (-2.0, 3.85), (-2.0, 3.75)], .08, WOOD_D, center=(sx * .84, 0, 0), bevel=.02)
        for t in (.05, .5, .95):
            p.box((sx * .84, 2.8 * t + .5, 2 - 4 * t), (.08, 1.0, .08), WOOD_D, .02)
    return [p]


@model
def valla():
    p = Part('body')
    for x in (-.96, 0, .96):
        p.box((x, .5, 0), (.12, 1.0, .12), WOOD, .03)
    for y in (.42, .78):
        p.box((0, y, 0), (2.0, .13, .06), WOOD_L, .02)
    return [p]


@model
def farol():
    p = Part('body')
    p.cyl((0, .08, 0), .2, .16, STONE, n=14, bevel=.03)
    p.cyl((0, 1.25, 0), .06, 2.3, DARK, n=10)
    p.box((0, 2.52, 0), (.30, .36, .30), '#ffe6a0', .06)
    p.box((0, 2.75, 0), (.42, .10, .42), DARK, .04, top=(.5, .5))
    return [p]


@model
def banco():
    p = Part('body')
    for i in range(3):
        p.box((0, .46, -.16 + i * .16), (1.6, .07, .14), WOOD_L, .02)
    for i in range(2):
        p.box((0, .72 + i * .18, .27), (1.6, .14, .06), WOOD_L, .02, rot=(8, 0, 0))
    for x in (-.65, .65):
        p.box((x, .22, 0), (.10, .44, .44), DARK, .03)
        p.box((x, .62, .28), (.10, .6, .08), DARK, .03, rot=(8, 0, 0))
    return [p]


@model
def maceta():
    p = Part('body')
    p.box((0, .25, 0), (1.3, .46, .5), WOOD, .05, top=(1.05, 1.05))
    p.box((0, .47, 0), (1.2, .08, .4), '#5a3d28', .02)
    for x, c in ((-.42, RED), (-.14, YEL), (.14, '#c77fd0'), (.42, RED)):
        p.ball((x, .60, 0), (.15, .14, .15), GRN, 1)
        p.ball((x, .78, .02), .08, c, 1)
    return [p]


# ---------------------------------------------------------------- edificios del mundo
def _logwall(p, a, b, h, r=.14, col=WOOD):
    ax, az = a; bx, bz = b
    L = math.hypot(bx - ax, bz - az)
    axis = 'x' if abs(bx - ax) > abs(bz - az) else 'z'
    n = int(h / (r * 1.75))
    for i in range(n):
        k = .92 + .08 * ((i * 7) % 3) / 2
        c = tuple(int(col[j:j + 2], 16) / 255 * k for j in (1, 3, 5))
        p.cyl(((ax + bx) / 2, r + i * r * 1.75, (az + bz) / 2), r, L, c, axis, n=10)


@model
def cabana():
    p, W, D, H = Part('body'), 5.0, 4.2, 2.6
    x, z = W / 2, D / 2
    p.box((0, .08, 0), (W + .5, .16, D + .5), STONE, .05)
    p.box((0, .16, 0), (W - .1, .10, D - .1), WOOD_L, .02)
    _logwall(p, (-x - .2, z), (x + .2, z), H)
    _logwall(p, (-x, -z - .2), (-x, z + .2), H); _logwall(p, (x, -z - .2), (x, z + .2), H)
    _logwall(p, (-x - .2, -z), (-.75, -z), H); _logwall(p, (.75, -z), (x + .2, -z), H)
    p.box((0, 2.42, -z), (1.8, .34, .3), WOOD_D, .05)
    for s in (-1, 1):
        p.box((s * .78, 1.2, -z), (.16, 2.3, .34), WOOD_D, .04)
        p.box((s * 1.7, 1.45, -z - .13), (.86, .8, .12), CREAM, .04)
        p.box((s * 1.7, 1.45, -z - .16), (.66, .6, .10), GLASS, .02)
        p.prism([(-2.6, 2.42), (-2.6, 2.60), (0, 4.42), (0, 4.24)], W + 1.1, '#8f4434', bevel=.04, center=(0, 0, 0), rot=(0, 180 if s > 0 else 0, 0))
        p.prism([(-z, 2.5), (z, 2.5), (0, 4.15)], .16, WOOD, center=(s * x, 0, 0), bevel=.02)
    p.box((1.5, 3.9, .9), (.7, 2.0, .7), STONE, .08)
    p.box((1.5, 4.92, .9), (.86, .16, .86), '#7a7e84', .05)
    p.box((0, .09, -z - .95), (2.6, .14, 1.4), WOOD_L, .03)
    p.box((-1.6, .45, 1.2), (1.3, .5, 1.9), WOOD, .06); p.box((-1.6, .74, 1.2), (1.2, .18, 1.8), RED, .08); p.box((-1.6, .86, 1.8), (.9, .16, .45), CREAM, .07)
    return [p]


@model
def tienda():
    """Tienda abierta por delante (-Z) con mostrador."""
    p, W, D, H = Part('body'), 8.0, 5.0, 3.2
    x, z = W / 2, D / 2
    p.box((0, .08, 0), (W + .6, .16, D + .6), STONE, .05)
    p.box((0, H / 2 + .1, z), (W, H, .2), '#5f9ea0', .05)
    for s in (-1, 1):
        p.box((s * x, H / 2 + .1, .6), (.2, H, D - 1.2), '#5f9ea0', .05)
        p.box((s * x, H / 2 + .1, -z + .1), (.26, H, .26), CREAM, .05)
    p.box((0, H + .25, 0), (W + .7, .34, D + .9), '#36505a', .10)
    for i in range(9):
        p.box((-3.72 + i * .93, H - .02, -z - .55), (.90, .10, 1.1), RED if i % 2 else CREAM, .03, rot=(-22, 0, 0))
    p.box((0, H + .85, -z - .1), (4.6, 1.0, .22), WOOD, .08)
    p.box((0, H + .85, -z - .2), (4.3, .76, .10), CREAM, .04)
    p.box((0, .60, -.55), (6.2, 1.0, .8), WOOD, .06)                          # mostrador, cara y=1.16
    p.box((0, 1.10, -.55), (6.5, .12, 1.0), WOOD_L, .04)
    for y in (1.5, 2.3):
        p.box((0, y, z - .35), (7.0, .08, .5), WOOD, .02)
    for i, c in enumerate((RED, YEL, BLU, GRN, ORA, STEEL, RED, BLU)):
        p.box((-3.1 + i * .88, 1.72 + (i % 2) * .8, z - .35), (.42, .36, .32), c, .06)
    return [p]


@model
def puesto_venta():
    """Caseta del comprador. La báscula es una losa aparte."""
    p = Part('body')
    p.box((0, .08, 0), (3.6, .16, 3.2), STONE, .05)
    p.box((0, .75, -1.2), (3.0, 1.2, .5), WOOD, .06)
    p.box((0, 1.38, -1.2), (3.3, .12, .8), WOOD_L, .04)
    p.box((0, 1.5, 1.3), (3.2, 2.9, .2), GRN, .05)
    for s in (-1, 1):
        p.box((s * 1.5, 1.5, -1.3), (.18, 2.9, .18), CREAM, .04)
        p.box((s * 1.55, 1.5, .4), (.16, 2.9, 1.7), GRN, .04)
    p.box((0, 3.05, 0), (4.0, .22, 3.6), '#36505a', .08)
    p.box((0, 3.62, -1.6), (2.6, .9, .18), YEL, .08)
    p.cyl((0, 3.62, -1.72), .32, .08, '#fff3c4', 'z', n=20, bevel=.02)
    return [p]


@model
def barrera():
    p = Part('body')
    for s in (-1, 1):
        p.box((s * 3.6, .8, 0), (.5, 1.6, .5), STONE, .08)
        p.box((s * 3.6, 1.68, 0), (.62, .16, .62), YEL, .05)
    a = Part('arm', (-3.6, 1.1, 0))
    for i in range(8):
        a.box((-3.06 + i * .875, 1.1, 0), (.87, .22, .14), RED if i % 2 else CREAM, .03)
    a.box((-3.6, 1.1, 0), (.3, .34, .34), DARK, .05)
    a.box((0, .62, 0), (6.6, .10, .08), STEEL, .02)
    for i in range(7):
        a.box((-3.0 + i, .85, 0), (.06, .5, .06), STEEL, .01)
    return [p, a]


def _tongue(b, y, z0, z1, w):
    """Lanza en V desde la caja (z1, semiancho w) hasta el cabezal (z0)."""
    import math
    L = math.hypot(z1 - z0, w)
    a = math.degrees(math.atan2(w, z1 - z0))
    for s in (-1, 1):
        b.box((s * w / 2, y, (z0 + z1) / 2), (.10, .12, L), DARK, .03, rot=(0, s * a, 0))
    b.box((0, y + .03, z0 + .06), (.20, .16, .36), STEEL, .05)


def _leg(y, z):
    g = Part('leg')
    g.cyl((0, y / 2 + .02, z), .045, y, STEEL, n=10)
    g.box((0, .04, z), (.24, .07, .24), DARK, .02)
    return g


@model
def remolque_ligero():
    b, C = Part('body'), '#e0a13a'
    b.box((0, .60, .35), (1.5, .12, 2.6), DARK, .03)
    b.box((0, .70, .35), (1.72, .08, 2.7), '#5b616c', .02)                    # suelo, cara superior y=.74
    for i in range(5):
        b.box((-.6 + i * .3, .742, .35), (.07, .015, 2.5), '#737a86', .005)
    for s in (-1, 1):
        b.box((s * .84, .93, .35), (.07, .38, 2.7), C, .03)
        b.box((s * .96, .84, .50), (.24, .07, .98), DARK, .03)                # guardabarros
        b.box((s * .70, .66, 1.72), (.22, .13, .06), RED, .02)
        for z in (-.95, .35, 1.62):
            b.box((s * .88, 1.08, z), (.05, .70, .10), '#b97f22', .02)
    b.box((0, .93, -.98), (1.72, .38, .07), C, .03)
    b.box((0, .93, 1.67), (1.72, .38, .07), C, .03)                           # portón cerrado
    b.box((0, 1.31, -.98), (1.68, .14, .05), WOOD, .015)
    _slats(b, .84, -1.0, 1.70, (1.31,), .14)
    _tongue(b, .50, -2.22, -.95, .55)
    return [b, _leg(.46, -1.75)] + [_wheel(f'wheel_{n}', (s * .97, .34, .50), .34, .20, CREAM) for n, s in (('l', -1), ('r', 1))]


def _logtrailer(color, z0, z1, axles, tongue, stakes):
    b = Part('body')
    b.box((0, .80, (z0 + z1) / 2), (1.0, .24, z1 - z0 - .3), DARK, .05)
    L, c = z1 - z0, (z0 + z1) / 2
    b.box((0, 1.05, c), (2.44, .14, L), '#5b616c', .04)                       # suelo, cara superior y=1.12
    for i in range(7):
        b.box((-.99 + i * .33, 1.122, c), (.09, .015, L - .2), WOOD_D, .005)
    b.box((0, 1.62, z0 + .06), (2.44, 1.0, .12), color, .05)
    for s in (-1, 1):
        b.box((s * 1.20, 1.02, c), (.08, .20, L), color, .03)
        for i in range(stakes):
            b.box((s * 1.19, 1.62, z0 + .7 + i * (L - 1.2) / (stakes - 1)), (.10, 1.05, .14), color, .03)
        b.box((s * 1.17, 1.62, z1 - .05), (.14, 1.08, .14), color, .03)
        b.box((s * .40, 1.62, z1 - .01), (.12, 1.02, .06), color, .02)
        b.box((s * 1.0, .95, z1 + .01), (.22, .14, .08), RED, .03)
    _slats(b, 1.17, z0 + .1, z1 - .02, (1.29, 1.62, 1.95), .22)
    _tongue(b, .72, tongue, z0 + .1, .5)
    parts = [b, _leg(.70, tongue + .75)]
    for i, z in enumerate(axles):
        for n, s in (('l', -1), ('r', 1)):
            parts.append(_wheel(f'wheel_{i}{n}', (s * .98, .5, z), .50, .36, CREAM))
    return parts


@model
def remolque_maderero(): return _logtrailer('#d9583f', -2.9, 3.2, (.75, 1.9), -4.35, 4)
@model
def remolque_gondola(): return _logtrailer('#7a5fb0', -4.3, 4.6, (.9, 2.1, 3.3), -5.85, 5)


@model
def cartel():
    p = Part('body')
    for s in (-1, 1):
        p.box((s * .75, .9, 0), (.14, 1.8, .14), WOOD_D, .04)
    p.box((0, 1.45, -.02), (1.9, 1.05, .12), WOOD, .05)
    p.box((0, 1.45, -.09), (1.68, .84, .05), CREAM, .03)
    return [p]


@model
def puente():
    """Tramo de 4 m de largo (Z) y 6 m de ancho; tablero en y=0."""
    p = Part('body')
    for i in range(10):
        p.box((0, -.08, -1.8 + i * .4), (6.0, .16, .385), WOOD_L if i % 2 else '#d6a363', .02, seg=1)
    for s in (-1, 1):
        p.box((s * 2.2, -.32, 0), (.35, .34, 4.0), WOOD_D, .04)
        p.box((s * 2.9, .85, 0), (.14, .14, 4.0), WOOD, .04)
        p.box((s * 2.9, .45, 0), (.10, .10, 4.0), WOOD, .03)
        for z in (-1.9, 0):
            p.box((s * 2.9, .4, z), (.18, 1.1, .18), WOOD_D, .04)
        p.cyl((s * 2.2, -3.2, 0), .28, 6.0, WOOD_D, n=12)
    return [p]


@model
def esquina_parcela():
    p = Part('body')
    p.box((0, .45, 0), (.18, .9, .18), CREAM, .04)
    p.box((0, .95, 0), (.24, .16, .24), ORA, .05)
    return [p]


if __name__ == '__main__':
    flt = sys.argv[1:]
    for name, fn in MODELS.items():
        if not flt or any(f in name for f in flt):
            save(os.path.join(OUT, name + '.glb'), fn(), ground=name not in ('puente',) and 'hacha' not in name and 'moto' not in name)
