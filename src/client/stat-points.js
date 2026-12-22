// The points of the statistics given by the player (the character's
// `giving`, src/server/stat-points.js; DECISIONS.md, „Rozdawanie punktów od
// nowa”; the author, 22.12.2026): one window of sliders for the points of the
// new levels and, once, for all of them anew; the request that comes before
// that, with the spread by the class a tap away; and the line on the
// exploration it waits for.
//
// The request fills the screen as soon as no exploration is under way, and
// nothing else of the game can be done until the points are given (the
// author: „Nie może być "Później"” and „powinna być blokowana rozgrywka
// całkiem”): the server refuses everything else, and this window has no way
// out of it but the FAQ, the Ustawienia and signing out. A report just made
// may be looked through first (lootFirst). Without STATS_BY_HAND on the
// server the character has no `giving`, and nothing here shows.

import { formShown, portraitFace } from './art.js';
import { fill, h, icon } from './dom.js';
import { formatNumber, plural } from './format.js';
import { t } from './i18n.js';
import { mountFaq } from './screens/faq.js';
import { call, serverNow, state } from './state.js';
import { afterSheet, closeSheet, openSheet, toast, withButton } from './ui.js';

// Pictures the game has already, by the stat.
const ART = {
  strength: 'skills/crushing-blow',
  dexterity: 'skills/shadow-dance',
  vitality: 'skills/breath-of-life',
  endurance: 'skills/shield-wall',
  intellect: 'skills/book-of-fate',
  wisdom: 'monsters/owl',
  perception: 'skills/aimed-shot',
  will: 'skills/holy-seal',
};
export const statArt = (id, className = 'points-art') => h('img', { class: className, src: `/art/${ART[id]}.png`, alt: '', width: 48, height: 48 });

// The names under the sliders' foot of what the points give now.
const VALUES = { maxHp: 'HP', damage: 'Obrażenia', armor: 'Pancerz', mana: 'Mana' };

// How the class counts a stat for the player: its name, the sentence of what
// it does (or as which other stat the form counts it) and its numbers.
export function statsGiven(character = state.character) {
  return (character.giving?.stats ?? []).map((one) => {
    const stat = character.stats.find((other) => other.id === one.id);
    return { ...one, name: stat.name, text: stat.countsAs ? t('Każdy punkt liczy się u Ciebie jako {stat}.', { stat: stat.countsAs.name }) : one.text };
  });
}

// `pool` points in the parts of the suggested spread, the largest remainders
// first and ties by the stats' order, as the server spreads them
// (autoDistribute in the engine).
export function suggested(pool, stats) {
  const order = state.content.stats.map((stat) => stat.id);
  const parts = stats.reduce((sum, stat) => sum + stat.share, 0);
  const all = stats
    .filter((stat) => stat.share > 0)
    .map((stat) => ({ id: stat.id, whole: Math.floor((pool * stat.share) / parts), rest: ((pool * stat.share) / parts) % 1 }))
    .sort((a, b) => b.rest - a.rest || order.indexOf(a.id) - order.indexOf(b.id));
  let left = pool - all.reduce((sum, one) => sum + one.whole, 0);
  for (const one of all) {
    if (left <= 0) break;
    one.whole += 1;
    left -= 1;
  }
  return Object.fromEntries(all.map((one) => [one.id, one.whole]));
}

const pointsWord = (count) => plural(count, 'punkt', 'punkty', 'punktów');
const mark = () => h('i', { class: 'points-mark', 'aria-hidden': 'true' });

// A window of the points: the game's sheet with the classes of this one,
// taken off as another takes its place.
const CLASSES = ['sheet--points', 'sheet--request', 'sheet--forced'];
const sheetOf = () => document.querySelector('#sheet');
function pointsWindow(classes, ...children) {
  const dialog = openSheet(...children);
  dialog.classList.remove(...CLASSES);
  dialog.classList.add(...classes);
  const forced = classes.includes('sheet--forced');
  if (forced) dialog.dataset.locked = 'true';
  if (!dialog.dataset.points) {
    dialog.dataset.points = 'on';
    afterSheet(leaveWindow);
  }
  dialog.scrollTop = 0;
  return dialog;
}
function leaveWindow() {
  const dialog = sheetOf();
  delete dialog.dataset.points;
  dialog.classList.remove(...CLASSES);
}

