// The guilds' crests (3460–3463, accepted by the author on 24.12.2026;
// data/guilds.json, `crest`; src/server/guild-crest.js): a sign on the guild's
// banner, in its colour. The small one stands beside the guild's tag or name
// wherever they show (ui.js tagAndCrest), the big one on its card and over its
// gród, and its cloth hangs on the Ramka Sztandaru (cosmetics.js). A guild that
// has not chosen one has the blue banner with the stag.
//
// All of them come from three sheets (tools/guild-crests.py): small.png with
// every small crest, and signs.png, whose signs lie over the banners of
// cloths.png. Each is one element with a piece of a sheet for its background
// (styles.css, .crest), so a phone asks for a sheet once, when the first crest
// of its kind shows, and keeps one picture of it in its memory.
//
// A pixel of the drawing is as many whole pixels of the screen as come the
// closest to its size (--crest-px), so all of them are equal squares also on a
// screen of 1.5 or 2.625 pixels to a CSS pixel and at the game's own zoom.

import { h } from './dom.js';
import { state } from './state.js';
import { zoomLevel } from './zoom.js';

const rules = () => state.content?.guildCrest ?? null;

// How many pixels of the screen a CSS pixel takes: the phone's or the
// computer's, with the browser's zoom, and the game's own (zoom.js).
export const screenPixels = () => ((globalThis.window?.devicePixelRatio || 1) * zoomLevel()) / 100;

// A crest ("oak-green") by its places in the lists: { id, sign, colour, dark },
// the last the row of its sign in signs.png (0 the gold one). No crest, or one
// this page does not know, is that of a guild that has not chosen.
function partsOf(crest) {
  const { signs, colours, default: unchosen } = rules();
  const places = (id) => {
    const [sign, colour] = id.split('-');
    return [signs.findIndex((one) => one.id === sign), colours.findIndex((one) => one.id === colour)];
  };
  const id = crest && !places(crest).includes(-1) ? crest : unchosen;
  const [sign, colour] = places(id);
  return { id, sign, colour, dark: colours[colour].dark ? 1 + colours.filter((one) => one.dark).indexOf(colours[colour]) : 0 };
}

// The crest that shows for `crest`, by its id.
export const shownCrest = (crest) => partsOf(crest).id;

// The size of a drawing's pixel and how many cells the sheets have, for
// styles.css; anew when the page is zoomed.
let fitted = null;
function fit() {
  const ratio = screenPixels();
  const { signs, colours } = rules();
  const key = `${ratio} ${signs.length} ${colours.length}`;
  if (key === fitted) return;
  fitted = key;
  const { style } = document.documentElement;
  // A hair more, as the browser cuts a length down to 1/64 of a pixel: 23 of
  // them would come out a pixel short at 2.625.
  style.setProperty('--crest-px', `${(Math.max(1, Math.round(ratio)) / ratio) * 1.00001}px`);
  style.setProperty('--crest-signs', String(signs.length));
  style.setProperty('--crest-colours', String(colours.length));
}
globalThis.window?.addEventListener('resize', () => fitted && fit());

// `element` shows `crest` from now on.
export function paintCrest(element, crest) {
  const { sign, colour, dark } = partsOf(crest);
  for (const [name, value] of [['--sign', sign], ['--colour', colour], ['--dark', dark]]) element.style.setProperty(name, String(value));
  return element;
}

// A guild's crest: `look` small (23 × 24), big (84 × 45), court (the gród's:
// small on a phone, big where the screen has room for it) or sign (the sign
// alone). How many times larger it shows is styles.css's. `guild`: its tag, for
// a new crest to come in its place (recrest).
export function crestMark(crest, { look = 'small', guild = null } = {}) {
  if (!rules()) return null;
  fit();
  return paintCrest(h('span', { class: `crest crest--${look}`, 'aria-hidden': 'true', 'data-guild': guild }), crest);
}

// The guild with the tag `guild` has a new crest: all of its crests on the page.
export function recrest(guild, crest) {
  for (const element of document.querySelectorAll('.crest[data-guild]')) if (element.getAttribute('data-guild') === guild) paintCrest(element, crest);
}

// --- The Ramka Sztandaru -----------------------------------------------------

// A sheet's address, as in styles.css.
const sheet = (name) => `/art/crests/${name}.png?${rules().signs.length}x${rules().colours.length}`;
// A cell of the sheets with the big banner, and the part of it that hangs on
// the frame: where it is in the cell, and where on the frame.
const CELL = { width: 84, height: 45 };
const CLOTH = { x: 10, y: 2, width: 64, height: 41, left: 28, top: 5 };

const loaded = async (path) => {
  const image = new Image();
  image.src = path;
  await image.decode();
  return image;
};

// The frame's picture `src` with a crest on its banner, as an object URL, made
// once for each crest; where the browser cannot draw it, the frame as it is.
const banners = new Map();
function bannerOf(src, { id, sign, colour, dark }) {
  if (!banners.has(id)) {
    const made = Promise.all([src, sheet('cloths'), sheet('signs')].map(loaded))
      .then(([frame, cloths, signs]) => {
        const canvas = document.createElement('canvas');
        canvas.width = frame.naturalWidth;
        canvas.height = frame.naturalHeight;
        const context = canvas.getContext('2d');
        context.drawImage(frame, 0, 0);
        const { x, y, width, height, left, top } = CLOTH;
        context.drawImage(cloths, colour * CELL.width + x, y, width, height, left, top, width, height);
        context.drawImage(signs, sign * CELL.width + x, dark * CELL.height + y, width, height, left, top, width, height);
        return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob ? URL.createObjectURL(blob) : src), 'image/png'));
      })
      .catch(() => {
        // Tried again the next time.
        banners.delete(id);
        return src;
      });
    banners.set(id, made);
  }
  return banners.get(id);
}

// The Ramka Sztandaru, `src`, in `image`, with the banner of its wearer's guild.
// Its own picture has the banner of a guild that has not chosen a crest, and
// that is how a character outside a guild sees it too.
export function crestFrame(image, src, crest) {
  const parts = crest && rules() && partsOf(crest);
  if (!parts || parts.id === shownCrest(null)) image.src = src;
  else bannerOf(src, parts).then((url) => (image.src = url));
  return image;
}

// Where on the frame the sign of a crest glints as the light passes over it.
export const crestGlint = (crest) => rules() && rules().signs[partsOf(crest).sign].glint;
