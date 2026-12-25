// The Arena drużynowa (#233; the author, 10.12.2026: „Wprowadźmy też nowy
// moduł Areny, … moduł Areny drużynowej, w której gracz walczy z innymi
// graczami wraz z posiadanymj towarzyszami. To da więcej sensu istnienia
// modułowi towarzyszy.”; src/server/team-arena.js): the Arena's page
// "Drużyny" and its table on the switch of the week's table (pvp-arena.js),
// in the shape of the duels'. The page: the team's rating, its place this
// week and the fights left today on the Arena's picture (pvp-arena.js
// statusCard); the team, the character's face and those of the companions
// who go on explorations with it, or what it needs to fight; the last
// fight, played back in a sheet at "Obejrzyj walkę"; the last defences,
// folded, each with its playback; the three rival teams, each with its
// character's bust, its companions' faces and names, what a win or a loss
// would bring and "Walcz", with „Walcz {count} razy” beside it while two
// fights or more are left today (#307); "Losuj innych". The
// table: the rewards waiting for "Odbierz", the week's team table of the
// character's league, the rewards of the places in it and the season. The
// rules wait under "Jak to działa?". The words are the data's
// (data/settlement.json, arena.teams.texts), in the page's language; the
// panel's own few go through t().
//
// The Arena's panel mounts this one at the first look at its page or its
// table and keeps it while it lives, as the Karty's (card-arena.js).

import { createArena } from './arena.js';
import { leagueName } from './arena-league.js';
import { companionFace, formShown, portraitFace } from './art.js';
import { bulkSheet, repeated } from './bulk.js';
import { h, icon } from './dom.js';
import { dateTimeFormat, formatNumber } from './format.js';
import { chestContents } from './guild-trials.js';
import { t } from './i18n.js';
import { goldOf, nameButton, rewardsCard, say, signed, statusCard, tableCard, timeLeft, weekLabel, weakerThere, winGoldLine, withGold } from './pvp-arena.js';
import { call, serverNow } from './state.js';
import { afterSheet, howItWorks, openSheet, systemPanel, toast, withButton } from './ui.js';
import { bust } from './screens/select.js';

const BASE = '/api/settlement/arena/teams';

// The words of a defence by its result, from the defender's side.
const DEFENCE_TEXTS = { win: 'defenceWin', loss: 'defenceLoss', draw: 'defenceDraw' };

// Faces in round icons (art.js faceImage): the character's portrait in the
// look it wears, a companion's own bust (its form's, #371); a figure's icon
// while one has none.
const characterFace = (character) =>
  portraitFace(character.classId, character.appearance, { skin: character.skin, evolution: formShown(character), outfit: character.outfit }) ?? icon('person', { size: 20 });
const mateFace = (companion) => companionFace(companion.classId, companion.appearance, companion.form) ?? icon('person', { size: 20 });

// A team's companions in words: each one's name and class, after the label
// that fits their number and, in Polish, whether they are all women:
// „Towarzysz:”, „Towarzyszka:”, „Towarzysze:”, „Towarzyszki:”; a rival on
// this week's table that has none now fights alone (rivalAlone).
const matesLine = (companions) => companions.map((one) => `${one.name} (${one.className})`).join(', ');
const matesKey = (companions) => {
  if (companions.length === 0) return 'rivalAlone';
  const women = companions.every((one) => one.appearance === 'female');
  if (companions.length === 1) return women ? 'rivalMateFemale' : 'rivalMate';
  return women ? 'rivalTeamFemale' : 'rivalTeam';
};

