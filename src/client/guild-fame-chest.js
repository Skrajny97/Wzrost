// The Sława tygodnia on the Gildia's board (1385 A, 1387.7; the server's
// guild-fame-chest.js): a strip with the guild's Sława of this week, five
// tiers of the Skrzynia Sławy as marks on a bar, the tier reached and
// what the next one lacks („Do IV progu brakuje 360 Sławy”), and, from
// Monday, a line with the dot while the character's chest of the week
// before waits to be opened (guild-chest-open.js). A tap opens a sheet with that chest (its tier,
// or why there is none, and "Otwórz skrzynię"), the tiers, what each chest
// holds, gold by the character's level, the rule below level 150 and what
// earns a member the chest. The bar's marks stand evenly apart: a tier's
// share of the bar is the same whatever Sława it needs. There are more tiers
// than fit a phone (DECISIONS.md, „Więcej progów Skrzyni Sławy”): the bar goes
// on by one with each tier from the fifth, the next one always at its end, and
// the sheet has the tier reached and the next two, the others at „Pokaż
// wszystkie progi”. The words come with the answer (data/guilds.json,
// fameChest.texts), in the page's language. guildFameStrip(onGuild) makes the
// strip, which asks for its part itself; `onGuild` gets the guild's name and tag.

import { materialSprite } from './art.js';
import { checkGuildTodo } from './chat-news.js';
import { fill, h, icon } from './dom.js';
import { formatNumber } from './format.js';
import { preloadGateChest } from './gate-chest-fx.js';
import { chestSpot, openGuildChest } from './guild-chest-open.js';
import { t } from './i18n.js';
import { call } from './state.js';
import { openSheet, withButton } from './ui.js';

const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (whole, name) => (Object.hasOwn(vars, name) ? String(vars[name]) : whole));

// How many tiers the strip's bar marks at once, and how many the sheet shows
// before „Pokaż wszystkie progi”.
const MARKS = 5;
const ROWS = 3;

// `count` tiers in a row, from `before` under the one reached on, or as many
// as there are.
function tiersInSight({ tiers, reached }, count, before) {
  const from = Math.min(tiers.findIndex((tier) => tier.id === reached) - before, tiers.length - count);
  return tiers.slice(Math.max(0, from), Math.max(0, from) + count);
}

// Where the guild's Sława stands on the bar, 0 to 1: the marks of `tiers`
// evenly apart, the Sława between two of them in proportion; the bar starts
// at the Sława `below`.
function barShare(fame, tiers, below) {
  const step = 1 / tiers.length;
  for (const [index, tier] of tiers.entries()) {
    if (fame < tier.fame) return index * step + (step * (fame - below)) / (tier.fame - below);
    below = tier.fame;
  }
  return 1;
}

// The tier's numeral as the page shows it.
const tierName = (view, id) => view.tiers.find((tier) => tier.id === id)?.roman ?? id;

// The chest of the week before waits to be opened.
const waiting = (view) => view.last?.state === 'ready';
// The chests from the fifth tier on are golden ones of their own.
const chestKind = (tier) => (tier?.golden ? 'fame' : 'day');

function stripBody(view) {
  const { texts } = view;
  const fame = view.guildFame;
  // The tier reached is the bar's fourth mark, the next one its last.
  const marks = tiersInSight(view, MARKS, MARKS - 2);
  const share = barShare(fame, marks, view.tiers[view.tiers.indexOf(marks[0]) - 1]?.fame ?? 0);
  const fillBar = h('span', { class: 'fame-strip-fill' });
  fillBar.style.width = `${(share * 100).toFixed(2)}%`;
  return [
    h(
      'span',
      { class: 'fame-strip-head' },
      h('span', { class: 'fame-strip-chest', 'aria-hidden': 'true' }, materialSprite('chest') ?? icon('coffer', { size: 22 })),
      h('span', { class: 'fame-strip-title', text: texts.title }),
      h('strong', { class: 'fame-strip-value', text: filled(texts.fame, { fame: formatNumber(fame) }) }),
      h('span', { class: `chip fame-strip-tier${view.reached ? '' : ' fame-strip-tier--none'}`, text: view.reached ? filled(texts.tier, { tier: tierName(view, view.reached) }) : texts.tierNone }),
    ),
    h(
      'span',
      { class: 'fame-strip-bar', 'aria-hidden': 'true' },
      h('span', { class: 'fame-strip-track' }, fillBar),
      marks.map((tier, index) => {
        const mark = h('span', { class: `fame-strip-mark${fame >= tier.fame ? ' fame-strip-mark--reached' : ''}`, text: tier.roman });
        mark.style.left = `${(((index + 1) / marks.length) * 100).toFixed(2)}%`;
        return mark;
      }),
    ),
    h('span', { class: 'fame-strip-next', text: view.next ? filled(texts.next, { tier: view.next.roman, missing: formatNumber(view.next.missing) }) : texts.top }),
    // The chest of the week before, waiting: the dot of what waits in the
    // guild (chat-news.js), as by the board's places.
    waiting(view) && h('span', { class: 'fame-strip-waiting' }, h('span', { class: 'community-dot', 'aria-hidden': 'true' }), h('span', { text: texts.waiting })),
  ];
}

