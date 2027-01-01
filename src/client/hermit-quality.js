// „Losowanie jakości” at the Pustelnik's (the author, 1.01.2027: „można
// zrobić losowanie jakości u Pustelnika w jakiś klimatyczny sposób
// dodatkowo”): an item of the bag, one the character wears or one a companion
// does goes into his hourglass, he takes it back to the moment it was made,
// and time makes it once more. Only its „Jakość” is drawn anew, for gold and
// Punkty Czasu. The one it had and the new one then stand side by side, and
// the player says which stays; till then the choice waits on the server
// (`pending`), so the page may be closed on it. The hut's page for it, a view
// deeper than the Przestrzeń Czasu (hermit.js); its scene is hermit-glass.js.
//
// What there is to draw comes with the Osada, in `hermit.quality`
// (src/server/hermit-quality.js, where HERMIT_QUALITY is on): `items`, each
// with its next draw's price (`gold`, `timePoints`) and the worst it can give
// (`floor`), and how the item is now and at its best (`now`, `best`); and
// `pending`, the item with the `old` quality and the `fresh` one. Such a side is
// { percent, label, text, power }: the quality, the item's main number as its
// card writes it („Obrażenia”, „1698–2112”), and its Moc in the simplified mode.

import { resourceArt, timePointsArt } from './art.js';
import { companionItemId } from './companions.js';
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
const bagItems = () => state.character.bag ?? [];

// The page stays the same one while the hut's is drawn anew around it, so a
// draw under way runs on; left and come back to, it begins again.
// `companions`: the hired ones, whose items are in the Osada's answer alone.
let kept = null;
export function qualityPage(hermit, { load, companions = [] }) {
  if (kept?.element.isConnected) kept.follow(hermit, load, companions);
  else kept = createPage(hermit, load, companions);
  return kept.element;
}

