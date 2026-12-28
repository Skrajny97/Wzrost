// The Brama Wypraw with teams, roles and a leader (src/server/guild-teams.js;
// DECISIONS.md, „Mapa za Bramą: drużyny z rolami, dowódcą i własną wyprawą”;
// the author accepted its screens on 27.12.2026: 3729–3732), in place of the
// map of the whole guild (guild-map.js) where GUILD_TEAMS is on. Every team has
// a trip of its own along the road of the week's land, and on Sunday one boss
// waits in the Serce for all of them.
//
// The picture is always the week's land with its road, from the Brama on the
// left to the Serce on the right; a five always stands in the same order,
// each seat under the name of its role. Under the picture there is one thing
// to do:
// - without a team, a card for each one with a seat that fits (the seat is
//   lit) and "Zgłoś się"; the other teams in a line each;
// - in a team, the place it goes to next with its guardian, the five and,
//   for the leader, who asks to join and "Wyruszamy"; once it is on its way,
//   the five walking (scenes.js) and the vote for what to do there;
// - with the road passed and on Sunday the boss, who attacks it, and after
//   the fight the reward and each team's part.
// Chests that wait stand over all of it, the other teams under the own one. A
// tap on a face opens its profile; in the own team it is also where the
// leader sends somebody away and anybody leaves. On a wide screen the
// picture stands beside the rest (styles.css, .gteam).
//
// The words come with the answer (data/guilds.json, map.teams.texts), and the
// page asks again each minute, for who came to the team or asked to.

import { areaArtUrl, gateArt, gateChestSprite, guildBoardArt, itemSprite, landArt, mapArt, mapPlaceArt, monsterSprite } from './art.js';
import { checkGuildTodo } from './chat-news.js';
import { fill, h, icon } from './dom.js';
import { formatMinutes, formatNumber, timeFormat } from './format.js';
import { preloadGateChest } from './gate-chest-fx.js';
import { bar, lastDay } from './guild-loot.js';
import { giftRoad } from './guild-map-gifts.js';
import { roadPath } from './guild-map-plan.js';
import { chestLine, claimChest, filled, roundFace, tripSheet } from './guild-trips.js';
import { t } from './i18n.js';
import { openProfile } from './profile.js';
import { walkScene } from './scenes.js';
import { sharp } from './sharp.js';
import { call, serverNow, state } from './state.js';
import { closeSheet, confirmAction, howItWorks, openSheet, toast, withButton } from './ui.js';

