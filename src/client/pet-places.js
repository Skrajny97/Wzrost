// Where the pets (chowańce) stand on the way, in the Walka scene (scenes.js):
// up to three of the character's own (the author, 22.12.2026: „możliwość
// włączenia na raz więcej niż jednego chowańca (do 3) na ekranie eksploracji
// […] tak, by sobie te chowańce nie przeszkadzały i nie nachodziły na siebie
// jakoś przesadnie”), and with a Drużyna the first one of each other member
// while there is room. Only numbers here: the scene measures itself once,
// and again when its width changes, and styles.css moves the pets.
//
// Places are of a pet's frame: `x` its left edge from the scene's middle,
// `rise` its bottom over the bottom of the character's box (`from`
// "figure") or of the scene ("ground").
//
// Alone:
//   on the ground  the first where one pet always went, ahead of the
//                  character or its mount (pet.foot, pet.ride in
//                  data/cosmetics.json); the second behind it, a little
//                  nearer; the third nearest of all, at the path's edge
//                  under the character, so it hides no more than its boots
//                  or the mount's hooves;
//   by the head    (pet.foot.top: the raven, the Rusałka) ahead, its own
//                  place; another one behind;
//   flying about   (walk.fly: the wisps) the whole scene; beside others in
//                  the air each at a height of its own, two of them half a
//                  loop apart, so they never meet.
// With others on the way all this would fall on their figures, so those on
// the ground go in a row at the path's edge, before everybody's boots, from
// under the one who leads, back; those by the head over their owner's, a
// second one of the same owner behind the first; at most two fly about.
// A pet that hops about the figure (walk.roam) does so only while no other
// is on the ground; beside others it hops in its place.

//
// In a guild's five, where nobody may be over anybody (walk-line.js clearLine),
// a pet has a place of its own right behind its owner, as wide as it is drawn
// (walk.drawn) and as it moves there; one that flies or goes by the head is in
// the air over it.

/** @typedef {{ edge: 'front' | 'back', x: number, top?: number, bottom?: number, behind?: boolean }} Place */
/** @typedef {{ walk: { size: number, feet?: number, tall?: number, fly?: boolean, roam?: boolean, drawn?: [number, number] }, foot: Place, ride: Place }} Pet */
/** @typedef {{ width: number, height: number, riding: boolean }} Figure The box of the character, or of its mount with it. */
/** @typedef {{ pet: Pet, member: number }} Walker A pet and whose it is, the character's own first (0). */
/** @typedef {{ x: number, rise: number, from: 'figure' | 'ground', z: number, motion: 'walk' | 'pace' | 'hop' | 'roam' | 'fly', heights?: [number, number], lag: number }} Spot `heights`: the lowest and the highest bottom of the frame in its flight, over the scene's. */

// How many pets a scene with others on the way holds: a phone's, and one
// from this wide.
export const ROOM = { phone: 3, wide: 5 };
export const WIDE = 520;
// How many of those that fly about the whole scene fly at once.
const FLIGHTS = 2;
// The empty rows under a pet's paws in its frame, when its data has none.
const FEET = 14;
// How high over the scene's bottom the paws of the second and the third on
// the ground go: the character's own soles are about 32 px over it, a
// mount's hooves 22.
const REAR = { foot: 27, ride: 20 };
const NEAR = 4;
// The edge of the path with others on the way: every other one a little
// further away.
const ROW = [6, 12];
// How far a frame reaches into the box from behind (its nose is at its
// right edge, the box's sides are mostly empty).
const REAR_REACH = { foot: 24, ride: 14 };
// The middle of the third one's frame, a little behind the character's.
const NEAR_X = { foot: -14, ride: -6 };
// Over the heads, and how far ahead of its owner.
const SKY = 134;
const SKY_X = 24;
// How much higher than the first the second one by the head flies, never over
// the scene's top (`TOP`: over the flying dragon's rider it did, by a pixel).
const SECOND = 8;
const TOP = 192;
// The bottoms of the boxes over the scene's, as in styles.css (.scene-walk:
// --walker-bottom, --ride-bottom).
const BOTTOM = { foot: 28, ride: 18 };
// The heights of those that fly about, by the bottoms of their frames: from
// just over the path, or over the backs of those on the ground, up to the
// scene's top. What is drawn in the air (a wisp, the raven) is 35 px high,
// or as many as its data says (the Rusałka: `tall`).
const AIR = { low: 24, overGround: 44, high: 132, top: 141, tall: 35 };
// Those of one alone in the air, as in styles.css (.scene-pet--fly).
const ALONE = [40, 128];

