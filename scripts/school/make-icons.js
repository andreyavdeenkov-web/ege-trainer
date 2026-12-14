'use strict';

/**
 * Временный набор «объёмных» иконок учебника (собственная работа, свободна от прав третьих лиц).
 * Повторяет характер иконок презентации: фиолетовый и лаймовый, мягкий объём, блик и тень.
 * Будет заменён финальными иконками после проверки прав. Запуск: node scripts/school/make-icons.js
 */
const fs = require('node:fs');
const path = require('node:path');

const out = path.join(__dirname, '..', '..', 'assets', 'learn', 'icons');
fs.mkdirSync(out, { recursive: true });

const defs = `<defs>
<linearGradient id="v" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9A88FF"/><stop offset="1" stop-color="#4F2BEA"/></linearGradient>
<linearGradient id="l" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#EEF58A"/><stop offset="1" stop-color="#B9C616"/></linearGradient>
<linearGradient id="p" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#E4DEF2"/></linearGradient>
<linearGradient id="o" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFD27A"/><stop offset="1" stop-color="#F0A020"/></linearGradient>
</defs>`;

const shadow = '<ellipse cx="24" cy="44" rx="15" ry="2.6" fill="#29213D" opacity=".14"/>';
const shine = (x, y, rx, ry) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="#fff" opacity=".45"/>`;
const ink = '#29213D';

const icons = {
  needs: `<path d="M24 40 C10 30 6 22 9 15 c3-6 11-7 15-1 c4-6 12-5 15 1 c3 7-1 15-15 25z" fill="url(#v)"/>${shine(16, 16, 4, 2.4)}`,
  resources: `<ellipse cx="24" cy="34" rx="13" ry="5" fill="#C98A12"/><rect x="11" y="26" width="26" height="8" fill="url(#o)"/><ellipse cx="24" cy="26" rx="13" ry="5" fill="#FFE2A0"/>
    <ellipse cx="24" cy="22" rx="11" ry="4.4" fill="#C98A12"/><rect x="13" y="14" width="22" height="8" fill="url(#o)"/><ellipse cx="24" cy="14" rx="11" ry="4.4" fill="#FFE8B0"/>${shine(20, 13, 4, 1.4)}`,
  choice: `<rect x="22" y="12" width="4" height="29" rx="2" fill="${ink}"/><path d="M8 12 h14 l5 5 -5 5 H8z" fill="url(#v)"/><path d="M40 21 H26 l-5 5 5 5 h14z" fill="url(#l)"/>${shine(13, 14, 4, 1.4)}`,
  cost: `<circle cx="24" cy="24" r="16" fill="url(#l)"/><text x="24" y="31" font-family="Arial" font-weight="700" font-size="20" text-anchor="middle" fill="${ink}">₽</text>${shine(18, 14, 5, 2.5)}`,
  scales: `<rect x="22.5" y="10" width="3" height="27" fill="${ink}"/><rect x="15" y="36" width="18" height="4" rx="2" fill="${ink}"/><rect x="8" y="13" width="32" height="2.6" rx="1.3" fill="${ink}"/>
    <path d="M6 26 l5-11 5 11z" fill="none" stroke="${ink}" stroke-width="1.2"/><path d="M32 22 l5-7 5 7z" fill="none" stroke="${ink}" stroke-width="1.2"/>
    <path d="M4 26 h14 a7 4 0 0 1 -14 0z" fill="url(#v)"/><path d="M30 22 h14 a7 4 0 0 1 -14 0z" fill="url(#l)"/>`,
  hourglass: `<rect x="11" y="7" width="26" height="4" rx="2" fill="${ink}"/><rect x="11" y="37" width="26" height="4" rx="2" fill="${ink}"/>
    <path d="M14 11 h20 c0 8-7 10-7 13 s7 5 7 13 H14 c0-8 7-10 7-13 s-7-5-7-13z" fill="url(#p)" stroke="${ink}" stroke-width="1.2"/>
    <path d="M18 15 h12 c-1 4-5 6-6 8 c-1-2-5-4-6-8z" fill="url(#l)"/><path d="M17 36 c1-4 6-6 7-7 c1 1 6 3 7 7z" fill="url(#l)"/>`,
  student: `<path d="M4 18 L24 9 L44 18 L24 27z" fill="url(#v)"/><path d="M13 23 v8 c0 4 22 4 22 0 v-8 l-11 5z" fill="#3F25B8"/><rect x="40" y="18" width="2" height="12" fill="url(#l)"/><circle cx="41" cy="31" r="2.4" fill="url(#l)"/>${shine(20, 14, 6, 1.8)}`,
  family: `<path d="M8 22 L24 9 L40 22 V39 H8z" fill="url(#p)" stroke="${ink}" stroke-width="1"/><path d="M5 23 L24 7 L43 23" fill="none" stroke="url(#v)" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="20" y="27" width="8" height="12" rx="1" fill="url(#v)"/><rect x="11" y="25" width="6" height="6" rx="1" fill="url(#l)"/><rect x="31" y="25" width="6" height="6" rx="1" fill="url(#l)"/>`,
  firm: `<path d="M6 40 V22 l9 6 v-6 l9 6 v-6 l9 6 V12 h7 v28z" fill="url(#v)"/><rect x="34" y="8" width="5" height="6" fill="#3F25B8"/><rect x="10" y="31" width="4" height="4" fill="url(#l)"/><rect x="19" y="31" width="4" height="4" fill="url(#l)"/><rect x="28" y="31" width="4" height="4" fill="url(#l)"/>${shine(37, 16, 1.6, 3)}`,
  state: `<path d="M6 17 L24 7 L42 17z" fill="url(#v)"/><rect x="7" y="17" width="34" height="3" fill="#3F25B8"/>
    ${[10, 17, 24, 31, 38].map((x) => `<rect x="${x - 1.8}" y="21" width="3.6" height="14" fill="url(#p)" stroke="${ink}" stroke-width=".6"/>`).join('')}<rect x="5" y="35" width="38" height="5" rx="1" fill="url(#l)"/>`,
  idea: `<circle cx="24" cy="19" r="12" fill="url(#l)"/><path d="M18 28 h12 v5 h-12z" fill="url(#l)"/><rect x="18" y="33" width="12" height="3" rx="1" fill="${ink}"/><rect x="20" y="37" width="8" height="3" rx="1.5" fill="${ink}"/>
    <path d="M21 26 v-6 l3 3 3-3 v6" fill="none" stroke="#7A8210" stroke-width="1.4"/>${shine(19, 13, 4, 2.5)}`,
  warning: `<path d="M24 6 L43 39 H5z" fill="url(#l)" stroke="${ink}" stroke-width="1.6" stroke-linejoin="round"/><rect x="22" y="16" width="4" height="13" rx="2" fill="${ink}"/><circle cx="24" cy="33.5" r="2.4" fill="${ink}"/>`,
  check: `<circle cx="24" cy="23" r="16" fill="url(#v)"/><path d="M16 23 l6 6 11-12" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>${shine(18, 13, 5, 2.4)}`,
  goods: `<path d="M10 17 h28 l-2 23 H12z" fill="url(#v)"/><path d="M17 19 v-4 a7 7 0 0 1 14 0 v4" fill="none" stroke="${ink}" stroke-width="2.4" stroke-linecap="round"/><rect x="14" y="26" width="20" height="5" rx="2.5" fill="url(#l)"/>${shine(15, 20, 2, 4)}`,
  sun: `${Array.from({ length: 8 }, (_, i) => `<rect x="22.5" y="3" width="3" height="8" rx="1.5" fill="#F0A020" transform="rotate(${i * 45} 24 23)"/>`).join('')}<circle cx="24" cy="23" r="11" fill="url(#o)"/>${shine(20, 18, 4, 2.4)}`,
  library: `<rect x="8" y="11" width="8" height="29" rx="1.5" fill="url(#v)"/><rect x="17" y="15" width="8" height="25" rx="1.5" fill="url(#l)"/><rect x="27" y="12" width="8" height="28" rx="1.5" fill="url(#v)" transform="rotate(10 31 26)"/><rect x="6" y="39" width="34" height="2.5" rx="1" fill="${ink}"/>`,
  video: `<rect x="6" y="10" width="36" height="27" rx="7" fill="url(#v)"/><path d="M20 17 l11 6.5 -11 6.5z" fill="#fff"/>${shine(15, 14, 6, 1.6)}`,
  lab: `<path d="M19 7 h10 M21 7 v11 L10 36 a3 3 0 0 0 3 4 h22 a3 3 0 0 0 3-4 L27 18 V7" fill="url(#p)" stroke="${ink}" stroke-width="1.6" stroke-linejoin="round"/><path d="M14.5 29 h19 l4 7 a3 3 0 0 1-3 4 H13 a3 3 0 0 1-3-4z" fill="url(#v)"/><circle cx="21" cy="33" r="1.6" fill="#fff"/><circle cx="27" cy="35" r="1.1" fill="#fff"/>`,
  book: `<path d="M24 14 C18 9 10 9 5 11 v26 c5-2 13-2 19 3z" fill="url(#p)" stroke="${ink}" stroke-width="1.2"/><path d="M24 14 C30 9 38 9 43 11 v26 c-5-2-13-2-19 3z" fill="url(#v)"/><path d="M9 17 c4-1 8-1 11 1 M9 22 c4-1 8-1 11 1" stroke="#9A88FF" stroke-width="1.4" fill="none"/>`,
  practicum: `<rect x="10" y="9" width="26" height="32" rx="3" fill="url(#p)" stroke="${ink}" stroke-width="1.2"/><rect x="17" y="6" width="12" height="6" rx="2" fill="url(#v)"/>
    <path d="M15 21 l3 3 5-5 M15 30 l3 3 5-5" fill="none" stroke="#4F2BEA" stroke-width="2" stroke-linecap="round"/><rect x="33" y="16" width="5" height="22" rx="1.5" fill="url(#l)" transform="rotate(20 35 27)"/>`,
  diary: `<rect x="11" y="7" width="27" height="34" rx="3" fill="url(#v)"/><rect x="11" y="7" width="5" height="34" rx="2" fill="#3F25B8"/><rect x="20" y="14" width="13" height="7" rx="1.5" fill="url(#l)"/><path d="M20 27 h13 M20 32 h9" stroke="#C9BEFF" stroke-width="1.6"/>${shine(26, 10, 6, 1.2)}`
};

for (const [name, body] of Object.entries(icons)) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="48" height="48">${defs}${shadow}${body}</svg>\n`;
  fs.writeFileSync(path.join(out, `${name}.svg`), svg.replace(/\n\s+/g, ''));
}
console.log(`Иконок: ${Object.keys(icons).length} → ${path.relative(process.cwd(), out)}`);
