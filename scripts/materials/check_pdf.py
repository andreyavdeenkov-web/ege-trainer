#!/usr/bin/env python3
"""
Техническая проверка заполняемого PDF рабочей тетради.

  python3 scripts/materials/check_pdf.py <тетрадь.pdf> [--filled <заполненная.pdf> <ожидаемые.json>]

Проверяет (программно, без «живого» просмотрщика):
  1. PDF открывается (pypdf; если установлен PyMuPDF — ещё и движком MuPDF);
  2. AcroForm: число полей, уникальность имён, подсказка /TU у каждого поля, шрифт Manrope в /DA;
  3. все шрифты страниц встроены (pdffonts);
  4. каждое поле — внутри фирменной рамки страницы;
  5. поля не перекрывают друг друга;
  6. внутри текстовых полей нет напечатанного текста страницы (pdfplumber);
  7. порядок полей на странице (порядок обхода Tab) совпадает с порядком в вёрстке;
  8. --filled: значения, записанные тестом заполнения, читаются обратно (pypdf и MuPDF).
Код выхода 1 — если есть ошибки.
"""
import json, re, subprocess, sys
from collections import defaultdict
from pypdf import PdfReader
import logging
import pdfplumber
logging.getLogger('pdfminer').setLevel(logging.ERROR)

PX = 0.75                       # 1 CSS px = 0.75 pt
FRAME = (23 * PX, 23 * PX, (23 + 735) * PX, (23 + 1067) * PX)  # x0, top, x1, bottom (от верха страницы)

errors, notes = [], []
err = lambda m: errors.append(m)


def widgets(reader):
    """[(страница, имя поля, тип, rect, порядковый номер на странице)]"""
    out = []
    for pi, page in enumerate(reader.pages):
        H = float(page.mediabox.height)
        for k, a in enumerate(page.get('/Annots') or []):
            a = a.get_object()
            if a.get('/Subtype') != '/Widget':
                continue
            f = a if '/T' in a else a['/Parent'].get_object()
            name = f['/T']
            ft = f.get('/FT') or a.get('/FT')
            x0, y0, x1, y1 = [float(v) for v in a['/Rect']]
            out.append(dict(page=pi, name=name, ft=ft, x0=min(x0, x1), x1=max(x0, x1), top=H - max(y0, y1), bottom=H - min(y0, y1), order=k, kid=f is not a))
    return out