// `place`: the Arena's place of the Osada, whose backdrop is the status
// card's picture; `onDue(count)`: told the weeks whose team rewards wait,
// for the dots on the Arena's table square and switch.
export function mountTeamArena(holder, { place = null, onDue = () => {} } = {}) {
  let view = null;
  let failure = null;
  let gone = false;
  let timer = null;
  let part = 'play';
  let due = null;
  // The last defences of the newest look, the ids of those new at any look
  // while the panel lives, and whether their fold is open, as the duels'.
  let defences = null;
  const unseen = new Set();
  let defencesOpen = false;
  // The fight just fought: its playback opens at once.
  let fresh = false;
  // The playback open in the sheet, stopped when the panel goes.
  let watching = null;
  // The newest answer's number, so an older one never draws over it.
  let asked = 0;

  // A look's answer brings the defences; an action's answer has none, and
  // those of the look stay.
  function take(answer) {
    view = answer.arena;
    if (view.defences) {
      defences = view.defences;
      for (const one of defences) if (one.unseen) unseen.add(one.id);
    }
  }

  async function load() {
    asked += 1;
    const mine = asked;
    try {
      const answer = await call('GET', BASE);
      if (mine !== asked) return;
      take(answer);
      failure = null;
    } catch (error) {
      if (mine !== asked) return;
      // With the Arena drużynowa already on the screen, it stays and the
      // game asks again in half a minute, as the duels'.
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

  // An action refused because the Arena drużynowa changed meanwhile (a
  // rival gone, a draw or a fight in another tab, a reward taken: 409): its
  // message shows, and the panel comes again as it is now.
  const orAgain = async (action) => {
    try {
      await action();
    } catch (error) {
      if (error.status === 409) load();
      throw error;
    }
  };

  // An action's answer is the Arena drużynowa after it, newer than any on
  // its way.
  const apply = (answer) => {
    asked += 1;
    take(answer);
    if (!gone) render();
  };

  // Whether the character has a team to fight with: a companion at least.
  const ready = () => view.team.companions.length > 0;

  // A fight played back in a sheet under its title and result, on the
  // Arena's sand, stopped once the sheet closes or the panel goes.
  function playInSheet(title, result, fight) {
    const playback = createArena(fight, { autoplay: 'now', board: place?.fightBoard ?? null });
    watching = playback;
    openSheet(h('h2', { class: 'sheet-title', text: title }), h('p', { class: 'pvp-arena-result', text: result }), playback.element);
    afterSheet(() => {
      playback.stop();
      if (watching === playback) watching = null;
    });
  }

  // The team: the character and the companions who fight beside it, each
  // with its face, name, class and level; under them, how the team is made,
  // or what it needs while the character has no companion to fight with.
  function teamCard() {
    const { texts, team } = view;
    const { character } = team;
    const member = (face, name, className) =>
      h(
        'li',
        { class: 'team-arena-member' },
        h('span', { class: 'team-arena-face', 'aria-hidden': 'true' }, face),
        h('span', { class: 'team-arena-member-name', text: name }),
        h('span', { class: 'muted team-arena-member-line', text: className }),
        h('span', { class: 'muted team-arena-member-line', text: t('poz. {level}', { level: formatNumber(character.level) }) }),
      );
    return h(
      'section',
      { class: 'card stack team-arena-team', 'aria-labelledby': 'team-arena-team-title', 'data-guide': 'team-arena-team' },
      h('h2', { class: 'card-title', id: 'team-arena-team-title', text: texts.team }),
      h(
        'ul',
        { class: 'team-arena-members' },
        member(characterFace(character), character.name, character.className),
        team.companions.map((one) => member(mateFace(one), one.name, one.className)),
      ),
      ready() ? h('p', { class: 'muted', text: texts.teamNote }) : h('p', { class: 'team-arena-alone', text: texts.noTeam }),
    );
  }

  // The last fight: which team it was with, how it went and the rating's
  // move, folded to one line; "Obejrzyj walkę" plays it back in a sheet, at
  // once after a fight just fought, else only at a tap.
  function lastCard() {
    const { last, texts } = view;
    if (!last) return null;
    const watch = () => playInSheet(texts.last, say(texts[last.result], { name: last.rival.name }), last.fight);
    const badge = { win: t('Wygrana'), loss: t('Przegrana'), draw: t('Remis') }[last.result];
    const card = h(
      'section',
      { class: `card pvp-arena-last pvp-arena-last--${last.result}`, 'aria-labelledby': 'team-arena-last-title' },
      h('h2', { class: 'pvp-arena-last-title', id: 'team-arena-last-title', text: texts.last }),
      h(
        'div',
        { class: 'pvp-arena-last-row' },
        h('span', { class: `pvp-arena-badge pvp-arena-badge--${last.result}`, text: badge }),
        h(
          'div',
          { class: 'pvp-arena-last-text' },
          h('p', { class: 'pvp-arena-last-rival' }, t('z drużyną postaci'), ' ', nameButton(last.rival.name)),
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

  // A defence in words, from the defender's side.
  const defenceLine = (one) => say(view.texts[DEFENCE_TEXTS[one.result]], { name: one.name, className: one.className, level: one.level, change: signed(one.change) });

  // A defence's playback: its log fetched at the tap and played in a sheet,
  // from the defender's side (the server turns the log, defenderFight).
  async function watchDefence(one) {
    const { defence } = await call('GET', `${BASE}/defences/${one.id}`);
    if (gone) return;
    playInSheet(say(view.texts.defenceTitle, { name: defence.name }), defenceLine(defence), defence.fight);
  }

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

  // The team's last defences, folded under their title with the count of
  // the new ones.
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

  // A rival team: its character's bust, name (its card at a tap), class,
  // level and team rating, its companions' faces, names and classes, what
  // a win and a loss would bring, and "Walcz"; while two fights or more are
  // left today, „Walcz {count} razy” beside it (#307), as the duels'.
  function rivalCard(rival) {
    const { texts, fights } = view;
    const shut = fights.left === 0 || !ready();
    const fight = h(
      'button',
      {
        type: 'button',
        class: 'button button--world pvp-arena-fight',
        disabled: shut,
        'aria-label': `${texts.fight}: ${rival.name}`,
        onClick: (event) =>
          withButton(event.currentTarget, () =>
            orAgain(async () => {
              const answer = await call('POST', `${BASE}/fight`, { rivalId: rival.id });
              fresh = true;
              apply(answer);
            }),
          ),
      },
      icon('swords', { size: 18 }),
      h('span', { text: texts.fight }),
    );
    return h(
      'li',
      { class: 'card pvp-arena-rival team-arena-rival' },
      h('span', { class: 'select-portrait pvp-arena-portrait', 'aria-hidden': 'true' }, bust(rival)),
      h(
        'div',
        { class: 'pvp-arena-rival-text' },
        h('p', { class: 'pvp-arena-rival-name' }, nameButton(rival.name)),
        h('p', { class: 'pvp-arena-rival-line', text: say(texts.rival, { className: rival.className, level: rival.level, rating: rival.rating }) }),
        h(
          'div',
          { class: 'team-arena-mates' },
          h(
            'span',
            { class: 'team-arena-mates-faces', 'aria-hidden': 'true' },
            rival.companions.map((one) => h('span', { class: 'team-arena-face team-arena-face--small' }, mateFace(one))),
          ),
          h('span', { class: 'team-arena-mates-names', text: say(texts[matesKey(rival.companions)], { names: matesLine(rival.companions) }) }),
        ),
        h('p', { class: 'muted pvp-arena-stake', text: say(texts.stake, { win: rival.stakes.win, loss: Math.abs(rival.stakes.loss) }) }),
      ),
      fights.left >= 2 && ready() ? h('div', { class: 'pvp-arena-actions' }, fight, seriesButton(rival)) : fight,
    );
  }

  // „Walcz {count} razy” on a rival team's card (#307): the fights left
  // today, the first against that team.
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

  // "Losuj innych": other teams of a similar rating instead of those
  // offered, with the draws left today.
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
          disabled: rerolls.left === 0 || !ready(),
          onClick: (event) =>
            withButton(event.currentTarget, () =>
              orAgain(async () => {
                apply(await call('POST', `${BASE}/reroll`));
              }),
            ),
        },
        icon('dice', { size: 16 }),
        h('span', { text: say(texts.reroll, { left: rerolls.left }) }),
      ),
      rerolls.left === 0 && h('p', { class: 'muted', text: texts.rerollsUsed }),
    );
  }

  // „Walcz {count} razy”: the fights left today one after another, the
  // first against `first`, the team whose card it is (#307), each next
  // against the team the server picks of those offered after the fight
  // before, the one a fight with brings the most points on average
  // ({ pick: 'best' }, #322), summed up in one sheet (bulk.js), as the
  // duels'.
  async function fightMany(first) {
    const { texts } = view;
    let current = view;
    let answer = null;
    const { done, error } = await repeated(view.fights.left, async (index) => {
      if (current.fights.left <= 0 || current.rivals.length === 0) return null;
      answer = await call('POST', `${BASE}/fight`, index === 0 ? { rivalId: first.id } : { pick: 'best' });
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
      title: t('Walki drużyn na Arenie'),
      rows: done.map((fight, index) => ({
        badge: { text: badges[fight.result], kind: fight.result },
        title: fight.rival.name,
        sub: withGold(say(texts.change, { before: fight.before, after: fight.after, change: signed(fight.change) }), fight, texts),
        fight: fight.fight,
        board: place?.fightBoard ?? null,
        fightTitle: t('Walka {number} z {count}', { number: index + 1, count: done.length }),
        fightText: say(texts[fight.result], { name: fight.rival.name }),
      })),
      total: withGold(say(texts.change, { before: done[0].before, after: done.at(-1).after, change: signed(change) }), { gold: goldOf(done) }, texts),
      notes: [current.fights.left === 0 && texts.used],
      error,
    });
  }

  // Under the rival teams while two fights or more are left today and the
  // character has a team, a line on how „Walcz {count} razy” picks them
  // (#307, #322).
  function seriesNote() {
    const { fights } = view;
    if (fights.left < 2 || !ready()) return null;
    return h(
      'div',
      { class: 'pvp-arena-bulk' },
      h('p', { class: 'muted pvp-arena-bulk-note', text: t('„Walcz {count} razy” przy drużynie: pierwsza walka z nią, a każda następna z drużyną, z którą masz szansę zgarnąć najwięcej punktów oceny.', { count: fights.left }) }),
    );
  }

  function rivalsPart() {
    const { texts } = view;
    return h(
      'section',
      { class: 'stack pvp-arena-rivals', 'aria-labelledby': 'team-arena-rivals-title' },
      h('h2', { class: 'pvp-arena-heading', id: 'team-arena-rivals-title' }, icon('swords', { size: 18, className: 'pvp-arena-ornament' }), h('span', { text: texts.rivals }), icon('swords', { size: 18, className: 'pvp-arena-ornament' })),
      view.rivals.length > 0 && winGoldLine(view),
      view.rivals.length === 0 ? h('p', { class: 'muted', text: texts.noRivals }) : [h('ul', { class: 'pvp-arena-list stack' }, view.rivals.map(rivalCard)), seriesNote(), rerollPart()],
    );
  }

  function playPart() {
    const { texts, numbers } = view;
    return [
      statusCard(view, place),
      teamCard(),
      lastCard(),
      defencesCard(),
      rivalsPart(),
      howItWorks(null, [
        say(texts.rules, { perDay: numbers.perDay, most: numbers.most, weaker: weakerThere(view), summonLess: numbers.summonLess, moves: numbers.moves }),
        say(texts.rerollRule, { rerolls: numbers.rerolls }),
        say(texts.goldRule, { minutes: numbers.winMinutes }),
        say(texts.ratingRules, { start: numbers.start, share: numbers.share }),
      ]),
    ];
  }

  // A reward of a frozen week waiting for "Odbierz".
  function dueCard(reward) {
    const { texts } = view;
    return h(
      'section',
      { class: 'card stack pvp-arena-due' },
      h('p', { text: reward.league ? say(texts.dueLeague, { place: reward.place, league: leagueName(texts, reward.league), date: weekLabel(reward.week) }) : say(texts.due, { place: reward.place, date: weekLabel(reward.week) }) }),
      chestContents({ gold: reward.gold, timePoints: 0, materials: [], systemPoints: reward.systemPoints, item: reward.item }, texts.rewards),
      h('button', {
        type: 'button',
        class: 'button button--system',
        text: texts.claim,
        onClick: (event) =>
          withButton(event.currentTarget, () =>
            orAgain(async () => {
              const answer = await call('POST', `${BASE}/claim`, { week: reward.week });
              apply(answer);
              toast(answer.reward.text ?? texts.claimed);
            }),
          ),
      }),
    );
  }

  // The week's team table: the rewards waiting, the table, the rewards of
  // the places (half of the duels') and the season.
  function tablePart() {
    const { texts, numbers } = view;
    const rewards = rewardsCard(view);
    rewards.append(h('p', { class: 'muted', text: texts.rewardsNote }));
    return [
      ...view.rewards.due.map(dueCard),
      tableCard(view),
      rewards,
      h('p', { class: 'muted pvp-arena-season', text: say(texts.season, { time: timeLeft(view.season.endsAt - serverNow()), share: numbers.share, start: numbers.start }) }),
      howItWorks(null, [texts.tableRules, ...texts.leagueRules]),
    ];
  }

  function render() {
    clearTimeout(timer);
    if (failure) {
      holder.replaceChildren(systemPanel(failure.message));
      return;
    }
    if (!view) {
      holder.replaceChildren(h('p', { class: 'muted', text: t('Wczytywanie Areny…') }));
      return;
    }
    holder.replaceChildren(h('div', { class: 'stack team-arena' }, part === 'table' ? tablePart() : playPart()));
    // The weeks whose rewards wait, for the dots on the Arena's table square
    // and switch.
    if (view.rewards.due.length !== due) {
      due = view.rewards.due.length;
      onDue(due);
    }
    // At midnight the fights come back, on Monday the table closes: the
    // Arena drużynowa is asked again then.
    const next = Math.min(view.fights.endsAt, view.table.endsAt);
    timer = setTimeout(load, Math.max(5000, next - serverNow() + 60000));
  }

  render();
  load();
  return {
    holder,
    // Which part to show: the page "Drużyny" ("play") or the week's team
    // table ("table").
    show(next) {
      if (next === part) return;
      part = next;
      if (!gone) render();
    },
    refresh: () => {
      if (!gone) render();
    },
    unmount() {
      gone = true;
      clearTimeout(timer);
      watching?.stop();
    },
  };
}
