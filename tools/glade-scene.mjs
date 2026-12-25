// The brotherhoods' glade as a player may have it, for a look at its screens (tools/layout-check.cjs and tools/iphone-glade.mjs, where
// BROTHERHOODS is on).
// - Grown to its full (gladeSql): every room at its third level, everybody there with their hearts, the stores in big numbers, a load on the
//   wagon, something wrong, one person unwell, one tired and one asleep, a scene, a request, chapters told and to be told, the
//   brotherhoods' events in the Księga, acorns on every bough.
// - A month old (monthSql), as somebody with two minutes a day has it (tools/brotherhood-place-sim.mjs): some of the rooms, goods to be
//   gathered, a building under way, the wagon half loaded, an acorn, a wish and a request.
import * as e from '../src/engine/index.js';
import { loadData } from './validate-data.mjs';

const HOUR = 3600000;
const text = (value) => `'${JSON.stringify(value).replaceAll("'", "''")}'`;
const idOf = (name) => `(SELECT id FROM characters WHERE name = '${name}')`;
// The SQL that puts this place in the stead of a character's.
const placeSql = (name, place) => [`DELETE FROM brotherhood_places WHERE character_id = ${idOf(name)}`, `INSERT INTO brotherhood_places (character_id, state) VALUES (${idOf(name)}, ${text(place)})`];

// Every moment a place keeps, moved by so many milliseconds.
function movedBy(start, by) {
  const place = structuredClone(start);
  const move = (one, ...keys) => {
    for (const key of keys) if (one?.[key]) one[key] += by;
  };
  move(place, 'at', 'looked', 'slowTill');
  for (const room of Object.values(place.rooms)) move(room, 'gathered', 'shut');
  for (const one of Object.values(place.people)) move(one, 'asleep', 'sick', 'busy', 'away');
  for (const one of [...place.sites, ...place.roads, place.wagon]) move(one, 'until');
  move(place.trouble, 'since');
  move(place.feast, 'until', 'week');
  move(place.later, ...Object.keys(place.later));
  return place;
}

/**
 * The SQL that gives a character (by name) a glade a month old.
 * @param {{ name: string, level: number, now?: number }} options
 * @returns {Promise<string[]>}
 */
export async function monthSql({ name, level, now = Date.now() }) {
  const { content, levelsAt, play } = await import('./brotherhood-place-sim.mjs');
  const { marks } = play({ visits: [19], income: 0, most: 6 }, level, 30);
  const last = marks.at(-1);
  let place = movedBy(last, Math.floor(now / HOUR) * HOUR - last.at);
  // Something is being built for some hours yet.
  if (place.sites.length === 0) place = e.beginWork({ ...place, stores: { food: 400, tools: 400, medicine: 5 } }, e.buildable(place, content)[0].room, e.buildersFor(place, content)[0], content) ?? place;
  const asks = place.asks.length > 0 ? place.asks : Object.keys(place.people).map((id) => ({ person: id, id: e.nextAsk(place, id, levelsAt(level), content)?.id, hours: 0, done: false })).filter((ask) => ask.id).slice(0, 1);
  const wishes = Object.keys(place.people).find((id) => e.atHand(place, id) && !asks.some((ask) => ask.person === id));
  Object.assign(place, {
    // Not the first visit: its window (huts-arrival.js) would stand over the glade.
    arrived: true,
    looked: place.at,
    day: { id: new Date(now).toISOString().slice(0, 10), talks: [], gifts: 0, scenes: 0 },
    sites: place.sites.map((site) => ({ ...site, until: place.at + 9 * HOUR })),
    stores: { food: 74, tools: 41, medicine: 5 },
    wagon: { ...place.wagon, week: e.wagonWeek(now, content), load: 2.4, until: null, comes: null, by: null },
    trouble: null,
    unwell: null,
    // An acorn is left for the player.
    leaves: (place.leaves ?? []).slice(0, 2),
    asks,
    wish: wishes ? { person: wishes, kind: 'dish', key: e.personOf(wishes, content).loves[0] } : null,
  });
  for (const [id, room] of Object.entries(place.rooms)) if (e.roomMakes(id, content) && room.aim === 'you' && room.make) Object.assign(room, { gathered: now - 12 * HOUR, piles: { [room.make]: 60 } });
  return placeSql(name, { ...place, waits: e.waitsFrom(place, content), feastFood: place.stores.food >= e.tableFood(place, content) });
}

