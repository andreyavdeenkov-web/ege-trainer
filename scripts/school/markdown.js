'use strict';

/**
 * Markdown — формат импорта и экспорта документа учебника; канонический формат — JSON
 * (content/…/book/*.json). fromJson/toJson переводят документ целиком.
 *
 *   parse(markdown)   → { schema, meta, blocks }
 *   serialize(doc)    → markdown
 *
 * Гарантия: parse(serialize(doc)) глубоко равен doc для любого корректного
 * документа (tests/learn-markdown.test.js). Поэтому Markdown-файлы можно
 * править вручную, а визуальный редактор — читать и сохранять их без потерь.
 *
 * Синтаксис (полностью — docs/learn/content-format.md):
 *   ---\n<YAML: meta>\n---          паспорт раздела
 *   ## Подзаголовок {#id moment=video/m-1}
 *   абзац (строки подряд)            → paragraph
 *   - пункт / 1. пункт               → list
 *   ::: тип #id\n<YAML полей>\n:::    → любой блок реестра; поля типа content
 *                                      записываются Markdown-текстом внутри YAML
 */
const YAML = require('yaml');
const LRN = require('../../js/learn/core.js');
require('../../js/learn/blocks.js');
require('../../js/learn/book/chapter.js');

const SCHEMA = LRN.SCHEMA;

function contentFields(type) {
  const def = LRN.blocks.get(type);
  if (!def) throw new Error(`Неизвестный тип блока: ${type}`);
  if (!def.fields) return []; // книжные типы (JSON Schema): поля записываются YAML как есть
  return Object.keys(def.fields).filter((k) => def.fields[k].type === 'content');
}

/** Поля типа content внутри списков (compare.columns[].text). */
function nestedContentFields(type) {
  const def = LRN.blocks.get(type);
  const out = [];
  if (!def.fields) return out;
  Object.keys(def.fields).forEach((k) => {
    const f = def.fields[k];
    if (f.type === 'list' && f.fields) {
      Object.keys(f.fields).forEach((n) => { if (f.fields[n].type === 'content') out.push([k, n]); });
    }
  });
  return out;
}

/* ---------- Разбор ---------- */

const RE_BLOCK_OPEN = /^:::\s*([a-z][a-z-]*)(?:\s+#([a-z0-9][a-z0-9-]*))?\s*$/;
const RE_HEADING = /^(#{2,3})\s+(.*?)\s*(?:\{([^}]*)\})?\s*$/;
const RE_UL = /^-\s+(.*)$/;
const RE_OL = /^\d+\.\s+(.*)$/;

function isStart(line) {
  return RE_BLOCK_OPEN.test(line) || RE_HEADING.test(line) || RE_UL.test(line) || RE_OL.test(line);
}

function parseAttrs(src) {
  const attrs = {};
  (src || '').trim().split(/\s+/).filter(Boolean).forEach((part) => {
    if (part[0] === '#') attrs.id = part.slice(1);
    else {
      const eq = part.indexOf('=');
      if (eq === -1) throw new Error(`Непонятный атрибут заголовка: ${part}`);
      attrs[part.slice(0, eq)] = part.slice(eq + 1);
    }
  });
  return attrs;
}

function parseBlocks(src, where) {
  const lines = String(src || '').replace(/\r\n?/g, '\n').split('\n');
  const blocks = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.trim() === '') { i++; continue; }

    let m = line.match(RE_BLOCK_OPEN);
    if (m) {
      const start = i + 1;
      let end = start;
      while (end < lines.length && lines[end].trim() !== ':::') end++;
      if (end >= lines.length) throw new Error(`${where}: блок «${m[1]}» (строка ${i + 1}) не закрыт строкой :::`);
      const body = lines.slice(start, end).join('\n');
      let data;
      try {
        data = body.trim() ? YAML.parse(body) : {};
      } catch (e) {
        throw new Error(`${where}: блок «${m[1]}» (строка ${i + 1}): ошибка YAML — ${e.message.split('\n')[0]}`);
      }
      if (data === null || typeof data !== 'object' || Array.isArray(data)) {
        throw new Error(`${where}: блок «${m[1]}» (строка ${i + 1}): ожидались поля вида «имя: значение»`);
      }
      const block = { type: m[1] };
      if (m[2]) block.id = m[2];
      Object.assign(block, data);
      if (LRN.blocks.get(block.type)) {
        contentFields(block.type).forEach((k) => {
          if (typeof block[k] === 'string') block[k] = parseBlocks(block[k], `${where} → ${block.type}.${k}`);
        });
        nestedContentFields(block.type).forEach(([list, k]) => {
          (block[list] || []).forEach((item) => {
            if (item && typeof item[k] === 'string') item[k] = parseBlocks(item[k], `${where} → ${block.type}.${list}.${k}`);
          });
        });
      }
      blocks.push(block);
      i = end + 1;
      continue;
    }

    m = line.match(RE_HEADING);
    if (m) {
      const attrs = parseAttrs(m[3]);
      const block = { type: 'heading' };
      if (attrs.id) block.id = attrs.id;
      block.level = m[1].length;
      block.text = m[2];
      Object.keys(attrs).forEach((k) => { if (k !== 'id') block[k] = attrs[k]; });
      blocks.push(block);
      i++;
      continue;
    }

    if (RE_UL.test(line) || RE_OL.test(line)) {
      const ordered = RE_OL.test(line);
      const re = ordered ? RE_OL : RE_UL;
      const items = [];
      while (i < lines.length && (re.test(lines[i]) || (/^\s{2,}\S/.test(lines[i]) && items.length))) {
        const mm = lines[i].match(re);
        if (mm) items.push(mm[1].trim());
        else items[items.length - 1] += ' ' + lines[i].trim();
        i++;
      }
      const block = { type: 'list' };
      if (ordered) block.ordered = true;
      block.items = items;
      blocks.push(block);
      continue;
    }

    const para = [];
    while (i < lines.length && lines[i].trim() !== '' && !(para.length && isStart(lines[i]))) {
      para.push(lines[i].trim());
      i++;
    }
    blocks.push({ type: 'paragraph', text: para.join(' ') });
  }
  return blocks;
}

