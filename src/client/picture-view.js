// A picture over the whole screen, opened by a tap on it in „Autorski Wgląd”
// (insight-pictures.js; the author, 1.01.2027: „Zrób tak by gracz na telefonie
// mógł klikać i powiększać screeny w Autorskim Wglądzie, bo aktualnie nic nie
// widać jak załączyłem obrazki”). It opens as large as the screen has room
// for. A tap makes it larger where the finger was, and the next one brings it
// back; two fingers or the wheel make it as large as one likes, and a finger
// moves it then. Of more pictures together a swipe or an arrow goes to the
// next one. A tap beside the picture, the cross and Escape close it, as does
// the phone's own way back, which a browser counts as Escape.

import { h, icon } from './dom.js';
import { t } from './i18n.js';

// How many times larger a tap makes it, and the most there is.
const CLOSER = 2.5;
const MOST = 8;
// How far a finger may slide and still tap, and how far it goes to turn to the
// next picture (CSS pixels).
const STILL = 10;
const TURN = 60;
// What the arrows and the count take of the screen over and under a picture
// shown whole, so that they do not lie on it (CSS pixels).
const BARS = 136;

// How many CSS pixels a pixel of the picture takes where all of it fits in the
// room: a photograph or a screenshot never larger than it is, a drawing of the
// game's (`drawn`) by whole pixels of the screen.
export function fitted({ width, height, drawn }, room, density = 1) {
  const most = Math.min(room.width / width, room.height / height);
  return drawn ? Math.max(1, Math.floor(most * density)) / density : Math.min(1, most);
}

// Where the picture lies once it is `next` times as large instead of `scale`,
// with the place under `point` (from the middle of the room) staying there.
export const closer = ({ scale, x, y }, next, point) => ({ scale: next, x: point.x - ((point.x - x) * next) / scale, y: point.y - ((point.y - y) * next) / scale });

// Kept over the room: an edge of a larger picture goes no further than the
// edge of the room, and one that fits stays in the middle.
export function kept({ scale, x, y }, shown, room) {
  const within = (at, side, whole) => {
    const most = Math.max(0, (side * scale - whole) / 2);
    return Math.min(most, Math.max(-most, at));
  };
  return { scale, x: within(x, shown.width, room.width), y: within(y, shown.height, room.height) };
}

