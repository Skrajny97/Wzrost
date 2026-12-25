// The brotherhoods' glade grown to its full, for a look at its screens (tools/layout-check.cjs, where BROTHERHOODS is on): every room at
// its third level, everybody there with their hearts, the stores in big numbers, a load on the wagon, something wrong, one person unwell,
// one tired and one asleep, a scene, a request, chapters told and to be told, the brotherhoods' events in the Księga, acorns on every bough.
import * as e from '../src/engine/index.js';
import { loadData } from './validate-data.mjs';

const HOUR = 3600000;

/**
 * The SQL that gives a character (by name) such a glade, its brotherhoods'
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
  const text = (value) => `'${JSON.stringify(value).replaceAll("'", "''")}'`;
  const own = `(SELECT id FROM characters WHERE name = '${name}')`;
  const events = content.events.list.filter((event) => event.brotherhood);
  const meetings = events.map((event, index) => ({ id: event.id, option: event.options[0].id, land: content.regions[index % content.regions.length].id, gold: 1234567, herbs: { [content.herbs[0].id]: 98 } }));
  return [
    `DELETE FROM brotherhood_places WHERE character_id = ${own}`,
    `INSERT INTO brotherhood_places (character_id, state) VALUES (${own}, ${text(place)})`,
    `UPDATE characters SET settlement = json_set(COALESCE(settlement, '{}'), '$.meetings', json(${text(meetings)})) WHERE name = '${name}'`,
  ];
}
