#!/usr/bin/env python3
"""Servidor MCP del proyecto (stdio, sin dependencias).

Da al asistente las operaciones habituales del juego: probar, compilar, capturar, medir,
simular la economía, hornear el mundo, regenerar modelos y exportar el APK.
"""
import base64
import json
import os
import subprocess
import sys
import tempfile

RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
JUEGO = os.path.join(RAIZ, 'game')
MAX = 12000


def correr(cmd, limite=120, cwd=RAIZ):
    try:
        r = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True, timeout=limite)
    except subprocess.TimeoutExpired:
        return f'Superó el límite de {limite} s', True
    except FileNotFoundError as e:
        return f'Falta {e.filename}: ejecuta tools/setup_env.sh', True
    txt = (r.stdout + r.stderr).strip()
    return (txt if len(txt) <= MAX else '…' + txt[-MAX:]) or '(sin salida)', r.returncode != 0


def godot(escena, limite=110):
    return correr(['godot', '--headless', '--path', JUEGO, '--fixed-fps', '60', f'res://{escena}'], limite)


def probar(a):
    return correr(['tools/pruebas.sh', *a.get('filtros', [])], 240)


def capturar(a):
    """Lleva al jugador a un punto, ejecuta código opcional y devuelve la imagen."""
    prep = '\n'.join('\t' + l for l in a.get('codigo', 'pass').splitlines())
    guion = (f'extends RefCounted\nfunc run(t):\n\tawait t.go({float(a.get("x", -24))}, {float(a.get("z", 115))}, '
             f'{float(a.get("giro", 0))}, {float(a.get("inclinacion", 0.45))}, {float(a.get("distancia", 9))})\n'
             f'{prep}\n\tawait t.wait(0.4)\n\tawait t.shot("captura")\n')
    with tempfile.TemporaryDirectory() as d:
        g = os.path.join(d, 'guion.gd')
        open(g, 'w').write(guion)
        txt, _ = correr(['tools/captura.sh', g, d], 130)
        p = os.path.join(d, 'captura.png')
        if not os.path.exists(p):
            return txt, True
        return [{'type': 'image', 'data': base64.b64encode(open(p, 'rb').read()).decode(), 'mimeType': 'image/png'},
                {'type': 'text', 'text': txt}], False


def modelos(a):
    t, e = correr(['python3', 'tools/modelado/modelos.py', *([a['filtro']] if a.get('filtro') else [])], 120)
    if e:
        return t, e
    i, e = correr(['godot', '--headless', '--path', JUEGO, '--import'], 120)
    return t + ('\nreimportado' if not e else '\n' + i), e


def T(desc, fn, **props):
    req = [k for k, v in props.items() if v.pop('obligatorio', False)]
    return {'desc': desc, 'fn': fn, 'schema': {'type': 'object', 'properties': props, 'required': req}}


HERR = {
    'probar': T('Compila todos los scripts y ejecuta la batería de pruebas del juego real sin pantalla. Con filtros solo los tests cuyo nombre los contenga.', probar,
                filtros={'type': 'array', 'items': {'type': 'string'}}),
    'capturar': T('Captura de pantalla del juego en un punto del mundo (x, z en metros). `codigo`: GDScript que se ejecuta antes, con `t`, `Game`, `DB`.', capturar,
                  x={'type': 'number'}, z={'type': 'number'}, giro={'type': 'number', 'description': 'rad'}, inclinacion={'type': 'number', 'description': 'rad, 0.12-1.25'},
                  distancia={'type': 'number'}, codigo={'type': 'string'}),
    'economia': T('Simula el ritmo de progreso con los precios actuales de DB: monedas/min y duración de cada etapa.', lambda a: godot('tests/balance.tscn')),
    'estres_fisica': T('Mide el coste de la física con 0-400 troncos.', lambda a: godot('tests/stress.tscn')),
    'hornear_mundo': T('Regenera assets/world/world.res tras cambiar geo_map.gd, zonas o especies.', lambda a: godot('src/world/bake.tscn')),
    'generar_modelos': T('Regenera los modelos 3D propios (GLB) con Blender y los reimporta.', modelos, filtro={'type': 'string', 'description': 'parte del nombre'}),
    'exportar_apk': T('Genera y verifica build/lumber-simulator.apk.', lambda a: correr(['tools/exportar_apk.sh', a.get('modo', 'release')], 240),
                      modo={'type': 'string', 'enum': ['debug', 'release']}),
}


def responder(m):
    met, i = m.get('method'), m.get('id')
    if i is None:
        return None
    if met == 'initialize':
        v = m.get('params', {}).get('protocolVersion', '2025-06-18')
        res = {'protocolVersion': v, 'capabilities': {'tools': {}}, 'serverInfo': {'name': 'lumber', 'version': '1.0.0'}}
    elif met == 'ping':
        res = {}
    elif met == 'tools/list':
        res = {'tools': [{'name': k, 'description': h['desc'], 'inputSchema': h['schema']} for k, h in HERR.items()]}
    elif met == 'tools/call':
        p = m.get('params', {})
        h = HERR.get(p.get('name'))
        if not h:
            return {'jsonrpc': '2.0', 'id': i, 'error': {'code': -32602, 'message': 'herramienta desconocida'}}
        try:
            out, err = h['fn'](p.get('arguments') or {})
        except Exception as e:  # noqa: BLE001 - el fallo se devuelve al cliente
            out, err = f'{type(e).__name__}: {e}', True
        res = {'content': out if isinstance(out, list) else [{'type': 'text', 'text': out}], 'isError': err}
    else:
        return {'jsonrpc': '2.0', 'id': i, 'error': {'code': -32601, 'message': f'método no soportado: {met}'}}
    return {'jsonrpc': '2.0', 'id': i, 'result': res}


for linea in sys.stdin:
    if linea.strip():
        r = responder(json.loads(linea))
        if r:
            print(json.dumps(r, ensure_ascii=False), flush=True)