// Opens `pictures` ({ src, width, height, drawn }) at the one of `start`.
export function viewPictures(pictures, start = 0) {
  let index = start;
  let shown = { width: 0, height: 0 };
  let at = { scale: 1, x: 0, y: 0 };
  const image = h('img', { class: 'picture-view-image', alt: '', decoding: 'async', draggable: 'false' });
  const stage = h('div', { class: 'picture-view-stage' }, image);
  const count = h('p', { class: 'picture-view-count' });
  const arrow = (way, label) => h('button', { type: 'button', class: `picture-view-button picture-view-turn picture-view-turn--${way < 0 ? 'back' : 'on'}`, 'aria-label': label, onClick: () => turn(way) }, icon(way < 0 ? 'back' : 'chevron', { size: 24 }));
  const arrows = [arrow(-1, t('Poprzedni obrazek')), arrow(1, t('Następny obrazek'))];
  const dialog = h(
    'dialog',
    { class: 'picture-view', 'aria-label': t('Obrazek') },
    stage,
    pictures.length > 1 && [count, arrows],
    h('button', { type: 'button', class: 'picture-view-button picture-view-close', 'aria-label': t('Zamknij'), onClick: () => dialog.close() }, icon('close', { size: 24 })),
  );

  const room = () => ({ width: stage.clientWidth, height: stage.clientHeight });
  const put = ({ scale, x, y }) => {
    image.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
  };
  const place = (next) => {
    at = kept(next, shown, room());
    put(at);
  };
  const larger = (scale, point) => place(closer(at, Math.min(MOST, Math.max(1, scale)), point));

  // The picture of `index`, all of it.
  function draw() {
    const picture = pictures[index];
    const { width, height } = room();
    const size = fitted(picture, { width, height: height - (pictures.length > 1 ? BARS : 0) }, globalThis.devicePixelRatio || 1);
    shown = { width: picture.width * size, height: picture.height * size };
    image.src = picture.src;
    image.classList.toggle('sprite', Boolean(picture.drawn));
    image.style.width = `${shown.width}px`;
    image.style.height = `${shown.height}px`;
    count.textContent = t('{count} z {all}', { count: index + 1, all: pictures.length });
    arrows[0].hidden = index === 0;
    arrows[1].hidden = index === pictures.length - 1;
    place({ scale: 1, x: 0, y: 0 });
  }
  function turn(way) {
    if (!pictures[index + way]) return put(at);
    index += way;
    draw();
  }

  // The fingers on the screen, each where it is now, from the middle of the room.
  const fingers = new Map();
  let first = null;
  let pinch = null;
  const where = (event) => {
    const box = stage.getBoundingClientRect();
    return { x: event.clientX - box.left - box.width / 2, y: event.clientY - box.top - box.height / 2 };
  };
  const pinched = () => {
    const [one, two] = fingers.values();
    return { apart: Math.max(1, Math.hypot(one.x - two.x, one.y - two.y)), x: (one.x + two.x) / 2, y: (one.y + two.y) / 2 };
  };
  const begin = (point, more) => {
    first = { from: point, at, moved: false, on: false, ...more };
  };
  stage.addEventListener('pointerdown', (event) => {
    if (event.button > 0) return;
    stage.setPointerCapture(event.pointerId);
    fingers.set(event.pointerId, where(event));
    stage.classList.add('picture-view-stage--held');
    if (fingers.size === 1) begin(where(event), { on: event.target === image });
    else {
      first.moved = true;
      pinch = pinched();
    }
  });
  stage.addEventListener('pointermove', (event) => {
    if (!fingers.has(event.pointerId)) return;
    const point = where(event);
    fingers.set(event.pointerId, point);
    if (fingers.size > 1) {
      const next = pinched();
      larger((at.scale * next.apart) / pinch.apart, pinch);
      place({ ...at, x: at.x + next.x - pinch.x, y: at.y + next.y - pinch.y });
      pinch = next;
      return;
    }
    const by = { x: point.x - first.from.x, y: point.y - first.from.y };
    if (!first.moved && Math.hypot(by.x, by.y) < STILL) return;
    first.moved = true;
    if (at.scale > 1) place({ ...at, x: first.at.x + by.x, y: first.at.y + by.y });
    else if (pictures.length > 1) put({ ...at, x: by.x });
  });
  const lifted = (event) => {
    if (!fingers.delete(event.pointerId)) return;
    // The finger left after two goes on moving the picture from where it is.
    if (fingers.size > 0) return begin([...fingers.values()][0], { moved: true });
    stage.classList.remove('picture-view-stage--held');
    const point = where(event);
    if (!first.moved) {
      if (event.type === 'pointercancel') return;
      if (!first.on) dialog.close();
      else if (at.scale > 1) place({ scale: 1, x: 0, y: 0 });
      else larger(CLOSER, point);
      return;
    }
    const by = at.scale > 1 || first.at.scale > 1 ? 0 : point.x - first.from.x;
    if (Math.abs(by) >= TURN) turn(by < 0 ? 1 : -1);
    else put(at);
  };
  stage.addEventListener('pointerup', lifted);
  stage.addEventListener('pointercancel', lifted);
  stage.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      larger(at.scale * Math.exp(-event.deltaY / 300), where(event));
    },
    { passive: false },
  );
  dialog.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft') turn(-1);
    if (event.key === 'ArrowRight') turn(1);
  });
  // The phone turned on its side, or the window made another size.
  window.addEventListener('resize', draw);
  dialog.addEventListener('close', () => {
    window.removeEventListener('resize', draw);
    dialog.remove();
  });
  document.body.append(dialog);
  dialog.showModal();
  draw();
  return dialog;
}