/**
 * The SQL that gives a character (by name) a glade grown to its full, its brotherhoods'
 * events met and goods for the gifts and the house.
 * @param {{ name: string, level: number, now?: number }} options
 * @returns {string[]}
 */
export function gladeSql({ name, level, now = Date.now() }) {
  const content = e.buildContent(loadData());
  const rules = content.brotherhoodPlace;
  const at = Math.floor(now / HOUR) * HOUR;
  const levels = { character: level, ...Object.fromEntries(content.professions.map(({ id }) => [id, 60])) };
  const start = e.startPlace({ now, day: new Date(now).toISOString().slice(0, 10), levels, seed: '1' }, content);
  const make = { dish: 'mokosh-feast', herb: 'st-johns-wort', mineral: 'silver-ore', potion: 'healing', part: null };
  const rooms = Object.fromEntries(rules.rooms.map((room) => {
    const aim = room.kind ? (room.house && !['counting-room', 'herb-room', 'gallery', 'still-room'].includes(room.id) ? 'house' : 'you') : null;
    return [room.id, { ...(start.rooms[room.id] ?? { round: 0 }), level: 3, aim, make: aim ? (start.rooms[room.id]?.make ?? make[room.kind] ?? null) : null, told: true, piles: {}, gathered: now }];
  }));
  rooms['hunters-store'].aim = 'wagon';
  const asleep = 'nawojka';
  const people = Object.fromEntries(rules.people.map((person, index) => [person.id, {
    room: person.master ? rules.huts.find((hut) => hut.master === person.id).first : null,
    points: 5.5 * (3 + (index % 7)) ** 2 + 1,
    tired: person.id === 'mszczuj' ? 9 : 1,
    // Only Gniewko's scene waits.
    ...(person.id !== 'gniewko' && { choices: person.scenesAt.map(() => 0) }),
    placed: true,
    ...(person.master && { tale: 4 }),
  }]));
  // Everybody where they do best while there is a place.
  const inRoom = (id) => Object.values(people).filter((one) => one.room === id).length;
  for (const person of rules.people.filter((one) => !one.master)) {
    const free = rules.rooms.filter((room) => room.trades?.length > 0 && inRoom(room.id) < rules.work.places[2]);
    const best = free.find((room) => room.trades.includes(person.trade)) ?? free[0];
    people[person.id].room = best?.id ?? null;
  }
  Object.assign(people[asleep], { asleep: at + 9 * HOUR, bed: rules.rooms.find((room) => room.powers?.beds).id });
  const place = {
    // Not the first visit: its window (huts-arrival.js) would stand over the glade.
    arrived: true,
    ...start,
    at,
    rooms,
    people,
    works: 40,
    stores: { food: 238, tools: 180, medicine: 18 },
    wagon: { ...start.wagon, load: 3.4 },
    guests: [],
    boughs: Object.fromEntries(rules.huts.map(({ brotherhood }) => [brotherhood, 4000])),
    leaves: [],
    unwell: 'stronislawa',
    asks: [{ person: 'mikora', id: rules.people.find((one) => one.id === 'mikora').asks[0].id, hours: 0, done: false }],
    trouble: { id: 'water', room: 'gallery', person: null, since: at },
  };
  const events = content.events.list.filter((event) => event.brotherhood);
  const meetings = events.map((event, index) => ({ id: event.id, option: event.options[0].id, land: content.regions[index % content.regions.length].id, gold: 1234567, herbs: { [content.herbs[0].id]: 98 } }));
  return [
    ...placeSql(name, place),
    `UPDATE characters SET settlement = json_set(COALESCE(settlement, '{}'), '$.meetings', json(${text(meetings)})) WHERE name = '${name}'`,
  ];
}
