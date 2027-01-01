// Podbój, the Ziemie Niczyje of the new Gildia (1415–1428, 1433–1436;
// CONQUEST, the server's features.js; data/guilds.json `conquest`;
// src/server/conquest.js), the Namiot Wojenny's third part next to the
// Oblężenie and the Krainy (1434 A; screens/guild.js, BOARD_MOUNTS): the map
// from PixelLab (1423 A) with its nine territories, each with a plate of its
// name and a square for every copy, free (the System's), the character's
// guild's or another guild's (1436 A); a tap on one shows its copies (I,
// II, …): who holds each and how long it has left on its 24 h clock
// (1428 B); a free one's guardian with the guild's own bar of it, how many
// other guilds strike it and how far the leader is (1435 B), and "Cios" or
// "Podcięcie" with the classes of the day and the podcięcia waiting, as at
// the Bestia (guild-strike.js; 1425 A); another guild's three defenders'
// echoes with "Wyzwij" and those broken, a duel played back as the Arena's
// (1426 A), or, where CONQUEST_BARS is on (the content's defenderBars), the
// three defenders each with its HP bar, struck as the guardian: a tap picks
// the target, and "Cios" or "Podcięcie" strikes it (foesPart); and the loot at
// the character's level, for the taking, an hour and a whole day, for an attack
// and the bonus after 12 hours in a row (1424 A, 4032-A). Under the map, the
// guild's part: its territories with their hours and what the members have
// gathered for them so far, its free places, and the character's chests, one for
// each kind of territory: "Odbierz" for those with enough in them, and how full
// the others are.
// On a phone a territory opens in a sheet; on a computer the board fits the
// screen's height and the territory takes the panel beside it, where the
// guild's part is otherwise. The page asks for the map anew every minute.

import { createArena } from './arena.js';
import { conquestArt, cropSprite, fishSprite, goldArt, herbSprite, materialSprite, mineralSprite, monsterSprite, portraitFace, resourceArt, scrollArt } from './art.js';
import { checkGuildTodo } from './chat-news.js';
import { crestMark, screenPixels } from './crest.js';
import { fill, h, icon } from './dom.js';
import { formatDecimal, formatMinutes, formatNotZero, formatNumber, formatPrecise, plural } from './format.js';
import { preloadGateChest } from './gate-chest-fx.js';
import { chestSpot, openGuildChest } from './guild-chest-open.js';
import { fxConquestTerritory, fxPlace, guildFxOn } from './guild-fx.js';
import { duelEffect, strikeEffect } from './guild-fx-plan.js';
import { attackChoice, classDayPart, strikeBody, undercutsPart } from './guild-strike.js';
import { howButton } from './how.js';
import { t } from './i18n.js';
import { desktopLayout, onLayoutChange } from './layout-mode.js';
import { dayPart } from './scenes.js';
import { call, serverNow, state } from './state.js';
import { afterSheet, openSheet, tagAndCrest, toast, withButton } from './ui.js';

const BOARD_WIDTH = 320;
const BOARD_HEIGHT = 512;
const HOUR = 3600000;
// On a computer: the room left beside the board for the panel, and the gap.
const SIDE_MIN = 340;
const SIDE_GAP = 20;
// A plate keeps this share of the map's width from its edges (1436 A: the
// Obelisk Systemu's was cut at the right edge on a 390 px phone).
const PLATE_MARGIN = 0.02;
// The least room between two plates side by side, in pixels.
const PLATE_GAP = 3;

const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (whole, name) => (Object.hasOwn(vars, name) ? String(vars[name]) : whole));
const span = (ms) => formatMinutes(Math.max(1, Math.round(ms / 60000)));
// A count of loot: whole from 10 up, else to a tenth, and under one to a
// hundredth, so that an hour's 0,75 of a piece adds up to the day's and a rare
// herb's is not a zero.
const amount = (value) => (value >= 10 ? formatNumber(Math.round(value)) : value >= 1 ? formatDecimal(value) : formatNotZero(value, formatPrecise));

// Pieces of loot in words: "9 × Kwarc", and gold as its number beside its
// coin.
// Gold in words, „1 204 złota” (#535: the Kamieniołom's veins stand beside
// its stone in one line, so the number alone would not say what it is).
const pieceText = (entry, count, format = formatNumber) =>
  entry.kind === 'gold' ? filled(state.content.conquest.texts.goldCount, { count: format(count) }) : `${format(count)} × ${entry.name}`;

// A territory's state for the character: free (the System's), its guild's
// or another guild's.
const stateOf = (territory) => (!territory.holder ? 'free' : territory.holder.own ? 'ours' : 'theirs');

// A piece of the map as a small picture: the territory's place on it, cut
// out by the map as a background (its area, data/guilds.json), `size` px
// across its longer side.
function thumb(kind, size) {
  const art = conquestArt(state.content.conquest.art);
  const [left, top, right, bottom] = kind.area;
  const scale = size / Math.max(right - left, bottom - top);
  const box = h('span', { class: 'conquest-thumb', 'aria-hidden': 'true' });
  box.style.width = `${Math.round((right - left) * scale)}px`;
  box.style.height = `${Math.round((bottom - top) * scale)}px`;
  if (art) {
    box.style.backgroundImage = `url("${art}")`;
    box.style.backgroundSize = `${BOARD_WIDTH * scale}px ${BOARD_HEIGHT * scale}px`;
    box.style.backgroundPosition = `${-left * scale}px ${-top * scale}px`;
  }
  return box;
}

// The picture of a piece of loot (the server's conquestHourly): of the Ołtarz's
// material at the rarity it comes at most often.
function lootArt(entry) {
  const art =
    entry.kind === 'gold'
      ? goldArt(32)
      : entry.kind === 'resource'
        ? resourceArt(entry.id, 32)
        : entry.kind === 'scroll'
          ? scrollArt(entry.id, 32)
          : entry.kind === 'herb'
            ? herbSprite(entry.id)
            : entry.kind === 'fish'
              ? fishSprite(entry.id)
              : entry.kind === 'crop'
                ? cropSprite(entry.id)
                : entry.kind === 'mineral'
                  ? mineralSprite(entry.id)
                  : entry.id && materialSprite(entry.id, entry.odds && [...entry.odds].sort((a, b) => b.share - a.share)[0].rarity);
  return h('span', { class: 'conquest-loot-art', 'aria-hidden': 'true' }, art ?? icon('pouch', { size: 20 }));
}

