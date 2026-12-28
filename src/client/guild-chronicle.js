// The Kronika of the guild (#/gildia/chronicle), a part of the Sala Narad (src/server/
// guild-chronicle.js; DECISIONS.md, „Kronika w Sali Narad”): what the System writes of
// the guild's big moments, the newest first, by days, each line with a picture of what
// it tells of. The lines were a part of the guild's chat before (a player, 28.12.2026:
// „usunąć lub przenieść te informacje systemowe w inne miejsce”). Nothing here lights a
// dot or asks for news by itself: the lines are read as the page opens, and the older
// ones on a button.

import { conquestPiece, godFace, iconArt, mapPlacePiece, monsterSprite, technologySprite } from './art.js';
import { fill, h, icon } from './dom.js';
import { timeFormat, weekdayFormat } from './format.js';
import { t } from './i18n.js';
import { sharp } from './sharp.js';
import { call, serverNow } from './state.js';
import { act, held, loading } from './threads.js';

// The picture of a line (chroniclePicture on the server), 48 of its own pixels wide, or
// an icon of 32; a scroll for a line of nothing the game has a picture of.
const PICTURES = {
  monster: (id) => monsterSprite(id),
  technology: (id) => technologySprite(id),
  god: (id) => godFace(id),
  place: (kind) => mapPlacePiece(kind),
  map: (art, { at }) => conquestPiece(art, at),
  icon: (id) => iconArt(id, 32, 'scroll'),
};
function pictureOf(picture) {
  const kind = Object.keys(PICTURES).find((one) => picture?.[one]);
  return h('span', { class: `chronicle-picture${kind === 'icon' ? ' chronicle-picture--icon' : ''}`, 'aria-hidden': 'true' }, (kind && sharp(PICTURES[kind](picture[kind], picture))) ?? icon('scroll', { size: 24 }));
}

// „Dziś”, „Wczoraj” or „Sobota, 26 grudnia”, by the player's clock.
const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);
const dayStart = (ms) => new Date(ms).setHours(0, 0, 0, 0);
function dayName(ms) {
  const days = Math.round((dayStart(serverNow()) - dayStart(ms)) / 86400000);
  return days < 1 ? t('Dziś') : days === 1 ? t('Wczoraj') : capital(weekdayFormat.format(new Date(ms)));
}
// The lines, the newest first, a day after a day.
function byDays(lines) {
  const days = [];
  for (const line of lines) {
    const start = dayStart(line.at);
    if (days.at(-1)?.start !== start) days.push({ start, lines: [] });
    days.at(-1).lines.push(line);
  }
  return days;
}

// „Kopalnia II” keeps its number beside it.
const numbered = (text) => text.replace(/ (?=[IVX]+(?:\P{L}|$))/gu, '\u00a0');
const lineRow = ({ at, text, picture }) =>
  h(
    'li',
    { class: 'chronicle-line' },
    pictureOf(picture),
    h('p', { class: 'chronicle-text', text: numbered(held(text)) }),
    h('time', { class: 'chronicle-time', datetime: new Date(at).toISOString(), text: timeFormat.format(new Date(at)) }),
  );

export function mountGuildChronicle(container) {
  const days = h('div', { class: 'chronicle-days' }, loading());
  const after = h('div', { class: 'thread-after' });
  let lines = [];
  let gone = false;

  async function load(from = null) {
    const answer = await call('GET', `/api/guild/chronicle${from === null ? '' : `?before=${from}`}`);
    if (gone) return;
    lines = [...lines, ...answer.lines];
    fill(
      days,
      lines.length === 0
        ? h('p', { class: 'muted', text: held(t('Kronika jest jeszcze pusta. System zapisze w niej ważne chwile Twojej gildii.')) })
        : byDays(lines).map((day) => h('section', { class: 'chronicle-day' }, h('h2', { class: 'chronicle-day-name', text: dayName(day.start) }), h('ul', { class: 'card chronicle-lines' }, day.lines.map(lineRow)))),
    );
    fill(after, answer.next !== null && act(t('Pokaż starsze'), () => load(answer.next)));
  }

  fill(container, h('div', { class: 'guild-chronicle' }, h('p', { class: 'muted', text: held(t('System zapisuje tu ważne chwile Twojej gildii.')) }), days, after));
  load().catch((error) => {
    if (!gone) fill(days, h('p', { class: 'muted', role: 'status', text: held(error.message) }));
  });
  return {
    unmount() {
      gone = true;
    },
  };
}
