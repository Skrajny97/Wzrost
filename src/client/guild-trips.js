// What the Brama Wypraw's two pages share: the Mapa's (guild-map.js) and that
// of its teams (guild-teams.js). The face of one who goes and its chair, a trip
// played back and a chest opened. Their words come with the server's answer.

import { createArena } from './arena.js';
import { companionFace, companionSmallFace, formShown, portraitFace } from './art.js';
import { checkGuildTodo } from './chat-news.js';
import { fill, h, icon } from './dom.js';
import { chestSpot, openGuildChest } from './guild-chest-open.js';
import { call } from './state.js';
import { openSheet, toast } from './ui.js';

export const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ''));

// The face of one of a five.
const face = (one, big) => {
  const { role, classId, appearance, skin, form, outfit } = one;
  if (role === 'companion') return (big ? companionFace : companionSmallFace)(classId, appearance, form);
  return portraitFace(classId, appearance, { skin, evolution: formShown(one), outfit });
};
// In a round icon; `free`, the sign of a seat nobody has.
export const roundFace = (one, { big = false, free = 'plus' } = {}) =>
  h('span', { class: `gmap-face${big ? ' gmap-face--big' : ''}${one ? '' : ' gmap-face--free'}${one?.own ? ' gmap-face--own' : ''}` }, one ? (face(one, big) ?? icon('person', { size: 20 })) : icon(free, { size: big ? 20 : 12 }));

// One of them with its name, and its class level under it; an echo and a
// companion are said to be one.
export function chair(one, texts) {
  const about = one && (one.role === 'companion' ? texts.companion : one.role === 'echo' ? `${one.level} · ${texts.echo}` : String(one.level));
  return h('li', { class: `gmap-chair${one ? '' : ' gmap-chair--free'}` }, roundFace(one, { big: true }), h('span', { class: 'gmap-chair-name', text: one?.name ?? texts.free }), about && h('span', { class: 'gmap-chair-level', text: about }));
}

// A trip that is home, its fights one after another. `name`: of its place;
// `line`: what they did there; `board`: the land's (arena.js).
export async function tripSheet(id, { texts, name, line = null, board = null }) {
  const trip = await call('GET', `/api/guild/map/trip?five=${id}`).catch((error) => void toast(error.message));
  if (!trip) return;
  const stage = h('div', { class: 'gmap-fight' });
  let arena = null;
  let on = 0;
  const count = trip.fights.length;
  const tabs = h('div', { class: `segmented${count === 3 ? ' segmented--three' : count > 3 ? ' segmented--four' : ''} gmap-fights` });
  function play(index) {
    on = index;
    arena?.stop();
    const fight = trip.fights[index];
    arena = createArena(fight, { autoplay: index === 0 ? 'visible' : 'now', board });
    // A pack that stands all in one field takes the whole row, three
    // beside each other, instead of one column down the sheet.
    for (const [side, units] of [['enemy', fight.enemies], ['ally', fight.allies]]) {
      const alone = new Set(units.map((unit) => unit.position)).size === 1 && !fight.events.some((event) => event.kind === 'summon');
      arena.element.querySelector(`.arena-row--${side}`).classList.toggle('gmap-pack', alone);
    }
    fill(stage, arena.element);
    fill(tabs, trip.fights.map((fight, at) => h('button', { type: 'button', class: 'segmented-option', 'aria-pressed': String(at === on), text: fight.kind === 'guard' ? texts.guardFight : filled(texts.fight, { number: at + 1 }), onClick: () => play(at) })));
  }
  play(0);
  openSheet(
    h('h2', { class: 'sheet-title', text: filled(trip.won ? texts.won : texts.lost, { place: name }) }),
    line && h('p', { class: 'gmap-sheet-line', text: line }),
    h('ul', { class: 'gmap-chairs' }, trip.crew.map((one) => chair(one, texts))),
    count > 1 && tabs,
    stage,
  ).addEventListener('close', () => arena?.stop(), { once: true });
}

// Whose chest it is, in a line: the great one's name, or the place's.
export const chestLine = (chest, texts) => (chest.reward ? texts.chests.reward : chest.great ? chest.name : filled(chest.second ? texts.chestTwo : texts.chestFrom, { place: chest.name }));

// A chest opened from the button `from`: `show` gets the page's new answer,
// then the chest stands open over it.
export async function claimChest(chest, from, { show }) {
  const spot = chestSpot(from);
  const answer = await call('POST', '/api/guild/map/claim', chest.great ? { week: chest.week } : { five: chest.five });
  checkGuildTodo({ now: true });
  show(answer);
  const { chest: held, character, texts } = answer;
  // The item of a round number has its place on that number's card.
  const own = held.items.filter((one) => one.id !== held.round?.item);
  openGuildChest({
    line: chestLine(chest, texts),
    held: { ...held, item: own[0] ?? null, more: own.slice(1), goods: [] },
    character,
    chest: chest.great || chest.reward ? 'week' : 'day',
    from: spot,
    words: texts.opening,
  });
}
