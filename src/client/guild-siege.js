// The Oblężenie Grodu in the Namiot Wojenny of the Gildia's board
// (1376–1414; the server's guild-siege.js; data/guilds.json, siege). This
// week's attack and defence, one at a time under a switch, the one going on
// (or to come first) shown first. For the one shown:
// - the rival, the turn and the time left („Tura 5 z 18 · koniec tury za
//   2:14:05”), or the time to its start, or that it is over, and the three
//   rings, the fallen ones crossed out and the one under attack lit;
// - the character's order of this turn, or a big button to give one;
//   before the siege, when it starts; after it, how it ended and what it
//   brought the guild and the character;
// - the field: the defending guild's court (guild-board-art.js) with each
//   section marked in its state, whole, damaged or taken, the ring under
//   attack outlined and the rings behind it shut; each section's tag says
//   its durability and how many orders the character's guild gave there;
// - who of the guild gave an order this turn and where, for coordination
//   („wszyscy na bramę!”), the last turn's results section by section and
//   this turn's scouting;
// - the side's machines with what is collected for them, each with
//   "Wpłać" for a sheet of its resources (as the Siedziba's donation);
// - the rewards' line, the enemies' banners taken, the week's rivals and
//   the rules, where SIEGE_TUTORIAL is on with "Obejrzyj samouczek" first
//   (siege-tutorial.js), whose tutorial also opens by itself on the first
//   look at the Oblężenie on the device.
// The guild's orders, the turn's results, this turn's scouting and the
// machines fold under their titles with ▶ or ▼, open by default, as the
// player left them on this device, each with a few words of what lies
// inside while folded; "Zwiń wszystko" beside the siege's title folds them
// all at once, or opens them (1410).
// The players' fights (1388): the last turn's clashes on the sections (A)
// in the turn's results, folded by default under one row with the guild's
// score, and in it each section folded again with its own (1402); an open
// section shows its pairs, each the guild's member against the rival's
// with the Arena's badge of how it ended and the eye that plays the fight
// back in a sheet as the Arena does (pvp-arena.js), and who had no pair;
// the character's own clash on its order. Once the courtyard has fallen,
// the Sala Narad takes no orders (C): in place of the order, the duel for
// it, the guild's champions in their order, the rival's hidden, the last
// turn's duels and their score, and for the leader or a deputy "Ustaw
// czempionów", a sheet to choose them and set their order.
// The order sheet: a section of the ring under attack, picked on the field
// or on the list, then the way (the side's three, or scouting or a ruse
// instead of fighting), with the order's strength and the guild's orders
// on that section, and "Wydaj rozkaz". The words come with the answer, in
// the page's language. mountGuildSiege(container) adds the part and gives
// { unmount() }.

import { createArena } from './arena.js';
import { guildBoardArt, resourceArt } from './art.js';
import { crestMark } from './crest.js';
import { fill, h, icon, setTimer } from './dom.js';
import { countOf, dateTimeFormat, formatCountdown, formatNumber, timeFormat } from './format.js';
import { COURT_FIELD } from './guild-board-art.js';
// [Nowy Gród]
import { DRAWN_FIELD } from './guild-board-art.js';
import { oldBoards } from './old-boards.js';
import { COURT } from './guild-court-plan.js';
// [/Nowy Gród]
import { fxSiegeDonation, fxSiegeOrder, guildFxOn, watchSiegeNews } from './guild-fx.js';
import { donationChange } from './guild-fx-plan.js';
import { t } from './i18n.js';
import { CLASS_ICONS } from './icons.js';
import { reorderable } from './reorder.js';
import { firstSiegeTutorial, siegeTutorialButton } from './siege-tutorial.js';
import { call, serverNow, state } from './state.js';
import { afterSheet, closeSheet, confirmAction, howItWorks, openSheet, toast, withButton } from './ui.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (whole, name) => (Object.hasOwn(vars, name) ? String(vars[name]) : whole));

function svg(tag, attributes) {
  const element = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
  return element;
}

// A character in a fight's line: "Bożydar (poz. 149)".
const who = (one) => t('{name} (poz. {level})', { name: one.name, level: one.level });

// The siege's blocks folded or open as the player left them on this device
// (1410), as the screens' parts keep theirs (ui.js, foldPart): '1' open,
// '0' folded, under insight-fold-siege-<block>, the same block on both
// sides; else as the block opens by default.
const FOLD_KEY = 'insight-fold-siege-';
function leftOpen(key, open) {
  try {
    const left = localStorage.getItem(FOLD_KEY + key);
    return left === null ? open : left === '1';
  } catch {
    return open;
  }
}
function keepOpen(key, open) {
  try {
    localStorage.setItem(FOLD_KEY + key, open ? '1' : '0');
  } catch {
    // Kept while the page is open.
  }
}

