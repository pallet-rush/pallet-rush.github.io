# Erzeugt die Welt-Banner 51–100 (ab v1.0.0) als Farb- und Tageszeit-Varianten der
# zehn Grundbanner w1–w10. Keine neuen Bilder: nur Tönung, Spiegelung und Licht.
# Aufruf: python tools/tintbanners.py
from PIL import Image, ImageChops, ImageEnhance, ImageOps
import os

HERE = os.path.dirname(os.path.abspath(__file__))
DIR = os.path.join(HERE, '..', 'assets', 'worlds')

# Welt → (Grundthema 0–9, Tageszeit, Tönung des Extras oder None)
LOOKS = {
    51: (0, 'day', 'lavender'), 52: (1, 'dusk', 'volcano'), 53: (2, 'day', 'mars'), 54: (0, 'day', 'candy'),
    55: (3, 'day', 'tundra'), 56: (6, 'day', 'reef'), 57: (5, 'day', 'harvest'), 58: (8, 'night', 'moon'),
    59: (7, 'night', 'volcano'), 60: (4, 'dusk', 'candy'), 61: (0, 'day', 'spring'), 62: (2, 'dusk', 'lavender'),
    63: (1, 'night', 'tundra'), 64: (9, 'day', 'harvest'), 65: (9, 'dusk', 'jungle'), 66: (8, 'dusk', 'mars'),
    67: (7, 'day', 'candy'), 68: (6, 'night', 'reef'), 69: (5, 'night', 'lavender'), 70: (3, 'night', 'moon'),
    71: (0, 'night', 'blossom'), 72: (2, 'day', 'cactus'), 73: (3, 'dusk', 'volcano'), 74: (1, 'day', 'pine'),
    75: (5, 'night', 'harvest'), 76: (4, 'day', 'spring'), 77: (8, 'night', 'tundra'), 78: (7, 'dusk', 'mars'),
    79: (6, 'dusk', 'oasis'), 80: (9, 'night', 'moon'), 81: (1, 'dusk', 'blossom'), 82: (2, 'night', 'mars'),
    83: (5, 'dusk', 'winter'), 84: (4, 'night', 'candy'), 85: (6, 'dusk', 'jungle'), 86: (7, 'day', 'tundra'),
    87: (8, 'day', 'lavender'), 88: (2, 'dusk', 'volcano'), 89: (9, 'day', 'winter'), 90: (0, 'night', 'moon'),
    91: (6, 'day', 'spring'), 92: (1, 'day', 'autumn'), 93: (3, 'night', 'winter'), 94: (4, 'dusk', 'cactus'),
    95: (0, 'dusk', 'harvest'), 96: (6, 'night', 'volcano'), 97: (8, 'night', 'candy'), 98: (5, 'day', 'jungle'),
    99: (7, 'night', 'mars'), 100: (9, 'dusk', 'blossom'),
}
TINT = {
    'lavender': ((178, 140, 255), 0.30), 'volcano': ((255, 96, 40), 0.32), 'mars': ((222, 100, 58), 0.36),
    'candy': ((255, 150, 210), 0.30), 'tundra': ((170, 205, 190), 0.30), 'reef': ((40, 210, 220), 0.28),
    'harvest': ((255, 190, 60), 0.30), 'moon': ((180, 186, 200), 0.45), 'spring': ((120, 230, 110), 0.25),
    'blossom': ((255, 140, 190), 0.28), 'cactus': ((150, 170, 70), 0.25), 'pine': ((40, 140, 90), 0.25),
    'oasis': ((60, 220, 120), 0.22), 'jungle': ((40, 170, 70), 0.32), 'winter': ((225, 238, 255), 0.40),
    'autumn': ((235, 120, 40), 0.30),
}
TIME = {'day': None, 'dusk': ((255, 170, 130), 1.0), 'night': ((70, 86, 160), 1.0)}


def tint(im, col, a):
    rgb = im.convert('RGB')
    gray = ImageOps.grayscale(rgb).convert('RGB')
    colored = ImageChops.multiply(gray, Image.new('RGB', im.size, col))
    colored = ImageEnhance.Brightness(colored).enhance(1.35)
    return Image.blend(rgb, colored, a)


def daytime(im, t):
    if not TIME[t]:
        return im
    col, _ = TIME[t]
    out = ImageChops.multiply(im, Image.new('RGB', im.size, col))
    if t == 'night':
        out = ImageEnhance.Brightness(out).enhance(1.25)
    return out


for w, (base, t, extra) in LOOKS.items():
    src = Image.open(os.path.join(DIR, f'w{base + 1}.webp')).convert('RGBA')
    alpha = src.getchannel('A')
    im = src.convert('RGB')
    if w % 2 == 0:
        im = ImageOps.mirror(im)
        alpha = ImageOps.mirror(alpha)
    if extra:
        im = tint(im, *TINT[extra])
    im = daytime(im, t)
    im = ImageEnhance.Color(im).enhance(1.1)
    out = im.convert('RGBA')
    out.putalpha(alpha)
    out.save(os.path.join(DIR, f'w{w}.webp'), 'WEBP', quality=82, method=6)
print('ok', len(LOOKS))
