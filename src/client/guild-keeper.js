// The Opiekun Grodu on the guild's page (src/server/guild-keeper.js; DECISIONS.md,
// „Opiekun Grodu”; the author, 30.12.2026: „każda gildia na początku modułu miała
// jajko. Można z tego zrobić takie zaawansowane Tamagotchi”): the guild's own beast
// in its home, how it feels and what it asks for, its needs with a button each, the
// helps the character has left, how it grows and what the guild has from it, its
// adventure of the moment, and the Sunday's fight. What it eats, who helped, the
// bonuses, the rules and its name are quiet words that open sheets.
//
// The words come with the answer (data/keeper.json, `texts`). Its needs fall by the
// clock here as they do on the server; every few minutes, and after each deed, the
// answer comes anew.

import { createArena } from './arena.js';
import { h } from './dom.js';
import { formatNumber } from './format.js';
import { openGuildChest } from './guild-chest-open.js';
import { openKeeperFight } from './guild-keeper-fight.js';
import { openKeeperNight } from './guild-keeper-night.js';
import { t } from './i18n.js';
import { costArt, growthTile, openGive, openGrowth } from './keeper-growth.js';
import { hudMedal } from './keeper-hud.js';
import { sheetUrl } from './scenes.js';
import { call, serverNow, state } from './state.js';
import { afterSheet, closeSheet, openSheet, toast, withButton } from './ui.js';

const HOUR = 3600000;
const LOW = 30;
// How often the page looks at the clock, and how often it asks the server.
const TICK = 20000;
const REFRESH = 180000;

const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ''));
const percent = (value) => formatNumber(Math.round(value * 1000) / 10);
const art = (name) => `/art/keeper/${name}.png`;

// A picture in the home's own pixels, `size` wide and high.
export const keeperPicture = (name, className, size) =>
  h('img', { class: className, src: art(name), alt: '', width: size[0], height: size[1], draggable: 'false', vars: { '--w': String(size[0]), '--h': String(size[1]) } });

// A drawing in motion ({ art, size, play }), its frames of `size` in one file: nine side
// by side, played there and back („back”) or round and round, as the ninth is the first
// again („round”), or 24 in rows of eight, a loop of its own („loop”; styles.css,
// .keeper-moving).
export function keeperMoving({ art: name, size: [width, height], play }, className) {
  const rows = play === 'loop' ? 3 : 1;
  const sheet = sheetUrl(`art/keeper/${name}.png`, { frames: rows > 1 ? 8 : 9, width, height: height * rows });
  return h('span', { class: `keeper-moving${play === 'back' ? '' : ` keeper-moving--${play}`} ${className}`, vars: { '--sheet': `url("${sheet}")`, '--w': String(width), '--h': String(height) } });
}

export const keeperMeter = (value, className, name) =>
  h(
    'span',
    { class: `keeper-meter ${className}`, role: 'meter', 'aria-label': name, 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(Math.round(value)) },
    h('span', { class: 'keeper-meter-fill', vars: { '--part': `${value}%` } }),
  );

// A frame of the campfire by the nest.
const FIRE = [50, 66];

// The widest drawing of an Opiekun, in its own pixels.
const WIDEST = 176;
// The card's edge: its padding and its line (styles.css, .keeper-card).
const EDGE = 11;
// The width of the night's picture over its tile (.keeper-watch), and the page from which on
// the tiles stand two in a row, with the gap between them (@container keeper).
const NIGHT = 688;
const WIDE = 600;
const GAP = 10;

// The sizes of the drawings' pixels: each takes a whole number of the screen's, and those
// of the home are as large as lets the widest beast into `room`, two of the page's at most.
export function keeperPixels(room = Infinity) {
  const dpr = window.devicePixelRatio || 1;
  const whole = (size) => `${Math.max(1, Math.floor(size * dpr + 0.01)) / dpr}px`;
  return { '--z': whole(Math.min(2, room / WIDEST)), '--small': whole(0.75), '--icon': whole(dpr > 1 ? 1.07 : 1), '--food': whole(dpr > 1 ? 1.43 : 2) };
}