// The odds of the rare bonus piece, each rarity in its colour: "epicka 60%".
function oddsLine(odds) {
  const rarities = state.content.rarities ?? [];
  return odds.flatMap(({ rarity, share }, index) => {
    const known = rarities.find((one) => one.id === rarity);
    const word = h('span', { class: 'conquest-odds', text: `${known?.forms?.f ?? known?.name ?? rarity} ${formatNumber(Math.round(share * 100))}%` });
    if (known?.color) word.style.color = known.color;
    return index > 0 ? [', ', word] : [word];
  });
}

export function mountConquest(container) {
  const rules = state.content.conquest;
  const root = h('div', { class: 'conquest' }, h('p', { class: 'muted', text: t('Wczytywanie…') }));
  container.append(root);
  if (!rules) return { unmount: () => root.remove() };
  const texts = rules.texts;
  const kinds = rules.kinds;
  const kindById = new Map(kinds.map((kind) => [kind.id, kind]));
  let view = null;
  let gone = false;
  // The territory shown in the computer's panel, or null for the guild's part.
  let shown = null;
  // The words of the chest opened last, while the page stays.
  let opened = null;
  // A fight played back now, stopped when the part goes.
  let watching = null;
  // The effect of the last strike or duel (GUILD_FX, guild-fx.js), waiting
  // for its territory to show again after the fight's playback.
  let pending = null;
  // The defender picked as the target on each territory (CONQUEST_BARS), by
  // its id, while the page stays.
  const targets = new Map();
  // The map's picture, made once, so a new answer does not blink it.
  const art = conquestArt(rules.art);
  const ground = art && h('img', { class: 'conquest-map-ground', src: art, alt: '', decoding: 'async', draggable: 'false' });

  const copiesOf = (kindId) => view.territories.filter((territory) => territory.kind === kindId).sort((a, b) => a.copy - b.copy);
  // A territory's place among the copies of its kind, as its part draws them.
  const copyIndex = (territory) => copiesOf(territory.kind).findIndex((one) => one.id === territory.id);
  const ownOf = (kindId) => view.territories.some((territory) => territory.kind === kindId && territory.holder?.own);
  const held = () => view.guild?.held ?? 0;

  // Why the character's guild cannot take a territory of `kindId` now
  // (strike its guardian or challenge its echoes), or null.
  function takeBlock(kindId) {
    if (!view.guild) return texts.noGuild;
    if (!view.guild.qualifies) return filled(texts.notQualified, { count: rules.minActive, days: rules.activeDays, active: view.guild.active });
    if (ownOf(kindId)) return texts.kindTaken;
    if (held() >= rules.maxHeld) return filled(texts.full, { max: rules.maxHeld });
    return null;
  }

  // --- The answers --------------------------------------------------------

  function show(next) {
    if (gone) return;
    view = next;
    render();
  }

  // The map asked for anew; quietly, every minute and after a refusal.
  function load() {
    return call('GET', '/api/guild/conquest')
      .then((data) => show(data.conquest))
      .catch((error) => {
        if (!view && !gone) fill(root, h('p', { class: 'muted', text: error.message }));
      });
  }

  // An action, the map asked for anew when the server refused it because
  // the map changed meanwhile.
  async function act(action) {
    try {
      return await action();
    } catch (error) {
      if (error.status === 409 || error.status === 404) load();
      throw error;
    }
  }

  // A fight played back in a sheet under its title and its words, stopped
  // once the sheet closes or the part goes; on a phone with the way back to
  // its territory.
  function playFight(title, line, fight, kindId) {
    watching?.stop();
    const playback = createArena(fight, { autoplay: 'now' });
    watching = playback;
    const back =
      !desktopLayout() &&
      h(
        'button',
        {
          type: 'button',
          class: 'button button--system conquest-back-sheet',
          onClick: () => {
            playback.stop();
            openTerritory(kindId);
          },
        },
        icon('back', { size: 16 }),
        filled(texts.backTo, { name: kindById.get(kindId)?.name ?? '' }),
      );
    openSheet(h('h2', { class: 'sheet-title', text: title }), h('p', { class: 'sheet-text', text: line }), playback.element, back);
    afterSheet(() => {
      playback.stop();
      if (watching === playback) watching = null;
    });
  }

  // What an attack's answer says: the blow or the duel, its bonuses, the
  // podcięcie it left, and the loot it brought.
  const saidOf = (done) => [done.text, done.boostsText, done.kind === 'undercut' && view.strike?.texts.undercut.undercutDone, done.lootText].filter(Boolean).join(' ');

  // A Cios or a Podcięcie (`kind`) on a free territory's guardian.
  async function attack(territory, kind) {
    // The guardian's bar before the strike, for its effect (GUILD_FX).
    const before = guildFxOn() && territory.guardian ? { hp: territory.guardian.hp, maxHp: territory.guardian.maxHp } : null;
    const answer = await act(() => call('POST', '/api/guild/conquest/attack', { territory: territory.id, ...strikeBody(kind) }));
    checkGuildTodo({ now: true });
    show(answer.conquest);
    const { attack: done } = answer;
    const line = saidOf(done);
    const effect = before && { ...strikeEffect(before, done), kindId: territory.kind, copy: copyIndex(territory) };
    if (done.fight) {
      playFight(texts.fightTitle, line, done.fight, territory.kind);
      if (effect) afterFight(effect);
    } else {
      toast(line);
      if (effect) showEffect(effect);
    }
  }

  // A Cios or a Podcięcie (`kind`) on a defender of another guild's
  // territory (CONQUEST_BARS), or the territory taken once all three are
  // down (`foe` null).
  async function strikeFoe(territory, foe, kind) {
    const answer = await act(() => call('POST', '/api/guild/conquest/challenge', { territory: territory.id, defender: foe?.id, ...strikeBody(kind) }));
    checkGuildTodo({ now: true });
    show(answer.conquest);
    const { attack: done } = answer;
    const line = saidOf(done);
    const effect = guildFxOn() && { ...strikeEffect(foe ?? { hp: 0, maxHp: 0 }, done), kindId: territory.kind, copy: copyIndex(territory), foe: foe ? territory.defenders.findIndex((one) => one.id === foe.id) : -1 };
    if (done.fight) {
      playFight(filled(texts.defenderTitle, { name: foe.name }), line, done.fight, territory.kind);
      if (effect) afterFight(effect);
    } else {
      toast(line);
      if (effect) showEffect(effect);
    }
  }

  // A duel with a defender's echo.
  async function challenge(territory, echo) {
    const answer = await act(() => call('POST', '/api/guild/conquest/challenge', { territory: territory.id, defender: echo.id }));
    checkGuildTodo({ now: true });
    show(answer.conquest);
    playFight(filled(texts.duelTitle, { name: echo.name }), saidOf(answer.duel), answer.duel.fight, territory.kind);
    if (guildFxOn()) {
      const after = view.territories.find((one) => one.id === territory.id);
      afterFight({ ...duelEffect(answer.duel), kindId: territory.kind, copy: copyIndex(territory), echo: after ? after.defenders.findIndex((one) => one.id === echo.id) : -1 });
    }
  }

  // What a chest's loot came from: "zdobycie, 7,3 h władania, 2 ataki", a line
  // broken only after a comma.
  const counted = (count, forms) => filled(plural(count, ...forms), { count });
  const chestFrom = ({ takings, hours, attacks }) =>
    [
      takings > 0 && counted(takings, texts.chestFrom.takings),
      hours > 0 && filled(texts.chestFrom.hours, { hours: formatDecimal(Math.max(1, Math.floor(hours * 10)) / 10) }),
      attacks > 0 && counted(attacks, texts.chestFrom.attacks),
    ]
      .filter(Boolean)
      .map((one) => one.replaceAll(' ', '\u00a0'))
      .join(', ');
  // Which chest it is: its kind of territory and what its loot came from.
  const chestWords = (chest) => filled(texts.chestLine, { territory: chest.name, from: chestFrom(chest) });

  // A chest opened from its button (guild-chest-open.js); what it held is said
  // among the chests too, once its opening is over.
  async function claim(chest, button) {
    const from = chestSpot(button);
    const answer = await act(() => call('POST', '/api/guild/conquest/claim', { chest: chest.id }));
    checkGuildTodo({ now: true });
    opened = null;
    show(answer.conquest);
    const { held, text } = answer.chest;
    openGuildChest({ line: [chestWords(chest), chest.bonus && texts.chestBonus].filter(Boolean).join('. '), held, character: answer.character, empty: text, from }).then(() => {
      opened = text;
      if (!gone) render();
    });
  }

  // --- The effects (GUILD_FX, guild-fx.js) -----------------------------------

  // A strike's or a duel's effect, played once its territory shows again:
  // back from the fight's playback on a phone (openTerritory), else once
  // the playback closes, in the panel on a computer showing its territory
  // or on the territory's place on the map.
  function afterFight(effect) {
    pending = effect;
    afterSheet(() => {
      if (pending !== effect || gone) return;
      if (desktopLayout() && shown === effect.kindId) playPending(effect.kindId, panel);
      else {
        pending = null;
        fxPlace(root, effect.kindId, effect.kind === 'capture' ? 'gold' : 'hit');
      }
    });
  }

  // "Zajmij" (no fight): the territory shown anew with its effect, on a
  // phone in its sheet again.
  function showEffect(effect) {
    pending = effect;
    if (!desktopLayout()) openTerritory(effect.kindId);
    else if (shown === effect.kindId) playPending(effect.kindId, panel);
    else pending = null;
  }

  // The effect waiting for the territory `kindId`, played in `where` (its
  // sheet or the panel); a territory taken lights its place on the map too,
  // on a phone once its sheet closes.
  function playPending(kindId, where) {
    if (pending?.kindId !== kindId) return;
    const effect = pending;
    pending = null;
    fxConquestTerritory(where, effect);
    if (effect.kind !== 'capture') return;
    if (desktopLayout()) fxPlace(root, kindId, 'gold');
    else afterSheet(() => !gone && fxPlace(root, kindId, 'gold'));
  }

  // --- The board --------------------------------------------------------

  // A copy's mark on the plate: the crest of the guild that holds it, or a
  // free one's square (3461). The guild's own is stamped on the map as it
  // takes the territory (guild-fx.js fxPlace).
  function copyMark({ holder }) {
    if (!holder) return h('span', { class: 'conquest-pip conquest-pip--free' });
    const mark = crestMark(holder.crest, { guild: holder.tag });
    if (holder.own) mark?.classList.add('conquest-crest--ours');
    return mark;
  }

  // A territory's place on the map: its area tapped, its plate under it
  // with its name and the mark of every copy (1436 A).
  function place(kind) {
    const copies = copiesOf(kind.id);
    const count = (which) => copies.filter((territory) => stateOf(territory) === which).length;
    const [left, top, right, bottom] = kind.area;
    const label = filled(texts.plate, { name: kind.name, count: copies.length, free: count('free'), ours: count('ours') });
    const button = h(
      'button',
      {
        type: 'button',
        class: `conquest-place${ownOf(kind.id) ? ' conquest-place--ours' : ''}${shown === kind.id ? ' conquest-place--shown' : ''}`,
        'data-kind': kind.id,
        'aria-label': label,
        onClick: () => openTerritory(kind.id),
      },
      h(
        'span',
        { class: `conquest-plate${copies.some((territory) => territory.holder) ? ' conquest-plate--crest' : ''}`, 'aria-hidden': 'true' },
        h('span', { class: 'conquest-plate-name', text: kind.name }),
        h('span', { class: 'conquest-pips' }, copies.map(copyMark)),
        foePips(copies),
      ),
    );
    button.style.left = `${(left / BOARD_WIDTH) * 100}%`;
    button.style.top = `${(top / BOARD_HEIGHT) * 100}%`;
    button.style.width = `${((right - left) / BOARD_WIDTH) * 100}%`;
    button.style.height = `${((bottom - top) / BOARD_HEIGHT) * 100}%`;
    return button;
  }

  // The three defenders' bars of the copy the guild strikes, or of its own
  // one struck by another (CONQUEST_BARS), as small bars on its plate; of
  // several copies the one where the guild got the furthest.
  function foePips(copies) {
    if (!rules.defenderBars) return null;
    const left = (territory) => territory.defenders.reduce((sum, foe) => sum + (foe.gone ? 0 : foe.hp / foe.maxHp), 0);
    const struck = copies.filter((territory) => territory.assault && (territory.assault.started || (territory.holder.own && territory.assault.leader))).sort((a, b) => left(a) - left(b));
    return struck.length > 0 ? foeBars(struck[0].defenders.map((foe) => (foe.gone ? 0 : foe.hp / foe.maxHp))) : null;
  }
  const foeBars = (shares) =>
    h(
      'span',
      { class: 'conquest-foe-pips' },
      shares.map((share) => {
        const fillBar = h('span', { class: 'conquest-foe-pip-fill' });
        fillBar.style.width = `${share * 100}%`;
        return h('span', { class: 'conquest-foe-pip' }, fillBar);
      }),
    );

  const board = () => h('div', { class: `conquest-map conquest-map--${dayPart()}`, role: 'group', 'aria-label': texts.board }, ground, kinds.map(place));

  // The marks in words: a free territory's square, the guild's own crest, and
  // another guild's, one of those on the map.
  const legend = () => {
    const other = view.territories.find((territory) => territory.holder && !territory.holder.own)?.holder;
    const item = (mark, which) => h('span', { class: 'conquest-legend-item' }, mark, texts.legend[which]);
    return h(
      'p',
      { class: 'conquest-legend' },
      item(h('span', { class: 'conquest-pip conquest-pip--free' }), 'free'),
      view.guild && item(crestMark(view.guild.crest, { guild: view.guild.tag }), 'ours'),
      other && item(crestMark(other.crest, { guild: other.tag }), 'theirs'),
      rules.defenderBars && view.territories.some((territory) => territory.assault?.started || (territory.holder?.own && territory.assault?.leader)) && h('span', { class: 'conquest-legend-item' }, foeBars([1, 0.6, 0.2]), texts.legendBars),
    );
  };

  // The guild's territories, the character's attacks and loot of takings left
  // today, over the board, and why the guild cannot take territories, while it
  // cannot.
  function status() {
    if (!view.guild) return h('p', { class: 'conquest-status muted', text: texts.noGuild });
    return h(
      'div',
      { class: 'conquest-status' },
      h('span', { class: 'conquest-status-item' }, icon('banner', { size: 16 }), filled(texts.held, { held: held(), max: rules.maxHeld })),
      h('span', { class: 'conquest-status-item' }, icon('swords', { size: 16 }), filled(texts.attacksLeft, { left: view.attacks.left, perDay: view.attacks.perDay })),
      h('span', { class: 'conquest-status-item' }, icon('coffer', { size: 16 }), filled(texts.takingsLeft, { left: view.takings.left, perDay: view.takings.perDay })),
      !view.guild.qualifies && h('span', { class: 'conquest-status-note', text: filled(texts.notQualified, { count: rules.minActive, days: rules.activeDays, active: view.guild.active }) }),
    );
  }

  const heading = () => h('div', { class: 'conquest-heading' }, h('h2', { class: 'conquest-title', text: texts.title }), h('p', { class: 'conquest-lead muted', text: texts.lead }));

  // --- A territory ------------------------------------------------------

  // A held copy's clock: how long it has been held and how long it has left
  // of its 24 hours; and on a copy too many of its kind that it goes from
  // the map then, and to another guild that taking it brings no more time.
  function clockLines(territory, now) {
    return [
      h('p', { class: 'conquest-copy-line', text: filled(territory.holder.own ? texts.ownSince : texts.heldSince, { time: span(now - territory.since) }) }),
      h('p', { class: 'conquest-copy-line', text: filled(texts.endsIn, { time: span(territory.endsAt - now) }) }),
      territory.surplus && h('p', { class: 'conquest-copy-line conquest-surplus', text: [texts.surplus, !territory.holder.own && texts.surplusTake].filter(Boolean).join(' ') }),
    ];
  }

  // The 24 hours of a held copy as a bar, with the mark of the bonus at 12.
  function holdBar(territory, now) {
    const whole = territory.endsAt - territory.since;
    const share = Math.max(0, Math.min(1, (now - territory.since) / whole));
    const bar = h('span', { class: 'conquest-hold-fill' });
    bar.style.width = `${share * 100}%`;
    // A surplus copy taken late in its time ends before the bonus comes.
    const never = territory.bonusAt > territory.endsAt;
    const mark = never ? null : h('span', { class: 'conquest-hold-mark' });
    if (mark) mark.style.left = `${((territory.bonusAt - territory.since) / whole) * 100}%`;
    const reached = now >= territory.bonusAt;
    return h(
      'div',
      { class: 'conquest-hold' },
      h('span', { class: 'conquest-hold-track', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': rules.holdHours, 'aria-valuenow': Math.floor((now - territory.since) / HOUR) }, bar, mark),
      h('span', { class: `conquest-hold-bonus${reached ? ' conquest-hold-bonus--reached' : ''}`, text: reached ? texts.bonusReached : never ? texts.bonusNever : filled(texts.bonusIn, { time: span(territory.bonusAt - now) }) }),
    );
  }

  // How the race for a free copy stands (1435 B): how many other guilds
  // strike its guardian, and how much of its bar the best of them has
  // knocked off.
  function raceLine(race) {
    if (race.others === 0) return h('p', { class: 'conquest-race', text: texts.raceNone });
    const [one, few, many] = texts.raceForms;
    return h(
      'p',
      { class: 'conquest-race conquest-race--on' },
      icon('swords', { size: 14 }),
      filled(texts.raceOthers, { count: race.others, guilds: plural(race.others, one, few, many), percent: Math.floor(race.leader * 100) }),
    );
  }

  // The guardian of a free copy, the guild's own bar of it, the race and
  // the attack.
  function guardianPart(territory) {
    const { guardian } = territory;
    const bar = h('div', { class: 'meter-fill' });
    bar.style.width = `${guardian.maxHp > 0 ? Math.max(0, Math.min(1, guardian.hp / guardian.maxHp)) * 100 : 0}%`;
    const blocked = takeBlock(territory.kind);
    const empty = guardian.started && guardian.hp <= 0;
    const strike = view.strike && { ...view.strike, undercuts: territory.undercuts ?? view.strike.undercuts };
    return [
      h(
        'div',
        { class: 'conquest-guardian' },
        h('span', { class: 'conquest-guardian-art' }, monsterSprite(guardian.monsterId)),
        h(
          'div',
          { class: 'conquest-guardian-who' },
          h('p', { class: 'conquest-guardian-name', text: filled(texts.guardian, { name: guardian.name }) }),
          h('p', { class: 'muted', text: filled(texts.level, { level: guardian.level }) }),
        ),
      ),
      h(
        'div',
        { class: 'meter meter--hp conquest-bar' },
        h('div', { class: 'meter-label' }, h('span', { text: guardian.started ? texts.bar : texts.barNew }), h('span', { class: 'meter-value', text: filled(texts.barLine, { hp: formatNumber(guardian.hp), max: formatNumber(guardian.maxHp) }) })),
        h('div', { class: 'meter-track', role: 'progressbar', 'aria-label': texts.bar, 'aria-valuemin': 0, 'aria-valuemax': guardian.maxHp, 'aria-valuenow': guardian.hp }, bar),
      ),
      raceLine(territory.race),
      h('p', { class: 'conquest-note muted', text: texts.race }),
      blocked
        ? h('p', { class: 'conquest-note conquest-note--blocked', text: blocked })
        : empty
          ? h('button', { type: 'button', class: 'button button--system conquest-act', text: texts.occupy, onClick: (event) => withButton(event.currentTarget, () => attack(territory, 'strike')) })
          : strike && [
              h('p', { class: 'conquest-attacks', text: [filled(texts.attacksLeft, { left: view.attacks.left, perDay: view.attacks.perDay }), view.attacks.left === 0 && texts.newAttacks].filter(Boolean).join('. ') }),
              classDayPart(strike),
              guardian.started && undercutsPart(strike),
              attackChoice(strike, { disabled: view.attacks.left === 0, onAttack: (kind) => attack(territory, kind) }),
            ],
    ];
  }

  // Why the character's guild cannot challenge a held copy now, or null.
  // Without `attacks`, the attacks left today do not count (the choice of
  // the attack shows them itself).
  function challengeBlock(territory, now, { attacks = true } = {}) {
    if (territory.shieldUntil > now) return texts.shielded;
    const blocked = takeBlock(territory.kind);
    if (blocked) return blocked;
    if (attacks && view.attacks.left === 0) return [filled(texts.attacksLeft, { left: 0, perDay: view.attacks.perDay }), texts.newAttacks].join('. ');
    return null;
  }

  // How far the furthest of the guilds that strike the guild's own
  // territory has got, and how many more strike it (CONQUEST_BARS).
  const assaultLine = ({ leader, others }) => [
    tagAndCrest(leader.tag, leader.crest),
    ' ',
    h('span', { text: [`${leader.name} ${filled(texts.ownAssault, { percent: Math.max(1, Math.floor(leader.share * 100)) })}`, others > 0 && filled(texts.ownAssaultMore, { count: others })].filter(Boolean).join(' ') }),
  ];

  // A defender of a held copy (CONQUEST_BARS): its portrait, name and level
  // and its HP bar, as the guardian's; `pick` where it may be the target.
  function foeRow(foe, { pick = null } = {}) {
    if (foe.gone) {
      return h('li', { class: 'conquest-foe conquest-foe--down' }, h('span', { class: 'conquest-foe-face' }, icon('person', { size: 24 })), h('span', { class: 'conquest-foe-who' }, h('span', { class: 'conquest-foe-name muted', text: texts.echoGone })));
    }
    const bar = h('span', { class: 'meter-fill' });
    bar.style.width = `${foe.maxHp > 0 ? Math.max(0, Math.min(1, foe.hp / foe.maxHp)) * 100 : 0}%`;
    const parts = [
      h('span', { class: 'conquest-foe-face' }, portraitFace(foe.classId, foe.appearance, { skin: foe.skin, evolution: foe.evolution }) ?? icon('person', { size: 24 })),
      h(
        'span',
        { class: 'conquest-foe-who' },
        h('span', { class: 'conquest-foe-line' }, h('span', { class: 'conquest-foe-name', text: foe.name }), foe.broken && h('span', { class: 'conquest-foe-beaten' }, icon('check', { size: 14 }), texts.beatenForms[foe.appearance] ?? texts.beatenForms.male)),
        h(
          'span',
          { class: 'meter meter--hp conquest-bar' },
          h('span', { class: 'meter-label' }, h('span', { text: filled(texts.level, { level: foe.level }) }), h('span', { class: 'meter-value', text: filled(texts.barLine, { hp: formatNumber(foe.hp), max: formatNumber(foe.maxHp) }) })),
          h('span', { class: 'meter-track', role: 'progressbar', 'aria-label': filled(texts.defenderBar, { name: foe.name }), 'aria-valuemin': 0, 'aria-valuemax': foe.maxHp, 'aria-valuenow': foe.hp }, bar),
        ),
      ),
    ];
    const kind = `conquest-foe${foe.broken ? ' conquest-foe--down' : ''}`;
    if (!pick || foe.broken) return h('li', { class: kind }, parts);
    return h('li', { class: `${kind} conquest-foe--open` }, h('button', { type: 'button', class: 'conquest-foe-pick', 'data-foe': foe.id, onClick: () => pick(foe) }, parts));
  }

  // The six who knocked off the most, the character's own always among them.
  const shownHits = (hits) => {
    const own = hits.findIndex((hit) => hit.own);
    return own < 6 ? hits.slice(0, 6) : [...hits.slice(0, 5), hits[own]];
  };

  // The defenders of a held copy with their HP bars (CONQUEST_BARS): the
  // guild's own as the furthest of the guilds striking them left them;
  // another guild's to strike as the guardian is: the target picked by a
  // tap (the first one standing at first), the race and who of the guild
  // knocked off how much.
  function foesPart(territory, now) {
    const { defenders, assault } = territory;
    const own = territory.holder.own;
    const beaten = defenders.filter((foe) => foe.broken).length;
    const heading = h('div', { class: 'conquest-foes-head' }, h('h4', { class: 'conquest-subtitle', text: own ? texts.ownDefenders : texts.defenders }), (!own || beaten > 0) && h('span', { class: 'conquest-foes-count', text: filled(texts.brokenCount, { broken: beaten, total: defenders.length }) }));
    if (own) {
      return h(
        'div',
        { class: 'conquest-defenders' },
        heading,
        h('ul', { class: 'conquest-foes' }, defenders.map((foe) => foeRow(foe))),
        assault.leader ? h('p', { class: 'conquest-race conquest-race--on conquest-assault' }, icon('swords', { size: 14 }), h('span', {}, assaultLine(assault))) : h('p', { class: 'conquest-race', text: texts.ownQuiet }),
      );
    }
    const standing = defenders.filter((foe) => !foe.broken);
    const blocked = challengeBlock(territory, now, { attacks: false });
    const strike = view.strike && { ...view.strike, undercuts: territory.undercuts ?? view.strike.undercuts };
    const open = !blocked && strike && standing.length > 0;
    const list = h('ul', { class: 'conquest-foes' });
    const target = h('div', { class: 'conquest-target' });
    const pick = (foe) => {
      targets.set(territory.id, foe.id);
      for (const button of list.querySelectorAll('.conquest-foe-pick')) button.setAttribute('aria-pressed', String(Number(button.dataset.foe) === foe.id));
      fill(
        target,
        h('p', { class: 'conquest-target-name' }, icon('swords', { size: 16 }), filled(texts.pick, { name: foe.name })),
        attackChoice(strike, { disabled: view.attacks.left === 0, onAttack: (kind) => strikeFoe(territory, foe, kind) }),
      );
    };
    list.append(...defenders.map((foe) => foeRow(foe, { pick: open ? pick : null })));
    if (open) pick(standing.find((foe) => foe.id === targets.get(territory.id)) ?? standing[0]);
    const [one, few, many] = texts.raceForms;
    return h(
      'div',
      { class: 'conquest-defenders' },
      heading,
      list,
      assault.hits.length > 0 &&
        h(
          'p',
          { class: 'conquest-hits' },
          h('span', { class: 'conquest-hits-label', text: texts.hits }),
          shownHits(assault.hits).map((hit) => h('span', { class: `conquest-hit${hit.own ? ' conquest-hit--own' : ''}`, text: filled(texts.hit, { name: hit.own ? texts.you : hit.name, percent: Math.max(1, Math.round(hit.share * 100)) }) })),
        ),
      assault.others > 0 &&
        h('p', { class: 'conquest-race conquest-race--on' }, icon('swords', { size: 14 }), filled(texts.assaultOthers, { count: assault.others, guilds: plural(assault.others, one, few, many), percent: Math.floor(assault.leader * 100) })),
      h('p', { class: 'conquest-note muted', text: texts.defendersLead }),
      blocked
        ? h('p', { class: 'conquest-note conquest-note--blocked', text: blocked })
        : assault.cleared
          ? h('button', { type: 'button', class: 'button button--system conquest-act', text: texts.occupy, onClick: (event) => withButton(event.currentTarget, () => strikeFoe(territory, null, 'strike')) })
          : open && [
              h('p', { class: 'conquest-attacks', text: [filled(texts.attacksLeft, { left: view.attacks.left, perDay: view.attacks.perDay }), view.attacks.left === 0 && texts.newAttacks].filter(Boolean).join('. ') }),
              classDayPart(strike),
              assault.started && undercutsPart(strike),
              target,
            ],
    );
  }

  // The defenders' echoes of a held copy: another guild's with "Wyzwij" and
  // those the character's guild has broken; its own as they stand. An echo
  // of a character since removed stands no more.
  function defendersPart(territory, now) {
    const own = territory.holder.own;
    const blocked = own ? null : challengeBlock(territory, now);
    const broken = territory.defenders.filter((echo) => echo.broken).length;
    const echoRow = (echo) =>
      echo.gone
        ? h('li', { class: 'conquest-echo conquest-echo--broken' }, h('span', { class: 'conquest-echo-face' }, icon('person', { size: 20 })), h('span', { class: 'conquest-echo-who' }, h('span', { class: 'conquest-echo-name muted', text: texts.echoGone })))
        : h(
            'li',
            { class: `conquest-echo${echo.broken ? ' conquest-echo--broken' : ''}` },
            h('span', { class: 'conquest-echo-face' }, portraitFace(echo.classId, echo.appearance, { skin: echo.skin, evolution: echo.evolution }) ?? icon('person', { size: 20 })),
            h('span', { class: 'conquest-echo-who' }, h('span', { class: 'conquest-echo-name', text: echo.name }), h('span', { class: 'conquest-echo-level muted', text: filled(texts.level, { level: echo.level }) })),
            own
              ? null
              : echo.broken
                ? h('span', { class: 'conquest-echo-broken' }, icon('check', { size: 14 }), texts.broken)
                : h('button', {
                    type: 'button',
                    class: 'button button--system button--small conquest-challenge',
                    text: texts.challenge,
                    disabled: Boolean(blocked),
                    onClick: (event) => withButton(event.currentTarget, () => challenge(territory, echo)),
                  }),
          );
    return h(
      'div',
      { class: 'conquest-defenders' },
      h('h4', { class: 'conquest-subtitle', text: own ? texts.ownDefenders : texts.defenders }),
      h('p', { class: 'conquest-note muted', text: own ? texts.ownDefendersLead : texts.defendersLead }),
      h('ul', { class: 'conquest-echoes' }, territory.defenders.map(echoRow)),
      !own && h('p', { class: 'conquest-copy-line', text: filled(texts.brokenCount, { broken, total: territory.defenders.length }) }),
      blocked && h('p', { class: 'conquest-note conquest-note--blocked', text: blocked }),
    );
  }

  function copyPart(territory, now) {
    const which = stateOf(territory);
    const holder =
      which === 'free'
        ? h('span', { class: 'conquest-holder', text: texts.system })
        : which === 'ours'
          ? h('span', { class: 'conquest-holder' }, texts.yours, tagAndCrest(territory.holder.tag, territory.holder.crest))
          : h('span', { class: 'conquest-holder' }, tagAndCrest(territory.holder.tag, territory.holder.crest), h('span', { text: territory.holder.name }));
    const shielded = which !== 'free' && territory.shieldUntil > now;
    return h(
      'li',
      { class: `conquest-copy conquest-copy--${which}` },
      h('div', { class: 'conquest-copy-head' }, h('span', { class: `conquest-pip conquest-pip--${which}`, 'aria-hidden': 'true' }), h('h3', { class: 'conquest-copy-title', text: territory.name }), holder),
      shielded && h('p', { class: 'conquest-shield' }, icon('shield', { size: 14 }), filled(texts.shield, { time: span(territory.shieldUntil - now) })),
      which === 'free' ? guardianPart(territory) : [clockLines(territory, now), which === 'ours' && holdBar(territory, now), rules.defenderBars ? foesPart(territory, now) : defendersPart(territory, now)],
    );
  }

  // Why a taking of `kindId` brings the character no loot of its own any more
  // today (4032-A), or null.
  const takingGone = (kindId) => (view.takings.kinds.includes(kindId) ? texts.takingGone : view.takings.left === 0 ? filled(texts.takingsSpent, { perDay: view.takings.perDay }) : null);

  // The loot of a kind at the character's level: for the taking, an hour held
  // and a whole hold with its taking, for an attack, and the bonus after
  // bonusHours in a row.
  function lootPart(kind) {
    const loot = view.loot[kind.id];
    const { bonus } = loot;
    const { shares } = rules;
    const odds = loot.hourly.find((entry) => entry.odds)?.odds;
    const gone = view.guild && takingGone(kind.id);
    return h(
      'section',
      { class: 'conquest-loot' },
      h('h4', { class: 'conquest-subtitle', text: texts.brings }),
      h(
        'table',
        { class: 'conquest-loot-table' },
        h('thead', {}, h('tr', {}, h('th', { scope: 'col' }), h('th', { scope: 'col', text: texts.perTaking }), h('th', { scope: 'col', text: texts.perHour }), h('th', { scope: 'col', text: texts.perDay }))),
        h(
          'tbody',
          {},
          loot.hourly.map((entry) =>
            h(
              'tr',
              {},
              h('th', { scope: 'row' }, h('span', { class: 'conquest-loot-name' }, lootArt(entry), h('span', { text: entry.name }))),
              h('td', { text: amount(entry.count * shares.taking) }),
              h('td', { text: amount(entry.count * shares.hour) }),
              h('td', { text: amount(entry.count * rules.holdHours) }),
            ),
          ),
        ),
      ),
      gone && h('p', { class: 'conquest-note conquest-note--gone', text: gone }),
      odds && h('p', { class: 'conquest-note' }, filled(texts.pieceOdds, { odds: '' }), oddsLine(odds)),
      // The Skarbiec's Time Points (#535): sure in a whole day's loot, a chance
      // of them in the taking's.
      kind.timePoints &&
        h('p', { class: 'conquest-note', text: filled(texts.timePointsChance, { chance: formatNumber(Math.round((kind.timePoints.chance * shares.taking * 100) / rules.holdHours)), min: kind.timePoints.min, max: kind.timePoints.max }) }),
      h('p', { class: 'conquest-note', text: texts.attackLine }),
      h('p', { class: 'conquest-note muted', text: filled(texts.levelNote, { level: view.level }) }),
      loot.known && h('p', { class: 'conquest-note muted', text: filled(texts.knownNote, { profession: loot.known.profession, level: loot.known.level }) }),
      h(
        'div',
        { class: 'conquest-bonus' },
        h('h4', { class: 'conquest-subtitle', text: filled(texts.bonus, { hours: rules.bonusHours }) }),
        bonus.rare && [h('p', {}, filled(texts.bonusRare, { odds: '' }), oddsLine(bonus.rare)), !bonus.rare.some((one) => one.rarity === 'mythic') && h('p', { class: 'conquest-note muted', text: texts.rareLater })],
        bonus.items && h('ul', { class: 'conquest-bonus-items' }, bonus.items.map((entry) => h('li', { class: 'conquest-loot-name' }, lootArt(entry), h('span', { text: pieceText(entry, entry.count) })))),
        bonus.hours &&
          h(
            'p',
            { class: 'conquest-loot-name' },
            lootArt(loot.hourly[0]),
            h('span', { text: `${texts.bonusHours}: ${loot.hourly.map((entry) => pieceText(entry, entry.count * bonus.hours, amount)).join(', ')}` }),
          ),
      ),
    );
  }

  // A territory: its picture, name and loot in words, its copies and its
  // loot at the character's level.
  function territoryPart(kindId, { back = false } = {}) {
    const kind = kindById.get(kindId);
    const now = serverNow();
    return h(
      'div',
      { class: 'conquest-territory' },
      back && h('button', { type: 'button', class: 'button button--world button--small step-back', onClick: () => showPanel(null) }, icon('back', { size: 18 }), texts.summary),
      h(
        'div',
        { class: 'conquest-territory-head' },
        thumb(kind, 72),
        h('div', { class: 'conquest-territory-who' }, h('h2', { class: 'card-title', text: kind.name }), h('p', { class: 'muted', text: kind.description }), h('p', { class: 'conquest-territory-loot', text: filled(texts.loot, { loot: kind.loot }) })),
      ),
      h(
        'ul',
        { class: 'conquest-copies' },
        copiesOf(kindId).map((territory) => copyPart(territory, now)),
      ),
      lootPart(kind),
    );
  }

  // --- The guild's part -----------------------------------------------------

  // What the members have gathered for the hours of a held copy so far: whole
  // hours times an hour's loot, whole pieces. The taking's came at once.
  const gathered = (territory, now) => {
    const hours = Math.floor((now - territory.since) / HOUR) * rules.shares.hour;
    return view.loot[territory.kind].hourly.map((entry) => ({ ...entry, count: Math.floor(entry.count * hours) })).filter((entry) => entry.count > 0);
  };

  // How full a chest is that cannot be opened yet.
  function chestFill(chest) {
    const percent = Math.max(1, Math.min(99, Math.floor((chest.loot / rules.shares.least) * 100)));
    const bar = h('span', { class: 'conquest-chest-full' });
    bar.style.width = `${percent}%`;
    const words = filled(texts.chestWait, { percent });
    return h('p', { class: 'conquest-chest-wait' }, h('span', { class: 'conquest-chest-track', role: 'progressbar', 'aria-label': words, 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': percent }, bar), h('span', { text: words }));
  }

  // The character's chests: those with enough in them to open first, then the
  // ones that wait for more of their kind, with what that means.
  function chestsPart() {
    if (view.chests.length === 0 && !opened) return null;
    // The chest's pictures, on hand before it is opened.
    if (view.chests.some((chest) => chest.ready)) preloadGateChest();
    return h(
      'div',
      { class: 'conquest-chests' },
      h('h3', { class: 'conquest-subtitle', text: texts.chests }),
      opened && h('p', { class: 'conquest-opened', text: opened }),
      view.chests.map((chest) => {
        const kind = kindById.get(chest.kind);
        return h(
          'div',
          { class: `conquest-chest${chest.ready ? '' : ' conquest-chest--waiting'}` },
          kind && thumb(kind, 40),
          h(
            'div',
            { class: 'conquest-chest-body' },
            h('p', { class: 'conquest-chest-line', text: chest.name }),
            h('p', { class: 'conquest-chest-from', text: chestFrom(chest) }),
            chest.bonus && h('p', { class: 'conquest-chest-bonus', text: texts.chestBonus }),
            !chest.ready && chestFill(chest),
          ),
          chest.ready && h('button', { type: 'button', class: 'button button--system button--small', text: texts.chestOpen, onClick: ({ currentTarget: button }) => withButton(button, () => claim(chest, button)) }),
        );
      }),
      view.chests.some((chest) => !chest.ready) && h('p', { class: 'conquest-note muted', text: texts.chestsNote }),
    );
  }

  function summary() {
    const now = serverNow();
    const ours = view.territories.filter((territory) => territory.holder?.own);
    const free = Math.max(0, rules.maxHeld - ours.length);
    return h(
      'section',
      { class: 'card conquest-summary', 'aria-labelledby': 'conquest-summary-title' },
      h('h2', { class: 'card-title', id: 'conquest-summary-title', text: texts.summary }),
      !view.guild && h('p', { class: 'muted', text: texts.noGuild }),
      view.guild &&
        h(
          'ul',
          { class: 'conquest-slots' },
          ours.map((territory) => {
            const kind = kindById.get(territory.kind);
            const got = gathered(territory, now);
            return h(
              'li',
              { class: 'conquest-slot' },
              h('button', { type: 'button', class: 'conquest-slot-thumb', 'aria-label': territory.name, onClick: () => openTerritory(territory.kind) }, thumb(kind, 56)),
              h(
                'div',
                { class: 'conquest-slot-body' },
                h('h3', { class: 'conquest-copy-title', text: territory.name }),
                clockLines(territory, now),
                holdBar(territory, now),
                territory.assault?.leader && h('p', { class: 'conquest-race conquest-race--on conquest-assault' }, icon('swords', { size: 14 }), h('span', {}, assaultLine(territory.assault))),
                got.length > 0 &&
                  h(
                    'div',
                    { class: 'conquest-collected' },
                    h('span', { class: 'conquest-collected-title', text: texts.collected }),
                    h('span', { class: 'conquest-collected-items' }, got.map((entry) => h('span', { class: 'conquest-loot-name' }, lootArt(entry), h('span', { text: pieceText(entry, entry.count) })))),
                  ),
              ),
            );
          }),
          Array.from({ length: free }, () =>
            h(
              'li',
              { class: 'conquest-slot conquest-slot--free' },
              h('span', { class: 'conquest-slot-empty', 'aria-hidden': 'true' }, icon('plus', { size: 18 })),
              h('div', { class: 'conquest-slot-body' }, h('h3', { class: 'conquest-copy-title', text: texts.slotFree }), h('p', { class: 'conquest-copy-line muted', text: texts.slotFreeLine })),
            ),
          ),
        ),
      chestsPart(),
      howButton({ label: texts.title, rules: texts.how }),
    );
  }

  // --- The page ---------------------------------------------------------------

  const panel = h('div', { class: 'conquest-panel' });
  function showPanel(kindId) {
    shown = kindId;
    fill(panel, kindId ? territoryPart(kindId, { back: true }) : summary());
    for (const element of root.querySelectorAll('.conquest-place')) element.classList.toggle('conquest-place--shown', element.dataset.kind === kindId);
  }

  // A territory: on a computer in the panel beside the board, on a phone in
  // a sheet over the page.
  function openTerritory(kindId) {
    if (!desktopLayout()) {
      const sheet = openSheet(territoryPart(kindId));
      playPending(kindId, sheet);
      return;
    }
    showPanel(kindId);
    // The panel's top in sight when the page was scrolled past it.
    const bar = document.querySelector('.topbar')?.getBoundingClientRect().bottom ?? 0;
    const top = panel.getBoundingClientRect().top;
    if (top < bar) window.scrollBy(0, top - bar - 12);
    playPending(kindId, panel);
  }

  function render() {
    fill(root, h('div', { class: 'conquest-view' }, h('div', { class: 'conquest-head' }, heading(), status()), h('div', { class: 'conquest-board' }, board(), legend()), panel));
    showPanel(desktopLayout() ? shown : null);
    fitBoard();
  }

  // A plate by the map's edge moves inwards, so its name shows whole, as the
  // Osada's names do, and two plates side by side move apart, so neither
  // covers the other on a narrow map (--plate-shift, styles.css). Each ends on
  // a whole pixel of the screen (--plate-lift), so that every pixel of the
  // crests on it is an equal square (crest.js).
  function keepPlates() {
    const map = root.querySelector('.conquest-map');
    if (!map) return;
    const box = map.getBoundingClientRect();
    const margin = Math.max(4, box.width * PLATE_MARGIN);
    const plates = [...map.querySelectorAll('.conquest-plate')];
    for (const plate of plates) for (const name of ['--plate-shift', '--plate-lift']) plate.style.setProperty(name, '0px');
    const items = plates.map((plate) => ({ plate, rect: plate.getBoundingClientRect(), shift: 0 }));
    const left = (item) => item.rect.left + item.shift;
    const right = (item) => item.rect.right + item.shift;
    const inside = (item) => {
      if (left(item) < box.left + margin) item.shift += box.left + margin - left(item);
      else if (right(item) > box.right - margin) item.shift -= right(item) - (box.right - margin);
    };
    items.forEach(inside);
    for (let round = 0; round < 4; round += 1) {
      let moved = false;
      for (const [index, one] of items.entries()) {
        for (const other of items.slice(index + 1)) {
          if (one.rect.top >= other.rect.bottom || other.rect.top >= one.rect.bottom) continue;
          const [first, second] = left(one) <= left(other) ? [one, other] : [other, one];
          const overlap = right(first) + PLATE_GAP - left(second);
          if (overlap <= 0) continue;
          first.shift -= overlap / 2;
          second.shift += overlap / 2;
          moved = true;
        }
      }
      items.forEach(inside);
      if (!moved) break;
    }
    const pixels = screenPixels();
    const whole = (value) => Math.round(value * pixels) / pixels - value;
    for (const item of items) {
      item.plate.style.setProperty('--plate-shift', `${item.shift + whole(left(item))}px`);
      item.plate.style.setProperty('--plate-lift', `${whole(item.rect.top)}px`);
    }
  }

  // On a computer the board fits the screen's height under the Namiot
  // Wojenny's heading and tabs, shrunk evenly, with SIDE_MIN beside it, as
  // the Osada's and the gród's.
  function fitBoard() {
    const viewBox = root.querySelector('.conquest-view');
    const map = root.querySelector('.conquest-map');
    if (viewBox && map && desktopLayout()) {
      const page = root.closest('.screen--game');
      const below = (page ? parseFloat(getComputedStyle(page).paddingBottom) || 0 : 0) + 40;
      const room = window.innerHeight - (viewBox.getBoundingClientRect().top + window.scrollY) - below;
      const beside = viewBox.clientWidth - SIDE_GAP - SIDE_MIN;
      viewBox.style.setProperty('--board-fit', `${Math.floor(Math.max(288, Math.min((room * BOARD_WIDTH) / BOARD_HEIGHT, beside)))}px`);
    }
    // The plates once the board has its size.
    requestAnimationFrame(keepPlates);
  }

  load().then(() => {
    // The plates' letters come with the fonts.
    document.fonts?.ready.then(() => !gone && fitBoard());
  });
  // The map anew every minute: the clocks move on and other guilds strike.
  const ticker = setInterval(load, 60000);
  const stopLayout = onLayoutChange(() => view && render());
  window.addEventListener('resize', fitBoard);
  return {
    unmount() {
      gone = true;
      clearInterval(ticker);
      stopLayout();
      watching?.stop();
      window.removeEventListener('resize', fitBoard);
      root.remove();
    },
  };
}
