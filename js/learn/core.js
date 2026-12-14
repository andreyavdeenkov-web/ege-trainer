/**
 * Учебник (LRN): ядро модели контента. Чистые функции, работают и в браузере,
 * и в Node (скрипт подготовки, тесты, будущий редактор преподавателя).
 *
 * Канонический документ раздела — дерево блоков (схема lrn-doc/1):
 *   { schema: 'lrn-doc/1', meta: {...}, blocks: [ { type, id?, ...поля } ] }
 * Markdown-файл в content/ — только одна из сериализаций этого дерева
 * (scripts/learn/markdown.js). Визуальный редактор будет работать с тем же
 * деревом и тем же реестром блоков: формы настроек строятся по fields.
 *
 * Строчная разметка (поля типа richtext) — закрытый набор, который однозначно
 * переводится в отметки визуального редактора (bold, italic, highlight, link):
 *   **жирный**  *курсив*  ==смысловой акцент==
 *   [[текст|id-понятия]]            ссылка на понятие словаря
 *   [текст](ref:book/choice#alt-cost) ссылка внутри школы (по id, не по адресу)
 *   [текст](https://…)             внешняя ссылка
 *   \*  — экранирование
 * HTML в контенте не допускается: всё экранируется.
 */
(function (root) {
  'use strict';

  var LRN = root.LRN || (root.LRN = {});

  LRN.SCHEMA = 'lrn-doc/1';

  /* ---------- Экранирование ---------- */

  function esc(value) {
    return String(value === undefined || value === null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  /* ---------- Строчная разметка ---------- */

  var MARKS = { '**': 'strong', '*': 'em', '==': 'mark' };

  /** Разбор строки в последовательность узлов: text, mark (переключатель), concept, link. */
  function tokenize(src) {
    var out = [];
    var buf = '';
    var i = 0;
    function flush() { if (buf) { out.push({ t: 'text', v: buf }); buf = ''; } }
    while (i < src.length) {
      var ch = src[i];
      if (ch === '\\' && i + 1 < src.length) { buf += src[i + 1]; i += 2; continue; }
      if (src.startsWith('[[', i)) {
        var end = src.indexOf(']]', i + 2);
        var inner = end === -1 ? null : src.slice(i + 2, end);
        if (inner && inner.indexOf('|') !== -1) {
          flush();
          var bar = inner.lastIndexOf('|');
          out.push({ t: 'concept', label: inner.slice(0, bar), id: inner.slice(bar + 1).trim() });
          i = end + 2;
          continue;
        }
      }
      if (ch === '[') {
        var close = findClose(src, i);
        if (close !== -1 && src[close + 1] === '(') {
          var paren = src.indexOf(')', close + 2);
          if (paren !== -1) {
            flush();
            out.push({ t: 'link', label: src.slice(i + 1, close), href: src.slice(close + 2, paren).trim() });
            i = paren + 1;
            continue;
          }
        }
      }
      if (src.startsWith('**', i)) { flush(); out.push({ t: 'mark', m: '**' }); i += 2; continue; }
      if (src.startsWith('==', i)) { flush(); out.push({ t: 'mark', m: '==' }); i += 2; continue; }
      if (ch === '*') { flush(); out.push({ t: 'mark', m: '*' }); i += 1; continue; }
      buf += ch;
      i += 1;
    }
    flush();
    return out;
  }

  /** Закрывающая ] с учётом вложенных скобок. */
  function findClose(src, start) {
    var depth = 0;
    for (var j = start; j < src.length; j++) {
      if (src[j] === '\\') { j++; continue; }
      if (src[j] === '[') depth++;
      else if (src[j] === ']') { depth--; if (depth === 0) return j; }
    }
    return -1;
  }

  /**
   * Строчная разметка → HTML.
   * ctx: { concept(id) → { href, title } | null, ref(target) → { href, title, planned } | null,
   *        errors: [] — сюда пишутся ошибки (неизвестное понятие, ссылка, незакрытая отметка) }
   */
  function inline(src, ctx, opts) {
    ctx = ctx || {};
    opts = opts || {};
    var errors = ctx.errors || [];
    var tokens = tokenize(String(src || ''));
    var open = [];
    var html = '';
    tokens.forEach(function (tok) {
      if (tok.t === 'text') { html += esc(tok.v); return; }
      if (tok.t === 'mark') {
        var tag = MARKS[tok.m];
        var at = open.lastIndexOf(tag);
        if (at === -1) {
          open.push(tag);
          html += tag === 'mark' ? '<mark class="lrn-hl">' : '<' + tag + '>';
        } else {
          // Закрываем вложенные отметки, затем открываем их снова: вложенность всегда корректна.
          var reopen = open.slice(at + 1);
          for (var k = open.length - 1; k >= at; k--) html += '</' + open[k] + '>';
          open = open.slice(0, at);
          reopen.forEach(function (t) { open.push(t); html += t === 'mark' ? '<mark class="lrn-hl">' : '<' + t + '>'; });
        }
        return;
      }
      if (tok.t === 'concept') {
        var c = ctx.concept ? ctx.concept(tok.id) : null;
        if (!c) { errors.push('неизвестное понятие: ' + tok.id); html += inline(tok.label, ctx, { nested: true }); return; }
        html += '<a class="lrn-term" href="' + esc(c.href) + '" data-concept="' + esc(tok.id) + '">' +
          inline(tok.label, ctx, { nested: true }) + '</a>';
        return;
      }
      if (tok.t === 'link') {
        var label = inline(tok.label, ctx, { nested: true });
        if (/^ref:/.test(tok.href)) {
          var r = ctx.ref ? ctx.ref(tok.href.slice(4)) : null;
          if (!r) { errors.push('ссылка на несуществующий объект: ' + tok.href); html += label; return; }
          if (r.planned) { html += '<span class="lrn-ref lrn-ref--planned" title="Готовится">' + label + '</span>'; return; }
          html += '<a class="lrn-ref" href="' + esc(r.href) + '">' + label + '</a>';
          return;
        }
        if (/^(https:\/\/|mailto:)/.test(tok.href)) {
          html += '<a href="' + esc(tok.href) + '" rel="noopener" target="_blank">' + label + '</a>';
          return;
        }
        errors.push('недопустимая ссылка: ' + tok.href + ' (только ref:, https:// или mailto:)');
        html += label;
      }
    });
    if (open.length && !opts.nested) errors.push('незакрытая отметка в строке: ' + String(src).slice(0, 60));
    for (var n = open.length - 1; n >= 0; n--) html += '</' + open[n] + '>';
    return html;
  }

  /** Строчная разметка → обычный текст (заголовок страницы, aria-label, поиск). */
  function plain(src) {
    return tokenize(String(src || '')).map(function (tok) {
      if (tok.t === 'text') return tok.v;
      if (tok.t === 'concept' || tok.t === 'link') return plain(tok.label);
      return '';
    }).join('');
  }

  /* ---------- Реестр блоков ---------- */

  /**
   * Контракт блока:
   *   label, group ('text' | 'accent' | 'media' | 'interactive' | 'link'), description;
   *   fields: { имя: поле } — схема данных; по ней проверяется контент и строятся формы редактора;
   *   idRequired: блок обязан иметь постоянный id (интерактивные блоки, цели ссылок);
   *   render(block, ctx) → HTML (статическая разметка, одинаковая в сборке и в предпросмотре);
   *   validate?(block, ctx) → дополнительные ошибки.
   *
   * Поле: { type, label, required?, options?, fields? (для list и object), of? }
   * Типы полей: text, richtext, content (вложенные блоки), number, boolean, enum,
   *             concept, ref, media, id, list, object, map (словарь: ключ-id → значение типа of).
   */
  var blocks = Object.create(null);

  function registerBlock(type, def) {
    if (blocks[type]) throw new Error('Блок уже зарегистрирован: ' + type);
    if (typeof def.render !== 'function') throw new Error('Блок ' + type + ': нет render');
    def.type = type;
    def.fields = def.fields || {};
    blocks[type] = def;
  }

  function getBlock(type) { return blocks[type] || null; }

  /* ---------- Проверка по схеме полей ---------- */

  var ID_RE = /^[a-z0-9][a-z0-9-]*$/;

  function checkField(name, field, value, ctx, errors, where) {
    var label = where + '.' + name;
    var empty = value === undefined || value === null || value === '' ||
      (Array.isArray(value) && value.length === 0);
    if (empty) {
      if (field.required) errors.push(label + ': обязательное поле');
      return;
    }
    switch (field.type) {
      case 'text':
      case 'richtext':
        if (typeof value !== 'string') { errors.push(label + ': должно быть строкой'); return; }
        if (field.type === 'richtext') inline(value, { concept: ctx.concept, ref: ctx.ref, errors: prefixed(errors, label) });
        return;
      case 'number':
        if (typeof value !== 'number' || !isFinite(value)) errors.push(label + ': должно быть числом');
        return;
      case 'boolean':
        if (typeof value !== 'boolean') errors.push(label + ': должно быть true или false');
        return;
      case 'enum':
        if (field.options.indexOf(value) === -1) errors.push(label + ': одно из ' + field.options.join(', '));
        return;
      case 'id':
        if (typeof value !== 'string' || !ID_RE.test(value)) errors.push(label + ': id — латиница, цифры, дефис');
        return;
      case 'concept':
        if (!ctx.concept || !ctx.concept(value)) errors.push(label + ': нет понятия ' + value + ' в словаре');
        return;
      case 'ref':
        if (!ctx.ref || !ctx.ref(value)) errors.push(label + ': нет объекта ' + value);
        return;
      case 'media':
        if (!ctx.media || !ctx.media(value)) errors.push(label + ': нет изображения ' + value + ' в медиатеке');
        return;
      case 'content':
        if (!Array.isArray(value)) { errors.push(label + ': должно быть списком блоков'); return; }
        validateBlocks(value, ctx, errors, label);
        return;
      case 'map':
        if (typeof value !== 'object' || Array.isArray(value)) { errors.push(label + ': должно быть словарём «ключ: значение»'); return; }
        Object.keys(value).forEach(function (k) {
          if (!ID_RE.test(k)) errors.push(label + ': некорректный ключ ' + k);
          checkField(k, field.of, value[k], ctx, errors, label);
        });
        return;
      case 'object':
        if (typeof value !== 'object' || Array.isArray(value)) { errors.push(label + ': должно быть объектом'); return; }
        checkFields(field.fields, value, ctx, errors, label);
        return;
      case 'list':
        if (!Array.isArray(value)) { errors.push(label + ': должно быть списком'); return; }
        if (field.min && value.length < field.min) errors.push(label + ': не меньше ' + field.min);
        value.forEach(function (item, i) {
          if (field.of) checkField(String(i), field.of, item, ctx, errors, label);
          else checkFields(field.fields, item, ctx, errors, label + '[' + i + ']');
        });
        if (field.fields && field.fields.id) {
          var ids = value.map(function (v) { return v && v.id; });
          if (new Set(ids).size !== ids.length) errors.push(label + ': id элементов повторяются');
        }
        return;
      default:
        errors.push(label + ': неизвестный тип поля ' + field.type);
    }
  }

  function prefixed(errors, label) {
    return { push: function (msg) { errors.push(label + ': ' + msg); } };
  }

  function checkFields(fields, value, ctx, errors, where) {
    if (!value || typeof value !== 'object') { errors.push(where + ': должно быть объектом'); return; }
    Object.keys(fields).forEach(function (name) {
      checkField(name, fields[name], value[name], ctx, errors, where);
    });
    Object.keys(value).forEach(function (name) {
      if (!fields[name]) errors.push(where + ': неизвестное поле ' + name);
    });
  }

  /** Проверка списка блоков: известный тип, поля по схеме, id. */
  function validateBlocks(list, ctx, errors, where) {
    errors = errors || [];
    where = where || 'blocks';
    list.forEach(function (block, i) {
      var name = where + '[' + i + ']' + (block && block.id ? '#' + block.id : '');
      var def = block && getBlock(block.type);
      if (!def) { errors.push(name + ': неизвестный тип блока ' + (block && block.type)); return; }
      if (block.id !== undefined && !ID_RE.test(block.id)) errors.push(name + ': некорректный id');
      if (def.idRequired && !block.id) errors.push(name + ': блоку ' + block.type + ' нужен постоянный id');
      var data = {};
      Object.keys(block).forEach(function (k) { if (k !== 'type' && k !== 'id') data[k] = block[k]; });
      checkFields(def.fields, data, ctx, errors, name);
      if (def.validate) def.validate(block, ctx).forEach(function (e) { errors.push(name + ': ' + e); });
    });
    return errors;
  }

  /** Все id блоков документа (включая вложенные): уникальны в пределах раздела. */
  function collectIds(list, out) {
    out = out || [];
    list.forEach(function (block) {
      if (block.id) out.push(block.id);
      var def = getBlock(block.type);
      if (!def) return;
      Object.keys(def.fields).forEach(function (k) {
        if (def.fields[k].type === 'content' && Array.isArray(block[k])) collectIds(block[k], out);
      });
    });
    return out;
  }

  function renderBlocks(list, ctx) {
    return (list || []).map(function (block) {
      var def = getBlock(block.type);
      if (!def) throw new Error('Неизвестный блок: ' + block.type);
      return def.render(block, ctx);
    }).join('\n');
  }

  /* ---------- Отпечаток (для прогресса: изменилось ли упражнение) ---------- */

  function stable(value) {
    if (Array.isArray(value)) return '[' + value.map(stable).join(',') + ']';
    if (value && typeof value === 'object') {
      return '{' + Object.keys(value).sort().map(function (k) { return JSON.stringify(k) + ':' + stable(value[k]); }).join(',') + '}';
    }
    return JSON.stringify(value);
  }

  function fingerprint(value) {
    var str = stable(value);
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16);
  }

  /** Время «08:15» или «1:02:03» → секунды. */
  function parseTime(value) {
    if (typeof value === 'number') return value;
    var parts = String(value || '').split(':').map(Number);
    if (parts.some(isNaN)) return null;
    return parts.reduce(function (acc, n) { return acc * 60 + n; }, 0);
  }

  /**
   * Ссылка или id ролика → { provider, id, hash }. Автор вставляет то, что скопировал с площадки.
   * YouTube: id, youtu.be/ID, youtube.com/watch?v=ID, /embed/ID, /shorts/ID, /live/ID.
   * VK Видео: «-123_456», vkvideo.ru/video-123_456, vk.com/video-123_456, video_ext.php?oid=-123&id=456&hash=…
   * Rutube: id или rutube.ru/video/ID/.
   */
  function videoSource(provider, raw) {
    if (raw === null || raw === undefined || raw === '') return null;
    var s = String(raw).trim();
    var m;
    if (provider === 'youtube') {
      m = s.match(/(?:youtu\.be\/|[?&]v=|\/embed\/|\/shorts\/|\/live\/)([A-Za-z0-9_-]{6,})/) || s.match(/^([A-Za-z0-9_-]{6,})$/);
      return m ? { provider: provider, id: m[1] } : null;
    }
    if (provider === 'vk') {
      var hash = (s.match(/[?&]hash=([A-Za-z0-9]+)/) || [])[1];
      m = s.match(/[?&]oid=(-?\d+)/);
      var n = s.match(/[?&]id=(\d+)/);
      if (m && n) return { provider: provider, id: m[1] + '_' + n[1], hash: hash };
      m = s.match(/(?:video|clip)(-?\d+_\d+)/) || s.match(/^(-?\d+_\d+)$/);
      return m ? { provider: provider, id: m[1], hash: hash } : null;
    }
    if (provider === 'rutube') {
      m = s.match(/rutube\.ru\/(?:video|play\/embed)\/([A-Za-z0-9]+)/) || s.match(/^([A-Za-z0-9]+)$/);
      return m ? { provider: provider, id: m[1] } : null;
    }
    return null;
  }

  /**
   * Адрес встроенного плеера с началом воспроизведения.
   * YouTube — домен youtube-nocookie.com (без cookies до воспроизведения);
   * Rutube — параметр t, VK Видео — параметр t в виде 1m30s (проверить на реальном ролике, когда будут ссылки).
   */
  function videoEmbedUrl(provider, id, sec, hash) {
    var start = Math.max(0, Math.floor(sec || 0));
    if (!id || !/^-?[A-Za-z0-9_]+(?:-[A-Za-z0-9_]+)*$/.test(id)) return null;
    if (provider === 'youtube') return 'https://www.youtube-nocookie.com/embed/' + id + '?start=' + start + '&autoplay=1&rel=0';
    if (provider === 'rutube') return 'https://rutube.ru/play/embed/' + id + '?t=' + start + '&autoplay=1';
    if (provider === 'vk') {
      var p = id.match(/^(-?\d+)_(\d+)$/);
      if (!p) return null;
      return 'https://vkvideo.ru/video_ext.php?oid=' + p[1] + '&id=' + p[2] + (hash && /^[A-Za-z0-9]+$/.test(hash) ? '&hash=' + hash : '') +
        '&hd=2&autoplay=1' + (start ? '&t=' + Math.floor(start / 60) + 'm' + (start % 60) + 's' : '');
    }
    return null;
  }

  LRN.videoSource = videoSource;
  LRN.videoEmbedUrl = videoEmbedUrl;
  LRN.VIDEO_PROVIDERS = { youtube: 'YouTube', vk: 'VK Видео', rutube: 'Rutube' };
  LRN.esc = esc;
  LRN.inline = inline;
  LRN.plain = plain;
  LRN.tokenize = tokenize;
  LRN.blocks = {
    register: registerBlock,
    get: getBlock,
    list: function () { return Object.keys(blocks); },
    validate: validateBlocks,
    render: renderBlocks,
    collectIds: collectIds
  };
  /** Проверка объекта по схеме полей (параметры лабораторий, паспорта). */
  LRN.validateFields = function (fields, value, ctx, where) {
    var errors = [];
    checkFields(fields, value, ctx || {}, errors, where || 'данные');
    return errors;
  };
  LRN.fingerprint = fingerprint;
  LRN.parseTime = parseTime;
  LRN.ID_RE = ID_RE;

  if (typeof module !== 'undefined' && module.exports) module.exports = LRN;
})(typeof window !== 'undefined' ? window : globalThis);
