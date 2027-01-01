// „Losowanie jakości” at the Pustelnik's (the author, 1.01.2027: „można
// zrobić losowanie jakości u Pustelnika w jakiś klimatyczny sposób
// dodatkowo”): an item of the bag, or one the character wears, goes into his
// hourglass, he takes it back to the moment it was made, and time makes it
// once more. Only its „Jakość” is drawn anew, for gold and Punkty Czasu. The
// one it has and the new one then stand side by side, and the player says
// which stays; till then the new one waits at the Pustelnik's (`pending`).
// The hut's page for it, a view deeper than the Przestrzeń Czasu (hermit.js);
// its scene is hermit-glass.js.
//
// A MOCK-UP: the server has nothing of it yet, so without its `quality` the
// hut shows no square for it. What the page expects of GET /api/settlement,
// in `hermit.quality`:
//   items: [{ id, gold, timePoints, now, best }], what each item that has a
//     „Jakość” costs to draw, and how it stands now and at 100%;
//   pending: { id, old, fresh } or null, a choice that waits,
// with a side each time { percent, label, text, power }: the quality, the
// item's main number as its card writes it („Obrażenia”, „1698–2112”) and its
// Moc for the simplified mode. POST /api/settlement/hermit answers
// { service: 'quality', itemId } with { pending }, and
// { service: 'quality-keep', fresh: true | false } with { kept }.

import { resourceArt, timePointsArt } from './art.js';
import { fill, h, icon } from './dom.js';
import { countOf, formatNumber } from './format.js';
import { glideIntoSight } from './fx-kit.js';
import { createGlass } from './hermit-glass.js';
import { t } from './i18n.js';
import { powerChange, simpleMode } from './power.js';
import { bagItemTile, itemTitle, sortedTiles, sortPlace } from './screens/character.js';
import { playSound } from './sound.js';
import { call, state } from './state.js';
import { closeSheet, openSheet, toast, withButton } from './ui.js';

// Whether a quality drawn waits for the player's choice (the dots on the way to it).
export const qualityWaits = (hermit) => Boolean(hermit?.quality?.pending);

// The items the character has on and in its bag, as their cards show them.
const wornItems = () => Object.values(state.character.equipment ?? {}).filter((item) => item?.id);
const itemById = (id) => wornItems().find((item) => item.id === id) ?? (state.character.bag ?? []).find((item) => item.id === id) ?? null;

// The page stays the same one while the hut's is drawn anew around it, so a
// draw under way runs on; left and come back to, it begins again.
let kept = null;
export function qualityPage(hermit, { load }) {
  if (kept?.element.isConnected) kept.follow(hermit, load);
  else kept = createPage(hermit, load);
  return kept.element;
}