// The numbers the points chosen give (POST /api/character/points/preview),
// asked a moment after the last change; only the answer for the points
// chosen now is shown.
function asker(show) {
  let timer = null;
  let asked = null;
  return (points) => {
    clearTimeout(timer);
    const mine = (asked = {});
    timer = setTimeout(async () => {
      try {
        const answer = await call('POST', '/api/character/points/preview', { points });
        if (asked === mine) show(answer.values ?? []);
      } catch {
        // The last numbers stay.
      }
    }, 200);
  };
}

// The sliders. Every day: the free points, beside those given before, and
// what is left waits. `back` (the request): all of them anew, so none may be
// left, with the way back to the request.
export function pointsSheet({ given = {}, back = null, onSent = null } = {}) {
  const character = state.character;
  const stats = statsGiven(character);
  const pool = back ? character.giving.anew.points : character.freePoints;
  const spread = suggested(pool, stats);
  const chosen = { ...given };
  const own = (id) => chosen[id] ?? 0;
  const left = () => pool - Object.values(chosen).reduce((sum, value) => sum + value, 0);
  // One point a step up to 200, above that a hundredth of the points.
  const step = pool <= 200 ? 1 : Math.round(pool / 100);

  const leftNumber = h('strong', { class: 'points-left-number' });
  const leftBar = h('span', { class: 'points-left-fill' });
  const row = (stat) => {
    // What is there already, to scale up to 45% of the bar, so the slider
    // keeps its room.
    const there = stat.fixed + stat.had;
    const width = (part) => (part > 0 ? Math.max(6, (part / Math.max(there + pool, there / 0.45)) * 100) : 0);
    const slider = h('input', { type: 'range', class: 'duration-slider points-slider', min: 0, max: pool, step: 1, 'aria-label': stat.name });
    const typed = h('input', { type: 'text', inputmode: 'numeric', autocomplete: 'off', class: 'trade-number points-input', 'aria-label': t('Ile punktów: {name}', { name: stat.name }) });
    const button = (sign, label) => h('button', { type: 'button', class: 'button button--world duration-step points-step', 'aria-label': label, text: sign < 0 ? '−' : '+', onClick: () => set(own(stat.id) + sign) });
    const less = button(-1, t('O punkt mniej: {name}', { name: stat.name }));
    const more = button(1, t('O punkt więcej: {name}', { name: stat.name }));
    const set = (next) => {
      chosen[stat.id] = Math.max(0, Math.min(own(stat.id) + left(), Math.round(next)));
      refresh();
    };
    slider.addEventListener('input', () => {
      const value = Math.round(Number(slider.value) / step) * step;
      const mine = spread[stat.id] ?? 0;
      // Dragged to its end it takes all there is, and near the suggested
      // amount it settles on it.
      set(Number(slider.value) >= pool ? pool : stat.share > 0 && Math.abs(value - mine) <= pool * 0.02 ? mine : value);
    });
    typed.addEventListener('change', () => set(Number(typed.value.replace(/\D/g, '')) || 0));
    typed.addEventListener('focus', () => typed.select());
    const range = h('div', { class: 'points-range' }, slider, stat.share > 0 && mark());
    range.style.setProperty('--at', String((spread[stat.id] ?? 0) / pool));
    const part = (value, className) => {
      if (value <= 0) return null;
      const element = h('span', { class: className, 'aria-hidden': 'true' });
      element.style.setProperty('flex-basis', `${width(value)}%`);
      return element;
    };
    const element = h(
      'div',
      { class: 'points-stat' },
      statArt(stat.id),
      h('span', { class: 'points-name', text: stat.name }),
      h(
        'span',
        { class: 'points-sum' },
        stat.fixed > 0 && [h('span', { class: 'points-class', text: formatNumber(stat.fixed), 'aria-label': t('Daje klasa: {count}', { count: formatNumber(stat.fixed) }) }), h('span', { text: '+' })],
        stat.had > 0 && [h('span', { text: formatNumber(stat.had), 'aria-label': t('Rozdane wcześniej: {count}', { count: formatNumber(stat.had) }) }), h('span', { text: '+' })],
        typed,
      ),
      h('p', { class: 'points-text', text: stat.text }),
      h('div', { class: 'points-row' }, less, h('div', { class: 'points-track' }, part(stat.fixed, 'points-fixed'), part(stat.had, 'points-had'), range), more),
    );
    return { stat, slider, typed, less, more, element };
  };
  const main = stats.filter((stat) => stat.own).map(row);
  const others = stats.filter((stat) => !stat.own).map(row);
  const preview = h('div', { class: 'points-preview' });
  const send = h('button', { type: 'button', class: 'button button--system', text: t('Zatwierdź') });
  const rest = h('p', { class: 'points-rest' });
  const still = h('p', { class: 'points-still', role: 'status' });
  const ask = asker((values) => {
    if (!preview.isConnected) return;
    fill(
      preview,
      values.map(({ id, from, value }) =>
        h(
          'div',
          { class: 'points-change' },
          h('span', { class: 'points-change-name', text: t(VALUES[id] ?? id) }),
          h('strong', { text: formatNumber(value) }),
          h('span', { class: `points-change-by${value > from ? ' points-change-by--up' : ''}`, text: value === from ? (back ? t('tyle samo') : t('bez zmian')) : `${value > from ? '+' : '−'}${formatNumber(Math.abs(value - from))}` }),
        ),
      ),
    );
  });

  function refresh() {
    const free = left();
    leftNumber.textContent = formatNumber(free);
    leftBar.style.setProperty('width', `${pool > 0 ? (free / pool) * 100 : 0}%`);
    for (const { stat, slider, typed, less, more } of [...main, ...others]) {
      slider.value = String(own(stat.id));
      slider.style.setProperty('--fill', `calc(14px + ${own(stat.id) / pool} * (100% - 28px))`);
      typed.value = formatNumber(own(stat.id));
      less.disabled = own(stat.id) === 0;
      more.disabled = free === 0;
    }
    ask(Object.fromEntries(Object.entries(chosen).filter(([, value]) => value > 0)));
    // On the day of the change every point goes first (`back`), and the
    // numbers stand beside those of the spread by the class.
    rest.textContent = back
      ? t('Po zatwierdzeniu i różnica od „Według klasy”')
      : free > 0
        ? t('Po zatwierdzeniu. Nierozdane punkty ({count}) poczekają.', { count: formatNumber(free) })
        : t('Po zatwierdzeniu');
    still.textContent = back && free > 0 ? t('Rozdaj jeszcze {count} {points}.', { count: formatNumber(free), points: pointsWord(free) }) : '';
    still.hidden = !still.textContent;
    send.disabled = back ? free > 0 : free === pool;
  }
  send.addEventListener('click', (event) =>
    withButton(event.currentTarget, async () => {
      const points = Object.fromEntries(Object.entries(chosen).filter(([, value]) => value > 0));
      if (back) return giveAnew({ points });
      await call('POST', '/api/character/points', { points });
      closeSheet();
      onSent?.();
    }),
  );
  const small = (text, onClick) => h('button', { type: 'button', class: 'button button--world button--small', text, onClick });
  const all = (values) => {
    for (const stat of stats) chosen[stat.id] = values[stat.id] ?? 0;
    refresh();
  };
  const fold =
    others.length > 0 &&
    h(
      'details',
      { class: 'points-others' },
      h('summary', {}, h('span', { text: t('Pozostałe statystyki') }), h('span', { class: 'points-others-icons', 'aria-hidden': 'true' }, others.map(({ stat }) => statArt(stat.id, 'points-art points-art--small'))), icon('chevron', { size: 18 })),
      h('p', { class: 'points-text', text: t('To nie są statystyki Twojej klasy, więc dają tylko mały dodatek.') }),
      h('div', { class: 'points-list' }, others.map((one) => one.element)),
    );
  pointsWindow(
    ['sheet--points', ...(back ? ['sheet--forced'] : [])],
    back && forcedTop(back),
    h('h2', { class: 'sheet-title', text: t('Rozdaj punkty') }),
    h(
      'div',
      { class: 'points-top' },
      h('p', { class: 'points-left' }, h('span', { text: t('Do rozdania') }), h('span', {}, leftNumber, ` / ${formatNumber(pool)}`)),
      h('div', { class: 'points-left-bar', 'aria-hidden': 'true' }, leftBar),
      h('div', { class: 'points-buttons' }, small(t('Według klasy'), () => all(spread)), small(t('Wyczyść'), () => all({}))),
    ),
    h(
      'p',
      { class: 'points-legend', 'aria-hidden': 'true' },
      h('span', {}, h('i', { class: 'points-fixed points-fixed--key' }), t('daje klasa')),
      stats.some((stat) => stat.had > 0) && h('span', {}, h('i', { class: 'points-had points-fixed--key' }), t('rozdane wcześniej')),
      h('span', {}, h('i', { class: 'points-own-key' }), t('Twoje punkty')),
      h('span', {}, mark(), t('sugerowane')),
    ),
    h('div', { class: 'points-list' }, main.map((one) => one.element)),
    fold,
    h('div', { class: 'points-bottom' }, h('div', { class: 'points-send' }, rest, still), preview, send),
  );
  refresh();
}

