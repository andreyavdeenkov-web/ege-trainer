#!/usr/bin/env python3
"""
Генератор калькулятора «КПВ нашей группы» (kpv-gruppy.xlsx).

Только функции, одинаково работающие в Excel и Google Таблицах: IF, AND, OR, N, SUMPRODUCT,
INDEX, MATCH, COUNT, MAX, IFERROR, NA. Без SORT/FILTER/LET и динамических массивов:
очередь считается рангом через SUMPRODUCT, вершины — через INDEX/MATCH.

Запуск: python3 build_calculator.py [выходной.xlsx] [--empty]
"""
import sys
from openpyxl import Workbook
from openpyxl.chart import ScatterChart, Reference, Series
from openpyxl.chart.marker import Marker
from openpyxl.chart.shapes import GraphicalProperties
from openpyxl.drawing.line import LineProperties
from openpyxl.formatting.rule import FormulaRule
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.worksheet.datavalidation import DataValidation

MAXN = 8
INK, PURPLE, LIME, LAV, PAPER = '29213D', '6046E0', 'D4E12F', 'ECE8FB', 'FFFDF8'
DEMO = [('Аня', 18, 6, 8, 3), ('Борис', 10, 12, 4, 5), ('Вера', 14, 10, 6, 4),
        ('Глеб', 8, 14, 3, 6), ('Дина', 16, 12, 7, 5), ('Егор', 12, 8, 5, 3)]

out = next((a for a in sys.argv[1:] if not a.startswith('--')), 'kpv-gruppy.xlsx')
empty = '--empty' in sys.argv

wb = Workbook()
ws = wb.active
ws.title = 'Калькулятор'
F = 'Arial'
thin = Side(style='thin', color='C9C3DA')
box = Border(left=thin, right=thin, top=thin, bottom=thin)
fill = lambda c: PatternFill('solid', fgColor=c)
H = dict(font=Font(name=F, bold=True, color='FFFFFF', size=10), fill=fill(PURPLE),
         alignment=Alignment(horizontal='center', vertical='center', wrap_text=True), border=box)


def style(cell, **kw):
    for k, v in kw.items():
        setattr(cell, k, v)
    return cell


def header(row, titles, col0=1):
    for j, t in enumerate(titles):
        style(ws.cell(row, col0 + j, t), **H)


widths = {'A': 8, 'B': 34, 'C': 11, 'D': 11, 'E': 11, 'F': 11, 'G': 12, 'H': 10, 'I': 12, 'J': 15, 'K': 4, 'L': 4}
for c, w in widths.items():
    ws.column_dimensions[c].width = w

ws['A1'] = 'Эксперимент «КПВ нашей группы» — калькулятор'
ws['A1'].font = Font(name=F, bold=True, size=15, color=INK)
ws['A2'] = 'Вводите данные только в лаймовые ячейки. Остальное считается автоматически. Сброс: очистите C6:F13 и имена.'
ws['A2'].font = Font(name=F, size=9, color='5C556B')
ws['A3'] = 'Число участников (2–8):'
ws['A3'].font = Font(name=F, bold=True, size=11)
ws.merge_cells('A3:C3')
n = ws['D3']
n.value = 0 if empty else len(DEMO)
style(n, font=Font(name=F, bold=True, size=13), fill=fill(LIME), alignment=Alignment(horizontal='center'), border=box)
dv = DataValidation(type='whole', operator='between', formula1='0', formula2=str(MAXN), showErrorMessage=True,
                    errorTitle='Число участников', error='Введите целое число от 0 до 8')
ws.add_data_validation(dv)
dv.add('D3')
ws['E3'] = '' if empty else '← демо-данные из пособия (условные). Замените своими.'
ws['E3'].font = Font(name=F, italic=True, size=9, color=PURPLE)
ws.merge_cells('E3:J3')

# ---------------- 1. Ввод и показатели участников ----------------
header(5, ['№', 'Имя', 'X: слова за 60 с', 'Y: расчёты за 60 с', 'x: слова за 30 с', 'y: расчёты за 30 с',
           'Цена слова Y/X', 'Очередь', 'Индекс x/X+y/Y', 'Смешанная точка', 'ключ'])
