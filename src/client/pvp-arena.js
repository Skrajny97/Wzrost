// The Arena in the Osada (src/server/pvp-arena.js; the author's 762 A:
// „Musimy zacząć też pracować nad Areną PvP, bo rośnie baza graczy”), under
// its place's heading on the Osada's place screen (screens/settlement.js):
// a board of squares as the Salon Gier's (#386; the author, 16.12.2026:
// „Arena musi dostać takie same kafelki jak Profesje, Społeczność czy Salon
// gier, zamiast zakładek”), each part on a page of its own a view deeper,
// under its name and „Powrót” to the board (#/osada/arena/fights, /teams,
// /cards and /table). "Walki": the character's rating, its
// place on the week's table and the fights left today, on the Arena's
// picture with the rating on a plaque and the fights as crossed swords (789,
// 788 C); its last fight with the result and the rating's move, its playback
// (arena.js, the playback of every fight, not this Arena) folded behind
// "Obejrzyj walkę", which opens it in a sheet (787 B; the author: „jakieś
// ciągle odtwarzane poprzednie walki, których nie da się schować”), at once
// only after a fight just fought; the character's last defences, folded
// under their title with the count of the new ones, each with "Obejrzyj
// walkę" while its log is kept (875), played from the defender's side; the
// three rivals, each with its bust, class, level and rating, what a win or
// a loss with it would bring, "Walcz" and, while two fights or more are
// left today, „Walcz {count} razy” (#307), a tap on its name opening the
// character's card (profile.js), and under them "Losuj innych" with the
// draws left today (874). "Tabela tygodnia": the rewards waiting
// for "Odbierz", this week's table of the character's league (its name, its
// class levels over it, arena-league.js; all of its places, at
// most 50, the character's own row lit, as a page of the Ranking), the rewards
// of the places in that league and the season; while its class levels have no
// league, when it starts, in the place of both (4022-B). The rules wait under "Jak to
// działa?". The words are the data's (data/settlement.json, arena.texts),
// in the page's language; the panel's own few go through t().
//
// The Osada's place screen mounts the panel once and keeps it while it
// redraws itself and goes from page to page, as the Salon Gier's, so a
// redraw never asks the server again; the defences new at a look stay
// marked while the panel lives.
//
// Where the Arena has its Karty (card-arena.js, 900 A; the server's
// `cards`), a square "Karty" stands before the table's, and the week's
// table has a switch "Pojedynki | Karty" (907.3); the Karty's panel is
// mounted at the first look at either and kept while this one lives, so a
// match being laid survives the way to the board and back.
//
// Where the Arena has its Arena drużynowa (team-arena.js, #233; the
// server's `teams`), a square "Drużyny" stands after "Walki", and the week's
// table's switch has its table too, mounted and kept as the Karty's.

import { createArena } from './arena.js';
import { leagueName, leagueTitle } from './arena-league.js';
import { goldArt, placeArt } from './art.js';
import { bulkSheet, repeated } from './bulk.js';
import { mountCardArena } from './card-arena.js';
import { kindsLine } from './damage-kinds.js';
import { h, icon } from './dom.js';
import { countOf, dateTimeFormat, formatHours, formatNumber, formatPrecise } from './format.js';
import { chestContents } from './guild-trials.js';
import { howButton } from './how.js';
import { language, t } from './i18n.js';
import { CLASS_ICONS } from './icons.js';
import { openProfile } from './profile.js';
import { call, serverNow, state } from './state.js';
import { afterSheet, openSheet, systemPanel, toast, withButton } from './ui.js';
import { bust } from './screens/select.js';
import { squareDoors } from './square-doors.js';
import { mountTeamArena } from './team-arena.js';

// The Arena's board, by its address; its pages lie under it.
const ARENA = '#/osada/arena';

// The Arena's pages, in the order of their squares: its Arena drużynowa and
// its Karty in the middle where it has them (907.1).
const pagesOf = (view) => ['fights', view.teams && 'teams', view.cards && 'cards', 'table'].filter(Boolean);

// One of the Arena's texts with its {…} filled in: numbers as the game
// writes them, words as they are.
export const say = (text, values = {}) =>
  text.replace(/\{(\w+)\}/g, (whole, key) => (Object.hasOwn(values, key) ? (typeof values[key] === 'number' ? formatNumber(values[key]) : values[key]) : whole));

// Over the rivals of each of the three Arenas: the gold a win brings the
// character (since 0.8.78), the same against any of them.
export const winGoldLine = ({ texts, numbers }) =>
  numbers.winGold > 0 && h('p', { class: 'pvp-arena-win-gold' }, goldArt(18), h('span', { text: say(texts.winGold, { gold: numbers.winGold }) }));

// A fight's line with the gold it brought: "Ocena: 1000 → 1016 (+16) · +230
// złota"; only the first part without gold.
export const withGold = (line, { gold }, texts) => (gold > 0 ? `${line} · ${say(texts.gained, { gold })}` : line);
export const goldOf = (fights) => fights.reduce((sum, { gold = 0 }) => sum + gold, 0);

