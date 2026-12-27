// The Brama Wypraw with teams, roles and a leader, as mock-ups for the author
// (3705; DECISIONS.md, „Mapa za Bramą: drużyny z rolami, dowódcą i własną
// wyprawą”), in place of the map of the whole guild (guild-map.js) where
// GUILD_TEAMS is on. Every team has a trip of its own along the road of the
// week's land: four places and, on Sunday, one boss in the Serce for all of
// them. The page asks nothing of the server: what it shows is made up
// (guild-teams-sample.js), one moment at a time.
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
// - on Sunday the boss, who attacks it, and after the fight the reward and
//   each team's part.
// On a wide screen the picture stands beside the rest (styles.css, .gteam).

import { areaArtUrl, formShown, gateArt, gateChestSprite, guildBoardArt, itemSprite, landArt, mapArt, mapPlaceArt, monsterSprite, portraitFace } from './art.js';
import { fill, h, icon } from './dom.js';
import { formatNumber } from './format.js';
import { roadPath } from './guild-map-plan.js';
import { bar } from './guild-loot.js';
import { MOMENTS, WORDS, momentNow } from './guild-teams-sample.js';
import { walkScene } from './scenes.js';
import { sharp } from './sharp.js';
import { state } from './state.js';
import { openSheet } from './ui.js';

