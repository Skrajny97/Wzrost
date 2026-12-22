// The Brama Wypraw's week of bosses (src/server/guild-gate.js; DECISIONS.md,
// "Brama Wypraw: tydzień bossów"; the author, 22.12.2026), in place of the
// Wyprawa Gildii's route on the same tab (guild-expedition.js) where the
// answer has a `gate`. The week as a path of seven stops, a day each, with
// its boss's picture: the beaten ones in gold with a tick, the one standing
// ringed in red, an overdue one marked, those to come dimmed, and the boss
// of the week larger at the end; a tap on a stop shows that boss under it.
// The boss's card: the boss in its land (art/lands), its bar in per cent,
// the time to midnight, "Za wygraną zgarniesz:" with what its chest may
// hold, the attacks left, and "Cios" and "Podcięcie" as at the Bestia
// (guild-strike.js), the fight played back in the arena. Then the chests
// that wait and what the last one held, the Róg zbiórki, and who attacked
// how many times. The words come with the answer (data/guilds.json,
// gate.texts). mountGuildGate(container, first) shows the answer `first` and
// gives { unmount() }.

import { createArena } from './arena.js';
import { goldArt, landArt, materialSprite, monsterSprite } from './art.js';
import { bulkSheet, repeated } from './bulk.js';
import { checkGuildTodo } from './chat-news.js';
import { fill, h, icon } from './dom.js';
import { dateTimeFormat, formatMinutes, formatNumber } from './format.js';
import { bar, chestLoot, lastDay } from './guild-loot.js';
import { attackChoice, classDayPart, rallyCard, rallyTurn, undercutsPart } from './guild-strike.js';
import { language } from './i18n.js';
import { call, serverNow } from './state.js';
import { foldPart, howItWorks, openSheet, toast, withButton } from './ui.js';

const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ''));

// Where each day's stop stands on the path, in per cent of its box.
const STOPS_X = [6, 20, 34, 48, 62, 76, 92];
const STOPS_Y = [58, 32, 58, 32, 58, 32, 60];

// A part of a boss's HP in per cent: "4,2", whole from 10 on, and never "0"
// for a hit or what is left.
const percent = (part) => {
  const value = part * 100;
  const shown = value >= 10 ? Math.round(value) : Math.max(value > 0 ? 0.1 : 0, Math.round(value * 10) / 10);
  return new Intl.NumberFormat(language() === 'en' ? 'en-GB' : 'pl-PL').format(shown);
};
// What is left of a bar, up to the next whole per cent.
const leftPercent = (boss) => Math.ceil((boss.hp / boss.maxHp) * 100);

const PRIZE_ART = {
  gold: () => goldArt(20),
  pieces: (boss) => materialSprite(boss.weekly ? 'material:legendary' : 'material:unique') ?? icon('hammer', { size: 20 }),
  item: () => icon('sword', { size: 20 }),
  goods: () => icon('leaf', { size: 20 }),
};