// --- Once, all of them anew -----------------------------------------------

// When the points come: 'now', before anything else; 'trip', once the
// exploration under way is over; 'loot', once its loot is collected, also
// where it ended since the character was read; or null.
function when() {
  const { giving, activity } = state.character ?? {};
  const said = giving?.anew?.when ?? null;
  return said === 'trip' && activity && activity.endsAt <= serverNow() ? 'loot' : said;
}

export const pointsFirst = () => when() === 'now';
// The server takes nothing but the claim of the loot then, so the page
// offers nothing else (app.js).
export const lootWaits = () => when() === 'loot';

// The report just made, looked through before the points: until the player
// goes on to them (`seen`).
let seen = null;
export const lootFirst = () => pointsFirst() && state.freshReport !== null && state.freshReport !== seen && location.hash === `#/raport/${state.freshReport}`;

// What the window leads to outside it, and what happens once the points are
// given: { openSettings, logout, given } (app.js).
let ways = {};
export function setPointsWays(next) {
  ways = next;
}

// The window, whenever nothing else is on show; asked every second and as a
// screen opens (app.js). One left open closes once the points were given
// elsewhere, on another device.
export function offerPointsAnew() {
  const loot = lootFirst();
  if (loot) document.documentElement.dataset.lootFirst = 'on';
  else delete document.documentElement.dataset.lootFirst;
  const dialog = sheetOf();
  if (!pointsFirst()) {
    if (dialog?.open && dialog.classList.contains('sheet--forced')) closeSheet();
    return;
  }
  // A name the player has to change goes first (rename.js): until then the
  // server takes no points either.
  if (loot || state.character.renames?.length > 0 || document.querySelector('dialog[open]')) return;
  requestSheet();
}

