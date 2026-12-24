// @ts-check
// From how far the scene of an exploration under way is seen (scenes.js
// walkScene; 3437 B, the author, 24.12.2026: „Chodzi o oddaloną scenę wypraw
// ogólnie”). Only numbers here.
//
// As if the camera had moved back: everybody on the way, their mounts and pets
// and the path under them are a third smaller than their pictures were drawn
// for, and the land behind them, far away already, a little. The scene itself
// is as high as always. But a pixel of a picture has to stay an even square on
// the screen, so of the sizes with a whole number of the screen's pixels to it
// the one nearest to two thirds is taken, and none that is not near enough. On
// an iPhone, with three of the screen's pixels to one of the page's, it is two
// thirds, on the Androids with 2.6 to 4 of them from 0.53 to 0.76. A screen
// with one or two, a computer's or a simple phone's, has no such size: there
// everything stays as large as it was.

const WANTED = 2 / 3;
const NEAR_ENOUGH = 0.15;
// So that two sizes as near as each other are so in spite of the fractions.
const HAIR = 1e-9;

/**
 * The scale of those in the scene, and the page's pixels a pixel of the land's
 * picture takes: as few as still fill the scene over the path. Null where the
 * scene is not seen from farther away.
 * @param {number} ratio how many of the screen's pixels one of the page's takes
 * @param {{ height: number, path: number, land: { height: number, scale: number } }} scene the height of the scene and of the path in it, and of the land's picture with its scale, as they are seen from near
 * @returns {{ scale: number, land: number } | null}
 */
export function farView(ratio, { height, path, land }) {
  const off = (/** @type {number} */ pixels) => Math.abs(pixels / ratio - WANTED);
  const less = Math.floor(WANTED * ratio + HAIR);
  // The smaller one of two as near.
  const pixels = less > 0 && off(less) <= off(less + 1) + HAIR ? less : less + 1;
  if (off(pixels) > NEAR_ENOUGH + HAIR) return null;
  const rows = Math.ceil((height * ratio - path * pixels) / land.height - HAIR);
  return { scale: pixels / ratio, land: Math.min(land.scale, rows / ratio) };
}

/**
 * A canvas's side of `size` pixels with room up to the next three. Safari
 * paints a canvas on whole pixels of the page only, and two of an iPhone's
 * page are three of the farther scene's: a canvas 155 wide took 103 of them
 * and not 103⅓, and a few columns of the mount came out narrower.
 * @param {number} size
 */
export const inThrees = (size) => Math.ceil(size / 3) * 3;
