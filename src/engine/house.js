// @ts-check
// The Chata, a character's own house in the Obóz (the author, 26.12.2026:
// „mocno nastawiony na korzystanie z drewna i kamienia (…) bardzo drobne
// dodatkowe korzyści, ale za to duże możliwości personalizacyjne”;
// data/house.json, src/server/house.js; DECISIONS.md, „Chata: poziom domu i
// siedem izb”). The whole house has a level, raised in the Obóz like its
// buildings (camp.js); with it come the rooms, each at its first level, and the
// day's Punkty Czasu. Here are the rooms' own levels, the looks, the trophies'
// wall and the Wystrój, one number for all of it; the guests are in
// house-guests.js, what lies in the attic in house-attic.js. Pure: the time and
// whose house it is come from the server.

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {Record<string, number>} Cost What something takes, by resource. */
/** @typedef {{ room: string, level: number, startedAt: number, endsAt: number, cost: Cost }} Build The room being raised, the level it will have, and what was paid for it. */
/** @typedef {import('./house-guests.js').Guest} Guest */
/** @typedef {{ week: string, kind: string, key?: string, name?: string, count?: number }} Find What the attic held in the week it was last searched. */
/**
 * @typedef {{
 *   level: number,
 *   rooms: Record<string, number>,
 *   build: Build | null,
 *   queue: Build[],
 *   looks: Record<string, string>,
 *   owned: Record<string, string[]>,
 *   wall: (string | null)[],
 *   guests: Guest[],
 *   points: string | null,
 *   attic: Find | null,
 *   gifts: string[],
 * }} House A house: the level of the whole of it, which the camp keeps with its buildings, and what it keeps itself: the rooms' levels, the build under way, the look chosen in each slot and those bought or given, the creatures whose trophies hang on the wall, place by place (null for an empty one), the guests of today and yesterday, the last day its Punkty Czasu were taken, the attic's last find and the gifts of its Wystrój taken.
 */
/** @typedef {{ id: string, name: string, cost?: Cost, gift?: boolean }} Look A look of a slot; the plain one has no cost, and one that is a gift of the Wystrój is never sold. */
/** @typedef {{ id: string, room?: string, name: string, looks: Look[] }} Slot What has looks to choose from. */
/** @typedef {{ id: string, from: number, name: string, cost?: Record<string, number[]> } & Record<string, any>} Room A room of the data; one without a cost has no levels of its own. */
/** @typedef {{ code: string, level?: number, decor?: number }} Block Why something cannot be done: the name of the refusal (texts.errors), and the level or the Wystrój it speaks of. */
/** @typedef {{ id: string, at: number, name?: string, timePoints?: number, slot?: string, look?: string, rarity?: string, cosmetic?: string, achievement?: string }} Gift What a house gives once, as its Wystrój comes to `at`: Punkty Czasu, a look of a slot, an item of a rarity, an ornament or the title of an achievement. */

/**
 * A house at `now` from what it keeps (`state`, null before it kept anything)
 * and the level the camp has for the whole of it: with the builds whose time
 * has passed counted in, and the next of the queue under way.
 * @param {Partial<House> | null} state
 * @param {number} level
 * @param {number} now
 * @returns {House}
 */
export function houseFrom(state, level, now) {
  /** @type {House} */
  const house = { rooms: {}, build: null, queue: [], looks: {}, owned: {}, wall: [], guests: [], points: null, attic: null, gifts: [], ...state, level };
  const builds = buildsOf(house);
  const done = builds.filter((build) => build.endsAt <= now);
  if (done.length === 0) return house;
  const rooms = { ...house.rooms };
  for (const { room, level: raised } of done) rooms[room] = raised;
  return { ...house, rooms, ...planned(builds.slice(done.length)) };
}

/**
 * The builds of a house in their order: the one under way, then those that wait for it.
 * @param {House} house
 * @returns {Build[]}
 */
export const buildsOf = (house) => (house.build ? [house.build, ...house.queue] : []);

/**
 * The same builds as a house keeps them.
 * @param {Build[]} builds
 * @returns {{ build: Build | null, queue: Build[] }}
 */
const planned = (builds) => ({ build: builds[0] ?? null, queue: builds.slice(1) });

/**
 * What a house keeps of itself.
 * @param {House} house
 */
export function houseState({ level: _, ...state }) {
  return state;
}

/**
 * @param {unknown} roomId
 * @param {Content} content
 * @returns {Room | undefined}
 */
export const roomOf = (roomId, content) => content.house?.rooms.find((/** @type {Room} */ room) => room.id === roomId);

/**
 * The rooms a house has at its level, in the order they came.
 * @param {House} house
 * @param {Content} content
 * @returns {Room[]}
 */
