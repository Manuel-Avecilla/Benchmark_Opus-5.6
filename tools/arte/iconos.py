#!/usr/bin/env python3
"""Compone la portada y los iconos a partir de las imágenes que dibuja portada.gd."""
import os, sys
from PIL import Image, ImageDraw, ImageFilter

D = sys.argv[1]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../game/assets')
Image.open(f'{D}/portada.png').convert('RGB').resize((1600, 900), Image.LANCZOS).save(f'{OUT}/ui/portada.png', optimize=True)

N = 432 * 3
bg = Image.new('RGB', (N, N))
d = ImageDraw.Draw(bg)
for y in range(N):
    k = y / N
    d.line([(0, y), (N, y)], fill=tuple(round(a + (b - a) * k) for a, b in zip((120, 205, 240), (190, 236, 226))))
for x, y, r, c in ((.16, .98, .34, '#4aa35b'), (.86, 1.0, .38, '#3f9150'), (.5, 1.22, .55, '#6cc05e')):     # lomas
    d.ellipse([(x - r) * N, (y - r) * N, (x + r) * N, (y + r) * N], fill=c)
bg = bg.filter(ImageFilter.GaussianBlur(2))
doll = Image.open(f'{D}/icono.png').convert('RGBA')
doll = doll.crop(doll.getbbox())


def compose(h, top, dx=0.0):
    """Muñeco de altura h (fracción del lado) y borde superior en `top`, con contorno blanco, como una pegatina."""
    k = h * N / doll.height
    m = doll.resize((round(doll.width * k), round(doll.height * k)), Image.LANCZOS)
    im = Image.new('RGBA', (N, N))
    im.alpha_composite(m, ((N - m.width) // 2 + round(dx * N), round(top * N)))
    a = im.getchannel('A').point(lambda v: 255 if v > 90 else 0)
    for _ in range(3):
        a = a.filter(ImageFilter.MaxFilter(11))
    out = Image.new('RGBA', (N, N), (255, 250, 238, 0))
    out.paste((255, 250, 238, 255), mask=a.filter(ImageFilter.GaussianBlur(2)))
    out.alpha_composite(im)
    return out


# lo visible del icono adaptativo es un círculo de 2/3 del lado: el gorro cabe entero y la base queda fuera
front = compose(.64, .225, .025)
front.resize((432, 432), Image.LANCZOS).save(f'{OUT}/android/frente_432.png')
bg.resize((432, 432), Image.LANCZOS).save(f'{OUT}/android/fondo_432.png')
# monocromo (temas de Android 13): silueta con lo claro calado
h, s, v = front.convert('RGB').convert('HSV').split()
light = Image.composite(v.point(lambda x: 255 if x > 150 else 0), Image.new('L', (N, N)), s.point(lambda x: 255 if x < 75 else 0))
a = Image.composite(Image.new('L', (N, N)), front.getchannel('A'), light.filter(ImageFilter.MedianFilter(9)))
mono = Image.new('RGBA', (N, N), (255, 255, 255, 0))
mono.putalpha(a)
mono.resize((432, 432), Image.LANCZOS).save(f'{OUT}/android/mono_432.png')
full = bg.convert('RGBA')
full.alpha_composite(compose(.95, .085))
mask = Image.new('L', (N, N))
ImageDraw.Draw(mask).rounded_rectangle([0, 0, N - 1, N - 1], N * .22, fill=255)
full.putalpha(mask)
for n, p in ((512, 'android/icono_512.png'), (192, 'android/icono_192.png'), (256, 'ui/icono.png')):
    full.resize((n, n), Image.LANCZOS).save(f'{OUT}/{p}')
