/**
 * Школа философии и социальных наук: реестр направлений, курсов и лекций.
 *
 * Иерархия и адреса страниц:
 *   школа                       /school/
 *   направление (social, …)     /school/<direction>/
 *   курс (civil-law, …)         /school/<direction>/<course>/
 *   лекция (1-1, …)             /school/<direction>/<course>/<lecture>/
 *
 * Содержание лежит в data/school/ (по файлу на направление или курс
 * и по файлу на лекцию) и описывается вызовами defineDirection,
 * defineCourse и addLecture. Связи (direction, course) проверяются
 * в validate(), поэтому порядок загрузки файлов данных не важен.
 *
 * Страницы школы статические: их собирает scripts/build-school.js
 * (js/school/render.js), а в браузере работает только js/school/lecture.js.
 * Модуль не зависит от тренажёра ЕГЭ (EGE) и олимпиад (OLY).
 * Файл работает и в браузере, и в Node.js.
 */
(function (root) {
  'use strict';

  var SCH = root.SCH || (root.SCH = {});

  SCH.SITE_URL = 'https://learn.avdeenkov.com';
  /** Корень школы относительно сайта. */
  SCH.BASE_PATH = 'school';
  /** Все ключи localStorage модуля начинаются с этого префикса. */
  SCH.STORAGE_PREFIX = 'sch:v1:';

  /** id направления и slug курса: латиница в нижнем регистре через дефис. */
  SCH.SLUG_PATTERN = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
  /** Постоянный код курса: CVL — «Гражданское право». Входит в ID лекций и заданий. */
  SCH.COURSE_ID_PATTERN = /^[A-Z]{3,4}$/;
  /** Номер лекции: «1.1», «2», «12.3». */
  SCH.LECTURE_NUMBER_PATTERN = /^\d{1,2}(\.\d{1,2})?$/;
  /** ID лекции: КОД-КУРСА-номер через дефис, например CVL-1-1. */
  SCH.LECTURE_ID_PATTERN = /^[A-Z]{3,4}-\d{1,2}(-\d{1,2})?$/;
  /** ID задания лаборатории: ID-ЛЕКЦИИ-LAB-номер, например CVL-1-1-LAB-1. */
  SCH.LAB_ID_PATTERN = /^[A-Z]{3,4}-\d{1,2}(-\d{1,2})?-LAB-\d{1,2}$/;

  SCH.LECTURE_STATUSES = ['published', 'draft'];
  /** Виды учебных материалов лекции. */
  SCH.MATERIAL_KINDS = {
    slides: 'Презентация',
    workbook: 'Рабочая тетрадь',
    notes: 'Конспект',
    reading: 'Материал для чтения'
  };
  /** Типы блоков содержания (разбор, ситуация, теория, выводы). */
  SCH.BLOCK_TYPES = ['p', 'list', 'table', 'note', 'quote', 'definition'];

  var directions = [];
  var courses = [];
  var lectures = [];

  function fail(where, message) {
    throw new Error('SCH: ' + where + ': ' + message);
  }

  function isText(value) {
    return typeof value === 'string' && value.trim() !== '';
  }

  function requireText(where, obj, key) {
    if (!isText(obj[key])) fail(where, 'нужно непустое поле ' + key);
  }

  function optionalArray(where, obj, key) {
    if (obj[key] === undefined) return;
    if (!Array.isArray(obj[key])) fail(where, key + ' должно быть массивом');
  }

  /** Абзацы: строка или массив непустых строк. */
  function paragraphs(where, value) {
    if (value === undefined) return;
    var list = Array.isArray(value) ? value : [value];
    if (list.length === 0 || !list.every(isText)) fail(where, 'абзацы должны быть непустыми строками');
  }

  /** Блоки содержания: строка — абзац, объект — блок с полем type. */
  function checkBlocks(where, blocks, required) {
    if (blocks === undefined && !required) return;
    if (!Array.isArray(blocks) || blocks.length === 0) fail(where, 'нужен непустой массив блоков');
    blocks.forEach(function (block, i) {
      var at = where + '[' + i + ']';
      if (typeof block === 'string') {
        if (!isText(block)) fail(at, 'пустой абзац');
        return;
      }
      if (!block || SCH.BLOCK_TYPES.indexOf(block.type) === -1) fail(at, 'неизвестный тип блока ' + (block && block.type));
      if (block.type === 'p' || block.type === 'note' || block.type === 'quote') requireText(at, block, 'text');
      if (block.type === 'definition') { requireText(at, block, 'term'); requireText(at, block, 'text'); }
      if (block.type === 'list') {
        if (!Array.isArray(block.items) || block.items.length === 0 || !block.items.every(isText)) fail(at, 'нужен список items');
      }
      if (block.type === 'table') {
        if (!Array.isArray(block.head) || block.head.length < 2) fail(at, 'нужна шапка таблицы head');
        if (!Array.isArray(block.rows) || block.rows.length === 0) fail(at, 'нужны строки rows');
        block.rows.forEach(function (row, r) {
          if (!Array.isArray(row) || row.length !== block.head.length) fail(at, 'строка ' + r + ': число ячеек не совпадает с шапкой');
        });
      }
    });
  }

  /**
   * Видеоплатформы лекции в порядке показа. В данных — ссылка на ролик
   * (для YouTube можно id); адреса встраивания строятся здесь.
   *   youtube: 'L2auzTZSPM8' или https://www.youtube.com/watch?v=… / https://youtu.be/…
   *   vk:      https://vkvideo.ru/video-123_456 (или vk.com/video…, или ссылка video_ext.php из «Поделиться → Код для вставки»)
   *   rutube:  https://rutube.ru/video/<id>/ (для закрытых — с ?p=<ключ>)
   */
  SCH.VIDEO_PROVIDERS = [
    { id: 'youtube', title: 'YouTube' },
    { id: 'vk', title: 'VK Видео' },
    { id: 'rutube', title: 'RuTube' }
  ];

  var VIDEO_PARSERS = {
    youtube: function (value) {
      var m = /^([A-Za-z0-9_-]{11})$/.exec(value) ||
        /^https:\/\/(?:www\.|m\.)?youtube\.com\/watch\?(?:.*&)?v=([A-Za-z0-9_-]{11})/.exec(value) ||
        /^https:\/\/youtu\.be\/([A-Za-z0-9_-]{11})/.exec(value);
      if (!m) return null;
      return {
        watch: 'https://www.youtube.com/watch?v=' + m[1],
        embed: 'https://www.youtube-nocookie.com/embed/' + m[1] + '?autoplay=1&rel=0',
        poster: 'https://i.ytimg.com/vi/' + m[1] + '/hqdefault.jpg'
      };
    },
    vk: function (value) {
      var ext = /^https:\/\/(?:vk\.com|vkvideo\.ru)\/video_ext\.php\?(.*)$/.exec(value);
      if (ext) {
        var q = {};
        ext[1].split('&').forEach(function (pair) { var kv = pair.split('='); q[kv[0]] = kv[1]; });
        if (!/^-?\d+$/.test(q.oid || '') || !/^\d+$/.test(q.id || '')) return null;
        return {
          watch: 'https://vkvideo.ru/video' + q.oid + '_' + q.id,
          embed: 'https://vkvideo.ru/video_ext.php?oid=' + q.oid + '&id=' + q.id + (q.hash ? '&hash=' + q.hash : '') + '&hd=2&autoplay=1'
        };
      }
      var m = /^https:\/\/(?:vk\.com|vkvideo\.ru)\/(?:.*[?&]z=)?video(-?\d+)_(\d+)/.exec(value);
      if (!m) return null;
      return {
        watch: 'https://vkvideo.ru/video' + m[1] + '_' + m[2],
        embed: 'https://vkvideo.ru/video_ext.php?oid=' + m[1] + '&id=' + m[2] + '&hd=2&autoplay=1'
      };
    },
    rutube: function (value) {
      var m = /^https:\/\/rutube\.ru\/(?:video\/(?:private\/)?|play\/embed\/)([0-9a-f]{32})\/?(?:\?(?:.*&)?p=([A-Za-z0-9_-]+))?/.exec(value);
      if (!m) return null;
      var key = m[2] ? '?p=' + m[2] : '';
      return {
        watch: 'https://rutube.ru/video/' + (m[2] ? 'private/' : '') + m[1] + '/' + key,
        embed: 'https://rutube.ru/play/embed/' + m[1] + '/' + (key ? key + '&' : '?') + 'autoplay=1'
      };
    }
  };

  /** [{ id, title, watch, embed, poster? }]; первая — платформа по умолчанию (video.default). */
  SCH.videoSources = function (video) {
    var list = [];
    SCH.VIDEO_PROVIDERS.forEach(function (p) {
      var value = video[p.id];
      if (value === undefined || value === null || value === '') return;
      var parsed = typeof value === 'string' ? VIDEO_PARSERS[p.id](value.trim()) : null;
      if (!parsed) throw new Error('video.' + p.id + ': не удалось распознать ссылку «' + value + '»');
      parsed.id = p.id;
      parsed.title = p.title;
      list.push(parsed);
    });
    if (video.default) {
      list.sort(function (a, b) { return (b.id === video.default) - (a.id === video.default); });
    }
    return list;
  };

  SCH.defineSchool = function (school) {
    requireText('школа', school, 'title');
    paragraphs('школа.lead', school.lead);
    SCH.school = school;
  };

  SCH.defineDirection = function (direction) {
    var where = 'направление ' + direction.id;
    if (!SCH.SLUG_PATTERN.test(direction.id || '')) fail(where, 'id — латиница в нижнем регистре (social, philosophy)');
    requireText(where, direction, 'title');
    paragraphs(where + '.lead', direction.lead);
    if (directions.some(function (d) { return d.id === direction.id; })) fail(where, 'повторный id');
    directions.push(direction);
  };

  SCH.defineCourse = function (course) {
    var where = 'курс ' + course.id;
    if (!SCH.COURSE_ID_PATTERN.test(course.id || '')) fail(where, 'id — постоянный код из 3–4 заглавных латинских букв');
    if (!SCH.SLUG_PATTERN.test(course.slug || '')) fail(where, 'slug — часть адреса (civil-law)');
    requireText(where, course, 'direction');
    requireText(where, course, 'title');
    requireText(where, course, 'labTitle');
    paragraphs(where + '.lead', course.lead);
    (course.chapters || []).forEach(function (ch, i) {
      var w = where + '.chapters[' + i + ']';
      if (!/^[1-9]\d?$/.test(String(ch.number))) fail(w, 'number — номер главы (1, 2…)');
      requireText(w, ch, 'title');
      if (SCH.LECTURE_STATUSES.indexOf(ch.status) === -1) fail(w, 'status: published или draft');
      (ch.lectures || []).forEach(function (n) { if (!SCH.LECTURE_NUMBER_PATTERN.test(n)) fail(w, 'lectures — номера лекций вида «1.1»'); });
    });
    (course.practice || []).forEach(function (pr, i) {
      var w = where + '.practice[' + i + ']';
      requireText(w, pr, 'title');
      requireText(w, pr, 'href');
      (pr.lectures || []).forEach(function (n) { if (!SCH.LECTURE_NUMBER_PATTERN.test(n)) fail(w, 'lectures — номера лекций вида «1.1»'); });
    });
    if (courses.some(function (c) { return c.id === course.id; })) fail(where, 'повторный id');
    courses.push(course);
  };

  SCH.addLecture = function (lecture) {
    var where = 'лекция ' + lecture.id;
    if (!SCH.LECTURE_ID_PATTERN.test(lecture.id || '')) fail(where, 'id вида CVL-1-1');
    requireText(where, lecture, 'course');
    if (lecture.id.indexOf(lecture.course + '-') !== 0) fail(where, 'id начинается с кода курса');
    if (!SCH.LECTURE_NUMBER_PATTERN.test(lecture.number || '')) fail(where, 'number вида «1.1»');
    if (lecture.id !== lecture.course + '-' + lecture.number.replace('.', '-')) fail(where, 'id не соответствует номеру лекции');
    if (SCH.LECTURE_STATUSES.indexOf(lecture.status) === -1) fail(where, 'status: published или draft');
    requireText(where, lecture, 'title');
    paragraphs(where + '.lead', lecture.lead);

    if (lecture.video !== undefined) {
      try {
        if (SCH.videoSources(lecture.video).length === 0) fail(where, 'video: укажите youtube, vk или rutube');
      } catch (e) {
        fail(where, e.message);
      }
      if (lecture.video.default && !lecture.video[lecture.video.default]) fail(where, 'video.default — одна из указанных платформ');
    }
    optionalArray(where, lecture, 'outcomes');
    (lecture.outcomes || []).forEach(function (o) { if (!isText(o)) fail(where, 'пустой результат обучения'); });

    optionalArray(where, lecture, 'materials');
    (lecture.materials || []).forEach(function (m, i) {
      var at = where + '.materials[' + i + ']';
      if (!SCH.MATERIAL_KINDS[m.kind]) fail(at, 'kind: ' + Object.keys(SCH.MATERIAL_KINDS).join(', '));
      requireText(at, m, 'title');
      if (!isText(m.file) && !isText(m.href)) fail(at, 'нужен file (файл в папке лекции) или href (внешняя ссылка)');
      if (m.file && !/^[a-z0-9][a-z0-9._-]*$/.test(m.file)) fail(at, 'file — имя файла в папке лекции, латиницей');
    });

    optionalArray(where, lecture, 'labs');
    (lecture.labs || []).forEach(function (lab, i) {
      var at = where + '.labs[' + i + ']';
      if (!SCH.LAB_ID_PATTERN.test(lab.id || '') || lab.id.indexOf(lecture.id + '-LAB-') !== 0) fail(at, 'id вида ' + lecture.id + '-LAB-1');
      if (!(lab.number > 0)) fail(at, 'нужен номер лаборатории number');
      requireText(at, lab, 'title');
      checkBlocks(at + '.situation', lab.situation, true);
      checkBlocks(at + '.task', lab.task, true);
      checkBlocks(at + '.analysis', lab.analysis, true);
    });

    optionalArray(where, lecture, 'concepts');
    (lecture.concepts || []).forEach(function (c, i) {
      requireText(where + '.concepts[' + i + ']', c, 'term');
      requireText(where + '.concepts[' + i + ']', c, 'definition');
    });

    checkBlocks(where + '.theory', lecture.theory, false);
    checkBlocks(where + '.takeaways', lecture.takeaways, false);
    optionalArray(where, lecture, 'literature');
    (lecture.literature || []).forEach(function (l, i) { requireText(where + '.literature[' + i + ']', l, 'title'); });
    optionalArray(where, lecture, 'practice');
    (lecture.practice || []).forEach(function (p, i) {
      requireText(where + '.practice[' + i + ']', p, 'title');
      requireText(where + '.practice[' + i + ']', p, 'href');
    });

    if (lectures.some(function (l) { return l.id === lecture.id; })) fail(where, 'повторный id');
    lectures.push(lecture);
  };

  /** Сравнение номеров «1.2» < «1.10» < «2». */
  function compareNumbers(a, b) {
    var pa = a.split('.').map(Number);
    var pb = b.split('.').map(Number);
    return (pa[0] - pb[0]) || ((pa[1] || 0) - (pb[1] || 0));
  }

  /** Проверка связей после загрузки всех данных. */
  SCH.validate = function () {
    if (!SCH.school) fail('школа', 'не задана (defineSchool)');
    courses.forEach(function (c) {
      if (!SCH.direction(c.direction)) fail('курс ' + c.id, 'нет направления ' + c.direction);
      if (courses.some(function (o) { return o !== c && o.direction === c.direction && o.slug === c.slug; })) fail('курс ' + c.id, 'повторный slug в направлении');
    });
    var labIds = {};
    lectures.forEach(function (l) {
      if (!SCH.course(l.course)) fail('лекция ' + l.id, 'нет курса ' + l.course);
      (l.labs || []).forEach(function (lab) {
        if (labIds[lab.id]) fail('лекция ' + l.id, 'повторный id задания ' + lab.id);
        labIds[lab.id] = true;
      });
    });
    return true;
  };

  SCH.direction = function (id) {
    return directions.filter(function (d) { return d.id === id; })[0] || null;
  };

  SCH.course = function (id) {
    return courses.filter(function (c) { return c.id === id; })[0] || null;
  };

  SCH.lecture = function (id) {
    return lectures.filter(function (l) { return l.id === id; })[0] || null;
  };

  /** Опубликованные лекции курса в порядке номеров. */
  /** Опубликованные главы учебника курса (по возрастанию номера). */
  SCH.publishedChapters = function (courseId) {
    var c = SCH.course(courseId);
    return (c.chapters || []).filter(function (ch) { return ch.status === 'published'; })
      .map(function (ch) { return Object.assign({ course: courseId }, ch); })
      .sort(function (a, b) { return a.number - b.number; });
  };

  SCH.publishedLectures = function (courseId) {
    return lectures
      .filter(function (l) { return l.course === courseId && l.status === 'published'; })
      .sort(function (a, b) { return compareNumbers(a.number, b.number); });
  };

  /** Курсы направления, в которых есть хотя бы одна опубликованная лекция. */
  SCH.publishedCourses = function (directionId) {
    return courses
      .filter(function (c) { return c.direction === directionId && SCH.publishedLectures(c.id).length > 0; })
      .sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
  };

  /** Направления, в которых есть опубликованные курсы. Пустые разделы не показываются. */
  SCH.publishedDirections = function () {
    return directions
      .filter(function (d) { return SCH.publishedCourses(d.id).length > 0; })
      .sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
  };

  /** Соседние опубликованные лекции курса. */
  SCH.neighbours = function (lecture) {
    var list = SCH.publishedLectures(lecture.course);
    var i = list.indexOf(lecture);
    return { prev: i > 0 ? list[i - 1] : null, next: i >= 0 && i < list.length - 1 ? list[i + 1] : null };
  };

  /** Часть адреса лекции: «1.1» → «1-1». */
  SCH.lectureSlug = function (lecture) {
    return lecture.number.replace('.', '-');
  };

  /** Путь страницы от корня сайта, без начального и с конечным «/»: school/social/civil-law/1-1/. */
  SCH.pathOf = function (kind, item) {
    var base = SCH.BASE_PATH + '/';
    if (kind === 'school') return base;
    if (kind === 'direction') return base + item.id + '/';
    if (kind === 'course') return base + item.direction + '/' + item.slug + '/';
    if (kind === 'lecture') {
      var course = SCH.course(item.course);
      return SCH.pathOf('course', course) + SCH.lectureSlug(item) + '/';
    }
    /* Глава учебника: item = { course: 'CVL', number: 1 } — страницу собирает prototypes/school/book/build.js */
    if (kind === 'chapter') return SCH.pathOf('course', SCH.course(item.course)) + 'book/' + item.number + '/';
    throw new Error('SCH.pathOf: неизвестный вид ' + kind);
  };

  /** Ключ localStorage модуля: SCH.storageKey('lab', 'CVL-1-1-LAB-1'). */
  SCH.storageKey = function () {
    return SCH.STORAGE_PREFIX + Array.prototype.slice.call(arguments).join(':');
  };

  /** Для тестов и сборки: всё содержимое реестра. */
  SCH.all = function () {
    return { school: SCH.school, directions: directions.slice(), courses: courses.slice(), lectures: lectures.slice() };
  };
})(typeof window !== 'undefined' ? window : globalThis);