export const roomsOf = (house, content) => content.house.rooms.filter((/** @type {Room} */ room) => room.from <= house.level);

/**
 * A room's level: 0 before the house has grown to it, then at least the first,
 * with which it comes.
 * @param {House} house
 * @param {string} roomId
 * @param {Content} content
 * @returns {number}
 */
export function levelOf(house, roomId, content) {
  const room = roomOf(roomId, content);
  return room && room.from <= house.level ? Math.max(1, house.rooms[roomId] ?? 1) : 0;
}

/**
 * The highest level of the house and of its rooms.
 * @param {Content} content
 * @returns {number}
 */
export const topLevel = (content) => content.house.building.maxLevel;

/**
 * What a level of a room costs, from the second on, as the first comes with the
 * house; without the resources it does not take.
 * @param {string} roomId
 * @param {number} level
 * @param {Content} content
 * @returns {Cost}
 */
export function roomCost(roomId, level, content) {
  /** @type {[string, number[]][]} */
  const costs = Object.entries(roomOf(roomId, content)?.cost ?? {});
  return Object.fromEntries(costs.map(([id, amounts]) => /** @type {const} */ ([id, amounts[level - 2]])).filter(([, amount]) => amount > 0));
}

/**
 * @param {number} level
 * @param {Content} content
 * @returns {number}
 */
export const roomMinutes = (level, content) => content.house.minutes[level - 2];

/**
 * The level a room will have once all its builds are done, those that wait too.
 * @param {House} house
 * @param {string} roomId
 * @param {Content} content
 * @returns {number}
 */
export const plannedRoom = (house, roomId, content) => Math.max(levelOf(house, roomId, content), ...buildsOf(house).filter((build) => build.room === roomId).map((build) => build.level));

/**
 * Why the next level of a room cannot be begun or put into the queue, or null. The
 * queue holds `places` builds, the one under way among them, as many as the camp's
 * (the author, 30.12.2026: „Potrzebna kolejka równa dostępnej budowy”), and none
 * goes above the level of the whole house.
 * @param {House} house
 * @param {unknown} roomId
 * @param {number} places
 * @param {Content} content
 * @returns {Block | null}
 */
export function buildBlock(house, roomId, places, content) {
  const room = roomOf(roomId, content);
  if (!room?.cost) return { code: 'invalid_room' };
  if (levelOf(house, room.id, content) < 1) return { code: 'no_room', level: room.from };
  const level = plannedRoom(house, room.id, content);
  if (level >= topLevel(content)) return { code: level > levelOf(house, room.id, content) ? 'max_queued' : 'max_level' };
  if (level >= house.level) return { code: 'house_level', level: level + 1 };
  return buildsOf(house).length >= places ? { code: 'queue_full' } : null;
}

/**
 * The house with the next level of a room begun, or put after the last build of the
 * queue. What it cost is kept with it, so calling it off gives back exactly that.
 * @param {House} house
 * @param {string} roomId
 * @param {number} now
 * @param {Content} content
 * @returns {{ house: House, build: Build }}
 */
export function beginBuild(house, roomId, now, content) {
  const builds = buildsOf(house);
  const level = plannedRoom(house, roomId, content) + 1;
  const startedAt = builds.at(-1)?.endsAt ?? now;
  const build = { room: roomId, level, startedAt, endsAt: startedAt + roomMinutes(level, content) * 60000, cost: roomCost(roomId, level, content) };
  return { house: { ...house, ...planned([...builds, build]) }, build };
}

/**
 * The house without one of its builds, and without the higher levels of the same
 * room after it, as they would skip one; the builds after them come so much sooner.
 * `refund`: all that those called off cost. Null where there is no such build.
 * @param {House} house
 * @param {unknown} roomId
 * @param {unknown} level
 * @param {number} now
 * @returns {{ house: House, refund: Cost } | null}
 */
export function buildCancelled(house, roomId, level, now) {
  const builds = buildsOf(house);
  if (!builds.some((build) => build.room === roomId && build.level === level)) return null;
  const gone = builds.filter((build) => build.room === roomId && build.level >= Number(level));
  /** @type {Cost} */
  const refund = {};
  for (const { cost } of gone) for (const [id, amount] of Object.entries(cost)) refund[id] = (refund[id] ?? 0) + amount;
  let from = now;
  const kept = builds
    .filter((build) => !gone.includes(build))
    .map((build) => {
      // The one under way goes on as it was.
      const moved = build.startedAt <= now ? build : { ...build, startedAt: from, endsAt: from + build.endsAt - build.startedAt };
      from = moved.endsAt;
      return moved;
    });
  return { house: { ...house, ...planned(kept) }, refund };
}

