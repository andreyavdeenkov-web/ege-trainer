"""Сравнительные листы: одинаковые фрагменты страниц во всех вариантах, рядом, с подписями.
Запуск после screenshots.js:  python3 experiments/bg-color/scripts/compare-sheets.py"""
import os
from PIL import Image, ImageDraw, ImageFont

D = os.path.join(os.path.dirname(__file__), '..', 'screenshots', 'stage2')
OUT = os.path.join(D, 'compare'); os.makedirs(OUT, exist_ok=True)
F = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
font = ImageFont.truetype(F, 22) if os.path.exists(F) else ImageFont.load_default()
tfont = ImageFont.truetype(F, 28) if os.path.exists(F) else ImageFont.load_default()
NAMES = {'orig': 'Оригинал', 'neutral': 'B · Neutral Editorial', 'lavender': 'C · Lavender Editorial',
         'neutral-alt': 'B′ (подложка #FAFAFA)', 'lavender-alt': 'C′ (подложка #F9F8FC)'}
BASE3 = ['orig', 'neutral', 'lavender']
ALL5 = ['orig', 'neutral', 'neutral-alt', 'lavender', 'lavender-alt']
SHEETS = [
    ('01-topic-cover', 'Тема: обложка, «О чём эта тема», «Что вы узнаете?»', 'desktop_1-topic', (170, 60, 1270, 1350), BASE3),
    ('02-topic-path-tools-exam', 'Тема: маршрут, справочные инструменты, экзаменационный практикум', 'desktop_1-topic', (170, 2220, 1270, 3460), BASE3),
    ('03-book-start', 'Учебник: оглавление, заголовок, иллюстрация', 'desktop_2-book-why-choose', (30, 0, 1180, 1180), BASE3),
    ('04-book-reading-table', 'Учебник: таблица и длинный текст', 'desktop_2-book-why-choose', (330, 1540, 1180, 2420), BASE3),
    ('05-book-callouts', 'Учебник: выноски', 'desktop_2-book-why-choose', (330, 3280, 1180, 4030), BASE3),
    ('06-book-compare', 'Учебник § 1: карточки сравнения', 'desktop_3-book-economy', (330, 3960, 1180, 4540), BASE3),
    ('07-book-exercise', 'Учебник § 1: упражнение (подложки --surface-2) — с альтернативами', 'desktop_3-book-economy', (330, 4860, 1180, 5500), ALL5),
    ('08-lab', 'Лаборатория «Цена выбора»', 'desktop_4-lab-choice', (300, 80, 1140, 840), BASE3),
    ('09-trainer-start', 'Тренажёр: выбор практикума', 'desktop_6-trainer-start', (340, 380, 1100, 1150), BASE3),
    ('10-trainer-task', 'Тренажёр: задание — с альтернативами', 'desktop_7-trainer-task', (240, 30, 1200, 700), ALL5),
    ('11-mobile-topic', 'Мобильный 390 px: тема', 'mobile_1-topic', (0, 0, 780, 2600), BASE3),
    ('12-mobile-book', 'Мобильный 390 px: учебник, чтение', 'mobile_2-book-why-choose', (0, 6000, 780, 8600), BASE3),
]
pages = []
for sid, title, prefix, box, vs in SHEETS:
    ims = [Image.open(os.path.join(D, f'{prefix}_{v}.png')).convert('RGB').crop(box) for v in vs]
    w, h = ims[0].size; gap, head, top = 16, 44, 64
    cols = len(ims)
    sheet = Image.new('RGB', (cols * w + (cols + 1) * gap, top + head + h + gap), '#1b1b1f')
    d = ImageDraw.Draw(sheet)
    d.text((gap, 18), title, fill='#ffffff', font=tfont)
    for i, (v, im) in enumerate(zip(vs, ims)):
        x = gap + i * (w + gap)
        d.text((x, top + 8), NAMES[v], fill='#e6e6e6', font=font)
        sheet.paste(im, (x, top + head))
    sheet.save(os.path.join(OUT, f'{sid}.png'), optimize=True)
    pages.append(sheet)
# PDF: каждая страница — один лист, ширина приведена к 2400 px
pdf = [p.resize((2400, round(p.height * 2400 / p.width)), Image.LANCZOS) if p.width > 2400 else p for p in pages]
pdf[0].save(os.path.join(D, 'stage2-compare.pdf'), save_all=True, append_images=pdf[1:], resolution=150)
print('листов:', len(pages))