// From the report to the points.
export function goToPoints() {
  seen = state.freshReport;
  offerPointsAnew();
}

async function giveAnew(body) {
  await call('POST', '/api/character/points/anew', body);
  closeSheet();
  toast(t('Punkty rozdane. Możesz grać dalej.'));
  ways.given?.();
}

// The suggested spread in pictures and numbers.
function spreadLine(pool, stats) {
  const spread = suggested(pool, stats);
  return h(
    'span',
    { class: 'points-spread' },
    stats.filter((stat) => stat.share > 0).map((stat) => h('span', { class: 'points-spread-one' }, statArt(stat.id, 'points-art points-art--small'), h('span', {}, h('b', { text: formatNumber(spread[stat.id]) }), h('small', { text: stat.name })))),
  );
}

// Who gives what, in two sentences.
export function ruleText(character = state.character) {
  const [first, second] = character.giving.stats.filter((stat) => stat.main);
  const names = second ? t('{first} i {second}', { first: first.accusative, second: second.accusative }) : first.accusative;
  const { each } = character.giving;
  return t('Poziom klasy daje Ci dwie główne statystyki: {names}. Poziom postaci daje Ci {count} {points}, które rozdajesz według uznania.', { names, count: each, points: pointsWord(each) });
}

// What stays within reach while the points wait: the FAQ, the settings and
// signing out; from the sliders and the FAQ the way back to the request.
function forcedTop(back = null) {
  const settings = () => {
    // Its own window, over the game; the request comes back after it.
    leaveWindow();
    ways.openSettings?.();
    afterSheet(offerPointsAnew);
  };
  return h(
    'div',
    { class: 'points-forced-top' },
    back ? h('button', { type: 'button', class: 'button button--world button--small', onClick: back }, icon('back', { size: 18 }), h('span', { text: t('Wróć') })) : h('span', { class: 'points-forced-name', text: 'Insight' }),
    h(
      'span',
      { class: 'points-forced-links' },
      h('button', { type: 'button', class: 'points-forced-link', 'aria-label': t('FAQ: częste pytania'), onClick: faqSheet }, icon('help', { size: 22 })),
      h('button', { type: 'button', class: 'points-forced-link', 'aria-label': t('Ustawienia'), onClick: settings }, icon('gear', { size: 22 })),
      h('button', { type: 'button', class: 'button button--world button--small', text: t('Wyloguj'), onClick: (event) => ways.logout?.(event) }),
    ),
  );
}

