// The Próby Gildii on the guild's Tablica in squares and notes (guild-notice-
// board.js; NOTICE_TILES): the guild's bar of the week as a strip with its seven
// chests, "Otwórz" while one waits, and behind a tap the window of the thresholds,
// each chest with what it holds; and the board, with a note for each trial still
// running (its picture, a few words, its bar, the wax seal of the
// week's patron on those of his domain, „Nowa” on today's), a place for tomorrow's
// and the finished ones small, under them. A tap on a note opens the whole of it:
// the full words, what counts, why it is shut, and the way to where it is done.
// Under the board the "Wkład tygodnia" and "Jak to działa?", each a tap away.
//
// The same answers of the server as the tab of before (guild-trials.js), its words
// (data/guilds.json, trials.texts) and a few of the board's own (board.notice.texts).

import { cropSprite, dishSprite, fishSprite, gateChestSprite, godSeal, herbSprite, heroArt, itemSprite, materialSprite, mineralSprite, noticeSprite, potionSprite } from './art.js';
import { pinNotes } from './board-fx.js';
import { checkGuildTodo } from './chat-news.js';
import { h, icon } from './dom.js';
import { formatNumber, plural } from './format.js';
import { preloadGateChest } from './gate-chest-fx.js';
import { chestSpot, openGuildChest } from './guild-chest-open.js';
import { chestContents } from './guild-trials.js';
import { t } from './i18n.js';
import { countLine, emptyPlace, fact, fillBar, framed, noteCard, noteWindow } from './note-board.js';
import { WAYS } from './quests.js';
import { sharp } from './sharp.js';
import { call } from './state.js';
import { closeSheet, withButton } from './ui.js';

const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ''));

// A picture of the shop's extensions that no other screen names (space-offers.js).
const shopArt = (id) => h('img', { src: `/art/icons/${id}.png`, alt: '', width: 32, height: 32, class: 'sprite', draggable: 'false' });
// What a trial of a kind is done with.
const KIND_ART = {
  killAny: () => heroArt('slayer', 32),
  explore: () => shopArt('space-backpack'),
  towers: () => noticeSprite('trial-tower'),
  gatherAny: () => herbSprite('st-johns-wort'),
  brewAny: () => potionSprite('healing'),
  makeAny: () => shopArt('build-queue'),
  mineAny: () => mineralSprite('amethyst'),
  jewelAny: () => itemSprite({ base: 'signet-ring' }),
  fishAny: () => fishSprite('carp'),
  farmAny: () => cropSprite('wheat'),
  cookAny: () => dishSprite('borscht'),
  process: () => materialSprite('material:rare'),
  salvage: () => materialSprite('scraps'),
  orders: () => noticeSprite('trial-order'),
  upgrade: () => noticeSprite('trial-anvil'),
  gifts: () => heroArt('benefactor', 32),
};
const trialArt = ({ kind }) => sharp(KIND_ART[kind]?.() ?? null);
// Where a trial is done: as the narrator's quests lead there, and what they have not.
const wayOf = ({ kind }) => ({ towers: '#/wieze', orders: '#/osada/board/orders', upgrade: '#/oboz/anvil', gifts: '#/gildia/requests' })[kind] ?? WAYS[kind] ?? null;

/**
 * The Próby's part of the Tablica: `take(view)` keeps the server's answer;
 * `strip()` and `page()` draw it. `words`: the board's own; `apply`: takes the
 * answer to an action and draws the page again.
 */
