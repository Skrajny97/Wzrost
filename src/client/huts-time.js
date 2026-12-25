// „Przewiń czas” on the Teren Bractw (huts-view.js; skipAhead in the
// engine): the whole glade lives through some time at once for Punkty Czasu,
// a point a minute as everywhere in the game (time.js). The author,
// 25.12.2026, of the window of before: „wszystko tak pisemnie i kafelki takie
// brzydkie to”, and he chose this one (3519-A): an hourglass on the glade
// between its day and its night, with as much sand as time is chosen. Under
// it, as he asked („rozwiązane suwakiem jakoś mimo wszystko by każda minuta
// mogła się liczyć”), a slider to the minute, a step less or more that goes on
// while it is held (hold.js), and as pictures an hour, a night, a day and
// what is waited for: a building, the wagon, whoever is on the road. One line
// says what will be done by then, and the time goes by before the player's
// eyes before the window tells what it brought. In test mode the same for
// nothing, with the days and Mondays going by too, so a month of the glade can
// be tried in an evening.

import { hutsArt, hutsSprite, landArt, timePointsArt } from './art.js';
import { h, icon } from './dom.js';
import { formatMinutes, formatNumber } from './format.js';
import { counted, listed, whereIs, whoIsBack } from './huts-now.js';
import { t } from './i18n.js';
import { motionOn } from './motion.js';
import { playSound } from './sound.js';
import { serverNow, state, testModeOn, timePointsNow } from './state.js';
import { timePoints } from './time.js';
import { closeSheet, openSheet, withButton } from './ui.js';

const MINUTE = 60000;
const roomsOf = (place) => place.huts.flatMap((hut) => [...hut.floors, ...(hut.cellar ? [hut.cellar] : [])]);
const styled = (element, vars) => {
  for (const [name, value] of Object.entries(vars)) element.style.setProperty(name, value);
  return element;
};

const till = (until, now) => Math.max(1, Math.ceil((until - now) / MINUTE));

/**
 * What the glade waits for that comes by itself and can be skipped to, the
 * soonest first, each with the minutes to it from `now`: a building (`room`),
 * the wagon or somebody on the road (`who`).
 */
export function ends(place, now) {
  return [
    ...place.sites.map(({ until, room, level, of, name }) => ({ until, room, level, of, text: t('Do końca budowy: {name}', { name }) })),
    place.wagon.away && { until: place.wagon.away, wagon: true, text: t('Do powrotu wozu') },
    ...(place.roads.going ?? []).map(({ until, who }) => ({ until, who, text: t('Do powrotu z drogi: {names}', { names: listed(who.map((id) => place.people.find((one) => one.id === id).name)) }) })),
  ]
    .filter(Boolean)
    .map((one) => ({ minutes: till(one.until, now), ...one }))
    .filter(({ minutes }) => minutes <= place.skip.most * 60)
    .sort((a, b) => a.minutes - b.minutes);
}

/**
 * What happened on the glade between two looks at it, in a sentence each with
 * its picture (pictureOf), the three most important ones.
 */
