// MAKIETA (?makieta=ludzie): what the guild's members (guild-people.js) and its ranks
// (guild-ranks.js) both draw: a member's face, the mark of a rank, when somebody was
// last here, a row of choices.

import { formShown, portraitFace } from './art.js';
import { h, icon } from './dom.js';
import { NOW, PEOPLE, RANKS, SEALS } from './guild-people-fixture.js';
import { lastSeen } from './last-seen.js';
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

// A name too long for a line under its portrait breaks before the last word it is made of
// („Wszechświęto|sławomir”), else after the vowel nearest to its middle.
export function breaking(name) {
  if (name.length <= 12) return name;
  const middle = name.length / 2;
  const word = name.search(/(?<=.{5})(?:sław|mysł|gost|bor|mir|wit)/i);
  // After a syllable: an „i” before another vowel only softens what is before it.
  const vowels = [...name.matchAll(/i?[aeouyąęó]|i/gi)].map((syllable) => syllable.index + syllable[0].length);
  const at = word > 0 ? word : (vowels.sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle))[0] ?? middle);
  return `${name.slice(0, at)}\u200b${name.slice(at)}`;
}

const AGO = { now: () => 'teraz', minutes: (count) => `${count} min temu`, hours: (count) => `${count} godz. temu`, yesterday: () => 'wczoraj', days: (count) => `${count} dni temu` };
export function agoOf(one) {
  const { unit, count } = lastSeen(one.seen, NOW, one.online);
  return AGO[unit](count);
}
export const longAway = (one) => !one.online && NOW - one.seen > 4 * 86400000;
const dayText = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'long', timeZone: 'Europe/Warsaw' });
const hourText = new Intl.DateTimeFormat('pl-PL', { hour: 'numeric', minute: '2-digit', timeZone: 'Europe/Warsaw' });
export const dayOf = (ms) => dayText.format(new Date(ms));
// „17:52” today, „wczoraj”, else the day.
export function whenOf(ms) {
  const days = Math.round((Date.parse(new Date(NOW).toISOString().slice(0, 10)) - Date.parse(new Date(ms).toISOString().slice(0, 10))) / 86400000);
  return days < 1 ? hourText.format(new Date(ms)) : days === 1 ? 'wczoraj' : dayOf(ms);
}

// Two or more choices in a row, the one shown pressed.
export const switcher = (options, chosen, label, onPick) =>
  h(
    'div',
    { class: `segmented${options.length === 3 ? ' segmented--three' : ''}`, role: 'group', 'aria-label': label },
    options.map(({ id, name }) => h('button', { type: 'button', class: 'segmented-option', 'aria-pressed': String(id === chosen), text: name, onClick: () => id !== chosen && onPick(id) })),
  );
