// What the screens of the professions share with the queue of orders
// (screens/professions.js, screens/work-queue.js): the addresses of the
// professions, the pictures of what they gather and make, the last choices
// kept on this device, and the sliders of a work's time and count.

import { cropSprite, dishSprite, fishSprite, herbSprite, itemSprite, mineralSprite, potionSprite, resourceArt } from './art.js';
import { chestUse, haveText } from './chest-goods.js';
import { materialIcon } from './craft-table.js';
import { h, icon } from './dom.js';
import { formatMinutes, formatNumber } from './format.js';
import { t } from './i18n.js';

export const PROFESSIONS_HOME = '#/profesje';
export const HASHES = {
  herbalism: `${PROFESSIONS_HOME}/zielarstwo`,
  alchemy: `${PROFESSIONS_HOME}/alchemia`,
  crafting: `${PROFESSIONS_HOME}/rzemieslnictwo`,
  mining: `${PROFESSIONS_HOME}/gornictwo`,
  jewelcrafting: `${PROFESSIONS_HOME}/jubilerstwo`,
  fishing: `${PROFESSIONS_HOME}/rybolowstwo`,
  farming: `${PROFESSIONS_HOME}/rolnictwo`,
  cooking: `${PROFESSIONS_HOME}/gotowanie`,
};

// The last choice of each form, by its key in the browser's storage.
export const HERB_CHOICE = 'wzrost.herb-choice';
export const WORKER_CHOICE = 'wzrost.worker-choice';
export const BREW_CHOICE = 'wzrost.brew-choice';
export const CRAFT_CHOICE = 'wzrost.craft-choice';
export const MINE_CHOICE = 'wzrost.mine-choice';
export const JEWEL_CHOICE = 'wzrost.jewel-choice';
export const FISH_CHOICE = 'wzrost.fish-choice';
export const FARM_CHOICE = 'wzrost.farm-choice';
export const COOK_CHOICE = 'wzrost.cook-choice';
export const SET_CHOICE = 'wzrost.set-choice';
export function loadChoice(key) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? {};
  } catch {
    return {};
  }
}

export function saveChoice(key, choice) {
  try {
    localStorage.setItem(key, JSON.stringify(choice));
  } catch {
    // Without storage the page simply forgets the last choice.
  }
}

export const herbIcon = (id) => herbSprite(id) ?? icon('leaf', { size: 24 });
export const potionIcon = (id) => potionSprite(id) ?? icon('flask', { size: 24 });
export const patternIcon = (id) => itemSprite({ base: id }) ?? icon('hammer', { size: 24 });
export const mineralIcon = (id) => mineralSprite(id) ?? icon('ore', { size: 24 });
export const fishIcon = (id) => fishSprite(id) ?? icon('fish', { size: 24 });
export const cropIcon = (id) => cropSprite(id) ?? icon('sprout', { size: 24 });
export const dishIcon = (id) => dishSprite(id) ?? icon('pot', { size: 24 });
export const jewelIcon = (id) => itemSprite({ base: id }) ?? icon('ring', { size: 24 });
// An ingredient's picture by its group: a herb, a fish, a crop or a part.
export const supplyIcon = (one) => (one.group === 'herb' ? herbIcon(one.id) : one.group === 'fish' ? fishIcon(one.id) : one.group === 'crop' ? cropIcon(one.id) : materialIcon(one.id, 24));

// The same for all that a work takes: also a gem or an ore and the camp's
// resources, as `group` says; an ingredient without one is a herb.
export const goodIcon = (one) => (one.group === 'resource' ? resourceArt(one.id, 24) : one.group === 'mineral' ? mineralIcon(one.id) : supplyIcon({ ...one, group: one.group ?? 'herb' }));

