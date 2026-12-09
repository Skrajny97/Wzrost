// The Znak dnia (1583; the engine's day-signs.js; DECISIONS.md, "Znak
// dnia"): over a land's places, the place under the day's sign with its
// omen and its bonus (signCard), and by that place's circle a chip and a
// glow (signChip, signedArea, screens/combat.js), from the signs the
// character's answer brings (state.daySigns) and their words in the content
// (data/day-signs.json), in the page's language. Past the Polish midnight
// the page shows none until the character's next answer brings the new
// day's.

import { omenSprite } from './art.js';
import { h } from './dom.js';
import { serverNow, state } from './state.js';

const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (whole, name) => (Object.hasOwn(vars, name) ? String(vars[name]) : whole));

// The land's sign today ({ areaId, omen }), or null: none in the game, or
// its day is over.
function signOf(landId) {
  const signs = state.daySigns;
  if (!signs || !state.content?.daySigns || !(serverNow() < signs.endsAt)) return null;
  return signs.lands?.[landId] ?? null;
}

// Whether the place `areaId` of the land `landId` is under the day's sign.
export const signedArea = (landId, areaId) => signOf(landId)?.areaId === areaId;

// The card over a land's places: the omen's picture, "Znak dnia: <place>",
// the omen's sentence and the bonus till midnight. Null without a sign.
export function signCard(region) {
  const sign = signOf(region.id);
  const words = state.content?.daySigns;
  const place = sign && region.areas.find((area) => area.id === sign.areaId);
  const omen = sign && words.omens.find((one) => one.id === sign.omen);
  if (!place || !omen) return null;
  return h(
    'div',
    { class: 'day-sign' },
    h('span', { class: 'day-sign-art', 'aria-hidden': 'true' }, omenSprite(omen.icon)),
    h(
      'span',
      { class: 'day-sign-text' },
      h('strong', { text: filled(words.texts.title, { place: place.name }) }),
      h('span', { text: `${omen.text} ${filled(words.texts.line, { bonus: words.bonusPercent })}` }),
    ),
  );
}

// The words of the place under the sign by its circle: "Znak dnia: +30%".
export function signChipText() {
  const words = state.content?.daySigns;
  return words ? filled(words.texts.chip, { bonus: words.bonusPercent }) : '';
}

// The chip under the name of the place under the sign, on the land's path.
export const signChip = () => h('span', { class: 'area-badge area-badge--sign', text: signChipText() });