export function mountGuildGate(container, first) {
  let view = null;
  // The stage picked on the path, while one is; the last attack's answer
  // and the last chest opened, while the tab stays.
  let picked = null;
  let last = null;
  let opened = null;
  let gone = false;
  let turn = null;
  let clock = null;
  const body = h('div', { class: 'guild-expedition guild-gate' });
  container.append(body);

  function show(next) {
    if (gone) return;
    view = next;
    render();
  }

  const refresh = () =>
    call('GET', '/api/guild/expedition')
      .then(show)
      .catch(() => {});

  // The boss on the card: the one picked, else the one standing the
  // longest, else today's, fallen, else the next to come.
  function shown() {
    const { bosses, day } = view.gate;
    return bosses.find((boss) => boss.stage === picked) ?? bosses.find((boss) => boss.standing) ?? bosses.find((boss) => boss.stage === day + 1 && boss.state === 'fallen') ?? bosses.find((boss) => boss.state === 'ahead') ?? bosses.at(-1);
  }

  const attackText = (attack) =>
    [filled(view.texts.attackDone, { percent: percent(attack.part) }), attack.boostsText, attack.kind === 'undercut' && view.strike?.texts.undercut.undercutDone, attack.fell && (attack.last ? view.texts.fellLast : view.texts.fell)]
      .filter(Boolean)
      .join(' ');

  // The answer of the last of a tap's attacks on the boss of `stage`: the
  // card stays on that boss.
  function attacked(answer, stage) {
    checkGuildTodo({ now: true });
    last = answer.attack;
    opened = null;
    picked = stage;
    show(answer);
  }

  async function attack(stage, kind) {
    const answer = await call('POST', '/api/guild/expedition/attack', { kind, stage });
    attacked(answer, stage);
    const { texts } = answer;
    if (answer.attack.fight) {
      const arena = createArena(answer.attack.fight, { autoplay: 'now' });
      const dialog = openSheet(h('h2', { class: 'sheet-title', text: texts.fightTitle }), h('p', { class: 'sheet-text', text: attackText(answer.attack) }), arena.element);
      dialog.addEventListener('close', () => arena.stop(), { once: true });
    }
    const said = [answer.attack.fell && (answer.attack.last ? texts.fellLast : texts.fell), ...(answer.cards ?? []).map((card) => card.text)].filter(Boolean);
    if (said.length > 0) toast(said.join(' '));
  }

  // All the attacks left today, one after another until the boss falls
  // (1491 B; bulk.js).
  async function attackMany(stage, kind) {
    let answer = null;
    const cards = [];
    const { done, error } = await repeated(
      view.attacks.left,
      async () => {
        answer = await call('POST', '/api/guild/expedition/attack', { kind, stage });
        cards.push(...(answer.cards ?? []).map((one) => one.text));
        return answer.attack;
      },
      (one) => !one.fell,
    );
    if (answer) attacked(answer, stage);
    if (done.length === 0) {
      if (error) throw error;
      return;
    }
    const { texts } = view;
    bulkSheet({
      title: texts.bulkTitle,
      rows: done.map((one) => ({ text: attackText(one), fight: one.fight, fightTitle: texts.fightTitle, fightText: attackText(one) })),
      total: filled(texts.bulkTotal, { percent: percent(done.reduce((sum, one) => sum + one.part, 0)) }),
      notes: cards,
      error,
    });
  }

  async function claim(chest) {
    const answer = await call('POST', '/api/guild/expedition/claim', { week: chest.week, stage: chest.stage });
    checkGuildTodo({ now: true });
    const { chest: held, character } = answer;
    opened = { ...held, item: held.item && character.bag.find((one) => one.id === held.item.id) };
    show(answer);
  }

  // The path of the week: a stop a day, each a button.
  function pathPart() {
    const { gate, texts } = view;
    const on = shown().stage;
    return h(
      'div',
      { class: 'gate-path' },
      h('div', { class: 'gate-path-line', 'aria-hidden': 'true' }, gate.bosses.slice(1).map((_, index) => pathStep(index, gate.bosses[index].state === 'fallen'))),
      h(
        'ol',
        { class: 'gate-stops', 'aria-label': texts.path },
        gate.bosses.map((boss, index) =>
          h(
            'li',
            { class: `gate-stop gate-stop--${boss.state}${boss.weekly ? ' gate-stop--weekly' : ''}${boss.stage === on ? ' gate-stop--picked' : ''}`, vars: { '--x': `${STOPS_X[index]}%`, '--y': `${STOPS_Y[index]}%` } },
            h(
              'button',
              {
                type: 'button',
                class: 'gate-stop-button',
                'aria-pressed': String(boss.stage === on),
                'aria-label': filled(texts.stop, { day: boss.weekly ? texts.bossWeek : texts.dayNames[index], name: boss.name, state: texts.states[boss.state] }),
                onClick: () => {
                  picked = boss.stage;
                  last = null;
                  render();
                },
              },
              h('span', { class: 'gate-stop-art', 'aria-hidden': 'true' }, monsterSprite(boss.monsterId)),
              boss.chest
                ? h('span', { class: 'gate-stop-mark gate-stop-mark--chest', 'aria-hidden': 'true' }, icon('gift', { size: 14 }))
                : boss.state === 'fallen'
                  ? h('span', { class: 'gate-stop-mark', 'aria-hidden': 'true' }, icon('check', { size: 12 }))
                  : boss.weekly && boss.state !== 'today' && h('span', { class: 'gate-stop-mark gate-stop-mark--lock', 'aria-hidden': 'true' }, icon('lock', { size: 12 })),
            ),
            h('span', { class: 'gate-stop-day', 'aria-hidden': 'true', text: texts.dayShort[index] }),
          ),
        ),
      ),
    );
  }

  // The way from one stop to the next, in the box's per cent: a line of its
  // own, gold once the boss it starts from fell.
  function pathStep(index, walked) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    for (const [key, value] of Object.entries({ class: `gate-step${walked ? ' gate-step--walked' : ''}`, viewBox: '0 0 100 100', preserveAspectRatio: 'none', focusable: 'false' })) svg.setAttribute(key, value);
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    for (const [key, value] of Object.entries({ x1: STOPS_X[index], y1: STOPS_Y[index], x2: STOPS_X[index + 1], y2: STOPS_Y[index + 1], 'vector-effect': 'non-scaling-stroke' })) line.setAttribute(key, value);
    svg.append(line);
    return svg;
  }

  const leadText = () => {
    const { gate, texts } = view;
    const week = gate.bosses.at(-1);
    return week.state === 'fallen' ? texts.leadDone : week.state === 'today' ? texts.leadLast : week.state === 'shut' ? texts.leadShut : texts.lead;
  };

  function weekCard() {
    const { texts, strike } = view;
    return h(
      'section',
      { class: 'card guild-expedition-card', 'aria-labelledby': 'guild-gate-title', 'data-guide': 'guild-gate-path' },
      h('h2', { class: 'card-title expedition-title', id: 'guild-gate-title' }, icon('tent', { size: 22 }), texts.path),
      pathPart(),
      howItWorks(leadText(), [
        ...texts.how,
        // What the Bestia's tab says too, folded on its own.
        strike && h('details', { class: 'how-more' }, h('summary', { class: 'how-toggle', text: texts.howStrikes }), strike.texts.how.map((line) => h('p', { class: 'muted', text: line }))),
      ].filter(Boolean)),
    );
  }

  // "Do północy: 5 h 12 min", on its own while the tab stays; at midnight
  // the tab asks for the day anew.
  function midnightPart() {
    const { gate, texts } = view;
    const words = () => filled(texts.midnight, { time: formatMinutes(Math.max(1, Math.ceil((gate.midnight - serverNow()) / 60000))) });
    const text = h('span', { text: words() });
    clearInterval(clock);
    clock = setInterval(() => {
      if (serverNow() >= gate.midnight) {
        clearInterval(clock);
        picked = null;
        last = null;
        refresh();
      } else text.textContent = words();
    }, 15000);
    return h('p', { class: 'gate-midnight' }, icon('hourglass', { size: 14 }), text);
  }

  // The boss in its land, with its name over the ground.
  function scenePart(boss) {
    const { texts } = view;
    const day = texts.dayNames[boss.stage - 1];
    const title = boss.weekly ? texts.bossWeek : filled(boss.state === 'late' ? texts.bossLate : texts.bossDay, { day: day.toLowerCase() });
    const land = landArt(boss.land);
    return h(
      'div',
      { class: `gate-scene gate-scene--${boss.state}${boss.weekly ? ' gate-scene--weekly' : ''}`, vars: { '--scene': land ? `url("${land}")` : 'none' } },
      h('span', { class: 'gate-scene-art', 'aria-hidden': 'true' }, monsterSprite(boss.monsterId)),
      boss.state === 'fallen' && h('span', { class: 'gate-scene-stamp' }, icon('check', { size: 16 }), texts.states.fallen),
      boss.standing && midnightPart(),
      h('div', { class: 'gate-scene-who' }, h('p', { class: 'gate-scene-title', text: title }), h('h3', { class: 'gate-scene-name', id: 'guild-gate-boss', text: boss.name })),
    );
  }

  function prizePart(boss) {
    return h(
      'div',
      { class: 'gate-prize' },
      h('p', { class: 'gate-prize-title', text: view.texts.win }),
      h(
        'ul',
        { class: 'gate-prize-list' },
        boss.prize.map((one) => h('li', { class: `gate-prize-part gate-prize-part--${one.kind}`, vars: { '--rarity': one.color ?? 'var(--text)' } }, h('span', { class: 'gate-prize-art', 'aria-hidden': 'true' }, PRIZE_ART[one.kind](boss)), h('span', { text: one.text }))),
      ),
    );
  }

  // When a boss that is not there comes, or why it does not.
  function waitText(boss) {
    const { texts, gate } = view;
    if (boss.state === 'lost') return texts.gone;
    if (boss.state === 'shut') return texts.shut;
    if (boss.weekly) return gate.day === 6 ? texts.comesLast : texts.comesWeek;
    return filled(texts.comes, { day: texts.dayOn[boss.stage - 1] });
  }

  // Under a fallen boss: when it fell and by whose hit, and, when none
  // stands, who comes next.
  function fallenPart(boss) {
    const { texts, gate } = view;
    const next = gate.bosses.some((one) => one.standing) ? null : gate.bosses.find((one) => one.state === 'ahead');
    return [
      h('p', { class: 'gate-fallen', text: [boss.fallenAt && filled(texts.beaten, { at: dateTimeFormat.format(new Date(boss.fallenAt)) }), boss.fallenBy && filled(texts.lastBlow, { name: boss.fallenBy })].filter(Boolean).join(' ') }),
      next && h('p', { class: 'muted', text: filled(next.weekly ? texts.nextWeek : texts.next, { name: next.name }) }),
    ];
  }

  function bossCard() {
    const boss = shown();
    const { attacks, texts, strike } = view;
    const own = strike && boss.undercuts ? { ...strike, undercuts: boss.undercuts } : strike;
    const disabled = attacks.left === 0;
    return h(
      'section',
      { class: `card guild-expedition-card gate-boss${boss.weekly ? ' gate-boss--weekly' : ''}`, 'aria-labelledby': 'guild-gate-boss' },
      h(
        'div',
        { class: 'gate-boss-look' },
        scenePart(boss),
        boss.standing && [bar({ label: 'HP', value: boss.hp, max: boss.maxHp, text: `${leftPercent(boss)}%`, kind: 'hp', className: 'guild-beast-hp', name: `${boss.name}: HP` }), prizePart(boss)],
      ),
      h(
        'div',
        { class: 'gate-boss-body' },
        boss.standing
          ? [
              own && classDayPart(own),
              own?.undercuts.waiting.length > 0 && undercutsPart(own),
              h('p', { class: 'guild-beast-attacks', text: [filled(texts.attacksLeft, { left: attacks.left, perDay: attacks.perDay }), disabled && texts.newAttacks].filter(Boolean).join('. ') }),
              own && attackChoice(own, { disabled, onAttack: (kind) => attack(boss.stage, kind), bulk: { left: attacks.left, onAttack: (kind) => attackMany(boss.stage, kind) } }),
            ]
          : boss.state === 'fallen'
            ? fallenPart(boss)
            : h('p', { class: 'muted', text: waitText(boss) }),
        last && last.stage === boss.stage && lastPart(),
      ),
    );
  }

  function lastPart() {
    return h(
      'div',
      { class: 'guild-beast-last' },
      h('p', { text: attackText(last) }),
      last.log.length > 0 && h('details', { class: 'guild-beast-log' }, h('summary', { class: 'how-toggle', text: view.texts.log }), h('ol', {}, last.log.map((line) => h('li', { text: line })))),
    );
  }

  // The chest opened last, and those that wait.
  function chestsCard() {
    const { chests, texts } = view;
    if (chests.length === 0 && !opened) return null;
    return h(
      'section',
      { class: 'card guild-expedition-card gate-chests', 'aria-labelledby': 'guild-gate-chests' },
      h('h2', { class: 'card-title', id: 'guild-gate-chests', text: opened && chests.length === 0 ? texts.openedTitle : texts.chestTitle }),
      opened &&
        h(
          'div',
          { class: `gate-opened${opened.weekly ? ' gate-opened--weekly' : ''}`, role: 'status' },
          opened.title && h('p', { class: 'gate-opened-title', text: opened.title }),
          h('p', { class: 'gate-opened-gold' }, goldArt(20), filled(texts.winGold, { gold: formatNumber(opened.gold) })),
          opened.item && h('p', { class: 'gate-opened-item', vars: { '--rarity': opened.item.color }, text: opened.item.name }),
          chestLoot(opened, texts.notInBag),
        ),
      chests.length > 0 &&
        h(
          'ul',
          { class: 'expedition-chests' },
          chests.map((chest) =>
            h(
              'li',
              { class: `expedition-chest${chest.weekly ? ' gate-chest--weekly' : ''}` },
              h('span', { class: 'expedition-chest-art', 'aria-hidden': 'true' }, monsterSprite(chest.monsterId)),
              h(
                'div',
                { class: 'expedition-chest-body' },
                h('p', { class: 'expedition-chest-name', text: chest.title ?? chest.name }),
                chest.full === false && h('p', { class: 'expedition-note gate-chest-half', text: texts.chestHalf }),
                h('p', { class: 'muted expedition-note', text: filled(texts.chestUntil, { until: lastDay(chest.until) }) }),
              ),
              h('button', { type: 'button', class: 'button button--system button--small', text: texts.claim, onClick: (event) => withButton(event.currentTarget, () => claim(chest)) }),
            ),
          ),
        ),
    );
  }

  function contributionCard() {
    const { contribution, texts } = view;
    const card = (...children) => h('section', { class: 'card guild-expedition-card', 'aria-label': texts.contribution }, children);
    if (contribution.length === 0) return card(h('h2', { class: 'card-title', text: texts.contribution }), h('p', { class: 'muted', text: texts.noHits }));
    return card(
      foldPart(
        { key: 'guild-gate-contribution', title: texts.contribution, card: true, line: filled(texts.contributionLine, { count: formatNumber(contribution.length) }), open: false },
        h(
          'ol',
          { class: 'guild-ranking' },
          contribution.map((one) =>
            h(
              'li',
              { class: `guild-row${one.own ? ' guild-row--own' : ''}` },
              h('span', { class: 'guild-row-name', text: one.name }),
              h('span', { class: 'guild-row-value', text: filled(texts.contributionRow, { attacks: one.attacks, percent: percent(one.share) }) }),
            ),
          ),
        ),
      ),
    );
  }

  // The Róg zbiórki (1199 A); the tab asks anew when the rally starts or
  // ends, so its bonus shows as it is.
  function rallyPart() {
    clearTimeout(turn);
    turn = null;
    const rally = view.strike?.rally;
    if (!rally) return null;
    const wait = rallyTurn(rally);
    if (wait !== null && wait < 2 ** 31) turn = setTimeout(refresh, wait);
    return rallyCard(rally, { onChange: (next) => show({ ...view, strike: { ...view.strike, rally: next } }) });
  }

  function render() {
    const { texts, gate } = view;
    clearInterval(clock);
    if (gate.bosses.length === 0) {
      fill(
        body,
        h(
          'section',
          { class: 'card guild-expedition-card', 'aria-labelledby': 'guild-gate-title' },
          h('h2', { class: 'card-title expedition-title', id: 'guild-gate-title' }, icon('tent', { size: 22 }), texts.title),
          h('p', { class: 'muted', text: texts.noGuild }),
          howItWorks(texts.lead, texts.how),
        ),
        chestsCard(),
      );
      return;
    }
    fill(body, weekCard(), chestsCard(), bossCard(), rallyPart(), contributionCard());
  }

  show(first);

  return {
    unmount() {
      gone = true;
      clearTimeout(turn);
      clearInterval(clock);
      body.remove();
    },
  };
}
