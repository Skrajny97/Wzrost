// The flights of the Walka scene drawn off the page's thread
// (flight-stage.js): each on two canvases the page has handed over, by the
// clock of the whole computer, so the worker needs no word from the page
// between one picture and the next. Alone in it: flight.js, no page.
import { fetchFlight, painterOf } from './flight.js';
// [Epickie skórki]
import { groundPainter } from './epic-figure.js';
// [/Epickie skórki]

const flights = new Map();
let timer;
// Once what was drawn has gone to the page (a worker may have no frames).
const after = (told) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(told) : setTimeout(told, 34));

// The time of the whole computer, the same on the page and here.
const now = () => performance.timeOrigin + performance.now();

function tick() {
  clearTimeout(timer);
  let wait = Infinity;
  for (const each of flights.values()) {
    if (!each.painter || !each.running) continue;
    const { frames, fps, from, painter } = each;
    const lasts = 1000 / fps;
    const time = Math.max(0, now() - from) + 1;
    const since = each.still ? -1 : Math.floor(time / lasts);
    const index = each.still ? 0 : since % frames;
    if (index !== each.shown) {
      each.shown = index;
      painter.draw(index, since);
    }
    if (!each.still) wait = Math.min(wait, lasts - (time % lasts));
  }
  if (wait < Infinity) timer = setTimeout(tick, wait);
}

addEventListener('message', async ({ data }) => {
  const { kind, id } = data;
  if (kind === 'try') {
    // Whether what is drawn here is seen on the page.
    const context = data.canvas.getContext('2d');
    context.fillStyle = '#ff0000';
    context.fillRect(0, 0, data.canvas.width, data.canvas.height);
    after(() => postMessage({ kind: 'tried' }));
  } else if (kind === 'fly') {
    const { flown, under, over, ...rest } = data;
    const each = { ...rest, shown: -1, painter: null };
    flights.set(id, each);
    const came = await fetchFlight(flown);
    each.painter = came ? painterOf(flown, under, over) : null;
    if (!each.painter?.lit) {
      flights.delete(id);
      return;
    }
    each.painter.draw(each.still ? 0 : Math.floor((Math.max(0, now() - each.from) * each.fps) / 1000) % each.frames);
    after(() => postMessage({ kind: 'flies', id }));
    tick();
  } else if (kind === 'state') {
    Object.assign(flights.get(id) ?? {}, { running: data.running, still: data.still });
    tick();
  // [Epickie skórki]
  } else if (kind === 'epic') {
    // The marks of an epic skin's mount on the road (flight-stage.js drawOffPage).
    const { ground, canvases, ...rest } = data;
    flights.set(id, { ...rest, frames: ground.loop, shown: -1, painter: groundPainter(ground, canvases) });
    after(() => postMessage({ kind: 'flies', id }));
    tick();
  // [/Epickie skórki]
  } else if (kind === 'land') flights.delete(id);
});
