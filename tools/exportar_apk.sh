#!/usr/bin/env bash
# Genera build/lumber-simulator.apk (arm64) firmado con una clave de depuración local.
# Uso: tools/exportar_apk.sh [debug|release]
# Con LUMBER_KEYSTORE, LUMBER_KEY_ALIAS y LUMBER_KEY_PASS se firma con tu propia clave.
set -euo pipefail
MODE=${1:-release}
ROOT=$(cd "$(dirname "$0")/.." && pwd)
SDK="$HOME/.cache/lumber-sdk"
KS=${LUMBER_KEYSTORE:-$HOME/.android/lumber-debug.keystore}
ALIAS=${LUMBER_KEY_ALIAS:-androiddebugkey}
PASS=${LUMBER_KEY_PASS:-android}
JAVA=$(dirname "$(dirname "$(readlink -f "$(command -v keytool)")")")

# Godot exige una carpeta con forma de SDK; para empaquetar solo usa apksigner.
mkdir -p "$SDK/build-tools/35.0.0" "$SDK/platform-tools" "$ROOT/build" "$(dirname "$KS")"
ln -sf "$(command -v apksigner)" "$SDK/build-tools/35.0.0/apksigner"
[ -e "$SDK/platform-tools/adb" ] || { command -v adb >/dev/null && ln -sf "$(command -v adb)" "$SDK/platform-tools/adb" || { printf '#!/bin/sh\nexit 0\n' > "$SDK/platform-tools/adb"; chmod +x "$SDK/platform-tools/adb"; }; }
[ -f "$KS" ] || keytool -genkeypair -keystore "$KS" -storepass "$PASS" -keypass "$PASS" -alias "$ALIAS" -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Lumber Debug,O=Lumber,C=ES" 2>/dev/null

CFG="$HOME/.config/godot/editor_settings-4.7.tres"
mkdir -p "$(dirname "$CFG")"
[ -f "$CFG" ] || printf '[gd_resource type="EditorSettings" format=3]\n\n[resource]\n' > "$CFG"
python3 - "$CFG" "$SDK" "$JAVA" <<'P'
import re, sys
f, sdk, java = sys.argv[1:]
s = open(f).read()
for k, v in (('export/android/android_sdk_path', sdk), ('export/android/java_sdk_path', java)):
    s = re.sub(r'^%s = .*\n' % re.escape(k), '', s, flags=re.M)
    s = s.rstrip('\n') + f'\n{k} = "{v}"\n'
open(f, 'w').write(s)
P

export GODOT_ANDROID_KEYSTORE_DEBUG_PATH=$KS GODOT_ANDROID_KEYSTORE_DEBUG_USER=$ALIAS GODOT_ANDROID_KEYSTORE_DEBUG_PASSWORD=$PASS
export GODOT_ANDROID_KEYSTORE_RELEASE_PATH=$KS GODOT_ANDROID_KEYSTORE_RELEASE_USER=$ALIAS GODOT_ANDROID_KEYSTORE_RELEASE_PASSWORD=$PASS
APK="$ROOT/build/lumber-simulator.apk"
rm -f "$APK"
cd "$ROOT/game"
timeout 200 godot --headless --path . "--export-$MODE" "Android" "$APK" 2>&1 | grep -E "ERROR|WARNING|error" || true
[ -f "$APK" ] || { echo "No se generó el APK"; exit 1; }
apksigner verify --print-certs "$APK" | head -1
aapt dump badging "$APK" 2>/dev/null | grep -E "^package|sdkVersion|targetSdk|native-code|uses-permission|launchable" | cut -c1-110 || true
ls -lh "$APK" | awk '{print $5, $9}'
