// Fireworks over the Obóz and the Osada on New Year's Eve and New Year's Day
// (Niebo życzeń, newyear.js), after dusk by the game's clock (dayPart): now
// and then one burst over the board, somewhere on the part of it that is on
// the screen. One small canvas for both boards, moved to each place by a
// transform: it has a layer of its own (styles.css) and is drawn only for
// the two or three seconds of a burst, so the board under it is never drawn
// again for it (#556). Taps pass through it. Nothing with the animations
// off or economical (as the snow), with a window open over the board or with the game hidden.

import { h } from './dom.js';
import { createSky } from './fireworks.js';
import { fullMotion } from './motion.js';
import { dayPart } from './scenes.js';
import { state } from './state.js';

// The canvas's side in its own pixels, each PIXEL of the screen's, as the
// snow's (snowfall.js).
const SIZE = 108;
const PIXEL = 2;
// The pause from one burst to the next, in milliseconds.
const PAUSE = [5000, 11000];

let canvas = null;
let sky = null;
let timer = 0;

const pause = () => PAUSE[0] + Math.random() * (PAUSE[1] - PAUSE[0]);

function burst() {
  timer = 0;
  // Its board gone (another screen): it rests until the next board.
  if (!canvas?.isConnected) return;
  timer = setTimeout(burst, pause());
  if (!fullMotion() || document.hidden || document.querySelector('dialog[open]')) return;
  const board = canvas.parentElement.getBoundingClientRect();
  const side = SIZE * PIXEL;
  // The part of the board on the screen, from its top to its bottom.
  const top = Math.max(0, -board.top);
  const bottom = Math.min(board.height, window.innerHeight - board.top);
  if (bottom - top < side * 0.75 || board.width === 0) return;
  const x = Math.random() * Math.max(0, board.width - side);
  const y = top + Math.random() * Math.max(0, bottom - top - side);
  canvas.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  const { wishes } = state.content.winter.newyear;
  const wish = wishes[Math.floor(Math.random() * wishes.length)];
  sky.launch({ x: SIZE / 2, y: Math.round(SIZE / 2), kind: wish.burst, color: wish.color, power: 0.72 + Math.random() * 0.2 });
}

// The fireworks' canvas for a board drawn now, or null on every other day
// and by daylight.
export function boardFireworks() {
  if (!state.character?.newyear?.on || !state.content?.winter?.newyear || dayPart() === 'day') return null;
  if (!canvas) {
    canvas = h('canvas', { class: 'board-fireworks', 'aria-hidden': 'true' });
    sky = createSky(canvas, { size: SIZE, ground: SIZE - 6, moving: fullMotion, over: true });
  }
  sky.clear();
  if (!timer) timer = setTimeout(burst, 1200 + Math.random() * 2500);
  return canvas;
}
