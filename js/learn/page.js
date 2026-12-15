/**
 * Учебник: поведение страниц (прогрессивное улучшение готового HTML).
 * Страница полностью читается без этого файла; здесь добавляются оглавление
 * на телефоне, прогресс, всплывающие определения, интерактивная схема,
 * упражнение, лаборатория, видеоплеер и настройки чтения.
 *
 * Данные страницы — <script type="application/json" id="lrn-data"> (их пишет
 * scripts/build-learn.js). Проверка упражнений — общий реестр типов платформы
 * OLY.types (js/olymp/types.js).
 */
(function () {
  'use strict';

  var LRN = window.LRN;
  var doc = document;
  var dataEl = doc.getElementById('lrn-data');
  var D = dataEl ? JSON.parse(dataEl.textContent) : {};
  var TOPIC = D.topic && D.topic.id;
  var SECTION = D.page && D.page.section;

  function $(sel, rootEl) { return (rootEl || doc).querySelector(sel); }
  function $$(sel, rootEl) { return Array.prototype.slice.call((rootEl || doc).querySelectorAll(sel)); }
  function asset(p) { return (D.base || '') + p; }

  /* ================= Настройки чтения ================= */

  var SETTINGS_DEFAULT = { font: 'manrope', size: 'm', theme: 'auto', layout: 'normal' };

  function settings() {
    var s = LRN.store.load('settings') || {};
    return { font: s.font || SETTINGS_DEFAULT.font, size: s.size || SETTINGS_DEFAULT.size, theme: s.theme || SETTINGS_DEFAULT.theme, layout: s.layout || SETTINGS_DEFAULT.layout, videoProvider: s.videoProvider || null };
  }

  function applySettings(s) {
    var html = doc.documentElement;
    html.dataset.lrnFont = s.font;
    html.dataset.lrnSize = s.size;
    if (s.theme === 'auto') delete html.dataset.theme; else html.dataset.theme = s.theme;
    if (s.layout === 'focus') html.dataset.lrnLayout = 'focus'; else delete html.dataset.lrnLayout;
  }

  function initSettings() {
    var dlg = $('#lrn-settings');
    if (!dlg) return;
    applySettings(settings());
    $$('[data-open="settings"]').forEach(function (b) {
      b.addEventListener('click', function () {
        var s = settings();
        ['font', 'size', 'theme', 'layout'].forEach(function (k) {
          var input = $('input[name="' + k + '"][value="' + s[k] + '"]', dlg);
          if (input) input.checked = true;
        });
        if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
      });
    });
    dlg.addEventListener('change', function (e) {
      var t = e.target;
      if (t.name === 'font' || t.name === 'size' || t.name === 'theme' || t.name === 'layout') {
        var s = settings();
        s[t.name] = t.value;
        LRN.store.save('settings', s);
        applySettings(s);
        LRN.events.emit({ verb: 'configured', object: 'settings/' + t.name, result: { value: t.value } });
      }
    });
    var status = $('[data-progress-status]', dlg);
    $('[data-action="export"]', dlg).addEventListener('click', function () {
      var data = LRN.transfer.exportData();
      var blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      var a = doc.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'progress-' + data.exportedAt.slice(0, 10) + '.json';
      doc.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 0);
      status.textContent = 'Копия прогресса сохранена в файл.';
    });
    $('[data-action="import"]', dlg).addEventListener('change', function (e) {
      var file = e.target.files && e.target.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        var result;
        try { result = LRN.transfer.importData(JSON.parse(reader.result)); } catch (err) { result = { ok: false, reason: 'Файл повреждён или имеет другой формат.' }; }
        status.textContent = result.ok ? 'Прогресс загружен. Страница обновится.' : result.reason;
        if (result.ok) setTimeout(function () { location.reload(); }, 700);
      };
      reader.readAsText(file);
      e.target.value = '';
    });
    var resetArmed = false;
    $('[data-action="reset"]', dlg).addEventListener('click', function (e) {
      if (!resetArmed) {
        resetArmed = true;
        e.currentTarget.textContent = 'Нажмите ещё раз, чтобы удалить прогресс';
        return;
      }
      LRN.transfer.reset();
      status.textContent = 'Прогресс удалён. Страница обновится.';
      setTimeout(function () { location.reload(); }, 700);
    });
    if (!LRN.store.available) status.textContent = 'Браузер не разрешает сохранять данные: прогресс будет потерян при закрытии страницы.';
  }

  /* ================= Оглавление (выдвижное на телефоне) ================= */

  function initToc() {
    var toc = $('#lrn-toc');
    var scrim = $('.lrn-scrim');
    var opener = $('[data-open="toc"]');
    if (!toc || !opener) return;
    function open() {
      toc.classList.add('is-open');
      scrim.hidden = false;
      opener.setAttribute('aria-expanded', 'true');
      doc.body.classList.add('lrn-lock');
      var first = $('.lrn-toc__close', toc);
      if (first) first.focus();
    }
    function close() {
      toc.classList.remove('is-open');
      scrim.hidden = true;
      opener.setAttribute('aria-expanded', 'false');
      doc.body.classList.remove('lrn-lock');
    }
    opener.addEventListener('click', function () { toc.classList.contains('is-open') ? close() : open(); });
    $$('[data-close="toc"]').forEach(function (el) { el.addEventListener('click', function () { close(); opener.focus(); }); });
    toc.addEventListener('click', function (e) { if (e.target.closest('a') && toc.classList.contains('is-open')) close(); });
    doc.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && toc.classList.contains('is-open')) { close(); opener.focus(); }
    });

    // Подсветка текущего подраздела в оглавлении.
    var spies = $$('[data-spy]');
    if (spies.length && 'IntersectionObserver' in window) {
      var current = null;
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) { if (en.isIntersecting) current = en.target.id; });
        spies.forEach(function (a) {
          if (a.dataset.spy === current) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current');
        });
      }, { rootMargin: '-10% 0px -75% 0px' });
      spies.forEach(function (a) { var h = doc.getElementById(a.dataset.spy); if (h) io.observe(h); });
    }
  }

  /* ================= Прогресс ================= */

  function sectionsData() { return D.sections || []; }

  function renderProgress() {
    if (!TOPIC) return;
    var p = LRN.progress.get(TOPIC);
    // Изучено параграфов: прочитанные (readAt) из опубликованных параграфов главы. Отметки
    // скрытых параграфов не удаляются и снова учитываются, когда параграф опубликуют.
    var studied = sectionsData().filter(function (s) { return s.paragraph && p.sections[s.id] && p.sections[s.id].readAt; }).length;
    $$('[data-book-read]').forEach(function (el) { el.textContent = studied; });
    sectionsData().forEach(function (s) {
      if (s.status !== 'published') return;
      var st = LRN.progress.sectionState(p, s);
      $$('[data-ring="' + s.id + '"]').forEach(function (r) {
        r.style.setProperty('--p', st.pct);
        r.setAttribute('title', 'Выполнено ' + st.pct + '%');
      });
      $$('[data-route-status="' + s.id + '"]').forEach(function (el) {
        el.textContent = st.done === 0 ? (p.sections[s.id] ? 'начат' : 'не начат') : (st.done === st.total ? 'пройден ✓' : 'выполнено ' + st.pct + '%');
        el.className = 'lrn-path__status' + (st.done === st.total ? ' is-done' : '');
      });
      if (s.id !== SECTION) return;
      $$('[data-section-pct]').forEach(function (el) { el.textContent = st.pct + '%'; });
      $$('[data-bottom-progress]').forEach(function (el) { el.textContent = st.pct + '%'; });
      $$('[data-checklist]').forEach(function (ul) {
        ul.textContent = '';
        st.items.forEach(function (it) {
          var li = doc.createElement('li');
          li.className = 'lrn-checklist__item' + (it.done ? ' is-done' : '');
          var a = doc.createElement(it.kind === 'read' ? 'span' : 'a');
          if (it.kind !== 'read') a.href = '#' + it.id;
          a.textContent = it.title;
          var mark = doc.createElement('span');
          mark.className = 'lrn-checklist__mark';
          mark.setAttribute('aria-hidden', 'true');
          var sr = doc.createElement('span');
          sr.className = 'visually-hidden';
          sr.textContent = it.done ? ' — выполнено' : ' — не выполнено';
          li.appendChild(mark); li.appendChild(a); li.appendChild(sr);
          ul.appendChild(li);
        });
      });
    });
    // «Продолжить» на странице темы.
    var cont = $('[data-continue]');
    if (cont && p.lastSection) {
      var s = sectionsData().filter(function (x) { return x.id === p.lastSection; })[0];
      if (s && s.href) {
        cont.href = s.href + (p.sections[s.id] && p.sections[s.id].anchor ? '#' + p.sections[s.id].anchor : '');
        cont.textContent = 'Продолжить: раздел ' + s.number;
      }
    }
  }

  /* ================= Маршрут темы ================= */

  // Один источник правды с учебником: этап-раздел пройден, когда в прогрессе раздела
  // отмечено «текст прочитан» (readAt), — и отметка в маршруте ставит/снимает именно её.
  // Лаборатория пройдена, если пройден хотя бы один сценарий или ученик отметил её сам.
  function stepDone(p, li) {
    var id = li.getAttribute('data-step');
    var sec = li.getAttribute('data-auto-section');
    var lab = li.getAttribute('data-auto-lab');
    if (sec) return !!(p.sections[sec] && p.sections[sec].readAt);
    if (typeof p.steps[id] === 'boolean') return p.steps[id];
    if (lab) return !!(p.labs[lab] && p.labs[lab].completed && p.labs[lab].completed.length);
    return false;
  }

  function setStep(p, li, done) {
    var sec = li.getAttribute('data-auto-section');
    if (!sec) { p.steps[li.getAttribute('data-step')] = done; return; }
    var s = p.sections[sec] || (p.sections[sec] = {});
    if (done) { if (!s.readAt) s.readAt = new Date().toISOString(); }
    else delete s.readAt;
  }

  // Листья маршрута — шаги с отметкой: одиночные этапы и элементы групп (параграфы, лаборатории).
  // Группа пройдена, когда пройдены её обязательные элементы (или все, если обязательных нет).
  function renderPath() {
    var box = $('[data-path]');
    if (!box) return;
    var p = LRN.progress.get(TOPIC);
    var leaves = $$('[data-step-check]', box).map(function (input) { return input.closest('[data-step]'); });
    var next = null, req = 0, reqDone = 0, anyDone = false;
    leaves.forEach(function (li) {
      var done = stepDone(p, li);
      var input = $('[data-step-check]', li);
      input.checked = done;
      input.disabled = false;
      li.classList.toggle('is-done', done);
      if (done) anyDone = true;
      if (li.classList.contains('is-required')) { req++; if (done) reqDone++; }
      if (!done && !next && li.classList.contains('is-required')) next = li;
    });
    if (!next) next = leaves.filter(function (li) { return !li.classList.contains('is-done'); })[0] || null;
    $$('[data-group]', box).forEach(function (g) {
      var items = $$('.lrn-path__sub-item', g);
      var ready = items.filter(function (li) { return $('[data-step-check]', li); });
      var must = ready.filter(function (li) { return li.classList.contains('is-required'); });
      var basis = must.length ? must : ready;
      var doneN = items.filter(function (li) { return li.classList.contains('is-done'); }).length;
      g.classList.toggle('is-done', basis.length > 0 && basis.every(function (li) { return li.classList.contains('is-done'); }));
      var count = $('[data-group-count]', g);
      if (count) count.textContent = count.getAttribute('data-label') + ' ' + doneN + ' из ' + items.length;
    });
    var word = anyDone ? 'следующий шаг' : 'начните здесь';
    $$('[data-step]', box).forEach(function (li) {
      li.classList.remove('is-next');
      var here = $('.lrn-path__here', li);
      if (here && here.closest('[data-step]') === li) here.textContent = '';
    });
    if (next) {
      next.classList.add('is-next');
      $('.lrn-path__here', next).textContent = word;
      var group = next.parentNode.closest('[data-group]');
      if (group) {
        // Группа ведёт к следующему элементу: ссылка в заголовке и подсказка.
        group.classList.add('is-next');
        var link = $('a.lrn-path__subtitle', next);
        var title = $('a.lrn-path__title', group);
        if (link && title) title.href = link.getAttribute('href');
        var num = $('.lrn-num', next);
        $('.lrn-path__here', group).textContent = word + (num ? ': параграф ' + num.textContent : '');
      }
    }
    var count = $('[data-path-count]', box);
    if (count) count.textContent = req && reqDone === req ? 'Обязательная часть пройдена ✓' : 'Пройдено: ' + reqDone + ' из ' + req;
  }

  function initPath() {
    var box = $('[data-path]');
    if (!box) return;
    box.addEventListener('change', function (e) {
      var id = e.target.getAttribute('data-step-check');
      if (!id) return;
      var li = e.target.closest('[data-step]');
      LRN.progress.update(TOPIC, function (p) { setStep(p, li, e.target.checked); });
      renderPath();
      renderProgress();
    });
    renderPath();
  }

  function initReading() {
    var article = $('[data-article]');
    if (!article || !SECTION) return;
    var bar = $('[data-readbar]');
    LRN.progress.update(TOPIC, function (p) {
      var s = p.sections[SECTION] || (p.sections[SECTION] = { openedAt: new Date().toISOString() });
      s.lastAt = new Date().toISOString();
      p.lastSection = SECTION;
    });
    LRN.events.emit({ verb: 'opened', object: TOPIC + '/book/' + SECTION });

    var headings = $$('h2[id]', article);
    var saved = LRN.progress.get(TOPIC).sections[SECTION] || {};
    var maxRead = saved.read || 0;
    var lastSaved = maxRead;
    var anchor = null;
    var savedAnchor = saved.anchor || null;

    // Положение статьи в документе кешируется и пересчитывается только при изменении размеров,
    // поэтому прокрутка не заставляет браузер заново считать раскладку.
    var geo = { top: 0, height: 0, vh: window.innerHeight };
    function cacheGeometry() {
      var rect = article.getBoundingClientRect();
      geo.top = rect.top + window.scrollY;
      geo.height = rect.height;
      geo.vh = window.innerHeight;
      if (useTimeline) {
        bar.style.setProperty('--lrn-read-start', Math.max(0, geo.top - geo.vh * 0.4) + 'px');
        bar.style.setProperty('--lrn-read-end', Math.max(1, geo.top + geo.height - geo.vh) + 'px');
      }
    }
    function ratioAt(y) {
      var total = geo.height - geo.vh * 0.6;
      return Math.max(0, Math.min(1, (y + geo.vh * 0.4 - geo.top) / Math.max(1, total)));
    }

    // Полоса прочитанного: там, где браузер умеет анимацию по прокрутке, её двигает CSS без JS;
    // в остальных браузерах — лёгкий обработчик без чтения раскладки.
    var useTimeline = !!(bar && window.CSS && CSS.supports && CSS.supports('animation-timeline: scroll()') &&
      !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches));
    if (useTimeline) bar.classList.add('is-timeline');
    var barTicking = false;
    function paintBar() {
      barTicking = false;
      bar.style.transform = 'scaleX(' + ratioAt(window.scrollY) + ')';
    }

    // Запись прогресса: только при смене раздела, приросте прочитанного на 5% или завершении.
    function save(force) {
      var finished = maxRead >= 0.98 && lastSaved < 0.98;
      var anchorChanged = anchor && anchor !== savedAnchor;
      if (!force && !finished && !anchorChanged && maxRead - lastSaved < 0.05) return;
      if (maxRead <= lastSaved && !anchorChanged) return;
      var read = maxRead, a = anchor;
      lastSaved = maxRead;
      if (a) savedAnchor = a;
      LRN.progress.update(TOPIC, function (p) {
        var s = p.sections[SECTION] || (p.sections[SECTION] = {});
        // Объединение с тем, что могла записать другая вкладка: прочитанное не уменьшается.
        s.read = Math.max(s.read || 0, Math.round(read * 100) / 100);
        if (a) s.anchor = a;
        if (finished && !s.readAt) s.readAt = new Date().toISOString();
      });
      if (finished) { LRN.events.emit({ verb: 'read', object: TOPIC + '/book/' + SECTION }); renderProgress(); }
    }
    var checkTimer = null;
    // Самая нижняя точка, до которой докручивали, запоминается на каждом событии прокрутки (это дёшево),
    // поэтому быстрый пролёт до конца и возврат наверх тоже засчитываются.
    var maxY = window.scrollY;
    function check() {
      checkTimer = null;
      var r = ratioAt(Math.max(maxY, window.scrollY));
      if (r > maxRead) maxRead = r;
      save(false);
    }

    // Текущий раздел — через IntersectionObserver: зона наблюдения — всё, что выше 30% высоты окна.
    var passed = {};
    if (headings.length && 'IntersectionObserver' in window) {
      var hio = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) { passed[e.target.id] = e.isIntersecting; });
        var a = null;
        headings.forEach(function (h) { if (passed[h.id]) a = h.id; });
        if (a !== anchor) { anchor = a; save(false); }
      }, { rootMargin: '100000px 0px -70% 0px' });
      headings.forEach(function (h) { hio.observe(h); });
    }

    cacheGeometry();
    if ('ResizeObserver' in window) {
      var ro = new ResizeObserver(function () { cacheGeometry(); if (bar && !useTimeline) paintBar(); });
      ro.observe(article);
      ro.observe(document.body);
    }
    window.addEventListener('resize', function () { cacheGeometry(); if (bar && !useTimeline) paintBar(); check(); });
    window.addEventListener('scroll', function () {
      var y = window.scrollY;
      if (y > maxY) maxY = y;
      if (bar && !useTimeline && !barTicking) { barTicking = true; requestAnimationFrame(paintBar); }
      if (!checkTimer) checkTimer = setTimeout(check, 250);
    }, { passive: true });
    // Перед уходом со страницы несохранённый остаток записывается сразу.
    function flush() {
      if (checkTimer) { clearTimeout(checkTimer); checkTimer = null; }
      var r = ratioAt(Math.max(maxY, window.scrollY));
      if (r > maxRead) maxRead = r;
      save(true);
    }
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') flush(); });
    if (bar && !useTimeline) paintBar();
    check();

    // Нижняя панель на телефоне прячется при прокрутке вниз и возвращается при прокрутке вверх.
    var bottomBar = $('.lrn-bottombar');
    if (bottomBar) {
      var lastY = window.scrollY;
      window.addEventListener('scroll', function () {
        var y = window.scrollY, dy = y - lastY;
        if (Math.abs(dy) < 8) return;
        var nearEnd = y + window.innerHeight >= document.documentElement.scrollHeight - 80;
        bottomBar.classList.toggle('is-hidden', dy > 0 && y > 160 && !nearEnd);
        lastY = y;
      }, { passive: true });
      // Пока ученик работает с упражнением или лабораторией, панель не заслоняет кнопки.
      article.addEventListener('focusin', function (e) {
        if (e.target.matches('input, button, select, textarea, summary')) bottomBar.classList.add('is-hidden');
      });
    }
  }

  /* ================= Всплывающие определения ================= */

  function initGlossary() {
    var pop = $('#lrn-pop');
    if (!pop || !D.glossary) return;
    var openFor = null;
    var openedAtY = 0;
    function close() {
      pop.hidden = true;
      if (openFor) { openFor.setAttribute('aria-expanded', 'false'); openFor.focus(); }
      openFor = null;
    }
    $$('.lrn-term').forEach(function (a) {
      a.setAttribute('role', 'button');
      a.setAttribute('aria-haspopup', 'dialog');
      a.setAttribute('aria-expanded', 'false');
      a.addEventListener('click', function (e) {
        var c = D.glossary[a.dataset.concept];
        if (!c) return;
        e.preventDefault();
        if (openFor === a) { close(); return; }
        if (openFor) openFor.setAttribute('aria-expanded', 'false');
        openFor = a;
        a.setAttribute('aria-expanded', 'true');
        $('.lrn-pop__term', pop).textContent = c.term;
        $('.lrn-pop__def', pop).textContent = c.definition;
        $('.lrn-pop__more', pop).href = c.href;
        pop.hidden = false;
        if (window.matchMedia('(min-width: 721px)').matches) {
          var r = a.getBoundingClientRect();
          var w = pop.offsetWidth;
          var left = Math.min(Math.max(12, r.left + r.width / 2 - w / 2), window.innerWidth - w - 12);
          var top = r.bottom + 10;
          if (top + pop.offsetHeight > window.innerHeight - 12) top = r.top - pop.offsetHeight - 10;
          pop.style.left = left + 'px';
          pop.style.top = top + 'px';
        } else {
          pop.style.left = '';
          pop.style.top = '';
        }
        openedAtY = window.scrollY;
        $('.lrn-pop__more', pop).focus({ preventScroll: true });
        LRN.events.emit({ verb: 'looked-up', object: 'glossary/' + a.dataset.concept });
      });
    });
    $('[data-close="pop"]', pop).addEventListener('click', close);
    doc.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !pop.hidden) close(); });
    doc.addEventListener('click', function (e) {
      if (!pop.hidden && !pop.contains(e.target) && !e.target.closest('.lrn-term')) { pop.hidden = true; if (openFor) openFor.setAttribute('aria-expanded', 'false'); openFor = null; }
    });
    window.addEventListener('scroll', function () {
      // Закрывается только при заметной прокрутке: инерция после нажатия не должна его сразу прятать.
      if (!pop.hidden && Math.abs(window.scrollY - openedAtY) > 48 && window.matchMedia('(min-width: 721px)').matches) { pop.hidden = true; if (openFor) openFor.setAttribute('aria-expanded', 'false'); openFor = null; }
    }, { passive: true });
  }

  /* ================= Интерактивная схема ================= */

  function blockKey(id) { return SECTION + '/' + id; }

  function setStatus(box, text, done) {
    var st = $('[data-status]', box);
    if (!st) return;
    st.textContent = text;
    st.classList.toggle('is-done', !!done);
  }

  function initFlow(box) {
    var id = box.dataset.block;
    var data = D.blocks[id];
    var saved = (LRN.progress.get(TOPIC).blocks[blockKey(id)] || {}).state || {};
    var opened = saved.opened || [data.steps[0]];
    var seen = saved.persp || (data.perspectives.length ? [data.perspectives[0]] : []);
    var done = false;

    function save() {
      var needPersp = Math.min(2, data.perspectives.length);
      var complete = data.steps.every(function (s) { return opened.indexOf(s) !== -1; }) && seen.length >= needPersp;
      LRN.progress.update(TOPIC, function (p) {
        var b = p.blocks[blockKey(id)] || (p.blocks[blockKey(id)] = {});
        b.state = { opened: opened, persp: seen };
        if (complete && !b.done) { b.done = true; b.doneAt = new Date().toISOString(); }
      });
      if (complete && !done) {
        done = true;
        LRN.events.emit({ verb: 'explored', object: TOPIC + '/' + blockKey(id) });
        renderProgress();
      }
      setStatus(box, complete
        ? 'Схема изучена ✓'
        : 'Откройте все шаги' + (data.perspectives.length > 1 ? ' и сравните хотя бы две ситуации' : '') +
          ' · открыто ' + opened.length + ' из ' + data.steps.length, complete);
    }

    var stepsEls = $$('.lrn-flow__step', box);
    stepsEls.forEach(function (li) {
      var step = li.dataset.step;
      var btn = $('.lrn-flow__btn', li);
      var body = $('.lrn-flow__body', li);
      function set(open) {
        btn.setAttribute('aria-expanded', String(open));
        body.hidden = !open;
        li.classList.toggle('is-open', open);
      }
      li._set = set;
      if (opened.indexOf(step) !== -1) btn.classList.add('is-seen');
      btn.addEventListener('click', function () {
        var open = btn.getAttribute('aria-expanded') !== 'true';
        // Открыт один шаг: на широком экране пояснение показывается под рядом шагов.
        if (open) stepsEls.forEach(function (other) { if (other !== li) other._set(false); });
        set(open);
        btn.classList.add('is-seen');
        if (open && opened.indexOf(step) === -1) { opened.push(step); save(); }
      });
    });
    stepsEls.forEach(function (li, i) { li._set(i === 0); });

    var chips = $$('[data-persp]', $('.lrn-flow__persp', box) || box).filter(function (el) { return el.tagName === 'BUTTON'; });
    function showPersp(pid) {
      chips.forEach(function (c) { c.setAttribute('aria-pressed', String(c.dataset.persp === pid)); });
      $$('.lrn-flow__note', box).forEach(function (n) { n.hidden = n.dataset.persp !== pid; });
      box.dataset.persp = pid;
    }
    chips.forEach(function (c) {
      c.addEventListener('click', function () {
        showPersp(c.dataset.persp);
        if (seen.indexOf(c.dataset.persp) === -1) { seen.push(c.dataset.persp); save(); }
      });
    });
    if (seen.length) showPersp(seen[seen.length - 1]);
    box.classList.add('is-live');
    done = !!(LRN.progress.get(TOPIC).blocks[blockKey(id)] || {}).done;
    save();
  }

  /* ================= Упражнение (классификация) ================= */

  function initExercise(box) {
    var id = box.dataset.block;
    var data = D.blocks[id];
    var OLY = window.OLY;
    var type = OLY.types.get('matching');
    // Классификация в общей модели платформы — соответствие: варианты — группы, позиции — объекты.
    var task = {
      options: data.categories.map(function (c) { return c.label; }),
      items: data.items.map(function (it) {
        return { text: it.id, match: data.categories.map(function (c) { return c.id; }).indexOf(it.category) + 1 };
      })
    };
    var items = $$('.lrn-ex__item', box);
    var checkBtn = $('[data-action="check"]', box);
    var retryBtn = $('[data-action="retry"]', box);
    var count = $('[data-count]', box);
    var resultEl = $('[data-result]', box);
    var summary = $('.lrn-ex__summary', box);
    var catIndex = {};
    data.categories.forEach(function (c, i) { catIndex[c.id] = i + 1; });

    function response() {
      return items.map(function (li) {
        var checked = $('input:checked', li);
        return checked ? catIndex[checked.value] : null;
      });
    }
    function updateCount() {
      var r = response();
      var filled = r.filter(function (x) { return x !== null; }).length;
      count.textContent = 'Отвечено ' + filled + ' из ' + items.length;
      checkBtn.disabled = !type.isComplete(task, r);
    }
    function lock(locked) {
      $$('input', box).forEach(function (input) { input.disabled = locked; });
    }
    function showResult(resp, result, announce) {
      items.forEach(function (li, i) {
        var it = data.items[i];
        var ok = result.details.perItem[i];
        var fb = $('.lrn-ex__feedback', li);
        li.classList.toggle('is-right', ok);
        li.classList.toggle('is-wrong', !ok);
        var right = data.categories[task.items[i].match - 1].label;
        fb.innerHTML = '<p class="lrn-ex__verdict">' + (ok ? '<span aria-hidden="true">✓</span> Верно' : '<span aria-hidden="true">✕</span> Неверно. Правильно: «' + LRN.esc(right) + '»') + '</p>' +
          (it.explanation ? '<p class="lrn-ex__expl">' + it.explanation + '</p>' : '');
        fb.hidden = false;
        $$('input', li).forEach(function (input) {
          input.closest('label').classList.toggle('is-key', catIndex[input.value] === task.items[i].match);
        });
      });
      var right = result.details.perItem.filter(Boolean).length;
      resultEl.hidden = false;
      resultEl.className = 'lrn-ex__result ' + (result.verdict === 'correct' ? 'is-right' : 'is-partial');
      resultEl.textContent = result.verdict === 'correct'
        ? 'Всё верно: ' + right + ' из ' + items.length + '.'
        : 'Верно ' + right + ' из ' + items.length + '. Посмотрите объяснения у отмеченных объектов — и попробуйте ещё раз.';
      if (summary) summary.hidden = false;
      checkBtn.hidden = true;
      retryBtn.hidden = false;
      count.textContent = '';
      lock(true);
      if (announce) resultEl.focus && resultEl.setAttribute('tabindex', '-1');
    }

    box.addEventListener('change', function () {
      updateCount();
      LRN.progress.update(TOPIC, function (p) {
        var b = p.blocks[blockKey(id)] || (p.blocks[blockKey(id)] = {});
        b.fingerprint = data.fingerprint;
        b.draft = response();
      });
    });
    checkBtn.addEventListener('click', function () {
      var resp = type.cleanResponse(task, response());
      var result = type.check(task, resp);
      var p = LRN.progress.update(TOPIC, function (pp) {
        var b = pp.blocks[blockKey(id)] || (pp.blocks[blockKey(id)] = {});
        b.fingerprint = data.fingerprint;
        b.response = resp;
        b.result = { verdict: result.verdict, perItem: result.details.perItem };
        b.attempts = (b.attempts || 0) + 1;
        if (!b.firstResult) b.firstResult = { verdict: result.verdict, right: result.details.perItem.filter(Boolean).length };
        b.done = true;
        delete b.draft;
      });
      LRN.events.emit({ verb: 'checked', object: TOPIC + '/' + blockKey(id), result: { verdict: result.verdict, right: result.details.perItem.filter(Boolean).length, total: items.length, attempt: p.blocks[blockKey(id)].attempts } });
      showResult(resp, result, true);
      resultEl.setAttribute('tabindex', '-1');
      resultEl.focus();
      renderProgress();
    });
    retryBtn.addEventListener('click', function () {
      items.forEach(function (li) {
        li.classList.remove('is-right', 'is-wrong');
        $('.lrn-ex__feedback', li).hidden = true;
        $$('input', li).forEach(function (input) { input.checked = false; input.closest('label').classList.remove('is-key'); });
      });
      resultEl.hidden = true;
      if (summary) summary.hidden = true;
      checkBtn.hidden = false;
      retryBtn.hidden = true;
      lock(false);
      updateCount();
      $('input', box).focus();
    });

    // Восстановление: ответ принимается, только если упражнение не изменилось.
    lock(false);
    var saved = LRN.progress.get(TOPIC).blocks[blockKey(id)];
    if (saved && saved.fingerprint && saved.fingerprint !== data.fingerprint) {
      resultEl.hidden = false;
      resultEl.className = 'lrn-ex__result is-partial';
      resultEl.textContent = 'Упражнение изменилось после вашего ответа — выполните его заново.';
    } else if (saved) {
      var restore = saved.response || saved.draft;
      if (restore) {
        items.forEach(function (li, i) {
          var n = restore[i];
          if (!n) return;
          var input = $('input[value="' + data.categories[n - 1].id + '"]', li);
          if (input) input.checked = true;
        });
      }
      if (saved.response) {
        try {
          var resp = type.cleanResponse(task, saved.response);
          showResult(resp, type.check(task, resp), false);
        } catch (e) { /* повреждённая запись — упражнение просто открыто заново */ }
      }
    }
    updateCount();
    if (!retryBtn.hidden) count.textContent = '';
    box.classList.add('is-live');
  }

  /* ================= Лаборатория (ленивая загрузка) ================= */

  var loading = {};
  function loadScript(src) {
    if (!loading[src]) {
      loading[src] = new Promise(function (resolve, reject) {
        var s = doc.createElement('script');
        s.src = src;
        s.onload = resolve;
        s.onerror = reject;
        doc.body.appendChild(s);
      });
    }
    return loading[src];
  }

  function initLab(box) {
    var labId = box.dataset.lab;
    var params = D.labParams && D.labParams[labId];
    if (!params) return;
    var mountEl = $('[data-lab-root]', box);
    function start() {
      loadScript(D.labScripts[params.engine]).then(function () {
        var engine = LRN.labs.get(params.engine);
        var p = LRN.progress.get(TOPIC);
        var rec = p.labs[labId] || {};
        function status() {
          var r = (LRN.progress.get(TOPIC).labs[labId] || {}).completed || [];
          var names = params.scenarios.filter(function (s) { return r.indexOf(s.id) !== -1; }).map(function (s) { return '«' + s.title + '»'; });
          setStatus(box, names.length ? 'Пройдено: ' + names.join(', ') + ' ✓' : 'Пройдите хотя бы один сценарий до конца', names.length > 0);
        }
        engine.mount(mountEl, params, {
          state: rec.state || null,
          scenario: box.dataset.scenario,
          asset: asset,
          save: function (state) {
            LRN.progress.update(TOPIC, function (pp) {
              var l = pp.labs[labId] || (pp.labs[labId] = { completed: [] });
              l.state = state;
            });
          },
          complete: function (info) {
            var first = false;
            LRN.progress.update(TOPIC, function (pp) {
              var l = pp.labs[labId] || (pp.labs[labId] = { completed: [] });
              if (l.completed.indexOf(info.scenario) === -1) { l.completed.push(info.scenario); first = true; }
            });
            if (first) {
              LRN.events.emit({ verb: 'completed', object: TOPIC + '/lab/' + labId, result: { scenario: info.scenario } });
              renderProgress();
            }
            status();
          }
        });
        status();
        box.classList.add('is-live');
      }).catch(function () {
        box.classList.add('is-failed');
        mountEl.textContent = 'Не удалось загрузить лабораторию. Проверьте подключение и обновите страницу.';
      });
    }
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        if (entries.some(function (e) { return e.isIntersecting; })) { io.disconnect(); start(); }
      }, { rootMargin: '400px 0px' });
      io.observe(box);
    } else start();
  }

  /* ================= Видео ================= */

  // Одна лекция на нескольких площадках: выбранная площадка хранится в настройках чтения.
  function videoSource() {
    var list = (D.video && D.video.sources) || [];
    var pref = settings().videoProvider;
    return list.filter(function (x) { return x.provider === pref; })[0] || list[0] || null;
  }

  function makePoster(v) {
    if (!v.poster) return null;
    var pic = doc.createElement('picture');
    pic.className = 'lrn-player__poster';
    (v.posterSources || []).forEach(function (s) {
      var so = doc.createElement('source');
      so.type = s.type; so.srcset = s.srcset; so.sizes = v.posterSizes || '100vw';
      pic.appendChild(so);
    });
    var img = doc.createElement('img');
    img.alt = ''; img.width = 1280; img.height = 720; img.loading = 'lazy'; img.decoding = 'async';
    img.src = v.poster;
    pic.appendChild(img);
    return pic;
  }

  function renderPlayer(el, moment, autoplay) {
    var v = D.video;
    // Обложка вставлена в разметку сборщиком (или создаётся здесь) и переиспользуется при перерисовке.
    var poster = el._poster || (el._poster = el.querySelector('.lrn-player__poster') || makePoster(v));
    el.textContent = '';
    el._moment = moment || null;
    var sec = moment ? moment.sec : 0;
    var src = videoSource();
    var url = src && LRN.videoEmbedUrl(src.provider, src.id, sec, src.hash);
    var provider = src ? LRN.VIDEO_PROVIDERS[src.provider] || src.provider : '';
    if (!url) {
      var ph = doc.createElement('div');
      ph.className = 'lrn-player__placeholder';
      ph.innerHTML = '<span class="lrn-player__play" aria-hidden="true">▶</span>' +
        '<span class="lrn-player__text"><strong>Видео будет подключено позже</strong>' +
        '<span>' + (moment ? 'Фрагмент начнётся с ' + LRN.esc(moment.at) + ': «' + LRN.esc(moment.title) + '»' : 'Ссылка на лекцию появится после публикации') + '</span>' +
        '</span>';
      el.appendChild(ph);
      return;
    }
    function embed() {
      var iframe = doc.createElement('iframe');
      iframe.src = url;
      iframe.title = v.title + (moment ? ' — ' + moment.title : '');
      iframe.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
      iframe.allowFullscreen = true;
      iframe.loading = 'lazy';
      el.textContent = '';
      el.appendChild(iframe);
    }
    if (autoplay && el.dataset.consent === 'yes') { embed(); return; }
    // Фасад: сторонний плеер загружается только по нажатию.
    var b = doc.createElement('button');
    b.type = 'button';
    b.className = 'lrn-player__facade';
    b.innerHTML = '<span class="lrn-player__play" aria-hidden="true">▶</span><span class="lrn-player__text"><strong>Смотреть' +
      (moment ? ' с ' + LRN.esc(moment.at) : '') + '</strong><span>Видео загрузится с ' + LRN.esc(provider) + '</span></span>';
    // Обложка ролика (poster в video.yaml) — собственная копия на сайте, без обращения к площадке до нажатия.
    b.setAttribute('aria-label', 'Смотреть видеолекцию «' + v.title + '»' + (moment ? ' с ' + moment.at : '') + ' на ' + provider);
    if (poster) { b.classList.add('has-poster'); b.insertBefore(poster, b.firstChild); }
    b.addEventListener('click', function () { el.dataset.consent = 'yes'; embed(); });
    el.appendChild(b);
  }

  function momentById(ref) {
    var id = String(ref || '').replace(/^video\//, '');
    var m = D.video && D.video.moments[id];
    return m ? Object.assign({ id: id }, m) : null;
  }

  function initVideoSwitch() {
    var src = videoSource();
    function mark() {
      var cur = videoSource();
      $$('[data-provider]').forEach(function (b) { b.setAttribute('aria-pressed', String(!!cur && b.dataset.provider === cur.provider)); });
    }
    mark();
    $$('[data-provider]').forEach(function (b) {
      b.addEventListener('click', function () {
        var s = settings();
        s.videoProvider = b.dataset.provider;
        LRN.store.save('settings', s);
        mark();
        // Плееры перерисовываются на выбранной площадке; уже запущенный — сразу с той же точки фрагмента.
        $$('[data-player]').forEach(function (el) {
          if (!el.closest('dialog') || el.closest('dialog').open) renderPlayer(el, el._moment, !!el.querySelector('iframe'));
        });
        LRN.events.emit({ verb: 'configured', object: 'settings/videoProvider', result: { value: b.dataset.provider } });
      });
    });
    return src;
  }

  function initVideo() {
    if (!D.video) return;
    initVideoSwitch();
    $$('[data-player-inline]').forEach(function (el) { renderPlayer(el, null, false); });
    var dlg = $('#lrn-video');
    var pagePlayer = $('.lrn-player--page');
    if (pagePlayer) {
      var hash = location.hash.slice(1);
      var initial = momentById(hash);
      renderPlayer(pagePlayer, initial, false);
      $$('[data-seek]').forEach(function (b) {
        b.addEventListener('click', function () {
          var m = momentById(b.closest('.lrn-moment').id);
          renderPlayer(pagePlayer, m, true);
          history.replaceState(null, '', '#' + m.id);
          $$('.lrn-moment').forEach(function (li) { li.classList.toggle('is-current', li.id === m.id); });
          pagePlayer.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          LRN.events.emit({ verb: 'watched', object: TOPIC + '/video/' + m.id });
        });
      });
      if (initial) $$('.lrn-moment').forEach(function (li) { li.classList.toggle('is-current', li.id === initial.id); });
    }
    if (!dlg) return;
    var player = $('[data-player]', dlg);
    $$('[data-moment]').forEach(function (a) {
      a.addEventListener('click', function (e) {
        var m = momentById(a.dataset.moment);
        if (!m || !dlg.showModal) return;
        e.preventDefault();
        renderPlayer(player, m, false);
        $('#lrn-video-title', dlg).textContent = D.video.title;
        $('[data-moment-info]', dlg).innerHTML = '<span class="lrn-sticker lrn-sticker--lime">' + LRN.esc(m.at) + '</span> ' + LRN.esc(m.title);
        $('[data-video-page]', dlg).href = D.video.href + '#' + m.id;
        dlg.showModal();
        LRN.events.emit({ verb: 'opened', object: TOPIC + '/video/' + m.id });
      });
    });
    $('[data-close="video"]', dlg).addEventListener('click', function () { dlg.close(); });
    dlg.addEventListener('close', function () { player.textContent = ''; });
    dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
  }

  /* ================= Запуск ================= */

  function init() {
    initSettings();
    if (!TOPIC) return;
    initToc();
    initGlossary();
    $$('.lrn-block[data-kind="flow"]').forEach(initFlow);
    $$('.lrn-block[data-kind="exercise"]').forEach(initExercise);
    $$('.lrn-block[data-kind="lab"]').forEach(initLab);
    initVideo();
    initReading();
    renderProgress();
    initPath();
    LRN.store.subscribe(function (name, value, info) { if (info && info.external && name === 'topic:' + TOPIC) { renderProgress(); renderPath(); } });
    doc.documentElement.classList.add('lrn-js');
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();
})();
