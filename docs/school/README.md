# Школа философии и социальных наук

Раздел сайта learn.avdeenkov.com со статическими страницами курсов и лекций.
Модуль изолирован от тренажёра ЕГЭ (`EGE`) и олимпиад (`OLY`): свои файлы,
свой объект `SCH`, свои ключи localStorage (`sch:v1:…`). Страницы ЕГЭ и
олимпиад файлы школы не подключают.

## Адреса

| Уровень | Адрес | Источник |
|---|---|---|
| Школа | `/school/` | `data/school/school.js` |
| Направление | `/school/social/` | `data/school/school.js` (`defineDirection`) |
| Курс | `/school/social/civil-law/` | `data/school/social/civil-law/course.js` |
| Лекция | `/school/social/civil-law/1-1/` | `data/school/social/civil-law/1-1.js` |

Направление и курс появляются на сайте, только когда в них есть опубликованная
лекция (`status: 'published'`). Пустых разделов и «скоро» на сайте нет.

## Как устроено

```
js/school/registry.js     SCH: направления, курсы, лекции; проверка данных; адреса; ключи localStorage
js/school/render.js       данные → HTML (каждый компонент — отдельная функция; нет содержимого — нет блока)
js/school/lecture.js      в браузере: видео по нажатию, лаборатория (черновик ответа, авторский разбор)
css/school.css            акцент #6046E0 и компоненты школы поверх css/styles.css
data/school/              содержание: школа и направления, курсы, лекции
scripts/build-school.js   сборка school/**/index.html из data/school/ (+ --check)
school/                   собранные страницы и файлы лекций (PDF, превью) — рядом со страницей
tests/school.test.js      реестр, данные, сборка, ссылки, изоляция
tests/e2e/school.test.js  браузер: лаборатория, видео, без JavaScript, смартфон, переходы
```

Страницы статические: текст лекции есть в HTML, поэтому страницы индексируются
и читаются без JavaScript (разбор лаборатории тогда просто показан под заданием).
Файлы `school/**/index.html` не редактируются вручную — только через данные и сборку.

## Как добавить лекцию

1. Создайте файл данных `data/school/<направление>/<курс>/<номер>.js`, например
   `data/school/social/civil-law/1-2.js`, по образцу `1-1.js`.
2. Положите файлы лекции в папку её страницы: `school/social/civil-law/1-2/`
   (превью видео `preview.webp` 1280×720, PDF слайдов и т. п.).
3. Соберите страницы и проверьте:

```bash
npm run build:school
```

```bash
npm test
```

Новая лекция сама появится в списке курса и в навигации «Предыдущая / Следующая».

### Поля лекции

Обязательные: `id` (`CVL-1-2`), `course` (`CVL`), `number` (`'1.2'`),
`status` (`'published'` или `'draft'`), `title`. Всё остальное необязательно —
раздел без содержимого на странице не выводится.

| Поле | Компонент |
|---|---|
| `lead` | описание под заголовком (строка или массив абзацев) |
| `video: { youtube, vk, rutube, default, poster }` | видеоплеер; ссылки на одну и ту же лекцию на разных платформах (любая из трёх; для YouTube можно id). Если платформ несколько — под видео переключатель «Смотреть на: YouTube \| VK Видео \| RuTube», выбор ученика запоминается. `default` — платформа по умолчанию, `poster` — превью в папке лекции |
| `outcomes` | «После лекции вы сможете» |
| `theory` | теоретический материал (блоки содержания) |
| `materials: [{ kind, title, description, file \| href }]` | материалы: `slides`, `workbook`, `notes`, `reading`; размер и число страниц PDF подставляются при сборке |
| `labs: [{ id, number, title, duration, situation, task, analysis, placeholder }]` | лаборатория с ответом и авторским разбором; `id` — `CVL-1-2-LAB-1` |
| `concepts: [{ term, original, definition, note }]` | ключевые понятия |
| `takeaways` | «Зафиксируйте в конспекте» |
| `literature: [{ title, href, note }]` | дополнительная литература |
| `practice: [{ title, href, note }]` | ссылки на задания тренажёра (`href` от корня сайта, например `olympiad.html#/pr/LAW`) |

Блоки содержания (`situation`, `task`, `analysis`, `theory`): строка — абзац;
`{ type: 'list', items, ordered }`, `{ type: 'table', caption, head, rows }`,
`{ type: 'note', title, text }`, `{ type: 'quote', text, source }`,
`{ type: 'definition', term, text }`. В тексте: `**полужирный**`, `*курсив*`.

## Новый курс или направление

Курс — файл `course.js` с `SCH.defineCourse({ id, slug, direction, title, labTitle, lead })`:
`id` — постоянный код из 3–4 заглавных латинских букв (входит в ID лекций и заданий),
`slug` — часть адреса, `labTitle` — название практических остановок курса
(«Юридическая лаборатория», для философии — своё).

Направление — `SCH.defineDirection({ id: 'philosophy', title: 'Школа философии', order: 1 })`
в `data/school/school.js`. Код страниц при этом не меняется.

## Хранение в браузере

Ответ в лаборатории хранится только в браузере ученика:
`sch:v1:lab:<ID задания>` → `{ answer, revealed, revealedBy, updatedAt }`.
Выбранная видеоплатформа — `sch:v1:video-provider`. Других ключей модуль не создаёт; ключи тренажёра (`ege-trainer:…`, `olymp-trainer:…`) не трогает.

## Локальный просмотр

```bash
npm start
```

Затем откройте http://localhost:8080/school/. Локальный сервер отдаёт `index.html`
для адресов папок, как GitHub Pages.

Тестовая версия ветки без деплоя — через Githack (адреса папок он тоже открывает):
`https://raw.githack.com/andreyavdeenkov-web/ege-trainer/<ветка>/school/`