function createPage(hermit, load) {
  let { quality } = hermit;
  // The item in the hourglass, and the choice that waits for the player.
  let chosen = quality.pending?.id ?? null;
  let pending = quality.pending ?? null;
  // The draw being played, its result not told yet: how much of it has
  // passed; and whether a choice just made is being settled.
  let playing = null;
  let settling = false;
  const glass = createGlass();
  const spots = h('div', { class: 'glass-spots' });
  glass.element.append(spots);
  const body = h('div', { class: 'quality-body' });
  const element = h('div', { class: 'card stack hermit-panel quality-panel', 'data-guide': 'hermit-quality' }, glass.element, body);
  glass.element.addEventListener('click', () => playing && glass.skip());

  const offer = () => quality.items.find((one) => one.id === chosen) ?? null;
  const scene = () => {
    const item = chosen !== null && itemById(chosen);
    return glass.show({ left: item || null, right: (pending && item) || null });
  };

  function draw() {
    if (chosen !== null && !itemById(chosen)) [chosen, pending] = [null, null];
    drawSpots();
    const item = chosen !== null && itemById(chosen);
    if (!item) return fill(body, lead());
    fill(
      body,
      h('p', { class: 'quality-name', vars: { '--rarity': item.color }, text: itemTitle(item) }),
      h('div', { class: 'quality-sides' }, sideNow(), sideNew()),
      (!pending || playing) && priceAndDraw(),
    );
  }

  // Over the bulbs: the left one takes an item or changes it, the right one
  // shows that something is to come.
  function drawSpots() {
    const busy = Boolean(pending || playing || settling);
    const item = chosen !== null && itemById(chosen);
    fill(
      spots,
      !busy &&
        h(
          'button',
          {
            type: 'button',
            class: `glass-spot glass-spot--left${item ? '' : ' glass-spot--empty'}`,
            'aria-label': item ? t('{name}: wybierz inny przedmiot', { name: itemTitle(item) }) : t('Wybierz przedmiot'),
            onClick: () => pickSheet(),
          },
          !item && icon('plus', { size: 26 }),
        ),
      !busy && h('span', { class: 'chamber-note glass-note', 'aria-hidden': 'true', text: item ? t('Zmień') : t('Wybierz') }),
      !busy && item && h('span', { class: 'glass-spot glass-spot--right', 'aria-hidden': 'true', text: '?' }),
    );
  }

  const lead = () => [
    h('p', { class: 'quality-lead', text: t('Wybierz przedmiot. Pustelnik cofnie go do chwili, w której powstał, i pozwoli mu powstać jeszcze raz.') }),
    h('p', { class: 'chamber-hint', text: t('Losuje się tylko jakość, od 0 do 100%. Jeśli wypadnie gorsza, zostawisz tę, którą masz.') }),
  ];

  // One side: its quality large, the bar of it, and the item's main number so
  // (its Moc in the simplified mode). `mark`: where the other one stands.
  function side({ label, percent, large = `${percent}%`, mark = null, line, better = false, action = null, change = null }) {
    return h(
      'div',
      { class: `quality-side${better ? ' quality-side--better' : ''}` },
      h('p', { class: 'quality-side-label', text: label }),
      h('p', { class: 'quality-percent' }, large, change !== null && h('span', { class: `verdict verdict--${change > 0 ? 'better' : 'worse'}`, role: 'img', 'aria-label': change > 0 ? t('lepsza') : t('gorsza') })),
      h('span', { class: 'quality-bar', vars: { '--roll': `${percent}%`, '--mark': mark === null ? null : `${mark}%` }, 'aria-hidden': 'true' }, mark !== null && h('span', { class: 'quality-bar-mark' })),
      h('p', { class: 'quality-line' }, line),
      action,
    );
  }
  const byPower = ({ power }) => simpleMode() && power !== undefined;
  const numberLine = (one) => [h('span', { class: 'quality-line-name', text: byPower(one) ? t('Moc') : one.label }), ' ', h('strong', { text: byPower(one) ? formatNumber(one.power) : one.text })];
  // What the best draw there can be would give.
  const bestLine = (one) => [h('span', { class: 'quality-line-name', text: t('najwyżej') }), ' ', h('strong', { text: byPower(one) ? formatNumber(one.power) : one.text })];

  const settled = () => pending && !playing;
  const sideNow = () => {
    const now = pending?.old ?? offer()?.now;
    const better = settled() && pending.old.percent >= pending.fresh.percent;
    return side({
      label: t('Teraz'),
      percent: now.percent,
      line: numberLine(now),
      better,
      action: settled() && keepButton(false, better, t('Zostaw {percent}%', { percent: now.percent })),
    });
  };
  const sideNew = () => {
    if (!pending) return side({ label: t('Nowa'), percent: 0, large: '0–100%', line: bestLine(offer().best) });
    const { old, fresh } = pending;
    if (playing) return side({ label: t('Nowa'), percent: playing.percent, mark: old.percent, line: ' ' });
    const better = fresh.percent > old.percent;
    return side({
      label: t('Nowa'),
      percent: fresh.percent,
      mark: old.percent,
      change: fresh.percent - old.percent || null,
      line: [numberLine(fresh), byPower(fresh) && [' ', powerChange(fresh.power - old.power)]],
      better,
      action: keepButton(true, better, t('Weź {percent}%', { percent: fresh.percent })),
    });
  };

  const keepButton = (fresh, better, text) =>
    h('button', { type: 'button', class: `button ${better ? 'button--system' : 'button--world'} quality-keep`, text, onClick: (event) => keep(event.currentTarget, fresh) });

  function priceAndDraw() {
    const { gold, timePoints, now } = offer() ?? quality.items[0];
    const short = { gold: state.character.gold < gold, time: (state.character.timePoints ?? 0) < timePoints };
    const price = (art, text, missing) => h('li', { class: missing ? 'quality-cost--missing' : null }, art, ' ', text);
    return h(
      'div',
      { class: 'quality-pay' },
      h(
        'ul',
        { class: 'quality-cost', 'aria-label': t('Koszt losowania') },
        price(resourceArt('gold', 18), t('{gold} złota', { gold: formatNumber(gold) }), short.gold),
        price(timePointsArt(18), countOf(timePoints, 'Punkt Czasu', 'Punkty Czasu', 'Punktów Czasu'), short.time),
      ),
      h('button', {
        type: 'button',
        class: 'button button--system quality-draw',
        text: now.percent >= 100 ? t('Lepiej się nie da') : short.gold ? t('Brakuje złota') : short.time ? t('Brakuje Punktów Czasu') : t('Losuj jakość'),
        disabled: Boolean(playing) || now.percent >= 100 || short.gold || short.time,
        onClick: (event) => drawAnew(event.currentTarget),
      }),
    );
  }

  // The draw: paid and made by the server at once, then told by the scene.
  const drawAnew = (button) =>
    withButton(button, async () => {
      const item = itemById(chosen);
      const answer = await call('POST', '/api/settlement/hermit', { service: 'quality', itemId: chosen });
      pending = answer.pending;
      const { old, fresh } = pending;
      const better = fresh.percent > old.percent;
      playing = { percent: 0 };
      draw();
      // On a small phone the button lies under the scene's edge: both the
      // scene and the two sides into sight first.
      await glideIntoSight(glass.element, { then: body.querySelector('.quality-sides') });
      playSound('system');
      const bar = () => body.querySelectorAll('.quality-side')[1];
      await glass.draw({
        item,
        better,
        onShare: (share) => {
          // Quick at first and slower to its place, as a wheel stops.
          const percent = Math.round(fresh.percent * (1 - (1 - share) ** 3));
          if (!playing || percent === playing.percent) return;
          playing.percent = percent;
          const now = bar();
          now?.querySelector('.quality-percent').replaceChildren(`${percent}%`);
          now?.querySelector('.quality-bar').style.setProperty('--roll', `${percent}%`);
          now?.classList.toggle('quality-side--over', percent > old.percent);
        },
      });
      playing = null;
      if (better) playSound('collect');
      draw();
    });

  // The quality the player keeps: the item has it, and may go on to be drawn.
  const keep = (button, fresh) =>
    withButton(button, async () => {
      settling = true;
      try {
        await call('POST', '/api/settlement/hermit', { service: 'quality-keep', fresh });
        body.querySelectorAll('.quality-keep').forEach((one) => (one.disabled = true));
        await Promise.all([glass.keep(fresh), load()]);
        pending = null;
      } finally {
        settling = false;
        draw();
      }
    });

  // The items to pick from: those worn first, then the bag's in its order,
  // each with its quality under it; those without one dimmed.
  function pickSheet() {
    const has = new Map(quality.items.map((one) => [one.id, one]));
    const tile = (item) => {
      const one = has.get(item.id);
      return h(
        'li',
        { class: `quality-pick${one ? '' : ' chamber-bag-off'}` },
        bagItemTile(item, { onClick: () => (one ? pick(item.id) : toast(t('Przedmioty I Rangi nie mają jakości.'))) }),
        h('span', { class: 'quality-pick-percent', text: one ? `${one.now.percent}%` : '–' }),
      );
    };
    const pick = (id) => {
      chosen = id;
      pending = null;
      closeSheet();
      scene();
      draw();
    };
    const bag = state.character.bag ?? [];
    const worn = wornItems();
    const grid = h('ul', { class: 'bag-grid quality-picks' });
    const sorter = sortPlace('items', bag.length, () => fill(grid, sortedTiles('items', bag, tile)));
    openSheet(
      h(
        'section',
        { class: 'bag bag--pack ornate chamber-bag', 'aria-labelledby': 'quality-pick-title' },
        h('div', { class: 'bag-head' }, h('h2', { class: 'section-title', id: 'quality-pick-title', text: t('Wybierz przedmiot') })),
        h('p', { class: 'bag-note', text: t('Liczba pod przedmiotem to jego jakość.') }),
        worn.length > 0 && [h('p', { class: 'field-label', text: t('Założone') }), h('ul', { class: 'bag-grid quality-picks' }, worn.map(tile))],
        h('p', { class: 'field-label', text: t('Plecak') }),
        bag.length === 0 ? h('p', { class: 'muted', text: t('Plecak jest pusty. Łupy z wypraw trafiają tutaj.') }) : [sorter, grid],
      ),
      h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'button button--world', text: t('Zamknij'), onClick: closeSheet })),
    );
  }

  scene();
  draw();
  return {
    element,
    follow(next, again) {
      load = again;
      quality = next.quality;
      if (!playing && !pending) draw();
    },
  };
}