// „Jak to działa?” of a `page` of the Arena, one of its three or a week's table, with its
// `rules` and the numbers they name. A new season of the teams and of the cards moves a
// rating a `share` of the way back to the start, which two ratings show better than a percent.
export function arenaHow(page, rules, { start = 0, share = 0, winMinutes = 0, ...numbers } = {}) {
  const moved = (rating) => start + Math.round((rating - start) * (1 - share / 100));
  const [high, low] = [start + 400, start - 200];
  return howButton({ label: `${t('Arena')} · ${page}`, rules, vars: { ...numbers, start, minutes: winMinutes, high, highAfter: moved(high), low, lowAfter: moved(low) } });
}

// A rating's move with its sign: "+16", "−9", "0".
export const signed = (change) => (change > 0 ? `+${formatNumber(change)}` : change < 0 ? `−${formatNumber(-change)}` : '0');

// The words of a defence by its result, from the defender's side.
const DEFENCE_TEXTS = { win: 'defenceWin', loss: 'defenceLoss', draw: 'defenceDraw' };

// What is left of a week or a month: days, then hours.
export function timeLeft(ms) {
  const hours = Math.max(0, ms) / 3600000;
  const days = Math.floor(hours / 24);
  return days > 0 ? countOf(days, 'dzień', 'dni', 'dni') : formatHours(Math.max(hours, 1 / 60));
}

// A week by its Monday ("2026-11-09") as "9.11", in English "9/11".
export const weekLabel = (key) => {
  const [, month, day] = key.split('-').map(Number);
  return language() === 'en' ? `${day}/${month}` : `${day}.${month}`;
};

// A character's name that opens its card, as in the Ranking.
export const nameButton = (name) =>
  h('button', {
    type: 'button',
    class: 'chat-name',
    text: name,
    'aria-label': t('{name}: zobacz postać', { name }),
    onClick: (event) => withButton(event.currentTarget, () => openProfile(name)),
  });

// The rival's numbers in a fight's playback (#479; a player: „To był ten
// jedyny rąbek tajemnicy kto jak buduje postać żeby mieć „przewagę” na
// arenie”, and the author: „zrobię tak by to było widoczne dopiero w trakcie
// walki”): no longer on its card (#473), only under the table of the
// playback's „Statystyki uczestników” (arena.js, `more`), as it fought (the
// server's fightStats): what the table does not show, its mana and the kind
// of its blows, the armour with its items' share and its Wytrzymałość's,
// the Odporność na magię, then the eight stats, each with its points by
// where they come from, with the words of the Statystyki's legend (klasa,
// postać, profesje, ekwipunek, Rdzeń), those it has none from left out.
// Fights from before #479 have none, and no part.
const SOURCE_WORDS = [
  ['class', 'klasa'],
  ['character', 'postać'],
  ['professions', 'profesje'],
  ['equipment', 'ekwipunek'],
  ['core', 'Rdzeń'],
];

export function rivalStats(fight) {
  const stats = fight?.enemies?.[0]?.stats;
  if (!stats) return null;
  // Its damage as the table over it has it, as it strikes in this fight.
  const { damage = stats.damage } = fight.enemies[0];
  const statName = (id) => state.content.stats.find((stat) => stat.id === id)?.name ?? id;
  const share = (value) => `+${Math.round(value * 100)}%`;
  const { armor } = stats;
  // The statistics that give it, each by the class's own table
  // (data/classes.json), as on the Statystyki page. A fight kept from before
  // those tables names Wytrzymałość and Wola apart.
  const given = armor.stats ?? [
    { id: 'endurance', value: armor.endurance ?? 0 },
    { id: 'will', value: armor.will ?? 0 },
  ];
  const armorFrom = [
    `${t('ekwipunek')} ${formatNumber(armor.equipment)}`,
    ...given.filter((part) => part.value > 0).map((part) => `${statName(part.id)} ${formatNumber(part.value)}`),
    armor.trait && `${armor.trait.name} ${share(armor.trait.share)}`,
    armor.core > 0 && `${t('Rdzeń')} ${share(armor.core)}`,
  ];
  const values = [
    [t('Maks. mana'), formatNumber(stats.maxMana)],
    [t('Obrażenia'), `${damage} (${stats.damageKind})`],
    [t('Pancerz'), formatNumber(armor.total), armorFrom.filter(Boolean).join(' · ')],
    [t('Odporność na magię'), formatNumber(stats.magicResist)],
    ...stats.attributes.map((stat) => [
      statName(stat.id),
      formatNumber(stat.total),
      SOURCE_WORDS.filter(([id]) => (stat.sources[id] ?? 0) !== 0)
        .map(([id, word]) => `${t(word)} ${formatNumber(stat.sources[id])}`)
        .join(' · '),
    ]),
  ];
  return h(
    'section',
    { class: 'rival-stats', 'aria-label': t('Statystyki rywala') },
    h('h3', { class: 'rival-stats-title', text: `${t('Statystyki rywala')}: ${fight.enemies[0].name}` }),
    h('p', { class: 'rival-stats-line', text: t('Liczby z tej walki i skąd się biorą') }),
    h(
      'dl',
      { class: 'rival-stats-list' },
      values.map(([label, value, from]) =>
        h('div', { class: 'rival-stat' }, h('dt', { text: label }), h('dd', { text: value }), from && h('dd', { class: 'rival-stat-from', text: from })),
      ),
    ),
  );
}

