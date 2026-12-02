// The Oblężenie Grodu in the Namiot Wojenny of the Gildia's board
// (1376–1382; the server's guild-board.js, a mock-up until the sieges are
// built; data/guilds.json, siege). This week's attack and defence, one at a
// time under a switch, the one going on today first. For the one shown:
// - the rival, the turn and the time left („Tura 5 z 18 · koniec tury za
//   2:14:05”) and the three rings, the fallen ones crossed out and the one
//   under attack lit;
// - the character's order of this turn, or a big button to give one;
// - the field: the defending guild's court (guild-board-art.js) with each
//   section marked in its state, whole, damaged or taken, the ring under
//   attack outlined and the rings behind it shut; each section's tag says
//   its durability and how many orders the character's guild gave there;
// - who of the guild gave an order this turn and where, for coordination
//   („wszyscy na bramę!”), the last turn's results section by section and
//   this turn's scouting;
// - the side's machines with what is collected for them;
// - the rewards' line, the week's rivals and the rules.
// The order sheet: a section of the ring under attack, picked on the field
// or on the list, then the way (the side's three, or scouting or a ruse
// instead of fighting), with the order's strength and the guild's orders
// on that section, and "Wydaj rozkaz". The words come with the answer, in
// the page's language. mountGuildSiege(container) adds the part and gives
// { unmount() }.

import { guildBoardArt } from './art.js';
import { fill, h, icon, setTimer } from './dom.js';
import { formatCountdown, formatNumber, timeFormat } from './format.js';
import { COURT_HEIGHT, COURT_WIDTH, FIELD_BOTTOM, FIELD_TOP, SIEGE_SECTIONS, fieldX, fieldY, hallOnField } from './guild-board-art.js';
import { t } from './i18n.js';
import { CLASS_ICONS } from './icons.js';
import { call, serverNow, state } from './state.js';
import { closeSheet, howItWorks, openSheet, toast, withButton } from './ui.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (whole, name) => (Object.hasOwn(vars, name) ? String(vars[name]) : whole));

function svg(tag, attributes) {
  const element = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
  return element;
}

