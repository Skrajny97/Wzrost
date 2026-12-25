// The Teren Bractw's screen without a browser (src/client/huts-plan.js,
// huts-now.js, huts-time.js, huts-oak.js): that the whole glade fits a phone
// however much of it is built, what „Co teraz” says and in what order, what
// the time skipped is said to have brought, how many acorns there are and
// what brings the next, what a standing has given at the start, and that the
// picture is painted anew once a phone has emptied its canvases. The screen
// itself is gone through in Safari's engine by tools/iphone-glade.mjs.

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { HutsPicture } from '../src/client/huts-draw.js';
import { amountOf, broughtBy, hintOf, mattersOf, whereIs } from '../src/client/huts-now.js';
import { acornsSay, nearerAcorns } from '../src/client/huts-oak.js';
import { ACROSS, ROOM, ROW_LEAST, WIDE_LEAST, hutsPlan } from '../src/client/huts-plan.js';
import { byThen, ends, happened } from '../src/client/huts-time.js';

const room = (id, more = {}) => ({ id, name: `Izba ${id}`, in: `w Izbie ${id}`, of: `Izby ${id}`, level: 1, people: [], asleep: [], ready: null, aim: 'house', told: true, ...more });
// Four huts with so many rooms each, their cellars dug or not.
const hutsOf = (floors, dug = false) => ACROSS.map((id) => ({ id, brotherhood: id, name: `Chata ${id}`, floors: Array.from({ length: floors }, (_, at) => room(`${id}-${at}`)), cellar: dug ? room(`${id}-cellar`) : null, ways: [] }));

const inside = (plan, { x, y }, width, height) => x >= 0 && y >= 0 && x + width <= plan.width && y + height <= plan.height;

test('a row holds the whole glade in the width of a phone, however much of it is built', () => {
  for (const across of [ROW_LEAST, 540, 552, 585, 645, WIDE_LEAST - 1]) {
    for (const [floors, dug] of [[1, false], [2, false], [2, true], [3, true]]) {
      const plan = hutsPlan(hutsOf(floors, dug), { kind: 'row', across, tall: 0 });
      assert.equal(plan.width, across);
      const sorted = [...plan.huts].sort((a, b) => a.x - b.x);
      assert.deepEqual(sorted.map((hut) => hut.id), ACROSS);
      for (const one of plan.rooms) assert.ok(inside(plan, { x: one.x + one.side, y: one.y }, ROOM.width - one.side * 2, ROOM.height), `${across} ${one.id}`);
      // No hut stands in another.
      sorted.forEach((hut, at) => at > 0 && assert.ok(hut.x >= sorted[at - 1].x + ROOM.width - (sorted[at - 1].id === 'hunters' ? 8 : 0), `${across} ${hut.id}`));
      // What stands in the yard is in sight.
      for (const spot of [plan.wagon, plan.mare, plan.well, plan.signpost]) assert.ok(spot.x >= 0 && spot.x + 44 <= plan.width && spot.y > 40 && spot.y <= plan.huts[0].roof.y + 8, `${across} ${JSON.stringify(spot)}`);
      // On the author's phone (384 px across, 540 of the drawings') the
      // fullest glade takes no more than 360 px of its 750.
      if (across === 540) assert.ok(plan.height * (384 / 540) <= 360, String(plan.height));
    }
  }
});

test('the rows to spare go to the yard, and a hut never changes its place', () => {
  const low = hutsPlan(hutsOf(1), { kind: 'row', across: 540, tall: 0 });
  const high = hutsPlan(hutsOf(1), { kind: 'row', across: 540, tall: 900 });
  assert.ok(high.height > low.height && high.height < low.height + 60);
  const grown = hutsPlan(hutsOf(3, true), { kind: 'row', across: 540, tall: 900 });
  assert.deepEqual(grown.huts.map((hut) => hut.x), high.huts.map((hut) => hut.x));
});

