#!/usr/bin/env python3
"""Descarga assets libres desde el registro npm (versiones fijadas) y copia al
proyecto SOLO lo que se usa. Es idempotente.

Uso: python3 tools/importar_assets.py [carpeta_cache]
Requiere: numpy, ffmpeg. No ejecuta código de los paquetes: solo extrae ficheros.
"""
import io, json, os, shutil, struct, subprocess, sys, tarfile, urllib.request, wave
import numpy as np

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
GAME = os.path.join(ROOT, 'game/assets')
CACHE = sys.argv[1] if len(sys.argv) > 1 else os.path.expanduser('~/.cache/lumber-assets')
PKGS = {
    'modelos': ('@nice2dev/assets-3d-games', '1.1.0'),   # KayKit, CC0 1.0
    'sonidos': ('game-sound-effects', '0.2.6'),          # Kenney/OGA/Freesound, CC0 1.0
    'iconos': ('@iconify-json/game-icons', '1.2.4'),     # game-icons.net, CC BY 3.0
    'tabler': ('@tabler/icons', '3.65.0'),               # MIT
    'fuente': ('@fontsource/fredoka', '6.0.1'),          # OFL 1.1
}


def fetch(key):
    name, ver = PKGS[key]
    dst = os.path.join(CACHE, key + '-' + ver)
    if not os.path.isdir(dst):
        url = f"https://registry.npmjs.org/{name}/-/{name.split('/')[-1]}-{ver}.tgz"
        data = urllib.request.urlopen(url).read()
        with tarfile.open(fileobj=io.BytesIO(data)) as t:
            t.extractall(dst, filter='data')
    return os.path.join(dst, 'package')


def out(*p):
    d = os.path.join(GAME, *p)
    os.makedirs(os.path.dirname(d), exist_ok=True)
    return d


DT = {5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}
NC = dict(SCALAR=1, VEC2=2, VEC3=3, VEC4=4, MAT4=16)


def dequantize(src, dst):
    """Godot no admite KHR_mesh_quantization: pasa los atributos de vértice a float."""
    b = open(src, 'rb').read()
    n = struct.unpack('<I', b[12:16])[0]
    j, blob = json.loads(b[20:20 + n]), b[28 + n:]
    vert = {a for m in j.get('meshes', []) for p in m['primitives'] for k, a in p['attributes'].items() if k.split('_')[0] in ('POSITION', 'NORMAL', 'TEXCOORD', 'TANGENT')}
    out_b, views = bytearray(), []
    for i, a in enumerate(j['accessors']):
        v = j['bufferViews'][a['bufferView']]
        dt, c = np.dtype(DT[a['componentType']]), NC[a['type']]
        off, item = v.get('byteOffset', 0) + a.get('byteOffset', 0), dt.itemsize * c
        st = v.get('byteStride', item)
        raw = np.frombuffer(blob, 'u1', st * (a['count'] - 1) + item, off)
        arr = np.lib.stride_tricks.as_strided(raw, (a['count'], item), (st, 1)).copy().view(dt).reshape(a['count'], c)
        if i in vert and a['componentType'] != 5126:
            f = arr.astype('f4')
            if a.pop('normalized', False):
                f = np.maximum(f / np.iinfo(dt).max, -1)
            arr = f.astype('<f4')
            a['componentType'] = 5126
            if 'min' in a:
                a['min'], a['max'] = arr.min(0).tolist(), arr.max(0).tolist()
        while len(out_b) % 4:
            out_b.append(0)
        nv = dict(buffer=0, byteOffset=len(out_b))
        data = arr.tobytes()
        if 'target' in v and arr.dtype.itemsize * c % 4:      # los atributos de vértice van alineados a 4
            it = arr.dtype.itemsize * c
            pad = -it % 4
            data = b''.join(arr[k].tobytes() + b'\0' * pad for k in range(len(arr))) if v['target'] == 34962 else data
            if v['target'] == 34962:
                nv['byteStride'] = it + pad
        nv['byteLength'] = len(data)
        if 'target' in v:
            nv['target'] = v['target']
        out_b += data
        views.append(nv)
        a['bufferView'] = i
        a.pop('byteOffset', None)
    j['bufferViews'] = views
    for k in ('extensionsUsed', 'extensionsRequired'):
        if k in j:
            j[k] = [e for e in j[k] if e != 'KHR_mesh_quantization']
            if not j[k]:
                del j[k]
    while len(out_b) % 4:
        out_b.append(0)
    j['buffers'] = [dict(byteLength=len(out_b))]
    js = json.dumps(j, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    with open(dst, 'wb') as fh:
        fh.write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(out_b)) + struct.pack('<I4s', len(js), b'JSON') + js)
        fh.write(struct.pack('<I4s', len(out_b), b'BIN\0') + out_b)


