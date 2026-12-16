#!/usr/bin/env python3
"""
Проверка калькулятора: формулы пересчитывает LibreOffice (headless), результат сравнивается
с независимым расчётом на Python. Запуск: python3 verify_calculator.py kpv-gruppy.xlsx
"""
import os, subprocess, sys, tempfile
from openpyxl import load_workbook

SRC = sys.argv[1] if len(sys.argv) > 1 else 'kpv-gruppy.xlsx'
R0, MAXN = 6, 8
S = R0 + MAXN            # строка сумм
F0 = S + 4               # шаг 0 границы
Q = F0 + MAXN + 2        # заголовок сравнения

SCEN = {
    'демо (6 участников)': [('Аня', 18, 6, 8, 3), ('Борис', 10, 12, 4, 5), ('Вера', 14, 10, 6, 4), ('Глеб', 8, 14, 3, 6), ('Дина', 16, 12, 7, 5), ('Егор', 12, 8, 5, 3)],
    '5 участников': [('А', 20, 10, 9, 5), ('Б', 12, 12, 6, 6), ('В', 9, 15, 4, 7), ('Г', 15, 9, 7, 4), ('Д', 11, 14, 5, 7)],
    'равные Y/X': [('А', 10, 10, 5, 5), ('Б', 12, 12, 6, 6), ('В', 8, 16, 4, 8), ('Г', 16, 8, 8, 4)],
    'X = 0 у участника': [('А', 14, 7, 7, 3), ('Б', 0, 12, 0, 6), ('В', 10, 10, 5, 4)],
    'точка за границей': [('А', 10, 10, 7, 7), ('Б', 10, 10, 7, 7), ('В', 10, 10, 7, 7)],
    'пусто': [],
}


def model(rows):
    n = len(rows)
    key = [(y / x if x > 0 else 100000 + i + 1) for i, (_, x, y, _, _) in enumerate(rows)]
    order = sorted(range(n), key=lambda i: (key[i], i))
    SX = sum(r[1] for r in rows); SY = sum(r[2] for r in rows)
    sx = sum(r[3] for r in rows); sy = sum(r[4] for r in rows)
    fr = [(0, SY)]
    for i in order:
        fr.append((fr[-1][0] + rows[i][1], fr[-1][1] - rows[i][2]))
    al = [(0, SY)]
    for r in rows:
        al.append((al[-1][0] + r[1], al[-1][1] - r[2]))

    def at(X):
        for (x0, y0), (x1, y1) in zip(fr, fr[1:]):
            if x0 <= X <= x1 and x1 > x0:
                return y0 - (X - x0) * (y0 - y1) / (x1 - x0)
        return None
    rank = [0] * n
    for k, i in enumerate(order):
        rank[i] = k + 1
    idx = [(r[3] / r[1] + r[4] / r[2]) if r[1] and r[2] else None for r in rows]
    return dict(rank=rank, fr=fr, al=al, sums=(SX, SY, sx, sy), front=at(sx), half=at(SX / 2), idx=idx)


def run(name, rows, tmp):
    wb = load_workbook(SRC)
    ws = wb['Калькулятор']
    ws['D3'] = len(rows)
    for i in range(MAXN):
        vals = rows[i] if i < len(rows) else (None,) * 5
        for j, v in enumerate(vals):
            ws.cell(R0 + i, 2 + j, v)
    p = os.path.join(tmp, 'in.xlsx'); wb.save(p)
    od = os.path.join(tmp, 'out'); os.makedirs(od, exist_ok=True)
    subprocess.run(['soffice', '--headless', '--calc', '--convert-to', 'xlsx', '--outdir', od, p], check=True, capture_output=True, timeout=180)
    v = load_workbook(os.path.join(od, 'in.xlsx'), data_only=True)['Калькулятор']
    m = model(rows); errs = []
    eq = lambda a, b: (a is None and b in (None, '', '#N/A')) or (isinstance(a, (int, float)) and isinstance(b, (int, float)) and abs(a - b) < 1e-6)
    for i in range(len(rows)):
        if v.cell(R0 + i, 8).value != m['rank'][i]: errs.append(f'очередь {i+1}: {v.cell(R0+i,8).value} ≠ {m["rank"][i]}')
        if not eq(m['idx'][i], v.cell(R0 + i, 9).value if v.cell(R0 + i, 9).value != '—' else None): errs.append(f'индекс {i+1}')
    for j, L in enumerate('CDEF'):
        if v[f'{L}{S}'].value != m['sums'][j]: errs.append(f'сумма {L}: {v[f"{L}{S}"].value} ≠ {m["sums"][j]}')
    for k, (x, y) in enumerate(m['fr']):
        if not (eq(x, v.cell(F0 + k, 3).value) and eq(y, v.cell(F0 + k, 4).value)): errs.append(f'вершина {k}: ({v.cell(F0+k,3).value}; {v.cell(F0+k,4).value}) ≠ ({x}; {y})')
    for k, (x, y) in enumerate(m['al']):
        if not (eq(x, v.cell(F0 + k, 6).value) and eq(y, v.cell(F0 + k, 7).value)): errs.append(f'план {k}')
    for k in range(len(rows) + 1, MAXN + 1):
        if v.cell(F0 + k, 3).value not in ('#N/A', None): errs.append(f'строка {k} должна быть #N/A, а не {v.cell(F0+k,3).value}')
    if rows:
        if not eq(m['front'], v.cell(Q + 2, 4).value): errs.append(f'граница при Σx: {v.cell(Q+2,4).value} ≠ {m["front"]}')
        if not eq(m['half'], v.cell(Q + 5, 4).value): errs.append(f'граница при ΣX/2: {v.cell(Q+5,4).value} ≠ {m["half"]}')
        gain = m['front'] - m['sums'][3]
        if not eq(gain, v.cell(Q + 3, 4).value): errs.append(f'выигрыш: {v.cell(Q+3,4).value} ≠ {gain}')
    verdict = v.cell(Q + 7, 1).value
    status = 'OK' if not errs else 'ОШИБКИ: ' + '; '.join(errs[:6])
    fy = m['front']
    print(f'— {name}: {status}\n   граница: {m["fr"]}\n   при Σx={m["sums"][2]}: модель {fy if fy is None else round(fy,2)}, наблюдение {m["sums"][3]} → «{verdict}»')
    return not errs


with tempfile.TemporaryDirectory() as tmp:
    ok = all([run(k, r, tmp) for k, r in SCEN.items()])
print('ИТОГ:', 'все сценарии совпали' if ok else 'есть расхождения')
sys.exit(0 if ok else 1)
