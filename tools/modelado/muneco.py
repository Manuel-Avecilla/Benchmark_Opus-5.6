#!/usr/bin/env python3
"""Genera el muñeco (malla única con esqueleto) de todos los personajes.

El cuerpo es una unión suave de cápsulas (campo de distancias) convertida en malla: así no hay
costuras entre brazos, tronco y cabeza y se dobla como un muñeco blando.
Los huesos son todos raíces: el juego coloca cada uno en coordenadas del cuerpo (ver character.gd).
Mira a -Z. Uso: python3 tools/modelado/muneco.py
"""
import json, os, struct
import numpy as np

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../game/assets/models/propios/muneco.glb')
H = .047         # lado de la rejilla

# hueso: (origen, [(a, b, radio a, radio b), ...]); las medidas las repite character.gd
def side(s):
    n = 'l' if s < 0 else 'r'
    return {
        'arm_' + n: ((s * .25, 1.10, 0), [((s * .21, 1.10, 0), (s * .43, .885, 0), .108, .096)]),
        'hand_' + n: ((s * .43, .885, 0), [((s * .43, .885, 0), (s * .60, .675, 0), .096, .092), ((s * .62, .65, 0), (s * .645, .62, 0), .125, .125)]),
        'leg_' + n: ((s * .135, .50, 0), [((s * .135, .47, 0), (s * .145, .27, 0), .135, .120)]),
        'foot_' + n: ((s * .145, .27, 0), [((s * .145, .27, 0), (s * .15, .12, 0), .120, .112), ((s * .15, .085, .03), (s * .155, .080, -.11), .095, .105)]),
    }

BONES = {
    'hips': ((0, .52, 0), [((0, .55, 0), (0, .66, 0), .275, .290)]),
    'chest': ((0, .74, 0), [((0, .80, 0), (0, 1.04, 0), .288, .250)]),
    'head': ((0, 1.20, 0), [((0, 1.34, 0), (0, 1.44, 0), .285, .280)]),
    **side(-1), **side(1),
}
NAMES = list(BONES)
# suavidad de la unión de cada hueso con el resto
SMOOTH = {'head': .13, 'arm_l': .07, 'arm_r': .07, 'leg_l': .05, 'leg_r': .05}


def capsule(p, a, b, ra, rb):
    a, b = np.array(a, float), np.array(b, float)
    ab = b - a
    t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1)
    return np.linalg.norm(p - a - t[..., None] * ab, axis=-1) - (ra + (rb - ra) * t)


def smin(a, b, k):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def bone_dist(p, n):
    d = None
    for q in BONES[n][1]:
        c = capsule(p, *q)
        d = c if d is None else smin(d, c, .05)
    return d


def sdf(p):
    d = None
    for n in NAMES:
        b = bone_dist(p, n)
        d = b if d is None else smin(d, b, SMOOTH.get(n, .06))
    return d


def grad(p, e=.004):
    g = np.stack([sdf(p + np.eye(3)[i] * e) - sdf(p - np.eye(3)[i] * e) for i in range(3)], -1)
    return g / np.linalg.norm(g, axis=-1, keepdims=True)


def surface_nets(lo, hi):
    ax = [np.arange(lo[i], hi[i], H) for i in range(3)]
    P = np.stack(np.meshgrid(*ax, indexing='ij'), -1)
    inside = sdf(P) < 0
    n = np.array(inside.shape) - 1
    occ = sum(inside[i:i + n[0], j:j + n[1], k:k + n[2]].astype(int) for i in (0, 1) for j in (0, 1) for k in (0, 1))
    cells = np.argwhere((occ > 0) & (occ < 8))
    ids = -np.ones(n, int)
    ids[tuple(cells.T)] = np.arange(len(cells))
    v = np.array(lo) + (cells + .5) * H
    for _ in range(6):                               # proyecta los vértices sobre la superficie
        v = v - grad(v) * sdf(v)[:, None]
    quads = []
    for a in range(3):
        b, c = (a + 1) % 3, (a + 2) % 3
        s0 = [slice(None)] * 3; s1 = [slice(None)] * 3
        s0[a], s1[a] = slice(0, -1), slice(1, None)
        e = np.argwhere(inside[tuple(s0)] != inside[tuple(s1)])
        e = e[(e[:, b] > 0) & (e[:, c] > 0)]
        db, dc = np.eye(3, dtype=int)[b], np.eye(3, dtype=int)[c]
        q = np.stack([ids[tuple((e - o).T)] for o in (0 * db, db, db + dc, dc)], -1)
        flip = ~inside[tuple(e.T)]
        q[flip] = q[flip][:, ::-1]
        quads.append(q)
    q = np.concatenate(quads)
    f = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])
    # orientación: hacia fuera
    m = v[f].mean(1)
    nn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    bad = (nn * grad(m)).sum(1) < 0
    f[bad] = f[bad][:, ::-1]
    return v, f