test('the wide board spreads over the width there is, its huts in two pairs round the oak', () => {
  for (const across of [WIDE_LEAST, 720, 762, 860, 2000]) {
    const plan = hutsPlan(hutsOf(3, true), { kind: 'wide', across });
    assert.equal(plan.width, Math.min(860, across));
    for (const one of plan.rooms) assert.ok(inside(plan, one, ROOM.width, ROOM.height), `${across} ${one.id}`);
    const [, second, third] = plan.huts;
    assert.ok(second.x + ROOM.width <= plan.oak.x + 40 && third.x >= plan.oak.x + 120, String(across));
  }
});

test('two and two: the oak in the street between the huts, the yard under it, and the wood behind them all', () => {
  for (const across of [360, 405, 432, 484]) {
    for (const [floors, dug] of [[1, false], [2, false], [1, true], [2, true], [3, false], [3, true]]) {
      const plan = hutsPlan(hutsOf(floors, dug), { kind: 'square', across });
      const what = `${across} ${floors}${dug ? ' z piwnicą' : ''}`;
      assert.equal(plan.width, across);
      for (const one of plan.rooms) assert.ok(inside(plan, { x: one.x + one.side, y: one.y }, ROOM.width - one.side * 2, ROOM.height), `${what} ${one.id}`);
      // The lower two stand under the yard, and it is under the upper ones.
      const [upper, lower] = [plan.huts.slice(0, 2), plan.huts.slice(2)];
      const base = Math.max(...upper.map((hut) => hut.base));
      const yard = (spot) => spot.y > base && spot.y <= Math.min(...lower.map((hut) => hut.roof.y));
      for (const spot of [plan.well, plan.signpost]) assert.ok(spot.x >= 0 && spot.x + 27 <= across && yard(spot), `${what} ${JSON.stringify(spot)}`);
      // Once the yard lies too deep for the first look at a phone, the wagon
      // and the mare stand at the doors of the upper huts, under the oak.
      const { wagon, mare, oak } = plan;
      if (floors > 2 || (dug && floors > 1)) {
        const street = [upper[0].x + ROOM.width - 8, upper[1].x];
        assert.ok(wagon.x > street[0] && wagon.x + 73 < street[1] && mare.x > street[0] && mare.x < wagon.x && mare.x + 56 < street[1], what);
        assert.ok(wagon.y <= base && mare.y <= base && oak.y + 152 <= wagon.y - 50, what);
      } else assert.ok(yard(wagon) && yard(mare) && wagon.x + 73 <= across, what);
      assert.ok(oak.y >= 0 && oak.x + 80 === plan.middle, what);
      for (const [from, to] of plan.woods) assert.ok(from >= 0 && from < to && to < plan.height, what);
    }
  }
  // On the author's phone (384 px across, 432 of the drawings') the oak and
  // the wagon of the fullest glade stand in the first 300 px of it.
  const full = hutsPlan(hutsOf(3, true), { kind: 'square', across: 432 });
  assert.ok((full.wagon.y + 4) * 0.8889 <= 300, String(full.wagon.y));
});

const person = (id, more = {}) => ({ id, name: id[0].toUpperCase() + id.slice(1), of: `${id} (kogo)`, she: false, room: 'hunters-0', busy: null, asleep: null, sick: null, ask: null, ...more });
const NOW = Date.UTC(2026, 11, 25, 10);
const place = (more = {}) => ({
  now: NOW,
  huts: hutsOf(1),
  people: [person('gniewko')],
  guests: [],
  trouble: null,
  feast: null,
  bag: null,
  guilds: ACROSS.map((id) => ({ id, short: id, reward: null })),
  oak: { left: 0, ready: [] },
  wagon: { ready: null, away: null },
  roads: { most: 1, back: [], going: [] },
  house: { food: { have: 20 }, tools: { have: 5 }, medicine: { have: 1 } },
  builds: [],
  builders: ['gniewko'],
  sites: [],
  ...more,
});
const ids = (list) => list.map((one) => one.id);