const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ''));
// A word of one letter goes with the next one to its line, and a number with
// what it counts.
const bound = (text) => text.replace(/(^|[\s(])([aiouwzAIOUWZ]) /g, '$1$2\u00a0').replace(/(\d) (?=(?:h|min|z)\b)/g, '$1\u00a0');
const SVG = 'http://www.w3.org/2000/svg';
const HEART_ART = 'gate-of-nav';
// The seats of a five, in their order, and the class that has one of its own.
const SEATS = ['guard', 'healer', 'attack', 'attack', 'attack'];
const ROLE_ICONS = { guard: 'shield', healer: 'heart', attack: 'sword' };
const OWN_ROLE = { warrior: 'guard', cleric: 'healer' };
// From here on the picture stands beside the parts (styles.css, @container).
const WIDE = 898;
// Where the road's ends and its places stand on the picture, in hundredths
// of it: left to right, up and down by turns.
const GATE = { x: 10, y: 62 };
const HEART = { x: 88, y: 57 };
const spotAt = (index, all) => ({ x: GATE.x + ((HEART.x - GATE.x) * (index + 1)) / (all + 1), y: index % 2 === 0 ? 33 : 66 });

export function mountGuildTeams(container) {
  let { land, teams, small, team, fight } = momentNow();
  const body = h('div', { class: 'gteam' });
  // The teams the player has asked to join.
  const asked = new Set();
  container.append(body);
  container.parentElement?.querySelector('.page-subtitle')?.replaceChildren(WORDS.line);

  // On to another moment, as the button pressed would lead.
  function go(moment) {
    ({ land, teams, small, team, fight } = MOMENTS[moment]);
    render();
    scrollTo(0, 0);
  }

  // --- People -----------------------------------------------------------------

  // The player's own character in its seat, as it looks now.
  function person(one) {
    if (one !== 'me') return one;
    const { name, classId, className, appearance, skin, classLevel, evolution, cosmetics } = state.character;
    return { name, classId, className, appearance, skin, level: classLevel, evolution: evolution?.current?.id ?? null, form: cosmetics?.form ?? null, outfit: cosmetics?.outfit ?? null, own: true };
  }
  const face = (one) => portraitFace(one.classId, one.appearance, { skin: one.skin, evolution: formShown(one), outfit: one.outfit }) ?? icon('person', { size: 20 });
  // A round face, or the sign of the role a free seat waits for.
  const roundFace = (one, role, big = false) =>
    h('span', { class: `gmap-face${big ? ' gmap-face--big' : ''}${one ? '' : ' gmap-face--free'}${one?.own ? ' gmap-face--own' : ''}` }, one ? face(one) : icon(ROLE_ICONS[role], { size: big ? 20 : 13 }));
  const faces = ({ seats }) => h('span', { class: 'gmap-faces', 'aria-hidden': 'true' }, seats.map((one, index) => roundFace(person(one), SEATS[index])));
  const crown = (size) => icon('crown', { size });

  // The seat of a team for a character, the player's own by default: its
  // class's, else one of the three; -1 for none.
  function seatFor({ seats }, classId = state.character.classId) {
    const free = (role) => seats.findIndex((one, index) => !one && SEATS[index] === role);
    const own = OWN_ROLE[classId];
    return own && free(own) >= 0 ? free(own) : free('attack');
  }

  // A five under the names of its roles: each with its name and class level,
  // the own team's leader with a crown; a free seat says whom it waits for.
  // `lit`: the seat that waits for the player, or that nobody can take.
  function five({ seats, leader = null }, lit = -1) {
    const role = (id) => h('li', { class: `gteam-role gteam-role--${id}` }, h('span', { text: WORDS.roles[id] }));
    const seat = (who, index) => {
      const one = person(who);
      const text = one?.name ?? WORDS.free[index !== lit ? SEATS[index] : small ? 'lacking' : 'mine'];
      return h(
        'li',
        { class: `gmap-chair${one ? '' : ' gmap-chair--free'}${index === lit ? ' gteam-chair--lit' : ''}` },
        h('span', { class: 'gteam-face' }, roundFace(one, SEATS[index], true), team && who && who === leader && h('span', { class: 'gteam-crown', role: 'img', 'aria-label': WORDS.leader[one.appearance] }, crown(13))),
        h('span', { class: 'gmap-chair-name', text }),
        one && h('span', { class: 'gmap-chair-level', text: String(one.level) }),
      );
    };
    return h('div', { class: 'gteam-five' }, h('ul', { class: 'gteam-roles' }, role('guard'), role('healer'), role('attack')), h('ul', { class: 'gmap-chairs' }, seats.map(seat)));
  }

  // --- The picture ------------------------------------------------------------

  // The week's land with its road. With `done`, the own team's: the places it
  // has passed, the one it goes to now, lit, and the ones still ahead.
  function landPart({ done = null, sunday = false } = {}) {
    const all = land.places.length;
    const svg = document.createElementNS(SVG, 'svg');
    for (const [name, value] of [['class', 'gmap-roads'], ['viewBox', '0 0 100 100'], ['preserveAspectRatio', 'none'], ['aria-hidden', 'true']]) svg.setAttribute(name, value);
    const stops = [GATE, ...land.places.map((_, index) => spotAt(index, all)), HEART];
    stops.slice(1).forEach((to, index) => {
      for (const layer of ['under', done === null || index === done ? 'next' : index < done ? 'open' : 'far']) {
        const path = document.createElementNS(SVG, 'path');
        path.setAttribute('d', roadPath(stops[index], to, index % 2 === 0 ? 1 : -1));
        path.setAttribute('class', `gmap-road gmap-road--${layer}`);
        svg.append(path);
      }
    });
    // Those over the road's middle have their name over them, the others under.
    const spot = ({ at, art, name, kind, over, plate = true, line = null, mark = null }) =>
      h(
        'li',
        { class: `gmap-spot gmap-spot--own gteam-spot gteam-spot--${kind}${over ? ' gteam-spot--over' : ''}`, vars: { '--x': `${at.x.toFixed(2)}%`, '--y': `${at.y.toFixed(2)}%` } },
        h('span', { class: 'gmap-place' }, h('span', { class: 'gmap-ring' }, h('span', { class: 'gmap-art', style: { backgroundImage: art } }), mark)),
        h('span', { class: `gmap-plate${plate ? '' : ' gteam-plate--wide'}` }, h('span', { class: 'gmap-plate-name', text: name }), line && h('span', { class: 'gmap-plate-line', text: line })),
      );
    return h(
      'div',
      { class: 'gmap-land gteam-land', vars: { '--land': `url("${mapArt(land.id)}")` } },
      h(
        'div',
        { class: 'gmap-layer' },
        svg,
        h('img', { class: 'gmap-gate', src: guildBoardArt('guild-gate'), alt: '', width: 64, height: 48, style: { left: `${GATE.x}%`, top: `${GATE.y}%` }, draggable: 'false' }),
        h(
          'ol',
          { class: 'gmap-spots' },
          land.places.map((place, index) =>
            spot({
              at: spotAt(index, all),
              art: mapPlaceArt(place.kind),
              name: place.name,
              over: index % 2 === 0,
              kind: done === null ? 'seen' : index < done ? 'passed' : index === done ? 'next' : 'ahead',
              // On a phone only the place it goes to has its name on the road.
              plate: index === done,
              mark: done !== null && index < done && h('span', { class: 'gmap-check' }, icon('check', { size: 14 })),
            }),
          ),
          spot({ at: HEART, art: areaArtUrl(HEART_ART), name: WORDS.heart, kind: 'heart', over: true, line: sunday ? WORDS.heartWhen : null }),
        ),
      ),
    );
  }

  // --- Small parts ------------------------------------------------------------

  const part = (name, ...children) => h('div', { class: `gteam-part gteam-part--${name}` }, ...children);
  const button = (text, onClick, kind = 'system') => h('button', { type: 'button', class: `button button--${kind}`, text, onClick });
  const quiet = (text, onClick) => h('button', { type: 'button', class: 'quiet-button', text, onClick });
  const title = (text) => h('h2', { class: 'gteam-title', text });
  const line = (text, muted = true) => h('p', { class: muted ? 'gate-line' : 'gteam-line', text: bound(text) });
  const links = () => h('div', { class: 'gate-links' }, WORDS.links.map((text) => quiet(text)));
  const whose = (one, more = null) => h('span', { class: 'gteam-whose' }, one.own ? null : crown(16), h('span', { class: 'gteam-whose-name', text: one.own ? WORDS.mine : person(one.leader).name }), more);
  // How far a team has got: a dot for each place of the road.
  const passed = ({ done }) => h('span', { class: 'gteam-passed' }, h('span', { class: 'gmap-pips', 'aria-hidden': 'true' }, land.places.map((_, index) => h('i', { class: index < done ? 'is-on' : '' }))), filled(WORDS.passed, { done, all: land.places.length }));

  // --- A: the guild's teams ---------------------------------------------------

  // A team with a seat for the player.
  function teamCard(one, key) {
    const waits = asked.has(key);
    return h(
      'section',
      { class: 'card gteam-team' },
      h('div', { class: 'gteam-head' }, whose(one, h('span', { class: 'gteam-word', text: WORDS.leader[person(one.leader).appearance] })), passed(one)),
      five(one, seatFor(one)),
      waits
        ? [
            line(WORDS.applied),
            quiet(WORDS.undo, () => {
              asked.delete(key);
              render();
            }),
          ]
        : button(WORDS.apply, () => {
            asked.add(key);
            render();
          }),
    );
  }

  // A team in one line: whose it is, its five and what is with it now.
  const teamRow = (one, about, levels = null) =>
    h('li', { class: `gteam-row${one.own ? ' gteam-row--own' : ''}` }, h('div', { class: 'gteam-row-who' }, whose(one, levels && h('span', { class: 'gteam-word', text: levels })), h('p', { class: 'gteam-row-about', text: about })), faces(one));
  const levelsOf = ({ seats }) => {
    const levels = seats.filter(Boolean).map((one) => person(one).level);
    return filled(WORDS.levels, { from: Math.min(...levels), to: Math.max(...levels) });
  };

  function teamsPage() {
    const open = teams.filter((one) => !one.until && !one.tooLow);
    const others = teams.filter((one) => !open.includes(one));
    return [
      h('section', { class: 'card gmap-card gteam-card gteam-card--find' }, landPart({ sunday: true }), part('find', title(WORDS.find.title), line(WORDS.find.text))),
      h('div', { class: 'gteam-teams' }, open.map((one) => teamCard(one, teams.indexOf(one)))),
      h('section', { class: 'card gteam-others' }, title(WORDS.others), h('ul', { class: 'gteam-rows' }, others.map((one) => teamRow(one, one.until ? filled(WORDS.back, one) : WORDS.tooLow, levelsOf(one))))),
      h('section', { class: 'card gteam-found' }, line(WORDS.found.text), button(WORDS.found.button, () => go('gather'), 'world')),
      links(),
    ];
  }

  function smallPage() {
    return [
      h(
        'section',
        { class: 'card gmap-card gteam-card gteam-card--small' },
        landPart({ sunday: true }),
        part('find', title(WORDS.small.title), line(WORDS.small.text), button(WORDS.small.button)),
        part('have', h('h3', { class: 'gteam-over', text: WORDS.small.have }), five(small, 1)),
      ),
      links(),
    ];
  }

  // --- B and C: the own team ---------------------------------------------------

  // The place the team goes to, its guardian standing before it.
  function placePart() {
    const place = land.places[team.done];
    return part(
      'place',
      h('span', { class: 'gteam-guard', vars: { '--place': mapPlaceArt(place.kind) } }, sharp(monsterSprite(place.guard.id))),
      h(
        'div',
        { class: 'gteam-place-text' },
        h('p', { class: 'gteam-over', text: team.away ? WORDS.way.over : WORDS.next.over }),
        h('h2', { class: 'gate-name', text: place.name }),
        line(filled(WORDS.next.guard, { name: place.guard.name }), false),
        team.away ? line(filled(WORDS.way.until, team.away), false) : line(filled(WORDS.next.text, { hours: land.hours })),
      ),
      team.away && line(WORDS.way.text),
      // The five walk in the picture; their names and seats are a tap away.
      team.away && quiet(WORDS.mine, () => openSheet(h('h2', { class: 'sheet-title', text: WORDS.mine }), five(team))),
    );
  }

  // Who asks to join, one under another, each with the leader's two answers.
  function askPart() {
    const answer = (one, taken) => {
      const seats = [...team.seats];
      if (taken) seats[seatFor(team, one.classId)] = one;
      team = { ...team, seats, asking: seats.includes(null) ? team.asking.filter((other) => other !== one) : [] };
      render();
    };
    const ask = (one) =>
      h(
        'li',
        { class: 'gteam-ask' },
        roundFace(one, 'attack', true),
        h('div', { class: 'gteam-ask-who' }, h('span', { class: 'gteam-ask-name', text: one.name }), h('span', { class: 'gteam-row-about', text: `${one.className} · ${one.level}` })),
        h('div', { class: 'gteam-ask-do' }, h('button', { type: 'button', class: 'button button--system button--small', text: WORDS.accept, onClick: () => answer(one, true) }), h('button', { type: 'button', class: 'button button--world button--small', text: WORDS.refuse, onClick: () => answer(one, false) })),
      );
    return part('ask', title(WORDS.asking), team.asking.length > 0 ? h('ul', { class: 'gteam-rows' }, team.asking.map(ask)) : line(WORDS.nobody));
  }

  // The five on its way, side by side over the week's land, as everywhere in
  // the game (guild-map.js, 3507).
  function wayPart() {
    const others = team.seats.map(person).filter((one) => !one.own);
    // Beside the parts on a wide screen, across the card elsewhere.
    const room = body.clientWidth - 2;
    const width = room >= WIDE ? Math.round((room * 6) / 11) : room;
    const scene = walkScene({ regionId: land.id, areaId: team.away.areaId, party: { walkers: others.map((one) => ({ mountSkin: null, aura: null, trail: null, pets: [], pet: null, outfit: null, form: null, mount: null, ...one })) }, companions: [] }, state.character, { clear: true, width });
    return scene && h('div', { class: 'gmap-way gteam-way' }, scene.element);
  }

  // What to do at the place once it is won: the five's vote, open while it is
  // on its way.
  function votePart() {
    const { deeds } = land.places[team.done];
    let mine = 'guild';
    const box = h('div', { class: 'gmap-deeds gteam-deeds', role: 'radiogroup', 'aria-label': WORDS.vote.title });
    const draw = () =>
      fill(
        box,
        ['guild', 'chest'].map((kind) => {
          const voters = [...team.votes.guild, ...team.votes.chest].filter((one) => (one === 'me' ? kind === mine : team.votes[kind].includes(one)));
          return h(
            'button',
            {
              type: 'button',
              class: 'gmap-deed',
              role: 'radio',
              'aria-checked': String(kind === mine),
              onClick: () => {
                mine = kind;
                draw();
              },
            },
            h('span', { class: 'gmap-deed-top' }, h('span', { class: 'gmap-deed-name', text: deeds[kind] }), h('span', { class: 'gmap-faces', 'aria-hidden': 'true' }, voters.map((one) => roundFace(person(one))))),
            h('span', { class: 'gmap-deed-text', text: filled(WORDS.vote[kind], { percent: land.weaker }) }),
          );
        }),
      );
    draw();
    return part('vote', title(WORDS.vote.title), box);
  }

  // The leader's sign to set out, with the chance of winning; without a guard
  // or a healer, why not yet.
  function goPart() {
    const lacks = ['guard', 'healer'].find((role) => !team.seats[SEATS.indexOf(role)]);
    return part(
      'go',
      lacks ? line(WORDS.lacking[lacks], false) : h('p', { class: 'gteam-strong', text: filled(WORDS.chance, { percent: team.chance }) }),
      h('button', { type: 'button', class: 'button button--system', disabled: Boolean(lacks), text: WORDS.go, onClick: () => go('went') }),
      !lacks && line(WORDS.alone),
    );
  }

  function teamPage() {
    const leads = team.leader === 'me';
    return [
      h(
        'section',
        { class: `card gmap-card gteam-card gteam-card--${team.away ? 'road' : leads ? 'leader' : 'member'}` },
        landPart({ done: team.done }),
        team.away && wayPart(),
        placePart(),
        !team.away && part('five', title(WORDS.mine), five(team)),
        leads && !team.away && team.seats.includes(null) && askPart(),
        leads && !team.away && goPart(),
        !leads && !team.away && part('wait', line(filled(WORDS.waits, { name: person(team.leader).name }), false), quiet(WORDS.leave, () => go('teams'))),
        team.away && votePart(),
      ),
      links(),
    ];
  }

  // --- D: Sunday ----------------------------------------------------------------

  // The boss in the forest of the week's land; once it has fallen the golden
  // chest stands in its place.
  function scenePart() {
    const stands = !fight.won;
    return h(
      'div',
      { class: 'gteam-scene', vars: { '--back': `url("${landArt(land.id)}")` } },
      sharp(stands ? monsterSprite(land.boss.id) : h('img', { class: 'gteam-chest', src: gateArt(fight.item ? 'fame-open' : 'fame-closed'), alt: '', width: 104, height: 116, draggable: 'false' })),
    );
  }

  // Before the fight: the boss with the bar they share, when it comes and
  // which teams go.
  function sundayPage() {
    const { boss } = land;
    const words = WORDS.sunday;
    const about = (one) => (one.late ? words.late : one.until ? filled(WORDS.back, one) : words.ready);
    return [
      h(
        'section',
        { class: 'card gmap-card gteam-card gteam-card--sunday' },
        scenePart(),
        part('boss', h('p', { class: 'gteam-over', text: WORDS.heart }), h('h2', { class: 'gate-name', text: boss.name }), bar({ label: 'HP', value: boss.hp, max: boss.hp, text: formatNumber(boss.hp), kind: 'hp', className: 'gteam-bar' }), line(filled(words.weaker, { percent: fight.weaker }))),
        part('when', h('p', { class: 'gteam-strong', text: bound(filled(words.when, { time: fight.time })) }), line(words.text), line(words.prize)),
        part('teams', title(words.teams), h('ul', { class: 'gteam-rows' }, fight.teams.map((one) => teamRow(one, about(one))))),
      ),
      links(),
    ];
  }

  // After it: what the player gets, and the bar they shared as the teams took
  // it, each its part; what is left of a boss that stood is still red.
  function resultPage() {
    const { boss } = land;
    const words = WORDS.sunday;
    const { item, won, left } = fight;
    const share = (one, index) => `gteam-share--${one.own ? 'own' : index}`;
    return [
      h(
        'section',
        { class: 'card gmap-card gteam-card gteam-card--result' },
        scenePart(),
        part(
          'reward',
          h('h2', { class: 'gate-name', text: filled(won ? words.won : words.lost, { boss: boss.name }) }),
          !won && line(filled(words.left, { percent: left })),
          won && !item && line(words.what),
          won && !item && button(words.draw, () => go('drawn')),
          item &&
            h(
              'div',
              { class: 'gteam-item' },
              h('span', { class: 'gteam-item-art', vars: { '--rarity': item.color } }, sharp(itemSprite(item))),
              h('span', { class: 'item-summary' }, h('span', { class: 'gteam-over', text: words.own }), h('span', { class: 'item-name', vars: { '--rarity': item.color }, text: item.name }), h('span', { class: 'item-meta', text: [item.rarityName, item.slotName, `poz. ${item.level}`].join(' · ') })),
            ),
          item && line(words.drawn),
        ),
        won && part('great', gateChestSprite(true), line(words.great, false), h('button', { type: 'button', class: 'button button--system button--small', text: words.open })),
        part(
          'teams',
          h('div', { class: 'gteam-head' }, title(words.parts), quiet(words.watch)),
          h('div', { class: 'gteam-shares', 'aria-hidden': 'true' }, fight.teams.map((one, index) => h('i', { class: `gteam-share ${share(one, index)}`, style: { width: `${one.part}%` } })), left > 0 && h('i', { class: 'gteam-share gteam-share--left', style: { width: `${left}%` } })),
          h(
            'ul',
            { class: 'gteam-rows' },
            fight.teams.map((one, index) => h('li', { class: `gteam-row gteam-row--part${one.own ? ' gteam-row--own' : ''}` }, h('i', { class: `gteam-share gteam-key ${share(one, index)}` }), h('span', { class: 'gteam-whose-name', text: one.own ? WORDS.mine : person(one.leader).name }), faces(one), h('span', { class: 'gteam-percent', text: `${one.part}%` }))),
          ),
        ),
      ),
      links(),
    ];
  }

  const render = () => fill(body, h('div', { class: `gteam-page${teams ? ' gteam-page--teams' : ''}` }, teams ? teamsPage() : small ? smallPage() : team ? teamPage() : fight.time ? sundayPage() : resultPage()));
  render();

  return {
    unmount() {
      body.remove();
    },
  };
}
