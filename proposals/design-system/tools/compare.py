"""Сравнения «сейчас / предлагаемое»: python3 proposals/design-system/tools/compare.py"""
import os
from PIL import Image, ImageDraw, ImageFont
D = os.path.join(os.path.dirname(__file__), '..', 'screens')
PAIRS = [('A-catalog', 'A-catalog'), ('B-task-before', 'B-task-before'), ('B-task-review', 'B-task-review'), ('C-result', 'C-result')]
try:
    FONT = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 28)
except OSError:
    FONT = ImageFont.load_default()
for cfg in ['desktop-light', 'desktop-dark', 'mobile-light', 'mobile-dark']:
    for cur, new in PAIRS:
        a = Image.open(f'{D}/current/{cfg}-{cur}.png').convert('RGB')
        b = Image.open(f'{D}/proposed/{cfg}-{new}.png').convert('RGB')
        w = 720 if cfg.startswith('desktop') else 390
        def fit(im):
            return im.resize((w, int(im.height * w / im.width))) if im.width != w else im
        a, b = fit(a), fit(b)
        h = max(a.height, b.height) + 60
        bg = (245, 241, 230) if cfg.endswith('light') else (23, 19, 31)
        fg = (41, 33, 61) if cfg.endswith('light') else (239, 234, 248)
        out = Image.new('RGB', (w * 2 + 40, h), bg)
        d = ImageDraw.Draw(out)
        d.text((10, 14), 'СЕЙЧАС', fill=fg, font=FONT)
        d.text((w + 50, 14), 'ПРЕДЛАГАЕМОЕ', fill=(96, 70, 224), font=FONT)
        out.paste(a, (0, 60)); out.paste(b, (w + 40, 60))
        out.save(f'{D}/compare/{cfg}-{new}.png', optimize=True)
print('ok')