/** @param {Pet} pet @param {boolean} riding */
const placeOf = (pet, riding) => (riding ? pet.ride : pet.foot);
/** @param {Pet} pet */
const feet = (pet) => pet.walk.feet ?? FEET;
// Between which bottoms of their frames those flying about meet one by the
// head whose own frame has its bottom at `rise`.
/** @param {Pet} pet @param {number} rise @returns {[number, number]} */
const aloft = (pet, rise) => {
  const from = rise + feet(pet) - FEET;
  return [from, from + (pet.walk.tall ?? AIR.tall)];
};

// Which of the pets on the way show in a scene `width` wide, by their place
// in `pets` (the character's own in the player's order, then the first of
// each other member in the line's): all of them alone, and with others on
// the way (`company`) as many as there is room for, so the others' give way
// first and then the character's own from its last.
/**
 * @param {Walker[]} pets
 * @param {{ width: number, company: boolean }} scene
 * @returns {number[]}
 */
export function petsShown(pets, { width, company }) {
  let room = company ? (width < WIDE ? ROOM.phone : ROOM.wide) : pets.length;
  let flights = FLIGHTS;
  /** @type {number[]} */
  const shown = [];
  pets.forEach(({ pet }, index) => {
    if (room === 0 || (pet.walk.fly && flights === 0)) return;
    if (pet.walk.fly) flights -= 1;
    room -= 1;
    shown.push(index);
  });
  return shown;
}

// The heights of `count` that fly about, the first the higher: null for one
// alone in the air, which has the whole of it (styles.css), or that whole
// where there is more of it (`sky`); others share it, under those by the head
// (`heads`, see aloft) and over them while there is room.
/**
 * @param {number} count
 * @param {{ heads: [number, number][], ground: boolean, sky: number }} others
 * @returns {([number, number] | null)[]}
 */
function flightHeights(count, { heads, ground, sky }) {
  const low = ground ? AIR.overGround : AIR.low;
  const [high, top] = [AIR.high + sky, AIR.top + sky];
  /** @type {(from: number, to: number) => [number, number][]} */
  const halves = (from, to) => {
    const share = Math.round((to - from - AIR.tall) * 0.42);
    return [[from + share + AIR.tall, to], [from, from + share]];
  };
  if (heads.length === 0) return count > 1 ? halves(low, high) : [sky > 0 ? [ALONE[0], ALONE[1] + sky] : null];
  const under = Math.min(...heads.map(([from]) => from)) - AIR.tall;
  const over = Math.max(...heads.map(([, to]) => to));
  if (count === 1) return [[low, under]];
  return top - over >= 6 ? [[over, top], [low, under]] : halves(low, under);
}

// The spot of each of `pets` (those shown), in their order. `figure` is the
// character's box; `line`, with others on the way, half of the width their
// line takes about the scene's middle, and `at` the middle of each member's
// figure from it; `sky`, how much higher the scene is than usual for those in
// it (seen from farther away, far-view.js).
/**
 * @param {Walker[]} pets
 * @param {{ width: number, figure: Figure, line?: { half: number, at: number[] } | null, sky?: number }} scene
 * @returns {Spot[]}
 */
