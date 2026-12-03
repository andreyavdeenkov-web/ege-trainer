/**
 * Общее поведение изолированных прототипов (Н1, Н2, Н6, бриф).
 * Графика школы берётся из ../hybrid/blocks/details.js (window.ILDX) без изменений.
 *
 *   <span data-ildx='{"kind":"stamp","id":"lab","center":"01.1"}'></span>
 *   kind: stamp | sticker | note | boxStamp | glyph | vignette | emblem | underline
 */
(function () {
  'use strict';
  var root = document.documentElement;
  var THEME = 'sch-proto:hybrid:theme';
  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* без сохранения */ } }
  if (get(THEME)) root.setAttribute('data-theme', get(THEME));

  function theme() { return root.getAttribute('data-theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'); }

  function init() {
    root.classList.remove('no-js'); root.classList.add('js');
    if (window.ILDX) {
      document.body.insertAdjacentHTML('afterbegin', window.ILDX.DEFS);
      Array.prototype.forEach.call(document.querySelectorAll('[data-ildx]'), function (el) {
        var o = JSON.parse(el.getAttribute('data-ildx'));
        var X = window.ILDX, html = '';
        if (o.kind === 'stamp') html = X.stamp(o.id, o);
        else if (o.kind === 'sticker') html = X.sticker(o.id, o);
        else if (o.kind === 'note') html = X.note(o.text, o);
        else if (o.kind === 'boxStamp') html = X.boxStamp(o.text, o);
        else if (o.kind === 'glyph') html = X.glyph(o.id, o.cls);
        else if (o.kind === 'vignette') html = X.vignette(o.id);
        else if (o.kind === 'emblem') html = X.emblem(o.id);
        else if (o.kind === 'underline') html = X.underline();
        el.innerHTML = html;
        el.setAttribute('aria-hidden', 'true');
      });
    }
    Array.prototype.forEach.call(document.querySelectorAll('[data-theme-toggle]'), function (b) {
      b.addEventListener('click', function () { var t = theme() === 'dark' ? 'light' : 'dark'; root.setAttribute('data-theme', t); set(THEME, t); });
    });
    document.dispatchEvent(new CustomEvent('x:ready'));
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
