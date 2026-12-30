// The Brama Wypraw's week of bosses (src/server/guild-gate.js; DECISIONS.md,
// "Brama Wypraw: tydzień bossów"), in place of the Wyprawa Gildii's route on
// the same tab (guild-expedition.js) where the answer has a `gate`. One
// painted scene, as the Komora Czasu (hermit.js): the Brama at dusk with a
// niche for each day's boss and the gateway for the Nemezis (SPRITES.gate, in
// the Leże Bestii SPRITES.den).
// A boss that stands is in its niche, one still to come a shadow, a beaten
// one's niche empty with a small mark, or with its chest until it is
// opened. The place picked is the one the torches light; nothing else on
// the page asks for the eye. Under the scene the boss's name, its bar with
// its HP in numbers, drained by a blow as at the Bestia (fxBossBlow), one
// line and one button: "Walcz", which opens the sheet with the reward,
// "Cios" and "Podcięcie" as at the Bestia (guild-strike.js), or "Otwórz
// skrzynię". The Róg zbiórki, who attacked this week, the rules and the
// chests of before are quiet words that open sheets.
//
// In the Leże Bestii (GUILD_DEN; the answer's `den`) the same scene has the
// den's picture, and the Skrzynia Bestii stands beside the arch: how many
// of the six fell, what it would hold now, and the button once it waits.
//
// The words come with the answer (data/guilds.json, gate.texts and
// den.texts). mountGuildGate(container, first) shows the answer `first` and
// gives { unmount() }; mountGuildDen(container) asks for it itself.

import { createArena } from './arena.js';
import { gateArt, gateChestSprite, monsterSprite, SPRITES } from './art.js';
import { bulkSheet, repeated } from './bulk.js';
import { checkGuildTodo } from './chat-news.js';
import { fill, h, icon } from './dom.js';
import { formatMinutes, formatNumber } from './format.js';
import { BOSS_PARTS, fxBossBlow } from './game-fx.js';
import { bossBlow } from './game-fx-plan.js';
import { preloadGateChest } from './gate-chest-fx.js';
import { openGuildChest } from './guild-chest-open.js';
import { bar, lastDay } from './guild-loot.js';
import { attackChoice, classDayPart, rallyCard, rallyTurn, strikeBody, undercutsPart } from './guild-strike.js';
import { language, t } from './i18n.js';
import { call, serverNow } from './state.js';
import { afterSheet, howItWorks, openSheet, toast, withButton } from './ui.js';

const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ''));

// A part of a boss's HP in per cent: "4,2", whole from 10 on, and never "0"
// for a hit or what is left.
const percent = (part) => {
  const value = part * 100;
  const shown = value >= 10 ? Math.round(value) : Math.max(value > 0 ? 0.1 : 0, Math.round(value * 10) / 10);
  return new Intl.NumberFormat(language() === 'en' ? 'en-GB' : 'pl-PL').format(shown);
};

