// The Kronika of the Sala Narad on the page (src/client/guild-chronicle.js), on just
// enough of one (helpers/narrator-page.js): the lines by days, the newest first, with a
// picture and the hour of each, and the older ones on a button. Which lines there are is
// the server's (test/guild-chronicle.test.js).

import assert from 'node:assert/strict';
import { before, beforeEach, test } from 'node:test';
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const now = new Date();
const at = (days, hour, minute) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - days, hour, minute).getTime();
let mountGuildChronicle;
let sent;
let answers;

before(async () => {
  await page.ready;
  globalThis.HTMLElement ??= globalThis.Node;
  globalThis.fetch = async (path) => {
    sent.push(String(path));
    const { status = 200, ...answer } = answers[String(path)];
    return new Response(JSON.stringify(answer), { status });
  };
  ({ mountGuildChronicle } = await import('../src/client/guild-chronicle.js'));
});
beforeEach(() => {
  sent = [];
  page.state.offset = 0;
});

async function open() {
  const screen = globalThis.document.createElement('main');
  globalThis.document.body.append(screen);
  const mounted = mountGuildChronicle(screen);
  await settled();
  const named = (node, name) => node.find((one) => one.classList.contains(name));
  return {
    screen,
    mounted,
    text: () => screen.textContent.replaceAll('\u00a0', ' '),
    more: () => screen.find((node) => node.tagName === 'BUTTON')[0],
    days: () => named(screen, 'chronicle-day').map((day) => [named(day, 'chronicle-day-name')[0].textContent, named(day, 'chronicle-line').map((line) => ['chronicle-text', 'chronicle-time'].map((name) => named(line, name)[0].textContent.replaceAll('\u00a0', ' ')))]),
    pictures: () => named(screen, 'chronicle-picture').map((one) => one.children[0].getAttribute('src') ?? one.children[0].tagName),
  };
}

test('a day after a day, each line with its hour and its picture; the older ones go on where these ended', async () => {
  answers = {
    '/api/guild/chronicle': {
      lines: [
        { id: 9, at: at(0, 0, 5), text: 'Podbój: gildia zajmuje terytorium Kopalnia II. Ostatni cios: Mira.', picture: { map: 'no-mans-land', at: [55, 78] } },
        { id: 8, at: at(1, 21, 6), text: 'Laboratorium: Gospodarka wchodzi na 7. poziom.', picture: { technology: 'economy' } },
        { id: 7, at: at(4, 9, 3), text: 'Boss Bramy pokonany: Żmij.', picture: { monster: 'zmij' } },
      ],
      next: 7,
    },
    '/api/guild/chronicle?before=7': {
      lines: [
        { id: 6, at: at(4, 8, 0), text: 'Kącina: opieka Peruna.', picture: { god: 'perun' } },
        { id: 5, at: at(6, 12, 0), text: 'Mirogniew nie zagląda do gry od 4 dni.' },
        { id: 4, at: at(6, 11, 0), text: 'Droga otwarta.', picture: { place: 'camp' } },
        { id: 3, at: at(6, 10, 0), text: 'Róg zbiórki!', picture: { icon: 'rally-horn' } },
      ],
      next: null,
    },
  };
  // „Sobota, 26 grudnia”
  const weekday = (days) => new Intl.DateTimeFormat('pl-PL', { weekday: 'long', day: 'numeric', month: 'long' }).format(at(days, 12, 0)).replace(/^./u, (first) => first.toUpperCase());
  const one = await open();
  assert.match(one.text(), /^System zapisuje tu ważne chwile Twojej gildii\./);
  assert.deepEqual(one.days(), [
    ['Dziś', [['Podbój: gildia zajmuje terytorium Kopalnia II. Ostatni cios: Mira.', '00:05']]],
    ['Wczoraj', [['Laboratorium: Gospodarka wchodzi na 7. poziom.', '21:06']]],
    [weekday(4), [['Boss Bramy pokonany: Żmij.', '09:03']]],
  ]);
  assert.equal(one.more().textContent, 'Pokaż starsze');
  one.more().click();
  await settled();
  assert.deepEqual(sent, ['/api/guild/chronicle', '/api/guild/chronicle?before=7']);
  // The day the first page ended in goes on, and there is nothing older.
  assert.deepEqual(one.days().slice(2), [
    [weekday(4), [['Boss Bramy pokonany: Żmij.', '09:03'], ['Kącina: opieka Peruna.', '08:00']]],
    [weekday(6), [['Mirogniew nie zagląda do gry od 4 dni.', '12:00'], ['Droga otwarta.', '11:00'], ['Róg zbiórki!', '10:00']]],
  ]);
  assert.equal(one.more(), undefined);
  assert.deepEqual(one.pictures(), ['/art/conquest/no-mans-land.png', '/art/laboratory/economy.png', '/art/monsters/zmij.png', '/art/guild/gods/perun.png', 'svg', '/art/map-places/camp.png', '/art/icons/rally-horn.png'].map((src) => (src === 'svg' ? 'SVG' : src)));
  // The piece of Podbój's map is the one about the place's middle.
  assert.equal(one.screen.find((node) => node.classList.contains('sprite--piece'))[0].style.objectPosition, '-31px -54px');
});

test('an empty Kronika and one that did not come say so; a picture the page has not is a scroll', async () => {
  answers = { '/api/guild/chronicle': { lines: [], next: null } };
  assert.match((await open()).text(), /Kronika jest jeszcze pusta\. System zapisze w niej ważne chwile Twojej gildii\./);
  answers = { '/api/guild/chronicle': { status: 403, error: { code: 'no_guild', message: 'Nie należysz do gildii.' } } };
  assert.match((await open()).text(), /Nie należysz do gildii\.$/);
  answers = { '/api/guild/chronicle': { lines: [{ id: 1, at: at(0, 0, 1), text: 'Bestia padła.', picture: { monster: 'nobody-knows' } }], next: null } };
  assert.deepEqual((await open()).pictures(), ['SVG']);
  // One closed before its lines came draws nothing.
  const screen = globalThis.document.createElement('main');
  mountGuildChronicle(screen).unmount();
  await settled();
  assert.doesNotMatch(screen.textContent, /Bestia/);
});