// The character's rating (or its team's, team-arena.js), its place this
// week in its league (arena-league.js), or that the league has not started yet,
// and the fights left today, or why
// it cannot fight now, on the Arena's picture (its place's backdrop
// in data/settlement.json): the rating on a plaque, the fights as marks.
export function statusCard(view, place = null) {
  const { texts, fights } = view;
  const art = place?.backdrop ? placeArt(place.backdrop) : null;
  const left = say(texts.fightsLeft, { left: fights.left, perDay: fights.perDay });
  const card = h(
    'section',
    { class: `card stack pvp-arena-status${art ? ' place-card place-card--art' : ''}`, 'data-guide': 'arena-status' },
    h('p', { class: 'pvp-arena-intro', text: texts.intro }),
    h(
      'div',
      { class: 'pvp-arena-plaque' },
      icon('trophy', { size: 30, className: 'pvp-arena-plaque-icon' }),
      h(
        'div',
        { class: 'pvp-arena-plaque-text' },
        h('p', { class: 'pvp-arena-rating', text: say(texts.rating, { rating: view.rating }) }),
        h('p', { class: 'pvp-arena-place', text: view.place ? say(texts.place, { place: view.place, league: leagueName(texts, view.league) }) : view.table.league ? texts.noPlace : texts.noLeague }),
      ),
    ),
    h(
      'div',
      { class: 'pvp-arena-pips' },
      h('span', { class: 'pvp-arena-pips-label', text: left }),
      h(
        'span',
        { class: 'pvp-arena-pips-row', 'aria-hidden': 'true' },
        Array.from({ length: fights.perDay }, (_, index) => h('span', { class: `pvp-arena-pip${index < fights.left ? ' pvp-arena-pip--on' : ''}` }, icon('swords', { size: 14 }))),
      ),
    ),
    fights.left === 0 && h('p', { class: 'muted', text: texts.used }),
  );
  if (art) card.style.setProperty('--place-art', `url("${art}")`);
  return card;
}

// This week's table of the character's league (or its team's), named with
// its stage of evolution and its levels over it, as a page of the Ranking: all
// of its places (at most 50), the character's own row lit. While its stage has
// too few people for a league, when that starts and how many they are (the
// server's words, leagueWaits).
export function tableCard(view) {
  const { texts, table } = view;
  const rows = table.rows;
  if (!table.league) return h('section', { class: 'card pvp-arena-waits', 'data-guide': 'arena-table' }, icon('trophy', { size: 30, className: 'pvp-arena-plaque-icon' }), h('p', { text: table.waits }));
  return h(
    'section',
    { class: 'card ranking pvp-arena-table', 'data-guide': 'arena-table' },
    leagueTitle(texts, table.league),
    h('p', { class: 'muted', text: say(texts.tableEnds, { time: timeLeft(table.endsAt - serverNow()) }) }),
    table.own ? h('p', { class: 'ranking-place', text: say(texts.ownPlace, { place: table.own.place, rating: table.own.rating }) }) : h('p', { class: 'muted', text: texts.noPlace }),
    rows.length === 0
      ? h('p', { class: 'muted', text: texts.tableEmpty })
      : h(
          'table',
          { class: 'ranking-table' },
          h(
            'thead',
            {},
            h(
              'tr',
              {},
              h('th', { scope: 'col', 'aria-label': t('Miejsce'), text: '#' }),
              h('th', { scope: 'col', text: t('Postać') }),
              h('th', { scope: 'col', text: t('Poziom') }),
              h('th', { scope: 'col', class: 'ranking-sorted', 'aria-sort': 'descending', text: t('Ocena') }),
            ),
          ),
          h(
            'tbody',
            {},
            rows.map((row) =>
              h(
                'tr',
                { class: row.own ? 'ranking-own' : undefined },
                h('td', { class: 'ranking-number', text: formatNumber(row.place) }),
                h('td', { class: 'ranking-name' }, h('span', { class: 'ranking-who' }, icon(CLASS_ICONS[row.classId] ?? 'person', { size: 14, className: 'chat-class' }), nameButton(row.name))),
                h('td', { text: formatNumber(row.level) }),
                h('td', { class: 'ranking-sorted', text: formatNumber(row.rating) }),
              ),
            ),
          ),
        ),
  );
}

