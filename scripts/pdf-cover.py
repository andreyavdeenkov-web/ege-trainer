#!/usr/bin/env python3
"""Миниатюра первой страницы PDF для карточки рабочего конспекта.

Рисует первую страницу настоящего PDF (через pdftoppm из пакета poppler-utils),
сохраняет пропорции и цвета страницы и записывает лёгкий WebP рядом с PDF:
<имя>.pdf → <имя>-cover.webp (сборщик находит такую миниатюру сам).

Нужны: pdftoppm (poppler-utils) и Pillow с поддержкой WebP (pip install pillow).
Использование:  python3 scripts/pdf-cover.py assets/media/<папка>/<конспект>.pdf [ширина, по умолчанию 480]
"""
import os, subprocess, sys, tempfile
from PIL import Image

def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    pdf = sys.argv[1]
    width = int(sys.argv[2]) if len(sys.argv) > 2 else 480
    out = os.path.splitext(pdf)[0] + '-cover.webp'
    with tempfile.TemporaryDirectory() as tmp:
        # Рисуем с запасом по разрешению, затем уменьшаем: так мелкий текст остаётся чётким.
        subprocess.run(['pdftoppm', '-f', '1', '-l', '1', '-scale-to-x', str(width * 3), '-scale-to-y', '-1', '-png', pdf, os.path.join(tmp, 'p')], check=True)
        src = [f for f in os.listdir(tmp) if f.endswith('.png')][0]
        im = Image.open(os.path.join(tmp, src)).convert('RGB')
    im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    im.save(out, 'WEBP', quality=86, method=6)
    print(f'{out}: {im.width}×{im.height}, {os.path.getsize(out) // 1024} КБ')

if __name__ == '__main__':
    main()
