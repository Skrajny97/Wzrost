// The Mapa za Bramą (src/server/guild-map.js; DECISIONS.md, "Mapa za
// Bramą"): the Brama Wypraw's tab where GUILD_MAP is on. One picture, the
// week's land, with the roads from the Brama to the Serce and a round place
// for each (guild-map-plan.js); under it the place picked, one line and one
// button; under that three small buttons that open sheets: Łupy, Kronika
// mapy and Zasady. A place shows how far the guild is with it by the ring
// around it; those of the character's own band are lit and have their names,
// the others are dim. Whatever waits for the character comes first by
// itself: its chests, its five on the way, the place where it helps most. Who
// goes in that five is seen going, over its words, as on an exploration.
//
// "Dołącz do drużyny" opens the sheet of the five: who is in, what the chest
// holds, the two things to do there, and the button. The words come with
// the answer (data/guilds.json, map.texts). mountGuildMap(container) asks
// for the map and gives { unmount() }.

import { createArena } from './arena.js';
import { areaArtUrl, companionFace, companionSmallFace, formShown, guildBoardArt, mapArt, mapPlaceArt, portraitFace } from './art.js';
import { checkGuildTodo } from './chat-news.js';
import { fill, h, icon } from './dom.js';
import { formatMinutes, timeFormat } from './format.js';
import { preloadGateChest } from './gate-chest-fx.js';
import { mapPlan, roadPath } from './guild-map-plan.js';
import { chestSpot, openGuildChest } from './guild-chest-open.js';
import { lastDay } from './guild-loot.js';
import { giftRoad } from './guild-map-gifts.js';
import { t } from './i18n.js';
import { walkScene } from './scenes.js';
import { OWN_SERVER, serverHere } from './server.js';
import { call, serverNow, state } from './state.js';
import { closeSheet, howItWorks, openSheet, toast, withButton } from './ui.js';

const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ''));
// A deed's name in the middle of a sentence.
const lower = (text) => text.replace(/^./, (first) => first.toLowerCase());
const SEATS = 5;
const DOOR = 100;
const HEART = 'heart';
const HEART_ART = 'gate-of-nav';
const SEAT_ICONS = { taken: 'check', shut: 'lock', free: 'person' };
const SVG = 'http://www.w3.org/2000/svg';
// The last five that came back with nothing and was seen, on this device, on
// each of the game's servers, as each numbers its own.
const seenKey = () => `insight.map.seen${serverHere() === OWN_SERVER ? '' : `.s${serverHere()}`}`;

// The face of one of a five, in a round icon.
const face = (one, big) => {
  const { role, classId, appearance, skin, form, outfit } = one;
  if (role === 'companion') return (big ? companionFace : companionSmallFace)(classId, appearance, form);
  return portraitFace(classId, appearance, { skin, evolution: formShown(one), outfit });
};

