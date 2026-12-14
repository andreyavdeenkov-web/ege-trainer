/**
 * Учебник: хранилище прогресса, шина событий, экспорт и импорт.
 *
 * Всё, что учебник сохраняет, проходит через адаптер LRN.store. Сейчас это
 * localStorage; серверное хранилище подключается заменой адаптера
 * (LRN.store.use(adapter)) без изменений в блоках и страницах.
 * Значимые действия ученика публикуются как события LRN.events
 * (кто-что-с-чем-результат, по образцу xAPI) и копятся в очереди outbox
 * для будущей синхронизации.
 *
 * Ключи:
 *   learn:v1:course:<id курса> — прогресс по курсу: документы (главы, разделы, видео),
 *                                блоки (<id документа>/<id блока>), лаборатории
 *   (прогресс по курсу, а не по теме: одна глава может относиться к нескольким темам;
 *    сводка по теме считается из прогресса её ресурсов)
 *   learn:v1:settings         — настройки чтения
 *   learn:v1:outbox           — очередь событий (не отправляется, пока нет сервера)
 */
(function (root) {
  'use strict';

  var LRN = root.LRN || (root.LRN = {});
  var PREFIX = 'learn:v1:';
  var OUTBOX_LIMIT = 500;

  /* ---------- Адаптеры ---------- */

  function localAdapter() {
    var ls = null;
    try {
      ls = root.localStorage;
      var probe = PREFIX + 'probe';
      ls.setItem(probe, '1');
      ls.removeItem(probe);
    } catch (e) { ls = null; }
    var memory = Object.create(null);
    return {
      available: !!ls,
      get: function (key) {
        var raw = ls ? ls.getItem(key) : memory[key];
        if (raw === null || raw === undefined) return null;
        try { return JSON.parse(raw); } catch (e) { return null; }
      },
      set: function (key, value) {
        var raw = JSON.stringify(value);
        if (ls) {
          try { ls.setItem(key, raw); return true; } catch (e) { return false; }
        }
        memory[key] = raw;
        return true;
      },
      remove: function (key) { if (ls) ls.removeItem(key); else delete memory[key]; },
      keys: function () {
        if (!ls) return Object.keys(memory);
        var out = [];
        for (var i = 0; i < ls.length; i++) out.push(ls.key(i));
        return out;
      }
    };
  }

  var adapter = localAdapter();
  var listeners = [];

  var store = {
    use: function (next) { adapter = next; },
    get available() { return adapter.available !== false; },
    load: function (name) { return adapter.get(PREFIX + name); },
    save: function (name, value) {
      var ok = adapter.set(PREFIX + name, value);
      listeners.forEach(function (fn) { try { fn(name, value); } catch (e) { /* слушатель не ломает сохранение */ } });
      return ok;
    },
    remove: function (name) { adapter.remove(PREFIX + name); },
    names: function () {
      return adapter.keys().filter(function (k) { return k && k.indexOf(PREFIX) === 0; })
        .map(function (k) { return k.slice(PREFIX.length); });
    },
    subscribe: function (fn) { listeners.push(fn); }
  };

  // Изменения из другой вкладки.
  if (root.addEventListener) {
    root.addEventListener('storage', function (e) {
      if (!e.key || e.key.indexOf(PREFIX) !== 0) return;
      var name = e.key.slice(PREFIX.length);
      var value = null;
      try { value = e.newValue ? JSON.parse(e.newValue) : null; } catch (err) { value = null; }
      listeners.forEach(function (fn) { fn(name, value, { external: true }); });
    });
  }

  /* ---------- События ---------- */

  var handlers = [];
  var events = {
    /** e: { verb, object, result?, context? } */
    emit: function (e) {
      var event = {
        verb: e.verb, object: e.object, result: e.result || null,
        context: e.context || null, at: new Date().toISOString()
      };
      var box = store.load('outbox') || [];
      box.push(event);
      if (box.length > OUTBOX_LIMIT) box = box.slice(box.length - OUTBOX_LIMIT);
      store.save('outbox', box);
      handlers.forEach(function (fn) { try { fn(event); } catch (err) { /* обработчик не ломает учебник */ } });
    },
    on: function (fn) { handlers.push(fn); }
  };

  /* ---------- Прогресс по курсу ---------- */

  function emptyCourse(courseId) {
    return { schemaVersion: 2, courseId: courseId, updatedAt: null, lastDoc: null, docs: {}, blocks: {}, labs: {} };
  }

  function validCourse(value, courseId) {
    return value && typeof value === 'object' && value.schemaVersion === 2 && value.courseId === courseId &&
      value.docs && value.blocks && value.labs;
  }

  var progress = {
    get: function (courseId) {
      var value = store.load('course:' + courseId);
      return validCourse(value, courseId) ? value : emptyCourse(courseId);
    },
    /** Изменение с повторным чтением: не затирает то, что успела записать другая вкладка. */
    update: function (courseId, fn) {
      var value = progress.get(courseId);
      fn(value);
      value.updatedAt = new Date().toISOString();
      store.save('course:' + courseId, value);
      return value;
    },
    /**
     * Сводка по ресурсу: track — список элементов из данных страницы
     * ({ kind: 'read' | 'block' | 'state' | 'lab', id, lab?, title }).
     *   block — блок с отметкой done (упражнение, схема);
     *   state — блок книжной среды, где ученик что-то сделал (есть сохранённое состояние).
     */
    docState: function (p, doc) {
      var items = (doc.track || []).map(function (t) {
        var done = false;
        var b = p.blocks[doc.id + '/' + t.id];
        if (t.kind === 'read') done = !!(p.docs[doc.id] && p.docs[doc.id].readAt);
        else if (t.kind === 'lab') done = !!(p.labs[t.lab] && p.labs[t.lab].completed && p.labs[t.lab].completed.length);
        else if (t.kind === 'state') done = !!b || Object.keys(p.blocks).some(function (k) { return k.indexOf(doc.id + '/' + t.id + ':') === 0; });
        else done = !!(b && b.done);
        return { id: t.id, kind: t.kind, title: t.title, done: done };
      });
      var done = items.filter(function (x) { return x.done; }).length;
      return { items: items, done: done, total: items.length, pct: items.length ? Math.round(done / items.length * 100) : 0 };
    }
  };

  /**
   * Состояние блоков одного документа (книжная среда): «ключ → строка».
   * Ключи прежнего учебника гражданского права (sch:book:<id главы>:<ключ>)
   * переносятся при первом обращении; старые записи не удаляются.
   */
  function docStore(courseId, docId) {
    var legacy = ['sch:book:' + docId + ':', 'sch-proto:hybrid:' + docId + ':'];
    try {
      var ls = root.localStorage;
      var found = {};
      for (var i = 0; ls && i < ls.length; i++) {
        var k = ls.key(i);
        legacy.forEach(function (pre) { if (k && k.indexOf(pre) === 0) found[k.slice(pre.length)] = ls.getItem(k); });
      }
      var names = Object.keys(found);
      if (names.length) {
        progress.update(courseId, function (p) {
          names.forEach(function (n) { if (!p.blocks[docId + '/' + n]) p.blocks[docId + '/' + n] = { state: found[n], migrated: true }; });
        });
      }
    } catch (e) { /* без доступа к хранилищу — без переноса */ }
    return {
      get: function (name) {
        var b = progress.get(courseId).blocks[docId + '/' + name];
        return b && b.state !== undefined ? b.state : null;
      },
      set: function (name, value) {
        progress.update(courseId, function (p) { p.blocks[docId + '/' + name] = { state: value, at: new Date().toISOString() }; });
        return store.available;
      }
    };
  }

  /* ---------- Экспорт и импорт ---------- */

  var FORMAT = 'learn-progress';

  var transfer = {
    exportData: function () {
      var data = {};
      store.names().forEach(function (name) {
        if (name === 'outbox') return;
        data[name] = store.load(name);
      });
      return { format: FORMAT, version: 1, exportedAt: new Date().toISOString(), data: data };
    },
    /** → { ok, count } или { ok: false, reason } */
    importData: function (file) {
      if (!file || file.format !== FORMAT || file.version !== 1 || !file.data || typeof file.data !== 'object') {
        return { ok: false, reason: 'Это не файл прогресса учебника.' };
      }
      var names = Object.keys(file.data).filter(function (n) {
        if (n === 'settings') return true;
        var m = /^course:([A-Za-z0-9-]+)$/.exec(n);
        return m && validCourse(file.data[n], m[1]);
      });
      if (!names.length) return { ok: false, reason: 'В файле нет данных прогресса.' };
      names.forEach(function (n) { store.save(n, file.data[n]); });
      return { ok: true, count: names.length };
    },
    reset: function () {
      store.names().forEach(function (name) { if (name !== 'settings') store.remove(name); });
    }
  };

  LRN.store = store;
  LRN.events = events;
  LRN.progress = progress;
  LRN.docStore = docStore;
  LRN.transfer = transfer;

  if (typeof module !== 'undefined' && module.exports) module.exports = LRN;
})(typeof window !== 'undefined' ? window : globalThis);
