// Two looks of „Przewiń czas” on the glade for the author to choose from
// (3500-5; his words on today's, 25.12.2026: „wszystko tak pisemnie i
// kafelki takie brzydkie to”): what is waited for as pictures to tap, a line
// of words on what will be done by then, and one gold button.
// - `glass`: an hourglass on the glade between its day and its night, with as
//   much sand as hours are chosen;
// - `dial`: a clock of the whole day round the player's own glade; the gold
//   hand goes round it under a finger, and the light on the glade with it.
// Both show the time going by before they tell what it brought. Kept on the
// device till he has chosen; huts-time.js opens the look there is.

import { hutsArt, hutsSprite, landArt, timePointsArt } from './art.js';
import { fill, h, icon } from './dom.js';
import { formatNumber } from './format.js';
import { counted, listed } from './huts-now.js';
import { cut } from './huts-oak-looks.js';
import { t } from './i18n.js';
import { motionOn } from './motion.js';
import { hourOf } from './scenes.js';
import { state, timePointsNow } from './state.js';
import { timePoints } from './time.js';
import { closeSheet, openSheet, withButton } from './ui.js';

export const TIME_LOOK_KEY = 'insight.glade-time';
export const TIME_LOOKS = ['glass', 'dial'];
export const timeLook = () => {
  try {
    const look = localStorage.getItem(TIME_LOOK_KEY);
    return TIME_LOOKS.includes(look) ? look : null;
  } catch {
    return null;
  }
};

const styled = (element, vars) => {
  for (const [name, value] of Object.entries(vars)) element.style.setProperty(name, value);
  return element;
};
const ease = (x) => (x < 0.5 ? 2 * x * x : 1 - (2 - 2 * x) ** 2 / 2);
const inHours = (hours) => counted(hours, '{count} godzina', '{count} godziny', '{count} godzin');

// The hourglass's drawing (time-glade, 168 × 112), and in it the rows inside
// both bulbs: the row, and its first and last pixel.
const SCENE = { width: 168, height: 112, times: 6 };
const UPPER = [[43, 77, 92], [44, 77, 92], [45, 77, 92], [46, 77, 92], [47, 77, 92], [48, 77, 92], [49, 78, 91], [50, 78, 91], [51, 79, 90], [52, 81, 89], [53, 82, 89], [54, 83, 88], [55, 83, 86]];
const LOWER = [[62, 81, 87], [63, 80, 88], [64, 79, 89], [65, 79, 90], [66, 78, 90], [67, 77, 91], [68, 78, 91], [69, 77, 92], [70, 77, 92], [71, 77, 91], [72, 78, 91], [73, 78, 90], [74, 79, 90]];
// The light on the glass, over the sand.
const SHINE = [[79, 43], [78, 44], [78, 45], [78, 46], [78, 47], [79, 66], [80, 66], [79, 67], [79, 68], [79, 69], [79, 70], [79, 71], [79, 72]];
const SAND = { light: '#fbdd5f', deep: '#e3ad4a', glass: '#604a33' };

class Hourglass {
  constructor() {
    this.canvas = h('canvas', { class: 'huts-grand-art', width: SCENE.width * SCENE.times, height: SCENE.height * SCENE.times, 'aria-hidden': 'true' });
    this.up = 0;
    this.down = 0.28;
    // The day on the left (0) or on the right (1), or between the two.
    this.turned = 0;
    this.image = new Image();
    this.image.onload = () => this.draw();
    this.image.src = hutsArt('time-glade');
  }