// The rewards of the places in its league, at the character's level; none while
// it has no league.
export function rewardsCard(view) {
  const { texts, rewards } = view;
  if (rewards.league === null) return null;
  const places = ({ from, to }) => (to === null ? say(texts.tierRest, { from }) : to === from ? say(texts.tierOne, { from }) : say(texts.tierMany, { from, to }));
  return h(
    'section',
    { class: 'card stack pvp-arena-rewards', 'aria-labelledby': 'pvp-arena-rewards-title' },
    h('h2', { class: 'card-title', id: 'pvp-arena-rewards-title', text: say(texts.rewardsLeague, { league: leagueName(texts, rewards.league) }) }),
    h(
      'ul',
      { class: 'pvp-arena-list pvp-arena-tiers' },
      rewards.tiers.map((tier) => h('li', { class: 'pvp-arena-tier' }, h('span', { class: 'pvp-arena-tier-places', text: places(tier) }), chestContents({ ...tier, timePoints: 0, materials: [] }, places(tier)))),
    ),
  );
}

// `place`: the Arena's place of the Osada, whose backdrop (788 C) is the
// status card's picture; `at`: the page the address names (null for the
// board), `open(event, hash)` a square's page a view deeper and
// `back(hash)` „Powrót” to the board (screens/settlement.js, history.js).
export function mountPvpArena(holder, place = null, { at = null, open = () => {}, back = (hash) => location.replace(hash) } = {}) {
  let view = null;
  let failure = null;
  let gone = false;
  let timer = null;
  // The page on the screen, as the address names it (go): "fights",
  // "teams", "cards", "table", or null for the board.
  let tab = at;
  // The last defences of the newest look, and the ids of those new at any
  // look while the panel lives: the server tells each one new only once,
  // so a look again at midnight keeps them marked. Whether their fold is
  // open, kept over the redraws after a fight or a draw of other rivals.
  let defences = null;
  const unseen = new Set();
  let defencesOpen = false;
  // The fight just fought: its playback opens at once.
  let fresh = false;
  // The playback open in the sheet, stopped when the panel goes.
  let watching = null;
  // The newest answer's number, so an older one never draws over it.
  let asked = 0;
  // The Karty (card-arena.js) and the Arena drużynowa (team-arena.js), once
  // looked at; the week's table shown ("duels", "teams" or "cards"); the
  // weeks whose card and team rewards wait.
  let cardArena = null;
  let teamArena = null;
  let board = 'duels';
  let cardsDue = 0;
  let teamsDue = 0;

  // A look's answer brings the defences; an action's answer has none, and
  // those of the look stay.
  function take(answer) {
    view = answer.arena;
    cardsDue = answer.arena.cards?.due ?? 0;
    teamsDue = answer.arena.teams?.due ?? 0;
    if (answer.arena.defences) {
      defences = answer.arena.defences;
      for (const one of defences) if (one.unseen) unseen.add(one.id);
    }
  }

  async function load() {
    asked += 1;
    const mine = asked;
    try {
      const answer = await call('GET', '/api/settlement/arena');
      if (mine !== asked) return;
      take(answer);
      failure = null;
    } catch (error) {
      if (mine !== asked) return;
      // With the Arena already on the screen, it stays and the game asks
      // again in half a minute (as the Salon Gier does).
      if (view && error.status !== 403 && error.status !== 404) {
        if (gone) return;
        clearTimeout(timer);
        timer = setTimeout(load, 30000);
        return;
      }
      failure = error;
    }
    if (!gone) render();
  }

  // An action refused because the Arena changed meanwhile (a rival gone, a
  // draw or a fight in another tab, a reward taken: 409): its message shows,
  // and the Arena comes again as it is now, so the rivals offered and the
  // rewards are those stored (11.11.2026).
  const orAgain = async (action) => {
    try {
      await action();
    } catch (error) {
      if (error.status === 409) load();
      throw error;
    }
  };

  // An action's answer is the Arena after it, newer than any on its way.
  const apply = (answer) => {
    asked += 1;
    take(answer);
    if (!gone) render();
  };

  // The pages' names: the data's, in the page's language.
  const pageName = (id) => ({ fights: view.texts.tabFights, teams: view.teams?.texts.tab, cards: view.cards?.texts.tab, table: view.texts.tabTable })[id];

  // The board (#386): Walki, Drużyny and Karty where the Arena has them,
  // and the Tabela tygodnia, each a square with its scene (art/squares/),
  // two by two on a phone and four in a row where the board is wide
  // enough; a gold dot by the table's name while a reward of a week waits
  // there, of the duels, the teams or the cards, as by its tab before.
  function doors() {
    const due = view.rewards.due.length > 0 || cardsDue > 0 || teamsDue > 0;
    const doors = pagesOf(view).map((id) => ({ id, art: `arena-${id}`, name: pageName(id), hash: `${ARENA}/${id}`, dot: id === 'table' && due ? t('czeka do odebrania') : null }));
    return squareDoors(doors, { label: t('Arena'), guide: 'arena-door', open });
  }

  // A page's heading: its name, the Arena under it, and „Powrót” to the
  // board, as a game's page in the Salon Gier (casino.js). While the Arena
  // is on its way, the place's name.
  function pageHeading() {
    return h(
      'div',
      { class: 'page-heading page-heading--back' },
      h(
        'div',
        { class: 'page-heading-text' },
        h('h1', { class: 'page-title', tabindex: '-1', text: view ? pageName(tab) : t('Arena') }),
        h('p', { class: 'page-subtitle', text: view ? t('Arena') : t('Osada') }),
      ),
      h('button', { type: 'button', class: 'button button--system back-button', onClick: () => back(ARENA) }, icon('back', { size: 20 }), t('Powrót')),
    );
  }

  // The Karty's panel (card-arena.js), mounted at the first look at its page
  // or its table and kept; `part`: "play" for its page, "table" for the
  // week's card table. It tells the weeks whose card rewards wait, for the
  // dots on the table's square and switch.
  function cardsPart(part) {
    if (!cardArena) {
      cardArena = mountCardArena(h('div', { class: 'card-arena-holder' }), {
        place,
        onDue: (count) => {
          const changed = (count > 0) !== (cardsDue > 0);
          cardsDue = count;
          if (changed) queueMicrotask(() => !gone && render());
        },
      });
    }
    cardArena.show(part);
    return cardArena.holder;
  }

  // The Arena drużynowa's panel (team-arena.js), mounted and kept as the
  // Karty's: "play" for its page, "table" for the week's team table.
  function teamsPart(part) {
    if (!teamArena) {
      teamArena = mountTeamArena(h('div', { class: 'team-arena-holder' }), {
        place,
        onDue: (count) => {
          const changed = (count > 0) !== (teamsDue > 0);
          teamsDue = count;
          if (changed) queueMicrotask(() => !gone && render());
        },
      });
    }
    teamArena.show(part);
    return teamArena.holder;
  }

  // The week's tables the switch offers: the duels', then the teams' and the
  // cards' where the Arena has them.
  const boardsOf = () => ['duels', view.teams && 'teams', view.cards && 'cards'].filter(Boolean);

  // The week's table's switch (907.3): the duels' table, the teams' or the
  // cards', each with a dot while its reward waits.
  function boardSwitch() {
    const labels = {
      duels: view.cards?.texts.duels ?? view.teams?.texts.duels,
      teams: view.teams?.texts.board,
      cards: view.cards?.texts.cards,
    };
    const dots = { duels: view.rewards.due.length > 0, teams: teamsDue > 0, cards: cardsDue > 0 };
    const option = (id, label, dot) =>
      h(
        'button',
        {
          type: 'button',
          class: 'chat-tab',
          role: 'tab',
          'data-guide': `arena-board-${id}`,
          'aria-selected': String(board === id),
          onClick: () => {
            board = id;
            render();
          },
        },
        h('span', { class: 'chat-tab-name', text: label }),
        dot && h('span', { class: 'community-dot', role: 'img', 'aria-label': t('czeka do odebrania') }),
      );
    return h(
      'div',
      { class: 'chat-tabs market-tabs pvp-arena-board', role: 'tablist', 'aria-label': view.texts.tabTable },
      boardsOf().map((id) => option(id, labels[id], dots[id])),
    );
  }

  // A fight played back in a sheet (787 B) under its title and result, on
  // the Arena's sand (790 B), stopped once the sheet closes or the panel goes.
  function playInSheet(title, result, fight) {
    const playback = createArena(fight, { autoplay: 'now', board: place?.fightBoard ?? null, more: rivalStats(fight) });
    watching = playback;
    openSheet(h('h2', { class: 'sheet-title', text: title }), h('p', { class: 'pvp-arena-result', text: result }), playback.element);
    afterSheet(() => {
      playback.stop();
      if (watching === playback) watching = null;
    });
  }

  // The last fight: who with, how it went and the rating's move, folded to
  // one line; "Obejrzyj walkę" plays it back in a sheet, at once after a
  // fight just fought, else only at a tap (the author: „jakieś ciągle
  // odtwarzane poprzednie walki, których nie da się schować”).
  function lastCard() {
    const { last, texts } = view;
    if (!last) return null;
    const watch = () => playInSheet(texts.last, say(texts[last.result], { name: last.rival.name }), last.fight);
    const badge = { win: t('Wygrana'), loss: t('Przegrana'), draw: t('Remis') }[last.result];
    const card = h(
      'section',
      { class: `card pvp-arena-last pvp-arena-last--${last.result}`, 'aria-labelledby': 'pvp-arena-last-title', 'data-guide': 'arena-last' },
      h('h2', { class: 'pvp-arena-last-title', id: 'pvp-arena-last-title', text: texts.last }),
      h(
        'div',
        { class: 'pvp-arena-last-row' },
        h('span', { class: `pvp-arena-badge pvp-arena-badge--${last.result}`, text: badge }),
        h(
          'div',
          { class: 'pvp-arena-last-text' },
          h('p', { class: 'pvp-arena-last-rival' }, t('z postacią'), ' ', nameButton(last.rival.name)),
          h('p', { class: 'muted', text: withGold(say(texts.change, { before: last.before, after: last.after, change: signed(last.change) }), last, texts) }),
        ),
      ),
      h('button', { type: 'button', class: 'button button--world button--small pvp-arena-watch', onClick: watch }, icon('eye', { size: 16 }), h('span', { text: t('Obejrzyj walkę') })),
    );
    if (fresh) {
      fresh = false;
      requestAnimationFrame(watch);
    }
    return card;
  }

  // A defence in words, from the defender's side: who challenged the
  // character, how it went and the rating's move.
  const defenceLine = (one) => say(view.texts[DEFENCE_TEXTS[one.result]], { name: one.name, className: one.className, level: one.level, change: signed(one.change) });

  // A defence's playback (875; players in the chat: a replay of a defence,
  // won or not): its log fetched at the tap and played in a sheet as the
  // last fight's, from the defender's side, its character among the allies
  // at the bottom (the server turns the log, defenderFight).
  async function watchDefence(one) {
    const { defence } = await call('GET', `/api/settlement/arena/defences/${one.id}`);
    if (gone) return;
    playInSheet(say(view.texts.defenceTitle, { name: defence.name }), defenceLine(defence), defence.fight);
  }

  // A defence: its words, when it was, "Nowa" while it came after the look
  // before, and "Obejrzyj walkę" while its log is kept (not for the fights
  // from before 875).
  function defenceRow(one) {
    const { texts } = view;
    return h(
      'li',
      { class: `pvp-arena-defence pvp-arena-defence--${one.result}` },
      h(
        'div',
        { class: 'pvp-arena-defence-text' },
        h('p', {}, unseen.has(one.id) && h('span', { class: 'pvp-arena-new', text: texts.defenceNew }), defenceLine(one)),
        h('p', { class: 'muted pvp-arena-defence-time', text: dateTimeFormat.format(new Date(one.at)) }),
      ),
      one.replay &&
        h(
          'button',
          {
            type: 'button',
            class: 'button button--world button--small pvp-arena-watch',
            'aria-label': `${t('Obejrzyj walkę')}: ${one.name}`,
            onClick: (event) => withButton(event.currentTarget, () => watchDefence(one)),
          },
          icon('eye', { size: 16 }),
          h('span', { text: t('Obejrzyj walkę') }),
        ),
    );
  }

  // The character's last defences, as the server told them at the look (at
  // most defences.shown of the data, the newest first), folded under their
  // title with the count of the new ones.
  function defencesCard() {
    if (!defences) return null;
    const { texts } = view;
    const newOnes = defences.filter((one) => unseen.has(one.id)).length;
    const fold = h(
      'details',
      {
        class: 'card fold-part pvp-arena-defences',
        open: defencesOpen,
        onToggle: () => {
          defencesOpen = fold.open;
        },
      },
      h('summary', { class: 'fold-part-summary', text: newOnes > 0 ? say(texts.defencesNew, { count: newOnes }) : texts.defences }),
      defences.length === 0 ? h('p', { class: 'muted', text: texts.noDefences }) : h('ul', { class: 'pvp-arena-list' }, defences.map(defenceRow)),
    );
    return fold;
  }

  // A rival: its bust, its name (its card at a tap), class, level and
  // rating, what a win and a loss would bring, and "Walcz"; while two
  // fights or more are left today, „Walcz {count} razy” beside it (#307),
  // as the Karty's „Szybka partia” beside "Graj".
  function rivalCard(rival) {
    const { texts, fights } = view;
    const shut = fights.left === 0;
    const fight = h('button', {
      type: 'button',
      class: 'button button--world pvp-arena-fight',
      disabled: shut,
      'aria-label': `${texts.fight}: ${rival.name}`,
      onClick: (event) =>
        withButton(event.currentTarget, () =>
          orAgain(async () => {
            const answer = await call('POST', '/api/settlement/arena/fight', { rivalId: rival.id });
            fresh = true;
            apply(answer);
          }),
        ),
    }, icon('swords', { size: 18 }), h('span', { text: texts.fight }));
    return h(
      'li',
      { class: 'card pvp-arena-rival' },
      h('span', { class: 'select-portrait pvp-arena-portrait', 'aria-hidden': 'true' }, bust(rival)),
      h(
        'div',
        { class: 'pvp-arena-rival-text' },
        h('p', { class: 'pvp-arena-rival-name' }, nameButton(rival.name)),
        h('p', { class: 'pvp-arena-rival-line', text: say(texts.rival, { className: rival.className, level: rival.level, rating: rival.rating }) }),
        // What it deals (#405): its kinds of damage, each a chip in its colour.
        rival.kinds?.length > 0 && h('p', { class: 'pvp-arena-rival-kinds' }, kindsLine(t('Zadaje'), rival.kinds, rival.extra)),
        h('p', { class: 'muted pvp-arena-stake', text: say(texts.stake, { win: rival.stakes.win, loss: Math.abs(rival.stakes.loss) }) }),
      ),
      fights.left >= 2 ? h('div', { class: 'pvp-arena-actions' }, fight, seriesButton(rival)) : fight,
    );
  }

  // „Walcz {count} razy” on a rival's card (#307): the fights left today,
  // the first against that rival.
  function seriesButton(rival) {
    const label = t('Walcz {count} razy', { count: view.fights.left });
    return h('button', {
      type: 'button',
      class: 'button button--system pvp-arena-fight',
      'aria-label': `${label}: ${rival.name}`,
      text: label,
      onClick: (event) => withButton(event.currentTarget, () => fightMany(rival)),
    });
  }

  // "Losuj innych" (874; players in the chat, and the author: „losowanie
  // powinno losować z podobnych Punktami Areny ludzi spośród puli”): other
  // rivals of a similar rating instead of those offered, with the draws left
  // today; with none left, a muted line says when they come back.
  function rerollPart() {
    const { texts, rerolls } = view;
    return h(
      'div',
      { class: 'pvp-arena-reroll' },
      h(
        'button',
        {
          type: 'button',
          class: 'button button--world button--small pvp-arena-reroll-button',
          disabled: rerolls.left === 0,
          onClick: (event) =>
            withButton(event.currentTarget, () =>
              orAgain(async () => {
                apply(await call('POST', '/api/settlement/arena/reroll'));
              }),
            ),
        },
        icon('dice', { size: 16 }),
        h('span', { text: say(texts.reroll, { left: rerolls.left }) }),
      ),
      rerolls.left === 0 && h('p', { class: 'muted', text: texts.rerollsUsed }),
    );
  }

  function rivalsPart() {
    const { texts } = view;
    return h(
      'section',
      { class: 'stack pvp-arena-rivals', 'aria-labelledby': 'pvp-arena-rivals-title', 'data-guide': 'arena-rivals' },
      h('h2', { class: 'pvp-arena-heading', id: 'pvp-arena-rivals-title' }, icon('swords', { size: 18, className: 'pvp-arena-ornament' }), h('span', { text: texts.rivals }), icon('swords', { size: 18, className: 'pvp-arena-ornament' })),
      view.rivals.length > 0 && winGoldLine(view),
      view.rivals.length === 0 ? h('p', { class: 'muted', text: texts.noRivals }) : [h('ul', { class: 'pvp-arena-list stack' }, view.rivals.map(rivalCard)), kindsNote(), seriesNote(), rerollPart()],
    );
  }

  // Under the rivals, what their „Zadaje” means and what weakens each kind
  // (#405; the mechanics: combat.js, #342).
  function kindsNote() {
    if (!view.rivals.some((rival) => rival.kinds?.length > 0)) return null;
    return h('p', {
      class: 'muted pvp-arena-kinds-note',
      text: t(
        'Zadaje: rodzaj obrażeń rywala. Ciosy fizyczne osłabia Twój Pancerz, a czary Odporność na magię. Procent przy żywiole to dodatkowe obrażenia od zaklętej broni przy każdym ciosie. Osłabia je pancerz zaklęty u Zaklinaczki na ten żywioł.',
      ),
    });
  }

  // „Walcz {count} razy” (1491 B; on each rival's card since #307, a
  // player's report forwarded by the author, 13.12.2026: the rival chosen
  // was worth 23 points, and the button under the list fought four times
  // the one of the lowest level, worth 4): the fights left today one after
  // another, the first against `first`, the rival whose card it is, each
  // next against the rival the server picks of those offered after the
  // fight before, the one a fight with brings the most points on average
  // ({ pick: 'best' }, #322; before, the one worth about as many points
  // as the first); their playbacks never open by themselves, and one sheet
  // sums them up (bulk.js): each fight with its result, the rating's move
  // and „Obejrzyj walkę”, then the rating before and after them all.
  async function fightMany(first) {
    const { texts } = view;
    let current = view;
    let answer = null;
    const { done, error } = await repeated(view.fights.left, async (index) => {
      if (current.fights.left <= 0 || current.rivals.length === 0) return null;
      answer = await call('POST', '/api/settlement/arena/fight', index === 0 ? { rivalId: first.id } : { pick: 'best' });
      current = answer.arena;
      return answer.fight;
    });
    if (answer) apply(answer);
    if (error?.status === 409) load();
    if (done.length === 0) {
      if (error) throw error;
      return;
    }
    const badges = { win: t('Wygrana'), loss: t('Przegrana'), draw: t('Remis') };
    const change = done.reduce((sum, fight) => sum + fight.change, 0);
    bulkSheet({
      title: t('Walki na Arenie'),
      rows: done.map((fight, index) => ({
        badge: { text: badges[fight.result], kind: fight.result },
        title: fight.rival.name,
        sub: withGold(say(texts.change, { before: fight.before, after: fight.after, change: signed(fight.change) }), fight, texts),
        fight: fight.fight,
        board: place?.fightBoard ?? null,
        fightTitle: t('Walka {number} z {count}', { number: index + 1, count: done.length }),
        fightText: say(texts[fight.result], { name: fight.rival.name }),
        more: () => rivalStats(fight.fight),
      })),
      total: withGold(say(texts.change, { before: done[0].before, after: done.at(-1).after, change: signed(change) }), { gold: goldOf(done) }, texts),
      notes: [current.fights.left === 0 && texts.used],
      error,
    });
  }

  // Under the rivals while two fights or more are left today, a line on
  // how „Walcz {count} razy” picks the rivals (#307, #322).
  function seriesNote() {
    const { fights } = view;
    if (fights.left < 2) return null;
    return h(
      'div',
      { class: 'pvp-arena-bulk' },
      h('p', { class: 'muted pvp-arena-bulk-note', text: t('„Walcz {count} razy” przy rywalu: pierwsza walka z nim, a każda następna z rywalem, z którym masz szansę zgarnąć najwięcej punktów oceny.', { count: fights.left }) }),
    );
  }

  function fightsTab() {
    const { texts, numbers } = view;
    return [
      statusCard(view, place),
      lastCard(),
      defencesCard(),
      rivalsPart(),
      arenaHow(texts.tabFights, texts.rules, numbers),
    ];
  }

  // A reward of a frozen week waiting for "Odbierz".
  function dueCard(due) {
    const { texts } = view;
    return h(
      'section',
      { class: 'card stack pvp-arena-due', 'data-guide': 'arena-reward' },
      h('p', { text: due.league ? say(texts.dueLeague, { place: due.place, league: leagueName(texts, due.league), date: weekLabel(due.week) }) : say(texts.due, { place: due.place, date: weekLabel(due.week) }) }),
      chestContents({ gold: due.gold, timePoints: 0, materials: [], systemPoints: due.systemPoints, item: due.item }, texts.rewards),
      h('button', {
        type: 'button',
        class: 'button button--system',
        text: texts.claim,
        onClick: (event) =>
          withButton(event.currentTarget, () =>
            orAgain(async () => {
              const answer = await call('POST', '/api/settlement/arena/claim', { week: due.week });
              apply(answer);
              toast(answer.reward.text ?? texts.claimed);
            }),
          ),
      }),
    );
  }

  function tableTab() {
    const { texts, numbers } = view;
    // With the Karty or the Arena drużynowa, the switch over the table, and
    // the cards' table (card-arena.js) or the teams' (team-arena.js) under it
    // when it is chosen.
    const switched = boardsOf().length > 1;
    if (board === 'cards') return [boardSwitch(), cardsPart('table')];
    if (board === 'teams') return [boardSwitch(), teamsPart('table')];
    return [
      switched && boardSwitch(),
      ...view.rewards.due.map(dueCard),
      tableCard(view),
      rewardsCard(view),
      h('p', { class: 'muted pvp-arena-season', text: say(texts.season, { time: timeLeft(view.season.endsAt - serverNow()), share: numbers.share, start: numbers.start }) }),
      arenaHow(texts.tabTable, [...texts.tableRules, ...texts.leagueRules]),
    ];
  }

  function render() {
    clearTimeout(timer);
    // A page the Arena does not have (its Karty or its Arena drużynowa
    // switched off) leads to the board, and a table it no longer has to
    // the duels'.
    if (view && tab && !pagesOf(view).includes(tab)) {
      location.replace(ARENA);
      return;
    }
    const top = tab ? pageHeading() : null;
    if (failure) {
      holder.replaceChildren(h('div', { class: 'stack' }, top, systemPanel(failure.message)));
      return;
    }
    if (!view) {
      holder.replaceChildren(h('div', { class: 'stack' }, top, h('p', { class: 'muted', text: t('Wczytywanie Areny…') })));
      return;
    }
    if (!boardsOf().includes(board)) board = 'duels';
    const body = !tab ? doors() : tab === 'fights' ? fightsTab() : tab === 'teams' ? teamsPart('play') : tab === 'cards' ? cardsPart('play') : tableTab();
    holder.replaceChildren(h('div', { class: 'stack pvp-arena' }, top, body));
    // At midnight the fights come back, on Monday the table closes: the
    // Arena is asked again then.
    const next = Math.min(view.fights.endsAt, view.table.endsAt);
    timer = setTimeout(load, Math.max(5000, next - serverNow() + 60000));
  }

  render();
  load();
  return {
    // The page the address names now (screens/settlement.js, follow).
    go(next) {
      if (gone) return;
      tab = next ?? null;
      render();
    },
    unmount() {
      gone = true;
      clearTimeout(timer);
      watching?.stop();
      cardArena?.unmount();
      teamArena?.unmount();
    },
  };
}
