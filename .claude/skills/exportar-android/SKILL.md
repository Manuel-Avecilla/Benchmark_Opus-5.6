---
name: exportar-android
description: "Genera, firma y verifica el APK de Android del juego. Úsala cuando se pida una versión para instalar en el móvil o publicar."
---

1. `tools/pruebas.sh` debe terminar en TODO CORRECTO.
2. Sube `version/code` y `version/name` en `game/export_presets.cfg`, y `config/version` en `project.godot`.
3. `tools/exportar_apk.sh`. Crea `build/lumber-simulator.apk` e imprime firma, versión y permisos. Solo debe pedir `VIBRATE`.

**Firma.** Sin configurar, usa una clave de depuración local. Android rechaza actualizar una aplicación firmada con otra clave: si se generó en otro equipo hay que desinstalar antes, y se pierde la partida. Para conservarla usa siempre la misma clave con `LUMBER_KEYSTORE`, `LUMBER_KEY_ALIAS` y `LUMBER_KEY_PASS`. Nunca subas la clave al repositorio.

**Google Play** exige AAB: hace falta instalar el SDK de Android, activar `gradle_build/use_gradle_build` y poner `gradle_build/export_format=1`. No está configurado.

Un APK correcto no demuestra que vaya fluido: pide las comprobaciones de la fase 6 de `docs/FASES.md` en un teléfono real.
