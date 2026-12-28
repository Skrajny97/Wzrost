// The light on the boards drawn anew, the camp's (camp-board.js) and those of places
// (place-board.js), as the author accepted it (3773; DECISIONS.md, „Klimatyczny dzień
// na planszach”; 28.12.2026: „to ma być klimatyczny dzień a nie noc”): by day a little
// sun from the upper left, a cool shade across from it, the soft shade of clouds and
// darker edges; at every hour a faint glow round the windows, the lamps and the fires.
// It is painted over the finished drawing together with it, so nothing of it moves or
// costs anything after that. The hour's own light comes over it all (styles.css).

import { pictureFrom } from './pixel-scene.js';

// The shade of the clouds, and how many of a board's pixels one of that picture's
// covers (tools/board-light.py).
const CLOUDS = '/art/board-light/clouds.png';
const CLOUD = 6;

// The glow lies in the drawing's own pixels, in steps sown into one another by a square
// of sixteen, as pixel art is shaded.
const STEPS = 7;
const SOWN = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const COLOURS = { warm: [255, 189, 117], cold: [115, 224, 255] };

// A layer as large as the board with the glow round `spots`, each [column, row, how many
// pixels shine there, 1 for a fire] (scene_art.py): the more shines, the wider and the
// brighter it is.
function glowLayer(spots, colour, width, rows) {
  const strength = new Float32Array(width * rows);
  for (const [x, y, size, fire] of spots) {
    const some = Math.min(size, 40);
    const reach = fire ? 68 : 19.5 + 0.52 * some;
    const most = fire ? 0.34 : 0.187 + 0.0034 * some;
    for (let row = Math.max(0, Math.ceil(y - reach)); row < Math.min(rows, y + reach); row += 1) {
      for (let column = Math.max(0, Math.ceil(x - reach)); column < Math.min(width, x + reach); column += 1) {
        const far = Math.sqrt((column - x) ** 2 + 1.5625 * (row - y) ** 2) / reach;
        const at = row * width + column;
        if (far < 1) strength[at] = Math.max(strength[at], most * (1 - far) ** 1.25);
      }
    }
  }
  const layer = Object.assign(document.createElement('canvas'), { width, height: rows });
  const paint = layer.getContext('2d');
  const image = paint.createImageData(width, rows);
  for (let at = 0; at < strength.length; at += 1) {
    if (strength[at] === 0) continue;
    const sown = SOWN[((at % width) % 4) + 4 * (Math.floor(at / width) % 4)] / 16;
    [image.data[4 * at], image.data[4 * at + 1], image.data[4 * at + 2]] = colour;
    image.data[4 * at + 3] = (255 * Math.floor(strength[at] * STEPS + 0.98 * sown)) / STEPS;
  }
  paint.putImageData(image, 0, 0);
  return layer;
}

// The day, in the pixels of the drawing.
function paintDay(paint, clouds, { width, rows, sun }) {
  const board = (operation, colours) => Object.assign(paint, { globalCompositeOperation: operation, fillStyle: colours }).fillRect(0, 0, width, rows);
  // From the upper left corner down to the lower right one.
  const [across, down] = [0.75 / width / 1.65, 0.9 / rows / 1.65];
  const slope = across ** 2 + down ** 2;
  const sweep = (...stops) => {
    const colours = paint.createLinearGradient(0, 0, across / slope, down / slope);
    for (const [at, colour] of stops) colours.addColorStop(at, colour);
    return colours;
  };
  board('soft-light', sweep([0, `rgba(255, 230, 179, ${sun})`], [0.59, 'rgba(255, 230, 179, 0)']));
  board('soft-light', sweep([0.41, 'rgba(61, 97, 143, 0)'], [1, 'rgba(61, 97, 143, 0.42)']));
  Object.assign(paint, { globalCompositeOperation: 'multiply', imageSmoothingEnabled: true });
  paint.drawImage(clouds, 0, 0, clouds.naturalWidth * CLOUD, clouds.naturalHeight * CLOUD);
  paint.globalCompositeOperation = 'source-over';
  paint.translate(width / 2, rows / 2);
  paint.scale(0.6 * width, 0.62 * rows);
  const edge = paint.createRadialGradient(0, 0, 0.72, 0, 0, 1.22);
  edge.addColorStop(0, 'rgba(0, 0, 0, 0)');
  edge.addColorStop(1, 'rgba(0, 0, 0, 0.25)');
  paint.fillStyle = edge;
  paint.fillRect(-1, -1, 2, 2);
}

// The last one, for the page draws its board again far more often than it changes.
let kept = { key: null, light: null };

/**
 * The light on a board of `width` columns and `rows` rows, by the `hour` (dayPart,
 * scenes.js): what paints it on a canvas once the drawing is there (paintPieces,
 * pixel-scene.js). `sun`: how much of it falls there; `warm` and `cold`: what shines in
 * those colours.
 */
export function lightOn(board) {
  const key = JSON.stringify(board);
  if (key !== kept.key) {
    const light = make(board);
    kept = { key, light };
    // Asked for anew after the clouds failed to come.
    light.catch(() => {
      if (kept.light === light) kept = { key: null, light: null };
    });
  }
  return kept.light;
}
async function make({ hour, warm, cold = [], ...board }) {
  const clouds = hour === 'night' ? null : await pictureFrom(CLOUDS);
  const glows = Object.entries({ warm, cold })
    .filter(([, spots]) => spots.length > 0)
    .map(([colour, spots]) => glowLayer(spots, COLOURS[colour], board.width, board.rows));
  return (paint, { left = 0, top = 0, times }) => {
    paint.save();
    paint.setTransform(times, 0, 0, times, -left * times, -top * times);
    for (const layer of glows) {
      for (const [operation, share] of [['overlay', 1], ['screen', 0.28]]) {
        Object.assign(paint, { globalCompositeOperation: operation, globalAlpha: share });
        paint.drawImage(layer, 0, 0);
      }
    }
    paint.globalAlpha = 1;
    if (clouds) paintDay(paint, clouds, board);
    paint.restore();
  };
}
