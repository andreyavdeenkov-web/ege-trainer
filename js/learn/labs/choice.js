/**
 * Лаборатория «Цена выбора» (engine: choice-cost).
 *
 * model — чистые функции (тесты: tests/learn-lab-choice.test.js);
 * fields/validate — схема параметров: по ней проверяется content/…/labs/*.yaml
 *   и будет строиться форма настройки в редакторе преподавателя;
 * mount — отрисовка в браузере. Состояние сериализуемо и сохраняется
 *   через ctx.save, завершение отмечается ctx.complete.
 *
 * Шаги: 1) собрать выбор и упереться в ограниченность ресурсов;
 *       2) назвать лучшую из отвергнутых альтернатив (или увидеть её по условию);
 *       3) проверить ловушку «цена выбора = сумма всего упущенного».
 */
(function (root) {
  'use strict';

  var LRN = root.LRN || (typeof require === 'function' ? require('../core.js') : null);

  /* ---------- Модель ---------- */

  function byId(list, id) {
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  function usage(scenario, ids) {
    var used = {};
    scenario.resources.forEach(function (r) { used[r.id] = 0; });
    ids.forEach(function (id) {
      var opt = byId(scenario.options, id);
      if (!opt) throw new Error('Нет варианта ' + id);
      Object.keys(opt.costs).forEach(function (k) { used[k] += opt.costs[k]; });
    });
    return used;
  }

  /** Каких ресурсов не хватает на набор: [{ id, label, unit, missing }]. */
  function shortfall(scenario, ids) {
    var used = usage(scenario, ids);
    return scenario.resources.filter(function (r) { return used[r.id] > r.amount; })
      .map(function (r) { return { id: r.id, label: r.label, unit: r.unit, missing: used[r.id] - r.amount }; });
  }

  function feasible(scenario, ids) { return shortfall(scenario, ids).length === 0; }

  /** Отвергнутые альтернативы: невыбранные варианты, на которые хватило бы ресурсов вместо выбранного. */
  function alternatives(scenario, chosen) {
    return scenario.options.filter(function (o) {
      return chosen.indexOf(o.id) === -1 && feasible(scenario, [o.id]);
    });
  }

  function valued(scenario) {
    return scenario.options.every(function (o) { return typeof o.value === 'number'; });
  }

  /**
   * Альтернативная стоимость выбора.
   * Если ценность задана условием (value), лучшая альтернатива определяется по ней;
   * иначе её называет сам выбирающий (bestId).
   * → { option, by: 'condition' | 'chooser' } или null, если сравнивать не с чем.
   */
  function opportunityCost(scenario, chosen, bestId) {
    var alts = alternatives(scenario, chosen);
    if (!alts.length) return null;
    if (valued(scenario)) {
      var best = alts.reduce(function (a, b) { return b.value > a.value ? b : a; });
      return { option: best, by: 'condition' };
    }
    var picked = byId(alts, bestId);
    return picked ? { option: picked, by: 'chooser' } : null;
  }

  /** Неверный ответ «сумма всего упущенного» (для разбора ловушки). */
  function sumOfForgone(scenario, chosen) {
    if (!valued(scenario)) return null;
    return alternatives(scenario, chosen).reduce(function (s, o) { return s + o.value; }, 0);
  }

  var model = {
    usage: usage, shortfall: shortfall, feasible: feasible, alternatives: alternatives,
    valued: valued, opportunityCost: opportunityCost, sumOfForgone: sumOfForgone
  };

  /* ---------- Схема параметров ---------- */

  var fields = {
    title: { type: 'text', label: 'Название', required: true },
    lead: { type: 'richtext', label: 'Описание' },
    scenarios: {
      type: 'list', label: 'Сценарии', required: true, min: 1,
      fields: {
        id: { type: 'id', label: 'id', required: true },
        title: { type: 'text', label: 'Название', required: true },
        story: { type: 'richtext', label: 'Условие', required: true },
        resources: {
          type: 'list', label: 'Ресурсы', required: true, min: 1,
          fields: {
            id: { type: 'id', label: 'id', required: true },
            label: { type: 'text', label: 'Название', required: true },
            unit: { type: 'text', label: 'Единица', required: true },
            amount: { type: 'number', label: 'Сколько есть', required: true }
          }
        },
        options: {
          type: 'list', label: 'Варианты', required: true, min: 2,
          fields: {
            id: { type: 'id', label: 'id', required: true },
            label: { type: 'text', label: 'Название', required: true },
            icon: { type: 'enum', label: 'Иконка', options: LRN.ICONS || [] },
            costs: { type: 'map', label: 'Затраты по ресурсам', required: true, of: { type: 'number', required: true } },
            value: { type: 'number', label: 'Ценность по условию' },
            valueLabel: { type: 'text', label: 'Ценность словами' }
          }
        }
      }
    }
  };

  /** Проверки, которые не выражаются схемой полей. */
  function validate(params) {
    var errors = [];
    (params.scenarios || []).forEach(function (s) {
      var res = (s.resources || []).map(function (r) { return r.id; });
      var withValue = 0;
      (s.options || []).forEach(function (o) {
        Object.keys(o.costs || {}).forEach(function (k) {
          if (res.indexOf(k) === -1) errors.push('сценарий ' + s.id + ', вариант ' + o.id + ': нет ресурса ' + k);
          else if (typeof o.costs[k] !== 'number' || o.costs[k] < 0) errors.push('сценарий ' + s.id + ', вариант ' + o.id + ': затраты должны быть числом ≥ 0');
        });
        if (typeof o.value === 'number') withValue++;
        if (!feasible(s, [o.id])) errors.push('сценарий ' + s.id + ': на вариант ' + o.id + ' не хватает ресурсов даже отдельно');
      });
      if (withValue && withValue !== s.options.length) errors.push('сценарий ' + s.id + ': value задаётся всем вариантам или никому');
    });
    return errors;
  }

  /* ---------- Отрисовка ---------- */

  function fmt(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' '); }

  function mount(el, params, ctx) {
    var doc = el.ownerDocument;
    var saved = ctx.state || {};
    var state = {
      scenario: saved.scenario || ctx.scenario || params.scenarios[0].id,
      runs: saved.runs || {}           // по сценариям: { selected, step, best, trap }
    };
    function run() {
      if (!state.runs[state.scenario]) state.runs[state.scenario] = { selected: [], step: 'collect', best: null, trap: null };
      return state.runs[state.scenario];
    }
    function scenario() { return byId(params.scenarios, state.scenario) || params.scenarios[0]; }
    function h(tag, cls, text) {
      var node = doc.createElement(tag);
      if (cls) node.className = cls;
      if (text !== undefined) node.textContent = text;
      return node;
    }
    function save() { ctx.save(JSON.parse(JSON.stringify(state))); }
    function iconImg(name) {
      var img = h('img', 'lab-card__icon');
      img.src = ctx.asset('assets/learn/icons/' + (name || 'goods') + '.svg');
      img.alt = ''; img.width = 40; img.height = 40;
      return img;
    }

    el.textContent = '';
    el.classList.add('lab-choice');

    var tabs = h('div', 'lab-tabs');
    tabs.setAttribute('role', 'group');
    tabs.setAttribute('aria-label', 'Сценарий');
    var body = h('div', 'lab-body');
    var live = h('p', 'visually-hidden');
    live.setAttribute('aria-live', 'polite');
    el.appendChild(tabs);
    el.appendChild(body);
    el.appendChild(live);

    params.scenarios.forEach(function (s) {
      var b = h('button', 'lrn-chip', s.title);
      b.type = 'button';
      b.dataset.scenario = s.id;
      b.addEventListener('click', function () { state.scenario = s.id; save(); render(); });
      tabs.appendChild(b);
    });

    function meters(s, r) {
      var used = usage(s, r.selected);
      var box = h('div', 'lab-meters');
      s.resources.forEach(function (res) {
        var over = used[res.id] > res.amount;
        var m = h('div', 'lab-meter' + (over ? ' is-over' : ''));
        var head = h('div', 'lab-meter__head');
        head.appendChild(h('span', 'lab-meter__label', res.label));
        head.appendChild(h('span', 'lab-meter__value', fmt(used[res.id]) + ' из ' + fmt(res.amount) + ' ' + res.unit));
        var track = h('div', 'lab-meter__track');
        var fill = h('div', 'lab-meter__fill');
        fill.style.width = Math.min(100, res.amount ? used[res.id] / res.amount * 100 : 0) + '%';
        track.appendChild(fill);
        if (over) {
          var extra = h('div', 'lab-meter__over');
          extra.style.width = Math.min(100, (used[res.id] - res.amount) / res.amount * 100) + '%';
          track.appendChild(extra);
        }
        track.setAttribute('role', 'meter');
        track.setAttribute('aria-label', res.label);
        track.setAttribute('aria-valuemin', '0');
        track.setAttribute('aria-valuemax', String(res.amount));
        track.setAttribute('aria-valuenow', String(Math.min(used[res.id], res.amount)));
        m.appendChild(head);
        m.appendChild(track);
        box.appendChild(m);
      });
      return box;
    }

    function card(s, o, r, mode) {
      var chosen = r.selected.indexOf(o.id) !== -1;
      var b = h('button', 'lab-card' + (chosen ? ' is-chosen' : ''));
      b.type = 'button';
      b.appendChild(iconImg(o.icon));
      var t = h('span', 'lab-card__text');
      t.appendChild(h('span', 'lab-card__label', o.label));
      var costs = Object.keys(o.costs).filter(function (k) { return o.costs[k] > 0; }).map(function (k) {
        var res = byId(s.resources, k);
        return fmt(o.costs[k]) + ' ' + res.unit;
      });
      t.appendChild(h('span', 'lab-card__cost', (costs.length ? costs.join(' · ') : 'без затрат') + (o.valueLabel ? ' · доход ' + o.valueLabel : '')));
      b.appendChild(t);
      if (mode === 'collect') {
        b.setAttribute('aria-pressed', String(chosen));
        b.addEventListener('click', function () {
          r.selected = chosen ? r.selected.filter(function (id) { return id !== o.id; }) : r.selected.concat(o.id);
          save(); render();
          var sf = shortfall(s, r.selected);
          live.textContent = sf.length ? 'Не хватает: ' + sf.map(function (x) { return x.label.toLowerCase() + ' — ' + fmt(x.missing) + ' ' + x.unit; }).join(', ') : 'Выбрано: ' + r.selected.length;
        });
      } else {
        b.disabled = true;
      }
      return b;
    }

    function render() {
      var s = scenario();
      var r = run();
      Array.prototype.forEach.call(tabs.children, function (b) { b.setAttribute('aria-pressed', String(b.dataset.scenario === s.id)); });
      body.textContent = '';
      body.appendChild(h('p', 'lab-story', s.story));

      var steps = h('ol', 'lab-steps');
      [['collect', 'Выбор'], ['rank', 'Упущенное'], ['result', 'Цена выбора']].forEach(function (st, i) {
        var li = h('li', 'lab-steps__item' + (r.step === st[0] ? ' is-current' : ''), (i + 1) + '. ' + st[1]);
        if (r.step === st[0]) li.setAttribute('aria-current', 'step');
        steps.appendChild(li);
      });
      body.appendChild(steps);

      if (r.step === 'collect') {
        body.appendChild(meters(s, r));
        var grid = h('div', 'lab-cards');
        s.options.forEach(function (o) { grid.appendChild(card(s, o, r, 'collect')); });
        body.appendChild(grid);
        var sf = shortfall(s, r.selected);
        var msg = h('p', 'lab-msg' + (sf.length ? ' is-warn' : ''));
        if (sf.length) {
          msg.textContent = 'Не хватает: ' + sf.map(function (x) { return x.label.toLowerCase() + ' — ' + fmt(x.missing) + ' ' + x.unit; }).join(', ') +
            '. Ресурсы ограничены — от чего-то придётся отказаться.';
        } else if (!r.selected.length) {
          msg.textContent = 'Отметьте всё, что хотелось бы получить. Попробуйте выбрать сразу несколько вариантов.';
        } else {
          msg.textContent = 'На этот выбор ресурсов хватает. Зафиксируйте его, чтобы узнать его цену.';
        }
        body.appendChild(msg);
        var go = h('button', 'lrn-btn lrn-btn--primary', 'Зафиксировать выбор');
        go.type = 'button';
        go.disabled = !r.selected.length || sf.length > 0 || alternatives(s, r.selected).length === 0;
        go.addEventListener('click', function () {
          r.step = valued(s) ? 'result' : 'rank';
          save(); render(); focusBody();
        });
        body.appendChild(go);
        return;
      }

      var alts = alternatives(s, r.selected);
      var chosenLabels = r.selected.map(function (id) { return byId(s.options, id).label; }).join(', ');
      body.appendChild(h('p', 'lab-chosen', 'Ваш выбор: ' + chosenLabels));

      if (r.step === 'rank') {
        var q = h('fieldset', 'lab-rank');
        q.appendChild(h('legend', 'lab-rank__q', 'От чего вы отказались? Что из этого вы выбрали бы, если бы не ваш выбор?'));
        alts.forEach(function (o) {
          var lab = h('label', 'lab-rank__opt');
          var input = h('input');
          input.type = 'radio';
          input.name = 'best-' + s.id;
          input.value = o.id;
          input.checked = r.best === o.id;
          input.addEventListener('change', function () { r.best = o.id; save(); ok.disabled = false; });
          lab.appendChild(input);
          lab.appendChild(h('span', '', o.label));
          q.appendChild(lab);
        });
        body.appendChild(q);
        var row = h('div', 'lab-row');
        var back = h('button', 'lrn-btn lrn-btn--ghost', '← Изменить выбор');
        back.type = 'button';
        back.addEventListener('click', function () { r.step = 'collect'; save(); render(); focusBody(); });
        var ok = h('button', 'lrn-btn lrn-btn--primary', 'Узнать цену выбора');
        ok.type = 'button';
        ok.disabled = !r.best;
        ok.addEventListener('click', function () { r.step = 'result'; save(); render(); focusBody(); });
        row.appendChild(back); row.appendChild(ok);
        body.appendChild(row);
        return;
      }

      var cost = opportunityCost(s, r.selected, r.best);
      var res = h('div', 'lab-result');
      res.appendChild(h('p', 'lab-result__kicker', 'Альтернативная стоимость вашего выбора'));
      res.appendChild(h('p', 'lab-result__value', cost.option.label + (cost.option.valueLabel ? ' — ' + cost.option.valueLabel : '')));
      res.appendChild(h('p', 'lab-result__why', cost.by === 'condition'
        ? 'Ценность вариантов задана условием: лучшая из отвергнутых альтернатив — та, что приносит наибольший доход.'
        : 'Лучшую из отвергнутых альтернатив назвали вы сами: цена выбора зависит от того, что ценит выбирающий.'));
      body.appendChild(res);

      var others = alts.filter(function (o) { return o.id !== cost.option.id; });
      var trap = h('div', 'lab-trap');
      var sum = sumOfForgone(s, r.selected);
      trap.appendChild(h('p', 'lab-trap__q', others.length
        ? 'Вы отказались и от другого: ' + others.map(function (o) { return o.label.toLowerCase(); }).join(', ') +
          '. Входит ли это в цену выбора' + (sum !== null ? ' — то есть цена выбора ' + fmt(sum) + ' ₽?' : '?')
        : 'Если бы отвергнутых вариантов было несколько, складывали бы мы их ценность?'));
      var yes = h('button', 'lrn-btn lrn-btn--ghost', 'Да, всё упущенное складывается');
      var no = h('button', 'lrn-btn lrn-btn--ghost', 'Нет, только лучшая альтернатива');
      [yes, no].forEach(function (b) { b.type = 'button'; });
      var fb = h('p', 'lab-trap__fb');
      fb.setAttribute('role', 'status');
      function answer(v) {
        r.trap = v; save();
        fb.className = 'lab-trap__fb ' + (v === 'best' ? 'is-right' : 'is-wrong');
        fb.textContent = v === 'best'
          ? 'Верно. Ресурсы можно было использовать только одним способом, поэтому упущена одна, лучшая из альтернатив.'
          : 'Это ловушка. Все варианты сразу получить было нельзя: ресурсов хватало только на один. Поэтому цена выбора — ценность одной лучшей отвергнутой альтернативы, а не сумма.';
        if (v === 'best') ctx.complete({ scenario: s.id });
      }
      yes.addEventListener('click', function () { answer('sum'); });
      no.addEventListener('click', function () { answer('best'); });
      var row2 = h('div', 'lab-row');
      row2.appendChild(yes); row2.appendChild(no);
      trap.appendChild(row2);
      trap.appendChild(fb);
      body.appendChild(trap);
      if (r.trap) answer(r.trap);

      var again = h('button', 'lrn-btn lrn-btn--ghost lab-again', 'Начать сценарий заново');
      again.type = 'button';
      again.addEventListener('click', function () { delete state.runs[s.id]; save(); render(); focusBody(); });
      body.appendChild(again);
    }

    function focusBody() {
      body.setAttribute('tabindex', '-1');
      body.focus({ preventScroll: false });
    }

    render();
  }

  var engine = { id: 'choice-cost', title: 'Цена выбора', fields: fields, validate: validate, model: model, mount: mount };

  LRN.labs = LRN.labs || (function () {
    var engines = Object.create(null);
    return {
      register: function (id, def) { engines[id] = def; },
      get: function (id) { return engines[id] || null; },
      list: function () { return Object.keys(engines); }
    };
  })();
  LRN.labs.register(engine.id, engine);

  if (typeof module !== 'undefined' && module.exports) module.exports = engine;
})(typeof window !== 'undefined' ? window : globalThis);
