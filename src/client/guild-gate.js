// The Brama Wypraw's week of bosses (src/server/guild-gate.js; DECISIONS.md,
// "Brama Wypraw: tydzień bossów"), in place of the Wyprawa Gildii's route on
// the same tab (guild-expedition.js) where the answer has a `gate`. One
// screen of tiles without scrolling, as the Walka's or the Salon Gier's
// squares (the author, 22.12.2026: „powinna być bardziej skondensowane
// wszystko, dążymy do kafelkowości jak wszędzie a nie scrollowania”):
//   - the week: a square a day with its boss in its land and the Nemezis,
//     twice as large; its frame and mark say at once whether the boss was
//     beaten, stands, is overdue or has not come, and a gift that its chest
//     waits, which a tap on the square opens;
//   - the boss of the square tapped (else the one standing the longest):
//     its picture, bar and midnight, what its chest may hold as icons with
//     numbers (their words in a tap), the attacks left, "Cios" and
//     "Podcięcie";
//   - small tiles that open sheets: all the attacks at once, the Róg
//     zbiórki, who attacked this week, the rules, and last week's chests
//     while any waits.
// The words come with the answer (data/guilds.json, gate.texts).
// mountGuildGate(container, first) shows the answer `first` and gives
// { unmount() }.

import { createArena } from './arena.js';
import { beastStrikeArt, beastUndercutArt, encyclopediaArt, goldArt, herbSprite, heroArt, itemSprite, landArt, materialSprite, monsterSprite, rallyHornArt } from './art.js';
import { bulkSheet, repeated } from './bulk.js';
import { checkGuildTodo } from './chat-news.js';
import { fill, h, icon } from './dom.js';
import { dateTimeFormat, formatMinutes, formatNumber } from './format.js';
import { bar, chestLoot, lastDay } from './guild-loot.js';
import { rallyCard, rallyTurn } from './guild-strike.js';
import { language } from './i18n.js';
import { call, serverNow } from './state.js';
import { closeSheet, howItWorks, openSheet, toast, withButton } from './ui.js';

const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ''));

// A part of a boss's HP in per cent: "4,2", whole from 10 on, and never "0"
// for a hit or what is left.
const percent = (part) => {
  const value = part * 100;
  const shown = value >= 10 ? Math.round(value) : Math.max(value > 0 ? 0.1 : 0, Math.round(value * 10) / 10);
  return new Intl.NumberFormat(language() === 'en' ? 'en-GB' : 'pl-PL').format(shown);
};
// What is left of a bar, up to the next whole per cent.
const leftPercent = (boss) => Math.ceil((boss.hp / boss.maxHp) * 100);

// A boss's land behind it.
const scene = (boss) => ({ '--scene': landArt(boss.land) ? `url("${landArt(boss.land)}")` : 'none' });

const PRIZE_ART = {
  gold: () => goldArt(24),
  pieces: (boss) => materialSprite(boss.weekly ? 'material:legendary' : 'material:unique') ?? icon('hammer', { size: 24 }),
  item: () => itemSprite({ base: 'sword' }) ?? icon('sword', { size: 24 }),
  goods: () => herbSprite('comfrey') ?? icon('leaf', { size: 24 }),
};

