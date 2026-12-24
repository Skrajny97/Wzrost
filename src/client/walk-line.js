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
