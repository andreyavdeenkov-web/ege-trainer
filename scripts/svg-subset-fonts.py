#!/usr/bin/env python3
"""Сокращает встроенные в SVG-иллюстрацию шрифты (woff2 в data:-адресе) до символов,
которые реально встречаются в подписях <text>. Начертания, вариативные оси и все
типографские возможности шрифта сохраняются, поэтому рисунок выглядит так же.

Нужен пакет fonttools с brotli:  pip install fonttools brotli
Использование:  python3 scripts/svg-subset-fonts.py assets/media/<папка>/<рисунок>.svg [...]
Файл перезаписывается. Если позже в подписях появятся новые буквы, возьмите полный
файл из истории git и запустите сокращение заново: в сокращённом шрифте их нет.
"""
import re, sys, base64, io, html
from fontTools import subset
from fontTools.ttLib import TTFont

def ranges(spec):
    out = []
    for part in spec.split(','):
        part = part.strip()[2:]
        a, _, b = part.partition('-')
        out.append((int(a, 16), int(b or a, 16)))
    return out

def process(path_in, path_out):
    s = open(path_in, encoding='utf-8').read()
    texts = re.findall(r'<text\b[^>]*>(.*?)</text>', s, flags=re.S)
    chars = set()
    for t in texts:
        chars |= set(html.unescape(re.sub(r'<[^>]+>', '', t)))
    chars |= {' '}
    def repl(m):
        b64, urange = m.group(2), m.group(4)
        rs = ranges(urange)
        cps = sorted(ord(c) for c in chars if any(a <= ord(c) <= b for a, b in rs))
        font = TTFont(io.BytesIO(base64.b64decode(b64)))
        opts = subset.Options()
        opts.flavor = 'woff2'
        opts.layout_features = ['*']
        opts.name_IDs = ['*']
        opts.name_languages = ['*']
        opts.notdef_outline = True
        opts.glyph_names = False
        opts.hinting = True
        sub = subset.Subsetter(opts)
        sub.populate(unicodes=cps)
        sub.subset(font)
        buf = io.BytesIO(); font.flavor = 'woff2'; font.save(buf)
        nb = base64.b64encode(buf.getvalue()).decode()
        print('  %s: %d символов, %d → %d байт' % (urange, len(cps), len(base64.b64decode(b64)), len(buf.getvalue())))
        return m.group(1) + nb + m.group(3) + urange + m.group(5)
    s2 = re.sub(r'(src:url\(data:font/woff2;base64,)([A-Za-z0-9+/=]+)(\) format\("woff2"\);unicode-range:)([^;]+)(;)', repl, s)
    open(path_out, 'w', encoding='utf-8').write(s2)
    print(path_in.split('/')[-1], len(s), '→', len(s2))

if __name__ == '__main__':
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    for a in sys.argv[1:]:
        i, _, o = a.partition('=')
        process(i, o or i)