# ------------------------------------------------------------------ modelos
src = os.path.join(fetch('modelos'), 'files')
for f in ['kaykit-adventurers/' + n + e for n in ('engineer', 'ranger', 'rogue') for e in ('.glb', '_texture.png')] + \
        ['kaykit-animations/rig-medium-' + n + '.glb' for n in ('general', 'movement-basic', 'tools', 'simulation', 'combat-melee')] + \
        ['kaykit-forest/' + n for n in ['forest_texture.png'] + [x + '.glb' for x in (
            'rock-1-j rock-1-k rock-1-m rock-1-n rock-1-p rock-2-a rock-2-d rock-2-g rock-3-a rock-3-g rock-3-k rock-3-r '
            'bush-1-b bush-1-e bush-1-f bush-1-g bush-2-d bush-2-f grass-1-c-singlesided grass-1-d-singlesided '
            'grass-2-c-singlesided grass-2-d-singlesided').split()]]:
    (dequantize if f.endswith('.glb') else shutil.copy)(os.path.join(src, f), out('models/kaykit', os.path.basename(f)))

# ------------------------------------------------------------------ sonidos
snd = os.path.join(fetch('sonidos'), 'public/sounds')
SFX = {  # nombre en el juego: (origen, segundos máx.)
    **{f'hacha_{i}': (f'impact-sounds/impactWood_heavy_00{i}', 1) for i in range(5)},
    **{f'golpe_{i}': (f'impact-sounds/impactWood_medium_00{i}', 1) for i in range(5)},
    **{f'golpe_suave_{i}': (f'impact-sounds/impactWood_light_00{i}', 1) for i in range(5)},
    **{f'paso_{i}': (f'impact-sounds/footstep_grass_00{i}', 1) for i in range(5)},
    **{f'paso_madera_{i}': (f'impact-sounds/footstep_wood_00{i}', 1) for i in range(5)},
    **{f'hojas_{i}': (f'opengameart/leaves-{i + 1}', 2.5) for i in range(3)},
    **{f'pajaro_{i}': (f'opengameart/bird-{i + 1}', 5) for i in range(5)},
    **{f'martillo_{i}': (f'opengameart/hammer-{i + 1}', 1.2) for i in range(3)},
    'crujido_0': ('opengameart/twig_snap-1', 1), 'crujido_1': ('opengameart/twig_snap-2', 1),
    **{f'cadena_{i}': (f'opengameart/chain-{i + 2}', 1) for i in range(3)},
    'bosque': ('opengameart/forest-1', 15), 'viento': ('opengameart/wind-4', 15), 'caja': ('opengameart/cash-1', 2), 'monedas': ('rpg-audio/handleCoins', 2),
    'arranque': ('opengameart/car_start-1', 3), 'claxon': ('opengameart/car_horn-1', 1.5),
    'clic': ('interface-sounds/click_002', 1), 'coger': ('interface-sounds/pluck_001', 1), 'soltar': ('interface-sounds/drop_002', 1),
    'error': ('interface-sounds/error_004', 1), 'ok': ('interface-sounds/confirmation_002', 1),
    'abrir': ('interface-sounds/open_002', 1), 'cerrar': ('interface-sounds/close_002', 1),
    'desbloqueo': ('music-jingles/jingles_PIZZI07', 3), 'logro': ('music-jingles/jingles_PIZZI10', 3), 'silbido': ('opengameart/whoosh-1', .6),
    'puerta': ('opengameart/lever-1', 1),
}
LOOP = 1.5   # s de fundido cruzado para que los bucles de ambiente no tengan costura
OGG = ['-ac', '1', '-ar', '44100', '-c:a', 'libvorbis', '-fflags', '+bitexact', '-flags:a', '+bitexact', '-map_metadata', '-1', '-q:a', '3']
for name, (p, mx) in SFX.items():
    src, dst = f'{snd}/{p}.mp3', out('audio', name + '.ogg')
    if name not in ('bosque', 'viento'):
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', src, '-t', str(mx), *OGG, dst], check=True)
        continue
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', src, '-t', str(mx), '-ac', '1', '-ar', '44100', '-f', 'f32le', '-'], check=True, capture_output=True).stdout
    a, n = np.frombuffer(raw, '<f4').copy(), int(44100 * LOOP)
    k = np.linspace(0, np.pi / 2, n)
    a[:n] = a[:n] * np.sin(k) + a[-n:] * np.cos(k)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', '44100', '-ac', '1', '-i', '-', *OGG, dst], input=a[:-n].astype('<f4').tobytes(), check=True)