// A pixel of the night's picture: whole ones of the screen's too, the fewest that still cover
// its tile, so that no bare strips are left at its sides.
const nightPixel = (tile, dpr = window.devicePixelRatio || 1) => `${Math.max(1, Math.ceil((tile * dpr) / NIGHT - 0.01)) / dpr}px`;

/**
 * The needs of the answer `view` as they stand at `now`: each falls to nothing in its
 * hours, one that is `after` the others only once the first of them is out.
 * @param {{ now: number, needs: { id: string, value: number, hours: number, after: boolean }[] }} view
 * @param {number} now
 */
export function needsNow({ now: then, needs }, now) {
  const passed = Math.max(0, now - then);
  const lasts = (need) => (need.value / 100) * need.hours * HOUR;
  const out = Math.min(...needs.filter((need) => !need.after).map(lasts));
  return needs.map((need) => {
    const time = need.after ? Math.max(0, passed - out) : passed;
    const value = Math.max(0, need.value - (time / (need.hours * HOUR)) * 100);
    return { ...need, value, low: value < LOW, left: need.after ? null : Math.max(0, lasts(need) - passed) };
  });
}

// A need with nothing lacking, a hair under the top, as it falls all the time.
const full = ({ value }) => value >= 99.5;

function leftText({ after, value, left }) {
  if (after) return full({ value }) ? t('w pełni') : `${Math.round(value)}%`;
  if (left <= 0) return t('pusto');
  return left >= HOUR ? t('na {hours} h', { hours: Math.floor(left / HOUR) }) : t('na {minutes} min', { minutes: Math.max(1, Math.floor(left / 60000)) });
}