def main():
    v, f = surface_nets((-.86, -.10, -.42), (.86, 1.84, .42))
    v[:, 1] = np.maximum(v[:, 1], .0)                # suela plana
    n = grad(v)
    w = np.stack([np.exp(-np.maximum(bone_dist(v, b), -.03) / .032) for b in NAMES], -1)
    top = np.argsort(-w, 1)[:, :4]
    ww = np.take_along_axis(w, top, 1)
    ww /= ww.sum(1, keepdims=True)
    # sombra propia muy ligera hacia los pies
    k = .90 + .10 * np.clip(v[:, 1] / .7, 0, 1)
    col = (np.stack([k, k, k, np.ones_like(k)], -1) * 255).astype('u1')
    blob, views, accs = bytearray(), [], []

    def push(a, ctype, typ, target=None, norm=False, mm=False):
        while len(blob) % 4:
            blob.append(0)
        views.append(dict(buffer=0, byteOffset=len(blob), byteLength=a.nbytes, **(dict(target=target) if target else {})))
        blob.extend(a.tobytes())
        accs.append(dict(bufferView=len(views) - 1, componentType=ctype, count=len(a), type=typ, **(dict(normalized=True) if norm else {}),
                         **(dict(min=a.min(0).tolist(), max=a.max(0).tolist()) if mm else {})))
        return len(accs) - 1

    at = dict(POSITION=push(v.astype('<f4'), 5126, 'VEC3', 34962, mm=True), NORMAL=push(n.astype('<f4'), 5126, 'VEC3', 34962),
              COLOR_0=push(col, 5121, 'VEC4', 34962, True), JOINTS_0=push(top.astype('u1'), 5121, 'VEC4', 34962),
              WEIGHTS_0=push(ww.astype('<f4'), 5126, 'VEC4', 34962))
    idx = push(f.astype('<u4').reshape(-1), 5125, 'SCALAR', 34963)
    inv = np.tile(np.eye(4, dtype='<f4'), (len(NAMES), 1, 1))
    for i, b in enumerate(NAMES):
        inv[i, 3, :3] = -np.array(BONES[b][0])       # por columnas
    ib = push(inv.reshape(-1, 16).astype('<f4'), 5126, 'MAT4')
    nb = len(NAMES)
    nodes = [dict(name=b, translation=list(BONES[b][0])) for b in NAMES]
    nodes += [dict(name='rig', children=list(range(nb))), dict(name='cuerpo', mesh=0, skin=0)]
    j = dict(asset=dict(version='2.0', generator='lumber-muneco'), scene=0, scenes=[dict(nodes=[nb, nb + 1])], nodes=nodes,
             meshes=[dict(name='cuerpo', primitives=[dict(attributes=at, indices=idx)])], skins=[dict(joints=list(range(nb)), inverseBindMatrices=ib)],
             accessors=accs, bufferViews=views, buffers=[dict(byteLength=len(blob))])
    js = json.dumps(j, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    while len(blob) % 4:
        blob.append(0)
    with open(OUT, 'wb') as fh:
        fh.write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(blob)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(blob), b'BIN\0') + blob)
    print(f'muneco.glb {len(v)} vértices, {len(f)} triángulos')


main()