export function mountGuildGate(container, first) {
  let view = null;
  // The boss picked in the scene, while one is.
  let picked = null;
  const CHEST = 'chest';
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

  // The boss under the scene: the one picked, else the one standing the
  // longest, else one whose chest waits, else today's, else the next to
  // come. None on the Sunday the Brama opens.
  function shown() {
    const { bosses, day } = view.gate;
    if (bosses.every((boss) => boss.state === 'out')) return null;
    return (
      bosses.find((boss) => boss.stage === picked) ??
      bosses.find((boss) => boss.standing) ??
      bosses.findLast((boss) => chestOf(boss)) ??
      bosses.find((boss) => boss.stage === day + 1 && boss.state === 'fallen') ??
      bosses.find((boss) => boss.state === 'ahead') ??
      bosses.at(-1)
    );
  }

  // The Skrzynia Bestii in the light: tapped, or waiting while no boss is.
  function chestShown() {
    const { den, gate } = view;
    if (!den) return false;
    if (picked !== null) return picked === CHEST;
    return den.ready && !gate.bosses.some((boss) => boss.standing || chestOf(boss));
  }

  const dayOf = (boss) => (boss.weekly ? view.texts.nemesis : view.texts.dayNames[boss.stage - 1]);

  // --- Attacks ------------------------------------------------------------

  const attackText = (attack) =>
    [filled(view.texts.attackDone, { damage: formatNumber(attack.damage), percent: percent(attack.part) }), attack.boostsText, attack.kind === 'undercut' && view.strike?.texts.undercut.undercutDone, attack.fell && (attack.last ? view.texts.fellLast : view.texts.fell)]
      .filter(Boolean)
      .join(' ');

  // The blow on the scene and the bar under it, once its fight's playback or
  // the summary is closed (GAME_FX, game-fx.js): `attack` the answer's, or
  // several of them as one.
  function blow(answer, attack) {
    const boss = answer.gate.bosses.find((one) => one.stage === attack.stage);
    if (gone || !boss) return;
    fxBossBlow(body.querySelector('.gate-card'), bossBlow({ hp: attack.hp, maxHp: boss.maxHp }, attack), BOSS_PARTS.gate);
  }

  // The answer of the last of a tap's attacks: the scene stays on its boss.
  function attacked(answer, stage) {
    checkGuildTodo({ now: true });
    picked = stage;
    show(answer);
  }

  async function attack(stage, kind) {
    const answer = await call('POST', '/api/guild/expedition/attack', { ...strikeBody(kind), stage });
    attacked(answer, stage);
    const { texts } = answer;
    const made = answer.attack;
    if (made.fight) {
      const arena = createArena(made.fight, { autoplay: 'now' });
      const dialog = openSheet(
        h('h2', { class: 'sheet-title', text: texts.fightTitle }),
        h('p', { class: 'sheet-text', text: attackText(made) }),
        arena.element,
        made.log.length > 0 && h('details', { class: 'guild-beast-log' }, h('summary', { class: 'quiet-button how-toggle', text: texts.log }), h('ol', {}, made.log.map((line) => h('li', { text: line })))),
      );
      dialog.addEventListener('close', () => arena.stop(), { once: true });
      afterSheet(() => blow(answer, made));
    } else blow(answer, made);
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
        answer = await call('POST', '/api/guild/expedition/attack', { ...strikeBody(kind), stage });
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
    const damage = done.reduce((sum, one) => sum + one.damage, 0);
    bulkSheet({
      title: texts.bulkTitle,
      rows: done.map((one) => ({ text: attackText(one), fight: one.fight, fightTitle: texts.fightTitle, fightText: attackText(one) })),
      total: filled(texts.bulkTotal, { damage: formatNumber(damage), percent: percent(done.reduce((sum, one) => sum + one.part, 0)) }),
      notes: cards,
      error,
      onClose: () => blow(answer, { ...done.at(-1), damage, kind }),
    });
  }

  // "Walcz": what the chest may hold, the bonuses there are, and the two
  // attacks as at the Bestia.
  function fightSheet(boss) {
    const { attacks, strike } = view;
    const own = { ...strike, undercuts: boss.undercuts };
    openSheet(
      h('h2', { class: 'sheet-title', text: boss.name }),
      h('p', { class: 'sheet-text', text: boss.prize }),
      classDayPart(own),
      own.undercuts.waiting.length > 0 && undercutsPart(own),
      attackChoice(own, { disabled: attacks.left === 0, onAttack: (kind) => attack(boss.stage, kind), bulk: { left: attacks.left, onAttack: (kind) => attackMany(boss.stage, kind) } }),
    );
  }

  // --- Chests ---------------------------------------------------------------

  // A chest opened, from its niche where it stands in one of this week
  // (guild-chest-open.js).
  async function claim(chest) {
    const answer = await call('POST', '/api/guild/expedition/claim', { week: chest.week, stage: chest.stage });
    checkGuildTodo({ now: true });
    const { chest: held, character } = answer;
    const here = view.gate.bosses.some((boss) => chestOf(boss) === chest);
    const niche = here ? body.querySelector(`.gate-niche:nth-child(${view.gate.bosses.findIndex((boss) => boss.stage === chest.boss) + 1}) .sprite`)?.getBoundingClientRect() : null;
    if (here) picked = chest.boss;
    show(answer);
    const { texts } = answer;
    openGuildChest({
      line: chest.title ?? chest.name,
      held,
      character,
      chest: chest.weekly ? 'week' : 'day',
      // The other half of one opened before 0.8.64 (gateChests).
      quiet: chest.half === true,
      from: niche,
      words: { opened: texts.openedTitle, gold: texts.winGold, notInBag: texts.notInBag },
    });
  }

  // The Skrzynia Bestii of a week, from beside the arch or from the sheet of
  // the chests of before.
  async function claimBeast(chest) {
    const answer = await call('POST', '/api/guild/den/claim', { week: chest.week });
    checkGuildTodo({ now: true });
    const here = chest.week === view.gate.week;
    const spot = here ? body.querySelector('.gate-den-chest .sprite')?.getBoundingClientRect() : null;
    if (here) picked = CHEST;
    show(answer);
    openGuildChest({ line: chest.title, held: answer.chest, character: answer.character, chest: 'day', from: spot, words: { opened: answer.texts.openedTitle, gold: answer.texts.winGold, notInBag: answer.texts.notInBag } });
  }

  // The chest standing in a boss's place, but not where the boss itself
  // still stands: of another guild's boss of that day, from before the
  // character changed guilds.
  const chestOf = (boss) => (boss.standing ? undefined : view.chests.find((chest) => chest.gate && chest.week === view.gate.week && chest.boss === boss.stage));

  // The chests with no niche of this week: of the week before, of the route
  // before the bosses came, and of a boss of another guild whose place this
  // guild's own still has.
  const pastChests = () => {
    const inNiches = new Set(view.gate.bosses.map(chestOf));
    // This week's Skrzynia Bestii stands beside the arch of the Leże.
    return view.chests.filter((chest) => !inNiches.has(chest) && !(chest.beast && chest.week === view.gate.week));
  };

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
            h('button', { type: 'button', class: 'button button--system button--small', text: texts.claim, onClick: (event) => withButton(event.currentTarget, () => (chest.beast ? claimBeast(chest) : claim(chest))) }),
          ),
        ),
      ),
    );
  }

  // --- The scene ----------------------------------------------------------

  // The Brama at dusk and, over it, the same scene in the torches' light,
  // seen only round the place picked (`--x`, `--y` in the picture's
  // pixels, `--light` how far it reaches).
  function scenePart() {
    const { gate, den, texts } = view;
    const byChest = chestShown();
    const on = byChest ? null : shown();
    const { niches, gateway, chest: corner } = den ? SPRITES.den : SPRITES.gate;
    const placeOf = (boss) => (boss.weekly ? gateway : niches[boss.stage - 1]);
    const [x, y, , height] = on ? placeOf(on) : gateway;
    const light = byChest ? { '--x': corner[0], '--y': corner[1] - corner[3] / 2, '--light': 26 } : on ? { '--x': x, '--y': y - height / 2, '--light': on.weekly ? 58 : 27 } : { '--x': gateway[0], '--y': 60, '--light': 0 };
    return h(
      'div',
      { class: 'gate-scene', vars: { '--dusk': `url("${gateArt('dusk', Boolean(den))}")`, '--lit': `url("${gateArt('scene', Boolean(den))}")`, ...Object.fromEntries(Object.entries(light).map(([name, value]) => [name, String(value)])) }, 'data-guide': 'guild-gate-week' },
      h(
        'ol',
        { class: 'gate-niches', 'aria-label': texts.week },
        gate.bosses.map((boss) => {
          const [left, bottom, width, tall] = placeOf(boss);
          const chest = chestOf(boss);
          const seen = boss.standing || boss.state === 'ahead' || boss.state === 'shut';
          return h(
            'li',
            { class: `gate-niche gate-niche--${boss.state}${boss.weekly ? ' gate-niche--nemesis' : ''}`, vars: { '--left': String(left), '--bottom': String(bottom), '--wide': String(width), '--tall': String(tall) } },
            h(
              'button',
              {
                type: 'button',
                class: 'gate-place',
                'aria-pressed': String(boss.stage === on?.stage),
                'aria-label': filled(texts.stop, { day: dayOf(boss), name: boss.name, state: chest ? texts.states.chest : texts.states[boss.state] }),
                onClick: () => {
                  picked = boss.stage;
                  render();
                },
              },
              chest ? gateChestSprite(boss.weekly) : seen ? monsterSprite(boss.monsterId) : boss.state === 'fallen' && icon('check', { size: 20 }),
            ),
            h('span', { class: 'gate-day', 'aria-hidden': 'true', text: boss.weekly ? texts.nemesis : texts.dayShort[boss.stage - 1] }),
          );
        }),
        den && denChest(corner, byChest),
      ),
    );
  }

  // The Skrzynia Bestii beside the arch: dark until it may be opened, gone
  // once it was.
  function denChest([left, bottom, width, tall], on) {
    const { den } = view;
    return h(
      'li',
      { class: `gate-niche gate-den-chest${den.ready ? ' gate-den-chest--ready' : ''}`, vars: { '--left': String(left), '--bottom': String(bottom), '--wide': String(width), '--tall': String(tall) } },
      h(
        'button',
        {
          type: 'button',
          class: 'gate-place',
          'aria-pressed': String(on),
          'aria-label': `${den.texts.chest}: ${den.texts.count}`,
          onClick: () => {
            picked = CHEST;
            render();
          },
        },
        den.opened ? icon('check', { size: 20 }) : gateChestSprite(),
      ),
      h('span', { class: 'gate-day', 'aria-hidden': 'true', text: den.texts.count }),
    );
  }

  // --- Under the scene ------------------------------------------------------

  // "Do północy 5 h 12 min · 3 ataki", on its own while the tab stays; at
  // midnight the tab asks for the day anew.
  function standingLine(boss) {
    const { gate, attacks, texts } = view;
    const left = attacks.left > 0 ? `${attacks.left} ${countedAttacks(attacks.left)}` : texts.newAttacks;
    const words = () => [boss.state === 'late' && texts.late, filled(texts.midnight, { time: formatMinutes(Math.max(1, Math.ceil((gate.midnight - serverNow()) / 60000))) }), left].filter(Boolean).join(' · ');
    const line = h('p', { class: 'gate-line', text: words() });
    clock = setInterval(() => {
      if (serverNow() >= gate.midnight) {
        clearInterval(clock);
        picked = null;
        refresh();
      } else line.textContent = words();
    }, 15000);
    return line;
  }
  // "3 ataki" with its noun, as the page's language counts.
  const countedAttacks = (count) => {
    const [one, few, many] = view.texts.attackForms;
    if (count === 1) return one;
    return count % 10 >= 2 && count % 10 <= 4 && (count % 100 < 10 || count % 100 >= 20) ? few : many;
  };

  // The one line of a boss that does not stand: what waits, who felled it,
  // when it comes, or why it does not.
  function lineText(boss, chest) {
    const { texts, gate } = view;
    if (chest) return chest.half ? texts.chestHalfLine : texts.chestLine;
    if (boss.state === 'fallen') return filled(boss.weekly ? texts.fallenNemesis : texts.fallenLine, { name: boss.fallenBy ?? '…' });
    if (boss.state === 'out') return filled(texts.out, { day: texts.dayOn[gate.starts] });
    if (boss.state === 'lost') return texts.gone;
    if (boss.state === 'shut') return texts.shut;
    if (boss.weekly) return gate.day === 6 ? texts.comesLast : texts.comesNemesis;
    return filled(texts.comes, { day: texts.dayOn[boss.stage - 1] });
  }

  // Under the scene, the Skrzynia Bestii: what it holds now and for all of
  // them, and the button once it waits.
  function chestPart() {
    const { den, texts, gate } = view;
    const waiting = view.chests.find((chest) => chest.beast && chest.week === gate.week);
    return h(
      'div',
      { class: 'gate-boss gate-boss--chest' },
      h('h2', { class: 'gate-name', text: `${den.texts.chest} · ${den.texts.count}` }),
      h('p', { class: 'gate-line', text: den.opened ? den.texts.opened : waiting ? den.texts.ready : den.texts.line }),
      !den.opened && [den.beast, den.holds, den.all].filter(Boolean).map((line) => h('p', { class: 'gate-line', text: line })),
      waiting && h('button', { type: 'button', class: 'button button--system gate-button', text: texts.openChest, onClick: (event) => withButton(event.currentTarget, () => claimBeast(waiting)) }),
    );
  }

  function bossPart() {
    if (chestShown()) return chestPart();
    const { texts, attacks } = view;
    const boss = shown();
    if (!boss) return h('div', { class: 'gate-boss' }, h('h2', { class: 'gate-name', text: texts.startTitle }), h('p', { class: 'gate-line', text: texts.startLine }));
    const chest = chestOf(boss);
    return h(
      'div',
      { class: 'gate-boss' },
      h('h2', { class: 'gate-name', text: boss.name }),
      boss.standing && bar({ label: 'HP', value: boss.hp, max: boss.maxHp, text: `${formatNumber(boss.hp)} / ${formatNumber(boss.maxHp)}`, kind: 'hp', className: 'gate-hp', name: `${boss.name}: HP` }),
      boss.standing ? standingLine(boss) : h('p', { class: 'gate-line', text: lineText(boss, chest) }),
      boss.standing
        ? h('button', { type: 'button', class: 'button button--system gate-button', disabled: attacks.left === 0, text: texts.fight, onClick: () => fightSheet(boss) })
        : chest && h('button', { type: 'button', class: 'button button--system gate-button', text: texts.openChest, onClick: (event) => withButton(event.currentTarget, () => claim(chest)) }),
    );
  }

  // --- The quiet words and their sheets -------------------------------------

  function linksPart() {
    const { texts, strike } = view;
    const links = [
      strike && ['rally', texts.toolRally, rallySheet],
      ['attacks', texts.toolAttacks, contributionSheet],
      ['rules', texts.toolRules, rulesSheet],
      pastChests().length > 0 && ['chests', texts.toolChests, chestsSheet],
    ].filter(Boolean);
    return h(
      'div',
      { class: 'gate-links' },
      links.map(([id, name, open]) => h('button', { type: 'button', class: 'quiet-button gate-link', 'data-tool': id, text: name, onClick: open })),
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
    if (!rallyBox) return;
    fill(
      rallyBox,
      rallyCard(view.strike.rally, {
        onChange: (next) => {
          show({ ...view, strike: { ...view.strike, rally: next } });
          drawRally();
        },
      }),
    );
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
              h('li', { class: `guild-row${one.own ? ' guild-row--own' : ''}` }, h('span', { class: 'guild-row-name', text: one.name }), h(
                  'span',
                  { class: 'guild-row-value gate-dealt' },
                  h('span', { class: 'gate-dealt-damage', text: filled(texts.contributionDamage, { damage: formatNumber(one.damage) }) }),
                  h('span', { text: filled(texts.contributionRow, { attacks: one.attacks, percent: percent(one.share) }) }),
                )),
            ),
          ),
    );
  }

  function rulesSheet() {
    const { texts, strike } = view;
    openSheet(
      h('h2', { class: 'sheet-title', text: texts.title }),
      h('ul', { class: 'gate-rules' }, texts.how.map((line) => h('li', { text: line }))),
      strike && h('details', { class: 'how-more' }, h('summary', { class: 'quiet-button how-toggle', text: texts.howStrikes }), strike.texts.how.map((line) => h('p', { class: 'muted', text: line }))),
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
    fill(body, h('section', { class: 'card gate-card', 'aria-label': texts.title }, scenePart(), bossPart()), linksPart());
    for (const chest of chests) preloadGateChest(chest.weekly ? 'week' : 'day');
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

// The Leże Bestii's tab where the bosses stand there (GUILD_DEN).
export function mountGuildDen(container) {
  const waiting = h('section', { class: 'card' }, h('p', { class: 'muted', text: t('Wczytywanie…') }));
  let bosses = null;
  let gone = false;
  container.append(waiting);
  call('GET', '/api/guild/expedition')
    .then((view) => {
      if (gone) return;
      waiting.remove();
      bosses = mountGuildGate(container, view);
    })
    .catch((error) => {
      if (!gone) fill(waiting, h('p', { text: error.message }));
    });
  return {
    unmount() {
      gone = true;
      waiting.remove();
      bosses?.unmount();
    },
  };
}