export function mountGuildKeeper(container) {
  let view = null;
  let gone = false;
  const page = h('div', { class: 'guild-gate keeper-page', vars: keeperPixels() });
  container.append(page);
  // The home is as wide as the page but for the card's edges on both sides.
  const fit = () => {
    const wide = page.clientWidth;
    const room = wide - 2 * EDGE;
    const pixels = wide ? { ...keeperPixels(room), '--night': nightPixel(wide < WIDE ? room : (room - GAP) / 2) } : keeperPixels();
    for (const [name, value] of Object.entries(pixels)) page.style.setProperty(name, value);
  };
  fit();
  window.addEventListener('resize', fit);

  function show(next) {
    if (gone) return;
    view = next;
    render();
  }
  const refresh = () =>
    call('GET', '/api/guild/keeper')
      .then(show)
      .catch((error) => view === null && !gone && page.replaceChildren(h('p', { class: 'muted', text: error.message })));

  // A deed on the server: its words, and the page as it is after it.
  async function done(path, body) {
    const answer = await call('POST', `/api/guild/keeper/${path}`, body);
    show(answer);
    if (answer.text) toast(answer.text);
    return answer;
  }

  // --- The home -----------------------------------------------------------------

  // The fire by the nest burns as warm as the egg is; once it grows cold only embers are left.
  const fireOf = (needs) => {
    const { value, low } = needs.find((need) => need.id === 'warm');
    return low ? 'embers' : value < 60 ? 'low' : 'high';
  };

  function homePart() {
    const { keeper, needs } = view;
    const egg = keeper.stage === 'egg';
    const away = keeper.mood.id === 'away';
    const { wish } = keeper.mood;
    return h(
      'div',
      { class: `keeper-home keeper-home--${keeper.mood.id}${egg ? ' keeper-home--nest' : ''}`, role: 'img', 'aria-label': [keeper.name, keeper.look, keeper.mood.text].join(', '), 'data-guide': 'guild-keeper' },
      keeperPicture(egg ? 'nest-yard' : 'lair', 'keeper-back', [320, 176]),
      !away && keeperMoving(keeper, `keeper-beast${egg ? ' keeper-beast--nested' : ''}`),
      egg && keeperPicture('nest', 'keeper-nest', [320, 176]),
      egg && keeperMoving({ art: `fire-${fireOf(needs)}`, size: FIRE, play: 'round' }, 'keeper-fire'),
      h(
        'div',
        { class: 'keeper-top' },
        h('div', { class: `keeper-plate keeper-plate--${keeper.mood.id}` }, h('h2', { class: 'keeper-name', text: keeper.name }), h('p', { class: 'keeper-mood', text: keeper.mood.text })),
        wish && needs.some((need) => need.id === wish.need) && h('span', { class: 'keeper-wish' }, keeperPicture(`care-${wish.need}`, 'keeper-wish-art', [32, 32]), h('span', { class: 'keeper-wish-text', text: wish.text })),
      ),
    );
  }

  function needPart(need) {
    const { away } = view.event ?? {};
    const text = leftText(need);
    // A full one takes no more from whoever has helped in the last day (takesNoMore on the
    // server); the food's window opens anyway.
    const closed = full(need) && view.care.helped && need.id !== 'food';
    const help = (event) => (need.id === 'food' ? openFeed() : withButton(event.currentTarget, () => done('care', { need: need.id })));
    return h(
      'li',
      { class: `keeper-need${need.low ? ' keeper-need--low' : ''}` },
      h(
        'button',
        { type: 'button', class: 'keeper-need-button', 'aria-label': `${need.action}: ${need.name}, ${text}`, 'data-guide': `keeper-${need.id}`, disabled: Boolean(away) || closed || view.care.left < 1, onClick: help },
        keeperPicture(`care-${need.id}`, 'keeper-need-art', [32, 32]),
        keeperMeter(need.value, need.low ? 'keeper-meter--low' : '', need.name),
        h('span', { class: 'keeper-need-action', text: need.action }),
        need.cost
          ? h('span', { class: `keeper-need-cost${need.cost.have < need.cost.count ? ' keeper-need-cost--lacks' : ''}` }, costArt(need.cost, 20), h('span', { text: formatNumber(need.cost.count) }))
          : h('span', { class: 'keeper-need-cost', text: view.texts.foodCost }),
        h('span', { class: 'keeper-need-left', text }),
      ),
    );
  }

  // When the next help comes, for a character with none left.
  const nextHelp = () => filled(view.texts.careNext, { when: t('o {hour}', { hour: new Intl.DateTimeFormat('pl-PL', { hour: '2-digit', minute: '2-digit' }).format(view.care.next) }) });

  function carePart() {
    const { care, event, needs, texts } = view;
    const dots = Array.from({ length: care.of }, (_, index) => h('span', { class: `keeper-care-dot${index < care.left ? ' keeper-care-dot--on' : ''}` }));
    const text = care.left > 0 ? filled(texts.care, { left: care.left }) : nextHelp();
    // Whoever has not helped in the last day may do it with everything full, and it counts.
    const counts = care.left > 0 && !care.helped && !event?.away && needs.every(full);
    return h('p', { class: 'keeper-care' }, h('span', { class: 'keeper-care-dots', 'aria-hidden': 'true' }, dots), h('span', { text }), counts && h('span', { class: 'keeper-care-more', text: texts.careCounts }));
  }

  function growthPart() {
    const { keeper, texts } = view;
    const { growth } = keeper;
    // The last form grows no more.
    if (!growth) return h('p', { class: 'keeper-growth-line' }, h('span', { class: 'keeper-look', text: keeper.look }));
    const text = filled(keeper.stage === 'egg' ? texts.growthEgg : texts.growth, { percent: growth.value });
    return h(
      'div',
      { class: 'keeper-growth' },
      h('p', { class: 'keeper-growth-line' }, h('span', { class: 'keeper-look', text: keeper.look }), h('span', { text })),
      keeperMeter(growth.value, 'keeper-meter--growth', text),
    );
  }

  // The old one, still on guard while the young one is growing.
  function oldPart() {
    const { old, texts } = view;
    return old && h('div', { class: 'keeper-old' }, hudMedal(old), h('p', { class: 'keeper-old-text', text: filled(texts.old, old) }));
  }

  function bonusPart() {
    const { bonus, keeper, texts } = view;
    if (keeper.stage === 'egg') {
      // On the very day it was laid its last one has the same name.
      const [last, today] = [keeper.latest, serverNow()].map((at) => (new Date(at).getDay() + 6) % 7);
      return h('p', { class: 'keeper-bonus', text: filled(texts.eggHatches, { day: last === today && keeper.latest - serverNow() > 24 * HOUR ? texts.inWeek : texts.days[last] }) });
    }
    if (bonus.rage) return null;
    const more = bonus.low ? texts.bonusLow : bonus.share < 1 ? texts.bonusMore : null;
    return h(
      'p',
      { class: 'keeper-bonus' },
      filled(texts.bonus, { gold: percent(bonus.whole.gold * bonus.share), work: percent(bonus.whole.work * bonus.share) }),
      more && h('span', { class: 'keeper-bonus-more', text: more }),
    );
  }

  // What has happened: a rage with what it took, its hunger with the hour of the rage to
  // come, or the adventure of the moment (a hungry one has none, keeperEvent in the engine).
  function eventPart() {
    const { bonus, event, toll, warning, texts, laboratory } = view;
    const box = (kind, text, button) => h('div', { class: `keeper-event keeper-event--${kind}` }, h('p', { class: 'keeper-event-text', text }), button);
    const button = (text, onClick) => h('button', { type: 'button', class: 'button button--system button--small', text, onClick });
    const took = toll === null ? null : toll ? filled(texts.toll, { amounts: toll }) : texts.tollNone;
    const hunger = bonus.rage ? [took, filled(texts.bonusRage, { laboratory: percent(laboratory) })].filter(Boolean).join(' ') : warning;
    if (hunger) return box('rage', hunger, button(view.needs.find((need) => need.id === 'food').action, openFeed));
    return event && box('now', event.text, event.action && button(event.action, (tap) => withButton(tap.currentTarget, () => done('event', {}))));
  }

  // What waits for the character first, then the evening and the week, a tile each.
  function tilesPart() {
    const { night, week, texts } = view;
    return h(
      'div',
      { class: 'keeper-tiles' },
      night.loot && waiting(texts.nightWaits, texts.nightLoot, () => done('loot', {})),
      week.chest && waiting(`${texts.chest}: ${week.chest.won ? texts.weekWon : texts.weekLost}`, texts.chestOpen, openChest),
      growthTile(view, () => openGrowing()),
      nightPart(),
      weekPart(),
    );
  }

  // What it has learnt and wears; after a training the window stands as it was, one further.
  function openGrowing(picked = null) {
    openGrowth(view, state.character, {
      picked,
      pixels: keeperPixels(),
      train: async (skill) => {
        await done('train', { skill });
        openGrowing(skill);
      },
      give: async (piece) =>
        openGive(view, piece, {
          send: async (amounts) => {
            await done('gear', { id: piece.id, ...amounts });
            openGrowing(piece.id);
          },
        }),
    });
  }

  // --- The night --------------------------------------------------------------------

  // Something of the character's own that waits: a line of it with its button.
  const waiting = (text, action, onClick) =>
    h(
      'div',
      { class: 'keeper-event keeper-event--chest' },
      h('p', { class: 'keeper-event-text', text }),
      h('button', { type: 'button', class: 'button button--system button--small', text: action, onClick: (event) => withButton(event.currentTarget, onClick) }),
    );

  // The Nocna straż: a tile of the field before the gate with tonight's hour or the last
  // night's waves. (None with only an egg in the nest and nobody on guard.)
  function nightPart() {
    const { night, texts, keeper, old } = view;
    if (keeper.stage === 'egg' && !old && !night.last) return null;
    const last = night.last && lastNight();
    return h(
      'button',
      { type: 'button', class: 'keeper-watch', onClick: openNight },
      h('span', { class: 'keeper-watch-title', text: texts.night }),
      h('span', { class: 'keeper-watch-line', text: tonight() ?? last ?? texts.nightHint }),
      tonight() !== null && last && h('span', { class: 'keeper-watch-last', text: last }),
    );
  }

  const lastNight = () => filled(view.night.last.recent ? view.texts.nightLast : view.texts.nightBefore, { waves: view.night.last.text });

  // What is to come this evening, in a line: the watch, or on Sunday the fight; null once it
  // has been, with nobody but an egg at home, and for a guild with no fight this week.
  function tonight() {
    const { night, week, keeper, old, texts } = view;
    if (keeper.stage === 'egg' && !old) return null;
    if (night.at !== null) return night.guards ? filled(texts.nightTonight, { hour: hourOf(night.at) }) : texts.nightRage;
    return night.sunday && week.state === 'on' ? texts.nightSunday : null;
  }
  const hourOf = (at) => new Intl.DateTimeFormat('pl-PL', { hour: 'numeric', timeZone: 'Europe/Warsaw' }).format(at);

  function openNight() {
    const { night, texts } = view;
    const { last, record, ranking, strength } = night;
    const [first, second, third] = night.fame;
    const comes = tonight();
    openSheet(
      h('h2', { class: 'sheet-title', text: texts.night }),
      comes && h('p', { class: 'sheet-text keeper-night-when', text: comes }),
      night.at !== null &&
        strength !== null && [
          h('div', { class: 'keeper-growth' }, h('p', { class: 'keeper-growth-line' }, h('span', { text: filled(texts.nightStrength, { percent: strength }) })), keeperMeter(strength, 'keeper-meter--growth', filled(texts.nightStrength, { percent: strength }))),
          h('p', { class: 'muted keeper-night-hint', text: texts.nightHint }),
        ],
      last && [
        h(
          'p',
          { class: 'keeper-night-last' },
          h('span', { text: lastNight() }),
          last.record && h('span', { class: 'keeper-panel-effect', text: texts.nightNew }),
          record && !last.record && h('span', { class: 'muted', text: filled(texts.nightRecord, { waves: record.text }) }),
        ),
        h('button', { type: 'button', class: 'button button--system', text: texts.nightWatch, onClick: (event) => withButton(event.currentTarget, watchNight) }),
      ],
      h('h3', { class: 'keeper-night-heading', text: texts.nightRanking }),
      ranking.length === 0
        ? h('p', { class: 'muted', text: texts.nightRankingNone })
        : h('ol', { class: 'keeper-helpers' }, ranking.map((one) => h('li', { class: `keeper-helper${one.own ? ' keeper-helper--me' : ''}` }, h('span', { text: `${one.place}. ${one.name} [${one.tag}]` }), h('span', { text: one.text })))),
      h('p', { class: 'muted keeper-night-hint', text: filled(texts.nightRankingFame, { first, second, third }) }),
      h('p', { class: 'muted keeper-night-hint', text: texts.nightNone }),
    );
  }

  const watchNight = async () => openKeeperNight((await call('GET', '/api/guild/keeper/night')).night, view.texts, view.guild.name);

  // --- The week -------------------------------------------------------------------

  function weekPart() {
    const { week, texts, keeper, old } = view;
    if (keeper.stage === 'egg' && !old) return null;
    if (week.state === 'before') return h('p', { class: 'keeper-week-line', text: texts.weekBefore });
    const side = (one, other) => h('span', { class: `keeper-duel-side${other ? ' keeper-duel-side--other' : ''}` }, hudMedal(one));
    const over = week.state === 'after';
    const line = over ? (week.won ? texts.weekWon : texts.weekLost) : texts.duels;
    return h(
      'button',
      { type: 'button', class: 'keeper-duel', onClick: (event) => (over ? withButton(event.currentTarget, watch) : openWeek()) },
      side(week.own, false),
      h(
        'span',
        { class: 'keeper-duel-words' },
        h('span', { class: 'keeper-duel-title', text: texts.week }),
        !over && h('span', { class: 'keeper-duel-score', text: `${week.own.won} : ${week.other.won}` }),
        h('span', { class: 'keeper-duel-line', text: line }),
        over && h('span', { class: 'keeper-duel-watch', text: texts.watch }),
      ),
      side(week.other, true),
      !over && week.duels.left > 0 && h('span', { class: 'community-dot keeper-duel-dot', 'aria-label': filled(texts.duelsLeft, { left: week.duels.left }) }),
    );
  }

  const watch = async () => openKeeperFight((await call('GET', '/api/guild/keeper/fight')).fight, view.texts);

  async function openChest() {
    const { texts, week } = view;
    const line = week.chest.won ? texts.weekWon : texts.weekLost;
    const answer = await call('POST', '/api/guild/keeper/chest', {});
    show(answer);
    openGuildChest({ line, held: { ...answer.reward, materials: [] }, character: answer.character, chest: 'day', quiet: !answer.reward.won });
  }

  function openWeek() {
    const { week, texts } = view;
    const { own, other, duels } = week;
    const hour = new Intl.DateTimeFormat('pl-PL', { hour: 'numeric', timeZone: 'Europe/Warsaw' }).format(week.endsAt);
    const side = (one, right) =>
      h(
        'div',
        { class: `keeper-week-side${right ? ' keeper-week-side--other' : ''}` },
        hudMedal(one),
        h('p', { class: 'keeper-duel-title', text: one.name }),
        h('p', { class: 'keeper-duel-line', text: one.wild ? texts.wild : `${one.guild} [${one.tag}]` }),
      );
    const fight = (event) =>
      withButton(event.currentTarget, async () => {
        const answer = await call('POST', '/api/guild/keeper/duel', {});
        show(answer);
        playDuel(answer.duel);
      });
    openSheet(
      h('h2', { class: 'sheet-title', text: texts.week }),
      h('p', { class: 'sheet-text', text: filled(texts.weekEnds, { hour }) }),
      h('div', { class: 'keeper-week', vars: keeperPixels() }, side(own, false), h('p', { class: 'keeper-duel-score', text: `${own.won} : ${other.won}` }), side(other, true)),
      h('p', { class: 'keeper-duel-line keeper-week-count', text: texts.duels }),
      h('button', { type: 'button', class: 'button button--system', text: texts.duel, disabled: duels.left < 1, onClick: fight }),
      h('p', { class: 'muted keeper-week-count', text: duels.left > 0 ? filled(texts.duelsLeft, { left: duels.left }) : texts.duelsNone }),
    );
  }

  // The duel just fought, on the Arena's scene; back to the week after it.
  function playDuel(duel) {
    const playback = createArena(duel.fight, { autoplay: 'now' });
    openSheet(h('h2', { class: 'sheet-title', text: duel.name }), h('p', { class: 'sheet-text', text: duel.text }), playback.element);
    afterSheet(() => {
      playback.stop();
      if (!gone && view?.week.state === 'on') openWeek();
    });
  }

  // --- The sheets --------------------------------------------------------------------

  function openFeed() {
    const { keeper, foods, texts, care } = view;
    const tastes = { loves: texts.loves, likes: texts.likes, hates: texts.hates };
    const food = (one) =>
      h(
        'li',
        {},
        h(
          'button',
          {
            type: 'button',
            class: `keeper-food keeper-food--${one.taste ?? 'unknown'}`,
            disabled: care.left < 1,
            onClick: (event) =>
              withButton(event.currentTarget, async () => {
                await done('feed', { id: one.id });
                // Another portion at once, while it is hungry and there is a help left.
                const hungry = needsNow(view, serverNow()).find((need) => need.id === 'food');
                if (view.care.left > 0 && hungry.value < 85) openFeed();
                else closeSheet();
              }),
          },
          h('img', { class: 'keeper-food-art', src: `/art/${{ dish: 'dishes', fish: 'fish', crop: 'crops' }[one.group]}/${one.id}.png`, alt: '' }),
          h('span', { class: 'keeper-food-name', text: one.name }),
          h('span', { class: 'keeper-food-taste', text: one.taste ? `${tastes[one.taste]} · ${keeper.paths.find((path) => path.id === one.path).name}` : texts.unknown }),
          h('span', { class: 'keeper-food-count' }, h('span', { text: filled(texts.eats, { count: one.eats }) }), h('span', { text: filled(texts.have, { count: formatNumber(one.count) }) })),
        ),
      );
    openSheet(
      h('h2', { class: 'sheet-title', text: texts.feedTitle }),
      h('p', { class: 'sheet-text', text: care.left < 1 ? nextHelp() : foods.length ? texts.feedText : texts.feedNone }),
      h('ul', { class: 'keeper-grows' }, keeper.paths.map((path) => h('li', {}, h('span', { text: path.name }), keeperMeter(path.value, 'keeper-meter--growth', path.name)))),
      foods.length > 0 && h('ul', { class: 'keeper-foods', vars: keeperPixels() }, foods.map(food)),
    );
  }

  const openHelpers = () => {
    const { helpers, texts } = view;
    openSheet(
      h('h2', { class: 'sheet-title', text: texts.helpers }),
      helpers.length === 0 && h('p', { class: 'sheet-text', text: texts.helpersNone }),
      h('ul', { class: 'keeper-helpers' }, helpers.map((one) => h('li', { class: one.me ? 'keeper-helper keeper-helper--me' : 'keeper-helper' }, h('span', { text: one.name }), h('span', { text: one.text })))),
    );
  };

  const openBonuses = () => {
    const { stages, texts, keeper } = view;
    const row = (stage) =>
      h(
        'li',
        { class: `keeper-helper${stage.id === keeper.stage ? ' keeper-helper--me' : ''}` },
        h('span', { text: stage.name }),
        h('span', { text: t('+{gold}% złota i XP, Profesje o {work}% szybsze', { gold: percent(stage.bonus.gold), work: percent(stage.bonus.work) }) }),
      );
    openSheet(h('h2', { class: 'sheet-title', text: texts.bonuses }), h('ul', { class: 'keeper-helpers' }, stages.map(row)));
  };

  // Those the guild has raised and let go, each with its gift, and the places for the others.
  const openRaised = () => {
    const { raised, kinds, texts } = view;
    const place = (one) =>
      h(
        'li',
        { class: `keeper-raised${one ? '' : ' keeper-raised--none'}`, 'aria-label': one ? undefined : texts.raisedUnknown },
        one ? hudMedal(one) : h('span', { class: 'keeper-medal' }, h('span', { class: 'keeper-raised-egg', 'aria-hidden': 'true', text: '?' })),
        one && h('span', { class: 'keeper-raised-name', text: one.name }),
        one && h('span', { class: 'keeper-raised-gift', text: one.gift }),
      );
    openSheet(
      h('h2', { class: 'sheet-title', text: `${texts.raised}: ${filled(texts.raisedCount, { count: raised.length, all: kinds })}` }),
      h('p', { class: 'sheet-text', text: texts.raisedText }),
      raised.length === 0 && h('p', { class: 'muted keeper-night-hint', text: texts.raisedNone }),
      h('ul', { class: 'keeper-raised-list', vars: keeperPixels() }, [...raised, ...Array.from({ length: Math.max(0, kinds - raised.length) }, () => null)].map(place)),
    );
  };

  // The choice of the leader and the deputies: to keep a mighty one, or to raise the next.
  function openNext() {
    const { next, keeper, texts } = view;
    const go = h('button', { type: 'button', class: 'button button--system', text: texts.nextButton, disabled: !next.ready, onClick: () => [go.hidden, sure.hidden] = [true, false] });
    const sure = h(
      'div',
      { class: 'keeper-next-sure', hidden: true },
      h('p', { class: 'sheet-text', text: texts.nextSure }),
      h('button', {
        type: 'button',
        class: 'button button--system',
        text: texts.nextButton,
        onClick: (event) =>
          withButton(event.currentTarget, async () => {
            await done('next', {});
            closeSheet();
          }),
      }),
    );
    openSheet(
      h('h2', { class: 'sheet-title', text: texts.nextTitle }),
      h('p', { class: 'sheet-text', text: [texts.nextStay, view.growth.percent > 0 && filled(texts.nextStrong, view.growth)].filter(Boolean).join(' ') }),
      h('p', { class: 'sheet-text', text: filled(texts.nextGo, { name: keeper.name, gift: next.gift }) }),
      go,
      sure,
    );
  }

  const openRules = () => openSheet(h('h2', { class: 'sheet-title', text: view.texts.rules }), h('ul', { class: 'keeper-rules' }, view.texts.how.map((line) => h('li', { text: line }))));

  function openName() {
    const { texts, keeper } = view;
    const field = h('input', { id: 'keeper-name', type: 'text', maxlength: '20', value: keeper.name, autocomplete: 'off', spellcheck: 'false', required: true });
    const save = async () => {
      await done('name', { name: field.value });
      closeSheet();
    };
    openSheet(
      h('h2', { class: 'sheet-title', text: texts.nameTitle }),
      h('p', { class: 'sheet-text', text: texts.nameText }),
      h(
        'form',
        {
          class: 'keeper-name-form',
          onSubmit: (event) => {
            event.preventDefault();
            withButton(event.currentTarget.querySelector('button'), save);
          },
        },
        h('div', { class: 'field' }, h('label', { for: 'keeper-name', text: texts.nameLink }), field),
        h('button', { type: 'submit', class: 'button button--system', text: t('Zapisz') }),
      ),
    );
  }

  function linksPart() {
    const { texts, keeper, canName } = view;
    const links = [
      [texts.helpers, openHelpers],
      view.next && [texts.nextLink, openNext],
      (keeper.stage !== 'egg' || view.raised.length > 0) && [texts.raised, openRaised],
      keeper.stage !== 'egg' && [texts.bonuses, openBonuses],
      canName && [texts.nameLink, openName],
      [texts.rules, openRules],
    ].filter(Boolean);
    return h('div', { class: 'gate-links' }, links.map(([text, onClick]) => h('button', { type: 'button', class: 'quiet-button gate-link', text, onClick })));
  }

  // --- The page ------------------------------------------------------------------------

  let needsBox = null;
  const drawNeeds = () => {
    const needs = needsNow(view, serverNow());
    const box = h('ul', { class: `keeper-needs keeper-needs--${needs.length}` }, needs.map(needPart));
    needsBox?.replaceWith(box);
    needsBox = box;
    return box;
  };

  function render() {
    if (view.guild === null) {
      page.replaceChildren(h('p', { class: 'muted', text: t('Opiekuna mają tylko gildie. Najpierw dołącz do jednej z nich.') }));
      return;
    }
    needsBox = null;
    page.replaceChildren(
      h(
        'section',
        { class: `card keeper-card keeper-card--${view.keeper.stage}` },
        homePart(),
        h('div', { class: 'keeper-side' }, drawNeeds(), carePart(), growthPart(), oldPart(), bonusPart(), eventPart()),
        tilesPart(),
        linksPart(),
      ),
    );
  }

  let asked = Date.now();
  const clock = setInterval(() => {
    if (!view || view.guild === null || document.hidden) return;
    if (Date.now() - asked >= REFRESH) {
      asked = Date.now();
      refresh();
    } else drawNeeds();
  }, TICK);
  if (state.character) refresh();
  return {
    unmount: () => {
      gone = true;
      window.removeEventListener('resize', fit);
      clearInterval(clock);
      page.remove();
    },
  };
}