/**
 * The house with Punkty Czasu spent on the build under way, one a minute of what it
 * has left, at most `available` of them: it ends so much sooner, those that wait
 * with it, and its room is raised at once when they pay for all of it.
 * @param {House & { build: Build }} house
 * @param {number} now
 * @param {number} available
 * @returns {{ spent: number, house: House }}
 */
export function buildSkipped(house, now, available) {
  const { build } = house;
  const left = build.endsAt - now;
  const minutes = Math.ceil(left / 60000);
  const spent = Math.min(minutes, available);
  const sooner = spent === minutes ? left : spent * 60000;
  const moved = buildsOf(house).map((one) => ({ ...one, startedAt: one.startedAt - sooner, endsAt: one.endsAt - sooner }));
  return { spent, house: houseFrom({ ...house, ...planned(moved) }, house.level, now) };
}

/**
 * The Punkty Czasu a house of this level and this Wystrój gives in a day, for
 * each of the two: by the level, and one for every whole `each` of the Wystrój.
 * Nothing before the house stands.
 * @param {number} level
 * @param {number} decor
 * @param {Content} content
 */
export function dayPoints(level, decor, content) {
  const { points, decor: { each } } = content.house;
  const [house, more] = level < 1 ? [0, 0] : [points[level - 1], Math.floor(decor / each)];
  return { house, decor: more, count: house + more };
}

/**
 * How many visits a day count in the Świetlica, 0 without one.
 * @param {House} house
 * @param {Content} content
 * @returns {number}
 */
export const visitsCounted = (house, content) => roomOf('common', content)?.visits[levelOf(house, 'common', content) - 1] ?? 0;

/**
 * A slot and one of its looks by their ids, or null for ones there are not.
 * @param {unknown} slotId
 * @param {unknown} lookId
 * @param {Content} content
 * @returns {{ slot: Slot, look: Look } | null}
 */
export function lookOf(slotId, lookId, content) {
  /** @type {Slot | undefined} */
  const slot = content.house.slots.find((/** @type {Slot} */ one) => one.id === slotId);
  const look = slot?.looks.find((one) => one.id === lookId);
  return slot && look ? { slot, look } : null;
}

/**
 * Whether the look is the player's: the plain one always, any other once bought
 * or given.
 * @param {House} house
 * @param {Slot} slot
 * @param {Look} look
 */
export const hasLook = (house, slot, look) => (!look.cost && !look.gift) || (house.owned[slot.id] ?? []).includes(look.id);

/**
 * The look a slot shows: the one chosen, else the plain one, null while the
 * slot has no looks yet.
 * @param {House} house
 * @param {Slot} slot
 * @returns {string | null}
 */
export const lookShown = (house, slot) => (slot.looks.find((look) => look.id === house.looks[slot.id]) ?? slot.looks[0])?.id ?? null;

/**
 * The slots of a house as it stands: those of its rooms and of the whole of it.
 * @param {House} house
 * @param {Content} content
 * @returns {Slot[]}
 */
export const slotsOf = (house, content) => content.house.slots.filter((/** @type {Slot} */ slot) => (slot.room ? levelOf(house, slot.room, content) > 0 : house.level > 0));

/**
 * The Wystrój a look is given at, or null for one that is no gift.
 * @param {string} slotId
 * @param {string} lookId
 * @param {Content} content
 * @returns {number | null}
 */
export const givenAt = (slotId, lookId, content) => content.house.decor.gifts.find((/** @type {Gift} */ gift) => gift.slot === slotId && gift.look === lookId)?.at ?? null;

/**
 * Why a look cannot be bought (`buying`) or chosen, or null: what is not there
 * yet has none.
 * @param {House} house
 * @param {unknown} slotId
 * @param {unknown} lookId
 * @param {boolean} buying
 * @param {Content} content
 * @returns {Block | null}
 */
export function lookBlock(house, slotId, lookId, buying, content) {
  const found = lookOf(slotId, lookId, content);
  if (!found) return { code: 'invalid_look' };
  if (!slotsOf(house, content).includes(found.slot)) return { code: 'no_room', level: roomOf(found.slot.room, content)?.from ?? 1 };
  if (hasLook(house, found.slot, found.look)) return buying ? { code: 'owned' } : null;
  if (!buying) return { code: 'not_owned' };
  return found.look.gift ? { code: 'gift_look', decor: givenAt(found.slot.id, found.look.id, content) ?? 0 } : null;
}

/**
 * @param {House} house
 * @param {string} slotId
 * @param {string} lookId
 * @returns {House}
 */
export const withLook = (house, slotId, lookId) => ({ ...house, looks: { ...house.looks, [slotId]: lookId } });

/**
 * The house with one look more for good.
 * @param {House} house
 * @param {string} slotId
 * @param {string} lookId
 * @returns {House}
 */