  draw(time = 0) {
    const { canvas, image } = this;
    if (!image.complete || !image.naturalWidth) return;
    const { width, height, times } = SCENE;
    const c = canvas.getContext('2d');
    c.imageSmoothingEnabled = false;
    c.setTransform(times, 0, 0, times, 0, 0);
    c.globalAlpha = 1;
    c.drawImage(image, 0, 0);
    if (this.turned > 0) {
      // The same glade from the other side, its night where the day was,
      // turned about the hourglass, which stays where it is; at the edge,
      // where that leaves two columns free, about the picture's middle.
      c.globalAlpha = this.turned;
      for (const [about, from, wide] of [[width, width - 2, 2], [170, 2, width - 2]]) {
        c.save();
        c.translate(about, 0);
        c.scale(-1, 1);
        c.drawImage(image, from, 0, wide, height, from, 0, wide, height);
        c.restore();
      }
      c.globalAlpha = 1;
    }
    const dot = (colour, x, y) => {
      c.fillStyle = colour;
      c.fillRect(x, y, 1, 1);
    };
    // The sand over the neck lies level, and under it in a heap.
    const level = 56 - Math.round(13 * Math.max(0, this.up) ** 0.55);
    for (const [y, from, to] of UPPER) for (let x = from; x <= to; x += 1) dot(y < level ? SAND.glass : y === level || x - from < 2 ? SAND.light : SAND.deep, x, y);
    const heap = 1 + 11 * Math.min(1, this.down);
    for (const [y, from, to] of LOWER) for (let x = from; x <= to; x += 1) dot(75 - y > heap - Math.abs(x - 84.5) * 0.6 ? SAND.glass : y > 72 ? SAND.deep : SAND.light, x, y);
    if (this.up > 0 && time > 0) for (let y = 56; y < 75 - heap; y += 1) dot((y + Math.floor(time * 24)) % 3 === 0 ? SAND.deep : SAND.light, 84 + (y % 2), y);
    c.fillStyle = '#f4f5f3';
    for (const [x, y] of SHINE) c.fillRect(x, y, 1, 1);
    c.setTransform(1, 0, 0, 1, 0, 0);
  }
}