ws.row_dimensions[5].height = 42
R0, R1 = 6, 6 + MAXN - 1
for i in range(MAXN):
    r = R0 + i
    ws.cell(r, 1, i + 1)
    if not empty and i < len(DEMO):
        for j, v in enumerate(DEMO[i]):
            ws.cell(r, 2 + j, v)
    for c in range(2, 7):
        style(ws.cell(r, c), fill=fill(LIME if c > 2 else 'F3F6D2'), border=box)
    ws.cell(r, 7, f'=IF(A{r}>$D$3,"",IF(N(C{r})>0,D{r}/C{r},"—"))').number_format = '0.00'
    # ключ сортировки: неактивные — в конец, X=0 — в конец среди активных
    ws.cell(r, 11, f'=IF(A{r}>$D$3,1000000+A{r},IF(N(C{r})>0,D{r}/C{r},100000+A{r}))')
    ws.cell(r, 8, f'=IF(A{r}>$D$3,"",SUMPRODUCT(--($K${R0}:$K${R1}<K{r}))+SUMPRODUCT(--($K${R0}:K{r}=K{r})))')
    ws.cell(r, 9, f'=IF(A{r}>$D$3,"",IF(OR(N(C{r})=0,N(D{r})=0),"—",E{r}/C{r}+F{r}/D{r}))').number_format = '0.00'
    ws.cell(r, 10, f'=IF(OR(I{r}="",I{r}="—"),"",IF(I{r}<0.9,"внутри",IF(I{r}<=1.1,"на границе","за пределами")))')
    for c in (1, 7, 8, 9, 10, 11):
        style(ws.cell(r, c), border=box, alignment=Alignment(horizontal='center'), font=Font(name=F, size=10))
    ws.cell(r, 11).font = Font(name=F, size=8, color='B5AEC6')
S = R1 + 1  # строка сумм
ws.cell(S, 2, 'Сумма по группе')
for c, L in zip(range(3, 7), 'CDEF'):
    ws.cell(S, c, f'=SUMPRODUCT(--($A${R0}:$A${R1}<=$D$3),{L}{R0}:{L}{R1})')
for c in range(1, 11):
    style(ws.cell(S, c), font=Font(name=F, bold=True, size=10), fill=fill(LAV), border=box)

# ---------------- 2. Граница группы и «алфавитный план» ----------------
T = S + 3
ws.cell(T - 1, 1, 'Граница группы: участники переходят на слова по очереди (от меньшей цены слова к большей)').font = Font(name=F, bold=True, size=11, color=INK)
header(T, ['Шаг', 'Кто переходит', 'X группы', 'Y группы', 'Цена слова на шаге', 'X: план по списку', 'Y: план по списку',
           'Y границы при Σx', 'Y границы при ΣX/2'])
ws.row_dimensions[T].height = 42
F0, F1 = T + 1, T + 1 + MAXN
ws.cell(F0, 1, 0); ws.cell(F0, 2, 'никто: все считают')
ws.cell(F0, 3, 0); ws.cell(F0, 4, f'=D{S}'); ws.cell(F0, 5, '—'); ws.cell(F0, 6, 0); ws.cell(F0, 7, f'=D{S}')
SX, SY = f'$E${S}', f'$F${S}'
HALF = f'($C${S}/2)'
for k in range(1, MAXN + 1):
    r, p = F0 + k, F0 + k - 1
    m = f'MATCH(A{r},$H${R0}:$H${R1},0)'
    ws.cell(r, 1, k)
    ws.cell(r, 2, f'=IF(A{r}>$D$3,"",INDEX($B${R0}:$B${R1},{m}))')
    ws.cell(r, 3, f'=IF(A{r}>$D$3,NA(),C{p}+INDEX($C${R0}:$C${R1},{m}))')
    ws.cell(r, 4, f'=IF(A{r}>$D$3,NA(),D{p}-INDEX($D${R0}:$D${R1},{m}))')
    ws.cell(r, 5, f'=IF(A{r}>$D$3,"",IFERROR((D{p}-D{r})/(C{r}-C{p}),"—"))').number_format = '0.00'
    ws.cell(r, 6, f'=IF(A{r}>$D$3,NA(),F{p}+INDEX($C${R0}:$C${R1},A{r}))')
    ws.cell(r, 7, f'=IF(A{r}>$D$3,NA(),G{p}-INDEX($D${R0}:$D${R1},A{r}))')
    for col, xv in ((8, SX), (9, HALF)):
        ws.cell(r, col, f'=IF(A{r}>$D$3,"",IF(AND(C{p}<={xv},{xv}<=C{r},C{r}>C{p}),D{p}-({xv}-C{p})*(D{p}-D{r})/(C{r}-C{p}),""))').number_format = '0.0'
