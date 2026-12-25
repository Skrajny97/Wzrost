// @ts-check
// Where those on the way stand beside each other in the Walka scene (scenes.js
// arrange): a Drużyna or the companions from the Kwatery, the one in front on
// the right. Only numbers here, in the scene's own pixels: it measures itself
// once, and again when its width changes.
//
// On foot, or with one of them riding, they are a step apart (640 A, 648): a
// part of the scene's width, less where the line would not fit, and the line
// stands in the middle (the author, 16.11.2026: „źle ustawione są postaci w
// wyprawie - chowańca ucina”).
//
// Two or three riding are as wide as their mounts, so there the room between
// the mounts counts (3437, 24.12.2026, after a player saw the rump of the one
// ahead hide the head of the next): as much between each two of them, and
// where the scene is too narrow for them they share what there is, the head of
// the one behind over the rump of the one ahead (styles.css,
// .scene-member--ground).
//
// A guild's five (guild-map.js) is a longer line, in which nobody may be over
// anybody (the author, 25.12.2026: „Na wszystkich telefonach trzeba oddalić
// widok żeby się nie zasłaniali”): each takes as much as is drawn of it in all
// its pictures, heads, tails, antlers and wings, with a gap between each two,
// and the scene is seen from as far as that needs (clearWidth, far-view.js
// clearView). A pet of theirs has a place of its own in it, or none.

/** @typedef {{ rides: boolean, half: number, left: number, right: number }} Walker one of them: whether it rides, half of its box, and how far what is drawn of it reaches to the left and to the right of the box's middle */

// The line keeps this far from the scene's edges.
const MARGIN = 6;
// The step: a share of the scene's width between the two others.
const ON_FOOT = { least: 56, share: 0.2, most: 88 };
const BESIDE_A_RIDER = { least: 72, share: 0.26, most: 120 };
const CLOSEST = 24;
// The most between two mounts: they ride together also in a wide scene.
const GAP = 14;

/**
 * The middle of each of `walkers` from the scene's middle, and half of the
 * width their line takes.
 * @param {Walker[]} walkers two or three, from the one in front back
 * @param {number} width the scene's
 * @returns {{ at: number[], half: number }}
 */
export function walkLine(walkers, width) {
  const room = width - 2 * MARGIN;
  const between = walkers.length - 1;
  const riding = walkers.filter(({ rides }) => rides).length;
  if (riding > 1) {
    const taken = walkers.reduce((sum, { left, right }) => sum + left + right, 0);
    const gap = Math.min(GAP, (room - taken) / between);
    const half = (taken + gap * between) / 2;
    let edge = half;
    const at = walkers.map(({ left, right }) => {
      const middle = edge - right;
      edge = middle - left - gap;
      // Every picture on whole pixels.
      return Math.round(middle - left) + left;
    });
    return { at, half };
  }
  const { least, share, most } = riding ? BESIDE_A_RIDER : ON_FOOT;
  const line = (/** @type {number} */ step) => {
    const at = walkers.map((_, index) => (between / 2 - index) * step);
    return { at, from: Math.min(...walkers.map(({ half }, index) => at[index] - half)), to: Math.max(...walkers.map(({ half }, index) => at[index] + half)) };
  };
  const step = Math.min(most, Math.max(least, share * width));
  let { at, from, to } = line(step);
  if (to - from > room) ({ at, from, to } = line(Math.max(CLOSEST, step - (to - from - room) / between)));
  const shift = Math.round(-(from + to) / 2);
  return { at: at.map((x) => x + shift), half: (to - from) / 2 };
}

/**
 * One of a line in which nobody is over anybody: how far what is drawn of it,
 * in all its pictures, reaches to the left and to the right of its middle, and
 * how much farther on each side the light of its aura does.
 * @typedef {{ left: number, right: number, glow?: [number, number] }} Clear
 */

// Between each two at least so much, or as far as the light of either reaches;
// so much more where there is room; and the least at the scene's edges.
const APART = 6;
const WIDER = 28;
// Between a pet and the one it goes with, and between a trail's end and the
// next one.
const BESIDE = 5;

// What stays free beside the one ahead and the one behind it.
const between = (/** @type {Clear} */ ahead, /** @type {Clear} */ behind) => Math.max(APART, ahead.glow?.[0] ?? 0, behind.glow?.[1] ?? 0);
// And at the ends of the line: before the first, after the last.
const ends = (/** @type {Clear[]} */ walkers) => [Math.max(APART, walkers[0].glow?.[1] ?? 0), Math.max(APART, walkers[walkers.length - 1].glow?.[0] ?? 0)];

/**
 * How wide a scene has to be for `walkers` to go clear of each other in it.
 * @param {Clear[]} walkers from the one in front back
 */
export const clearWidth = (walkers) =>
  walkers.reduce((sum, one, index) => sum + one.left + one.right + (index > 0 ? between(walkers[index - 1], one) : 0), 0) + ends(walkers).reduce((sum, end) => sum + end);

/**
 * Where they stand then, each by its own width: the middle of each of `walkers`
 * from the scene's middle; behind which of them there is a place for its pet,
 * the left edge of that place, or null; and how far behind the middle of each
 * its trail may go, not to touch the next one.
 * @param {Clear[]} walkers from the one in front back
 * @param {number} width the scene's
 * @param {{ of: number, width: number }[]} [pets] whose each is and what it takes, those first who are to have a place first; one to an owner
 * @param {number} [before] what the first would like to have free before it (the Smok's fire)
 * @returns {{ at: number[], pets: (number | null)[], behind: number[] }}
 */
export function clearLine(walkers, width, pets = [], before = 0) {
  const [front, back] = ends(walkers);
  let free = Math.max(0, width - clearWidth(walkers));
  const beside = walkers.map(() => 0);
  const placed = pets.map(({ of, width: wide }) => {
    const room = BESIDE + wide;
    if (beside[of] > 0 || room > free) return false;
    beside[of] = room;
    free -= room;
    return true;
  });
  // The rest of the room between them and at both ends alike, but they stay
  // together also in a wide scene.
  const more = Math.min(WIDER, Math.floor(free / (walkers.length + 1)));
  const length = clearWidth(walkers) - front - back + beside.reduce((sum, room) => sum + room, 0) + more * (walkers.length - 1);
  // The right end of the line: in the middle of the scene, or as far back as
  // the first one would like, but inside.
  const right = Math.max(Math.min(length / 2, width / 2 - Math.max(front, before)), length + back - width / 2);
  let x = Math.floor(right);
  /** @type {number[]} */
  const at = [];
  /** @type {number[]} */
  const places = [];
  /** @type {number[]} */
  const behind = [];
  walkers.forEach((one, index) => {
    at.push(x - one.right);
    x -= one.right + one.left + beside[index];
    places.push(x);
    const next = walkers[index + 1];
    x = next ? x - between(one, next) - more : -Math.ceil(width / 2);
    behind.push(at[index] - x - (next ? BESIDE : 0));
  });
  return { at, pets: pets.map(({ of }, index) => (placed[index] ? places[of] : null)), behind };
}
