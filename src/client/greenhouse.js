// The Szklarnia's screen (426 A), as it looks since 0.8.117: its inside with two beds,
// where the herbs come up out of the soil as the store fills, under it what each
// bed holds with „Zbierz”, and the herbs to grow, each with how many a day it brings
// (the author, 31.12.2026: „Szklarnia wygląda nieintuicyjnie i jest mało graficznie
// zrobiona, takie to puste sie wydaje”).

import { bedPlant, herbSprite } from './art.js';
import { growBar, h, icon } from './dom.js';
import { formatCountdown, formatNumber } from './format.js';
import { chooseHerb, collectHerbs } from './fortress.js';
import { t } from './i18n.js';
import { BEDS, plantStages } from './inside-plan.js';
import { insideScene, insideView } from './inside-scene.js';
import { pictureFrom } from './pixel-scene.js';
import { state } from './state.js';
import { withButton } from './ui.js';

const DAY = 24 * 3600000;
const tapped = (action) => (event) => withButton(event.currentTarget, action);

// The plants of a bed as they stand in the drawing, each by how far it is (plantStages).
function plants(bed, { herb, stages }) {
  const pictures = [null, ...['sprout', 'seedling', herb].map((id) => pictureFrom(bedPlant(id)))];
  return BEDS[bed].flatMap(({ line, middle }, at) => (stages[at] ? [pictures[stages[at]].then((one) => [one, middle - one.naturalWidth / 2, line - one.naturalHeight])] : []));
}

let scene = null;
const sceneOf = () =>
  (scene ??= insideScene({
    kind: 'greenhouse-inside',
    label: t('Wnętrze Szklarni'),
    src: '/art/places/greenhouse-inside.png',
    pieces: (says) => {
      const beds = says ? JSON.parse(says) : {};
      return ['second', 'first'].flatMap((bed) => (beds[bed] ? plants(bed, beds[bed]) : []));
    },
  }));

// As the server counts it (greenhouseStore): a day's growth and the herb still
// growing at most.
const grownAt = (store, now) => Math.min(store.limit, ((now - store.since) / DAY) * store.perDay);

// The bed the herbs under it are for, with the oak's second one.
let picked = 'first';

/** The Szklarnia's screen: `greenhouse` as the server tells it; `ticks` get its updates; `redraw()` draws the screen again. */
export function greenhouseSection(greenhouse, ticks, redraw) {
  const { current, second } = greenhouse;
  const beds = { first: current, ...(second && { second: second.current }) };
  if (!second) picked = 'first';
  const inside = sceneOf();
  ticks.push((now) => inside.draw(JSON.stringify(Object.fromEntries(Object.entries(beds).filter(([, store]) => store).map(([bed, store]) => [bed, { herb: store.herb, stages: plantStages(bed, Math.min(1, grownAt(store, now) / store.capacity)) }])))));
  return [
    insideView(inside, h('section', { class: 'card fortress-part greenhouse-stores', 'aria-label': t('Grządki') }, Object.keys(beds).map((bed) => bedRow(bed, beds[bed], greenhouse, ticks)), !second && lockedRow())),
    herbsPart(greenhouse, beds, redraw),
  ];
}

// The rear bed before the oak's privilege: what plants it, as the drawing shows it bare.
const lockedRow = () =>
  h(
    'div',
    { class: 'greenhouse-store greenhouse-store--empty' },
    h('span', { class: 'greenhouse-store-art' }, icon('lock', { size: 24 })),
    h('div', { class: 'greenhouse-store-body' }, h('strong', { text: t('Tylna grządka') }), h('p', { class: 'store-hint', text: t('Obsadzisz ją z przywilejem „Drugie zioło” w Dębie Bractw.') })),
  );