for r in range(F0, F1 + 1):
    for c in range(1, 10):
        style(ws.cell(r, c), border=box, alignment=Alignment(horizontal='center'), font=Font(name=F, size=10))
# ошибки #N/A нужны графику (точки не рисуются), но в таблице их прячем
ws.conditional_formatting.add(f'C{F0}:G{F1}', FormulaRule(formula=[f'ISNA(C{F0})'], font=Font(color='FFFFFF')))

# ---------------- 3. Сравнение: наблюдение и модель ----------------
Q = F1 + 2
ws.cell(Q, 1, 'Сравнение: что наблюдали и что даёт модель').font = Font(name=F, bold=True, size=11, color=INK)
rows = [
    ('Смешанная точка группы (наблюдение)', f'={SX}', f'={SY}', 'Σx; Σy — каждый делил минуту пополам'),
    ('Граница при том же числе слов (модель)', f'={SX}', f'=IF(COUNT(H{F0+1}:H{F1})=0,NA(),MAX(H{F0+1}:H{F1}))', 'сколько расчётов дала бы специализация'),
    ('Выигрыш специализации, расчётов', '', f'=IFERROR(D{Q+2}-D{Q+1},"—")', '> 0: смешанная точка внутри границы'),
    ('«Все делят минуту поровну» (модель)', f'=$C${S}/2', f'=$D${S}/2', 'ΣX/2; ΣY/2 — без потерь на переключение'),
    ('Граница при ΣX/2 слов (модель)', f'=$C${S}/2', f'=IF(COUNT(I{F0+1}:I{F1})=0,NA(),MAX(I{F0+1}:I{F1}))', 'точка поровну лежит на границе, только если цены слова у всех равны'),
]
for i, (label, xv, yv, note) in enumerate(rows):
    r = Q + 1 + i
    ws.cell(r, 1, label); ws.merge_cells(start_row=r, start_column=1, end_row=r, end_column=2)
    ws.cell(r, 3, xv).number_format = '0.0'
    ws.cell(r, 4, yv).number_format = '0.0'
    ws.cell(r, 5, note); ws.merge_cells(start_row=r, start_column=5, end_row=r, end_column=10)
    for c in range(1, 11):
        style(ws.cell(r, c), border=box, font=Font(name=F, size=10, bold=(c in (3, 4))))
V = Q + 7
ws.cell(V, 1, f'=IF($D$3<2,"Введите данные хотя бы двух участников.",IF(ISNUMBER(D{Q+3}),IF(D{Q+3}>0.5,"Смешанная точка ВНУТРИ границы: специализация дала бы больше.",IF(D{Q+3}<-0.5,"Смешанная точка ЗА рассчитанной границей. Это не нарушение закона: проверьте допущения модели и измерения.","Смешанная точка практически НА границе.")),""))')
ws.cell(V, 1).font = Font(name=F, bold=True, size=11, color=PURPLE)
ws.merge_cells(start_row=V, start_column=1, end_row=V, end_column=10)
ws.cell(V + 1, 1, 'Граница — расчёт при допущениях (постоянный темп, делимое время, один замер). Наблюдение за пределами границы означает неточность допущений или измерения.')
ws.cell(V + 1, 1).font = Font(name=F, italic=True, size=9, color='5C556B')
ws.merge_cells(start_row=V + 1, start_column=1, end_row=V + 1, end_column=10)

# ---------------- 4. График ----------------
ch = ScatterChart()
ch.title = 'КПВ нашей группы'
ch.style = 13
ch.x_axis.title = 'X группы, слова'
ch.y_axis.title = 'Y группы, расчёты'
ch.height, ch.width = 9.5, 15.5
ch.x_axis.delete = False
ch.y_axis.delete = False
ch.legend.position = 'b'