export function guildTrials({ words, apply }) {
  let view = null;

  const trials = (count) => `${formatNumber(count)} ${plural(count, ...view.texts.trialForms)}`;
  const thresholdName = (threshold) => filled(view.texts.threshold, { number: threshold.index + 1, need: trials(threshold.need) });
  const counted = (trial) => filled(view.texts.progressValue, { progress: formatNumber(trial.progress), count: formatNumber(trial.count) });
  const running = () => view.trials.filter((trial) => trial.state !== 'done');

  // The chests this character may open now, those that go first first: last
  // week's, those of a guild it has left, then this week's.
  function waiting() {
    const ready = (bar, label = null) => (bar?.thresholds ?? []).filter((threshold) => threshold.ready).map((threshold) => ({ bar, threshold, label }));
    return [...ready(view.previous, words.chestLast), ...(view.elsewhere ?? []).flatMap((bar) => ready(bar, words.chestElsewhere)), ...ready(view.bar)];
  }

  // A chest opened out of its button (guild-chest-open.js).
  async function claim({ bar, threshold }, button) {
    const line = thresholdName(threshold);
    const answer = await call('POST', '/api/guild/trials/claim', { week: bar.week, threshold: threshold.index });
    checkGuildTodo({ now: true });
    const from = chestSpot(button);
    apply(answer);
    openGuildChest({ line, held: answer.chest, character: answer.character, from });
  }
  const openButton = (chest) =>
    h('button', { type: 'button', class: 'order-button order-button--gold', text: view.texts.open, onClick: ({ currentTarget: button }) => withButton(button, () => claim(chest, button)) });

  // --- The guild's bar of the week ---

  const barText = ({ points, thresholds }) => filled(view.texts.barValue, { points: formatNumber(points), need: formatNumber(thresholds.at(-1).need) });
  function nextText() {
    const next = view.bar.thresholds.find((threshold) => !threshold.reached);
    return next ? filled(view.texts.rewardsNext, { need: trials(next.need) }) : view.texts.rewardsAll;
  }
  // A threshold's chest: open once it was opened, else closed.
  const chestArt = (threshold) => sharp(threshold.claimed ? noticeSprite('chest-open') : gateChestSprite());
  const chestState = (threshold) => (threshold.claimed ? 'opened' : threshold.ready ? 'ready' : threshold.reached ? 'reached' : 'ahead');

  // As the Sława's strip over the gród (guild-fame-chest.js): the thresholds stand
  // evenly apart, as each asks for two trials a member more. While a chest waits,
  // "Otwórz" opens it here at once, and the next one after it; a tap anywhere else
  // opens the window of them all.
  function strip() {
    const { bar, texts } = view;
    const top = bar.thresholds.at(-1).need;
    const fill = h('span', { class: 'fame-strip-fill' });
    fill.style.width = `${(Math.min(1, bar.points / top) * 100).toFixed(2)}%`;
    const chests = waiting();
    const [chest] = chests;
    const line = chest ? (chest.bar === bar ? filled(words.chests, { count: formatNumber(chests.length) }) : chest.label) : bar.contributed ? nextText() : texts.contribute;
    return h(
      'div',
      { class: 'fame-strip notice-strip', 'data-guide': 'guild-trials-week' },
      h('button', { type: 'button', class: 'order-open', 'aria-haspopup': 'dialog', 'aria-label': [`${texts.bar}: ${barText(bar)}`, line].join('. '), onClick: openChests }),
      h(
        'div',
        { class: 'notice-strip-head' },
        h('p', { class: 'fame-strip-head', 'aria-hidden': 'true' }, h('span', { class: 'fame-strip-title', text: texts.bar }), h('strong', { class: 'fame-strip-value', text: barText(bar) })),
        h('p', { class: chest ? 'fame-strip-waiting' : 'fame-strip-next', 'aria-hidden': 'true' }, chest && h('span', { class: 'community-dot' }), h('span', { text: line })),
        chest && h('div', { class: 'order-do' }, openButton(chest)),
      ),
      h(
        'span',
        { class: 'fame-strip-bar', 'aria-hidden': 'true' },
        h('span', { class: 'fame-strip-track' }, fill),
        bar.thresholds.map((threshold, index) => {
          const mark = h('span', { class: `fame-strip-mark${threshold.reached ? ' fame-strip-mark--reached' : ''}` }, h('span', { class: `notice-chest notice-chest--${chestState(threshold)}` }, chestArt(threshold)), formatNumber(threshold.need));
          mark.style.left = `${(((index + 1) / bar.thresholds.length) * 100).toFixed(2)}%`;
          return mark;
        }),
      ),
    );
  }

  // A threshold in the window: its chest, what it holds, and "Otwórz" or what
  // became of it; one opened this week in another guild says so.
  function chestRow(bar, threshold) {
    const { texts } = view;
    const state = chestState(threshold);
    const done = threshold.claimedElsewhere ? texts.claimedElsewhere : texts.claimed;
    return h(
      'li',
      { class: `notice-row notice-row--${state}` },
      framed(chestArt(threshold), { mark: state === 'reached' ? 'whole' : null }),
      h('b', { class: 'order-name', text: thresholdName(threshold) }),
      threshold.claimed ? h('span', { class: 'notice-row-state', text: done }) : threshold.ready && openButton({ bar, threshold }),
      chestContents(threshold.chest, texts.chest),
    );
  }
  const chestRows = (bar, rows) => h('ol', { class: 'notice-rows' }, rows.map((threshold) => chestRow(bar, threshold)));
  const readyRows = (title, until, bar) => [h('h3', { class: 'order-gives-title', text: title }), fact(until), chestRows(bar, bar.thresholds.filter((threshold) => threshold.ready))];

  function openChests() {
    const { bar, previous, elsewhere, texts } = view;
    noteWindow(
      { look: 'chests', stage: [sharp(gateChestSprite()), sharp(noticeSprite('chest-open'))], label: texts.bar, title: texts.rewards },
      previous && readyRows(texts.previous, texts.previousUntil, previous),
      (elsewhere ?? []).map((one) => readyRows(one.guild ? filled(texts.elsewhere, { guild: `${one.guild.name} [${one.guild.tag}]` }) : texts.elsewhereGone, one.thisWeek ? texts.elsewhereUntil : texts.previousUntil, one)),
      h('div', { class: 'order-line' }, h('b', { class: 'order-name', text: `${texts.points}: ${barText(bar)}` }), fillBar(bar.points, bar.thresholds.at(-1).need), countLine(nextText(), bar.thresholds.at(-1).reached)),
      !bar.contributed && fact(texts.contribute),
      chestRows(bar, bar.thresholds),
      bar.thresholds.some((threshold) => threshold.claimedElsewhere) && fact(texts.claimedElsewhereNote),
    );
  }

  // --- The board ---

  // Today's trials are new until they are done; on Monday all of them are.
  const isNew = (trial) => view.rules.opens && view.day.open > view.rules.opens.first && trial.index >= view.day.open - view.rules.opens.perDay;

  const sealOf = (trial) => trial.god && h('span', { class: 'notice-seal' }, godSeal(trial.god) ?? icon('spirit', { size: 18 }));

  const trialNote = (trial) =>
    noteCard(
      {
        id: `trial-${trial.index}`,
        key: `trial-${trial.index}-${trial.kind}-${trial.count}`,
        look: `notice-note${trial.lock ? ' notice-note--locked' : ''}`,
        label: [trial.god && view.patron?.name, trial.text, trial.lock ?? counted(trial)].filter(Boolean).join('. '),
        open: () => openTrial(trial),
      },
      [
        isNew(trial) && h('span', { class: 'order-label notice-new', text: words.fresh }),
        sealOf(trial),
        h('div', { class: 'order-pics' }, framed(trialArt(trial), { mark: trial.lock ? 'lock' : null })),
        h('div', { class: 'order-line' }, h('b', { class: 'order-name', text: trial.short }), fillBar(trial.progress, trial.count), countLine(`${formatNumber(trial.progress)} / ${formatNumber(trial.count)}`)),
      ],
    );

  // A finished one, small under the others.
  const doneNote = (trial) =>
    noteCard(
      { id: `trial-${trial.index}`, key: `done-${trial.index}`, look: 'notice-note notice-note--done', label: `${view.texts.done}. ${trial.text}`, open: () => openTrial(trial) },
      [h('div', { class: 'order-pics' }, framed(trialArt(trial), { mark: 'whole' })), h('b', { class: 'order-name', text: trial.short })],
    );

  function openTrial(trial) {
    const { texts, patron } = view;
    const done = trial.state === 'done';
    const way = !done && !trial.lock && wayOf(trial);
    noteWindow(
      { look: 'slot', stage: [trialArt(trial), trial.god && godSeal(trial.god)], label: trial.god ? words.patronTrial : words.trial, title: trial.text },
      trial.lock ? fact(trial.lock) : h('div', { class: 'order-line' }, fillBar(done ? 1 : trial.progress, done ? 1 : trial.count), countLine(done ? texts.done : counted(trial), done)),
      trial.note && fact(trial.note),
      !done && fact(texts.fromOpening),
      trial.god && patron && fact(patron.text),
      way && h('button', { type: 'button', class: 'order-button', text: t('Idź'), 'aria-label': t('Idź do zadania: {quest}', { quest: trial.text }), onClick: () => goTo(way) }),
    );
  }
  const goTo = (hash) => {
    closeSheet();
    location.hash = hash;
  };

  function board() {
    const { trials: all, day, texts } = view;
    const done = all.filter((trial) => trial.state === 'done');
    const planks = h(
      'div',
      { class: 'orders-board notice-board', 'data-guide': 'guild-trials-notes' },
      running().map(trialNote),
      day.soon > 0 && emptyPlace('notice-place', h('p', { text: filled(texts.soon, { count: formatNumber(day.soon) }) })),
      done.length > 0 && h('p', { class: 'notice-caption', text: filled(texts.boardLine, { done: formatNumber(done.length), open: formatNumber(all.length) }).replace(/\.$/, '') }),
      done.map(doneNote),
    );
    pinNotes(planks);
    return planks;
  }

  // --- Under the board ---

  // The "Wkład tygodnia": who finished how many trials, the part over the cap marked.
  function openMembers() {
    const { members, texts } = view;
    noteWindow(
      { look: 'list', label: texts.title, title: texts.members },
      members.length === 0
        ? fact(texts.empty)
        : h(
            'ol',
            { class: 'notice-people' },
            members.map((member) =>
              h('li', { class: `notice-person${member.own ? ' notice-person--own' : ''}` }, h('b', { text: member.name }), h('span', { text: [trials(member.count), member.count > member.counted && filled(texts.capped, { cap: member.counted })].filter(Boolean).join(' · ') })),
            ),
          ),
    );
  }
  const openHow = () => noteWindow({ look: 'list', label: view.texts.title, title: t('Jak to działa?') }, h('p', { text: view.texts.intro }), view.texts.how.map((line) => h('p', { text: line })));

  function take(next) {
    view = next;
    // The pictures of a chest that waits, on hand before it is opened.
    if (waiting().length > 0) preloadGateChest();
  }

  return {
    take,
    strip,
    patron: () => view.patron,
    toDo: () => running().filter((trial) => !trial.lock).length,
    chests: () => waiting().length,
    page: () => [
      strip(),
      view.day.later > 0 && h('p', { class: 'muted small', text: filled(view.texts.later, { count: formatNumber(view.day.later) }) }),
      board(),
      h(
        'div',
        { class: 'notice-ways' },
        wayButton('trophy', view.texts.members, filled(view.texts.membersLine, { count: formatNumber(view.members.length) }), openMembers),
        wayButton('help', t('Jak to działa?'), null, openHow),
      ),
    ],
  };
}

/** A row under a board whose tap opens a window: its name and a line of what is there. */
export const wayButton = (sign, name, line, open) =>
  h('button', { type: 'button', class: 'way-row notice-way', 'aria-haspopup': 'dialog', onClick: open }, icon(sign, { size: 20 }), h('span', {}, h('b', { text: name }), line && h('small', { text: line })), icon('chevron', { size: 18 }));