// What one bed holds: its herb, how much of a day's growth stands there with the bar
// and the time to a full one, and „Zbierz”; with the Zbieracz Systemu his words.
function bedRow(bed, store, { second }, ticks) {
  const collector = state.character?.camp.collector?.owned ? state.character.camp.collector : null;
  if (!store) {
    return h(
      'div',
      { class: 'greenhouse-store greenhouse-store--empty' },
      h('span', { class: 'greenhouse-store-art' }, icon('sprout', { size: 28 })),
      h('div', { class: 'greenhouse-store-body' }, h('strong', { text: t('Pusta grządka') }), h('p', { class: 'store-hint', text: t('Wybierz niżej, co ma na niej rosnąć.') })),
    );
  }
  const amount = h('strong', { class: 'greenhouse-store-amount' });
  const fill = h('div', { class: 'bar-fill bar-fill--gold' });
  const hint = h('p', { class: 'store-hint' });
  let collecting = false; // the tick must not enable the button mid-request
  const collect = h('button', {
    type: 'button',
    class: 'button button--world greenhouse-collect',
    text: t('Zbierz'),
    onClick: tapped(async () => {
      collecting = true;
      try {
        await collectHerbs(bed === 'second' ? { second: true } : undefined);
      } finally {
        collecting = false;
      }
    }),
  });
  ticks.push((now) => {
    const grown = grownAt(store, now);
    const held = Math.floor(grown + 1e-9);
    amount.textContent = `${formatNumber(held)} / ${formatNumber(store.capacity)}`;
    growBar(fill, grown / store.capacity);
    const fullAt = store.since + (store.limit / store.perDay) * DAY;
    if (!collector) hint.textContent = held >= store.capacity ? t('Grządka pełna. Zbierz, a zioła urosną od nowa.') : t('Pełna za {time}.', { time: formatCountdown(fullAt - now) });
    collect.disabled = collecting || held < 1;
  });
  if (collector) hint.textContent = collector.texts.herbHint;
  return h(
    'div',
    { class: 'greenhouse-store' },
    h('span', { class: 'greenhouse-store-art' }, herbSprite(store.herb) ?? icon('leaf', { size: 28 })),
    h(
      'div',
      { class: 'greenhouse-store-body' },
      h('p', { class: 'greenhouse-store-head' }, h('span', { text: store.name }), amount),
      h('div', { class: 'bar' }, fill),
      hint,
    ),
    !collector && collect,
  );
}

// A herb that cannot be chosen now, dimmed, and why.
const restingTile = (herb, why) =>
  h(
    'div',
    { class: 'herb-tile herb-tile--resting' },
    h('span', { class: 'herb-tile-art' }, herbSprite(herb.id) ?? icon('leaf', { size: 32 })),
    h('span', { class: 'herb-tile-name', text: herb.name }),
    h('span', { class: 'herb-tile-note', text: why }),
  );

// The herbs to grow, each on its tile with how many a day it brings; the next ones of
// Zielarstwo behind them with the level they open at. With the oak's second bed two
// buttons over them say which one they are for.
function herbsPart(greenhouse, beds, redraw) {
  const { herbs, coming = [], second } = greenhouse;
  const grows = beds[picked]?.herb;
  const other = beds[picked === 'first' ? 'second' : 'first']?.herb;
  const slower = picked === 'second' ? second.slower : 1;
  const tile = (herb) => {
    const chosen = herb.id === grows;
    // The one of the other bed keeps its place in the list, without a tap.
    if (herb.id === other) return restingTile(herb, t('na drugiej grządce'));
    return h(
      'button',
      {
        type: 'button',
        class: `herb-tile${chosen ? ' herb-tile--chosen' : ''}`,
        'aria-pressed': String(chosen),
        onClick: tapped(() => (chosen ? null : chooseHerb(herb, beds[picked], picked === 'second' ? { second: true } : {}))),
      },
      h('span', { class: 'herb-tile-art' }, herbSprite(herb.id) ?? icon('leaf', { size: 32 })),
      h('span', { class: 'herb-tile-name', text: herb.name }),
      h('span', { class: 'herb-tile-note', text: chosen ? t('rośnie') : t('{count} na dobę', { count: formatNumber(Math.floor((herb.perDay ?? 0) / slower)) }) }),
    );
  };
  const next = coming.slice(0, 3);
  return h(
    'section',
    { class: 'card fortress-part', 'aria-label': t('Co ma rosnąć?') },
    h('h2', { class: 'card-title', text: t('Co ma rosnąć?') }),
    second &&
      h(
        'div',
        { class: 'greenhouse-picks', role: 'group', 'aria-label': t('Która grządka') },
        [['first', t('Przednia grządka')], ['second', t('Tylna grządka')]].map(([bed, name]) =>
          h('button', { type: 'button', class: 'button button--world button--small', 'aria-pressed': String(bed === picked), onClick: () => { picked = bed; redraw(); } }, name),
        ),
      ),
    picked === 'second' && h('p', { class: 'muted', text: t('Na tylnej grządce zioła rosną {count} razy wolniej.', { count: second.slower }) }),
    h('div', { class: 'herb-tiles' }, herbs.map(tile)),
    next.length > 0 && h('h3', { class: 'herb-tiles-title', text: t('Następne zioła') }),
    next.length > 0 &&
      h(
        'div',
        { class: 'herb-tiles' },
        next.map((herb) => restingTile(herb, t('Zielarstwo {level}', { level: herb.level }))),
      ),
  );
}