// What a work takes, as small pictures with numbers (a player's words of
// 22.12.2026, through the author: „pokazuje na ile czego starczy, a powinno
// ile czego się ma i też wcześniej pokazywało ile czego się zużyje”). A good:
// { id, group, name, need (one piece's), have, chest (the Skrzynia Konta's
// among them) }.
const ofHave = (need, have) => [h('b', { text: formatNumber(need) }), ` ${t('z {max}', { max: formatNumber(have) })}`];
const lackText = (one) => t('masz {have}, potrzeba {need}', { have: formatNumber(one.have), need: formatNumber(one.need) });
// One piece's goods in a line of a list: „2 z 84”, in the warning's colour
// where the character has too few.
export const goodChips = (goods) =>
  h(
    'span',
    { class: 'wq-chips' },
    goods.map((one) =>
      h('span', { class: `wq-chip${one.have < one.need ? ' wq-chip--short' : ''}`, title: one.name, role: 'img', 'aria-label': `${one.name}: ${lackText(one)}` }, goodIcon(one), h('span', { 'aria-hidden': 'true' }, ofHave(one.need, one.have))),
    ),
  );
// Goods side by side under `title`: each cell a picture, a name, a number
// (`value`) and a few words under it (`notes`).
export const goodCells = (title, cells) => [
  h('p', { class: 'wq-goods-title', text: title }),
  h(
    'ul',
    { class: 'wq-goods', 'aria-label': title },
    cells.map(({ art, name, value, notes = [], short = false }) =>
      h(
        'li',
        { class: `wq-good-cell${short ? ' wq-good-cell--short' : ''}` },
        h('span', { class: 'wq-good-art', 'aria-hidden': 'true' }, art),
        h('span', { class: 'wq-good-words' }, h('strong', { text: name }), h('span', { class: 'wq-good-count' }, value), notes.filter(Boolean).map((text) => h('small', { text }))),
      ),
    ),
  ),
];
export const inChestText = (one) => one.chest > 0 && t('w Skrzyni Konta: {count}', { count: formatNumber(one.chest) });
// Of a good a work brings, how many there are already, the Skrzynia Konta's
// among them (withKept in chest-goods.js): „masz 254, w tym 250 ze Skrzyni
// Konta”; and in a small tile the same in two lines.
export const keptText = (one) => t('masz {count}', { count: haveText(one.count ?? 0, one.chest) });
export const keptLines = (one) => [t('masz {count}', { count: formatNumber(one.count ?? 0) }), inChestText(one)].filter(Boolean);
// What an order of `count` pieces uses up of what the character has:
// „48 z 84”, one piece's share under it.
export const usedCells = (goods, count) =>
  goodCells(
    t('Zużyjesz'),
    goods.map((one) => ({ art: goodIcon(one), name: one.name, value: ofHave(one.need * count, one.have), notes: [t('po {count} na sztukę', { count: formatNumber(one.need) }), inChestText(one)] })),
  );
// One piece's goods when some are too few for it.
export const lackCells = (goods) =>
  goodCells(
    t('Na jedną sztukę'),
    goods.map((one) => ({ art: goodIcon(one), name: one.name, value: one.have < one.need ? lackText(one) : ofHave(one.need, one.have), notes: [inChestText(one)], short: one.have < one.need })),
  );

// What one piece of a work takes and how many the character has, with the
// Skrzynia Konta's among them (chest-goods.js).
export const heldBoth = (one) => t('{count} × {name} (masz {have})', { count: one.need, name: one.name, have: haveText(one.have, one.chest) });
// Sentences in one line, those there are.
export const inLine = (...parts) => parts.filter(Boolean).join(' ');
// What a work of `count` pieces takes out of the chest, by its ingredients.
export const chestOf = (ingredients, count) => chestUse(ingredients.map((one) => ({ name: one.name, count: one.need * count, have: one.have, chest: one.chest })));


// The ingredients of `known` recipes, each once, in their order.
export const suppliesOf = (lists) => [...new Map(lists.flat().map((one) => [one.id, one])).values()];
export const percentText = (share) => `${formatNumber(Math.round(share * 100))}%`;

