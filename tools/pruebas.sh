#!/usr/bin/env bash
# Compila todos los scripts y ejecuta la batería completa en paralelo (~15 s).
# Uso: tools/pruebas.sh [filtro…]   p. ej. tools/pruebas.sh vehiculo tutorial
set -uo pipefail
cd "$(dirname "$0")/../game"
[ -d .godot ] || timeout 120 godot --headless --import >/dev/null 2>&1
G="timeout 110 godot --headless --path . --fixed-fps 60"
O=$($G res://tests/check_scripts.tscn 2>&1)
if ! grep -q ' 0 con errores' <<<"$O"; then grep -E 'Error|MAL|at:' <<<"$O" | grep -v 'GDScript::reload$' | sort -u | head -40; exit 1; fi
grep 'con errores' <<<"$O"
D=$(mktemp -d); trap 'rm -rf "$D"' EXIT
if [ $# -gt 0 ]; then
  $G res://tests/run_tests.tscn -- "$@" >"$D/0" 2>&1
else
  # reparte los tests en cuatro procesos
  mapfile -t T < <(grep -oP '^func test_\K\w+' tests/run_tests.gd)
  for i in 0 1 2 3; do
    L=(); for j in "${!T[@]}"; do [ $((j % 4)) = $i ] && L+=("${T[$j]}"); done
    $G res://tests/run_tests.tscn -- "${L[@]}" >"$D/$i" 2>&1 &
  done; wait
fi
grep -hE '^(ok|MAL) |✗|SCRIPT ERROR|^     |RESULTADO' "$D"/* | sort -u
# un error de script cuenta como fallo aunque el test no lo compruebe
if grep -qE '✗|SCRIPT ERROR' "$D"/* || [ "$(grep -lE 'RESULTADO' "$D"/* | wc -l)" != "$(ls "$D" | wc -l)" ]; then echo "FALLA"; exit 1; fi
echo "TODO CORRECTO"