export function whatCame(before, after) {
  const said = [];
  const say = (text, art) => said.push({ text, art });
  const level = (place, id) => roomsOf(place).find((room) => room.id === id)?.level ?? 0;
  for (const site of before.sites) if (level(after, site.room) >= site.level) say(site.level > 1 ? t('{name} ma już {level}. poziom.', { name: site.name, level: site.level }) : t('Nowa izba już stoi: {name}.', { name: site.name }), { room: site.room, level: site.level + 1 });
  const acorns = after.oak.left - before.oak.left;
  if (acorns > 0) say(counted(acorns, 'Na dębie dojrzał nowy żołądź.', 'Na dębie dojrzały {count} nowe żołędzie.', 'Na dębie dojrzało {count} nowych żołędzi.'), { acorn: true });
  if (before.wagon.away && !after.wagon.away) say(t('Wóz wrócił z targu.'), { wagon: true });
  if (!before.wagon.away && after.wagon.away) say(t('Wóz odjechał na targ.'), { wagon: true });
  const back = (after.roads.back ?? []).flatMap((road) => road.who).filter((one) => !(before.roads.back ?? []).some((road) => road.who.some((other) => other.id === one.id)));
  if (back.length > 0) say(whoIsBack(back), { who: back.map((one) => one.id) });
  if (before.trouble && !after.trouble) {
    const room = roomsOf(before).find((one) => one.id === before.trouble.room);
    say(room ? t('{place} kłopot minął sam, ale przez ten czas nikt tam nie pracował.', { place: whereIs(room) }) : t('Kłopot minął sam.'), { sign: 'sign-house' });
  }
  if (after.guests.length > 0 && before.guests.length === 0) say(t('Ktoś przyszedł pod dąb i chce tu zamieszkać.'), { who: [after.guests[0].id] });
  const ready = (place) => roomsOf(place).filter((room) => room.ready).length;
  if (ready(after) > ready(before)) say(counted(ready(after), 'W jednej izbie czeka towar dla Ciebie.', 'W {count} izbach czeka towar dla Ciebie.', 'W {count} izbach czeka towar dla Ciebie.'), { sign: 'sign-you' });
  const asleep = (place) => place.people.filter((one) => one.asleep).length;
  if (asleep(after) > asleep(before)) say(t('Zmęczeni poszli spać.'), { minutes: 480 });
  else if (asleep(after) < asleep(before)) say(t('Kto spał, wstał wypoczęty.'), { sign: 'sign-house' });
  const more = after.house.food.have - before.house.food.have;
  if (said.length === 0) say(more >= 0 ? t('Wszyscy pracowali. W domu przybyło {count} jedzenia.', { count: formatNumber(more) }) : t('Wszyscy pracowali. W domu ubyło {count} jedzenia.', { count: formatNumber(-more) }), { store: 'food' });
  return said.slice(0, 3);
}
/** The same in words alone. */
export const happened = (before, after) => whatCame(before, after).map((one) => one.text);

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

// A part of a picture, each of its pixels of one size on any screen
// (sharp.js): enlarged without smoothing, and brought down by the browser.
function cut(src, [x, y, size]) {
  const canvas = h('canvas', { width: size * 6, height: size * 6, 'aria-hidden': 'true' });
  const image = new Image();
  image.onload = () => {
    const c = canvas.getContext('2d');
    c.imageSmoothingEnabled = false;
    c.drawImage(image, x, y, size, size, 0, 0, canvas.width, canvas.height);
  };
  image.src = src;
  return canvas;
}
// A thing waited for or a while of the clock, as a picture: an hour, a night,
// or a whole day with its sun and its moon.
function pictureOf(one) {
  if (one.room) return [cut(hutsArt(`room-${one.room}-${Math.max(1, one.level - 1)}`), [44, 8, 60]), h('i', { class: 'huts-medal-badge', 'aria-hidden': 'true' }, icon('hammer', { size: 14 }))];
  if (one.who) return h('span', { class: 'huts-medal-face' }, bust(one.who[0]));
  if (one.wagon) return hutsSprite('wagon', null);
  if (one.acorn) return hutsSprite('oak-acorn', 32);
  if (one.store) return hutsSprite(`store-${one.store}`, 32);
  if (one.sign) return hutsSprite(one.sign, null);
  const moon = (x, y) => cut(landArt('sky-boughs'), [x, y, 24]);
  if (one.minutes >= 24 * 60) return h('span', { class: 'huts-medal-day' }, cut(hutsArt('time-glade'), [51, 24, 24]), moon(80, 1));
  return one.minutes >= 4 * 60 ? moon(84, 5) : timePointsArt(32);
}
function bust(id) {
  const face = hutsSprite(`folk-${id}`, null);
  const grow = () => styled(face, { width: `${face.naturalWidth * 2}px`, height: `${face.naturalHeight * 2}px` });
  if (face.complete && face.naturalHeight > 0) grow();
  else face.addEventListener('load', grow, { once: true });
  return face;
}
const medal = (one) => h('span', { class: 'huts-medal' }, pictureOf(one));

