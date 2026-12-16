#!/usr/bin/env python3
"""Собирает автономный kpv-lab.html из kpv-lab.src.html: встраивает подмножество шрифта Manrope (OFL) в woff2/base64."""
import base64, io, os
from fontTools import subset
from fontTools.ttLib import TTFont

HERE = os.path.dirname(os.path.abspath(__file__))
FONT = os.path.join(HERE, '../../../../design-system/fonts/Manrope-VF.ttf')
text = ''.join(chr(c) for c in range(0x20, 0x7F)) + ''.join(chr(c) for c in range(0x400, 0x460)) + '«»—–−·…№₽≈±≠≤≥×→←↔ΣΔ’“”„'
opts = subset.Options(); opts.flavor = 'woff2'; opts.layout_features = ['*']
f = TTFont(FONT); s = subset.Subsetter(opts); s.populate(text=text); s.subset(f)
buf = io.BytesIO(); f.flavor = 'woff2'; f.save(buf)
b64 = base64.b64encode(buf.getvalue()).decode()
src = open(os.path.join(HERE, 'kpv-lab.src.html'), encoding='utf-8').read()
assert '/*MANROPE_WOFF2*/' in src
out = src.replace('/*MANROPE_WOFF2*/', 'data:font/woff2;base64,' + b64)
open(os.path.join(HERE, 'kpv-lab.html'), 'w', encoding='utf-8').write(out)
print('kpv-lab.html:', len(out) // 1024, 'КБ')