function parse(markdown, where = 'документ') {
  const src = String(markdown).replace(/\r\n?/g, '\n');
  let meta = {};
  let body = src;
  const fm = src.match(/^---\n([\s\S]*?)\n---\n?/);
  if (fm) {
    meta = YAML.parse(fm[1]) || {};
    body = src.slice(fm[0].length);
  }
  return { schema: SCHEMA, meta, blocks: parseBlocks(body, where) };
}

/* ---------- Сериализация ---------- */

function serializeBlocks(blocks) {
  return blocks.map(serializeBlock).join('\n\n');
}

function serializeBlock(block) {
  // Абзац, который сам выглядит как заголовок или список, записывается блоком — иначе он не вернётся абзацем.
  if (block.type === 'paragraph' && Object.keys(block).length === 2 && !isStart(block.text) &&
    !/\n/.test(block.text) && block.text === block.text.trim() && block.text !== ':::') return block.text;
  if (block.type === 'heading') {
    const attrs = [];
    if (block.id) attrs.push('#' + block.id);
    Object.keys(block).forEach((k) => {
      if (!['type', 'id', 'level', 'text'].includes(k)) attrs.push(`${k}=${block[k]}`);
    });
    return '#'.repeat(block.level) + ' ' + block.text + (attrs.length ? ` {${attrs.join(' ')}}` : '');
  }
  if (block.type === 'list' && !block.id) {
    return block.items.map((item, n) => (block.ordered ? `${n + 1}. ` : '- ') + item).join('\n');
  }
  const data = {};
  Object.keys(block).forEach((k) => { if (k !== 'type' && k !== 'id') data[k] = block[k]; });
  contentFields(block.type).forEach((k) => {
    if (Array.isArray(data[k])) data[k] = serializeBlocks(data[k]);
  });
  nestedContentFields(block.type).forEach(([list, k]) => {
    if (Array.isArray(data[list])) {
      data[list] = data[list].map((item) => (Array.isArray(item[k]) ? { ...item, [k]: serializeBlocks(item[k]) } : item));
    }
  });
  const yaml = Object.keys(data).length ? YAML.stringify(data, { lineWidth: 0 }).trimEnd() : '';
  return `::: ${block.type}${block.id ? ' #' + block.id : ''}\n${yaml}${yaml ? '\n' : ''}:::`;
}

function serialize(doc) {
  const meta = doc.meta && Object.keys(doc.meta).length
    ? `---\n${YAML.stringify(doc.meta, { lineWidth: 0 }).trimEnd()}\n---\n\n`
    : '';
  return meta + serializeBlocks(doc.blocks) + '\n';
}

/* ---------- Канонический JSON ⇄ Markdown ----------
 * Паспорт документа — поля верхнего уровня JSON, в Markdown — front matter; blocks — тело. */
function fromJson(doc) {
  const meta = {};
  Object.keys(doc).forEach((k) => { if (k !== 'blocks') meta[k] = doc[k]; });
  return serialize({ meta, blocks: doc.blocks || [] });
}

function toJson(markdown, where) {
  const d = parse(markdown, where);
  return Object.assign({}, d.meta, { blocks: d.blocks });
}

module.exports = { parse, serialize, parseBlocks, serializeBlocks, fromJson, toJson };

/* Командная строка:
 *   node scripts/school/markdown.js export content/social/economics/book/1-2.json > раздел.md
 *   node scripts/school/markdown.js import раздел.md > content/social/economics/book/1-2.json */
if (require.main === module) {
  const fs = require('node:fs');
  const [cmd, file] = process.argv.slice(2);
  if (cmd === 'export' && file) process.stdout.write(fromJson(JSON.parse(fs.readFileSync(file, 'utf8'))));
  else if (cmd === 'import' && file) process.stdout.write(JSON.stringify(toJson(fs.readFileSync(file, 'utf8'), file), null, 2) + '\n');
  else { console.error('node scripts/school/markdown.js export <файл.json> | import <файл.md>'); process.exit(1); }
}
