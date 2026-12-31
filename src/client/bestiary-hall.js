// The Sala Bestiariusza's screen (the Sala trofeów, 422 A), as it looks since 0.8.117:
// the hall itself, what it gives against a family of creatures known in full, and the
// seven families, each an engraving with how much of it the character knows (the author,
// 31.12.2026: „To samo Sala Bestiariusza nie wyszczególnia niczego itp.”).

import { monsterSprite, squareArt } from './art.js';
import { growBar, h, icon } from './dom.js';
import { countOf, formatDecimal, formatNumber } from './format.js';
import { t } from './i18n.js';
import { familyLands } from './inside-plan.js';
import { insideScene, insideView } from './inside-scene.js';
import { state } from './state.js';
import { foldPart, openSheet } from './ui.js';

let scene = null;
const sceneOf = () => (scene ??= insideScene({ kind: 'bestiary-hall', label: t('Wnętrze Sali Bestiariusza'), src: '/art/places/bestiary-hall.png' }));
const percent = (share) => `${formatDecimal(share * 100)}%`;

/** The hall's screen: `hall` as the server tells it (its bonus and families); `ticks` get its updates. */
export function hallSection({ bonus, families }, ticks) {
  const inside = sceneOf();
  ticks.push(() => inside.draw());
  const held = families.filter((family) => family.held);
  // The family that lacks the fewest creatures is the next to come.
  const next = families.filter((family) => !family.held).sort((a, b) => a.all - a.met - (b.all - b.met))[0];
  return [
    insideView(
      inside,
      h(
        'section',
        { class: 'card hall-bonus', 'aria-label': t('Premia sali') },
        h('strong', { class: 'hall-bonus-value', text: `+${percent(bonus)}` }),
        h(
          'div',
          {},
          h('p', { text: t('obrażeń przeciw rodzinie stworów, którą znasz w całości. Za część rodziny premia jest mniejsza.') }),
          h('p', {
            class: 'muted',
            text: next
              ? t('Poznane rodziny: {held} z {all}. Najbliżej: {name}, brakuje {count}.', {
                  held: held.length,
                  all: families.length,
                  name: next.name,
                  count: countOf(next.all - next.met, 'stwora', 'stworów', 'stworów'),
                })
              : t('Znasz już wszystkie rodziny stworów.'),
          }),
        ),
      ),
    ),
    h('div', { class: 'family-doors' }, families.map((family) => familyDoor(family, bonus))),
  ];
}

function familyDoor(family, bonus) {
  const fill = h('span', { class: `family-door-fill${family.held ? ' family-door-fill--held' : ''}` });
  growBar(fill, family.held ? 1 : family.met / family.all);
  return h(
    'button',
    { type: 'button', class: `family-door${family.held ? ' family-door--held' : ''}`, 'data-family': family.id, onClick: () => openFamily(family, bonus) },
    h('span', { class: 'family-door-scene' }, h('img', { src: squareArt(`family-${family.id}`), alt: '', width: 126, height: 126, decoding: 'async', draggable: 'false' }), family.held && h('span', { class: 'family-door-seal' }, icon('check', { size: 16 }))),
    h('span', { class: 'family-door-name', text: family.name }),
    h('span', { class: 'family-door-bar' }, fill),
    h('span', { class: 'family-door-count', text: family.held ? t('+{percent} obrażeń', { percent: percent(bonus) }) : `${formatNumber(family.met)} / ${formatNumber(family.all)} · +${percent(bonus * family.share)}` }),
  );
}

// A family in its window: how much of it the character knows and what that gives, then
// its creatures land by land: those met by name, the others in shadow, so it shows
// where to look for them. The lands with one still to meet go first, the nearest of them
// open.
function openFamily(family, bonus) {
  const lands = familyLands(family.id, state.content.regions, state.character.met ?? []);
  const lacks = ({ list }) => list.some((one) => !one.met);
  const inOrder = [...lands.filter(lacks), ...lands.filter((land) => !lacks(land))];
  const fill = h('div', { class: `bar-fill ${family.held ? 'bar-fill--gold' : 'bar-fill--system'}` });
  growBar(fill, family.held ? 1 : family.met / family.all);
  openSheet(
    h(
      'div',
      { class: 'family-head' },
      h('img', { src: squareArt(`family-${family.id}`), alt: '', width: 126, height: 126, decoding: 'async' }),
      h(
        'div',
        {},
        h('h2', { class: 'sheet-title', text: family.name }),
        h('p', { class: 'family-count' }, h('strong', { text: `${formatNumber(family.met)} / ${formatNumber(family.all)}` })),
        h('div', { class: 'bar' }, fill),
      ),
    ),
    h('p', {
      class: 'sheet-text',
      text: family.held
        ? t('Znasz całą tę rodzinę, więc zadajesz jej o {percent} większe obrażenia.', { percent: percent(bonus) })
        : t('Zadajesz im teraz o {now} większe obrażenia, a gdy poznasz wszystkie, będzie to {percent}. Stwora poznajesz, gdy stoczysz z nim walkę.', { now: percent(bonus * family.share), percent: percent(bonus) }),
    }),
    inOrder.map((one, at) => {
      const met = one.list.filter((creature) => creature.met).length;
      return foldPart(
        { key: `family-${family.id}-${one.land}`, title: one.land, line: t('Poznane: {met} z {all}', { met, all: one.list.length }), open: at === 0, className: 'family-land' },
        h('ul', { class: 'family-creatures' }, one.list.map((creature) => h('li', { class: `family-creature${creature.met ? '' : ' family-creature--unknown'}` }, h('span', { class: 'family-creature-art' }, monsterSprite(creature.id) ?? icon('beast', { size: 32 })), h('span', { text: creature.met ? creature.name : '???' })))),
      );
    }),
  );
}