export function petSpots(pets, { width, figure, line = null, sky = 0 }) {
  const way = figure.riding ? 'ride' : 'foot';
  const kinds = pets.map(({ pet }) => (pet.walk.fly ? 'fly' : placeOf(pet, figure.riding).top !== undefined ? 'head' : 'ground'));
  const count = { fly: 0, head: 0, ground: 0 };
  for (const kind of kinds) count[kind] += 1;
  const next = { fly: 0, head: 0, ground: 0 };
  /**
   * The place of its data against the character's box.
   * @param {Pet} pet
   * @returns {{ x: number, rise: number, from: 'figure', z: number }}
   */
  const own = (pet) => {
    const place = placeOf(pet, figure.riding);
    return {
      x: (place.edge === 'front' ? figure.width / 2 : -figure.width / 2) + place.x,
      rise: place.bottom ?? figure.height - (place.top ?? 0) - pet.walk.size,
      from: 'figure',
      z: place.behind ? 1 : 3,
    };
  };
  // How high those by the head fly, the first where one alone does.
  /** @param {Pet} pet @param {number} index */
  const headRise = (pet, index) => (index === 0 ? own(pet).rise : Math.min(own(pet).rise + SECOND * index, TOP + sky - BOTTOM[way] - feet(pet) - (pet.walk.tall ?? AIR.tall)));
  const heads = pets.filter((each, order) => kinds[order] === 'head').map(({ pet }, index) => aloft(pet, line ? SKY : BOTTOM[way] + headRise(pet, index)));
  const flights = flightHeights(count.fly, { heads, ground: count.ground > 0, sky });
  return pets.map(({ pet, member }, order) => {
    const kind = kinds[order];
    const index = next[kind];
    next[kind] += 1;
    const { size } = pet.walk;
    // Not all of them with the same foot forward.
    const lag = order * 0.37;
    if (kind === 'fly') {
      const spot = own(pet);
      const heights = flights[index];
      if (!heights) return { ...spot, motion: 'fly', lag: 0 };
      if (count.fly + count.head === 1) return { ...spot, motion: 'fly', heights, lag: 0 };
      // Where it stands with the animations off: in the middle of its
      // heights, the first one behind the character, the second ahead.
      const ahead = Math.max(spot.x, -spot.x - size);
      return { x: index === 0 ? -ahead - size : ahead, rise: Math.round((heights[0] + heights[1]) / 2), from: 'ground', z: 3, motion: 'fly', heights, lag: index * 8 };
    }
    if (kind === 'head') {
      const before = pets.slice(0, order).filter((each, index) => kinds[index] === 'head' && each.member === member).length;
      if (line) return { x: Math.round((line.at[member] ?? 0) + (before % 2 ? -SKY_X : SKY_X) - size / 2), rise: SKY, from: 'ground', z: 9, motion: 'walk', lag };
      const spot = own(pet);
      return index === 0 ? { ...spot, motion: 'walk', lag } : { ...spot, x: -figure.width / 2 - size + REAR_REACH[way], rise: headRise(pet, index), motion: 'walk', lag };
    }
    const beside = pet.walk.roam ? 'hop' : 'pace';
    if (line) {
      const first = Math.min(width / 2 - 36, line.half - 44);
      const step = count.ground > 1 ? Math.min(110, (first + line.half - 44) / (count.ground - 1)) : 0;
      const depth = ROW[index % ROW.length];
      return { x: Math.round(first - index * step - size / 2), rise: depth - feet(pet), from: 'ground', z: 10 - (index % ROW.length), motion: beside, lag };
    }
    if (index === 0) return { ...own(pet), motion: pet.walk.roam ? (count.ground === 1 ? 'roam' : 'hop') : 'walk', lag };
    if (index === 1) return { x: -figure.width / 2 - size + REAR_REACH[way], rise: REAR[way] - feet(pet), from: 'ground', z: 4, motion: beside, lag };
    return { x: NEAR_X[way] - size / 2, rise: NEAR - feet(pet), from: 'ground', z: 5, motion: beside, lag };
  });
}

// How far to each side a pet keeps its pace or hops beside others (styles.css,
// scene-pet-pace, scene-pet-hop), and how high over the scene's bottom one in
// the air is behind its owner: at the shoulders.
const SWAY = { pace: 4, hop: 19, walk: 0 };
const AT_SHOULDERS = { foot: 72, ride: 88 };

/**
 * The place a pet takes behind its owner where nobody is over anybody: how
 * wide, how far its frame's left edge is from that place's (`inset`), and how
 * it stands there.
 * @param {Pet} pet
 * @param {{ riding: boolean, scale: number }} owner `scale`: of one on foot beside riders
 * @returns {{ width: number, inset: number } & Omit<Spot, 'x'>}
 */
export function besideSpot(pet, { riding, scale }) {
  const { size, fly, roam, drawn: [from, to] = [0, size] } = pet.walk;
  const inAir = fly || placeOf(pet, riding).top !== undefined;
  const motion = inAir ? 'walk' : roam ? 'hop' : 'pace';
  const sway = SWAY[motion];
  const paws = inAir ? Math.round(riding ? AT_SHOULDERS.ride : AT_SHOULDERS.foot * scale) : REAR.ride;
  return { width: to - from + 2 * sway, inset: sway - from, rise: paws - feet(pet), from: 'ground', z: 3, motion, lag: 0 };
}