/** What will be done on the glade `minutes` from `now`, in one short line. */
export function byThen(place, now, minutes) {
  const parts = ends(place, now)
    .filter((one) => one.minutes <= minutes)
    .map((one) => {
      if (one.room) return t('skończy się budowa {of}', { of: one.of });
      if (one.wagon) return t('wóz wróci z targu');
      const names = one.who.map((id) => place.people.find((person) => person.id === id).name);
      return names.length > 1 ? t('wrócą {names}', { names: listed(names) }) : t('wróci {name}', { name: names[0] });
    });
  if (parts.length === 0) return t('Ludzie popracują, a zmęczeni odpoczną.');
  const said = parts.length > 1 ? `${parts.slice(0, -1).join(', ')}${t(', a potem ')}${parts.at(-1)}` : parts[0];
  return `${said[0].toLocaleUpperCase()}${said.slice(1)}.`;
}

// `now()` is the place as it is, `change` asks the server for something done
// here (huts-view.js).
export function timeSheets({ now, change }) {
  // The window's name and how many Punkty Czasu there are.
  function head(text) {
    const { points } = timePointsNow();
    return h('div', { class: 'huts-time-head' }, h('h2', { class: 'sheet-title', text }), h('span', { class: 'huts-time-purse', role: 'img', 'aria-label': t('Masz {have}.', { have: timePoints(points) }) }, timePointsArt(22), h('b', { text: formatNumber(points) })));
  }
  // The hourglass; `below`: what stands on its picture.
  const scene = (sand, ...below) => h('div', { class: 'huts-grand huts-grand--glass' }, sand.canvas, below.length > 0 && h('div', { class: 'huts-count-row' }, below));

  // Frames for so many seconds: `draw(share, time)`, then done.
  const play = (seconds, draw) =>
    new Promise((done) => {
      const from = performance.now();
      const ease = (x) => (x < 0.5 ? 2 * x * x : 1 - (2 - 2 * x) ** 2 / 2);
      const frame = () => {
        const time = (performance.now() - from) / 1000;
        draw(ease(Math.min(1, time / seconds)), time + 0.001);
        if (time < seconds) requestAnimationFrame(frame);
        else done();
      };
      requestAnimationFrame(frame);
    });

  function timeSheet() {
    const place = now();
    const free = Boolean(state.user?.testMode) && testModeOn();
    const { hours, most } = place.skip;
    const { points } = timePointsNow();
    const can = Math.max(1, Math.min(most * 60, points));
    // The pictures: the three whiles and the first three things waited for.
    const near = ends(place, serverNow()).slice(0, 3);
    const picks = [...hours.map((count) => ({ minutes: count * 60 })), ...near].sort((a, b) => a.minutes - b.minutes);
    // At first to what comes the soonest, if the points are enough for it.
    let picked = [near[0], ...[...picks].reverse()].find((one) => one && one.minutes <= can) ?? null;
    let minutes = picked?.minutes ?? can;
    const sand = new Hourglass();
    const full = (count) => (count / (most * 60)) ** 0.7;
    const count = h('strong', { class: 'huts-count', 'aria-live': 'off' });
    // Held down they go on by themselves (hold.js).
    const step = (sign, text) => h('button', { type: 'button', class: 'huts-step duration-step', 'aria-label': text, text: sign < 0 ? '−' : '+', onClick: () => choose(minutes + sign) });
    const less = step(-1, t('Mniej'));
    const more = step(1, t('Więcej'));
    const slider = h('input', { type: 'range', class: 'duration-slider skip-slider huts-time-slider', min: 1, step: 1, 'aria-label': t('Ile minut przewinąć'), onInput: () => choose(Number(slider.value)) });
    const medals = picks.map((one) => h('button', { type: 'button', class: 'huts-while', onClick: () => choose(one.minutes, one) }, medal(one), h('small', {})));
    const says = h('p', { class: 'huts-by', 'aria-live': 'polite' });
    const cost = h('b', {});
    const label = h('span', {});
    const button = h('button', { type: 'button', class: 'huts-golden', onClick: (event) => withButton(event.currentTarget, () => go('skip')) }, label, timePointsArt(26), cost);
    const test = free && h('button', { type: 'button', class: 'button button--test', onClick: (event) => withButton(event.currentTarget, () => go('/api/test/skip-glade')) });
    function choose(next, one = null) {
      minutes = Math.max(1, Math.min(most * 60, next));
      picked = one ?? picks.findLast((each) => each.minutes === minutes) ?? null;
      show();
    }
    function show() {
      const lacks = minutes - points;
      // As far as the player can pay, or to what has been tapped beyond it.
      const top = free ? most * 60 : Math.max(can, minutes);
      sand.up = full(minutes);
      sand.draw();
      count.textContent = formatMinutes(minutes);
      slider.max = String(top);
      slider.value = String(minutes);
      slider.setAttribute('aria-valuetext', formatMinutes(minutes));
      slider.style.setProperty('--fill', `${((minutes - 1) / Math.max(1, top - 1)) * 100}%`);
      less.disabled = minutes <= 1;
      more.disabled = minutes >= top;
      medals.forEach((each, index) => {
        const one = picks[index];
        each.classList.toggle('is-on', one === picked);
        each.classList.toggle('is-done', one.minutes <= minutes);
        each.setAttribute('aria-pressed', String(one === picked));
        each.setAttribute('aria-label', `${formatMinutes(one.minutes)}${one.text ? `, ${one.text}` : ''}`);
        each.lastElementChild.textContent = formatMinutes(one.minutes);
      });
      says.textContent = byThen(place, serverNow(), minutes);
      label.textContent = lacks > 0 ? t('Brakuje') : t('Przewiń');
      cost.textContent = formatNumber(lacks > 0 ? lacks : minutes);
      button.disabled = lacks > 0;
      button.classList.toggle('is-short', lacks > 0);
      button.setAttribute('aria-label', lacks > 0 ? t('Brakuje: {points}', { points: timePoints(lacks) }) : `${t('Przewiń: {time}', { time: formatMinutes(minutes) })}, ${timePoints(minutes)}`);
      if (test) test.textContent = t('Pomiń czas za darmo: {time}', { time: formatMinutes(minutes) });
    }
    openSheet(
      head(t('Przewiń czas')),
      place.trouble?.room && h('p', { class: 'huts-asks', text: t('Najpierw zajmij się kłopotem. Dopóki trwa, nikt tam nie pracuje.') }),
      scene(sand, less, count, more),
      slider,
      h('div', { class: 'huts-whiles', role: 'group', 'aria-label': t('Ile przewinąć') }, medals),
      says,
      button,
      // What the points do not buy, said where they are spent.
      h('p', { class: 'huts-time-not', text: t('Rozmów, próśb i odjazdu wozu nie przyspieszysz.') }),
      test && h('div', { class: 'test-tools' }, h('p', { class: 'test-tools-text', text: t('Tryb testowy: za darmo. Po całej dobie przychodzi też nowy dzień, a w poniedziałek odjeżdża wóz.') }), test, h('button', { type: 'button', class: 'quiet-button', text: t('Do odjazdu wozu'), onClick: () => withButton(test, () => go('/api/test/skip-glade', Math.max(1, Math.ceil((place.wagon.leaves - serverNow()) / MINUTE)))) })),
    );
    show();
    // A thing waited for is a minute nearer every minute the window stays open.
    const clock = setInterval(() => {
      if (!count.isConnected) return clearInterval(clock);
      for (const one of near) one.minutes = till(one.until, serverNow());
      if (near.includes(picked)) minutes = picked.minutes;
      show();
    }, 5000);

    // The time goes by before the player's eyes, and then what it brought.
    async function go(what, gone = minutes) {
      const before = now();
      const answer = await change(what, { minutes: gone }, null);
      if (!answer) return;
      playSound('system');
      if (motionOn()) {
        const up = full(gone);
        // The day and the night change sides, once for about half a day.
        const turns = Math.max(1, Math.min(4, Math.round(gone / 720)));
        await play(1 + turns * 0.55, (share, time) => {
          Object.assign(sand, { up: up * (1 - share), down: 0.28 + (0.32 + 0.4 * up) * share, turned: (1 - Math.cos(share * turns * Math.PI)) / 2 });
          sand.draw(time);
        });
      }
      openSheet(
        head(t('Minęło {time}', { time: formatMinutes(gone) })),
        scene(sand),
        h('div', { class: 'huts-brought' }, whatCame(before, now()).map(({ text, art }) => h('p', {}, medal(art), h('span', { text })))),
        h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'button button--world', text: t('Przewiń dalej'), onClick: timeSheet }), h('button', { type: 'button', class: 'button button--system', text: t('Dobrze'), onClick: closeSheet })),
      );
    }
  }

  return { timeSheet };
}
