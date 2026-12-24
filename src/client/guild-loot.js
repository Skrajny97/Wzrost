// The parts that the Wyprawa Gildii's tab (guild-expedition.js) and the
// Brama Wypraw's week of bosses (guild-gate.js) share: a bar with its
// label, the day a chest opens until, and what an opened chest held as
// icons to tap, as in the Bestia's (also guild-chest-open.js).

import { itemSprite, timePointsArt } from './art.js';
import { materialIcon, materialSheet, materialTitle } from './craft-table.js';
import { cosmeticOf } from './cosmetics.js';
import { h, icon } from './dom.js';
import { formatNumber } from './format.js';
import { rewardGoodSlots } from './goods.js';
import { language, t } from './i18n.js';
import { SYSTEM_POINTS_ICON } from './icons.js';
import { itemSheet } from './screens/character.js';
import { state } from './state.js';
import { toast } from './ui.js';

// The last day a chest opens: the day before the midnight it waits until,
// as the page's language writes a day.
export const lastDay = (until) => new Intl.DateTimeFormat(language() === 'en' ? 'en-GB' : 'pl-PL', { day: 'numeric', month: 'numeric' }).format(new Date(until - 1));

// A bar of `value` of `max`, as the Próby's and the Bestia's, read aloud
// by `name` (else its label).
export function bar({ label, value, max, text, kind, className = '', name = label }) {
  const fillBar = h('div', { class: 'meter-fill' });
  fillBar.style.width = `${max > 0 ? Math.max(0, Math.min(1, value / max)) * 100 : 0}%`;
  return h(
    'div',
    { class: `meter meter--${kind} ${className}` },
    h('div', { class: 'meter-label' }, h('span', { text: label }), text && h('span', { class: 'meter-value', text })),
    h('div', { class: 'meter-track', role: 'progressbar', 'aria-label': name, 'aria-valuemin': 0, 'aria-valuemax': max, 'aria-valuenow': value }, fillBar),
  );
}

// A tap on the chest's item or material: its card as the bag has it now,
// or the item's as worn once put on; `gone` said when it is no longer there.
function openItem(id, gone) {
  const { bag, equipment } = state.character;
  const inBag = bag.find((one) => one.id === id);
  if (inBag) return itemSheet(inBag, { equipped: false });
  const worn = Object.values(equipment).find((one) => one?.id === id);
  if (worn) return itemSheet(worn, { equipped: true });
  toast(gone);
}

function openMaterial(key, gone) {
  const stack = state.character.crafting?.materials.find((one) => one.key === key);
  if (stack) materialSheet(stack);
  else toast(gone);
}

// Punkty Czasu or Punkty Systemu of a chest as one of its slots.
const pointsSlot = (name, count, art) =>
  h(
    'li',
    {},
    h('span', { class: 'slot slot--bag', role: 'img', title: name, 'aria-label': `${name}, ${formatNumber(count)}` }, art, h('span', { class: 'slot-level', text: formatNumber(count) })),
  );

// An ornament of the Mapa's great chests as small as a slot: the picture of a
// background, of a frame or of a mount on its card, a pet as it stands on the
// portrait, or an aura's five lights.
const SWATCHES = { background: 'cosmetics', frame: 'cosmetics', mountSkin: 'mounts' };
export function cosmeticSwatch({ id, kind }, className) {
  const pet = kind === 'pet' && cosmeticOf(id)?.pet?.portrait;
  return h(
    'span',
    { class: `${className} gmap-gift-art gmap-gift-art--${kind}`, 'aria-hidden': 'true', style: SWATCHES[kind] ? { backgroundImage: `url("/art/${SWATCHES[kind]}/${id}.png")` } : {} },
    kind === 'aura' && Array.from({ length: 5 }, () => h('i')),
    pet && h('i', { style: { width: `${pet.size}px`, height: `${pet.size}px`, backgroundImage: `url("/${pet.file}")` } }),
  );
}

// What a chest held, as the bag shows it, with the chest's counts; `more`:
// the items beside the first, of two chests opened at once (guild-map.js).
export function chestLoot({ item, more = [], materials, goods, timePoints = 0, systemPoints = 0 }, gone) {
  return h(
    'ul',
    { class: 'bag-grid guild-beast-loot' },
    [item, ...more].filter(Boolean).map((item) =>
      h(
        'li',
        {},
        h(
          'button',
          { type: 'button', class: 'slot slot--bag', vars: { '--rarity': item.color }, 'aria-label': `${item.name}, ${item.rarityName}`, onClick: () => openItem(item.id, gone) },
          itemSprite(item) ?? icon('sword', { size: 24 }),
        ),
      ),
    ),
    materials.map((material) =>
      h(
        'li',
        {},
        h(
          'button',
          {
            type: 'button',
            class: 'slot slot--bag',
            vars: { '--rarity': material.color },
            'aria-label': `${materialTitle(material)}, ${material.rarityName}, ${formatNumber(material.count)}`,
            onClick: () => openMaterial(material.key, gone),
          },
          materialIcon(material),
          h('span', { class: 'slot-level', text: formatNumber(material.count) }),
        ),
      ),
    ),
    rewardGoodSlots(goods),
    timePoints > 0 && pointsSlot(t('Punkty Czasu'), timePoints, timePointsArt(32)),
    systemPoints > 0 && pointsSlot(t('Punkty Systemu'), systemPoints, icon(SYSTEM_POINTS_ICON, { size: 28, className: 'guild-chest-system' })),
  );
}
