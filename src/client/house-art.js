// The Chata cut open, painted from its layers (house-plan.js, art/house/) as it
// stands at its level, with the look worn in each slot, the trophies on the wall,
// the guests and the attic's chest. A house here is { level, levels, looks, wall,
// guests, searched }: the level of the whole of it and those of its rooms, the
// look of each slot, the trophies place by place, the guests by the places they
// stand at (null for an empty one) and whether the attic has been searched this
// week. Each pixel of a drawing takes the same whole number of the screen's
// pixels.

import { screenPixels } from './crest.js';
import { HOUSE } from './house-plan.js';

export { HOUSE };

const pictureOf = (name) => `/art/house/${name}.png`;
export const trophyPicture = (id) => `/art/materials/${id}.png`;

// How much of the scene a house shows at its level, as it grows: the first row
// and how many of them; and how many guests have a place to stand at.
export function shapeOf({ level }) {
  const top = HOUSE.tops[Math.min(HOUSE.tops.length, Math.max(1, level)) - 1];
  return { top, height: HOUSE.height - top, places: level < HOUSE.sleeps ? 1 : HOUSE.guests.length };
}

async function load(src) {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}
// Each picture once, and asked for anew after it failed to come.
const kept = new Map();
function once(key, make) {
  if (!kept.has(key)) {
    const made = make();
    kept.set(key, made);
    made.catch(() => kept.delete(key));
  }
  return kept.get(key);
}

// A picture the game draws elsewhere (a trophy) in the tone of the rooms, as
// tools/house-art.py puts the drawings of the house in theirs: how much of its
// colour and its light it keeps, with a share of the room's own colour mixed
// in; what burns or shines in it keeps its colours.
const share = (value) => Math.min(1, Math.max(0, value));
function toned(image) {
  const { saturation: s, light, floor, colour, balance } = HOUSE.tone;
  const rows = [
    [0.213 + 0.787 * s, 0.715 - 0.715 * s, 0.072 - 0.072 * s],
    [0.213 - 0.213 * s, 0.715 + 0.285 * s, 0.072 - 0.072 * s],
    [0.213 - 0.213 * s, 0.715 - 0.715 * s, 0.072 + 0.928 * s],
  ].map((row, at) => row.map((value) => value * balance[at] * light * (1 - floor)));
  const canvas = document.createElement('canvas');
  Object.assign(canvas, { width: image.naturalWidth, height: image.naturalHeight });
  const paint = canvas.getContext('2d', { willReadFrequently: true });
  paint.drawImage(image, 0, 0);
  const picture = paint.getImageData(0, 0, canvas.width, canvas.height);
  const { data } = picture;
  for (let at = 0; at < data.length; at += 4) {
    const own = [data[at], data[at + 1], data[at + 2]];
    const lit = share((own[0] - 196) / 40) * share((own[0] - own[2] - 60) / 40);
    rows.forEach((row, to) => (data[at + to] = Math.round((row[0] * own[0] + row[1] * own[1] + row[2] * own[2] + colour[to] * floor * 255) * (1 - lit) + own[to] * lit)));
  }
  paint.putImageData(picture, 0, 0);
  return { canvas, box: drawnBox(data, canvas) };
}

// What is drawn on a picture, without the clear pixels round it.
function drawnBox(data, { width, height }) {
  const box = { left: width, top: height, right: 0, bottom: 0 };
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (data[(y * width + x) * 4 + 3] < 128) continue;
      Object.assign(box, { left: Math.min(box.left, x), top: Math.min(box.top, y), right: Math.max(box.right, x + 1), bottom: Math.max(box.bottom, y + 1) });
    }
  }
  return box;
}
const trophy = (id) => once(`trophy:${id}`, () => load(trophyPicture(id)).then(toned));

// Whether a layer of the plan shows in this house.
export const layerShown = ({ from = 1, to = Infinity, room, since = 1, slot, look, searched }, house) =>
  house.level >= from && house.level <= to && (!room || (house.levels[room] ?? 0) >= since) && (!slot || house.looks[slot] === look) && (searched === undefined || searched === Boolean(house.searched));

// A guest stands with his feet on the row over `foot`, in the middle of his place
// when he is narrower than it.
const standing = (guest, at) => {
  const place = HOUSE.guests[at];
  return guest && place ? [once(`guest-${guest.id}`, () => load(pictureOf(`guest-${guest.id}`))).then((image) => [image, place.x + Math.max(0, Math.floor((place.box[2] - 4 - image.naturalWidth) / 2)), place.foot - image.naturalHeight])] : [];
};
// A trophy hangs with the middle of what is drawn on it over its place.
const hanging = (hung, at) => {
  const place = HOUSE.wall[at];
  return hung && place ? [trophy(hung.id).then(({ canvas, box }) => [canvas, place[0] - Math.round((box.left + box.right) / 2), place[1] - Math.round((box.top + box.bottom) / 2)])] : [];
};
const PLACES = {
  wall: ({ wall = [] }) => wall.flatMap(hanging),
  door: ({ guests = [] }) => standing(guests[0], 0),
  beds: ({ guests = [] }) => guests.flatMap((guest, at) => (at > 0 ? standing(guest, at) : [])),
};

// What to draw, from the back to the front: [picture, its first column and row].
const piecesOf = (house) =>
  HOUSE.layers.filter((layer) => layerShown(layer, house)).flatMap(({ place, art, x, y }) => (place ? PLACES[place](house) : [once(art, () => load(pictureOf(art))).then((image) => [image, x, y])]));

/**
 * A piece of the house on a canvas already as large as it needs, each pixel of
 * a drawing `times` of the screen's; `left` and `top`: the piece's first column
 * and row in the scene. Resolves once it is painted, or at once when another
 * house was asked for on the same canvas meanwhile.
 */
export async function paintHouse(canvas, house, { left = 0, top = 0, times }) {
  const turn = (canvas.turn = (canvas.turn ?? 0) + 1);
  // A picture that does not come leaves its place empty.
  const pieces = (await Promise.allSettled(piecesOf(house))).filter((one) => one.status === 'fulfilled').map((one) => one.value);
  if (canvas.turn !== turn) return;
  const paint = canvas.getContext('2d');
  paint.imageSmoothingEnabled = false;
  paint.clearRect(0, 0, canvas.width, canvas.height);
  for (const [picture, x, y] of pieces) {
    const [width, height] = [picture.naturalWidth ?? picture.width, picture.naturalHeight ?? picture.height];
    paint.drawImage(picture, (x - left) * times, (y - top) * times, width * times, height * times);
  }
  canvas.dataset.painted = 'yes';
}

// A small picture alone, `times` of the screen's pixels to one of its own.
async function paintAlone(canvas, picture, times) {
  const image = await picture;
  const [width, height] = [image.naturalWidth * times, image.naturalHeight * times];
  Object.assign(canvas, { width, height });
  Object.assign(canvas.style, { width: `${width / screenPixels()}px`, height: `${height / screenPixels()}px` });
  const paint = canvas.getContext('2d');
  paint.imageSmoothingEnabled = false;
  paint.drawImage(image, 0, 0, width, height);
}
// A look of a slot, for its tile.
export const paintLook = (canvas, slot, look, times) => paintAlone(canvas, once(`${slot}-${look}-tile`, () => load(pictureOf(`${slot}-${look}-tile`))), times);