// A work of `count` potions or items of `each` minutes in whole minutes, as
// the server counts it (brewMinutes and orderMinutes in src/engine).
export const workMinutes = (count, each) => Math.ceil(Math.round(count * each * 1000) / 1000);

// A slider of `allowed` minutes with buttons for one step at a time, as
// for explorations, starting at `start` (an index), for a work's time;
// `onSet(minutes)` follows every move and `onChange` the end of one.
export function minutesPicker(allowed, start, title, onSet, onChange) {
  let index = start;
  const value = h('output', { class: 'duration-value', 'aria-live': 'off' });
  const slider = h('input', {
    type: 'range',
    class: 'duration-slider',
    min: 0,
    max: allowed.length - 1,
    step: 1,
    value: index,
    'aria-label': title,
    onInput: () => set(Number(slider.value)),
    onChange: () => onChange(),
  });
  const stepButton = (sign, label) =>
    h('button', {
      type: 'button',
      class: 'button button--world duration-step',
      'aria-label': label,
      text: sign < 0 ? '−' : '+',
      onClick: () => {
        set(index + sign);
        onChange();
      },
    });
  const less = stepButton(-1, t('Krócej'));
  const more = stepButton(1, t('Dłużej'));
  function set(next) {
    index = Math.min(allowed.length - 1, Math.max(0, next));
    const minutes = allowed[index];
    slider.value = String(index);
    slider.setAttribute('aria-valuetext', formatMinutes(minutes));
    slider.style.setProperty('--fill', `${(index / Math.max(1, allowed.length - 1)) * 100}%`);
    value.textContent = formatMinutes(minutes);
    less.disabled = index === 0;
    more.disabled = index === allowed.length - 1;
    onSet(minutes);
  }
  const element = h(
    'div',
    { class: 'duration-picker' },
    h('p', { class: 'duration-head' }, h('span', { class: 'duration-title' }, title), value),
    h('div', { class: 'duration-row' }, less, slider, more),
    h('p', { class: 'duration-scale', 'aria-hidden': 'true' }, h('span', { text: formatMinutes(allowed[0]) }), h('span', { text: formatMinutes(allowed.at(-1)) })),
  );
  return { element, start: () => set(index) };
}

// A slider of a count from 1 to `most` with buttons for one at a time,
// starting at `count`: `label(count)` says it ("18 potraw"), `onSet(count)`
// follows every move and `onChange` the end of one. As minutesPicker.
export function amountPicker(most, count, title, label, onSet, onChange = () => {}) {
  let shown = count;
  const value = h('output', { class: 'duration-value', 'aria-live': 'off' });
  const slider = h('input', { type: 'range', class: 'duration-slider', min: 1, max: most, step: 1, value: shown, 'aria-label': title, onInput: () => set(Number(slider.value)), onChange: () => onChange() });
  const stepButton = (sign, words) =>
    h('button', {
      type: 'button',
      class: 'button button--world duration-step',
      'aria-label': words,
      text: sign < 0 ? '−' : '+',
      onClick: () => {
        set(shown + sign);
        onChange();
      },
    });
  const less = stepButton(-1, t('Mniej'));
  const more = stepButton(1, t('Więcej'));
  function set(next) {
    shown = Math.min(most, Math.max(1, next));
    const words = label(shown);
    slider.value = String(shown);
    slider.setAttribute('aria-valuetext', words);
    slider.style.setProperty('--fill', `${most > 1 ? ((shown - 1) / (most - 1)) * 100 : 100}%`);
    value.textContent = words;
    less.disabled = shown === 1;
    more.disabled = shown === most;
    onSet(shown);
  }
  const element = h(
    'div',
    { class: 'duration-picker' },
    h('p', { class: 'duration-head' }, h('span', { class: 'duration-title' }, title), value),
    h('div', { class: 'duration-row' }, less, slider, more),
    h('p', { class: 'duration-scale', 'aria-hidden': 'true' }, h('span', { text: '1' }), h('span', { text: formatNumber(most) })),
  );
  return { element, start: () => set(shown) };
}