export function mountGuildGate(container, first) {
  let view = null;
  // The stage picked in the week, while one is.
  let picked = null;
  let gone = false;
  let turn = null;
  let clock = null;
  // The sheet of the Róg zbiórki open now, drawn anew with the rally.
  let rallyBox = null;
  const body = h('div', { class: 'guild-gate' });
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

  const dayOf = (boss) => (boss.weekly ? view.texts.nemesis : view.texts.dayNames[boss.stage - 1]);

  // --- Attacks ------------------------------------------------------------

  const attackText = (attack) =>
    [filled(view.texts.attackDone, { percent: percent(attack.part) }), attack.boostsText, attack.kind === 'undercut' && view.strike?.texts.undercut.undercutDone, attack.fell && (attack.last ? view.texts.fellLast : view.texts.fell)]
      .filter(Boolean)
      .join(' ');

  // The answer of the last of a tap's attacks: the card stays on its boss.
  function attacked(answer, stage) {
    checkGuildTodo({ now: true });
    picked = stage;
    show(answer);
  }

  async function attack(stage, kind) {
    const answer = await call('POST', '/api/guild/expedition/attack', { kind, stage });
    attacked(answer, stage);
    const { texts } = answer;
    const made = answer.attack;
    if (made.fight) {
      const arena = createArena(made.fight, { autoplay: 'now' });
      const dialog = openSheet(
        h('h2', { class: 'sheet-title', text: texts.fightTitle }),
        h('p', { class: 'sheet-text', text: attackText(made) }),
        arena.element,
        made.log.length > 0 && h('details', { class: 'guild-beast-log' }, h('summary', { class: 'how-toggle', text: texts.log }), h('ol', {}, made.log.map((line) => h('li', { text: line })))),
      );
      dialog.addEventListener('close', () => arena.stop(), { once: true });
    }
    const said = [made.fell && (made.last ? texts.fellLast : texts.fell), ...(answer.cards ?? []).map((card) => card.text)].filter(Boolean);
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

  // "Cios" and "Podcięcie" side by side, each with its icon; how much
  // harder a Cios hits now beside its name.
  function strikes(boss, onAttack) {
    const words = view.strike.texts.undercut;
    const more = Math.round(((boss.power ?? 1) - 1) * 100);
    const button = (kind, art, label, className, extra = null) =>
      h(
        'button',
        { type: 'button', class: `button gate-strike ${className}`, 'data-strike': kind, disabled: view.attacks.left === 0, onClick: (event) => withButton(event.currentTarget, () => onAttack(kind)) },
        art,
        h('span', { text: label }),
        extra,
      );
    return h(
      'div',
      { class: 'gate-strikes' },
      button('strike', beastStrikeArt(24), words.strike, 'button--system', more > 0 && h('span', { class: 'gate-strike-power', 'aria-label': filled(view.texts.powerSaid, { percent: more }), text: filled(view.texts.power, { percent: more }) })),
      button('undercut', beastUndercutArt(24), words.undercut, 'guild-strike-button--undercut'),
    );
  }

  // --- Chests ---------------------------------------------------------------

  // A chest opened: what it held in a sheet, its items and materials to tap.
  async function claim(chest) {
    const answer = await call('POST', '/api/guild/expedition/claim', { week: chest.week, stage: chest.stage });
    checkGuildTodo({ now: true });
    const { chest: held, character } = answer;
    if (chest.week === view.gate.week) picked = chest.stage;
    show(answer);
    const { texts } = answer;
    const item = held.item && character.bag.find((one) => one.id === held.item.id);
    openSheet(
      h('h2', { class: 'sheet-title', text: texts.openedTitle }),
      h(
        'div',
        { class: `gate-opened${held.weekly ? ' gate-opened--nemesis' : ''}`, role: 'status' },
        chest.title && h('p', { class: 'gate-opened-title', text: chest.title }),
        chest.full === false && h('p', { class: 'muted', text: texts.chestHalf }),
        h('p', { class: 'gate-opened-gold' }, goldArt(24), filled(texts.winGold, { gold: formatNumber(held.gold) })),
        item && h('p', { class: 'gate-opened-item', vars: { '--rarity': item.color }, text: item.name }),
        chestLoot({ ...held, item }, texts.notInBag),
      ),
    );
  }

  const chestOf = (boss) => view.chests.find((chest) => chest.week === view.gate.week && chest.stage === boss.stage);

  // The chests of the week before, which have no square of this one.
  const pastChests = () => view.chests.filter((chest) => chest.week !== view.gate.week);

  function chestsSheet() {
    const { texts } = view;
    openSheet(
      h('h2', { class: 'sheet-title', text: texts.chestTitle }),
      h(
        'ul',
        { class: 'expedition-chests' },
        (view.gate.bosses.length > 0 ? pastChests() : view.chests).map((chest) =>
          h(
            'li',
            { class: 'expedition-chest' },
            h('span', { class: 'expedition-chest-art', 'aria-hidden': 'true' }, monsterSprite(chest.monsterId)),
            h(
              'div',
              { class: 'expedition-chest-body' },
              h('p', { class: 'expedition-chest-name', text: chest.title ?? chest.name }),
              h('p', { class: 'muted expedition-note', text: filled(texts.chestUntil, { until: lastDay(chest.until) }) }),
            ),
            h('button', { type: 'button', class: 'button button--system button--small', text: texts.claim, onClick: (event) => withButton(event.currentTarget, () => claim(chest)) }),
          ),
        ),
      ),
    );
  }

  // --- The week ---------------------------------------------------------------

  function tile(boss, index) {
    const { texts } = view;
    const chest = chestOf(boss);
    const mark = chest
      ? h('span', { class: 'gate-tile-mark gate-tile-mark--chest', 'aria-hidden': 'true' }, icon('gift', { size: 16 }))
      : boss.state === 'fallen'
        ? h('span', { class: 'gate-tile-mark', 'aria-hidden': 'true' }, icon('check', { size: 14 }))
        : boss.state === 'late'
          ? h('span', { class: 'gate-tile-mark gate-tile-mark--late', 'aria-hidden': 'true', text: '!' })
          : (boss.state === 'ahead' || boss.state === 'shut' || boss.state === 'lost') && h('span', { class: 'gate-tile-mark gate-tile-mark--closed', 'aria-hidden': 'true' }, boss.state === 'ahead' ? icon('lock', { size: 12 }) : icon('close', { size: 12 }));
    return h(
      'li',
      { class: `gate-day${boss.weekly ? ' gate-day--nemesis' : ''}` },
      h(
        'button',
        {
          type: 'button',
          class: `gate-tile gate-tile--${boss.state}${chest ? ' gate-tile--chest' : ''}`,
          vars: scene(boss),
          'aria-pressed': String(boss.stage === shown().stage),
          'aria-label': filled(texts.stop, { day: dayOf(boss), name: boss.name, state: chest ? texts.states.chest : texts.states[boss.state] }),
          onClick: (event) => {
            picked = boss.stage;
            if (chest) withButton(event.currentTarget, () => claim(chest));
            else render();
          },
        },
        h('span', { class: 'gate-tile-art', 'aria-hidden': 'true' }, monsterSprite(boss.monsterId)),
        boss.standing && h('span', { class: 'gate-tile-hp', 'aria-hidden': 'true', vars: { '--left': `${leftPercent(boss)}%` } }),
        h('span', { class: 'gate-tile-name', 'aria-hidden': 'true', text: boss.weekly ? texts.nemesis : texts.dayShort[index] }),
        mark,
      ),
    );
  }

  const weekPart = () => h('ol', { class: 'gate-week', 'aria-label': view.texts.week, 'data-guide': 'guild-gate-week' }, view.gate.bosses.map(tile));

  // --- The boss ----------------------------------------------------------------

  // "Do północy 5 h 12 min", on its own while the tab stays; at midnight the
  // tab asks for the day anew.
  function midnightPart() {
    const { gate, texts } = view;
    const words = () => filled(texts.midnight, { time: formatMinutes(Math.max(1, Math.ceil((gate.midnight - serverNow()) / 60000))) });
    const text = h('span', { text: words() });
    clock = setInterval(() => {
      if (serverNow() >= gate.midnight) {
        clearInterval(clock);
        picked = null;
        refresh();
      } else text.textContent = words();
    }, 15000);
    return h('p', { class: 'gate-line' }, icon('hourglass', { size: 14 }), text);
  }

  // When a boss that is not there comes, or why it does not.
  function waitText(boss) {
    const { texts, gate } = view;
    if (boss.state === 'lost') return texts.gone;
    if (boss.state === 'shut') return texts.shut;
    if (boss.weekly) return gate.day === 6 ? texts.comesLast : texts.comesNemesis;
    return filled(texts.comes, { day: texts.dayOn[boss.stage - 1] });
  }

  // What stands beside a boss's picture under its name: its bar and
  // midnight, when it fell and by whose hit, or when it comes.
  function stateLines(boss) {
    const { texts } = view;
    if (boss.standing) {
      return [bar({ label: 'HP', value: boss.hp, max: boss.maxHp, text: `${leftPercent(boss)}%`, kind: 'hp', className: 'guild-beast-hp', name: `${boss.name}: HP` }), midnightPart()];
    }
    if (boss.state !== 'fallen') return h('p', { class: 'gate-line', text: waitText(boss) });
    return [
      boss.fallenAt && h('p', { class: 'gate-line gate-line--fallen' }, icon('check', { size: 14 }), filled(boss.weekly ? texts.beatenNemesis : texts.beaten, { at: dateTimeFormat.format(new Date(boss.fallenAt)) })),
      boss.fallenBy && h('p', { class: 'gate-line', text: filled(texts.lastBlow, { name: boss.fallenBy }) }),
    ];
  }

  // The chest's row of icons, each with its number; a tap says them all in
  // words.
  function prizePart(boss) {
    const { texts } = view;
    const words = () =>
      openSheet(
        h('h2', { class: 'sheet-title', text: texts.win }),
        h('ul', { class: 'gate-prize-words' }, boss.prize.map((one) => h('li', { vars: { '--rarity': one.color ?? 'var(--text)' } }, h('span', { class: 'gate-prize-art', 'aria-hidden': 'true' }, PRIZE_ART[one.kind](boss)), h('span', { text: one.text })))),
      );
    return h(
      'div',
      { class: 'gate-prize' },
      h('p', { class: 'gate-prize-title', text: texts.win }),
      h(
        'button',
        { type: 'button', class: 'gate-prize-row', 'aria-label': `${texts.win}: ${boss.prize.map((one) => one.text).join(', ')}`, onClick: words },
        boss.prize.map((one) => h('span', { class: 'gate-prize-tile', vars: { '--rarity': one.color ?? 'var(--bark-line)' } }, h('span', { class: 'gate-prize-art', 'aria-hidden': 'true' }, PRIZE_ART[one.kind](boss)), h('span', { class: 'gate-prize-note', text: one.note }))),
      ),
    );
  }

  // The attacks left today, a sword each, the ones made dark.
  function attacksPart() {
    const { attacks, texts } = view;
    return h(
      'p',
      { class: 'gate-attacks' },
      h('span', { class: 'gate-pips', 'aria-hidden': 'true' }, Array.from({ length: attacks.perDay }, (_, index) => h('span', { class: `gate-pip${index < attacks.left ? '' : ' gate-pip--made'}` }, icon('sword', { size: 16 })))),
      h('span', { text: attacks.left > 0 ? filled(texts.attacksLeft, { left: attacks.left, perDay: attacks.perDay }) : texts.newAttacks }),
    );
  }

  function bossPart() {
    const { texts, gate } = view;
    const boss = shown();
    const chest = chestOf(boss);
    // A day's name inside a sentence: "środa", but "Wednesday".
    const name = texts.dayNames[boss.stage - 1];
    const day = language() === 'en' ? name : name.toLowerCase();
    const title = boss.weekly ? texts.nemesis : filled(boss.state === 'late' ? texts.bossLate : texts.bossDay, { day });
    // Who comes tonight, under a fallen boss while none stands.
    const next = boss.state === 'fallen' && !gate.bosses.some((one) => one.standing) ? gate.bosses.find((one) => one.state === 'ahead') : null;
    return h(
      'section',
      { class: `card gate-boss gate-boss--${boss.state}${boss.weekly ? ' gate-boss--nemesis' : ''}`, 'aria-labelledby': 'guild-gate-boss' },
      h('div', { class: 'gate-scene', vars: scene(boss) }, h('span', { class: 'gate-scene-art', 'aria-hidden': 'true' }, monsterSprite(boss.monsterId))),
      h('div', { class: 'gate-who' }, h('p', { class: 'gate-kind', text: title }), h('h2', { class: 'gate-name', id: 'guild-gate-boss', text: boss.name }), stateLines(boss)),
      boss.prize && prizePart(boss),
      boss.standing && view.strike && h('div', { class: 'gate-fight' }, attacksPart(), strikes(boss, (kind) => attack(boss.stage, kind))),
      chest && h('button', { type: 'button', class: 'button button--system gate-open', onClick: (event) => withButton(event.currentTarget, () => claim(chest)) }, icon('gift', { size: 20 }), texts.openChest),
      next && h('p', { class: 'gate-line gate-next', text: filled(texts.next, { name: next.weekly ? texts.nemesis : next.name }) }),
    );
  }

  // --- The small tiles and their sheets --------------------------------------

  function tool({ id, art, name, on = false, dot = null, disabled = false, open }) {
    return h(
      'button',
      { type: 'button', class: `craft-step-tile gate-tool${on ? ' gate-tool--on' : ''}`, 'data-tool': id, disabled, onClick: open },
      h('span', { class: 'craft-step-art', 'aria-hidden': 'true' }, art),
      h('span', { class: 'craft-step-name', text: name }),
      dot && h('span', { class: 'community-dot', role: 'img', 'aria-label': dot }),
    );
  }

  function toolsPart() {
    const { texts, attacks, strike } = view;
    const boss = shown();
    const rallyOn = strike?.rally.current?.state === 'on';
    const past = pastChests();
    const tools = [
      { id: 'many', art: beastStrikeArt(32), name: filled(texts.toolMany, { count: Math.max(2, attacks.left) }), disabled: !boss.standing || attacks.left < 2, open: () => manySheet(boss) },
      strike && { id: 'rally', art: rallyHornArt(32), name: texts.toolRally, on: rallyOn, dot: rallyOn ? texts.rallyOn : null, open: rallySheet },
      { id: 'attacks', art: heroArt('slayer', 32), name: texts.toolAttacks, open: contributionSheet },
      { id: 'rules', art: encyclopediaArt(32), name: texts.toolRules, open: rulesSheet },
      past.length > 0 && { id: 'chests', art: materialSprite('chest') ?? icon('gift', { size: 28 }), name: texts.toolChests, dot: texts.states.chest, open: chestsSheet },
    ].filter(Boolean);
    return h('div', { class: 'gate-tools', vars: { '--count': String(tools.length) } }, tools.map(tool));
  }

  function manySheet(boss) {
    const { texts, attacks, strike } = view;
    const words = strike.texts.undercut;
    openSheet(
      h('h2', { class: 'sheet-title', text: filled(texts.manyTitle, { count: attacks.left }) }),
      h('p', { class: 'sheet-text', text: boss.name }),
      strikes(boss, async (kind) => {
        closeSheet();
        await attackMany(boss.stage, kind);
      }),
      h('p', { class: 'muted', text: `${words.undercut}: ${words.undercutNote}` }),
    );
  }

  // The Róg zbiórki (1199 A) in a sheet: drawn anew after the leader sets
  // or calls off a rally.
  function rallySheet() {
    rallyBox = h('div', { class: 'gate-rally' });
    drawRally();
    openSheet(rallyBox);
  }
  function drawRally() {
    if (rallyBox) fill(rallyBox, rallyCard(view.strike.rally, { onChange: (next) => { show({ ...view, strike: { ...view.strike, rally: next } }); drawRally(); } }));
  }

  function contributionSheet() {
    const { contribution, texts } = view;
    openSheet(
      h('h2', { class: 'sheet-title', text: texts.contribution }),
      contribution.length === 0
        ? h('p', { class: 'muted', text: texts.noHits })
        : h(
            'ol',
            { class: 'guild-ranking' },
            contribution.map((one) =>
              h('li', { class: `guild-row${one.own ? ' guild-row--own' : ''}` }, h('span', { class: 'guild-row-name', text: one.name }), h('span', { class: 'guild-row-value', text: filled(texts.contributionRow, { attacks: one.attacks, percent: percent(one.share) }) })),
            ),
          ),
    );
  }

  function rulesSheet() {
    const { texts, strike } = view;
    openSheet(
      h('h2', { class: 'sheet-title', text: texts.title }),
      h('ul', { class: 'gate-rules' }, texts.how.map((line) => h('li', { text: line }))),
      strike && h('details', { class: 'how-more' }, h('summary', { class: 'how-toggle', text: texts.howStrikes }), strike.texts.how.map((line) => h('p', { class: 'muted', text: line }))),
    );
  }

  // --- The page ---------------------------------------------------------------

  function render() {
    const { texts, gate, chests } = view;
    clearInterval(clock);
    clearTimeout(turn);
    if (gate.bosses.length === 0) {
      fill(
        body,
        h(
          'section',
          { class: 'card' },
          h('p', { text: texts.noGuild }),
          howItWorks(null, texts.how),
          chests.length > 0 && h('button', { type: 'button', class: 'button button--system', text: texts.chestTitle, onClick: chestsSheet }),
        ),
      );
      return;
    }
    // The tab asks anew when a rally starts or ends, so its bonus shows as
    // it is.
    const wait = view.strike?.rally ? rallyTurn(view.strike.rally) : null;
    if (wait !== null && wait < 2 ** 31) turn = setTimeout(refresh, wait);
    fill(body, weekPart(), bossPart(), toolsPart());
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
