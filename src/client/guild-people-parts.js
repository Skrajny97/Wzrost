// What the guild's members (guild-people.js) and its ranks (guild-ranks.js) both draw: a
// member's face, the mark of a rank, a long name, a row of choices. The ranks' own are still
// the mock-up's (guild-people-fixture.js).

import { formShown, portraitFace } from './art.js';
import { h, icon } from './dom.js';
import { PEOPLE, RANKS, SEALS } from './guild-people-fixture.js';
import { sharp } from './sharp.js';
import { state } from './state.js';

// A picture of the game by its folder and name, sharp at the size it is shown at.
export const art = (path, size) => sharp(h('img', { class: 'sprite people-art', src: `/art/${path}.png`, alt: '', width: size, height: size, vars: { '--w': size, '--h': size }, decoding: 'async', draggable: 'false' }));
export const rankOf = (one) => RANKS.find(({ id }) => id === one.rank);
// A rank with something of its own to show: a seal or the crown.
export const ranked = (rank) => Boolean(rank.seal) || rank.id === 'leader';
export const holders = (rank) => PEOPLE.filter((one) => one.rank === rank.id);
// The seals come with the game's content where the guild has ranks of its own (GUILD_PEOPLE).
export const sealArt = (id, size = 40) => art((state.content?.guildPeople?.seals ?? SEALS).find((seal) => seal.id === id).art, size);
// In the outfit and the look of evolution it wears.
export const face = (one) => h('span', { class: 'people-face' }, portraitFace(one.classId, one.appearance, { skin: one.skin, evolution: formShown(one), outfit: one.outfit, span: 50 }));

// The mark of a rank: the leader's crown, a wax seal, or the small sign of a rank that
// has neither.
const SIGNS = { leader: 'crown', member: 'person', novice: 'sprout' };
export const rankMark = (rank, size) => (rank.seal ? h('span', { class: 'people-seal' }, sealArt(rank.seal, size)) : h('span', { class: `people-sign people-sign--${rank.id}` }, icon(SIGNS[rank.id] ?? 'person', { size: Math.round(size * 0.6) })));

// Where a name too long for the line under its portrait breaks: before a word it is made of
// („Wszechświęto|sławomir”), else after the vowel nearest to its middle.
const FIRST = 5;
export function breaking(name) {
  if (name.length <= 9) return name;
  const middle = name.length / 2;
  const word = name.slice(FIRST).search(/sław|mysł|gost|bor|mir|wit/i) + FIRST;
  // After a syllable: an „i” before another vowel only softens what is before it.
  const vowels = [...name.matchAll(/i?[aeouyąęó]|i/gi)].map((syllable) => syllable.index + syllable[0].length);
  const at = word >= FIRST ? word : (vowels.sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle))[0] ?? middle);
  return `${name.slice(0, at)}\u200b${name.slice(at)}`;
}

// Two or more choices in a row, the one shown pressed.
export const switcher = (options, chosen, label, onPick) =>
  h(
    'div',
    { class: `segmented${options.length === 3 ? ' segmented--three' : ''}`, role: 'group', 'aria-label': label },
    options.map(({ id, name }) => h('button', { type: 'button', class: 'segmented-option', 'aria-pressed': String(id === chosen), text: name, onClick: () => id !== chosen && onPick(id) })),
  );