const withLookOwned = (house, slotId, lookId) => ({ ...house, owned: { ...house.owned, [slotId]: [...(house.owned[slotId] ?? []), lookId] } });

/**
 * The house with a look bought, for good, and put on.
 * @param {House} house
 * @param {string} slotId
 * @param {string} lookId
 * @returns {House}
 */
export const withLookBought = (house, slotId, lookId) => withLook(withLookOwned(house, slotId, lookId), slotId, lookId);

/**
 * The gifts of the Wystrój for a house of so much of it, in the order they come:
 * `taken`, or `waits` once the Wystrój has come to it, however long ago. One whose
 * ornament or title the character has already (`has`) is taken as well, as the
 * title may be claimed among the Osiągnięcia first.
 * @param {House} house
 * @param {number} decor
 * @param {(gift: Gift) => boolean} has
 * @param {Content} content
 */
export const giftsOf = (house, decor, has, content) =>
  content.house.decor.gifts.map((/** @type {Gift} */ gift) => {
    const taken = house.gifts.includes(gift.id) || has(gift);
    return { ...gift, taken, waits: !taken && house.level > 0 && decor >= gift.at };
  });

/**
 * The house with a gift of its Wystrój taken; a look is the player's from then
 * on, and what the house wears stays as it was.
 * @param {House} house
 * @param {Gift} gift
 * @returns {House}
 */
export function withGift(house, gift) {
  const taken = { ...house, gifts: [...house.gifts, gift.id] };
  return gift.slot && gift.look ? withLookOwned(taken, gift.slot, gift.look) : taken;
}

/**
 * The Wystrój a bought look adds, by its price; the plain one and one that was a
 * gift add none.
 * @param {Look} look
 * @param {Content} content
 * @returns {number}
 */
export function lookDecor(look, content) {
  if (!look.cost) return 0;
  const { least, most, from, to } = content.house.decor.look;
  const price = Object.values(look.cost).reduce((sum, amount) => sum + amount, 0);
  return Math.round(least + (most - least) * Math.min(1, Math.max(0, (price - from) / (to - from))));
}

/**
 * The Wystrój each trophy adds at a level of the hunter's room, from 0
 * (without it) up.
 * @param {number} level
 * @param {Content} content
 * @returns {number}
 */
export const trophyDecor = (level, content) => content.house.decor.trophy[Math.min(level, content.house.decor.trophy.length - 1)];

/**
 * The Wystrój of a house as it is now, with so many `trophies` held: its own
 * levels and its rooms', the looks bought and the trophies. Nothing before the
 * house stands. The server never lets it fall below what it has been.
 * @param {House} house
 * @param {number} trophies
 * @param {Content} content
 * @returns {number}
 */
export function houseDecor(house, trophies, content) {
  if (house.level < 1) return 0;
  const { slots, decor } = content.house;
  const levels = roomsOf(house, content).filter((room) => room.cost).reduce((sum, room) => sum + levelOf(house, room.id, content), house.level);
  const looks = slots.flatMap((/** @type {Slot} */ slot) => slot.looks.filter((look) => hasLook(house, slot, look))).reduce((/** @type {number} */ sum, /** @type {Look} */ look) => sum + lookDecor(look, content), 0);
  return decor.level * levels + looks + Math.round(trophies * trophyDecor(levelOf(house, 'hunter', content), content));
}

/**
 * The share less a Najeźdźca takes of a lost defence (tollShare in
 * invasions.js) with a cellar of `level`; none where the game has no houses.
 * @param {number} level
 * @param {Content} content
 * @returns {number} 0.06 for 6% less.
 */
export const cellarKeeps = (level, content) => Math.round((roomOf('cellar', content)?.toll ?? 0) * level * 10000) / 10000;

/**
 * How many trophies the wall of the hunter's room takes.
 * @param {Content} content
 * @returns {number}
 */
export const wallPlaces = (content) => roomOf('hunter', content)?.wall ?? 0;

/**
 * Why these trophies cannot hang on the wall, or null: a trophy for a place at
 * most (null leaves it empty), each once, of those the character holds (`held`,
 * heldTrophies in trophies.js), once the house has the hunter's room.
 * @param {House} house
 * @param {unknown} trophies The creatures they are of, place by place.
 * @param {string[]} held
 * @param {Content} content
 * @returns {Block | null}
 */
export function wallBlock(house, trophies, held, content) {
  if (levelOf(house, 'hunter', content) < 1) return { code: 'no_room', level: roomOf('hunter', content)?.from ?? 1 };
  if (!Array.isArray(trophies) || trophies.length > wallPlaces(content)) return { code: 'invalid_wall' };
  const hung = trophies.filter((id) => id !== null);
  return new Set(hung).size === hung.length && hung.every((id) => held.includes(id)) ? null : { code: 'invalid_wall' };
}