export function mountGuildMap(container) {
  let view = null;
  // What is under the map: a place's id, the Serce, or a chest (its key).
  let picked = null;
  let gone = false;
  let clock = null;
  // The sheet of a five on show, drawn anew with each answer.
  let redraw = null;
  const body = h('div', { class: 'guild-gate guild-map' }, h('section', { class: 'card' }, h('p', { class: 'muted', text: t('Wczytywanie…') })));
  container.append(body);

  function show(next) {
    if (gone) return;
    view = next;
    render();
    redraw?.();
  }

  const refresh = () =>
    call('GET', '/api/guild/map').then(show, () => {});

  // An hour as the page writes it, midnight in a word.
  const hour = (ms) => (view.map && ms === view.map.midnight ? view.texts.midnight : timeFormat.format(new Date(ms)));

  // --- What is on the map ---------------------------------------------------

  const placeOf = (id) => view.map.places.find((place) => place.id === id);
  const doorOf = () => view.map.heart.doors.find((door) => door.own);
  const isDoor = (id) => id >= DOOR;
  const spotOf = (id) => (isDoor(id) ? HEART : id);
  const sunday = () => view.map.day === 6;
  // The five that waits at a place, and the character's own ones of now.
  const waitingAt = (id) => view.map.fives.find((five) => five.place === id && five.state === 'waiting' && five.people.length < SEATS);
  const ownNow = () => view.map.fives.filter((five) => five.own && five.state !== 'home').sort((a, b) => Number(a.state === 'road') - Number(b.state === 'road'));
  const keyOf = (chest) => `chest:${chest.great ? chest.week : chest.five}`;

  // The last own five home that brought nothing, until something else is
  // picked or the next one goes.
  function lostNow() {
    const last = view.map.fives.filter((five) => five.own && five.state === 'home').sort((a, b) => b.backAt - a.backAt || b.id - a.id)[0];
    if (!last || last.won) return null;
    let seen = null;
    try {
      seen = Number(localStorage.getItem(seenKey()));
    } catch {
      // Shown again, then.
    }
    return seen === last.id ? null : last;
  }
  function seenLost(five) {
    try {
      localStorage.setItem(seenKey(), String(five.id));
    } catch {
      // It shows once more the next time.
    }
  }

  // What stands under the map: what was picked, else a chest, a five that
  // came back with nothing, the own five of now, else the place shown first.
  function shown() {
    const { map, chests } = view;
    if (typeof picked === 'string' && picked !== HEART) {
      const chest = chests.find((one) => keyOf(one) === picked);
      if (chest) return { chest };
    }
    if (picked === HEART) return { heart: true };
    if (typeof picked === 'number' && placeOf(picked)) return { place: placeOf(picked) };
    if (chests.length > 0) return { chest: chests[0] };
    const lost = lostNow();
    if (lost) return isDoor(lost.place) ? { heart: true, lost } : { place: placeOf(lost.place), lost };
    const own = ownNow()[0];
    if (own) return isDoor(own.place) ? { heart: true } : { place: placeOf(own.place) };
    if (map.advice === null) return { heart: true };
    return isDoor(map.advice) ? { heart: true } : { place: placeOf(map.advice) };
  }

  function pick(next) {
    const lost = lostNow();
    if (lost) seenLost(lost);
    picked = next;
    render();
  }

  // --- The picture ----------------------------------------------------------

  // A place on the picture: its circle in a ring that fills with the guild's
  // work there, and the name of the character's own ones.
  function spotPart({ id, at, art = null, state, ring = null, own = false, name = null, line = null, mark = null, label }) {
    const now = shown();
    const on = id === HEART ? Boolean(now.heart) : now.place?.id === id;
    return h(
      'li',
      { class: `gmap-spot gmap-spot--${state}${own ? ' gmap-spot--own' : ''}${id === HEART ? ' gmap-spot--heart' : ''}${at.x < 18 ? ' gmap-spot--left' : at.x > 82 ? ' gmap-spot--right' : ''}`, vars: { '--x': `${at.x.toFixed(2)}%`, '--y': `${at.y.toFixed(2)}%`, ...(ring !== null && { '--ring': String(ring) }) } },
      h(
        'button',
        { type: 'button', class: 'gmap-place', 'aria-pressed': String(on), 'aria-label': label, onClick: () => pick(id) },
        h('span', { class: 'gmap-ring' }, h('span', { class: 'gmap-art', style: art ? { backgroundImage: art } : {} }), mark),
      ),
      name && h('span', { class: 'gmap-plate', 'aria-hidden': 'true' }, h('span', { class: 'gmap-plate-name', text: name }), line),
    );
  }

  // Five dots: the seats taken in a five that waits.
  const pips = (count) => h('span', { class: 'gmap-pips' }, Array.from({ length: SEATS }, (_, index) => h('i', { class: index < count ? 'is-on' : '' })));

  function placeSpot(place, at) {
    const { texts, map } = view;
    if (place.state === 'fog') return spotPart({ id: place.id, at, state: 'fog', mark: h('span', { class: 'gmap-unknown', text: '?' }), label: texts.states.fog });
    const { guild, chest } = place.deeds;
    const five = waitingAt(place.id);
    const away = map.fives.find((one) => one.place === place.id && one.state === 'road');
    const shut = place.state === 'near';
    const mine = ownNow().some((one) => one.place === place.id);
    const small = five ? pips(five.people.length) : away ? h('span', { class: 'gmap-plate-line', text: texts.away2 }) : guild.need > 1 ? h('span', { class: 'gmap-plate-line gmap-plate-count', text: `${guild.done}/${guild.need}` }) : null;
    const stateText = place.opened ? (place.state === 'done' ? texts.states.done : texts.states.opened) : texts.states[place.state];
    return spotPart({
      id: place.id,
      at,
      art: mapPlaceArt(place.kind),
      state: place.state === 'done' ? 'done' : place.opened ? 'opened' : place.state,
      ring: shut ? null : guild.done / guild.need,
      own: place.own,
      // The names of the places it can open now; the others say theirs when
      // picked, so no two names meet.
      name: place.own && !shut && (!place.opened || mine) ? place.name : null,
      line: small,
      mark: shut ? icon('lock', { size: 18 }) : place.opened ? h('span', { class: 'gmap-check' }, icon('check', { size: 14 })) : null,
      label: `${place.name}, ${place.levels}, ${stateText}${chest.done < chest.need || shut ? '' : `, ${lower(texts.leftNone)}`}`,
    });
  }

  function heartSpot(at) {
    const { map, texts } = view;
    const { heart } = map;
    const fallen = heart.doors.filter((door) => door.fallen).length;
    const all = heart.doors.length > 0 && fallen === heart.doors.length;
    const state = all ? 'fallen' : heart.reached ? 'reached' : 'sealed';
    // Its doors, once they may fall.
    const line = heart.doors.length > 1 && (sunday() || fallen > 0) ? h('span', { class: 'gmap-pips' }, heart.doors.map((door) => h('i', { class: door.fallen ? 'is-on' : '' }))) : null;
    return spotPart({
      id: HEART,
      at,
      art: areaArtUrl(HEART_ART),
      state,
      own: true,
      name: texts.heart,
      line,
      mark: all ? h('span', { class: 'gmap-check' }, icon('check', { size: 14 })) : null,
      label: `${texts.heart}, ${all ? texts.allFallen : heart.reached ? texts.heartOpen : texts.states.shut}`,
    });
  }

  // The roads: whole where the way is open, dotted where it leads to a place
  // to open now, faint beyond.
  function roadsPart(plan) {
    const { places, heart } = view.map;
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('class', 'gmap-roads');
    svg.setAttribute('viewBox', '0 0 100 100');
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('aria-hidden', 'true');
    // Each on a dark edge, so it is seen on light sand and snow too.
    const add = (from, to, kind, turn) => {
      for (const layer of ['under', kind]) {
        const path = document.createElementNS(SVG, 'path');
        path.setAttribute('d', roadPath(from, to, turn));
        path.setAttribute('class', `gmap-road gmap-road--${layer}`);
        svg.append(path);
      }
    };
    for (const place of places) {
      const before = places.find((one) => one.id === place.after);
      const at = plan.spot(place.road, place.row);
      const from = before ? plan.spot(before.road, before.row) : plan.gate;
      const reach = before ? before.opened : true;
      add(from, at, reach ? (place.opened ? 'open' : 'next') : 'far', (place.row + place.road) % 2 === 0 ? 1 : -1);
      if (heart.doors.length > 0 && !places.some((one) => one.after === place.id)) add(at, plan.heart, place.opened ? 'open' : 'far', place.road % 2 === 0 ? -1 : 1);
    }
    return svg;
  }

  function landPart() {
    const { map, texts } = view;
    const rows = Math.max(...map.places.map((place) => place.row)) + 1;
    const layers = [false, true].map((wide) => {
      const plan = mapPlan({ roads: map.roads, rows, wide });
      return h(
        'div',
        { class: `gmap-layer gmap-layer--${wide ? 'wide' : 'tall'}` },
        roadsPart(plan),
        h('img', { class: 'gmap-gate', src: guildBoardArt('guild-gate'), alt: '', width: 64, height: 48, style: { left: `${plan.gate.x}%`, top: `${plan.gate.y}%` }, draggable: 'false' }),
        h('ol', { class: 'gmap-spots', 'aria-label': filled(texts.sub, { day: map.day + 1 }) }, map.places.map((place) => placeSpot(place, plan.spot(place.road, place.row))), map.heart.doors.length > 0 && heartSpot(plan.heart)),
      );
    });
    return h('div', { class: `gmap-land${rows > 3 ? ' gmap-land--long' : ''}`, vars: { '--land': `url("${mapArt(map.land.id)}")` }, 'data-guide': 'guild-map-week' }, layers);
  }

  // --- Under the map --------------------------------------------------------

  // Who is in a five: those who sat down, and null for each seat still free.
  // Once the own one has set out nobody can sit down any more: then everybody
  // who went, the echoes and the companions too.
  const seatsOf = ({ people, way }) => way?.crew ?? Array.from({ length: SEATS }, (_, index) => people[index] ?? null);
  const roundFace = (one, { big = false } = {}) =>
    h('span', { class: `gmap-face${big ? ' gmap-face--big' : ''}${one ? '' : ' gmap-face--free'}${one?.own ? ' gmap-face--own' : ''}` }, one ? (face(one, big) ?? icon('person', { size: 20 })) : icon('plus', { size: big ? 20 : 12 }));
  const faces = (five) => h('span', { class: 'gmap-faces', 'aria-hidden': 'true' }, seatsOf(five).map((one) => roundFace(one)));
  // One of them with its name, and its class level under it; an echo and a
  // companion are said to be one.
  function chair(one) {
    const { texts } = view;
    const about = one && (one.role === 'companion' ? texts.companion : one.role === 'echo' ? `${one.level} · ${texts.echo}` : String(one.level));
    return h('li', { class: `gmap-chair${one ? '' : ' gmap-chair--free'}` }, roundFace(one, { big: true }), h('span', { class: 'gmap-chair-name', text: one?.name ?? texts.free }), about && h('span', { class: 'gmap-chair-level', text: about }));
  }

  // On Sunday, over the place: the two seats of the day, said plainly, and
  // whether each is taken.
  function sundayPart() {
    const { map, texts } = view;
    if (!sunday() || map.heart.doors.length === 0 || map.heart.doors.every((door) => door.fallen)) return null;
    const over = map.doorBy === null;
    const line = over ? (map.heart.reached ? texts.sundayDone : texts.sundayOver) : map.heart.reached ? texts.sundayLine : texts.sundayShut;
    // Its own door down already: nothing more to do there.
    const fallen = Boolean(doorOf()?.fallen) && !map.seats.door;
    const seat = (name, taken, shut, down = false) =>
      h('li', { class: `gmap-seat${taken || down ? ' is-taken' : ''}` }, icon(SEAT_ICONS[taken || down ? 'taken' : shut ? 'shut' : 'free'], { size: 16 }), h('span', { text: name }), h('span', { class: 'gmap-seat-state', text: down ? texts.states.fallen : taken ? texts.seatTaken : shut ? texts.seatShut : texts.seatFree }));
    return h('div', { class: 'gmap-sunday' }, h('p', { text: line }), !over && h('ul', { class: 'gmap-seats' }, seat(texts.sundayPlace, map.seats.place, false), seat(texts.sundayDoor, map.seats.door, !map.heart.reached, fallen)));
  }

  // Told anew every quarter of a minute while a five is on its way.
  const awayText = (five) => filled(view.texts.mineAway, { time: formatMinutes(Math.max(1, Math.ceil((five.backAt - serverNow()) / 60000))), until: hour(five.backAt) });

  const button = (text, onClick, props = {}) => h('button', { type: 'button', class: 'button button--system', text, onClick, ...props });

  function chestPart(chest) {
    const { texts } = view;
    return infoPart({
      title: chest.great ? chest.name : filled(chest.second ? texts.chestTwo : texts.chestFrom, { place: chest.name }),
      lines: [[chest.great ? chest.holds : isDoor(chest.place) ? texts.doorWon : texts.wonLine, chest.until && filled(texts.chestUntil, { until: lastDay(chest.until) })].filter(Boolean).join(' ')],
      action: button(chest.second ? texts.claimTwo : texts.claim, (event) => withButton(event.currentTarget, () => claim(chest, event.currentTarget))),
      aside: chest.five && quiet(texts.watch, () => tripSheet(chest.five)),
    });
  }

  const quiet = (text, onClick) => h('button', { type: 'button', class: 'quiet-button gate-link', text, onClick });

  function infoPart({ title, five = null, lines, action = null, aside = null }) {
    return h(
      'div',
      { class: 'gmap-info' },
      h('div', { class: 'gmap-info-text' }, h('div', { class: 'gmap-head' }, h('h2', { class: 'gate-name', text: title }), five && faces(five)), lines.filter(Boolean).map((line) => (typeof line === 'string' ? h('p', { class: 'gate-line', text: line }) : line))),
      (action || aside) && h('div', { class: 'gmap-info-do' }, action, aside),
    );
  }

  // Everybody who went in the own five, side by side over the week's land, as on
  // an exploration (scenes.js; the author, 25.12.2026: „brakuje takiego ekranu
  // jak w Eksploracji ze wszyscy ida obok siebie”): the character ahead, as it
  // looks now, and the rest as they set out; seen from as far as it takes for
  // nobody to be over anybody (`clear`).
  function wayPart({ way }) {
    if (!way) return null;
    const mates = way.crew.filter((one) => one.role === 'companion');
    const others = way.crew.filter((one) => one.role !== 'companion' && !one.own);
    const scene = walkScene({ regionId: view.map.land.id, areaId: way.areaId, party: { walkers: others }, companions: mates }, state.character, { clear: true, width: body.clientWidth - 2 });
    return scene && h('div', { class: 'gmap-way' }, scene.element);
  }

  // The character's own five under the map: its line, its button and, once it is
  // on its way, the scene.
  function ownPart(five, title) {
    const { texts } = view;
    const line = h('p', { class: 'gate-line', text: five.state === 'waiting' ? filled(texts.mineWaits, { until: hour(five.leavesBy) }) : awayText(five) });
    if (five.state === 'road') {
      clock = setInterval(() => {
        if (serverNow() >= five.backAt) {
          clearInterval(clock);
          picked = null;
          refresh();
          checkGuildTodo({ now: true });
        } else line.textContent = awayText(five);
      }, 15000);
    }
    return [wayPart(five), infoPart({ title, five, lines: [line], action: button(texts.mine, () => fiveSheet(five.place)) })];
  }

  function placePart(place, lost) {
    const { texts, map } = view;
    const meta = [place.levels, texts.hours, place.danger].filter(Boolean).join(' · ');
    if (lost) return infoPart({ title: place.name, lines: [texts.lostLine], action: place.seat?.can ? button(texts.seat, () => fiveSheet(place.id)) : null, aside: quiet(texts.watch, () => tripSheet(lost.id)) });
    if (place.state === 'fog') return infoPart({ title: texts.states.fog.replace(/^./, (first) => first.toUpperCase()), lines: [texts.inFog] });
    const own = ownNow().find((five) => five.place === place.id);
    if (own) return ownPart(own, place.name);
    if (place.state === 'near') return infoPart({ title: place.name, lines: [meta, filled(texts.shutAfter, { place: placeOf(place.after)?.name ?? texts.states.fog })] });
    const five = waitingAt(place.id);
    const work = place.opened ? null : filled(texts.workLine, { deed: lower(place.deeds.guild.name), done: place.deeds.guild.done, need: place.deeds.guild.need });
    // Late on Sunday the words over it say already that nobody goes today.
    const told = sunday() && map.doorBy === null && !map.heart.doors.every((door) => door.fallen);
    const why = place.own && !place.seat.can && !told ? place.seat.why : null;
    return infoPart({
      title: place.name,
      five,
      lines: [meta, why ?? work ?? (place.state === 'done' ? texts.allDone : filled(texts.chestLine, { left: place.deeds.chest.need - place.deeds.chest.done })), !place.own && five && filled(texts.waits, { until: hour(five.leavesBy) })],
      action: place.seat?.can ? button(texts.seat, () => fiveSheet(place.id)) : null,
      aside: null,
    });
  }

  function heartPart(lost) {
    const { texts, map } = view;
    const { heart } = map;
    if (heart.doors.length === 0) return infoPart({ title: texts.heart, lines: [texts.heartNone] });
    const door = doorOf();
    const own = ownNow().find((five) => isDoor(five.place));
    if (own) return ownPart(own, texts.heart);
    const fallen = heart.doors.filter((one) => one.fallen).length;
    const count = fallen > 0 && filled(texts.doors, { fallen, doors: heart.doors.length });
    const all = fallen === heart.doors.length;
    const line = lost ? texts.lostDoor : all ? texts.allFallen : heart.reached ? (sunday() ? null : texts.heartOpen) : sunday() ? null : texts.heartFar;
    return infoPart({
      title: texts.heart,
      five: door?.seat?.can ? waitingAt(door.id) : null,
      lines: [[door && `${door.levels}`, texts.hours, heart.danger].filter(Boolean).join(' · '), [count, line].filter(Boolean).join('. ').replace('!.', '!').replace(/\.\./g, '.'), heart.weaker > 0 && !all && !count && filled(texts.heartWeaker, { percent: heart.weaker }), sunday() && heart.reached && !door?.seat?.can && !all && door?.seat?.why],
      action: door?.seat?.can ? button(texts.seat, () => fiveSheet(door.id)) : null,
      aside: lost ? quiet(texts.watch, () => tripSheet(lost.id)) : null,
    });
  }

  // --- The sheet of a five --------------------------------------------------

  // Its seats, or once it has set out everybody who went, what its chest holds,
  // the two things to do at the place, and the button: to sit down, or, for who
  // sits there, to change the vote and to give the seat back while it waits.
  function fiveSheet(id) {
    const { texts } = view;
    let vote = null;
    const box = h('div', { class: 'gmap-sheet' });

    async function sit(event) {
      const answer = await withButtonValue(event.currentTarget, () => call('POST', '/api/guild/map/seat', { place: id, vote: isDoor(id) ? 'guild' : (vote ?? 'guild') }));
      if (!answer) return;
      checkGuildTodo({ now: true });
      const five = answer.map.fives.filter((one) => one.own && one.place === id && one.state !== 'home').at(-1);
      picked = spotOf(id);
      show(answer);
      if (five?.state === 'road') {
        closeSheet();
        toast(filled(texts.off, { until: hour(five.backAt) }));
      } else toast(texts.sat);
    }
    async function choose(next, five, event) {
      vote = next;
      if (!five) return draw();
      const answer = await withButtonValue(event.currentTarget, () => call('POST', '/api/guild/map/vote', { five: five.id, vote: next }));
      if (answer) show(answer);
    }
    async function leave(five, event) {
      const answer = await withButtonValue(event.currentTarget, () => call('POST', '/api/guild/map/leave', { five: five.id }));
      if (!answer) return;
      checkGuildTodo({ now: true });
      show(answer);
    }

    function draw() {
      const { map } = view;
      const door = isDoor(id) ? map.heart.doors.find((one) => one.id === id) : null;
      const place = door ? null : placeOf(id);
      const own = map.fives.find((five) => five.own && five.place === id && five.state !== 'home');
      const five = own ?? waitingAt(id) ?? { people: [] };
      const chosen = own?.vote ?? vote ?? (place && place.deeds.guild.done >= place.deeds.guild.need ? 'chest' : 'guild');
      vote = chosen;
      const by = own?.leavesBy ?? five.leavesBy ?? (door ? map.doorBy : map.leavesBy);
      const deed = (kind) => {
        const about = place.deeds[kind];
        const left = about.need - about.done;
        const voters = five.people.filter((one) => one.vote === kind);
        const fixed = own ? !own.canVote : false;
        return h(
          'button',
          { type: 'button', class: 'gmap-deed', role: 'radio', 'aria-checked': String(chosen === kind), disabled: left <= 0 || fixed, onClick: (event) => choose(kind, own, event) },
          h('span', { class: 'gmap-deed-top' }, h('span', { class: 'gmap-deed-name', text: about.name }), h('span', { class: 'gmap-faces', 'aria-hidden': 'true' }, voters.map((one) => roundFace(one)))),
          h('span', { class: 'gmap-deed-text', text: about.text }),
          h('span', { class: 'gmap-deed-left', text: left <= 0 ? (kind === 'guild' ? texts.worked : texts.leftNone) : kind === 'guild' ? filled(texts.work, { done: about.done, need: about.need }) : filled(texts.left, { left }) }),
        );
      };
      fill(
        box,
        h('h2', { class: 'sheet-title', text: door ? texts.heart : place.name }),
        h('p', { class: 'gmap-sheet-meta', text: [(door ?? place).levels, texts.hours, door ? map.heart.danger : place.danger].join(' · ') }),
        h('ul', { class: 'gmap-chairs' }, seatsOf(five).map(chair)),
        h('p', { class: 'gmap-sheet-line', text: door ? map.heart.great : view.holds }),
        door && h('p', { class: 'gmap-sheet-line', text: [filled(texts.greatPart, { fallen: map.heart.doors.filter((one) => one.fallen).length, doors: map.heart.doors.length }), map.heart.short && texts.greatShort].filter(Boolean).join(' ') }),
        place && h('h3', { class: 'gmap-sheet-title', text: texts.deedTitle }),
        place && h('div', { class: 'gmap-deeds', role: 'radiogroup', 'aria-label': texts.deedTitle }, deed('guild'), deed('chest')),
        !own && h('button', { type: 'button', class: 'button button--system', text: texts.seat, onClick: sit }),
        own?.state === 'road'
          ? h('p', { class: 'gmap-sheet-line', text: awayText(own) })
          : h('p', { class: 'gmap-sheet-line', text: [filled(own ? texts.mineWaits : texts.leaves, { until: hour(by) }), place && texts.tie].filter(Boolean).join(' ') }),
        own?.state === 'waiting' && h('div', { class: 'gate-links' }, h('button', { type: 'button', class: 'quiet-button gate-link', text: texts.leave, onClick: (event) => leave(own, event) })),
      );
    }

    draw();
    // Drawn anew with each answer while it is open; a place no longer to sit
    // at (another map, another guild) closes it.
    redraw = () => {
      if (!box.isConnected) return void (redraw = null);
      if (!view.map || (isDoor(id) ? !view.map.heart.doors.some((one) => one.id === id) : !placeOf(id))) return closeSheet();
      draw();
    };
    openSheet(box).addEventListener('close', () => (redraw = null), { once: true });
  }

  // withButton for a call whose answer is needed: null when it failed (the
  // words are said by withButton).
  async function withButtonValue(element, action) {
    let value = null;
    await withButton(element, async () => {
      value = await action();
    });
    return value;
  }

  // --- Chests, fights and the other sheets ----------------------------------

  async function claim(chest, from) {
    const spot = chestSpot(from);
    const answer = await call('POST', '/api/guild/map/claim', chest.great ? { week: chest.week } : { five: chest.five });
    checkGuildTodo({ now: true });
    picked = null;
    show(answer);
    const { chest: held, character } = answer;
    // The item of a round number has its place on that number's card.
    const own = held.items.filter((one) => one.id !== held.round?.item);
    openGuildChest({
      line: chest.great ? chest.name : filled(chest.second ? view.texts.chestTwo : view.texts.chestFrom, { place: chest.name }),
      held: { ...held, item: own[0] ?? null, more: own.slice(1), goods: [] },
      character,
      chest: chest.great ? 'week' : 'day',
      from: spot,
      words: view.texts.opening,
    });
  }

  // What a five did at its place: what it chose, or the other thing when
  // nothing was left of that.
  const didText = (five) => (five.did ? filled(five.swapped ? view.texts.swapped : five.own ? view.texts.did : view.texts.choice, { deed: lower(five.did) }) : null);

  async function tripSheet(id) {
    const trip = await call('GET', `/api/guild/map/trip?five=${id}`).catch((error) => void toast(error.message));
    if (!trip) return;
    const { texts, map, chests } = view;
    const five = map?.fives.find((one) => one.id === id);
    const name = five?.name ?? chests.find((one) => one.five === id)?.name ?? texts.heart;
    const stage = h('div', { class: 'gmap-fight' });
    let arena = null;
    let on = 0;
    const tabs = h('div', { class: `segmented${trip.fights.length === 3 ? ' segmented--three' : ''} gmap-fights` });
    function play(index) {
      on = index;
      arena?.stop();
      const fight = trip.fights[index];
      arena = createArena(fight, { autoplay: index === 0 ? 'visible' : 'now', board: map?.land.board ?? null });
      // A pack that stands all in one field takes the whole row, three
      // beside each other, instead of one column down the sheet.
      for (const [side, units] of [['enemy', fight.enemies], ['ally', fight.allies]]) {
        const alone = new Set(units.map((unit) => unit.position)).size === 1 && !fight.events.some((event) => event.kind === 'summon');
        arena.element.querySelector(`.arena-row--${side}`).classList.toggle('gmap-pack', alone);
      }
      fill(stage, arena.element);
      fill(tabs, trip.fights.map((fight, at) => h('button', { type: 'button', class: 'segmented-option', 'aria-pressed': String(at === on), text: fight.kind === 'guard' ? texts.guardFight : filled(texts.fight, { number: at + 1 }), onClick: () => play(at) })));
    }
    play(0);
    openSheet(
      h('h2', { class: 'sheet-title', text: filled(trip.won ? texts.won : texts.lost, { place: name }) }),
      five?.won && (five.did || !isDoor(five.place)) && h('p', { class: 'gmap-sheet-line', text: didText(five) ?? texts.usual }),
      h('ul', { class: 'gmap-chairs' }, trip.crew.map(chair)),
      trip.fights.length > 1 && tabs,
      stage,
    ).addEventListener('close', () => arena?.stop(), { once: true });
  }

  function lootSheet() {
    const { texts, map, holds, chests, road } = view;
    openSheet(
      h('h2', { class: 'sheet-title', text: texts.loot }),
      chests.length > 0 &&
        h(
          'ul',
          { class: 'gmap-list' },
          chests.map((chest) => h('li', {}, h('span', { text: chest.great ? chest.name : filled(chest.second ? texts.chestTwo : texts.chestFrom, { place: chest.name }) }), h('button', { type: 'button', class: 'button button--system button--small', text: texts.claim, onClick: (event) => withButton(event.currentTarget, () => claim(chest, event.currentTarget)) }))),
        ),
      holds && h('p', { class: 'gmap-sheet-line', text: holds }),
      map?.heart.great && h('p', { class: 'gmap-sheet-line', text: [map.heart.great, map.heart.short && texts.greatShort].filter(Boolean).join(' ') }),
      road && giftRoad(road, texts),
    );
  }

  // The week's fives that came home, the last first.
  function chronicleSheet() {
    const { texts, map } = view;
    const home = map.fives.filter((five) => five.state === 'home').sort((a, b) => b.backAt - a.backAt || b.id - a.id);
    const day = new Intl.DateTimeFormat(document.documentElement.lang === 'en' ? 'en-GB' : 'pl-PL', { weekday: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Warsaw' });
    openSheet(
      h('h2', { class: 'sheet-title', text: texts.chronicle }),
      home.length === 0
        ? h('p', { class: 'muted', text: texts.none })
        : h(
            'ol',
            { class: 'gmap-chronicle' },
            home.map((five) =>
              h(
                'li',
                { class: five.won ? '' : 'is-lost' },
                h('p', { class: 'gmap-chronicle-title', text: filled(five.won ? (isDoor(five.place) ? texts.doorWon : texts.won) : isDoor(five.place) ? texts.doorLost : texts.lost, { place: five.name }) }),
                h('p', { class: 'gmap-chronicle-line', text: [day.format(new Date(five.backAt)), didText(five), five.people.map((one) => one.name).join(', ')].filter(Boolean).join(' · ') }),
                h('button', { type: 'button', class: 'quiet-button gate-link', text: texts.watch, onClick: () => tripSheet(five.id) }),
              ),
            ),
          ),
    );
  }

  const rulesSheet = () => openSheet(h('h2', { class: 'sheet-title', text: view.texts.title }), h('ul', { class: 'gate-rules' }, view.texts.how.map((line) => h('li', { text: line }))));

  // --- The page -------------------------------------------------------------

  function render() {
    const { map, texts, chests, noGuild } = view;
    clearInterval(clock);
    if (!map) {
      const chest = chests[0];
      fill(body, h('section', { class: 'card' }, h('p', { text: noGuild }), howItWorks(null, texts.how)), chest && h('section', { class: 'card gmap-card' }, chestPart(chest)));
      return;
    }
    const now = shown();
    const away = ownNow().some((five) => five.way);
    fill(
      body,
      h('section', { class: `card gmap-card${away ? ' gmap-card--away' : ''}`, 'aria-label': texts.title }, landPart(), sundayPart(), now.chest ? chestPart(now.chest) : now.heart ? heartPart(now.lost) : placePart(now.place, now.lost)),
      h('div', { class: 'gate-links' }, quiet(texts.loot, lootSheet), quiet(texts.chronicle, chronicleSheet), quiet(texts.rules, rulesSheet)),
    );
    for (const chest of chests) preloadGateChest(chest.great ? 'week' : 'day');
  }

  call('GET', '/api/guild/map').then(show, (error) => {
    if (!gone) fill(body, h('section', { class: 'card' }, h('p', { text: error.message })));
  });

  return {
    unmount() {
      gone = true;
      clearInterval(clock);
      body.remove();
    },
  };
}