export function mountGuildSiege(container) {
  let view = null;
  let gone = false;
  // The side shown: the one going on today at first, then the switch's.
  let side = null;
  const clocks = [];
  const body = h('div', { class: 'siege' }, h('section', { class: 'card' }, h('p', { class: 'muted', text: t('Wczytywanie…') })));
  container.append(body);

  const now = () => (view ? view.sides[side] : null);
  const sectionOf = (id) => view.sections.find((section) => section.id === id);
  const ringOf = (id) => view.rings.findIndex((ring) => ring.sections.includes(id)) + 1;
  const ways = () => [...view.ways[side], ...view.ways.both];
  const wayOf = (id) => ways().find((way) => way.id === id);
  const fights = (id) => view.ways[side].some((way) => way.id === id);
  // A section's state in words, in the gender of its name.
  const stateWord = (id, status) => view.texts.states[status][sectionOf(id).gender];
  // Whether a section is a target this turn: in the ring under attack.
  const open = (id) => ringOf(id) === now().ring;

  function show(next) {
    if (gone) return;
    view = next;
    if (!view.sides || !view.sides[side]) side = view.side ?? 'attack';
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

  function headCard() {
    const siege = now();
    const { texts } = view;
    const rival = `${siege.rival.name} [${siege.rival.tag}]`;
    return h(
      'section',
      { class: 'card siege-head', 'aria-labelledby': 'siege-title' },
      h('h2', { class: 'card-title', id: 'siege-title' }, icon('keep', { size: 22 }), texts.title),
      sideSwitch(),
      h('p', { class: 'siege-lead', text: filled(texts.lead[side], { rival }) }),
      h(
        'p',
        { class: 'siege-turn' },
        h('strong', { class: 'siege-turn-number', text: filled(texts.turn, { turn: siege.turn.number, turns: siege.turn.of }) }),
        h('span', { class: 'siege-turn-dot', 'aria-hidden': 'true', text: '·' }),
        h('span', { class: 'siege-turn-ends' }, icon('hourglass', { size: 14 }), `${texts.turnEnds.replace('{time}', '').trim()} `, clock(siege.turn.endsAt)),
      ),
      h(
        'ol',
        { class: 'siege-rings', 'aria-label': filled(texts.ring, { ring: siege.ring, rings: view.rings.length, name: view.rings[siege.ring - 1].name }) },
        view.rings.map((ring, index) => {
          const status = index + 1 < siege.ring ? 'fallen' : index + 1 === siege.ring ? 'now' : 'locked';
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

  function orderCard() {
    const siege = now();
    const { texts } = view;
    const { order } = siege;
    if (!order) {
      return h(
        'section',
        { class: 'card siege-order siege-order--none', 'aria-labelledby': 'siege-order-title' },
        h('h2', { class: 'card-title', id: 'siege-order-title', text: texts.order.title }),
        h('p', { class: 'siege-order-none', text: texts.order.none }),
        h('button', { type: 'button', class: 'button button--system siege-give', 'data-guide': 'siege-give', onClick: () => orderSheet() }, icon(side === 'attack' ? 'swords' : 'shield', { size: 22 }), texts.order.give),
        h('p', { class: 'muted siege-order-note', text: texts.order.lost }),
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
      h('p', { class: 'muted siege-order-note', text: texts.order.hidden }),
    );
  }

  // --- The field. ---------------------------------------------------------

  // The court with the sections' marks and tags. `pick` (the order sheet):
  // the tags of the ring under attack are buttons that pick their section,
  // with only their names; otherwise the tags say each section's state, its
  // durability and the guild's orders there, and a tap on one of the ring
  // under attack opens the order sheet on it.
  function field({ pick = null, chosen = null } = {}) {
    const siege = now();
    // The court's picture and the Sala Narad's, the board's (guild-board.js).
    const board = state.content.guildBoard;
    const court = guildBoardArt(board?.art ?? 'guild-court');
    const hall = hallOnField();
    const marks = svg('svg', { class: 'siege-marks', viewBox: `0 ${FIELD_TOP} ${COURT_WIDTH} ${FIELD_BOTTOM - FIELD_TOP}`, 'aria-hidden': 'true', focusable: 'false' });
    for (const [id, shape] of Object.entries(SIEGE_SECTIONS)) {
      const section = siege.sections[id];
      const ring = ringOf(id);
      const status = ring < siege.ring ? 'fallen' : ring === siege.ring ? 'now' : 'locked';
      const className = `siege-mark siege-mark--${section.state} siege-mark--${status}${id === chosen ? ' siege-mark--chosen' : ''}`;
      if (shape.walls) {
        const points = shape.walls.map(([x, y]) => `${x},${y}`).join(' ');
        marks.append(svg('polyline', { class: `${className} siege-mark-edge`, points }), svg('polyline', { class: `${className} siege-mark-wall`, points }));
      } else if (shape.area) marks.append(svg('polygon', { class: `${className} siege-mark-area`, points: shape.area.map(([x, y]) => `${x},${y}`).join(' ') }));
      else if (shape.box) {
        const [x, y, width, height] = shape.box;
        marks.append(svg('rect', { class: `${className} siege-mark-area siege-mark-gate`, x, y, width, height, rx: 10 }));
      } else if (shape.hall) marks.append(svg('rect', { class: `${className} siege-mark-area`, x: hall.x - 4, y: hall.y - 2, width: hall.width + 8, height: hall.height + 6, rx: 8 }));
    }
    const tags = Object.entries(SIEGE_SECTIONS).map(([id, shape]) => {
      const section = siege.sections[id];
      const name = sectionOf(id).name;
      const ring = ringOf(id);
      const status = ring < siege.ring ? 'fallen' : ring === siege.ring ? 'now' : 'locked';
      const [x, y] = shape.label;
      // The character's own order of this turn stands on its section's tag.
      const mine = !pick && siege.order?.section === id && fights(siege.order.way);
      const className = `siege-tag siege-tag--${section.state} siege-tag--${status} siege-tag--${shape.align ?? 'center'}${id === chosen ? ' siege-tag--chosen' : ''}${mine ? ' siege-tag--mine' : ''}`;
      const position = { left: fieldX(x), top: fieldY(y) };
      if (pick) {
        // A section taken is no target any more.
        const enabled = status === 'now' && section.state !== 'broken';
        return h(
          'button',
          { type: 'button', class: className, style: position, 'data-section': id, disabled: !enabled, 'aria-pressed': String(id === chosen), onClick: () => pick(id) },
          h('span', { class: 'siege-tag-name', text: name }),
          status !== 'now' && icon('lock', { size: 11 }),
          status === 'now' && section.state === 'broken' && h('span', { class: 'siege-tag-state', text: stateWord(id, 'broken') }),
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
      return status === 'now' && section.state !== 'broken'
        ? h('button', { type: 'button', class: className, style: position, 'data-section': id, 'aria-label': label, onClick: () => orderSheet(id, siege.order?.section === id ? siege.order.way : null) }, parts)
        : h('span', { class: className, style: position, role: 'img', 'aria-label': label }, parts);
    });
    const ground = court && h('img', { class: 'siege-field-ground', src: court, alt: '', decoding: 'async', draggable: 'false' });
    if (ground) {
      ground.style.top = `${(-FIELD_TOP / (FIELD_BOTTOM - FIELD_TOP)) * 100}%`;
      ground.style.height = `${(COURT_HEIGHT / (FIELD_BOTTOM - FIELD_TOP)) * 100}%`;
    }
    const hallArt = guildBoardArt(board?.places.find((place) => place.id === 'hall')?.art ?? 'guild-hall');
    const hallPicture = hallArt && h('img', { class: 'siege-field-hall', src: hallArt, alt: '', decoding: 'async', draggable: 'false' });
    if (hallPicture) Object.assign(hallPicture.style, { left: fieldX(hall.x), top: fieldY(hall.y), width: `${(hall.width / COURT_WIDTH) * 100}%` });
    return h('div', { class: `siege-field${pick ? ' siege-field--pick' : ''}`, role: 'group', 'aria-label': view.texts.field }, ground, hallPicture, marks, tags);
  }

  function fieldCard() {
    return h('section', { class: 'card siege-field-card', 'aria-label': view.texts.field }, field(), h('p', { class: 'muted siege-field-hint', text: view.texts.fieldHint }));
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
    return h(
      'section',
      { class: 'card siege-orders', 'aria-labelledby': 'siege-orders-title' },
      h('h2', { class: 'card-title', id: 'siege-orders-title', text: texts.orders.title }),
      h(
        'div',
        { class: 'meter guild-meter siege-orders-meter' },
        h('div', { class: 'meter-label' }, h('span', { text: filled(texts.orders.count, { given: orders.given, members: orders.of }) })),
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
    );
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
    return h(
      'section',
      { class: 'card siege-results', 'aria-labelledby': 'siege-results-title' },
      h('h2', { class: 'card-title', id: 'siege-results-title', text: siege.results ? filled(texts.results.title, { turn: siege.results.turn }) : texts.results.none }),
      siege.results &&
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
      h('h3', { class: 'guild-subtitle', text: texts.scouting.title }),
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
    );
  }

  // --- The machines. ------------------------------------------------------

  function machinesCard() {
    const siege = now();
    const { texts } = view;
    return h(
      'section',
      { class: 'card siege-machines', 'aria-labelledby': 'siege-machines-title' },
      h('h2', { class: 'card-title', id: 'siege-machines-title', text: texts.machines.title[side] }),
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
              h('button', {
                type: 'button',
                class: 'button button--world button--small siege-machine-donate',
                text: texts.machines.donate,
                onClick: (event) =>
                  withButton(event.currentTarget, async () => {
                    await call('POST', '/api/guild/siege/donate', { side, machine: machine.id });
                  }),
              }),
          );
        }),
      ),
      h('p', { class: 'muted', text: texts.machines.how }),
    );
  }

  function footCard() {
    const siege = now();
    const { texts } = view;
    return h(
      'section',
      { class: 'card siege-foot' },
      h('p', { class: 'siege-rewards' }, icon('trophy', { size: 18 }), h('span', { text: siege.rewards })),
      h('p', { class: 'muted', text: texts.week }),
      howItWorks(null, texts.how),
    );
  }

  // --- The order sheet. ---------------------------------------------------

  function orderSheet(section = null, way = null) {
    const siege = now();
    const { texts } = view;
    let chosen = section && open(section) ? section : null;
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
        view.rings[siege.ring - 1].sections.map((id) =>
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

  function render() {
    clocks.length = 0;
    if (!view.guild) {
      fill(body, h('section', { class: 'card' }, h('h2', { class: 'card-title', text: view.texts.title }), howItWorks(null, view.texts.how)));
      return;
    }
    fill(body, h('div', { class: 'siege-main' }, headCard(), orderCard()), fieldCard(), h('div', { class: 'siege-more' }, ordersCard(), resultsCard(), machinesCard(), footCard()));
  }

  const timer = setInterval(() => {
    for (const tick of clocks) tick();
  }, 1000);

  call('GET', '/api/guild/siege')
    .then(show)
    .catch((error) => {
      if (!gone) fill(body, h('section', { class: 'card' }, h('p', { class: 'muted', text: error.message ?? t('Nie udało się wczytać oblężenia.') })));
    });

  return {
    unmount() {
      gone = true;
      clearInterval(timer);
      body.remove();
    },
  };
}
