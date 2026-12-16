# Учебные материалы серии (рабочие тетради)

Исходники печатных и заполняемых материалов школы. Папка не подключена к платформе: ничего отсюда не публикуется на сайте и не использует глобальные стили `css/styles.css` и `css/learn.css`.

```
materials/
├── design-system/            общая дизайн-система серии (повторяет «Рабочий конспект»)
│   ├── series.css            токены, рамка, колонтитулы, карточки, плашки, таблицы, поля
│   ├── ege.css               модификатор серии «Рабочая тетрадь · ЕГЭ» (подключается после series.css)
│   ├── workbook.js           рантайм страницы: рамка, колонтитулы, номера, имена полей, режимы
│   ├── figures.js            SVG-графики: КПВ, пустая сетка, мини-оси
│   ├── fonts/                Manrope, Caveat (OFL) + статический Manrope-Medium для полей PDF
│   ├── icons/fluent-3d/      56 иконок Microsoft Fluent Emoji 3D (MIT), LICENSE
│   └── README.md             справочник компонентов
└── workbooks/
    ├── _template/00-topic/   шаблон новой тетради (он же витрина компонентов)
    └── economics/01-introduction/
        ├── workbook.html     тетрадь ученика (режимы fill / print)
        ├── teacher.html      пособие преподавателя
        ├── build.json        что и куда собирать
        ├── experiment/       эксперимент «КПВ нашей группы»: листы А/Б, ключи, слайды, генератор
        ├── calculator/       калькулятор .xlsx и автономная HTML-лаборатория + их генераторы и проверка
        └── dist/             готовые PDF
    └── ege/                  серия «Рабочая тетрадь · ЕГЭ» — см. workbooks/ege/README.md
        ├── _template/00-topic/   шаблон тетради серии
        └── economics/01-introduction/   тема 1: тетрадь (fill/print), пособие, build.json, dist/
```

## Сборка

Нужны Node.js (зависимости — `npm install` в корне: `playwright`, `pdf-lib`, `@pdf-lib/fontkit`) и Chromium. Если Playwright не находит свой браузер, задайте путь: `CHROMIUM_PATH=/путь/к/chromium`.

```bash
node scripts/materials/build.js materials/workbooks/economics/01-introduction/build.json
```

Второй аргумент — фильтр по имени файла: `... build.json teacher` пересоберёт только пособие. Сборка останавливается с ошибкой, если что-то выходит за рамку страницы (`PREVIEW=1` — только предупреждение, для черновиков).

Каждый PDF получается так: HTML → Chromium (A4, фоны) → pdf-lib добавляет поля AcroForm точно по координатам элементов `.ans`, `.blank`, `.cell`, `.box`, `.choice` → метаданные. Рядом пишется `*.fields.json` — список полей с координатами.

Режимы страницы (`?mode=` или `mode` в build.json): `fill` — светлые поля под AcroForm; `print` — линейки для письма от руки; `teacher` — печать + блоки `.teacher-only`.

## Проверка

```bash
node scripts/materials/fill-test.js dist/econ-01-intro-workbook.pdf /tmp/filled.pdf
python3 scripts/materials/check_pdf.py dist/econ-01-intro-workbook.pdf --filled /tmp/filled.pdf /tmp/filled.expected.json
```

Проверяются: уникальность имён полей, подсказки, шрифт полей, встроенность шрифтов, поля внутри рамки, отсутствие перекрытий, отсутствие напечатанного текста внутри полей, порядок обхода, запись и чтение кириллицы (pypdf; при наличии — PyMuPDF и pdf.js через `PDFJS=<путь к pdf.mjs>`).

Калькулятор: `python3 calculator/build_calculator.py` → `kpv-gruppy.xlsx`; `python3 calculator/verify_calculator.py kpv-gruppy.xlsx` пересчитывает формулы в LibreOffice и сравнивает с независимым расчётом на Python (6 сценариев). Лаборатория: правьте `kpv-lab.src.html`, затем `python3 calculator/build_lab.py` встроит шрифт и соберёт `kpv-lab.html`.

Листы эксперимента: `node experiment/generate-sheets.js` (зерно фиксировано — результат воспроизводим) → `sheets.json` и `sheets-data.js`.

Печатные линейки серии ЕГЭ проверяйте и в MuPDF (`python3 -c "import pymupdf"`, рендер страницы): Chromium выводит `repeating-linear-gradient` узором-плиткой, который просмотрщики на MuPDF рисуют одной полосой. В `ege.css` линейки заданы векторной SVG-подложкой и отображаются одинаково везде.

## Новая тетрадь

Серия «Фундаментальная и углублённая экономика» — `workbooks/_template/README.md`. Серия «Рабочая тетрадь · ЕГЭ» — `workbooks/ege/README.md`.