function faqSheet() {
  const page = h('div', { class: 'points-faq' });
  pointsWindow(['sheet--points', 'sheet--forced'], forcedTop(requestSheet), page);
  mountFaq(page, { params: {}, openSettings: () => ways.openSettings?.() });
}

function requestSheet() {
  const character = state.character;
  const stats = statsGiven(character);
  const pool = character.giving.anew.points;
  const face = portraitFace(character.classId, character.appearance, { skin: character.skin, evolution: formShown({ classId: character.classId, evolution: character.evolution?.current?.id ?? null, form: character.cosmetics?.form ?? null }), outfit: character.cosmetics?.outfit, span: 60 });
  const choice = (title, text, more, className, onClick) =>
    h(
      'button',
      { type: 'button', class: `points-choice ${className}`, onClick },
      h('span', { class: 'points-choice-title' }, h('span', { text: title }), icon('chevron', { size: 20 })),
      text && h('span', { class: 'points-choice-text', text }),
      more,
    );
  pointsWindow(
    ['sheet--points', 'sheet--request', 'sheet--forced'],
    forcedTop(),
    h(
      'div',
      { class: 'points-hero' },
      h('span', { class: 'points-portrait' }, face ?? icon('person', { size: 48 })),
      h(
        'div',
        {},
        h('p', { class: 'points-hero-number', text: formatNumber(pool) }),
        h('p', { class: 'points-hero-text', text: t('{points} do rozdania', { points: pointsWord(pool) }) }),
        h('p', { class: 'points-hero-who', text: `${character.name} · ${character.className}, ${t('poz. {level}', { level: character.level }).replace(' ', '\u00a0')}` }),
      ),
    ),
    h('h2', { class: 'sheet-title', text: t('Rozdaj punkty na nowo') }),
    h('p', { class: 'sheet-text', text: `${t('Od dziś o swoich statystykach decydujesz Ty.')} ${ruleText(character)}` }),
    h(
      'div',
      { class: 'points-choices' },
      choice(t('Rozdaj według klasy'), null, spreadLine(pool, stats), 'points-choice--main', (event) => withButton(event.currentTarget, () => giveAnew({ auto: true }))),
      choice(t('Rozdam samodzielnie'), t('Suwakami, ile chcesz i w co chcesz.'), null, '', () => pointsSheet({ back: requestSheet })),
    ),
    h('p', { class: 'points-text', text: t('Gdy rozdasz punkty, wrócisz prosto do gry.') }),
  );
}

// On the exploration under way, and once it is over: the points come after
// it. Nothing for a character whose points do not wait.
export function pointsTripLine() {
  const at = when();
  if (at !== 'trip' && at !== 'loot') return null;
  return h('p', { class: 'points-trip' }, icon('stats', { size: 18 }), h('span', { text: at === 'trip' ? t('Po tej wyprawie rozdasz punkty na nowo.') : t('Potem rozdasz punkty na nowo.') }));
}