// The dial: the middle of its ring and its pixels; noon at the top, midnight
// at the bottom, the sun rising on the left.
const DIAL = { size: 300, ring: 127 };
const turnOf = (hour) => (hour - 12) * 15;
const spotOf = (hour, reach = DIAL.ring) => {
  const angle = (turnOf(hour) * Math.PI) / 180;
  return [DIAL.size / 2 + reach * Math.sin(angle), DIAL.size / 2 - reach * Math.cos(angle)];
};
const drawn = (tag, attributes) => {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
  return element;
};
// The light on the glade at an hour: a part of the day comes within two
// hours round the one it begins at.
function lightAt(hour) {
  const parts = state.content.animations.dayParts;
  const at = ((hour % 24) + 24) % 24;
  for (const [index, { id, from }] of parts.entries()) if (index > 0 && Math.abs(at - from) < 1) return { from: parts[index - 1].id, to: id, mix: (at - from + 1) / 2 };
  const { id } = parts.findLast(({ from }) => at >= from);
  return { from: id, to: id, mix: 0 };
}
// Part of the ring from one hour to a later one, less than a whole turn.
function arc(from, to, reach) {
  const [x0, y0] = spotOf(from, reach);
  const [x1, y1] = spotOf(Math.min(to, from + 23.99), reach);
  return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${reach} ${reach} 0 ${to - from > 12 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}

/**
 * `now()` is the place as it is; `ends(place)` what it waits for, each with
 * its hours; `pass(what, hours)` asks the server and answers with what
 * happened; `test(hours)` are the test mode's own buttons; `around(hour)` is
 * the living glade round its oak in the light of an hour.
 */
export function timeLooks({ now, ends, pass, test, around }) {
  // A thing waited for or a while of the clock, as a picture.
  function pictureOf(one) {
    if (one.room) return [cut(hutsArt(`room-${one.room}-${Math.max(1, one.level - 1)}`), [44, 8, 60, 60]), h('i', { class: 'huts-medal-badge', 'aria-hidden': 'true' }, icon('hammer', { size: 14 }))];
    if (one.who) return h('span', { class: 'huts-medal-face' }, bust(one.who[0]));
    if (one.wagon) return hutsSprite('wagon', null);
    if (one.acorn) return hutsSprite('oak-acorn', 32);
    if (one.store) return hutsSprite(`store-${one.store}`, 32);
    if (one.sign) return hutsSprite(one.sign, null);
    // An hour, a night, or a whole day with its sun and its moon.
    const moon = (x, y) => cut(landArt('sky-boughs'), [x, y, 24, 24]);
    if (one.hours >= 24) return h('span', { class: 'huts-medal-day' }, cut(hutsArt('time-glade'), [51, 24, 24, 24]), moon(80, 1));
    return one.hours >= 4 ? moon(84, 5) : timePointsArt(32);
  }
  function bust(id) {
    const face = hutsSprite(`folk-${id}`, null);
    const grow = () => styled(face, { width: `${face.naturalWidth * 2}px`, height: `${face.naturalHeight * 2}px` });
    if (face.complete && face.naturalHeight > 0) grow();
    else face.addEventListener('load', grow, { once: true });
    return face;
  }
  const medal = (one, className = '') => h('span', { class: `huts-medal ${className}`.trim() }, pictureOf(one));

  // What will be done after so many hours, in one short line.
  function by(place, hours) {
    const parts = ends(place)
      .filter((one) => one.hours <= hours)
      .map((one) => {
        if (one.room) return t('skończy się budowa {of}', { of: one.of });
        if (one.wagon) return t('wóz wróci z targu');
        const names = one.who.map((id) => place.people.find((person) => person.id === id).name);
        return names.length > 1 ? t('wrócą {names}', { names: listed(names) }) : t('wróci {name}', { name: names[0] });
      });
    if (parts.length === 0) return t('Ludzie popracują, a zmęczeni odpoczną.');
    const said = listed(parts);
    return `${said[0].toLocaleUpperCase()}${said.slice(1)}.`;
  }

  // What both looks share: the hours chosen, the pictures to tap, the line
  // under them and the gold button. `look` draws its own part: `show(hours)`
  // and `flow(hours)`, the time going by.
  function sheet(look) {
    const place = now();
    const { hours: usual, most } = place.skip;
    const points = timePointsNow().points;
    const near = ends(place);
    const list = [...usual.map((hours) => ({ hours })), ...near.sort((a, b) => a.hours - b.hours).slice(0, 3)].sort((a, b) => a.hours - b.hours);
    let hours = Math.min(near[0]?.hours ?? usual[1] ?? usual[0], Math.max(1, Math.min(most, Math.floor(points / 60))));
    let picked = near[0]?.hours === hours ? near[0] : null;
    const medals = list.map((one) => h('button', { type: 'button', class: 'huts-while', 'aria-label': `${inHours(one.hours)}${one.text ? `, ${one.text}` : ''}`, onClick: () => choose(one.hours, one) }, medal(one), h('small', { text: t('{count} h', { count: one.hours }) })));
    const says = h('p', { class: 'huts-by', 'aria-live': 'polite' });
    const cost = h('b', {});
    const label = h('span', {});
    const button = h('button', { type: 'button', class: 'huts-golden', onClick: (event) => withButton(event.currentTarget, () => go('skip')) }, label, timePointsArt(26), cost);
    const step = (by_, text, sign) => h('button', { type: 'button', class: `huts-step huts-step--${by_ < 0 ? 'less' : 'more'}`, 'aria-label': text, text: sign, onClick: () => choose(hours + by_) });
    const count = h('strong', { class: 'huts-count' });
    const parts = look({ place, most, near, less: step(-1, t('Mniej'), '−'), more: step(1, t('Więcej'), '+'), number: count, choose: (next) => choose(next), hours: () => hours });
    function choose(next, one = null) {
      hours = Math.max(1, Math.min(most, Math.round(next)));
      picked = one ?? list.findLast((each) => each.hours === hours) ?? null;
      show();
    }
    function show() {
      const spend = hours * 60;
      const lacks = spend - points;
      count.textContent = inHours(hours);
      medals.forEach((each, index) => {
        each.classList.toggle('is-on', list[index] === picked);
        each.classList.toggle('is-done', list[index].hours <= hours);
        each.setAttribute('aria-pressed', String(list[index] === picked));
      });
      says.textContent = by(place, hours);
      label.textContent = lacks > 0 ? t('Brakuje') : t('Przewiń');
      cost.textContent = formatNumber(lacks > 0 ? lacks : spend);
      button.disabled = lacks > 0;
      button.classList.toggle('is-short', lacks > 0);
      button.setAttribute('aria-label', lacks > 0 ? t('Brakuje: {points}', { points: timePoints(lacks) }) : `${t('Przewiń: {time}', { time: inHours(hours) })}, ${timePoints(spend)}`);
      parts.show(hours);
      tools?.show(hours);
    }
    // The time goes by before the player's eyes, and then what it brought.
    async function go(what, count_ = hours) {
      const said = await pass(what, count_);
      if (!said) return;
      if (motionOn()) await parts.flow(count_);
      openSheet(
        head(counted(count_, 'Minęła {count} godzina', 'Minęły {count} godziny', 'Minęło {count} godzin')),
        parts.after?.(count_),
        h('div', { class: 'huts-brought' }, said.map(({ text, art }) => h('p', {}, medal(art), h('span', { text })))),
        h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'button button--world', text: t('Przewiń dalej'), onClick: () => sheet(look) }), h('button', { type: 'button', class: 'button button--system', text: t('Dobrze'), onClick: closeSheet })),
      );
    }
    const tools = test((what, count_) => go(what, count_ ?? hours));
    openSheet(
      head(t('Przewiń czas')),
      place.trouble?.room && h('p', { class: 'huts-asks', text: t('Najpierw zajmij się kłopotem. Dopóki trwa, nikt tam nie pracuje.') }),
      parts.picture,
      h('div', { class: 'huts-whiles', role: 'group', 'aria-label': t('Ile przewinąć') }, medals),
      says,
      button,
      // What the points do not buy, said where they are spent.
      h('p', { class: 'huts-time-not', text: t('Rozmów, próśb i odjazdu wozu nie przyspieszysz.') }),
      tools?.box,
    );
    show();
  }
  // The window's name and how many Punkty Czasu there are.
  const head = (text) => h('div', { class: 'huts-time-head' }, h('h2', { class: 'sheet-title', text }), h('span', { class: 'huts-time-purse', role: 'img', 'aria-label': t('Masz {have}.', { have: timePoints(timePointsNow().points) }) }, timePointsArt(22), h('b', { text: formatNumber(timePointsNow().points) })));

  // Frames for so many seconds: `draw(share, time)`, then done.
  const play = (seconds, draw) =>
    new Promise((done) => {
      const from = performance.now();
      const frame = () => {
        const time = (performance.now() - from) / 1000;
        draw(ease(Math.min(1, time / seconds)), time + 0.001);
        if (time < seconds) requestAnimationFrame(frame);
        else done();
      };
      requestAnimationFrame(frame);
    });

  const glass = () =>
    sheet(({ most, less, more, number }) => {
      const sand = new Hourglass();
      const full = (hours) => (hours / most) ** 0.7;
      const picture = (...below) => h('div', { class: 'huts-grand huts-grand--glass' }, sand.canvas, below.length > 0 && h('div', { class: 'huts-count-row' }, below));
      return {
        picture: picture(less, number, more),
        show(hours) {
          sand.up = full(hours);
          sand.draw();
        },
        flow(hours) {
          const up = full(hours);
          const turns = Math.max(1, Math.min(4, Math.round(hours / 12)));
          return play(1 + turns * 0.55, (share, time) => {
            Object.assign(sand, { up: up * (1 - share), down: 0.28 + (0.32 + 0.4 * up) * share, turned: (1 - Math.cos(share * turns * Math.PI)) / 2 });
            sand.draw(time);
          });
        },
        after: () => picture(),
      };
    });

  const dial = () =>
    sheet(({ place, near, less, more, number, choose, hours }) => {
      const from = hourOf(new Date(place.now));
      const glade = around(lightAt(from));
      const { size, ring } = DIAL;
      const svg = drawn('svg', { viewBox: `0 0 ${size} ${size}`, class: 'huts-dial-lines', 'aria-hidden': 'true' });
      for (let hour = 0; hour < 24; hour += 1) {
        const [[x0, y0], [x1, y1]] = [spotOf(hour, 115), spotOf(hour, hour % 6 === 0 ? 122 : 118.5)];
        svg.append(drawn('line', { x1: x0, y1: y0, x2: x1, y2: y1, class: hour % 6 === 0 ? 'is-long' : '' }));
      }
      const [way, again] = [drawn('path', { class: 'huts-dial-way' }), drawn('path', { class: 'huts-dial-way is-again' })];
      svg.append(way, again);
      const nowAt = drawn('circle', { r: 5, class: 'huts-dial-now' });
      svg.append(nowAt);
      const place_ = ([x, y]) => ({ left: `${(x / size) * 100}%`, top: `${(y / size) * 100}%` });
      const pins = near.filter((one) => one.hours <= 24).slice(0, 4).map((one) => ({ one, pin: h('button', { type: 'button', class: 'huts-dial-pin', style: place_(spotOf(from + one.hours)), 'aria-label': one.text, onClick: () => choose(one.hours) }, medal(one)) }));
      const hand = h('span', { class: 'huts-dial-hand huts-medal is-ready' }, timePointsArt(32));
      const track = h('span', { class: 'huts-dial-track' });
      const clock = h('div', { class: 'huts-dial', tabindex: 0, role: 'slider', 'aria-label': t('Ile godzin przewinąć'), 'aria-valuemin': 1, 'aria-valuemax': place.skip.most }, h('span', { class: 'huts-dial-sky' }), h('span', { class: 'huts-dial-sun', style: place_(spotOf(12)) }, cut(hutsArt('time-glade'), [51, 23, 17, 17])), h('span', { class: 'huts-dial-sun', style: place_(spotOf(24)) }, cut(landArt('sky-boughs'), [87, 8, 18, 18])), glade.part, h('span', { class: 'huts-dial-foot' }), svg, pins.map(({ pin }) => pin), track, hand, number);
      // The hand so many hours from now, `begun` of them gone by, and the
      // glade in the light of an hour.
      function turn(count, { begun = 0, lit = count } = {}) {
        const [now_, at] = [from + begun, from + count];
        Object.assign(hand.style, place_(spotOf(at)));
        const [x, y] = spotOf(now_);
        nowAt.setAttribute('cx', x.toFixed(2));
        nowAt.setAttribute('cy', y.toFixed(2));
        way.setAttribute('d', at > now_ ? arc(now_, Math.min(at, now_ + 24), ring) : '');
        again.setAttribute('d', at - now_ > 24 ? arc(now_ + 24, at, ring) : '');
        glade.turn(lightAt(from + lit));
      }
      // A finger on the ring leads the hand round, past midnight as well.
      let last = null;
      let exact = 0;
      const angleOf = (event) => {
        const box = clock.getBoundingClientRect();
        return (Math.atan2(event.clientX - box.left - box.width / 2, box.top + box.height / 2 - event.clientY) * 180) / Math.PI;
      };
      track.addEventListener('pointerdown', (event) => {
        last = angleOf(event);
        // The hand comes to the finger, within the same turn of the clock.
        const ahead = ((((last / 15 + 12 - from) % 24) + 24) % 24) || 24;
        exact = ahead + (hours() > 24 && ahead + 24 <= place.skip.most ? 24 : 0);
        track.setPointerCapture?.(event.pointerId);
        choose(exact);
      });
      track.addEventListener('pointermove', (event) => {
        if (last === null) return;
        const angle = angleOf(event);
        exact = Math.max(1, Math.min(place.skip.most, exact + (((angle - last + 540) % 360) - 180) / 15));
        last = angle;
        choose(exact);
      });
      for (const end of ['pointerup', 'pointercancel']) track.addEventListener(end, () => (last = null));
      track.addEventListener('touchmove', (event) => event.preventDefault(), { passive: false });
      clock.addEventListener('keydown', (event) => {
        const by_ = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[event.key];
        if (!by_ || event.target !== clock) return;
        event.preventDefault();
        choose(hours() + by_);
      });
      return {
        picture: h('div', { class: 'huts-dial-row' }, less, clock, more),
        show(count) {
          turn(count);
          clock.setAttribute('aria-valuenow', String(count));
          clock.setAttribute('aria-valuetext', inHours(count));
          for (const { one, pin } of pins) pin.classList.toggle('is-done', one.hours <= count);
        },
        flow(count) {
          clock.classList.add('is-going');
          return play(Math.min(2.6, 1.1 + count * 0.05), (share) => turn(count, { begun: count * share, lit: count * share }));
        },
        after: () => h('div', { class: 'huts-grand' }, around(null, true).part),
      };
    });

  return { glass, dial };
}