# ---- bucles sintetizados (propios, sin costuras: todo armónico entero del periodo)
SR, rng = 22050, np.random.default_rng(3)


def loop_noise(n, lo, hi):
    f = np.zeros(n // 2 + 1, complex)
    fr = np.fft.rfftfreq(n, 1 / SR)
    m = (fr >= lo) & (fr <= hi)
    f[m] = np.exp(2j * np.pi * rng.random(m.sum())) / np.sqrt(np.maximum(fr[m], 40))
    x = np.fft.irfft(f, n)
    return x / np.abs(x).max()


def engine(name, hz, secs, rough, bright, noise):
    n = int(SR * secs)
    t = np.arange(n) / SR
    hz = round(hz * secs) / secs
    x = sum(np.sin(2 * np.pi * hz * k * t + rng.random() * 6.28) / k ** bright for k in range(1, 26) if hz * k < SR / 2.3)
    am = 1 + rough * np.sin(2 * np.pi * (hz / 2) * t) + rough * .5 * np.sin(2 * np.pi * round(3 * secs) / secs * t)
    x = np.tanh(1.6 * x / np.abs(x).max() * am) + noise * loop_noise(n, 300, 6000)
    wav(name, x)


def wav(name, x, peak=.72):
    x = (x / np.abs(x).max() * peak * 32767).astype('<i2')
    with wave.open(out('audio', name + '.wav'), 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(x.tobytes())


engine('sierra_ralenti', 62, 1.5, .55, 1.0, .18)
engine('sierra_corte', 148, 1.5, .35, .75, .55)
engine('motor', 38, 2.0, .45, 1.25, .10)
engine('maquina', 48, 2.0, .25, 1.5, .30)
n = int(SR * 2)
wav('cinta', loop_noise(n, 80, 900) * (1 + .5 * np.sin(2 * np.pi * 8 * np.arange(n) / SR)), .5)
for i in range(3):  # murmullos de los personajes
    parts = []
    for s in range(rng.integers(3, 6)):
        d = rng.uniform(.09, .17); m = int(SR * d); t = np.arange(m) / SR
        f0 = rng.uniform(115, 165) * (1 + .12 * np.sin(np.pi * t / d))
        ph = 2 * np.pi * np.cumsum(f0) / SR
        F1, F2 = rng.uniform(300, 700), rng.uniform(900, 1700)
        v = sum(np.sin(k * ph) * (np.exp(-((k * 140 - F1) / 160) ** 2) + .5 * np.exp(-((k * 140 - F2) / 220) ** 2) + .05) for k in range(1, 18))
        parts += [v * np.sin(np.pi * t / d) ** .7, np.zeros(int(SR * rng.uniform(.01, .05)))]
    wav(f'murmullo_{i}', np.concatenate(parts), .6)

# ------------------------------------------------------------------ iconos
gi = json.load(open(os.path.join(fetch('iconos'), 'icons.json')))
ICON = dict(hacha='wood-axe', motosierra='chainsaw', tronco='log', tablon='planks', viga='wood-beam', astillas='wood-pile', rama='tree-branch',
            pino='pine-tree', bosque='forest', tocon='axe-in-stump', camion='truck', volante='steering-wheel', grua='cargo-crane', mano='hand', agarrar='grab',
            monedas='two-coins', dinero='coins', vender='receive-money', pagar='pay-money', tienda='shop', carrito='shopping-cart', candado='padlock',
            abierto='padlock-open', fabrica='factory', almacen='warehouse', martillo='claw-hammer', engranaje='cog', sierra='circular-sawblade', prensa='anvil-impact',
            casa='wood-cabin', puerta='wooden-door', pared='brick-wall', ventana='window', escalera='stairs', valla='wooden-fence', farol='street-light',
            suelo='floor-hatch', techo='family-house', pilar='ionic-column', brote='tree-growth', saco='swap-bag', peso='weight', estrella='round-star', bandera='flying-flag', puente='wooden-pier',
            claxon='bugle-call', caja='wooden-crate', maceta='flower-pot', banco='park-bench', roble='oak', parcela='field', plano='scroll-unfurled', briqueta='brick-pile', remolque='old-wagon', pajaro='hummingbird')
missing = []
for k, v in ICON.items():
    ic = gi['icons'].get(v)
    if not ic:
        missing.append((k, v)); continue
    body = ic['body'].replace('currentColor', '#ffffff')
    open(out('icons', k + '.svg'), 'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 512 512">{body}</svg>\n')
tb = os.path.join(fetch('tabler'), 'icons')
TAB = dict(ok='check', cancelar='x', girar='rotate-clockwise', pausa='player-pause', continuar='player-play', ajustes='settings', atras='arrow-back-up', borrar='trash',
           arriba='chevron-up', abajo='chevron-down', izquierda='chevron-left', derecha='chevron-right', sonido='volume', silencio='volume-off', camara='camera-rotate',
           flecha='filled/arrow-big-down-line', info='info-circle', guardar='device-floppy', filtro='filter', regla='ruler-measure', enderezar='refresh-alert', capas='stack-2',
           salir='door-exit', freno='filled/arrow-big-down', gas='filled/arrow-big-up', grafico='sparkles', reiniciar='restore', soltar='arrow-bar-to-down', intercambio='switch-3',
           rumbo='filled/navigation', inclinar='angle', enganchar='link', desenganchar='unlink')
for k, v in TAB.items():
    p = f"{tb}/{v if '/' in v else 'outline/' + v}.svg"
    if not os.path.exists(p):
        missing.append((k, v)); continue
    s = open(p).read().replace('currentColor', '#ffffff').replace('width="24"', 'width="128"', 1).replace('height="24"', 'height="128"', 1).replace('stroke-width="2"', 'stroke-width="2.6"')
    open(out('icons', k + '.svg'), 'w').write(s[s.index('<svg'):])
print('iconos sin equivalencia:', missing or 'ninguno')

# ------------------------------------------------------------------ fuente
fz = os.path.join(fetch('fuente'), 'files')
for w in (500, 700):
    shutil.copy(f'{fz}/fredoka-latin-{w}-normal.woff2', out('fonts', f'fredoka-{w}.woff2'))
shutil.copy(os.path.join(fetch('fuente'), 'LICENSE'), out('fonts', 'OFL.txt'))