test('„Co teraz”: what has gone wrong first, then what there is to take, then people, and the feast last', () => {
  const huts = hutsOf(1);
  huts[0].floors[0].ready = { kind: 'dish', key: 'pea-soup', name: 'Grochówka', count: 2 };
  huts[1].floors[0].told = false;
  huts[2].ways = [{ id: 'a' }, { id: 'b' }];
  const all = place({
    huts,
    trouble: { id: 'flood', room: 'smiths-0', person: null },
    wagon: { ready: [{ kind: 'gold', key: 'gold', count: 340 }], away: null },
    guilds: ACROSS.map((id) => ({ id, short: id, reward: id === 'smiths' ? { goods: [] } : null })),
    oak: { left: 2, ready: [{}] },
    people: [person('sobieslaw', { dots: true }), person('wiesna', { ask: { now: false } }), person('dobrochna', { unwell: true }), person('mikora')],
    guests: [{ id: 'jaga', name: 'Jaga' }],
    roads: { most: 1, back: [{ who: [{ id: 'mikora', name: 'Mikora', she: false }] }], going: [] },
    feast: { id: 'szczodre', name: 'Szczodre Gody', ready: true },
  });
  const matters = mattersOf(all);
  assert.deepEqual(ids(matters), ['trouble', 'goods', 'wagon', 'reward:smiths', 'acorn', 'person:dobrochna', 'person:wiesna', 'person:sobieslaw', 'guests', 'roads', 'told:herbalists-0', 'way:smiths', 'feast']);
  for (const one of matters) {
    assert.ok(one.text && one.act && one.go.length > 0 && one.pic, one.id);
    assert.ok(!/undefined|null|\{/.test(one.text), one.text);
  }
  const said = Object.fromEntries(matters.map((one) => [one.id, one.text.replace(/\u00a0/g, ' ')]));
  assert.equal(said.trouble, 'W Izbie smiths-0 jest kłopot i nikt tam teraz nie pracuje.');
  assert.equal(said.goods, 'W Izbie hunters-0 czeka towar dla Ciebie.');
  assert.equal(said.wagon, 'Wóz wrócił z targu i przywiózł: 340 złota.');
  assert.equal(said.acorn, 'Masz 2 żołędzie. Wybierz za nie przywileje.');
  assert.equal(said.roads, 'Z drogi wrócił Mikora.');
  // An acorn that opens nothing yet does not call.
  assert.deepEqual(mattersOf(place({ oak: { left: 1, ready: [] } })), []);
  // Somebody asleep, away or at a building wants no work.
  assert.deepEqual(ids(mattersOf(place({ people: [person('a', { room: null, asleep: 1 }), person('b', { room: null, busy: 1 }), person('c', { room: null, builds: true }), person('d', { room: null })] }))), ['person:d']);
});

test('when nothing waits, „Co teraz” says what comes next: what can be built, what it lacks, or when a room fills', () => {
  const lacking = { hut: 'hunters', room: 'store', level: 1, name: 'Skład łowców', of: 'Składu łowców', enough: false, costs: [{ kind: 'resource', key: 'wood', name: 'Drewno', count: 120, held: 15 }, { kind: 'resource', key: 'stone', name: 'Kamień', count: 70, held: 3 }, { kind: 'store', key: 'food', count: 6, held: 24 }] };
  const resources = [{ id: 'wood', genitive: 'drewna' }, { id: 'stone', genitive: 'kamienia' }];
  const plain = (one) => one.text.replace(/\u00a0/g, ' ');
  const short = hintOf(place({ builds: [lacking] }), resources);
  assert.deepEqual([plain(short), short.go], ['Do budowy Składu łowców brakuje 105 drewna i 67 kamienia.', ['camp']]);
  const can = hintOf(place({ builds: [{ ...lacking, enough: true }] }), resources);
  assert.deepEqual([plain(can), can.go], ['Możesz już zbudować nową izbę: Skład łowców.', ['guild', 'hunters']]);
  const site = hintOf(place({ sites: [{ room: 'store', level: 1, name: 'Skład łowców', of: 'Składu łowców', until: NOW + 3 * 3600000 }] }));
  assert.match(plain(site), /^Budowa Składu łowców skończy się (dziś|jutro) o \d/);
  assert.deepEqual(site.go, ['time']);
  const huts = hutsOf(1);
  Object.assign(huts[1].floors[0], { aim: 'you', fullAt: NOW + 5 * 3600000 });
  assert.match(plain(hintOf(place({ huts }))), /^Wszyscy pracują\. W Izbie herbalists-0 zbierzesz towar/);
  assert.equal(hintOf(place()).id, 'calm');
  assert.equal(plain(hintOf(place({ evening: { id: 'szczodre-gody', name: 'Szczodre Gody' } }))), 'Szczodre Gody: wszyscy świętują pod dębem. Do pracy wrócą rano.');
  const amount = (...of) => amountOf(...of).replace(/\u00a0/g, ' ');
  assert.deepEqual([1, 3, 5].map((count) => amount({ kind: 'store', key: 'tools' }, count)), ['1 narzędzie', '3 narzędzia', '5 narzędzi']);
  assert.deepEqual([1, 3, 5].map((count) => amount({ kind: 'store', key: 'medicine' }, count, [], { of: true })), ['1 leku', '3 leków', '5 leków']);
  assert.equal(amount({ kind: 'store', key: 'food' }, 6), '6 jedzenia');
  assert.equal(whereIs({ in: 'w Kuźni' }), 'W\u00a0Kuźni');
});

test('time skipped says what it brought, at most three things', () => {
  const before = place({ sites: [{ room: 'store', level: 1, name: 'Skład łowców' }], wagon: { ready: null, away: NOW + 1 } });
  const huts = hutsOf(1);
  huts[0].floors.push(room('store'));
  huts[1].floors[0].ready = { kind: 'herb', key: 'comfrey', count: 1 };
  const after = place({ huts, oak: { left: 1, ready: [{}] }, wagon: { ready: [{}], away: null } });
  assert.deepEqual(happened(before, after), ['Nowa izba już stoi: Skład łowców.', 'Na dębie dojrzał nowy żołądź.', 'Wóz wrócił z targu.']);
  assert.deepEqual(happened(place(), place({ house: { food: { have: 26 } } })), ['Wszyscy pracowali. W domu przybyło 6 jedzenia.']);
  assert.deepEqual(happened(place(), place({ house: { food: { have: 17 } } })), ['Wszyscy pracowali. W domu ubyło 3 jedzenia.']);
});

test('what can be skipped to stands by its minutes, and the slider says what will be done by then', () => {
  const MINUTE = 60000;
  const glade = place({
    skip: { hours: [1, 8, 24], most: 48 },
    people: [person('gniewko', { name: 'Gniewko' }), person('wiesna', { name: 'Wiesna' })],
    sites: [{ room: 'store', level: 1, name: 'Skład łowców', of: 'Składu łowców', until: NOW + 90 * MINUTE + 1 }],
    wagon: { ready: null, away: NOW + 48 * 60 * MINUTE },
    roads: { going: [{ who: ['gniewko', 'wiesna'], until: NOW + 30 * MINUTE }, { who: ['gniewko'], until: NOW + 48 * 60 * MINUTE + 1 }] },
  });
  // The soonest first, a minute begun counted whole, and nothing further off than one skip goes.
  assert.deepEqual(ends(glade, NOW).map(({ minutes, text }) => [minutes, text]), [[30, 'Do powrotu z drogi: Gniewko i Wiesna'], [91, 'Do końca budowy: Skład łowców'], [2880, 'Do powrotu wozu']]);
  const by = (minutes) => byThen(glade, NOW, minutes);
  assert.deepEqual([29, 30, 90, 91].map(by), ['Ludzie popracują, a zmęczeni odpoczną.', 'Wrócą Gniewko i Wiesna.', 'Wrócą Gniewko i Wiesna.', 'Wrócą Gniewko i Wiesna, a potem skończy się budowa Składu łowców.']);
  // What is over in the meantime takes one minute at least.
  assert.equal(ends(glade, NOW + 31 * MINUTE)[0].minutes, 1);
});

test('the oak says how many acorns there are and from which boughs, or what the next one needs', () => {
  const none = { hunters: 0, herbalists: 0, smiths: 0, merchants: 0 };
  const share = { hunters: 0.4, herbalists: 0.1, smiths: 0.827, merchants: null };
  assert.equal(acornsSay({ left: 1, of: { ...none, hunters: 1 }, share }), 'Masz żołądź z konaru Łowców.');
  assert.equal(acornsSay({ left: 3, of: { ...none, hunters: 1, smiths: 2 }, share }), 'Masz 3 żołędzie: 1 z konaru Łowców i 2 z konaru Kowali.');
  // One of them was spent on what two guilds share: each of the three can
  // still go to either.
  assert.equal(acornsSay({ left: 3, of: { ...none, hunters: 2, smiths: 2 }, share }), 'Masz 3 żołędzie. Każdy możesz wydać na konarze Łowców albo Kowali.');
  assert.equal(acornsSay({ left: 0, of: none, share }), 'Nie masz teraz żołędzi. Najbliższy dojrzewa na konarze Kowali (82%).');
  assert.match(acornsSay({ left: 0, of: none, share, none: true }), /^Nie masz jeszcze żołędzi\. Pierwszy/);
  assert.match(acornsSay({ left: 0, of: none, share: { hunters: null, herbalists: null, smiths: null, merchants: null } }), /^Wszystkie/);
});

test('what brings the next acorns nearest: each thing once, the most first, and nothing for a bough that has borne them all', () => {
  const gives = { talk: 6, ask: 25, scene: 30, work: 30, feast: 40, gift: { wished: 16, loved: 12, liked: 6, other: 3, disliked: 0 } };
  const oak = { left: 0, ready: [], gives, needs: { hunters: 100, herbalists: 700, smiths: null, merchants: 60 }, share: { hunters: 0.2, herbalists: 0, smiths: null, merchants: 0 } };
  const inHut = (id, hut, more) => person(id, { hut, tastes: [], ...more });
  const list = nearerAcorns(place({ oak, bag: [{ kind: 'dish', key: 'pea-soup' }], people: [inHut('stronislawa', 'hunters', { dots: true }), inHut('wiesna', 'herbalists', { ask: { tap: true, enough: true } }), inHut('gniewko', 'smiths', { dots: true }), inHut('sobieslawa', 'merchants', { wish: { kind: 'dish', key: 'pea-soup' } }), inHut('goworek', 'hunters', { dots: true, asleep: 1 })] }));
  assert.deepEqual(list.map((one) => [one.bough, Math.round(one.share * 100), one.go]), [['merchants', 27, ['person', 'sobieslawa']], ['hunters', 6, ['person', 'stronislawa']], ['herbalists', 4, ['person', 'wiesna']]]);
});

test('what a standing brought to the glade is said by the hearts and the acorns there really are', () => {
  const master = (hearts) => ({ huts: hutsOf(1), people: [{ ...person('jarogniew'), master: true, hut: 'hunters', hearts }], oak: { of: { hunters: hearts > 2 ? 1 : 0 } } });
  assert.equal(broughtBy({ id: 'hunters' }, master(4.3)), 'Jarogniew lubi Cię już na 4 serca, a na konarze czeka żołądź.');
  assert.equal(broughtBy({ id: 'hunters' }, master(1)), 'Jarogniew lubi Cię już na 1 serce.');
  assert.equal(broughtBy({ id: 'hunters' }, master(0)), 'Jarogniew dopiero Cię pozna.');
});

test('back at the page, a picture whose canvases the phone has emptied is painted anew, and one that is whole stays', () => {
  const still = (alpha) => ({ getContext: () => ({ getImageData: () => ({ data: [90, 60, 40, alpha] }) }) });
  const picture = new HutsPicture({}, { goodSrc: () => null });
  // Nothing is painted yet.
  assert.equal(picture.back(), false);
  Object.assign(picture, { plan: { rooms: [{ x: 8, y: 120 }] }, still: still(255), key: 'polana', high: 300, lines: { wiesna: {} } });
  assert.equal(picture.back(), false);
  assert.equal(picture.key, 'polana');
  picture.still = still(0);
  assert.equal(picture.back(), true);
  assert.equal(picture.key, null);
  assert.equal(picture.high, null);
  assert.deepEqual(picture.lines, {});
});
