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
// The four or five of a guild's five (guild-map.js) go by that room too,
// whoever of them rides: a step apart, a mount hid the next one on foot. Where
// they lack it, one on foot gives way less than a mount, as it is narrower.

/** @typedef {{ rides: boolean, half: number, left: number, right: number }} Walker one of them: whether it rides, half of its box, and how far what is drawn of it reaches to the left and to the right of the box's middle */

// The line keeps this far from the scene's edges.
const MARGIN = 6;
// The step: a share of the scene's width between the two others.
const ON_FOOT = { least: 56, share: 0.2, most: 88 };
const BESIDE_A_RIDER = { least: 72, share: 0.26, most: 120 };
const CLOSEST = 24;
// The most between two mounts: they ride together also in a wide scene.
const GAP = 14;
// From four on: two of whom one is on foot give up this part of the room two
// mounts do, where all of them lack it; and once a mount would be over the one
// ahead by more than `OVER`, its head behind that one's rider, they are seen
// from farther away, where the screen allows it (far-view.js).
const CROWD = 4;
const ON_FOOT_GIVES = 0.4;
const OVER = 44;

/**
 * How the room in the scene falls to `walkers`: how much what is drawn of them
 * takes, what is between each two (less than none where the one behind is over
 * the one ahead), and by how much a mount is over the next (`over`). `ahead`
 * and `behind`: what one on foot at an end of a longer line keeps free there,
 * as some have wings or a scythe that reach to the edge of their box.
 * @param {Walker[]} walkers
 * @param {number} width the scene's
 */
function roomOf(walkers, width) {
  const crowd = walkers.length >= CROWD;
  const [first, last] = [walkers[0], walkers[walkers.length - 1]];
  const ahead = crowd && !first.rides ? first.half - first.right : 0;
  const behind = crowd && !last.rides ? last.half - last.left : 0;
  const taken = walkers.reduce((sum, { left, right }) => sum + left + right, 0);
  const free = width - 2 * MARGIN - ahead - behind - taken;
  const gives = walkers.slice(1).map((one, index) => (crowd && !(one.rides && walkers[index].rides) ? ON_FOOT_GIVES : 1));
  const all = gives.reduce((sum, give) => sum + give, 0);
  return { ahead, behind, taken, over: -free / all, gaps: gives.map((give) => (free > 0 ? Math.min(GAP, free / gives.length) : (free * give) / all)) };
}

/**
 * Whether `walkers` have room enough in a scene so wide; two and three of them
 * are never seen from farther away for it.
 * @param {Walker[]} walkers
 * @param {number} width
 */
export const roomFor = (walkers, width) => walkers.length < CROWD || roomOf(walkers, width).over <= OVER;

/**
 * The middle of each of `walkers` from the scene's middle, and half of the
 * width their line takes.
 * @param {Walker[]} walkers two to five, from the one in front back
 * @param {number} width the scene's
 * @returns {{ at: number[], half: number }}
 */
export function walkLine(walkers, width) {
  const room = width - 2 * MARGIN;
  const between = walkers.length - 1;
  const riding = walkers.filter(({ rides }) => rides).length;
  if (riding > 1 || walkers.length >= CROWD) {
    const { ahead, behind, taken, gaps } = roomOf(walkers, width);
    const length = taken + gaps.reduce((sum, gap) => sum + gap, 0);
    const half = length / 2;
    // In the middle, unless one on foot needs the room at its end.
    let edge = half;
    if (ahead > 0) edge = Math.min(edge, room / 2 - ahead);
    if (behind > 0) edge = Math.max(edge, length + behind - room / 2);
    const at = walkers.map(({ left, right }, index) => {
      const middle = edge - right;
      edge = middle - left - (gaps[index] ?? 0);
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
