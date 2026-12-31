#!/usr/bin/env bash
# Prepara Linux para trabajar en el proyecto: Godot 4.7.2, plantillas de exportación,
# firma de APK y Blender (módulo de Python) para los modelos. Se puede repetir sin problema.
# Uso: tools/setup_env.sh [--sin-modelado]
set -euo pipefail
VER=4.7.2
DEST=/opt/godot
TPL="$HOME/.local/share/godot/export_templates/$VER.stable"
BASE="https://github.com/godotengine/godot/releases/download/$VER-stable"
SUDO=; [ "$(id -u)" = 0 ] || SUDO=sudo

if ! command -v apksigner >/dev/null || ! command -v xvfb-run >/dev/null; then
  $SUDO apt-get update -qq
  $SUDO apt-get install -y -qq unzip curl ffmpeg xvfb apksigner zipalign aapt openjdk-17-jdk-headless mesa-vulkan-drivers
fi

if ! godot --version 2>/dev/null | grep -q "^$VER"; then
  $SUDO mkdir -p "$DEST"; T=$(mktemp -d)
  curl -fsSL -o "$T/g.zip" "$BASE/Godot_v$VER-stable_linux.x86_64.zip"
  curl -fsSL -o "$T/SHA512" "$BASE/SHA512-SUMS.txt"
  (cd "$T" && grep "Godot_v$VER-stable_linux.x86_64.zip" SHA512 | sed 's/Godot_v.*/g.zip/' | sha512sum -c -)
  $SUDO unzip -qo "$T/g.zip" -d "$DEST"
  $SUDO ln -sf "$DEST/Godot_v$VER-stable_linux.x86_64" /usr/local/bin/godot
  rm -rf "$T"
fi

if [ ! -f "$TPL/android_debug.apk" ]; then
  mkdir -p "$TPL"; T=$(mktemp -d)
  curl -fsSL -o "$T/t.tpz" "$BASE/Godot_v$VER-stable_export_templates.tpz"
  # solo lo necesario: el paquete completo ocupa más de 1 GB
  unzip -qoj "$T/t.tpz" templates/android_debug.apk templates/android_release.apk templates/version.txt -d "$TPL"
  rm -rf "$T"
fi

if [ "${1:-}" != "--sin-modelado" ]; then
  python3 -c 'import bpy, numpy, PIL' 2>/dev/null || pip install -q bpy numpy pillow
fi

cd "$(dirname "$0")/../game"
godot --headless --import >/dev/null 2>&1 || true
echo "Listo: $(godot --version)"