function createPage(hermit, load, companions) {
  // The item in the hourglass, and the choice that waits for the player.
  let pending = hermit.quality.pending;
  let chosen = pending?.id ?? null;
  // The draw being played, its result not told yet: how much of it has passed
  // and what it was paid with; and whether a choice just made is being settled.
  let playing = null;
  let settling = false;
  const glass = createGlass();
  const spots = h('div', { class: 'glass-spots' });
  glass.element.append(spots);
  const body = h('div', { class: 'quality-body' });
  const element = h('div', { class: 'card stack hermit-panel quality-panel', 'data-guide': 'hermit-quality' }, glass.element, body);
  glass.element.addEventListener('click', () => playing && glass.skip());

  // What each companion wears, under the ids the server gives these items, and
  // what hangs on the Zbrojownia's racks, which comes with the offers.
  const wearOf = (companion) => companion.wear.filter(({ item }) => item).map(({ slot, item }) => ({ ...item, id: companionItemId(companion.id, slot) }));
  const rackItems = () => hermit.quality.items.flatMap(({ item }) => item ?? []);
  const itemById = (id) => [...wornItems(), ...companions.flatMap(wearOf), ...bagItems(), ...rackItems(), pending?.item].find((item) => item?.id === id) ?? null;
  const offer = () => hermit.quality.items.find((one) => one.id === chosen) ?? null;
  const wearer = () => companions.find((companion) => companion.id === offer()?.companionId) ?? null;
  const scene = () => {
    const item = itemById(chosen);
    return glass.show({ left: item, right: pending && item });
  };
  // What the server says of it all now, once nothing is being played.
  const settle = () => {
    pending = hermit.quality.pending;
    if (pending) chosen = pending.id;
  };
  // Asks the Pustelnik; refused, or its answer lost on the way, the Osada is
  // loaded again, as a choice may wait already.
  const ask = async (what) => {
    try {
      const answer = await call('POST', '/api/settlement/hermit', what);
      hermit.quality = answer.quality;
      return answer;
    } catch (error) {
      load();
      throw error;
    }
  };

  function draw() {
    const item = (pending || offer()) && itemById(chosen);
    if (!item) [chosen, pending] = [null, null];
    drawSpots();
    if (!item) return fill(body, lead());
    const { name } = wearer() ?? {};
    fill(
      body,
      h('p', { class: 'quality-name' }, h('span', { class: 'quality-name-item', vars: { '--rarity': item.color }, text: itemTitle(item) }), name && [' ', h('span', { class: 'chip', text: t('Nosi {name}', { name }) })]),
      h('div', { class: 'quality-sides' }, sideNow(), sideNew()),
      (!pending || playing) && priceAndDraw(),
    );
  }

  // Over the bulbs: the left one takes an item or changes it, the right one
  // shows that something is to come.
  function drawSpots() {
    const busy = Boolean(pending || playing || settling);
    const item = itemById(chosen);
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

  // What he does and the rules of it, until an item is chosen.
  const lead = () => {
    const { floorStep: step, floorMost: most } = hermit.quality;
    return [
      h('p', { class: 'quality-lead', text: hermit.spaces.quality.description }),
      h('p', { class: 'chamber-hint', text: t('Losujesz tylko jakość, a wysoka trafia się rzadko. Im więcej razy losujesz ten sam przedmiot, tym wyższy jest najgorszy możliwy wynik: za każdym razem o {step}%, aż do {most}%. Rośnie też cena.', { step, most }) }),
      h('p', { class: 'chamber-hint', text: t('Jeśli wypadnie gorsza, zostawisz tę, którą masz.') }),
    ];
  };

  // One side: its quality large, the bar of it, and the item's main number so
  // (its Moc in the simplified mode). `range`: from the worst a draw can give to
  // the best, in its place before one; `mark`: where the other one stands.
  function side({ label, percent, range = null, mark = null, line, better = false, action = null, change = null }) {
    return h(
      'div',
      { class: `quality-side${better ? ' quality-side--better' : ''}` },
      h('p', { class: 'quality-side-label', text: label }),
      h('p', { class: `quality-percent${range ? ' quality-percent--range' : ''}` }, range ?? `${percent}%`, change !== null && h('span', { class: `verdict verdict--${change > 0 ? 'better' : 'worse'}`, role: 'img', 'aria-label': change > 0 ? t('lepsza') : t('gorsza') })),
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
    if (!pending) return side({ label: t('Nowa'), percent: offer().floor, range: `${offer().floor}–100%`, line: bestLine(offer().best) });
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

  // While a draw is played, what it was paid with.
  function priceAndDraw() {
    const { gold, timePoints, now } = playing?.paid ?? offer();
    const short = { gold: !playing && state.character.gold < gold, time: !playing && (state.character.timePoints ?? 0) < timePoints };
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

  // On a small phone the page scrolls to what is played, unless the player has
  // left it meanwhile.
  const intoSight = (...parts) => (element.isConnected ? glideIntoSight(...parts) : null);

  // The draw: paid and made by the server at once, then told by the scene.
  const drawAnew = (button) =>
    withButton(button, async () => {
      const item = itemById(chosen);
      const paid = offer();
      await ask({ service: 'quality', ...(paid.companionId ? { companionId: paid.companionId, slot: paid.slot } : { itemId: paid.id }) });
      settle();
      const { old, fresh } = pending;
      const better = fresh.percent > old.percent;
      playing = { percent: 0, paid };
      draw();
      // The scene with the two sides first, and the choice at the end.
      await intoSight(glass.element, { then: body.querySelector('.quality-sides') });
      if (element.isConnected) playSound('system');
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
      if (better && element.isConnected) playSound('collect');
      settle();
      draw();
      await intoSight(body.querySelector('.quality-sides'));
    });

  // The quality the player keeps: the item has it, and may go on to be drawn.
  const keep = (button, fresh) =>
    withButton(button, async () => {
      settling = true;
      body.querySelectorAll('.quality-keep').forEach((one) => (one.disabled = true));
      try {
        await ask({ service: 'quality-keep', fresh });
        await Promise.all([glass.keep(fresh), load()]);
      } finally {
        settling = false;
        settle();
        draw();
      }
    });

  // The items to pick from, in the order of the Osada's services: those worn,
  // those each companion wears, then the bag's in its own order and what hangs
  // on the Zbrojownia's racks; each with its quality under it, and those
  // without one dimmed.
  function pickSheet() {
    const has = new Map(hermit.quality.items.map((one) => [one.id, one]));
    const tile = (item) => {
      const one = has.get(item.id);
      return h(
        'li',
        { class: `quality-pick${one ? '' : ' chamber-bag-off'}` },
        bagItemTile(item, { onClick: () => (one ? pick(item.id) : toast(item.classLevel ? t('Ten przedmiot powstał według starszych zasad i nie ma jakości.') : t('Przedmioty Rangi I nie mają jakości.'))) }),
        h('span', { class: 'quality-pick-percent', text: one ? `${one.now.percent}%` : '–' }),
      );
    };
    const pick = (id) => {
      chosen = id;
      closeSheet();
      scene();
      draw();
    };
    const part = (name, items) => items.length > 0 && [h('p', { class: 'field-label', text: name }), h('ul', { class: 'bag-grid quality-picks' }, items.map(tile))];
    const bag = bagItems();
    const grid = h('ul', { class: 'bag-grid quality-picks' });
    const sorter = sortPlace('items', bag.length, () => fill(grid, sortedTiles('items', bag, tile)));
    openSheet(
      h(
        'section',
        { class: 'bag bag--pack ornate chamber-bag', 'aria-labelledby': 'quality-pick-title' },
        h('div', { class: 'bag-head' }, h('h2', { class: 'section-title', id: 'quality-pick-title', text: t('Wybierz przedmiot') })),
        h('p', { class: 'bag-note', text: t('Liczba pod przedmiotem to jego jakość.') }),
        part(t('Założone'), wornItems()),
        companions.map((companion) => part(t('Nosi {name}', { name: companion.name }), wearOf(companion))),
        h('p', { class: 'field-label', text: t('Plecak') }),
        bag.length === 0 ? h('p', { class: 'muted', text: t('Plecak jest pusty. Łupy z wypraw trafiają tutaj.') }) : [sorter, grid],
        part(t('Na stojakach w Zbrojowni'), rackItems()),
      ),
      h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'button button--world', text: t('Zamknij'), onClick: closeSheet })),
    );
  }

  scene();
  draw();
  return {
    element,
    follow(next, again, hired) {
      [hermit, load, companions] = [next, again, hired];
      if (playing || settling) return;
      const was = pending?.id;
      settle();
      if (pending?.id !== was) scene();
      draw();
    },
  };
}