export function mountGuildSiege(container) {
  let view = null;
  let gone = false;
  // The side shown: at first as show() picks it, then the switch's.
  let side = null;
  // A fight played back now, stopped when the part goes.
  let watching = null;
  // The effects of what came on the siege shown still waiting to come in
  // sight (GUILD_FX, guild-fx.js), stopped when the page is drawn anew.
  let news = null;
  const clocks = [];
  const body = h('div', { class: 'siege' }, h('section', { class: 'card' }, h('p', { class: 'muted', text: t('Wczytywanie…') })));
  container.append(body);

  // The siege shown, or null where the guild has none on that side.
  const now = () => (view ? view.sides[side] : null);
  const sectionOf = (id) => view.sections.find((section) => section.id === id);
  const ringOf = (id) => view.rings.findIndex((ring) => ring.sections.includes(id)) + 1;
  const ways = () => [...view.ways[side], ...view.ways.both];
  const wayOf = (id) => ways().find((way) => way.id === id);
  const fights = (id) => view.ways[side].some((way) => way.id === id);
  // A section's state in words, in the gender of its name.
  const stateWord = (id, status) => view.texts.states[status][sectionOf(id).gender];
  // A ring's place against the ring under attack: fallen, under attack or
  // still shut; every ring fallen once the whole fort is taken.
  const ringStatus = (ring) => {
    const siege = now();
    if (siege.end?.result === 'taken') return 'fallen';
    return ring < siege.ring ? 'fallen' : ring === siege.ring ? 'now' : 'locked';
  };
  // Whether a section is a target this turn: in the ring under attack.
  const open = (id) => ringOf(id) === now().ring;
  // Whether orders are given now: while the siege goes on, but not while
  // the champions' duels decide the Sala Narad (1388 C).
  const ordering = () => now().state === 'going' && !now().hall;
  // Whether an order can go to a section: one of the ring under attack.
  const orderable = (id) => open(id) && ordering();

  // --- The folds (1410). --------------------------------------------------

  // The blocks of the side shown that fold, as drawn.
  const folds = () => [...body.querySelectorAll('details[data-fold]')];

  // "Zwiń wszystko" while any block is open, else "Rozwiń wszystko".
  function syncFoldAll() {
    const button = body.querySelector('.siege-fold-all');
    if (button) button.textContent = folds().some((fold) => fold.open) ? t('Zwiń wszystko') : t('Rozwiń wszystko');
  }

  // Every block folded at once, or opened, and kept so.
  function foldAll() {
    const open = !folds().some((fold) => fold.open);
    for (const fold of folds()) {
      fold.open = open;
      keepOpen(fold.dataset.fold, open);
    }
    syncFoldAll();
  }

  // A fold's few words of what lies inside, each of their parts („Wydane: 9
  // z 12”, „2 odcinki uszkodzone”) whole on its line.
  const noteParts = (text) => text.split(', ').map((part, index) => [index > 0 && ', ', h('span', { class: 'siege-fold-part', text: part })]);

  // A block of the siege that folds under its title (the author, 1410:
  // „niech będzie opcja zwijania wszystkiego - wyników tury i machin
  // również”), as the clashes do, with ▶ or ▼ before the title: open as
  // the player left it on this device (`key`), else as `open` says; while
  // folded, `note`, a few words of what lies inside, after the title. The
  // title is the card's heading (`heading` h2, `id` for its label) or a
  // part's in a card (h3); the block's parts lie under it as the card had
  // them.
  function foldBlock({ key, open = true, title, id = null, note = null, heading = 'h2' }, ...children) {
    const fold = h('details', { class: 'guild-members siege-fold', open: leftOpen(key, open), 'data-fold': key });
    fold.append(
      h(
        'summary',
        { class: 'guild-members-toggle siege-fold-toggle', onClick: () => keepOpen(key, !fold.open) },
        h(heading, { class: heading === 'h2' ? 'card-title siege-fold-title' : 'guild-subtitle siege-fold-title', id, text: title }),
        note && h('span', { class: 'siege-fold-note' }, ' · ', noteParts(note)),
      ),
      h('div', { class: 'siege-fold-body' }, children),
    );
    fold.addEventListener('toggle', syncFoldAll);
    return fold;
  }

  // The side first shown: the one the page's address asks for
  // (?siege=attack or ?siege=defend, as a link to the defence would), else
  // the one the server puts first.
  function show(next) {
    if (gone) return;
    view = next;
    if (!side) {
      const asked = new URLSearchParams(location.search).get('siege');
      side = asked === 'attack' || asked === 'defend' ? asked : (view.side ?? 'attack');
    }
    render();
  }

  // --- The head: the switch, the rival, the turn and the rings. -----------

  function sideSwitch() {
    return h(
      'div',
      { class: 'segmented siege-sides', role: 'group', 'aria-label': view.texts.sidesLabel },
      ['attack', 'defend'].map((id) =>
        h(
          'button',
          {
            type: 'button',
            class: 'segmented-option',
            'aria-pressed': String(id === side),
            'data-side': id,
            onClick: () => {
              if (id === side) return;
              side = id;
              render();
            },
          },
          icon(id === 'attack' ? 'swords' : 'shield', { size: 16 }),
          h('span', { text: view.texts.sides[id] }),
        ),
      ),
    );
  }

  function clock(endsAt) {
    const time = h('span', { class: 'siege-clock' });
    const tick = () => setTimer(time, formatCountdown(endsAt - serverNow()));
    tick();
    clocks.push(tick);
    return time;
  }

  // The turn's line: the turn and the time left in it; before the siege
  // the time to its start, after it that it is over.
  function turnLine() {
    const siege = now();
    const { texts } = view;
    const dot = h('span', { class: 'siege-turn-dot', 'aria-hidden': 'true', text: '·' });
    if (siege.state === 'waiting') {
      return h('p', { class: 'siege-turn' }, h('span', { class: 'siege-turn-ends' }, icon('hourglass', { size: 14 }), `${texts.startsIn.replace('{time}', '').trim()} `, clock(siege.startsAt)));
    }
    if (siege.state === 'ended') {
      return h('p', { class: 'siege-turn' }, h('strong', { class: 'siege-turn-number', text: texts.end.title }), dot, h('span', { class: 'siege-turn-ends', text: filled(texts.turn, { turn: siege.turn.number, turns: siege.turn.of }) }));
    }
    return h(
      'p',
      { class: 'siege-turn' },
      h('strong', { class: 'siege-turn-number', text: filled(texts.turn, { turn: siege.turn.number, turns: siege.turn.of }) }),
      dot,
      h('span', { class: 'siege-turn-ends' }, icon('hourglass', { size: 14 }), `${texts.turnEnds.replace('{time}', '').trim()} `, clock(siege.turn.endsAt)),
    );
  }

  // The head where the guild has no siege on the side shown: the switch
  // and why.
  function noneCard() {
    const { texts } = view;
    return h(
      'section',
      { class: 'card siege-head', 'aria-labelledby': 'siege-title', 'data-guide': 'siege-head' },
      h('div', { class: 'siege-head-top' }, h('h2', { class: 'card-title', id: 'siege-title' }, icon('keep', { size: 22 }), texts.title)),
      sideSwitch(),
      h('p', { class: 'siege-lead', text: view.none ? texts.none[view.none] : texts.noSide[side] }),
    );
  }

  function headCard() {
    const siege = now();
    const { texts } = view;
    const { rival } = siege;
    const [before, after] = texts.lead[side].split('{rival}');
    return h(
      'section',
      { class: 'card siege-head', 'aria-labelledby': 'siege-title', 'data-guide': 'siege-head' },
      // "Zwiń wszystko" beside the title (1410), where the blocks fold: not
      // at the Sala Narad, whose duel stands open.
      h(
        'div',
        { class: 'siege-head-top' },
        h('h2', { class: 'card-title', id: 'siege-title' }, icon('keep', { size: 22 }), texts.title),
        !siege.hall && h('button', { type: 'button', class: 'button button--world button--small siege-fold-all', onClick: foldAll }),
      ),
      sideSwitch(),
      // The rival by its crest, kept with the first word of its name.
      h('p', { class: 'siege-lead' }, before, crestMark(rival.crest, { guild: rival.tag }), `\u2060${rival.name} [${rival.tag}]${after}`),
      turnLine(),
      h(
        'ol',
        { class: 'siege-rings', 'aria-label': filled(texts.ring, { ring: siege.ring, rings: view.rings.length, name: view.rings[siege.ring - 1].name }) },
        view.rings.map((ring, index) => {
          const status = ringStatus(index + 1);
          return h(
            'li',
            { class: `siege-ring siege-ring--${status}` },
            h('span', { class: 'siege-ring-number', text: String(index + 1) }),
            h('span', { class: 'siege-ring-name', text: ring.name }),
            status === 'locked' && icon('lock', { size: 12 }),
            status === 'fallen' && icon('close', { size: 12 }),
          );
        }),
      ),
    );
  }

  // --- The character's order. ---------------------------------------------

  // What a fighting order on `section` the `way` weighs: the character's
  // strength with the side's built machines there that strengthen it.
  function strengthOf(section, way) {
    const siege = now();
    const helping = view.machines[side].filter(
      (machine) => siege.machines.find((one) => one.id === machine.id)?.ready && machine.sections.includes(section) && (!machine.ways || machine.ways.includes(way)),
    );
    const bonus = helping.reduce((sum, machine) => sum + machine.bonus, 0);
    return { strength: Math.round(siege.strength * (1 + bonus / 100)), helping };
  }

  const orderText = (order) => filled(view.texts.order.given, { way: wayOf(order.way)?.name ?? order.way, section: sectionOf(order.section)?.name ?? order.section });

  // The character's own clash in the turn before (1388 A): won, lost or
  // drawn against whom, or without a pair; none without a fighting order
  // then.
  function ownClash() {
    const { clashes } = now();
    const own = clashes?.own;
    if (!own) return null;
    const words = view.texts.clashes.own;
    const text = own.result === 'alone' ? filled(words.alone, { turn: clashes.turn }) : filled(words[own.result], { turn: clashes.turn, name: who(own.rival) });
    return h('p', { class: `siege-own-clash siege-own-clash--${own.result}` }, icon('swords', { size: 16 }), h('span', { text }));
  }

  // Before the siege: when it starts, and that the machines are built in
  // the meantime.
  function waitingCard() {
    const siege = now();
    const { texts } = view;
    return h(
      'section',
      { class: 'card siege-order siege-order--none', 'aria-labelledby': 'siege-order-title' },
      h('h2', { class: 'card-title', id: 'siege-order-title', text: texts.waiting.title }),
      h('p', { class: 'siege-order-none', text: filled(texts.waiting[side], { start: texts.phaseStarts[siege.phase] ?? '' }) }),
      h('p', { class: 'muted siege-order-note', text: texts.order.lost }),
    );
  }

  // After the siege: how it ended and what it brought the guild and the
  // character.
  function endCard() {
    const siege = now();
    const { texts } = view;
    const { end } = siege;
    return h(
      'section',
      { class: `card siege-order siege-end siege-end--${end?.result ?? 'held'}`, 'aria-labelledby': 'siege-order-title' },
      h('h2', { class: 'card-title', id: 'siege-order-title', text: texts.end.title }),
      end && h('p', { class: 'siege-order-none', text: end.text }),
      ...(end?.lines ?? []).map((line) => h('p', { class: 'siege-end-line', text: line })),
    );
  }

  // „Powtarzaj mój rozkaz” (1491 B, the author's choice, 5.12.2026): a
  // switch under the order; while on, the order of each turn comes back by
  // itself in the next (the server's resolveTurn), until changed or the
  // switch turned off. Turned on without an order this turn, the last one
  // comes back at once.
  function repeatRow() {
    const siege = now();
    const words = view.texts.order;
    if (!words.repeat) return null;
    return h(
      'div',
      { class: 'siege-repeat', 'data-guide': 'siege-repeat' },
      h('span', { class: 'siege-repeat-text' }, h('strong', { id: 'siege-repeat-label', text: words.repeat }), h('span', { class: 'muted', id: 'siege-repeat-hint', text: words.repeatHint })),
      h('button', {
        type: 'button',
        class: 'toggle siege-repeat-switch',
        role: 'switch',
        'aria-checked': String(Boolean(siege.repeat)),
        'aria-labelledby': 'siege-repeat-label',
        'aria-describedby': 'siege-repeat-hint',
        text: siege.repeat ? t('Włączone') : t('Wyłączone'),
        onClick: (event) =>
          withButton(event.currentTarget, async () => {
            const answer = await call('POST', '/api/guild/siege/repeat', { side, repeat: !siege.repeat });
            show(answer);
            if (answer.text) toast(answer.text);
          }),
      }),
    );
  }

  function orderCard() {
    const siege = now();
    if (siege.state === 'waiting') return waitingCard();
    if (siege.state === 'ended') return endCard();
    const { texts } = view;
    const { order } = siege;
    if (!order) {
      return h(
        'section',
        { class: 'card siege-order siege-order--none', 'aria-labelledby': 'siege-order-title' },
        h('h2', { class: 'card-title', id: 'siege-order-title', text: texts.order.title }),
        h('p', { class: 'siege-order-none', text: texts.order.none }),
        h('button', { type: 'button', class: 'button button--system siege-give', 'data-guide': 'siege-give', onClick: () => orderSheet() }, icon(side === 'attack' ? 'swords' : 'shield', { size: 22 }), texts.order.give),
        repeatRow(),
        h('p', { class: 'muted siege-order-note', text: texts.order.lost }),
        ownClash(),
      );
    }
    const way = wayOf(order.way);
    const { strength, helping } = strengthOf(order.section, order.way);
    return h(
      'section',
      { class: 'card siege-order', 'aria-labelledby': 'siege-order-title' },
      h('h2', { class: 'card-title', id: 'siege-order-title', text: texts.order.title }),
      h(
        'div',
        { class: 'siege-order-given' },
        h('span', { class: 'siege-order-icon', 'aria-hidden': 'true' }, icon(way?.icon ?? 'swords', { size: 26 })),
        h(
          'span',
          { class: 'siege-order-text' },
          h('strong', { text: orderText(order) }),
          fights(order.way) &&
            h('span', { class: 'siege-order-strength', text: [filled(texts.order.strength, { strength: formatNumber(strength) }), ...helping.map((machine) => filled(texts.sheet.machine, { machine: machine.name, bonus: machine.bonus }))].join(' · ') }),
        ),
        h('button', { type: 'button', class: 'button button--world button--small siege-change', onClick: () => orderSheet(order.section, order.way) }, texts.order.change),
      ),
      repeatRow(),
      h('p', { class: 'muted siege-order-note', text: texts.order.hidden }),
      ownClash(),
    );
  }

  // --- The field. ---------------------------------------------------------

  // The court the siege is fought on, as the board has it (guild-board.js), the old one
  // with „Stary Obóz” too: its picture and the Sala Narad's, with where each section
  // lies on it.
  function courtOf() {
    // [Nowy Gród]
    if (state.content.courtBoard && !oldBoards()) {
      const snow = state.character?.winterLook ? '-snow' : '';
      const src = (name) => `${COURT.art}${name}${snow}.png`;
      return { ...DRAWN_FIELD, art: src('ground'), hallArt: src('hall'), look: ` siege-field--drawn${snow && ' siege-field--snow'}` };
    }
    // [/Nowy Gród]
    const board = state.content.guildBoard;
    return { ...COURT_FIELD, art: guildBoardArt(board?.art ?? 'guild-court'), hallArt: guildBoardArt(board?.places.find((place) => place.id === 'hall')?.art ?? 'guild-hall'), look: '' };
  }

  // The court with the sections' marks and tags. `pick` (the order sheet):
  // the tags of the ring under attack are buttons that pick their section,
  // with only their names; otherwise the tags say each section's state, its
  // durability and the guild's orders there, and while orders are given a
  // tap on one of the ring under attack opens the order sheet on it.
  function field({ pick = null, chosen = null } = {}) {
    const siege = now();
    const { art, hallArt, look, width, height, top, bottom, unit, hall, sections } = courtOf();
    const rows = bottom - top;
    // The marks in the units of the old picture, so that their lines keep their width.
    const own = (value) => Math.round((value / unit) * 100) / 100;
    const points = (line) => line.map((point) => point.map(own).join(',')).join(' ');
    const boxed = ([x, y, wide, high], more = 0) => ({ x: own(x) - more, y: own(y) - more / 2, width: own(wide) + 2 * more, height: own(high) + 1.5 * more });
    const marks = svg('svg', { class: 'siege-marks', viewBox: `0 ${own(top)} ${own(width)} ${own(rows)}`, 'aria-hidden': 'true', focusable: 'false' });
    for (const [id, shape] of Object.entries(sections)) {
      const section = siege.sections[id];
      const status = ringStatus(ringOf(id));
      const className = `siege-mark siege-mark--${section.state} siege-mark--${status}${id === chosen ? ' siege-mark--chosen' : ''}`;
      if (shape.walls) marks.append(...['edge', 'wall'].map((part) => svg('polyline', { class: `${className} siege-mark-${part}`, points: points(shape.walls) })));
      else if (shape.area) marks.append(svg('polygon', { class: `${className} siege-mark-area`, points: points(shape.area) }));
      else if (shape.box) marks.append(svg('rect', { class: `${className} siege-mark-area siege-mark-gate`, ...boxed(shape.box), rx: 10 }));
      else if (shape.hall) marks.append(svg('rect', { class: `${className} siege-mark-area`, ...boxed([hall.x, hall.y, hall.width, hall.height], 4), rx: 8 }));
    }
    const fieldX = (x) => `${((x / width) * 100).toFixed(3)}%`;
    const fieldY = (y) => `${(((y - top) / rows) * 100).toFixed(3)}%`;
    const tags = Object.entries(sections).map(([id, shape]) => {
      const section = siege.sections[id];
      const name = sectionOf(id).name;
      const status = ringStatus(ringOf(id));
      const [x, y] = shape.label;
      // The character's own order of this turn stands on its section's tag.
      const mine = !pick && siege.order?.section === id && fights(siege.order.way);
      const className = `siege-tag siege-tag--${section.state} siege-tag--${status} siege-tag--${shape.align ?? 'center'}${id === chosen ? ' siege-tag--chosen' : ''}${mine ? ' siege-tag--mine' : ''}`;
      const position = { left: fieldX(x), top: fieldY(y) };
      if (pick) {
        // A section taken is no target any more.
        const enabled = orderable(id) && section.state !== 'broken';
        return h(
          'button',
          { type: 'button', class: className, style: position, 'data-section': id, disabled: !enabled, 'aria-pressed': String(id === chosen), onClick: () => pick(id) },
          h('span', { class: 'siege-tag-name', text: name }),
          status !== 'now' && icon('lock', { size: 11 }),
          status === 'now' && section.state === 'broken' && h('span', { class: 'siege-tag-state', text: stateWord(id, 'broken') }),
        );
      }
      // The Sala Narad while the champions' duels decide it (1388 C): its
      // name with crossed swords, no durability and no orders.
      if (status === 'now' && siege.hall) {
        return h(
          'span',
          { class: `${className} siege-tag--duel`, style: position, role: 'img', 'aria-label': `${name}: ${view.texts.hall.title}` },
          h('span', { class: 'siege-tag-row' }, h('span', { class: 'siege-tag-name', text: name }), icon('swords', { size: 11 })),
        );
      }
      const bar = h('span', { class: 'siege-tag-fill' });
      bar.style.width = `${section.durability}%`;
      const parts = [
        h(
          'span',
          { class: 'siege-tag-row' },
          h('span', { class: 'siege-tag-name', text: name }),
          // A ring not open yet: its sections' names with a padlock only.
          status === 'locked' && icon('lock', { size: 11 }),
          section.ours > 0 && h('span', { class: 'siege-tag-ours', title: view.texts.fieldHint }, icon(side === 'attack' ? 'swords' : 'shield', { size: 11 }), String(section.ours)),
        ),
        status === 'locked'
          ? null
          : section.state === 'broken'
            ? h('span', { class: 'siege-tag-state', text: stateWord(id, 'broken') })
            : h('span', { class: 'siege-tag-row' }, h('span', { class: 'siege-tag-bar', 'aria-hidden': 'true' }, bar), h('span', { class: 'siege-tag-percent', text: `${section.durability}%` })),
      ];
      const label = `${name}: ${status === 'locked' ? view.texts.locked : stateWord(id, section.state)}, ${section.durability}%`;
      return orderable(id) && section.state !== 'broken'
        ? h('button', { type: 'button', class: className, style: position, 'data-section': id, 'aria-label': label, onClick: () => orderSheet(id, siege.order?.section === id ? siege.order.way : null) }, parts)
        : h('span', { class: className, style: position, role: 'img', 'aria-label': label }, parts);
    });
    const picture = (name, src, style) => src && h('img', { class: `siege-field-${name}`, src, alt: '', decoding: 'async', draggable: 'false', style });
    return h(
      'div',
      { class: `siege-field${look}${pick ? ' siege-field--pick' : ''}`, role: 'group', 'aria-label': view.texts.field, vars: { '--field-shape': String(width / rows) } },
      picture('ground', art, { top: `${(-top / rows) * 100}%`, height: `${(height / rows) * 100}%` }),
      picture('hall', hallArt, { left: fieldX(hall.x), top: fieldY(hall.y), width: `${(hall.width / width) * 100}%` }),
      marks,
      tags,
    );
  }

  // The field; the line on the numbers by the sections only while orders
  // are given (none at the Sala Narad's duels).
  function fieldCard() {
    return h('section', { class: 'card siege-field-card', 'aria-label': view.texts.field }, field(), ordering() && h('p', { class: 'muted siege-field-hint', text: view.texts.fieldHint }));
  }

  // --- The guild's orders, the results, the scouting. ---------------------

  function ordersCard() {
    const siege = now();
    const { texts } = view;
    const { orders } = siege;
    const share = orders.of > 0 ? orders.given / orders.of : 0;
    const fillBar = h('div', { class: 'meter-fill' });
    fillBar.style.width = `${share * 100}%`;
    // The sections with orders of the guild, the ring under attack first,
    // each with its orders by way.
    const tallied = view.sections.filter((section) => siege.sections[section.id].ours > 0).sort((a, b) => Number(open(b.id)) - Number(open(a.id)) || siege.sections[b.id].ours - siege.sections[a.id].ours);
    const count = filled(texts.orders.count, { given: orders.given, members: orders.of });
    return h(
      'section',
      { class: 'card siege-orders', 'aria-labelledby': 'siege-orders-title' },
      foldBlock(
        { key: 'orders', title: texts.orders.title, id: 'siege-orders-title', note: count },
        h(
          'div',
          { class: 'meter guild-meter siege-orders-meter' },
          h('div', { class: 'meter-label' }, h('span', { text: count })),
          h('div', { class: 'meter-track', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': orders.of, 'aria-valuenow': orders.given }, fillBar),
        ),
        h(
          'ul',
          { class: 'siege-tally' },
          tallied.map((section) =>
            h(
              'li',
              { class: 'siege-tally-row' },
              h('span', { class: 'siege-tally-name', text: section.name }),
              h(
                'span',
                { class: 'siege-tally-ways' },
                Object.entries(siege.sections[section.id].ways).map(([id, count]) => h('span', { class: 'siege-tally-way', title: wayOf(id)?.name ?? id }, icon(wayOf(id)?.icon ?? 'swords', { size: 14 }), h('span', { text: `${wayOf(id)?.name ?? id} ${count}` }))),
              ),
            ),
          ),
        ),
        h(
          'details',
          { class: 'guild-members siege-who-fold' },
          h('summary', { class: 'guild-members-toggle', text: `${texts.orders.who} (${orders.given}/${orders.of})` }),
          h(
            'ul',
            { class: 'siege-who' },
            orders.members.map((member) =>
              h(
                'li',
                { class: `siege-who-row${member.order ? '' : ' siege-who-row--waiting'}${member.own ? ' siege-who-row--own' : ''}` },
                icon(CLASS_ICONS[member.classId] ?? 'person', { size: 16, className: 'chat-class' }),
                h('span', { class: 'siege-who-name', text: member.name }),
                h('span', { class: 'chat-level', text: t('poz. {level}', { level: member.level }) }),
                h('span', { class: 'siege-who-order', text: member.order ? orderText(member.order) : texts.orders.waiting }),
              ),
            ),
          ),
        ),
        h('p', { class: 'muted', text: texts.orders.coordinate }),
      ),
    );
  }

  // --- The players' fights (1388). ---------------------------------------

  // A fight played back as the Arena plays its fights (pvp-arena.js): in a
  // sheet under its title and its line (words, or the parts of a clash's
  // line), on the Arena's sand, stopped once the sheet closes or the part
  // goes. Its log (`fight`, its address) is fetched at the tap.
  async function watch(fightId, title, line) {
    const { fight, board } = await call('GET', `/api/guild/siege/replay?fight=${encodeURIComponent(fightId)}`);
    if (gone) return;
    watching?.stop();
    const playback = createArena(fight, { autoplay: 'now', board });
    watching = playback;
    openSheet(h('h2', { class: 'sheet-title', text: title }), h('p', { class: 'pvp-arena-result' }, line), playback.element);
    afterSheet(() => {
      playback.stop();
      if (watching === playback) watching = null;
    });
  }

  // Won, lost or drawn for the guild, as the Arena's badge says it.
  const badge = (fight) => {
    const result = fight.draw ? 'draw' : fight.won ? 'win' : 'loss';
    return h('span', { class: `pvp-arena-badge pvp-arena-badge--${result}`, text: { win: t('Wygrana'), loss: t('Przegrana'), draw: t('Remis') }[result] });
  };

  // A fight's row of the Sala Narad's duels: its badge, its line and
  // "Obejrzyj walkę"; `title`, the playback sheet's.
  function fightRow(fight, line, title) {
    return h(
      'li',
      { class: 'siege-fight' },
      badge(fight),
      h('p', { class: 'siege-fight-text', text: line }),
      h(
        'button',
        {
          type: 'button',
          class: 'button button--world button--small pvp-arena-watch',
          'aria-label': `${t('Obejrzyj walkę')}: ${line}`,
          onClick: (event) => withButton(event.currentTarget, () => watch(fight.fight, title, line)),
        },
        icon('eye', { size: 16 }),
        h('span', { text: t('Obejrzyj walkę') }),
      ),
    );
  }

  // A duel's line of the Sala Narad, its winner first: the guild's
  // character or the rival's; a draw names the guild's first.
  const fightLine = (words, fight, vars = {}) =>
    fight.draw
      ? filled(words.duelDraw, { ...vars, ours: who(fight.ours), theirs: who(fight.theirs) })
      : filled(words.duel, { ...vars, winner: who(fight.won ? fight.ours : fight.theirs), loser: who(fight.won ? fight.theirs : fight.ours) });

  // A clash's pair in one line (1402): how it ended for the guild in the
  // Arena's badge, the guild's member against the rival's („Wojmira (poz.
  // 146) – Bożydar (poz. 149)”, each side whole on its line where the row
  // is narrow) and the eye that plays the fight back under `title`, with
  // the badge and the line.
  function pairRow(pair, title) {
    const sides = () => [h('span', { class: 'siege-pair-side', text: who(pair.ours) }), ' – ', h('span', { class: 'siege-pair-side', text: who(pair.theirs) })];
    return h(
      'li',
      { class: 'siege-pair' },
      badge(pair),
      h('p', { class: 'siege-pair-text' }, sides()),
      h(
        'button',
        {
          type: 'button',
          class: 'button button--world button--small siege-pair-watch',
          'aria-label': `${t('Obejrzyj walkę')}: ${who(pair.ours)} – ${who(pair.theirs)}`,
          title: t('Obejrzyj walkę'),
          onClick: (event) => withButton(event.currentTarget, () => watch(pair.fight, title, h('span', { class: 'siege-pair-result' }, badge(pair), ' ', sides()))),
        },
        icon('eye', { size: 18 }),
      ),
    );
  }

  // The clashes of the turn before (1388 A), folded by default as the
  // guild's "Kto już wydał rozkaz" (the author, 1402: „Strasznie rozległe
  // to jest i musi być zwijane mocno i to domyślnie”): one row with the
  // guild's pairs won and lost, and in it each section folded again with
  // its own; an open section shows its pairs and who had no pair.
  function clashesPart() {
    const { clashes } = now();
    if (!clashes || clashes.sections.length === 0) return null;
    const words = view.texts.clashes;
    const title = filled(words.title, { turn: clashes.turn });
    const score = (pairs) => {
      const drawn = pairs.filter((pair) => pair.draw).length;
      const vars = { won: pairs.filter((pair) => pair.won).length, lost: pairs.filter((pair) => !pair.won && !pair.draw).length, drawn };
      return filled(drawn > 0 ? words.scoreDraws : words.score, vars);
    };
    // Folded by default, then as the player left it (1410).
    const fold = h('details', { class: 'guild-members siege-clashes', open: leftOpen('clashes', false), 'data-fold': 'clashes' });
    fold.addEventListener('toggle', syncFoldAll);
    fold.append(
      h('summary', { class: 'guild-members-toggle siege-clashes-toggle', onClick: () => keepOpen('clashes', !fold.open) }, title, ' · ', h('span', { class: 'siege-clashes-score' }, noteParts(score(clashes.sections.flatMap((one) => one.pairs))))),
      ...clashes.sections.map((one) => {
        const name = sectionOf(one.section)?.name ?? one.section;
        return h(
          'details',
          { class: 'guild-members siege-clash' },
          h('summary', { class: 'guild-members-toggle siege-clash-toggle' }, name, ' · ', h('span', { class: 'siege-clashes-score' }, noteParts(score(one.pairs)))),
          h(
            'ul',
            { class: 'siege-pairs' },
            one.pairs.map((pair) => pairRow(pair, `${title} · ${name}`)),
          ),
          one.alone.length > 0 && h('p', { class: 'muted siege-clash-alone', text: filled(words.alone, { names: one.alone.map(who).join(', ') }) }),
        );
      }),
    );
    return fold;
  }

  function resultsCard() {
    const siege = now();
    const { texts } = view;
    const outcome = (row) =>
      row.outcome === 'broken'
        ? texts.results.broken
        : row.outcome === 'damage'
          ? filled(texts.results.damage, { damage: row.change })
          : row.outcome === 'repair'
            ? filled(texts.results.repair, { repair: row.change })
            : texts.results.held;
    const own = side === 'attack' ? 'attack' : 'defence';
    // While folded (1410): how many sections fell, lost durability or
    // were repaired, else that nothing changed; where the scouts saw how
    // many.
    const rows = siege.results?.rows ?? [];
    const counted = (outcome, forms) => {
      const count = rows.filter((row) => row.outcome === outcome).length;
      return count > 0 && countOf(count, ...forms);
    };
    const results = [counted('broken', texts.results.brokenForms), counted('damage', texts.results.damagedForms), counted('repair', texts.results.repairedForms)].filter(Boolean).join(', ') || texts.results.held;
    const scouted = siege.scouting.map((scout) => `${sectionOf(scout.section)?.name ?? scout.section}: ${formatNumber(scout.count)}`).join(', ');
    return h(
      'section',
      { class: 'card siege-results', 'aria-labelledby': 'siege-results-title' },
      !siege.results && h('h2', { class: 'card-title', id: 'siege-results-title', text: texts.results.none }),
      siege.results &&
        foldBlock(
          { key: 'results', title: filled(texts.results.title, { turn: siege.results.turn }), id: 'siege-results-title', note: results },
          h(
            'ul',
            { class: 'siege-result-list' },
            siege.results.rows.map((row) =>
              h(
                'li',
                { class: `siege-result siege-result--${row.outcome}` },
                h('span', { class: 'siege-result-name', text: sectionOf(row.section)?.name ?? row.section }),
                h(
                  'span',
                  { class: 'siege-result-numbers' },
                  h('span', { class: own === 'attack' ? 'siege-result-own' : '', text: `${texts.results.attack} ${formatNumber(row.attack)}` }),
                  ' · ',
                  h('span', { class: own === 'defence' ? 'siege-result-own' : '', text: `${texts.results.defence} ${formatNumber(row.defence)}` }),
                ),
                h('span', { class: 'chip siege-result-outcome', text: outcome(row) }),
              ),
            ),
          ),
          clashesPart(),
        ),
      // This turn's scouting, while orders are given.
      ordering() &&
        foldBlock(
          { key: 'scouting', title: texts.scouting.title, heading: 'h3', note: scouted || null },
          siege.scouting.length === 0
            ? h('p', { class: 'muted', text: texts.scouting.none })
            : h(
                'ul',
                { class: 'siege-scout-list' },
                siege.scouting.map((scout) =>
                  h(
                    'li',
                    { class: 'siege-scout' },
                    icon('eye', { size: 16 }),
                    h('strong', { text: sectionOf(scout.section)?.name ?? scout.section }),
                    h('span', { text: filled(texts.scouting.count[side], { count: scout.count }) }),
                    h('span', { class: 'muted siege-scout-by', text: filled(texts.scouting.by, { name: scout.by, time: timeFormat.format(new Date(scout.at)) }) }),
                  ),
                ),
              ),
        ),
    );
  }

  // --- The machines. ------------------------------------------------------

  function machinesCard() {
    const siege = now();
    const { texts } = view;
    // While folded (1410): how many of them are built.
    const ready = view.machines[side].filter((machine) => siege.machines.find((one) => one.id === machine.id)?.ready).length;
    // Donations go to the machines till the siege ends, from the players'
    // Wymiana's level on.
    const donating = siege.state !== 'ended' && !view.donation.locked;
    return h(
      'section',
      { class: 'card siege-machines', 'aria-labelledby': 'siege-machines-title' },
      foldBlock(
        { key: 'machines', title: texts.machines.title[side], id: 'siege-machines-title', note: filled(texts.machines.summary, { ready, count: view.machines[side].length }) },
        h(
          'ul',
          { class: 'siege-machine-list' },
          view.machines[side].map((machine) => {
            const own = siege.machines.find((one) => one.id === machine.id);
            const totals = Object.values(own.progress).reduce(([have, need], [a, b]) => [have + a, need + b], [0, 0]);
            const percent = Math.floor((totals[0] / Math.max(1, totals[1])) * 100);
            return h(
              'li',
              { class: `siege-machine${own.ready ? ' siege-machine--ready' : ''}` },
              h('span', { class: 'siege-machine-icon', 'aria-hidden': 'true' }, icon(machine.icon, { size: 26 })),
              h(
                'div',
                { class: 'siege-machine-body' },
                h('p', { class: 'siege-machine-head' }, h('strong', { text: machine.name }), h('span', { class: `chip siege-machine-state${own.ready ? ' siege-machine-state--ready' : ''}`, text: own.ready ? texts.machines.ready : filled(texts.machines.building, { percent }) })),
                h('p', { class: 'muted siege-machine-text', text: filled(machine.text, { bonus: machine.bonus }) }),
                !own.ready &&
                  Object.entries(own.progress).map(([resource, [have, need]]) => {
                    const fillBar = h('div', { class: 'meter-fill' });
                    fillBar.style.width = `${Math.min(100, (have / need) * 100)}%`;
                    return h(
                      'div',
                      { class: 'meter guild-meter siege-machine-meter' },
                      h('div', { class: 'meter-label' }, h('span', { text: view.resources[resource]?.name ?? resource }), h('span', { class: 'meter-value', text: `${formatNumber(have)} / ${formatNumber(need)}` })),
                      h('div', { class: 'meter-track' }, fillBar),
                    );
                  }),
              ),
              !own.ready &&
                donating &&
                h('button', {
                  type: 'button',
                  class: 'button button--world button--small siege-machine-donate',
                  text: texts.machines.donate,
                  onClick: () => donationSheet(machine),
                }),
            );
          }),
        ),
        h('p', { class: 'muted', text: texts.machines.how }),
        siege.state !== 'ended' && view.donation.locked && h('p', { class: 'muted siege-machine-locked', text: filled(texts.machines.sheet.level, { level: view.donation.level }) }),
      ),
    );
  }

  // "Wpłać" on a machine (1379 A), as the Siedziba's donation
  // (guild-seat.js): a field for each resource the machine still lacks, with
  // what the character holds, the quick amounts and "Do końca", what the
  // machine still lacks of it; each up to what the character holds and the
  // machine lacks. "Wpłać" asks first, as the donation never comes back.
  function donationSheet(machine) {
    const siege = now();
    const words = view.texts.machines.sheet;
    const own = siege.machines.find((one) => one.id === machine.id);
    const fields = Object.entries(own.progress).map(([resource, [collected, need]]) => {
      const have = view.donation.have[resource] ?? 0;
      const lacking = Math.max(0, need - collected);
      const most = Math.min(have, lacking);
      const id = `siege-donate-${machine.id}-${resource}`;
      const input = h('input', { type: 'number', id, class: 'trade-number guild-seat-number', min: '0', max: String(most), step: '1', inputmode: 'numeric', placeholder: '0', disabled: most === 0 });
      const set = (amount) => {
        input.value = String(amount);
      };
      const name = view.resources[resource]?.name ?? resource;
      const genitive = view.resources[resource]?.genitive ?? resource;
      return {
        resource,
        input,
        element: h(
          'div',
          { class: 'guild-seat-field' },
          h(
            'div',
            { class: 'guild-seat-field-head' },
            h('label', { for: id, class: 'guild-seat-field-name' }, resourceArt(resource, 20), h('span', { text: name })),
            h('span', { class: 'guild-ask-have', text: filled(words.have, { have: formatNumber(have) }) }),
          ),
          lacking === 0
            ? h('p', { class: 'guild-seat-note', text: filled(words.enough, { what: genitive.charAt(0).toUpperCase() + genitive.slice(1) }) })
            : [
                input,
                h(
                  'div',
                  { class: 'guild-seat-quicks' },
                  view.donation.quick.map((amount) =>
                    h('button', { type: 'button', class: 'button button--world button--small guild-seat-quick', text: formatNumber(amount), disabled: amount > most, onClick: () => set(amount) }),
                  ),
                  h('button', { type: 'button', class: 'button button--world button--small guild-seat-quick guild-seat-quick--rest', text: words.rest, disabled: most === 0, onClick: () => set(most) }),
                ),
              ],
        ),
      };
    });
    // "300 drewna i 120 rudy żelaza": the amounts above nothing.
    const amountsText = (amounts) => {
      const parts = Object.entries(amounts)
        .filter(([, count]) => count > 0)
        .map(([resource, count]) => `${formatNumber(count)} ${view.resources[resource]?.genitive ?? resource}`);
      const { comma, and } = view.donation.list;
      return parts.length <= 1 ? (parts[0] ?? '') : `${parts.slice(0, -1).join(comma)}${and}${parts.at(-1)}`;
    };
    const send = h('button', {
      type: 'button',
      class: 'button button--system guild-seat-send siege-donate-send',
      text: words.send,
      onClick: (event) =>
        withButton(event.currentTarget, async () => {
          const amounts = Object.fromEntries(fields.map((one) => [one.resource, one.input.value.trim() === '' ? 0 : Number(one.input.value)]));
          const whole = Object.values(amounts).every((amount) => Number.isInteger(amount) && amount >= 0);
          const text = whole ? amountsText(amounts) : '';
          // What the server refuses (nothing, not a whole number) it says
          // itself; a donation goes only once the player confirms it.
          if (text && !(await confirmAction({ title: filled(words.confirmTitle, { name: machine.accusative }), text: filled(words.confirmText, { amounts: text }), confirmLabel: words.send }))) return;
          // The machine before the donation, for its effect (GUILD_FX).
          const before = guildFxOn() ? now()?.machines.find((one) => one.id === machine.id) : null;
          const answer = await call('POST', '/api/guild/siege/donate', { side, machine: machine.id, resources: amounts });
          closeSheet();
          show(answer);
          if (answer.text) toast(answer.text);
          // The resources flying into the machine (GUILD_FX).
          if (before) {
            const after = now()?.machines.find((one) => one.id === machine.id);
            fxSiegeDonation(body, { index: view.machines[side].findIndex((one) => one.id === machine.id), change: donationChange(before, after) });
          }
        }),
    });
    openSheet(
      h(
        'div',
        { class: 'siege-sheet siege-donate-sheet' },
        h('h2', { class: 'sheet-title', text: filled(words.title, { name: machine.accusative }) }),
        h('p', { class: 'muted', text: filled(machine.text, { bonus: machine.bonus }) }),
        h('div', { class: 'guild-seat-fields' }, fields.map((one) => one.element)),
        send,
      ),
    );
  }

  function footCard() {
    const siege = now();
    const { texts } = view;
    return h(
      'section',
      { class: 'card siege-foot' },
      siege && siege.state !== 'ended' && h('p', { class: 'siege-rewards' }, icon('trophy', { size: 18 }), h('span', { text: siege.rewards })),
      // The enemies' banners the guild took (1381 A), while they hang.
      view.banners?.map((banner) => h('p', { class: 'siege-rewards siege-banner' }, crestMark(banner.crest), h('span', { text: filled(texts.banner, { guild: banner.guild, date: dateTimeFormat.format(new Date(banner.until)) }) }))),
      h('p', { class: 'muted', text: texts.week }),
      // The tutorial with its clips again (SIEGE_TUTORIAL), first in the rules.
      howItWorks(null, [view.tutorial && siegeTutorialButton(view.tutorial), ...texts.how].filter(Boolean)),
    );
  }

  // --- The duel for the Sala Narad (1388 C). ------------------------------

  // A champion in its place: the number, the class, the name and the level.
  const championRow = (one, index) =>
    h(
      'li',
      { class: `siege-champion${one.own ? ' siege-champion--own' : ''}` },
      h('span', { class: 'siege-champion-number', text: String(index + 1) }),
      icon(CLASS_ICONS[one.classId] ?? 'person', { size: 16, className: 'chat-class' }),
      h('span', { class: 'siege-champion-name', text: one.name }),
      h('span', { class: 'chat-level', text: t('poz. {level}', { level: one.level }) }),
    );

  // In place of the order while the champions' duels decide the Sala Narad:
  // how they go, the guild's champions of this turn in their order, the
  // rival's hidden, "Ustaw czempionów" for the leader or a deputy, who puts
  // them up and the server's draw when nobody does, then the turn before's
  // duels with their score, whether the server drew the champions, each
  // duel to watch, and what they brought. After the siege, only the last
  // duels.
  function hallCard() {
    const siege = now();
    const { hall } = siege;
    const words = view.texts.hall;
    const { last } = hall;
    const going = siege.state === 'going';
    return h(
      'section',
      { class: 'card siege-hall', 'aria-labelledby': 'siege-hall-title' },
      h('h2', { class: 'card-title', id: 'siege-hall-title' }, icon('swords', { size: 22 }), words.title),
      going && [
        h('p', { class: 'siege-hall-lead', text: words.lead }),
        h('p', { class: 'muted siege-order-note', text: words.when }),
        h('h3', { class: 'guild-subtitle', text: words.ours }),
        hall.champions.length > 0 && h('ol', { class: 'siege-champions' }, hall.champions.map(championRow)),
        h('p', { class: 'siege-hall-theirs' }, icon('eye-off', { size: 16 }), h('span', { text: words.theirs })),
        hall.canSet && h('button', { type: 'button', class: 'button button--system siege-champions-set', onClick: () => championsSheet() }, icon('swords', { size: 20 }), words.set),
        h('p', { class: 'muted siege-order-note', text: words.who }),
        h('p', { class: 'muted siege-order-note', text: words.auto }),
      ],
      last && [
        h('h3', { class: 'guild-subtitle', text: filled(words.duels, { turn: last.turn, ours: last.ours, theirs: last.theirs }) }),
        last.drawn && h('p', { class: 'siege-hall-drawn' }, icon('dice', { size: 16 }), h('span', { text: words.drawn })),
        h(
          'ol',
          { class: 'siege-fights' },
          last.duels.map((duel, index) => fightRow(duel, fightLine(words, duel, { n: index + 1 }), words.title)),
        ),
        h('p', { class: `siege-hall-outcome siege-hall-outcome--${side}-${last.result}`, text: words.outcome[side][last.result] }),
      ],
    );
  }

  // "Ustaw czempionów" (1388 C): the champions in their places, each moved
  // by its ≡ (reorder.js, as the Stół rozbiórki's queue), the places still
  // empty under them, and the members, the strongest first, each picked
  // into the next place or taken out with a tap; "Zapisz czempionów" once
  // every place is taken (siege.champions, or every member of a smaller
  // guild).
  function championsSheet() {
    const siege = now();
    const { hall } = siege;
    const words = view.texts.hall;
    const needed = Math.min(hall.count, hall.members.length);
    const byId = new Map(hall.members.map((one) => [one.id, one]));
    let chosen = hall.champions.map((one) => one.id).filter((id) => byId.has(id));
    const places = h('div', { class: 'siege-places' });
    const list = h('ul', { class: 'siege-members' });
    const strongest = [...hall.members].sort((a, b) => b.level - a.level);
    const save = h('button', {
      type: 'button',
      class: 'button button--system siege-send siege-champions-save',
      text: words.sheet.save,
      onClick: (event) =>
        withButton(event.currentTarget, async () => {
          const answer = await call('POST', '/api/guild/siege/champions', { side, champions: chosen });
          closeSheet();
          show(answer);
          if (answer.text) toast(answer.text);
        }),
    });
    function draw(focus = null) {
      const taken = h(
        'ol',
        { class: 'siege-slots' },
        chosen.map((id, index) => {
          const one = byId.get(id);
          return h(
            'li',
            { class: `siege-slot${one.own ? ' siege-champion--own' : ''}`, 'data-id': String(id) },
            h('button', { type: 'button', class: 'siege-slot-handle', text: '≡', 'aria-label': who(one), 'aria-keyshortcuts': 'ArrowUp ArrowDown' }),
            h('span', { class: 'siege-champion-number', text: String(index + 1) }),
            icon(CLASS_ICONS[one.classId] ?? 'person', { size: 16, className: 'chat-class' }),
            h('span', { class: 'siege-champion-name', text: one.name }),
            h('span', { class: 'chat-level', text: t('poz. {level}', { level: one.level }) }),
          );
        }),
      );
      const empty = h(
        'ol',
        { class: 'siege-slots siege-slots--empty', 'aria-hidden': 'true' },
        Array.from({ length: needed - chosen.length }, (_, index) => h('li', { class: 'siege-slot siege-slot--empty' }, h('span', { class: 'siege-champion-number', text: String(chosen.length + index + 1) }))),
      );
      fill(places, taken, empty);
      reorderable(taken, {
        row: '.siege-slot',
        handle: '.siege-slot-handle',
        onDrop: async (row, _next, { keyboard }) => {
          chosen = [...taken.querySelectorAll('.siege-slot')].map((one) => Number(one.dataset.id));
          draw(keyboard ? row.dataset.id : null);
        },
      });
      if (focus) places.querySelector(`.siege-slot[data-id="${focus}"] .siege-slot-handle`)?.focus();
      fill(
        list,
        strongest.map((one) => {
          const place = chosen.indexOf(one.id);
          return h(
            'li',
            {},
            h(
              'button',
              {
                type: 'button',
                class: `siege-member${place >= 0 ? ' siege-member--picked' : ''}${one.own ? ' siege-champion--own' : ''}`,
                'aria-pressed': String(place >= 0),
                disabled: place < 0 && chosen.length >= needed,
                onClick: () => {
                  chosen = place >= 0 ? chosen.filter((id) => id !== one.id) : [...chosen, one.id];
                  draw();
                },
              },
              h('span', { class: 'siege-member-mark', 'aria-hidden': 'true', text: place >= 0 ? String(place + 1) : '' }),
              icon(CLASS_ICONS[one.classId] ?? 'person', { size: 16, className: 'chat-class' }),
              h('span', { class: 'siege-champion-name', text: one.name }),
              h('span', { class: 'chat-level', text: t('poz. {level}', { level: one.level }) }),
            ),
          );
        }),
      );
      save.disabled = chosen.length !== needed;
    }
    draw();
    openSheet(
      h(
        'div',
        { class: 'siege-sheet siege-champions-sheet' },
        h('h2', { class: 'sheet-title', text: words.sheet.title }),
        h('p', { class: 'siege-sheet-turn' }, icon('hourglass', { size: 14 }), `${view.texts.turnEnds.replace('{time}', '').trim()} `, clock(siege.turn.endsAt)),
        h('p', { class: 'muted', text: words.sheet.hint }),
        h('h3', { class: 'siege-sheet-step', text: words.ours }),
        places,
        list,
        save,
      ),
    );
  }

  // --- The order sheet. ---------------------------------------------------

  function orderSheet(section = null, way = null) {
    const siege = now();
    const { texts } = view;
    let chosen = section && orderable(section) ? section : null;
    let picked = way;
    const fieldBox = h('div', { class: 'siege-sheet-field' });
    const list = h('div', { class: 'siege-picks' });
    const wayButtons = h('div', { class: 'siege-ways' });
    const summary = h('div', { class: 'siege-sheet-summary', 'aria-live': 'polite' });
    const send = h('button', {
      type: 'button',
      class: 'button button--system siege-send',
      text: texts.sheet.send,
      onClick: (event) =>
        withButton(event.currentTarget, async () => {
          if (!chosen || !picked) return toast(texts.sheet.pick);
          const answer = await call('POST', '/api/guild/siege/order', { side, section: chosen, way: picked });
          closeSheet();
          show(answer);
          if (answer.text) toast(answer.text);
          // The order's seal on its card and its section lit (GUILD_FX).
          fxSiegeOrder(body, { section: chosen });
        }),
    });
    const wayButton = (one) =>
      h(
        'button',
        { type: 'button', class: 'siege-way', 'data-way': one.id, 'aria-pressed': String(one.id === picked), onClick: () => ((picked = one.id), draw()) },
        h('span', { class: 'siege-way-icon', 'aria-hidden': 'true' }, icon(one.icon, { size: 22 })),
        h('span', { class: 'siege-way-text' }, h('strong', { text: one.name }), h('span', { text: one.text })),
      );
    function draw() {
      fill(fieldBox, field({ pick: (id) => ((chosen = id), draw()), chosen }));
      fill(
        list,
        view.rings[siege.ring - 1].sections.filter(orderable).map((id) =>
          h(
            'button',
            { type: 'button', class: `siege-pick siege-pick--${siege.sections[id].state}`, 'aria-pressed': String(id === chosen), disabled: siege.sections[id].state === 'broken', onClick: () => ((chosen = id), draw()) },
            h('strong', { text: sectionOf(id).name }),
            h('span', { text: siege.sections[id].state === 'broken' ? stateWord(id, 'broken') : `${siege.sections[id].durability}%` }),
            siege.sections[id].ours > 0 && h('span', { class: 'siege-tag-ours' }, icon(side === 'attack' ? 'swords' : 'shield', { size: 11 }), String(siege.sections[id].ours)),
          ),
        ),
      );
      fill(
        wayButtons,
        h('p', { class: 'siege-sheet-group', text: texts.sheet.fight }),
        view.ways[side].map(wayButton),
        // How a fighting order meets the rival's on its section (1388 A).
        h('p', { class: 'muted siege-sheet-clash', text: texts.clashes.hint }),
        h('p', { class: 'siege-sheet-group', text: texts.sheet.instead }),
        view.ways.both.map(wayButton),
      );
      if (!chosen || !picked) fill(summary, h('p', { class: 'muted', text: texts.sheet.pick }));
      else {
        const { strength, helping } = strengthOf(chosen, picked);
        fill(
          summary,
          h('p', { class: 'siege-sheet-order', text: orderText({ section: chosen, way: picked }) }),
          fights(picked) && h('p', { class: 'siege-sheet-strength', text: [filled(texts.sheet.strength, { strength: formatNumber(strength) }), ...helping.map((machine) => filled(texts.sheet.machine, { machine: machine.name, bonus: machine.bonus }))].join(' · ') }),
          h('p', { class: 'muted', text: filled(texts.sheet.together, { count: siege.sections[chosen].ours }) }),
        );
      }
      send.disabled = !chosen || !picked;
    }
    draw();
    openSheet(
      h(
        'div',
        { class: 'siege-sheet' },
        h('h2', { class: 'sheet-title', text: filled(texts.sheet.title, { turn: siege.turn.number }) }),
        h('p', { class: 'siege-sheet-turn' }, icon('hourglass', { size: 14 }), `${texts.turnEnds.replace('{time}', '').trim()} `, clock(siege.turn.endsAt)),
        h('h3', { class: 'siege-sheet-step', text: texts.sheet.section }),
        h('p', { class: 'muted', text: texts.sheet.sectionHint }),
        fieldBox,
        list,
        h('h3', { class: 'siege-sheet-step', text: texts.sheet.way }),
        wayButtons,
        summary,
        send,
        h('p', { class: 'muted siege-order-note', text: texts.order.lost }),
      ),
    );
  }

  // --- The whole part. ----------------------------------------------------

  // The page drawn anew, and the effects of what came on the siege shown
  // since this device's last look at it (GUILD_FX, guild-fx.js).
  function render() {
    paint();
    news?.();
    news = view.guild && guildFxOn() ? watchSiegeNews(body, { siege: now(), side, rings: view.rings.length }) : null;
  }

  function paint() {
    clocks.length = 0;
    if (!view.guild) {
      fill(body, h('section', { class: 'card' }, h('h2', { class: 'card-title', text: view.texts.title }), howItWorks(null, view.texts.how)));
      return;
    }
    const siege = now();
    // No siege on the side shown this week: why, and the rules.
    if (!siege) {
      fill(body, h('div', { class: 'siege-main' }, noneCard()), h('div', { class: 'siege-more' }, footCard()));
      return;
    }
    // At the Sala Narad (1388 C) its duel stands in place of the order, and
    // with no orders given there, neither the guild's orders nor the
    // sections' results are there, nor the machines, which strengthen
    // orders only; after the siege, how it ended over its last duels.
    if (siege.hall) {
      fill(body, h('div', { class: 'siege-main' }, headCard(), siege.state === 'ended' && endCard(), hallCard()), fieldCard(), h('div', { class: 'siege-more' }, footCard()));
      return;
    }
    // Before the siege no orders or results yet, only the machines; after
    // it the last turn's results and the machines as built.
    const more = siege.state === 'waiting' ? [machinesCard(), footCard()] : siege.state === 'ended' ? [resultsCard(), machinesCard(), footCard()] : [ordersCard(), resultsCard(), machinesCard(), footCard()];
    fill(body, h('div', { class: 'siege-main' }, headCard(), orderCard()), fieldCard(), h('div', { class: 'siege-more' }, more));
    syncFoldAll();
  }

  const timer = setInterval(() => {
    for (const tick of clocks) tick();
  }, 1000);

  call('GET', '/api/guild/siege')
    .then((answer) => {
      show(answer);
      // The tutorial on the first look at the Oblężenie (SIEGE_TUTORIAL).
      firstSiegeTutorial(answer, () => !gone);
    })
    .catch((error) => {
      if (!gone) fill(body, h('section', { class: 'card' }, h('p', { class: 'muted', text: error.message ?? t('Nie udało się wczytać oblężenia.') })));
    });

  return {
    unmount() {
      gone = true;
      clearInterval(timer);
      watching?.stop();
      news?.();
      body.remove();
    },
  };
}