def series(xr, yr, title, color, line=True, dash=None, marker='circle', size=6):
    s = Series(Reference(ws, min_col=yr[0], min_row=yr[1], max_row=yr[2]),
               Reference(ws, min_col=xr[0], min_row=xr[1], max_row=xr[2]), title=title)
    s.marker = Marker(symbol=marker, size=size)
    s.marker.graphicalProperties = GraphicalProperties(solidFill=color)
    s.marker.graphicalProperties.line.solidFill = INK
    if line:
        s.graphicalProperties.line.solidFill = color
        s.graphicalProperties.line.width = 28000
        if dash:
            s.graphicalProperties.line.dashStyle = dash
    else:
        s.graphicalProperties.line.noFill = True
    s.smooth = False
    return s


ch.series.append(series((3, F0, F1), (4, F0, F1), 'Граница группы (модель)', PURPLE))
ch.series.append(series((6, F0, F1), (7, F0, F1), 'План по списку (модель)', 'B5AEC6', dash='dash', size=5))
ch.series.append(series((3, Q + 1, Q + 1), (4, Q + 1, Q + 1), 'Смешанная точка (наблюдение)', LIME, line=False, marker='diamond', size=11))
ch.series.append(series((3, Q + 4, Q + 4), (4, Q + 4, Q + 4), 'Все поровну, без потерь (модель)', 'FFFFFF', line=False, size=8))
ws.add_chart(ch, 'L5')

ws.column_dimensions['K'].hidden = True
ws.freeze_panes = 'A6'
ws.sheet_view.zoomScale = 100

# ---------------- Инструкция ----------------
hs = wb.create_sheet('Как пользоваться')
hs.column_dimensions['A'].width = 110
lines = [
    ('Калькулятор «КПВ нашей группы»', True),
    ('1. В ячейке D3 листа «Калькулятор» укажите число участников (2–8). Строки ниже этого числа не учитываются.', False),
    ('2. Для каждого участника введите имя и четыре числа: X и Y — результаты чистых раундов (60 с), x и y — смешанного раунда (30 + 30 с).', False),
    ('3. Калькулятор сам: считает цену слова Y/X и индекс x/X + y/Y; ставит участников в очередь от меньшей цены слова к большей; строит вершины границы группы и «план по списку»; сравнивает смешанную точку с границей.', False),
    ('4. Специализация и альтернативная стоимость: столбец «Цена слова на шаге» показывает, сколько расчётов группа теряет на каждое следующее слово. Выигрыш специализации — разница между границей и смешанной точкой при том же числе слов.', False),
    ('5. Сброс: очистите имена и числа в B6:F13 (или задайте D3 = 0). Формулы не трогайте: они в незаливных ячейках.', False),
    ('Допуск индекса ±0,1: «внутри» < 0,9; «на границе» 0,9–1,1; «за пределами» > 1,1.', False),
    ('Если X = 0, цена слова не определена: участник ставится в конец очереди, индекс не считается. При равной цене слова раньше идёт тот, кто выше в списке.', False),
    ('Важно: граница — расчёт по наблюдениям при допущениях (постоянный темп, время делится в любой пропорции, один замер). Наблюдение за пределами рассчитанной границы — не нарушение экономического закона, а сигнал о неточности допущений или измерения.', True),
    ('Совместимость: используются только функции IF, AND, OR, N, SUMPRODUCT, INDEX, MATCH, COUNT, MAX, IFERROR, NA, ISNA, ISNUMBER — они есть в Excel, LibreOffice и Google Таблицах.', False),
    ('Демо-данные — условный пример из пособия преподавателя. Перед занятием замените их или очистите.', False),
]
for i, (t, b) in enumerate(lines, 1):
    c = hs.cell(i, 1, t)
    c.font = Font(name=F, size=13 if i == 1 else 10.5, bold=b or i == 1, color=PURPLE if i == 1 else INK)
    c.alignment = Alignment(wrap_text=True, vertical='top')

wb.save(out)
print('сохранено:', out)
