#!/usr/bin/env bash
# Captura el juego sin pantalla ni GPU. Uso: tools/captura.sh guion.gd [carpeta] [ancho x alto]
# El guion es un RefCounted con `func run(t)`: t.go(x, z, yaw, pitch, dist), t.wait(s), t.shot("nombre").
# RENDER=gl_compatibility va mucho más rápido, pero los colores fieles son los de mobile.
set -euo pipefail
S=$(realpath "$1"); D=$(realpath -m "${2:-capturas}"); R=${3:-1280x720}
mkdir -p "$D"; cd "$(dirname "$0")/../game"
timeout "${LIMITE:-120}" xvfb-run -a -s "-screen 0 ${R}x24" godot --path . --rendering-method "${RENDER:-mobile}" --resolution "$R" \
  --audio-driver Dummy --fixed-fps 60 res://tests/shot.tscn -- "guion=$S" "salida=$D" 2>&1 | grep -E 'captura|SCRIPT ERROR|at: ' || true
ls -1 "$D"/*.png
