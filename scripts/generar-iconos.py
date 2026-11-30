"""Genera los logos y los iconos de Vitalia desde design/vitalia-logo-original.jpg.

Uso (desde la raíz del repo, necesita Pillow):  python3 scripts/generar-iconos.py design/vitalia-logo-original.jpg
"""
import sys
from PIL import Image, ImageDraw, ImageFilter
src = Image.open(sys.argv[1]).convert('RGB')
W = src.width  # 1024
def crop(size_px, cy=505):
    c=W//2; h=size_px//2
    return src.crop((c-h, cy-h, c+h, cy+h))
def rounded(img, r=0.22):
    s=img.width*4
    m=Image.new('L',(s,s),0); ImageDraw.Draw(m).rounded_rectangle((0,0,s-1,s-1), radius=int(s*r), fill=255)
    m=m.resize(img.size, Image.LANCZOS)
    out=img.convert('RGBA'); out.putalpha(m); return out
def q(img):  # PNG de 256 colores con difuminado: mucho menos peso
    return img.quantize(256, method=Image.Quantize.FASTOCTREE if img.mode=='RGBA' else Image.Quantize.MEDIANCUT, dither=Image.Dither.FLOYDSTEINBERG)
# Logo de la app (inicio y login): recorte centrado y esquinas redondeadas, WebP con transparencia
tile = rounded(crop(860))
for s in (256,512):
    tile.resize((s,s), Image.LANCZOS).save(f'public/brand/vitalia-{s}.webp', quality=86, method=6)
# Favicon: recorte más cerrado para que se distinga en pequeño
fav = rounded(crop(780), 0.2)
for s in (32,64):
    q(fav.resize((s,s), Image.LANCZOS)).save(f'public/icons/favicon-{s}.png', optimize=True)
# Iconos "any" y apple-touch: cuadrado opaco (el sistema redondea las esquinas)
full = crop(900)
q(full.resize((180,180), Image.LANCZOS)).save('public/icons/apple-touch-icon.png', optimize=True)
for s in (192,512):
    q(full.resize((s,s), Image.LANCZOS)).save(f'public/icons/icon-{s}.png', optimize=True)
# Maskable: logo completo reducido al 78 % sobre el fondo difuminado del propio logo (zona segura = círculo del 80 %)
for s in (192,512):
    bg = src.resize((s,s), Image.LANCZOS).filter(ImageFilter.GaussianBlur(s/6))
    inner = int(s*0.78); fg = crop(1000).resize((inner,inner), Image.LANCZOS)
    m = Image.new('L',(inner,inner),0); ImageDraw.Draw(m).ellipse((0,0,inner-1,inner-1), fill=255)
    m = m.filter(ImageFilter.GaussianBlur(inner/14))
    bg.paste(fg, ((s-inner)//2,)*2, m)
    q(bg).save(f'public/icons/icon-maskable-{s}.png', optimize=True)
