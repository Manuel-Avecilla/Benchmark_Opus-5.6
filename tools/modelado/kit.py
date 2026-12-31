"""Mini-librería de modelado: primitivas biseladas con color por vértice y
oclusión ambiental horneada, exportadas a GLB sin texturas.

Convención = la de Godot: metros, +Y arriba, el frente mira a -Z.
"""
import json, math, random, struct
import bpy  # noqa: F401  (debe ir antes que bmesh: registra los módulos nativos)
import bmesh
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree


def hexc(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


class Part:
    """Conjunto de primitivas que acaba siendo un nodo con una malla."""

    def __init__(self, name, pivot=(0, 0, 0)):
        self.name, self.pivot = name, Vector(pivot)
        self.v, self.n, self.c, self.f = [], [], [], []

    def _add(self, bm, color, matrix, shade=0.0):
        bm.transform(matrix)
        bmesh.ops.triangulate(bm, faces=bm.faces[:])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        # normales ponderadas por área: caras planas limpias y biseles redondos
        base = len(self.v)
        acc = {v.index: Vector() for v in bm.verts}
        bm.verts.index_update()
        acc = [Vector() for _ in bm.verts]
        for f in bm.faces:
            a = f.calc_area()
            for v in f.verts:
                acc[v.index] += f.normal * a * a ** 0.5
        ys = [v.co.y for v in bm.verts]
        lo, hi = min(ys), max(ys)
        col = hexc(color) if isinstance(color, str) else color
        for v in bm.verts:
            self.v.append(v.co.copy())
            self.n.append(acc[v.index].normalized() if acc[v.index].length else Vector((0, 1, 0)))
            k = 1.0 - shade * (1 - (v.co.y - lo) / max(hi - lo, 1e-6))
            self.c.append(tuple(min(1, x * k) for x in col))
        for f in bm.faces:
            self.f.append(tuple(base + v.index for v in f.verts))
        bm.free()
        return self

    def box(self, center, size, color, bevel=0.05, rot=(0, 0, 0), top=(1, 1), seg=None, shade=0.0):
        """Caja de cantos redondos. `top` escala X/Z de la cara superior (troncos de pirámide)."""
        seg = seg or (3 if bevel >= .09 else 2 if bevel >= .03 else 1)
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts:
            if v.co.y > 0:
                v.co.x *= top[0]
                v.co.z *= top[1]
            v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
        b = min(bevel, min(size) * 0.45)
        if b > 0:
            bmesh.ops.bevel(bm, geom=bm.edges[:], offset=b, segments=seg, profile=0.5, affect='EDGES')
        return self._add(bm, color, self._m(center, rot), shade)

    def cyl(self, center, r, h, color, axis='y', r2=None, n=16, bevel=0.0, rot=(0, 0, 0), shade=0.0):
        bm = bmesh.new()
        r2 = r if r2 is None else r2
        prof = [(r, -h / 2), (r2, h / 2)]
        if bevel > 0:
            b = min(bevel, h * 0.45, r * 0.6, max(r2, 0.001) * 0.6)
            prof = [(r - b, -h / 2), (r - b * .3, -h / 2 + b * .3), (r, -h / 2 + b),
                    (r2, h / 2 - b), (r2 - b * .3, h / 2 - b * .3), (r2 - b, h / 2)]
        rings = []
        for rr, y in prof:
            rings.append([bm.verts.new((rr * math.cos(2 * math.pi * i / n), y, rr * math.sin(2 * math.pi * i / n))) for i in range(n)])
        for a, b in zip(rings, rings[1:]):
            for i in range(n):
                bm.faces.new((a[i], b[i], b[(i + 1) % n], a[(i + 1) % n]))
        for ring, y, s in ((rings[0], -h / 2, 1), (rings[-1], h / 2, -1)):
            if bevel > 0:
                bm.faces.new(ring if s == 1 else ring[::-1])
            else:  # tapa separada para conservar la arista viva
                cap = [bm.verts.new(v.co) for v in ring]
                bm.faces.new(cap if s == 1 else cap[::-1])
        ax = {'y': Matrix.Identity(4), 'x': Matrix.Rotation(math.pi / 2, 4, 'Z'), 'z': Matrix.Rotation(math.pi / 2, 4, 'X')}[axis]
        return self._add(bm, color, self._m(center, rot) @ ax, shade)

    def ball(self, center, size, color, sub=2, shade=0.0, rot=(0, 0, 0)):
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
        s = (size,) * 3 if isinstance(size, (int, float)) else size
        for v in bm.verts:
            v.co = Vector((v.co.x * s[0], v.co.y * s[1], v.co.z * s[2]))
        return self._add(bm, color, self._m(center, rot), shade)

    def prism(self, points, depth, color, center=(0, 0, 0), axis='x', bevel=0.03, rot=(0, 0, 0)):
        """Extruye un polígono 2D. axis='x': puntos (z, y). axis='z': puntos (x, y)."""
        bm = bmesh.new()
        def p(a, b, d):
            return (d, b, a) if axis == 'x' else (a, b, d)
        lo = [bm.verts.new(p(a, b, -depth / 2)) for a, b in points]
        hi = [bm.verts.new(p(a, b, depth / 2)) for a, b in points]
        bm.faces.new(lo)
        bm.faces.new(hi[::-1])
        k = len(points)
        for i in range(k):
            bm.faces.new((lo[i], hi[i], hi[(i + 1) % k], lo[(i + 1) % k]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        if bevel > 0:
            bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=3 if bevel >= .09 else 2, profile=0.5, affect='EDGES')
        return self._add(bm, color, self._m(center, rot))

    @staticmethod
    def _m(center, rot):
        rx, ry, rz = (math.radians(a) for a in rot)
        return Matrix.Translation(center) @ Matrix.Rotation(ry, 4, 'Y') @ Matrix.Rotation(rx, 4, 'X') @ Matrix.Rotation(rz, 4, 'Z')


def bake_ao(parts, ground=True, dist=0.8, rays=32, strength=0.42, floor=0.62):
    rnd = random.Random(7)
    dirs = []
    while len(dirs) < rays:
        d = Vector([rnd.uniform(-1, 1) for _ in range(3)])
        if 0.1 < d.length <= 1:
            dirs.append(d.normalized())
    vs, fs = [], []
    for p in parts:
        b = len(vs)
        vs += p.v
        fs += [tuple(b + i for i in f) for f in p.f]
    if ground:
        b = len(vs)
        vs += [Vector(q) for q in ((-50, -.002, -50), (50, -.002, -50), (50, -.002, 50), (-50, -.002, 50))]
        fs += [(b, b + 1, b + 2), (b, b + 2, b + 3)]
    tree = BVHTree.FromPolygons(vs, fs)
    for p in parts:
        for i, (v, n) in enumerate(zip(p.v, p.n)):
            occ = tot = 0.0
            o = v + n * 0.012
            for d in dirs:
                k = d.dot(n)
                if k < 0:
                    d, k = -d, -k
                tot += k
                hit = tree.ray_cast(o, d, dist)
                if hit[0] is not None:
                    occ += k * (1 - hit[3] / dist) ** 0.6
            ao = max(floor, 1 - strength * occ / tot)
            # tinte ligeramente cálido en la sombra
            c = p.c[i]
            p.c[i] = (c[0] * ao ** 0.92, c[1] * ao, c[2] * ao ** 1.02)


def save(path, parts, ao=True, **kw):
    if ao:
        bake_ao(parts, **kw)
    blob, views, accs, meshes, nodes = bytearray(), [], [], [], []

    def push(arr, target, ctype, typ, norm=False, mm=False):
        while len(blob) % 4:
            blob.append(0)
        views.append(dict(buffer=0, byteOffset=len(blob), byteLength=arr.nbytes, target=target))
        blob.extend(arr.tobytes())
        a = dict(bufferView=len(views) - 1, componentType=ctype, count=len(arr), type=typ)
        if norm:
            a['normalized'] = True
        if mm:
            a['min'], a['max'] = arr.min(0).tolist(), arr.max(0).tolist()
        accs.append(a)
        return len(accs) - 1

    tris = 0
    for p in parts:
        v = np.array([(q - p.pivot)[:] for q in p.v], '<f4')
        n = np.array([q[:] for q in p.n], '<f4')
        c = np.array([(*q, 1) for q in p.c])
        c = (np.clip(c, 0, 1) * 255 + .5).astype('u1')
        f = np.array(p.f, '<u4').reshape(-1)
        tris += len(p.f)
        prim = dict(attributes=dict(POSITION=push(v, 34962, 5126, 'VEC3', mm=True), NORMAL=push(n, 34962, 5126, 'VEC3'),
                                    COLOR_0=push(c, 34962, 5121, 'VEC4', True)), indices=push(f, 34963, 5125, 'SCALAR'), material=0)
        meshes.append(dict(name=p.name, primitives=[prim]))
        nodes.append(dict(name=p.name, mesh=len(meshes) - 1, translation=list(p.pivot)))
    j = dict(asset=dict(version='2.0', generator='lumber-kit'), scene=0, scenes=[dict(nodes=list(range(len(nodes))))], nodes=nodes,
             meshes=meshes, accessors=accs, bufferViews=views, buffers=[dict(byteLength=len(blob))],
             materials=[dict(name='prop', pbrMetallicRoughness=dict(metallicFactor=0, roughnessFactor=0.8))])
    js = json.dumps(j, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    while len(blob) % 4:
        blob.append(0)
    with open(path, 'wb') as fh:
        fh.write(struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(js) + 8 + len(blob)))
        fh.write(struct.pack('<I4s', len(js), b'JSON') + js)
        fh.write(struct.pack('<I4s', len(blob), b'BIN\0') + blob)
    print(f"{path.split('/')[-1]:28s} {tris:6d} tris")