def main():
    path = sys.argv[1]
    r = PdfReader(path)
    fields = r.get_fields() or {}
    print(f'Файл: {path}\nСтраниц: {len(r.pages)} · полей: {len(fields)}')

    # 2. AcroForm
    names = [n for n in fields]
    if len(names) != len(set(names)):
        err('повторяющиеся имена полей')
    no_tip = [n for n, f in fields.items() if not f.get('/TU')]
    if no_tip:
        err(f'нет подсказки /TU у {len(no_tip)} полей: {no_tip[:5]}')
    da = r.trailer['/Root']['/AcroForm'].get('/DA', '')
    das = set()
    for page in r.pages:
        for a in page.get('/Annots') or []:
            a = a.get_object()
            par = a.get('/Parent').get_object() if '/Parent' in a else a
            if (a.get('/FT') or par.get('/FT')) == '/Tx':
                das.add(str(a.get('/DA') or par.get('/DA') or da))
    if not all('Manrope' in d for d in das):
        err(f'не у всех полей шрифт Manrope в /DA: {das}')
    types = defaultdict(int)
    for f in fields.values():
        t = f.get('/FT')
        types['многострочные' if t == '/Tx' and int(f.get('/Ff', 0)) & 4096 else {'/Tx': 'однострочные', '/Btn': 'переключатели'}.get(t, t)] += 1
    print('Типы полей:', dict(types))

    # 3. шрифты
    pf = subprocess.run(['pdffonts', path], capture_output=True, text=True).stdout.splitlines()[2:]
    not_emb = [l for l in pf if re.search(r'\s(no)\s+(yes|no)\s+(yes|no)\s+\d+\s+\d+\s*$', l)]
    if not_emb:
        err('невстроенные шрифты: ' + '; '.join(not_emb))
    print(f'Шрифтов: {len(pf)}, все встроены: {not not_emb}')

    # 4–5. геометрия
    W = widgets(r)
    out_frame = [w for w in W if w['x0'] < FRAME[0] or w['x1'] > FRAME[2] or w['top'] < FRAME[1] or w['bottom'] > FRAME[3]]
    for w in out_frame:
        err(f'стр. {w["page"]+1}: поле {w["name"]} выходит за рамку')
    by_page = defaultdict(list)
    for w in W:
        by_page[w['page']].append(w)
    overlaps = 0
    for p, ws in by_page.items():
        for i in range(len(ws)):
            for j in range(i + 1, len(ws)):
                a, b = ws[i], ws[j]
                ix = min(a['x1'], b['x1']) - max(a['x0'], b['x0'])
                iy = min(a['bottom'], b['bottom']) - max(a['top'], b['top'])
                if ix > 0.5 and iy > 0.5:
                    overlaps += 1
                    err(f'стр. {p+1}: перекрываются {a["name"]} и {b["name"]}')
    print(f'Виджетов: {len(W)} · вне рамки: {len(out_frame)} · перекрытий: {overlaps}')

    # 6. текст страницы внутри текстовых полей
    clashes = 0
    with pdfplumber.open(path) as pdf:
        for p, ws in by_page.items():
            chars = pdf.pages[p].chars
            for w in ws:
                if w['ft'] != '/Tx':
                    continue
                inside = [c['text'] for c in chars if w['x0'] + 1 < (c['x0'] + c['x1']) / 2 < w['x1'] - 1 and w['top'] + 1 < (c['top'] + c['bottom']) / 2 < w['bottom'] - 1]
                if inside:
                    clashes += 1
                    err(f'стр. {p+1}: в поле {w["name"]} попадает текст страницы «{"".join(inside)[:30]}»')
    print(f'Полей, в которые попадает текст страницы: {clashes}')

    # 7. порядок обхода
    fj = path.replace('.pdf', '.fields.json')
    try:
        layout = json.load(open(fj, encoding='utf-8'))
        lay_order = [f['name'] for f in layout]
        pdf_order = []
        for w in sorted(W, key=lambda w: (w['page'], w['order'])):
            if w['name'] not in pdf_order:
                pdf_order.append(w['name'])
        same = pdf_order == lay_order
        if not same:
            err('порядок полей в PDF не совпадает с порядком вёрстки')
        tabs = {str(pg.get('/Tabs')) for pg in r.pages}
        if tabs - {'None'}:
            err(f'у страниц задан /Tabs {tabs}: порядок обхода может не совпасть с вёрсткой')
        print(f'Порядок полей = порядок вёрстки: {same} · /Tabs страниц: {tabs}')
    except FileNotFoundError:
        notes.append('нет .fields.json — порядок не проверен')

    # 1'. MuPDF
    try:
        import pymupdf
        d = pymupdf.open(path)
        n = sum(1 for pg in d for _ in pg.widgets())
        print(f'MuPDF {pymupdf.VersionBind}: открыт, виджетов {n}')
        if n != len(W):
            err(f'MuPDF видит {n} виджетов, pypdf — {len(W)}')
    except ImportError:
        notes.append('PyMuPDF не установлен — проверка движком MuPDF пропущена')

    # 8. заполненный файл
    if '--filled' in sys.argv:
        i = sys.argv.index('--filled')
        fpath, exp = sys.argv[i + 1], json.load(open(sys.argv[i + 2], encoding='utf-8'))
        got = {}
        for k, v in (PdfReader(fpath).get_fields() or {}).items():
            val = v.get('/V')
            opt = v.get('/Opt')
            if opt and isinstance(val, str) and val.lstrip('/').isdigit():   # pdf-lib: состояние = индекс варианта в /Opt
                val = opt[int(val.lstrip('/'))]
            got[k] = val
        bad = [k for k, v in exp.items() if str(got.get(k)).lstrip('/') != str(v)]
        print(f'Заполнение (pypdf): {len(exp) - len(bad)}/{len(exp)} значений прочитано обратно')
        for k in bad[:5]:
            err(f'поле {k}: ожидалось «{exp[k]}», прочитано «{got.get(k)}»')
        try:
            import pymupdf
            mv = {}
            for pg in pymupdf.open(fpath):
                for w in pg.widgets():
                    if w.field_type == pymupdf.PDF_WIDGET_TYPE_TEXT:
                        mv[w.field_name] = w.field_value
            tbad = [k for k, v in exp.items() if k in mv and mv[k] != v]
            print(f'Заполнение (MuPDF): текстовых полей {len(mv)}, расхождений {len(tbad)}')
            for k in tbad[:5]:
                err(f'MuPDF, поле {k}: «{mv[k]}»')
        except ImportError:
            pass

    for n in notes:
        print('Примечание:', n)
    print('ИТОГ:', 'ошибок нет' if not errors else f'ошибок: {len(errors)}')
    for e in errors[:40]:
        print('  ✗', e)
    sys.exit(1 if errors else 0)


if __name__ == '__main__':
    main()
