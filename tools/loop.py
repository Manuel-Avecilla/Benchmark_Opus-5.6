"""Prepara la música de las persecuciones: entrada una vez y bucle sin empalme audible.
Uso: python3 tools/loop.py original.wav   (necesita numpy y ffmpeg)
El tema va a 133 pulsaciones por minuto; el tramo que mejor empalma son 14 compases. El fichero lleva, tras el final del bucle,
un segundo más que repite su principio: así da igual el desfase que añada el descodificador del navegador."""
import subprocess, sys, wave
import numpy as np

BARS, START, SPAN, FADE = 14, 15.6, 2.6, 0.03  # compases, dónde buscar el corte (s), margen y fundido
w = wave.open(sys.argv[1]); sr = w.getframerate()
x = np.frombuffer(w.readframes(w.getnframes()), "<i2").reshape(-1, w.getnchannels()) / 32768
m = x.mean(1)
near = lambda a, b: float(np.dot(a, b) / (np.linalg.norm(a) * np.linalg.norm(b) + 1e-9))
# separación exacta, a la muestra
i, n = int(START * sr), int(SPAN * sr); T0 = round(BARS * 4 * 60 / 133 * sr)
T = max(range(T0 - 480, T0 + 481), key=lambda t: near(m[i:i + n], m[i + t:i + t + n]))
# instante en que las dos ondas más se parecen
k = int(FADE * sr); a = max(range(i, i + n, 24), key=lambda p: near(m[p - k:p], m[p + T - k:p + T]) - 6 * abs(np.sqrt((m[p - k:p] ** 2).mean()) - np.sqrt((m[p + T - k:p + T] ** 2).mean())))
print("bucle", a / sr, (a + T) / sr, T / sr, "parecido en el corte", round(near(m[a - k:a], m[a + T - k:a + T]), 2))
b = a + T; out = x[:b + sr].copy(); t = np.linspace(0, 1, k)[:, None]
out[b - k:b] = x[b - k:b] * (1 - t) + x[a - k:a] * t
out[b:b + sr] = x[a:a + sr]
raw = (np.clip(out, -1, 1) * 32767).astype("<i2").tobytes()
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "s16le", "-ar", str(sr), "-ac", "2", "-i", "-", "-map_metadata", "-1", "-b:a", "128k", "public/music/persecucion.mp3"], input=raw, check=True)