// A word of one letter goes with the next one to its line, and a number with
// what it counts.
const bound = (text) => text.replace(/(^|[\s(])([aiouwzAIOUWZ]) /g, '$1$2\u00a0').replace(/(\d) (?=(?:h|min|z)\b)/g, '$1\u00a0');
const lower = (text) => text.replace(/^./, (first) => first.toLowerCase());
const SVG = 'http://www.w3.org/2000/svg';
const HEART_ART = 'gate-of-nav';
const MINUTE = 60000;
// The seats of a five in their order (data/guilds.json, map.teams.seats).
const SEATS = ['guard', 'healer', 'attack', 'attack', 'attack'];
// How a team stands before Sunday's fight, the nearest to it first.
const STATES = ['ready', 'away', 'guard', 'healer', 'attack', 'road', 'late'];
const ROLE_ICONS = { guard: 'shield', healer: 'heart', attack: 'sword' };
// From here on the picture stands beside the parts (styles.css, @container).
const WIDE = 898;
// Where the road's ends and its places stand on the picture, in hundredths
// of it: left to right, up and down by turns, the last one down, under the
// Serce's name.
const GATE = { x: 10, y: 62 };
const HEART = { x: 88, y: 57 };
const isUp = (index, all) => (all - index) % 2 === 0;
const spotAt = (index, all) => ({ x: GATE.x + ((HEART.x - GATE.x) * (index + 1)) / (all + 1), y: isUp(index, all) ? 33 : 66 });

export function mountGuildTeams(container) {
  let view = null;
  let shown = '';
  let gone = false;
  let clock = null;
  // The lines that tell how long is left: what writes each anew.
  let ticking = [];
  // The five walking, kept while its page is drawn anew.
  let scene = null;
  // The sheet of the own team on show, drawn anew with each answer.
  let redraw = null;
  const body = h('div', { class: 'gteam' }, h('section', { class: 'card' }, h('p', { class: 'muted', text: t('Wczytywanie…') })));
  container.append(body);

  function show(next) {
    if (gone) return;
    // Nothing new: nothing moves under the player's finger. The chance comes on
    // its own (chanceLine).
    const said = JSON.stringify([next.week, next.chests, next.road], (key, value) => (key === 'chance' ? undefined : value));
    view = next;
    if (said === shown) return;
    shown = said;
    render();
    redraw?.();
  }
  const refresh = () => call('GET', '/api/guild/map').then(show, () => {});

  // A tap that changes a team: its answer is the page anew.
  const tap = (name, sent = {}) =>
    call('POST', `/api/guild/team/${name}`, sent).then((answer) => {
      checkGuildTodo({ now: true });
      show(answer);
      return answer;
    });
  // What a button does (`work`, with the button itself). What another's tap
  // made impossible leaves an old page behind the refusal, so it comes anew.
  const doing = (work) => ({ currentTarget }) =>
    withButton(currentTarget, async () => {
      try {
        await work(currentTarget);
      } catch (error) {
        refresh();
        throw error;
      }
    });

  const hour = (ms) => timeFormat.format(new Date(ms));
  // The moment who asked comes in and a team goes by itself, in words.
  const dueText = () => (view.week.due === view.week.midnight ? view.texts.midnight : filled(view.texts.at, { until: hour(view.week.due) }));
  const timeTo = (ms) => formatMinutes(Math.max(1, Math.ceil((ms - serverNow()) / MINUTE)));

  // --- Small parts ------------------------------------------------------------

  const part = (name, ...children) => h('div', { class: `gteam-part gteam-part--${name}` }, ...children);
  const button = (text, onClick, kind = 'system') => h('button', { type: 'button', class: `button button--${kind}`, text, onClick });
  const small = (text, onClick, kind = 'system') => button(text, onClick, `${kind} button--small`);
  const quiet = (text, onClick) => h('button', { type: 'button', class: 'quiet-button', text, onClick });
  const title = (text) => h('h2', { class: 'gteam-title', text });
  const line = (text, muted = true) => h('p', { class: muted ? 'gate-line' : 'gteam-line', text: bound(text) });
  // A line told anew as the time goes.
  function timed(element, text) {
    const write = () => {
      element.textContent = bound(text());
    };
    write();
    ticking.push(write);
    return element;
  }
  const crown = (size) => icon('crown', { size });
  const roleFace = (one, role, big = false) => roundFace(one, { big, free: view.week?.anyone ? 'person' : ROLE_ICONS[role] });
  const faces = (seats) => h('span', { class: 'gmap-faces', 'aria-hidden': 'true' }, seats.map((one, index) => roleFace(one, SEATS[index])));
  const levelsText = ({ from, to }) => filled(from === to ? view.texts.level : view.texts.levels, { from, to });

  // --- A five -------------------------------------------------------------------

  // A tap on somebody in a team: the own one's sheet has more than the profile.
  function personTap(one, own) {
    if (own && one.own) return leaveTeam();
    if (own && view.week.own.leads) return personSheet(one);
    return openProfile(one.name).catch((error) => toast(error.message));
  }

  // A five under the names of its roles, or without them where every seat is for
  // anybody: each with its name and class level, the own team's leader with a
  // crown; a free seat says whom it waits for.
  // `lit`: the seat that waits for the player, or that nobody can take.
  function five(seats, { lead = -1, lit = -1, own = false, lacking = false } = {}) {
    const { texts } = view;
    const role = (id) => h('li', { class: `gteam-role gteam-role--${id}` }, h('span', { text: texts.roles[id] }));
    const seat = (one, index) => {
      const text = one?.name ?? texts.free[index !== lit ? SEATS[index] : lacking ? 'lacking' : 'mine'];
      const inside = [
        h('span', { class: 'gteam-face' }, roleFace(one, SEATS[index], true), one && own && index === lead && h('span', { class: 'gteam-crown', role: 'img', 'aria-label': texts.leader[one.appearance] ?? texts.leader.male }, crown(13))),
        h('span', { class: 'gmap-chair-name', text }),
        one && h('span', { class: 'gmap-chair-level', text: String(one.level) }),
      ];
      return h(
        'li',
        { class: `gmap-chair${one ? '' : ' gmap-chair--free'}${index === lit ? ' gteam-chair--lit' : ''}` },
        one ? h('button', { type: 'button', class: 'gteam-seat', onClick: () => personTap(one, own) }, inside) : inside,
      );
    };
    return h('div', { class: 'gteam-five' }, !view.week.anyone && h('ul', { class: 'gteam-roles' }, role('guard'), role('healer'), role('attack')), h('ul', { class: 'gmap-chairs' }, seats.map(seat)));
  }

  // --- The picture ------------------------------------------------------------

  // The week's land with its road. With `done`, the own team's: the places it
  // has passed, the one it goes to now, lit, and the ones still ahead.
  function landPart({ done = null, sunday = false } = {}) {
    const { week, texts } = view;
    const all = week.places.length;
    const svg = document.createElementNS(SVG, 'svg');
    for (const [name, value] of [['class', 'gmap-roads'], ['viewBox', '0 0 100 100'], ['preserveAspectRatio', 'none'], ['aria-hidden', 'true']]) svg.setAttribute(name, value);
    const stops = [GATE, ...week.places.map((_, index) => spotAt(index, all)), HEART];
    stops.slice(1).forEach((to, index) => {
      for (const layer of ['under', done === null || index === done ? 'next' : index < done ? 'open' : 'far']) {
        const path = document.createElementNS(SVG, 'path');
        path.setAttribute('d', roadPath(stops[index], to, isUp(index, all) ? 1 : -1));
        path.setAttribute('class', `gmap-road gmap-road--${layer}`);
        svg.append(path);
      }
    });
    // Those over the road's middle have their name over them, the others under.
    const spot = ({ at, art, name, kind, over, plate = true, line: under = null, mark = null }) =>
      h(
        'li',
        { class: `gmap-spot gmap-spot--own gteam-spot gteam-spot--${kind}${over ? ' gteam-spot--over' : ''}`, vars: { '--x': `${at.x.toFixed(2)}%`, '--y': `${at.y.toFixed(2)}%` } },
        h('span', { class: 'gmap-place' }, h('span', { class: 'gmap-ring' }, h('span', { class: 'gmap-art', style: { backgroundImage: art } }), mark)),
        h('span', { class: `gmap-plate${plate ? '' : ' gteam-plate--wide'}` }, h('span', { class: 'gmap-plate-name', text: name }), under && h('span', { class: 'gmap-plate-line', text: under })),
      );
    return h(
      'div',
      { class: 'gmap-land gteam-land', vars: { '--land': `url("${mapArt(week.land.id)}")` }, 'data-guide': 'guild-teams-week' },
      h(
        'div',
        { class: 'gmap-layer' },
        svg,
        h('img', { class: 'gmap-gate', src: guildBoardArt('guild-gate'), alt: '', width: 64, height: 48, style: { left: `${GATE.x}%`, top: `${GATE.y}%` }, draggable: 'false' }),
        h(
          'ol',
          { class: 'gmap-spots', 'aria-label': week.land.name },
          week.places.map((place, index) =>
            spot({
              at: spotAt(index, all),
              art: mapPlaceArt(place.kind),
              name: place.name,
              over: isUp(index, all),
              kind: done === null ? 'seen' : index < done ? 'passed' : index === done ? 'next' : 'ahead',
              // On a phone only the place it goes to has its name on the road.
              plate: index === done,
              mark: done !== null && index < done && h('span', { class: 'gmap-check' }, icon('check', { size: 14 })),
            }),
          ),
          spot({ at: HEART, art: areaArtUrl(HEART_ART), name: texts.heart, kind: 'heart', over: true, line: sunday ? filled(texts.heartWhen, { heartHour: hour(week.heartAt) }) : null }),
        ),
      ),
    );
  }

  // --- Teams in a line each -----------------------------------------------------

  const whose = (one, more = null) => h('span', { class: 'gteam-whose' }, one.own ? null : crown(16), h('span', { class: 'gteam-whose-name', text: one.own ? view.texts.mine : one.leader.name }), more);
  const passedText = ({ done }) => filled(view.texts.passed, { done, all: view.week.places.length });
  // How far a team has got: a dot for each place of the road.
  const passed = (one) => h('span', { class: 'gteam-passed' }, h('span', { class: 'gmap-pips', 'aria-hidden': 'true' }, view.week.places.map((_, index) => h('i', { class: index < one.done ? 'is-on' : '' }))), passedText(one));
  // A team in one line: whose it is, its five and what is with it now.
  const teamRow = (one, about, levels = false) =>
    h('li', { class: `gteam-row${one.own ? ' gteam-row--own' : ''}` }, h('div', { class: 'gteam-row-who' }, whose(one, levels && h('span', { class: 'gteam-word', text: levelsText(one.levels) })), h('p', { class: 'gteam-row-about', text: about })), faces(one.seats));
  const backText = (one) => filled(view.texts.back, { until: hour(one.backAt) });

  // The other teams of the guild, in short lines under the own one.
  function othersPart() {
    const others = view.week.teams.filter((one) => !one.own);
    return others.length > 0 && h('section', { class: 'card gteam-others' }, title(view.texts.others), h('ul', { class: 'gteam-rows' }, others.map((one) => teamRow(one, one.backAt ? backText(one) : passedText(one)))));
  }

  // --- A: the guild's teams ---------------------------------------------------

  // Why a team is not for the player, in a few words: its levels, or whom the
  // seats left wait for.
  function shutText(one) {
    const { shut } = view.texts;
    if (one.shut !== 'noSeat') return shut[one.shut];
    const [guard, healer] = one.seats;
    return guard && healer ? shut.full : shut[guard ? 'healer' : healer ? 'guard' : 'both'];
  }

  // A team with a seat for the player.
  function teamCard(one) {
    const { texts } = view;
    return h(
      'section',
      { class: 'card gteam-team' },
      h('div', { class: 'gteam-head' }, whose(one, h('span', { class: 'gteam-word', text: texts.leader[one.leader.appearance] ?? texts.leader.male })), passed(one)),
      five(one.seats, { lit: one.seat }),
      one.backAt && line(filled(texts.teamAway, { until: hour(one.backAt) })),
      one.asked
        ? [line(filled(texts.applied, { when: dueText() })), quiet(texts.undo, doing(() => tap('withdraw', { team: one.id })))]
        : button(texts.apply, doing(() => tap('ask', { team: one.id }))),
    );
  }

  // First those that cannot set out without the player's class.
  function teamsPage() {
    const { texts, week } = view;
    const open = week.teams.filter((one) => one.seat >= 0).sort((a, b) => Number(SEATS[a.seat] === 'attack') - Number(SEATS[b.seat] === 'attack'));
    const others = week.teams.filter((one) => one.seat < 0);
    return [
      h('section', { class: 'card gmap-card gteam-card gteam-card--find' }, landPart({ sunday: true }), part('find', title(texts.find.title), line(texts.find.text))),
      open.length > 0 && h('div', { class: 'gteam-teams' }, open.map(teamCard)),
      others.length > 0 && h('section', { class: 'card gteam-others' }, title(open.length > 0 ? texts.others : texts.all), h('ul', { class: 'gteam-rows' }, others.map((one) => teamRow(one, one.backAt ? backText(one) : shutText(one), true)))),
      h('section', { class: 'card gteam-found' }, line(week.teams.length > 0 ? texts.found.text : texts.found.first), button(texts.found.button, doing(() => tap('found')), week.teams.length > 0 ? 'world' : 'system')),
    ];
  }

  function smallPage() {
    const { texts, week } = view;
    const { text, seats, lacks, invite } = week.small;
    return [
      h(
        'section',
        { class: 'card gmap-card gteam-card gteam-card--small' },
        landPart({ sunday: true }),
        part('find', title(texts.small.title), line(text), invite && button(texts.small.button, () => (location.hash = '#/gildia/members'))),
        part('have', h('h3', { class: 'gteam-over', text: texts.small.have }), five(seats, { lit: lacks.length === 0 ? -1 : week.anyone ? seats.indexOf(null) : SEATS.indexOf(lacks[0]), lacking: true })),
      ),
    ];
  }

  // --- B and C: the own team ---------------------------------------------------

  // The place the team goes to, its guardian standing before it.
  function placePart() {
    const { texts, week } = view;
    const { own } = week;
    const { away } = own;
    const place = away?.place ?? week.places[own.done];
    const until = (text) => () => filled(text, { until: hour(away.backAt), time: timeTo(away.backAt) });
    return part(
      'place',
      h('span', { class: 'gteam-guard', vars: { '--place': place.kind ? mapPlaceArt(place.kind) : areaArtUrl(HEART_ART) } }, sharp(monsterSprite(place.guard.id))),
      h(
        'div',
        { class: 'gteam-place-text' },
        h('p', { class: 'gteam-over', text: away ? texts.way.over : texts.next.over }),
        h('h2', { class: 'gate-name', text: place.name }),
        line(filled(texts.next.guard, { name: place.guard.name, level: away?.level ?? own.level }), false),
        away ? away.way && timed(h('p', { class: 'gteam-line' }), until(texts.way.until)) : line(texts.next.text),
      ),
      away && (away.way ? line(texts.way.text) : timed(h('p', { class: 'gate-line' }), until(texts.way.without))),
      !away && own.lost && h('div', { class: 'gteam-lost' }, line(texts.next.lost), quiet(texts.watch, () => tripSheet(own.lost, { texts, name: week.places[own.done].name, board: week.land.board }))),
      // The five walk in the picture; their names and seats are a tap away.
      away && quiet(texts.mine, teamSheet),
    );
  }

  // What makes the own team stronger or weaker, in the server's words, one under
  // another; or, muted, what would.
  const makeupLines = ({ makeup }) => makeup && h('div', { class: `gteam-makeup${makeup.weaker ? ' gteam-makeup--weaker' : ''}` }, makeup.lines.map((text) => line(text, Boolean(makeup.hint))));

  // The own team in a sheet, where the page shows something else: the five,
  // and who asks to join.
  function teamSheet() {
    const box = h('div', { class: 'gteam gteam-sheet' });
    const draw = () => {
      const { own } = view.week ?? {};
      if (!own) return closeSheet();
      fill(box, h('h2', { class: 'sheet-title', text: view.texts.mine }), five(own.seats, { lead: own.lead, own: true }), makeupLines(own), own.lacks.map((role) => line(view.texts.lacking[role], false)));
    };
    draw();
    redraw = () => (box.isConnected ? draw() : (redraw = null));
    openSheet(box).addEventListener('close', () => (redraw = null), { once: true });
  }

  // Who asks to join, one under another, each with the leader's two answers.
  function askPart() {
    const { texts, week } = view;
    const answer = (one, accept) => doing(() => tap('answer', { character: one.id, accept }));
    const ask = (one) =>
      h(
        'li',
        { class: 'gteam-ask' },
        h('button', { type: 'button', class: 'gteam-ask-face', 'aria-label': one.name, onClick: () => personTap(one, false) }, roleFace(one, 'attack', true)),
        h('div', { class: 'gteam-ask-who' }, h('span', { class: 'gteam-ask-name', text: one.name }), h('span', { class: 'gteam-row-about', text: [one.className, one.level, one.power && filled(texts.power, { power: formatNumber(one.power) })].filter(Boolean).join(' · ') })),
        h('div', { class: 'gteam-ask-do' }, small(texts.accept, answer(one, true)), small(texts.refuse, answer(one, false), 'world')),
      );
    return part('ask', title(texts.asking), week.own.asking.length > 0 ? h('ul', { class: 'gteam-rows' }, week.own.asking.map(ask)) : line(texts.nobody));
  }

  // The five on its way, side by side over the week's land, as everywhere in
  // the game (guild-map.js, 3507).
  function wayPart() {
    const { land, own } = view.week;
    const { five: id, way } = own.away;
    if (!way) return null;
    // Beside the parts on a wide screen, across the card elsewhere.
    const room = body.clientWidth - 2;
    const width = room >= WIDE ? Math.round((room * 6) / 11) : room;
    if (scene?.id !== id || scene.width !== width) {
      const mates = way.crew.filter((one) => one.role === 'companion');
      const walkers = way.crew.filter((one) => one.role !== 'companion' && !one.own);
      scene = { id, width, element: walkScene({ regionId: land.id, areaId: way.areaId, party: { walkers }, companions: mates }, state.character, { clear: true, width })?.element ?? null };
    }
    return scene.element && h('div', { class: 'gmap-way gteam-way' }, scene.element);
  }

  // What to do at the place once it is won: the five's vote, open while it is
  // on its way, of those who are on it.
  function votePart() {
    const { texts, week } = view;
    const { five: id, place, votes, vote } = week.own.away;
    if (!vote || !place.deeds) return null;
    const choose = (next) => doing(async () => {
      if (next !== vote) show(await call('POST', '/api/guild/map/vote', { five: id, vote: next }));
    });
    const deed = (kind) =>
      h(
        'button',
        { type: 'button', class: 'gmap-deed', role: 'radio', 'aria-checked': String(kind === vote), onClick: choose(kind) },
        h('span', { class: 'gmap-deed-top' }, h('span', { class: 'gmap-deed-name', text: place.deeds[kind].name }), h('span', { class: 'gmap-faces', 'aria-hidden': 'true' }, votes.filter((one) => one.vote === kind).map((one) => roundFace(one)))),
        h('span', { class: 'gmap-deed-text', text: place.deeds[kind].text }),
      );
    return part('vote', title(texts.vote.title), h('div', { class: 'gmap-deeds gteam-deeds', role: 'radiogroup', 'aria-label': texts.vote.title }, deed('guild'), deed('chest')));
  }

  // How often the team would win its next trip, counted by the server for its
  // leader; as last counted until the answer comes.
  function chanceLine() {
    const { texts, week } = view;
    const text = (percent) => (percent === null ? texts.counting : filled(texts.chance, { percent }));
    const element = h('p', { class: 'gteam-strong', 'aria-live': 'polite', text: text(week.own.chance) });
    call('GET', '/api/guild/team/chance').then(({ chance }) => {
      if (!element.isConnected || chance === null) return;
      element.textContent = text(chance);
      if (view.week?.own) view.week.own.chance = chance;
    }, () => {});
    return element;
  }

  // The leader's sign to set out, with the chance of winning; without a guard
  // or a healer, why not yet, and once it has gone that day, when again.
  function goPart() {
    const { texts, week } = view;
    const { lacks, stop } = week.own;
    const sign = async () => {
      const { week: next } = await tap('go');
      if (next?.own?.away) toast(filled(texts.off, { until: hour(next.own.away.backAt) }));
      scrollTo(0, 0);
    };
    return part(
      'go',
      lacks.length > 0 ? line(texts.lacking[lacks[0]], false) : chanceLine(),
      stop === 'wentToday' ? line(texts.went) : [h('button', { type: 'button', class: 'button button--system', disabled: lacks.length > 0, text: texts.go, onClick: doing(sign) }), lacks.length === 0 && line(filled(texts.alone, { when: dueText() }))],
    );
  }
  function waitPart() {
    const { texts, week } = view;
    const { lacks, stop, leader } = week.own;
    return part('wait', line(lacks.length > 0 ? texts.lacking[lacks[0]] : stop === 'wentToday' ? texts.went : filled(texts.waits, { name: leader.name, when: dueText() }), false), quiet(texts.leave, leaveTeam));
  }

  function teamPage() {
    const { texts, week } = view;
    const { own } = week;
    const { away, leads } = own;
    return [
      h(
        'section',
        { class: `card gmap-card gteam-card gteam-card--${away?.way ? 'road' : leads ? 'leader' : 'member'}` },
        landPart({ done: own.done }),
        away && wayPart(),
        placePart(),
        !away && part('five', title(texts.mine), five(own.seats, { lead: own.lead, own: true }), makeupLines(own)),
        leads && (own.asking.length > 0 || (!away && own.seats.includes(null))) && askPart(),
        !away && (leads ? goPart() : waitPart()),
        away && votePart(),
      ),
      othersPart(),
    ];
  }

  // --- Leaving, and sending somebody away ----------------------------------------

  async function leaveTeam() {
    const { texts, week } = view;
    const { own } = week;
    const { leaveSure: sure } = texts;
    const alone = own.seats.filter(Boolean).length === 1;
    const text = [alone ? sure.last : own.leads && sure.leader, own.away?.way && sure.away, !alone && sure.text].filter(Boolean).join(' ');
    if (await confirmAction({ title: sure.title, text, confirmLabel: texts.leave, cancelLabel: sure.stay, danger: true })) await tap('leave').catch((error) => toast(error.message));
  }

  // One of the leader's team: the profile, and the way out of the team.
  function personSheet(one) {
    const { texts, week } = view;
    const away = Boolean(week.own.away);
    const send = async () => {
      const { dismissSure: sure } = texts;
      if (!(await confirmAction({ title: sure.title, text: filled(sure.text, { name: one.name }), confirmLabel: texts.dismiss, danger: true }))) return;
      await tap('dismiss', { character: one.id }).then(() => toast(filled(texts.dismissed, { name: one.name })), (error) => toast(error.message));
    };
    openSheet(
      h('h2', { class: 'sheet-title', text: one.name }),
      h('div', { class: 'gteam gteam-sheet' }, button(texts.profile, () => openProfile(one.name).catch((error) => toast(error.message)), 'world'), away ? line(texts.dismissAway) : button(texts.dismiss, send, 'danger')),
    );
  }

  // --- D: the Serce ----------------------------------------------------------------

  // The boss in the forest of the week's land; once it has fallen the golden
  // chest stands in its place, open when the reward is drawn.
  function scenePart({ fell = false, drawn = false } = {}) {
    const { week } = view;
    return h(
      'div',
      { class: 'gteam-scene', vars: { '--back': `url("${landArt(week.land.id)}")` }, 'data-guide': 'guild-teams-week' },
      sharp(fell ? h('img', { class: 'gteam-chest', src: gateArt(drawn ? 'fame-open' : 'fame-closed'), alt: '', width: 104, height: 116, draggable: 'false' }) : monsterSprite(week.boss.id)),
    );
  }

  // Before the fight: the boss with the bar they share, when it comes and how
  // each team stands. Also for a team whose road is behind it days before.
  function sundayPage() {
    const { texts, week } = view;
    const { heart, boss, own, teams } = week;
    const { sunday } = texts;
    const stateOf = new Map(heart.teams.map((one) => [one.id, one.state]));
    const about = (one) => {
      const now = stateOf.get(one.id);
      return now === 'away' ? backText(one) : now === 'road' ? (one.backAt ? backText(one) : passedText(one)) : sunday.states[now];
    };
    const when = heart.today ? timed(h('p', { class: 'gteam-strong' }), () => filled(sunday.today, { heartHour: hour(week.heartAt), time: timeTo(week.heartAt) })) : h('p', { class: 'gteam-strong', text: bound(filled(sunday.later, { heartHour: hour(week.heartAt) })) });
    const late = own && stateOf.get(own.id) === 'late';
    // The own team first, then as near the Serce as they are.
    const order = [...teams].sort((a, b) => Number(Boolean(b.own)) - Number(Boolean(a.own)) || STATES.indexOf(stateOf.get(a.id)) - STATES.indexOf(stateOf.get(b.id)));
    return [
      h(
        'section',
        { class: 'card gmap-card gteam-card gteam-card--sunday' },
        scenePart(),
        part('boss', h('p', { class: 'gteam-over', text: texts.heart }), h('h2', { class: 'gate-name', text: boss.name }), heart.hp > 0 && bar({ label: 'HP', value: heart.hp, max: heart.hp, text: formatNumber(heart.hp), kind: 'hp', className: 'gteam-bar' }), heart.weaker > 0 && line(filled(sunday.weaker, { percent: heart.weaker }))),
        part('when', when, late ? line(sunday.missed) : [line(sunday.text), line(sunday.prize)]),
        part('teams', title(sunday.teams), h('ul', { class: 'gteam-rows' }, order.map((one) => teamRow(one, about(one)))), own && quiet(texts.mine, teamSheet)),
        own?.leads && !late && own.asking.length > 0 && askPart(),
      ),
    ];
  }

  // After it: what the player gets, and the bar they shared as the teams took
  // it, each its part; what is left of a boss that stood is still red.
  function resultPage() {
    const { texts, week, chests } = view;
    const { sunday } = texts;
    const { won, left, five: own, drawn, item } = week.result;
    const teams = [...week.result.teams].sort((a, b) => Number(b.own) - Number(a.own) || b.percent - a.percent);
    const share = (one, index) => `gteam-share--${one.own ? 'own' : 1 + (index % 2)}`;
    const nobody = teams.length === 0;
    const great = chests.find((chest) => chest.great && chest.week === week.key);
    const reward = chests.find((chest) => chest.reward && chest.five === own);
    return [
      h(
        'section',
        { class: 'card gmap-card gteam-card gteam-card--result' },
        scenePart({ fell: won, drawn: Boolean(drawn) }),
        part(
          'reward',
          h('h2', { class: 'gate-name', text: nobody ? sunday.nobody : filled(won ? sunday.won : sunday.lost, { boss: week.boss.name }) }),
          !won && line(nobody ? sunday.nobodyText : filled(sunday.left, { percent: left })),
          reward && [line(sunday.what), button(sunday.draw, doing((from) => claimChest(reward, from, { show })))],
          item && [
            h(
              'div',
              { class: 'gteam-item' },
              h('span', { class: 'gteam-item-art', vars: { '--rarity': item.color } }, sharp(itemSprite(item))),
              h('span', { class: 'item-summary' }, h('span', { class: 'gteam-over', text: sunday.own }), h('span', { class: 'item-name', vars: { '--rarity': item.color }, text: item.name }), h('span', { class: 'item-meta', text: [item.rarityName, lower(item.slotName ?? ''), filled(texts.level, { from: item.level })].filter(Boolean).join(' · ') })),
            ),
            line(sunday.drawn),
          ],
        ),
        great && chestPart(great, sunday.great),
        !nobody &&
          part(
            'teams',
            h('div', { class: 'gteam-head' }, title(sunday.parts), own && quiet(sunday.watch, () => tripSheet(own, { texts, name: texts.heart, board: week.land.board }))),
            h('div', { class: 'gteam-shares', 'aria-hidden': 'true' }, teams.map((one, index) => h('i', { class: `gteam-share ${share(one, index)}`, style: { width: `${one.percent}%` } })), left > 0 && h('i', { class: 'gteam-share gteam-share--left', style: { width: `${left}%` } })),
            h(
              'ul',
              { class: 'gteam-rows' },
              teams.map((one, index) => h('li', { class: `gteam-row gteam-row--part${one.own ? ' gteam-row--own' : ''}` }, h('i', { class: `gteam-share gteam-key ${share(one, index)}` }), h('span', { class: 'gteam-whose-name', text: one.own ? texts.mine : one.leader }), faces(one.seats), h('span', { class: 'gteam-percent', text: `${one.percent}%` }))),
            ),
          ),
      ),
    ];
  }

  // --- Chests, and the other sheets --------------------------------------------------

  // A chest that waits, with its button; `name` said in other words than its own.
  const chestPart = (chest, name = null) =>
    part(
      'great',
      gateChestSprite(Boolean(chest.great || chest.reward)),
      h('div', { class: 'gteam-row-who' }, line(name ?? chestLine(chest, view.texts), false), !name && chest.until && h('p', { class: 'gteam-row-about', text: filled(view.texts.chestUntil, { until: lastDay(chest.until) }) })),
      small(chest.reward ? view.texts.chests.draw : view.texts.claim, doing((from) => claimChest(chest, from, { show }))),
    );
  // Those over the page: all but the ones the result shows itself.
  function chestsPart() {
    const { chests, week } = view;
    const { result } = week ?? {};
    const waiting = chests.filter((chest) => !result || !((chest.great && chest.week === week.key) || (chest.reward && chest.five === result.five)));
    return waiting.length > 0 && h('section', { class: 'card gmap-card gteam-chests' }, waiting.map((chest) => chestPart(chest)));
  }

  function lootSheet() {
    const { texts, holds, great, short, road } = view;
    openSheet(
      h('h2', { class: 'sheet-title', text: texts.loot.title }),
      [holds, texts.loot.reward, great, great && [texts.loot.part, short && texts.greatShort].filter(Boolean).join(' ')].filter(Boolean).map((text) => h('p', { class: 'gmap-sheet-line', text })),
      road && giftRoad(road, texts),
    );
  }

  // The week's trips that came home, the last first.
  async function chronicleSheet() {
    const { texts, week } = view;
    const { trips } = await call('GET', '/api/guild/team/trips');
    const day = new Intl.DateTimeFormat(document.documentElement.lang === 'en' ? 'en-GB' : 'pl-PL', { weekday: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Warsaw' });
    openSheet(
      h('h2', { class: 'sheet-title', text: texts.chronicle }),
      trips.length === 0
        ? h('p', { class: 'muted', text: texts.none })
        : h(
            'ol',
            { class: 'gmap-chronicle' },
            trips.map((one) => {
              const did = one.did && filled(one.own ? texts.did : texts.choice, { deed: lower(one.did) });
              return h(
                'li',
                { class: one.won ? '' : 'is-lost' },
                h('p', { class: 'gmap-chronicle-title', text: filled(one.won ? texts.won : texts.lost, { place: one.name }) }),
                h('p', { class: 'gmap-chronicle-line', text: [day.format(new Date(one.backAt)), did, one.names.join(', ')].filter(Boolean).join(' · ') }),
                h('button', { type: 'button', class: 'quiet-button gate-link', text: texts.watch, onClick: () => tripSheet(one.id, { texts, name: one.name, line: did || null, board: week.land.board }) }),
              );
            }),
          ),
    );
  }

  const rulesSheet = () => openSheet(h('h2', { class: 'sheet-title', text: view.texts.title }), h('ul', { class: 'gate-rules' }, view.texts.how.map((text) => h('li', { text }))));

  // --- The page -------------------------------------------------------------

  // What the page shows now: how Sunday ended, the own team's road or the
  // boss it waits for, whom a small guild lacks, or the teams to join.
  function pageNow() {
    const { result, own, heart, small: lacking } = view.week;
    if (result) return resultPage();
    if (own) return !own.away && (own.passed || heart.over) ? sundayPage() : teamPage();
    return lacking ? smallPage() : teamsPage();
  }

  function render() {
    const { week, texts, noGuild } = view;
    clearInterval(clock);
    ticking = [];
    const subtitle = container.parentElement?.querySelector('.page-subtitle');
    if (subtitle && week) subtitle.textContent = texts.line;
    if (!week) return void fill(body, h('section', { class: 'card' }, h('p', { text: noGuild }), howItWorks(null, texts.how)), chestsPart());
    const alone = !week.result && !week.own && !week.small;
    fill(
      body,
      h(
        'div',
        { class: `gteam-page${alone ? ' gteam-page--teams' : ''}` },
        chestsPart(),
        pageNow(),
        h('div', { class: 'gate-links' }, quiet(texts.loot.title, lootSheet), quiet(texts.chronicle, doing(chronicleSheet)), quiet(texts.rules, rulesSheet)),
      ),
    );
    for (const chest of view.chests) preloadGateChest(chest.great || chest.reward ? 'week' : 'day');
    tick(week);
  }

  // The time that is left told anew, and the page asked for again: at once as
  // something of it is due (the team home, the day over, the boss struck), else
  // each minute, while it is looked at.
  function tick(week) {
    const next = Math.min(...[week.due, week.own?.away?.backAt, !week.result && week.heartAt].filter((ms) => ms > serverNow()));
    let asked = serverNow();
    clock = setInterval(() => {
      for (const write of ticking) write();
      const now = serverNow();
      if (document.visibilityState === 'hidden' || (now < next && now - asked < MINUTE)) return;
      asked = now;
      refresh();
      if (now >= next) checkGuildTodo({ now: true });
    }, 15000);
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
