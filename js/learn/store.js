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
 *   learn:v1:topic:<id темы>  — прогресс темы (разделы, блоки, лаборатории)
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

  /* ---------- Прогресс темы ---------- */

  function emptyTopic(topicId) {
    return { schemaVersion: 1, topicId: topicId, updatedAt: null, lastSection: null, sections: {}, blocks: {}, labs: {}, steps: {} };
  }

  function validTopic(value, topicId) {
    return value && typeof value === 'object' && value.schemaVersion === 1 && value.topicId === topicId &&
      value.sections && value.blocks && value.labs;
  }

  var progress = {
    get: function (topicId) {
      var value = store.load('topic:' + topicId);
      if (!validTopic(value, topicId)) return emptyTopic(topicId);
      if (!value.steps) value.steps = {}; // отметки маршрута темы (появились позже остальных полей)
      return value;
    },
    /** Изменение с повторным чтением: не затирает то, что успела записать другая вкладка. */
    update: function (topicId, fn) {
      var value = progress.get(topicId);
      fn(value);
      value.updatedAt = new Date().toISOString();
      store.save('topic:' + topicId, value);
      return value;
    },
    /** Доля выполненного в разделе: track — список из данных страницы. */
    sectionState: function (p, section) {
      var items = (section.track || []).map(function (t) {
        var done = false;
        if (t.kind === 'read') done = !!(p.sections[section.id] && p.sections[section.id].readAt);
        else if (t.kind === 'lab') done = !!(p.labs[t.lab] && p.labs[t.lab].completed && p.labs[t.lab].completed.length);
        else done = !!(p.blocks[section.id + '/' + t.id] && p.blocks[section.id + '/' + t.id].done);
        return { id: t.id, kind: t.kind, title: t.title, done: done };
      });
      var done = items.filter(function (x) { return x.done; }).length;
      return { items: items, done: done, total: items.length, pct: items.length ? Math.round(done / items.length * 100) : 0 };
    }
  };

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
        var m = /^topic:([a-z0-9-]+)$/.exec(n);
        return m && validTopic(file.data[n], m[1]);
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
  LRN.transfer = transfer;

  if (typeof module !== 'undefined' && module.exports) module.exports = LRN;
})(typeof window !== 'undefined' ? window : globalThis);
