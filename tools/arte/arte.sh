#!/usr/bin/env bash
# Regenera portada e iconos a partir de los modelos del juego.
set -euo pipefail
cd "$(dirname "$0")/../../game"
D=$(mktemp -d); trap 'rm -rf "$D"' EXIT
timeout 110 xvfb-run -a -s "-screen 0 2560x1440x24" godot --path . --rendering-method mobile --fixed-fps 60 --resolution 2560x1440 res://tests/shot.tscn -- guion="$PWD/../tools/arte/portada.gd" salida="$D" 2>&1 | grep -E "SCRIPT|ERROR:|captura" || true
python3 ../tools/arte/iconos.py "$D"