// The character's chest of the week before: its line (the tier and until
// when it waits, or why there is none) and, while it waits, "Otwórz
// skrzynię"; `open` opens it.
function lastPart(view, open) {
  const { texts, last } = view;
  if (!last) return null;
  return h(
    'section',
    { class: `fame-sheet-last${waiting(view) ? ' fame-sheet-last--ready' : ''}` },
    h('h3', { class: 'guild-subtitle', text: texts.last }),
    h('p', { class: waiting(view) ? 'fame-sheet-last-text' : 'muted', text: last.text }),
    waiting(view) &&
      h('button', { type: 'button', class: 'button button--system fame-sheet-claim', onClick: ({ currentTarget: button }) => withButton(button, () => open(button)) }, materialSprite('chest') ?? icon('coffer', { size: 20 }), h('span', { text: texts.claim })),
  );
}

// The tiers' table, the reached one marked: that one and the next two, and
// all of them at „Pokaż wszystkie progi”.
function tiersPart(view) {
  const { texts } = view;
  const { columns } = texts;
  const row = (tier) =>
    h(
      'tr',
      { class: tier.id === view.reached ? 'fame-tier fame-tier--reached' : view.guildFame >= tier.fame ? 'fame-tier fame-tier--past' : 'fame-tier' },
      h('th', { scope: 'row' }, h('span', { class: 'fame-tier-roman', text: tier.roman }), tier.id === view.reached && h('span', { class: 'fame-tier-reached', text: texts.reached })),
      h('td', { class: 'fame-tier-number', text: formatNumber(tier.fame) }),
      h('td', { class: 'fame-tier-number', text: formatNumber(tier.points) }),
      h('td', { text: tier.contents }),
    );
  const rows = h('tbody');
  let all = false;
  const more = h('button', { type: 'button', class: 'quiet-button fame-tiers-more', onClick: () => ((all = !all), draw()) });
  function draw() {
    fill(rows, (all ? view.tiers : tiersInSight(view, ROWS, 0)).map(row));
    more.setAttribute('aria-expanded', String(all));
    more.textContent = all ? texts.fewerTiers : texts.allTiers;
  }
  draw();
  return [
    h('table', { class: 'fame-tiers' }, h('thead', {}, h('tr', {}, [columns.tier, columns.fame, columns.points, columns.contents].map((label) => h('th', { scope: 'col', text: label })))), rows),
    view.tiers.length > ROWS && more,
  ];
}

// The sheet: the chest of the week before, what the chest is, the guild's
// Sława now, the tiers, gold, the rule below its level and what earns a
// member the chest.
function chestSheet(view, open) {
  const { texts } = view;
  openSheet(
    h('h2', { class: 'sheet-title', text: texts.chest }),
    lastPart(view, open),
    h('p', { class: 'muted', text: texts.lead }),
    h('p', { class: 'fame-sheet-now', text: filled(texts.now, { fame: formatNumber(view.guildFame) }) }),
    view.next && h('p', { class: 'fame-sheet-next', text: filled(texts.next, { tier: view.next.roman, missing: formatNumber(view.next.missing) }) }),
    tiersPart(view),
    h('p', { class: 'muted fame-sheet-gold' }, icon('coin', { size: 16 }), h('span', { text: texts.gold })),
    h('p', { class: `muted fame-sheet-low${view.low ? ' fame-sheet-low--own' : ''}`, text: texts.low }),
    h('h3', { class: 'guild-subtitle', text: texts.countsTitle }),
    h('p', { class: 'muted', text: texts.counts }),
    h('ul', { class: 'fame-sheet-counts' }, view.parts.map((part) => h('li', { text: texts.activities[part] }))),
    h('p', { class: 'muted', text: texts.monday }),
  );
}

export function guildFameStrip(onGuild = () => {}) {
  // Marked for the narrator's line on it (guild-fame, the author's 1443).
  const strip = h(
    'button',
    { type: 'button', class: 'fame-strip', 'data-guide': 'guild-fame', 'aria-busy': 'true', disabled: true },
    h('span', { class: 'fame-strip-loading muted', text: t('Wczytywanie…') }),
  );
  let view = null;
  // The strip anew from an answer: its words, its dot.
  const draw = (next) => {
    view = next;
    if (waiting(view)) preloadGateChest(chestKind(view.last.tier));
    strip.setAttribute('aria-label', [filled(view.texts.open, { fame: formatNumber(view.guildFame) }), waiting(view) && view.texts.waiting].filter(Boolean).join('. '));
    fill(strip, stripBody(view));
  };
  // The chest of the week before opened, out of its button and in place of
  // the sheet it stands in (guild-chest-open.js); the strip and the guild's
  // dots anew.
  const open = async (button) => {
    const answer = await call('POST', '/api/guild/fame-chest/claim', { week: view.last.week });
    checkGuildTodo({ now: true });
    const from = chestSpot(button);
    draw(answer);
    const { texts } = view;
    const { chest: held, character } = answer;
    openGuildChest({ line: [texts.chest, filled(texts.tier, { tier: held.tier.roman })].join('. '), held: { ...held, systemPoints: held.points }, character, chest: chestKind(held.tier), from });
  };
  call('GET', '/api/guild/fame-chest')
    .then((answer) => {
      if (answer.guild) onGuild(answer.guild);
      strip.disabled = false;
      strip.removeAttribute('aria-busy');
      strip.addEventListener('click', () => chestSheet(view, open));
      draw(answer);
    })
    .catch((error) => fill(strip, h('span', { class: 'muted', text: error.message ?? t('Nie udało się wczytać.') })));
  return strip;
}
