// The inside of a building of the camp over its screen: the Szklarnia with its
// beds (greenhouse.js) and the Sala Bestiariusza (bestiary-hall.js), each a
// drawing of 400 by 240 in whole pixels of the screen (pixel-scene.js), from
// edge to edge on a phone and in a frame on a computer. The author,
// 31.12.2026: „Szklarnia wygląda nieintuicyjnie i jest mało graficznie
// zrobiona, takie to puste sie wydaje”.

import { h } from './dom.js';
import { fitBoard, paintPieces, pictureFrom, pixelScene } from './pixel-scene.js';

const INSIDE = { width: 400, height: 240, narrow: 320 };

// How large a pixel comes out: on a phone as on the camp's board; on a computer
// as many of the screen's as let the columns that matter stand in the frame and
// leave a third of the window under it.
function fit(own, room, phone, ratio) {
  if (phone) return fitBoard(INSIDE, own, phone, ratio);
  return { times: Math.max(1, Math.min(Math.floor(own / INSIDE.narrow), Math.floor((room * 0.66) / INSIDE.height))) };
}

// The scene over the card that tells what it holds, or beside it where a computer's
// window is too low for a large one.
export const insideView = (scene, card) => h('div', { class: 'inside-view' }, scene.element, card);

/**
 * The scene `src` with what stands in it: `pieces(says)`, from the back to the
 * front (paintPieces). `draw(says)` paints it where it stands on the page, again
 * only when what it `says` (a string) or its size has changed.
 */
export function insideScene({ kind, label, src, pieces = () => [] }) {
  let shown = '';
  const scene = pixelScene({ kind: `inside-scene ${kind}`, label, again: () => paint() });
  const paint = () => scene.draw({ width: INSIDE.width, rows: INSIDE.height, fit, paint: (canvas, place) => paintPieces(canvas, [pictureFrom(src).then((picture) => [picture, 0, 0]), ...pieces(shown)], place, { says: `${src} ${shown}` }) });
  let laid = null;
  return {
    element: scene.element,
    draw(says = '') {
      const frame = scene.element.parentElement;
      if (!frame || (says === shown && laid === frame.clientWidth)) return;
      shown = says;
      laid = frame.clientWidth;
      paint();
    },
  };
}
