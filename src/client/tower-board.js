// The Wieże as a board (screens/towers.js; DECISIONS.md, "Nowe Wieże:
// przebudowa", 4; the author, 2.12.2026: „i tez niech ta Wieza bedzie
// osobną planszą”, the outside look in 1408 A): one tall tower from PixelLab
// (tower-board-art.js), floor 1 at the bottom and the top floor open
// (src/server/towers.js, `open`: 1000 at first, a hundred more each month)
// high above, over it the floors to come in the mist with the day the next
// hundred open. Each floor is one tile of the tower with its window and its
// plate: its number, a check once won, and the marks of an elite (a star),
// a champion with its guard (a crown), several champions at once (a crown
// with their number) and the chest (a coffer). The character stands at its
// next floor, lit, and the board opens on it; "Twoje piętro" brings it back
// once it is out of sight.
//
// The floors are many, so only those in sight and a few past it are on the
// page, drawn anew as the board scrolls; the tower itself is one picture
// repeated down the board. The floors' lineups (GET /api/towers/floors, the
// same for everyone) come a hundred at a time, those around the part in
// sight first, and are kept: until a hundred has come, its plates take
// their marks from the floors' rules (GET /api/towers). A tap on a floor
// shows what waits on it: its level, its creatures with their sprites,
// names, levels and ranks, what waits there and what a win pays (the
// System's strength, the chest and the trophy not taken yet, the gold and
// the materials), and on the next floor the way in, the real one (POST
// /api/towers/enter, whose report opens at once); in a sheet on a phone and
// in the panel beside the board on a computer, which stays in sight. On a
// phone "Wejdź" stands in the board's bar too, under the switch of the
// Wieża Solo and the Wieża Przymierzy, the same floors with a climb each.
// While the character is on an exploration, or its report waits, the
// towers wait for it, and the way in says so.
//
// On a computer the heading with "Powrót" to the Walka stands beside the board,
// so the board takes the screen's whole height; on a phone they stand over
// it, and the board is as tall as the screen between its bars, the tower's
// summary and its rules under it. The narrator's Wieże chapter points at
// the board, the character's floor of the Wieża Solo and the Wieża
// Przymierzy's switch (narrator.js). The words are in the page's language.

import { monsterSprite, portraitFace, walkerSheet } from './art.js';
import { fill, h, icon } from './dom.js';
import { countOf, dateFormat, formatDecimal, formatNumber } from './format.js';
import { t } from './i18n.js';
import { desktopLayout, onLayoutChange } from './layout-mode.js';
import { motionOn } from './motion.js';
import { partRow } from './part-row.js';
import { activityFinished, call, reportCache, state } from './state.js';
import { TOWER_TILE as TILE } from './tower-board-art.js';
import { howItWorks, openSheet, systemLink, systemPanel, withButton } from './ui.js';

// The tile over the top floor: the floors to come, fading into the mist;
// one, so that the top floor's plate shows under the words on a short
// phone.
const CAP = 1;
// The tile under floor 1: the tower's foot, fading into the dark.
const BASE = 1;
// Floors asked for at once: the most the server gives (FLOORS_AT_ONCE).
const CHUNK = 100;
// Floors drawn past each edge of the board's view.
const AROUND = 2;
// The character on its floor: its walk's first frame (128 px in the sheet)
// this many board pixels a side, its feet at this share of the frame down.
const FIGURE = 64;
const FEET = 0.95;
// The board's lowest height (so that on the smallest phone it still fits
// between the bars), and the gap kept under it.
const LOWEST = 240;
const BELOW = 16;
const HOUR = 3600000;

// A page's custom property in pixels, 0 where the page has none.
const cssPixels = (name) => parseFloat(getComputedStyle(document.documentElement).getPropertyValue?.(name)) || 0;

export function mountTowerBoard(container, { navigate, heading }) {
  let view = null;
  let towerId = 'solo';
  // The floor shown in the panel beside the board (a computer's).
  let selected = null;
  // The tower's pixels to the tile's: 2 on a big computer screen, else 1,
  // so that the pixels stay sharp.
  let scale = 1;
  let gone = false;
  let queued = false;
  // The window's width when a phone's board was last made as tall as the
  // screen (fit).
  let fittedWidth = null;
  // The lineups by the first floor of their hundred: as asked for, and as
  // come.
  const asked = new Map();
  const lineups = new Map();
  // The floors on the page now, by number.
  const drawn = new Map();
  // The way into the Wieża Przymierzy where the character may choose it:
  // with its Przymierze or with its companions alone (#325). With the
  // Przymierze on every opening of the board, as every way out on an
  // exploration (0.6.2).
  let way = 'party';
  // The chances to win the next floor (GET /api/towers/chance) by the
  // tower, the way and the floor, null where none came; asked for once
  // each, as their sample fights take the server a moment.
  const chances = new Map();
  const asking = new Set();

  const tower = () => view.towers.find((one) => one.id === towerId) ?? view.towers[0];
  const opened = () => view.open.floors;
  const tileHeight = () => TILE.height * scale;
  const floorTop = (floor) => (CAP + opened() - floor) * tileHeight();
  const floorAt = (y) => opened() - (Math.floor(y / tileHeight()) - CAP);
  // The character's floor: the one its climb goes on at.
  const ownFloor = () => tower().top;
  const statusOf = (floor) => (floor <= tower().best ? 'cleared' : floor === tower().top ? 'next' : 'ahead');
  // Whether the character may choose the way in (#325): players of its
  // Przymierze beside it, and companions who could go instead (`alone`).
  const choosing = () => Boolean(tower().alone);
  const wayNow = () => (choosing() ? way : 'party');
  // Those who go in the way chosen and why they may not go in (`missing`).
  const climb = () => {
    const own = tower();
    return wayNow() === 'companions' ? { partners: [], companions: own.alone.companions, missing: own.alone.missing } : own;
  };
  const chanceKey = () => `${tower().id}:${wayNow()}:${tower().top}`;
  const startOf = (floor) => Math.floor((floor - 1) / CHUNK) * CHUNK + 1;
  const lineupNow = (floor) => lineups.get(startOf(floor))?.get(floor) ?? null;

  // A floor's kind and marks: from its lineup once come, else from the
  // floors' rules (towerKind in the engine): several champions every
  // bossEvery floor, a champion with its guard every championEvery (with
  // the elite on every eliteEvery), an elite every eliteEvery, the chest
  // every chestEvery. Several champions' number only with the lineup.
  function marksOf(floor) {
    const lineup = lineupNow(floor);
    if (lineup) {
      return {
        kind: lineup.kind,
        champions: lineup.members.filter((member) => member.champion).length,
        elite: lineup.members.some((member) => member.elite),
        chest: lineup.chest,
      };
    }
    const kind = floor % view.bossEvery === 0 ? 'boss' : floor % view.championEvery === 0 ? 'champion' : floor % view.eliteEvery === 0 ? 'elite' : 'regular';
    return { kind, champions: kind === 'champion' ? 1 : 0, elite: kind === 'elite' || (kind === 'champion' && floor % view.eliteEvery === 0), chest: floor % view.chestEvery === 0 };
  }

  // What a floor holds, in words for a screen reader.
  const kindWords = (marks) =>
    [
      marks.kind === 'boss' ? (marks.champions > 0 ? t('{count} czempionów', { count: marks.champions }) : t('czempion')) : marks.kind === 'champion' ? t('czempion') : null,
      marks.elite ? t('elita') : null,
      marks.chest ? t('skrzynia Wieży') : null,
    ].filter(Boolean);

  // The words over the top floor: how many floors are open and the day the
  // next hundred open (open.next: the Polish midnight that starts it, so
  // the day is that of the noon after it).
  const topNote = () =>
    t('Piętro {floor} to na razie szczyt. Kolejne {count} pięter, trudniejszych i z lepszymi nagrodami, dojdzie {date}.', {
      floor: formatNumber(opened()),
      count: formatNumber(view.open.next.floors - opened()),
      date: dateFormat.format(new Date(view.open.next.at + 12 * HOUR)),
    });

  // Why the character may not go in now: an exploration under way or its
  // report to claim, in the server's words (requireNotExploring); null
  // when it may.
  function exploring() {
    const activity = state.character.activity;
    if (activity?.kind !== 'hunt') return null;
    return activityFinished(activity)
      ? t('Wyprawa się skończyła. Odbierz raport w Walce, a potem wejdź do Wieży.')
      : t('Postać jest na wyprawie. Wejdziesz do Wież po jej powrocie.');
  }

  // --- The page -----------------------------------------------------------

  const shaft = h('div', { class: 'tower-board-shaft' });
  // The narrator's first line of the chapter points at the board.
  const stage = h('div', { class: 'tower-board-stage', 'data-guide': 'towers-entries' }, shaft);
  const hint = h('p', { class: 'tower-board-hint', text: t('Stuknij piętro, żeby zobaczyć, kto na nim czeka.') });
  const home = h(
    'button',
    { type: 'button', class: 'tower-board-home', hidden: true, onClick: () => goHome() },
    h('span', { class: 'tower-board-home-arrow', 'aria-hidden': 'true' }, icon('chevron', { size: 16 })),
    h('span', { text: t('Twoje piętro') }),
  );
  const wrap = h('div', { class: 'tower-board-wrap' }, stage, hint, home);
  const switcher = h('div', { class: 'tower-board-switch' });
  // The way in on a phone, under the switch.
  const go = h('div', { class: 'tower-board-go' });
  const frame = h('section', { class: 'tower-board', 'aria-label': t('Plansza Wież') }, h('div', { class: 'tower-board-bar' }, switcher, go), wrap);
  const summary = h('section', { class: 'card tower-board-summary' });
  const panel = h('section', { class: 'card tower-board-panel', 'aria-live': 'polite' });
  // On a computer the floor's panel first, then the tower's summary; a
  // phone has the floor in a sheet and the summary under the board.
  const side = h('div', { class: 'tower-board-side' }, panel, summary);
  const view_ = h('div', { class: 'tower-board-view' }, h('div', { class: 'tower-board-head' }, heading()), frame, side);
  frame.style.setProperty('--tower-sky', TILE.sky);

  // Each tower in a tile with its picture (the author, 28.12.2026: „Wszędzie tam gdzie są
  // takie interfejsy zakładkowe i generyczne musimy je powoli zmieniać na kafelki”): one sword
  // at the gate of the Wieża Solo, the arms of a whole party at the Wieża Przymierzy's.
  function drawSwitch() {
    fill(
      switcher,
      partRow(
        // The narrator's line on the Wieża Przymierzy points at its tile.
        view.towers.map((one) => ({ id: one.id, name: one.name, art: `towers-${one.id}`, guide: `tower-${one.id}` })),
        {
          open: towerId,
          label: t('Wieże'),
          onPick: (id) => {
            towerId = id;
            selected = ownFloor();
            drawAll();
            refit();
            centre(ownFloor());
          },
        },
      ),
    );
  }

  // --- The tower ----------------------------------------------------------

  // The tower's sizes at the scale of the screen: its height, the tile
  // repeated down it, the board's width round it.
  function shape() {
    const width = TILE.width * scale;
    shaft.style.height = `${(CAP + opened() + BASE) * tileHeight()}px`;
    shaft.style.backgroundImage = `url("${TILE.art}")`;
    shaft.style.backgroundSize = `${width}px ${tileHeight()}px`;
    view_.style.setProperty('--tower-tile-width', `${width}px`);
    view_.style.setProperty('--tower-scale', String(scale));
    view_.classList.toggle('tower-board-view--x2', scale === 2);
    fill(
      shaft,
      // The floors to come in the mist over the top floor, with the day the
      // next ones open; the tower's foot in the dark.
      h('div', { class: 'tower-board-top', style: { height: `${CAP * tileHeight()}px` } }, h('p', { class: 'tower-board-note', text: topNote() })),
      h('div', { class: 'tower-board-foot', style: { top: `${floorTop(0)}px`, height: `${BASE * tileHeight()}px` } }),
    );
    drawn.clear();
  }

  // A floor: its tile's band of the board, a button with its plate, the
  // light of an elite or champions in its window, and the character on its
  // next floor.
  function floorButton(floor) {
    const status = statusOf(floor);
    const marks = marksOf(floor);
    const at = (x, y) => ({ left: `calc(50% + ${(x - TILE.width / 2) * scale}px)`, top: `${y * scale}px` });
    const champions = marks.kind === 'boss' || marks.kind === 'champion';
    const plate = h(
      'span',
      { class: 'tower-board-plate', style: at(...TILE.plate) },
      status === 'cleared' && h('span', { class: 'tower-board-plate-check' }, icon('check', { size: 12 })),
      h('span', { class: 'tower-board-plate-number', text: String(floor) }),
      champions && h('span', { class: 'tower-board-mark tower-board-mark--champion' }, icon('crown', { size: 15 }), marks.champions > 1 && h('span', { text: `×${marks.champions}` })),
      marks.elite && h('span', { class: 'tower-board-mark tower-board-mark--elite' }, icon('star', { size: 14 })),
      marks.chest && h('span', { class: 'tower-board-mark tower-board-mark--chest' }, icon('coffer', { size: 14 })),
    );
    // The narrator's line on the floors points at the character's floor of
    // the Wieża Solo.
    if (status === 'next' && towerId === 'solo') plate.dataset.guide = 'tower-solo-floor';
    const glow = (champions || marks.elite) && h('span', { class: `tower-board-glow tower-board-glow--${champions ? 'champion' : 'elite'}`, style: at(...TILE.glow) });
    const label = [t('Piętro {floor}', { floor }), ...kindWords(marks), status === 'cleared' ? t('zdobyte') : status === 'next' ? t('Twoje piętro') : null].filter(Boolean).join(', ');
    const button = h(
      'button',
      {
        type: 'button',
        class: `tower-board-floor tower-board-floor--${status}`,
        style: { top: `${floorTop(floor)}px`, height: `${tileHeight()}px` },
        'aria-label': label,
        'data-floor': String(floor),
        onClick: () => pick(floor),
      },
      glow,
      status === 'next' && figure(at(...TILE.place)),
      plate,
    );
    if (desktopLayout()) button.setAttribute('aria-pressed', String(floor === selected));
    return button;
  }

  // The character standing on its floor: its walk's first frame in its look
  // and skin tone, or its face in a ring for a look without a walk.
  function figure(place) {
    const character = state.character;
    const sheet = walkerSheet(character.classId, character.appearance, character.skin, character.evolution?.current?.id, character.cosmetics?.outfit);
    const size = FIGURE * scale;
    const box = h('span', { class: `tower-board-hero${sheet ? '' : ' tower-board-hero--face'}`, 'aria-hidden': 'true' });
    Object.assign(box.style, { left: `calc(${place.left} - ${size / 2}px)`, top: `calc(${place.top} - ${size * FEET}px)`, width: `${size}px`, height: `${size}px` });
    if (sheet) box.style.backgroundImage = `url("/${sheet}")`;
    else box.append(h('span', { class: 'tower-board-hero-face' }, portraitFace(character.classId, character.appearance, { skin: character.skin, evolution: character.evolution?.current?.id, outfit: character.cosmetics?.outfit })));
    return box;
  }

  // The floors in sight and AROUND past each edge on the page, the others
  // gone, their hundreds' lineups asked for, and "Twoje piętro" while the
  // character's floor is out of sight.
  function draw() {
    queued = false;
    if (gone || !view) return;
    const top = stage.scrollTop;
    const bottom = top + stage.clientHeight;
    const highest = Math.min(opened(), floorAt(top) + AROUND);
    const lowest = Math.max(1, floorAt(bottom) - AROUND);
    for (const [floor, element] of drawn) {
      if (floor < lowest || floor > highest) {
        element.remove();
        drawn.delete(floor);
      }
    }
    for (let floor = lowest; floor <= highest; floor++) {
      if (drawn.has(floor)) continue;
      const element = floorButton(floor);
      drawn.set(floor, element);
      shaft.append(element);
    }
    if (lowest <= highest) for (let start = startOf(lowest); start <= highest; start += CHUNK) lineupsFrom(start).catch(() => {});
    const place = floorTop(ownFloor()) + TILE.place[1] * scale;
    const away = place < top + 24 ? 'up' : place > bottom - 24 ? 'down' : null;
    home.hidden = !away;
    hint.hidden = Boolean(away);
    home.dataset.way = away ?? '';
  }

  const queue = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(draw);
  };
  stage.addEventListener('scroll', queue, { passive: true });

  // The floors drawn anew, after the switch of the tower or the scale.
  function redraw() {
    for (const element of drawn.values()) element.remove();
    drawn.clear();
    draw();
  }

  // The character's floor (or another) in the middle of the part of the
  // board in sight: on a phone the bottom bar may hide the board's foot
  // until the page scrolls.
  function centre(floor, smooth = false) {
    const place = floorTop(floor) + TILE.place[1] * scale;
    const box = stage.getBoundingClientRect();
    const over = document.getElementById('topbar')?.getBoundingClientRect().bottom ?? 0;
    const under = window.innerHeight - (desktopLayout() ? 0 : cssPixels('--nav-height'));
    const seenTop = Math.max(box.top, over);
    const seenBottom = Math.min(box.bottom, under);
    const middle = seenBottom - seenTop > tileHeight() ? (seenTop + seenBottom) / 2 - box.top : stage.clientHeight / 2;
    const target = Math.max(0, place - middle);
    if (smooth && motionOn() && stage.scrollTo) stage.scrollTo({ top: target, behavior: 'smooth' });
    else stage.scrollTop = target;
    queue();
  }

  // Back to the character's floor, which a computer's panel shows again.
  function goHome() {
    centre(ownFloor(), true);
    if (desktopLayout()) pick(ownFloor());
  }

  // --- What waits on a floor ----------------------------------------------

  // The lineups of the hundred of floors from `start`, asked for once; once
  // they come, the plates of those on the page get their marks from them.
  function lineupsFrom(start) {
    if (!asked.has(start)) {
      const end = Math.min(opened(), start + CHUNK - 1);
      const request = call('GET', `/api/towers/floors?from=${start}&to=${end}`).then(({ floors }) => {
        const found = new Map(floors.map((one) => [one.floor, one]));
        lineups.set(start, found);
        if (!gone) {
          for (const [floor, element] of drawn) {
            if (floor < start || floor > end) continue;
            const fresh = floorButton(floor);
            element.replaceWith(fresh);
            drawn.set(floor, fresh);
          }
        }
        return found;
      });
      request.catch(() => asked.delete(start));
      asked.set(start, request);
    }
    return asked.get(start);
  }

  const lineupOf = async (floor) => (await lineupsFrom(startOf(floor))).get(floor) ?? null;

  // What a win on `lineup`'s floor pays, in words: its gold, the materials'
  // pieces with the odds of a rarer piece on that floor, and the chance of
  // an item (towerGold, towerMaterials in the engine). A piece is never
  // below its creature's rarity, so the step's lowest rarity is the
  // creature's own and the others, each rarer than any ordinary creature's
  // material (tools/validate-data.mjs), the chances of a rarer piece. Since
  // 0.6.93 the chance of an item grows with the floor, an elite's and a
  // champion's floor leave sure items (towerFloorItems) and every win
  // bundles of supplies (loot.goods); since 0.7.80 a part of a bundle is the
  // chance of one more (#383: half a bundle on a regular floor).
  function lootText(lineup) {
    const { pieces, rarities, items, floorItems, goods } = view.loot;
    const itemChance = (items.filter((one) => one.fromFloor <= lineup.floor).at(-1) ?? items[0]).chance;
    const step = rarities.filter((one) => one.fromFloor <= lineup.floor).at(-1) ?? rarities[0];
    const total = Object.values(step.rarities).reduce((sum, weight) => sum + weight, 0);
    const order = state.content.rarities.map((rarity) => rarity.id);
    const lowest = Math.min(...Object.keys(step.rarities).map((id) => order.indexOf(id)));
    const odds = Object.entries(step.rarities)
      .filter(([id]) => order.indexOf(id) > lowest)
      .map(([id, weight]) => `${state.content.rarities.find((rarity) => rarity.id === id)?.forms.pl ?? id} ${formatDecimal((weight / total) * 100)}%`)
      .join(', ');
    const values = { gold: formatNumber(lineup.gold), pieces, odds, chance: Math.round(itemChance * 100) };
    const sure = lineup.kind === 'regular' ? null : floorItems[lineup.kind];
    const sureCount = sure ? sure.count + Math.floor(lineup.floor / floorItems.moreEvery) : 0;
    const least = sure && state.content.rarities.find((rarity) => rarity.id === sure.rarity)?.forms.m;
    const bundles = goods[lineup.kind] ?? 0;
    const wholeBundles = Math.floor(bundles);
    const bundleChance = Math.round((bundles - wholeBundles) * 100);
    return [
      odds
        ? t('Za wygraną zgarniesz: {gold} złota, {pieces} materiały stworów piętra (czasem rzadsze: {odds}), a z szansą {chance}% przedmiot.', values)
        : t('Za wygraną zgarniesz: {gold} złota, {pieces} materiały stworów piętra, a z szansą {chance}% przedmiot.', values),
      sureCount === 1 && t('Na tym piętrze zgarniesz też na pewno przedmiot co najmniej {rarity}.', { rarity: least }),
      sureCount > 1 && t('Na tym piętrze zgarniesz też na pewno {count}, każdy co najmniej {rarity}.', { count: countOf(sureCount, 'przedmiot', 'przedmioty', 'przedmiotów'), rarity: least }),
      wholeBundles > 0 &&
        (bundleChance > 0
          ? t('Do tego {count}, a z szansą {chance}% jeszcze jedna: zioła, ryby, plony, potrawy albo mikstury.', { count: countOf(wholeBundles, 'paczka zapasów', 'paczki zapasów', 'paczek zapasów'), chance: bundleChance })
          : t('Do tego {count}: zioła, ryby, plony, potrawy albo mikstury.', { count: countOf(wholeBundles, 'paczka zapasów', 'paczki zapasów', 'paczek zapasów') })),
      wholeBundles === 0 && bundleChance > 0 && t('Do tego z szansą {chance}% paczka zapasów: zioła, ryby, plony, potrawy albo mikstury.', { chance: bundleChance }),
    ]
      .filter(Boolean)
      .join(' ');
  }

  // What waits on a floor besides its creatures: its champions (several
  // and their trophy at the first win, or one and its trophy), its elite,
  // and the tower's chest while not taken (483 A; one trophy a floor).
  function waitsOn(lineup) {
    const own = tower();
    const chest = lineup.chest && !own.chests.includes(lineup.floor);
    const trophy = lineup.trophy && !(own.champions ?? []).includes(lineup.floor);
    const champions = lineup.members.filter((member) => member.champion).length;
    return [
      lineup.kind === 'boss'
        ? trophy
          ? t('{count} czempionów i materiał', { count: champions })
          : t('{count} czempionów', { count: champions })
        : lineup.kind === 'champion'
          ? trophy
            ? t('czempion i jego materiał')
            : t('czempion')
          : lineup.kind === 'elite'
            ? t('elita')
            : null,
      chest && t('skrzynia Wieży'),
    ].filter(Boolean);
  }

  // A floor's title, its creatures, what waits there, the System's strength
  // and what a win pays, then the way in (`sheet`: in a phone's sheet, else
  // in the panel). `lineup`: null until it has come, and then only the title
  // and the way in, with `note` for the rest.
  function floorParts(floor, lineup, { sheet = false, note = null } = {}) {
    const status = statusOf(floor);
    const chips = [
      status === 'next' && h('span', { class: 'chip tower-board-chip tower-board-chip--own', text: t('Twoje piętro') }),
      status === 'cleared' && h('span', { class: 'chip tower-board-chip tower-board-chip--cleared', text: t('zdobyte') }),
    ].filter(Boolean);
    // In a computer's column the way in stands first, under the floor's name: at its end
    // it was under the edge of a laptop's screen, with why it waits (28.12.2026, the
    // author: „na komputerze Wieże nie działają, że nic nie da się kliknąć”).
    const entry = status === 'cleared' ? h('p', { class: 'muted tower-board-done', text: t('To piętro masz już za sobą.') }) : wayIn(floor, status);
    const title = lineup ? t('Piętro {floor} · poz. {level}', { floor: formatNumber(floor), level: lineup.level }) : t('Piętro {floor}', { floor: formatNumber(floor) });
    const head = [h('h2', { class: sheet ? 'sheet-title' : 'card-title', text: title }), chips.length > 0 && h('p', { class: 'tower-board-chips' }, chips), !sheet && entry];
    if (!lineup) return [...head, note];
    const creatures = lineup.members.map((member) =>
      h(
        'li',
        {
          class: 'danger-row',
          'aria-label': member.champion
            ? t('{name} (czempion, poz. {level})', { name: member.name, level: member.level })
            : member.elite
              ? t('{name} (elita, poz. {level})', { name: member.name, level: member.level })
              : t('{name} (poz. {level})', { name: member.name, level: member.level }),
        },
        h('span', { class: 'danger-art' }, monsterSprite(member.monsterId) ?? icon('beast', { size: 28 })),
        h(
          'span',
          { class: 'danger-text' },
          h('span', { class: 'danger-name', text: member.name }),
          h('span', {
            class: `danger-meta${member.champion ? ' danger-meta--champion' : member.elite ? ' tower-board-meta--elite' : ''}`,
            text: [t('poz. {level}', { level: member.level }), member.champion ? t('czempion') : member.elite ? t('elita') : null].filter(Boolean).join(' · '),
          }),
        ),
      ),
    );
    const waits = status === 'cleared' ? [] : waitsOn(lineup);
    return [
      ...head,
      h('h3', { class: 'tower-board-subtitle', text: t('Przeciwnicy') }),
      h('ul', { class: 'danger-list tower-board-creatures' }, creatures),
      waits.length > 0 && h('p', { class: 'tower-waits', text: t('Czeka: {gifts}.', { gifts: waits.join(', ') }) }),
      h('p', { class: 'muted', text: strengthText(lineup.strength) }),
      status !== 'cleared' && view.loot && h('p', { text: lootText(lineup) }),
      sheet && entry,
    ];
  }

  // The System's strength on a floor of the tower shown, the same for
  // whoever climbs it (towerStrength in the engine).
  const strengthText = (strength) => t('System wzmacnia tu stwory ×{strength}.', { strength: formatDecimal(strength[tower().id]) });

  // Into the tower, on the first floor not won yet (the server picks it):
  // its report opens at once, as the report's "Następny poziom" does.
  const enter = (event) =>
    withButton(event.currentTarget, async () => {
      const { report } = await call('POST', '/api/towers/enter', { tower: tower().id, floor: tower().top, ...(choosing() && { way: wayNow() }) });
      reportCache.set(String(report.id), report);
      state.freshReport = String(report.id);
      navigate(`#/raport/${report.id}`);
    });

  // The way in to `floor`: "Wejdź" on the next floor, shut while the tower
  // or an exploration keeps the character out (its floor not open yet, too
  // few beside it in the Wieża Przymierzy; the report of an exploration to
  // claim first, with the way to it), and on a floor above it shut, with
  // the floor to win first. On the next floor the choice of the way in
  // where there is one (#325), and beside "Wejdź" the chance to win it.
  function wayIn(floor, status) {
    const going = climb();
    const away = exploring();
    const next = status === 'next';
    const blocked = status === 'ahead' ? t('Najpierw zdobądź piętro {floor}.', { floor: formatNumber(tower().top) }) : (going.missing ?? away);
    return h(
      'div',
      { class: 'tower-board-enter', 'data-floor': String(floor), 'data-status': status },
      next && choosing() && wayChoice(),
      h(
        'div',
        { class: 'tower-board-try' },
        h('button', { type: 'button', class: 'button button--system', disabled: Boolean(blocked), text: t('Wejdź na piętro {floor}', { floor: formatNumber(floor) }), onClick: enter }),
        next && !going.missing && chanceBadge(),
      ),
      blocked && h('p', { class: status === 'ahead' ? 'muted' : 'tower-missing', text: blocked }),
      next && !going.missing && away && activityFinished(state.character.activity) && systemLink('#/walka', t('Odbierz raport')),
    );
  }

  // "Z przymierzem" or "Z towarzyszami" over "Wejdź" (#325), as over
  // "Wyrusz" on a place's screen (1099 B).
  function wayChoice() {
    return h(
      'div',
      { class: 'segmented party-pick tower-way', role: 'group', 'aria-label': t('Z kim wchodzisz') },
      [
        ['party', t('Z przymierzem')],
        ['companions', t('Z towarzyszami')],
      ].map(([one, label]) =>
        h('button', {
          type: 'button',
          class: 'segmented-option',
          'aria-pressed': String(wayNow() === one),
          'data-way': one,
          text: label,
          onClick: () => {
            if (one === wayNow()) return;
            way = one;
            redrawWays(one);
            drawSummary();
            refit();
          },
        }),
      ),
    );
  }

  // Every way in on the page anew (the bar's, a floor's panel and its
  // sheet), with the focus kept on the way chosen.
  function redrawWays(chosen = null) {
    for (const element of document.querySelectorAll('.tower-board-enter[data-floor]')) {
      const focused = element.contains(document.activeElement);
      const fresh = wayIn(Number(element.dataset.floor), element.dataset.status);
      element.replaceWith(fresh);
      if (focused && chosen) fresh.querySelector(`[data-way="${chosen}"]`)?.focus();
    }
  }

  // The chance to win the next floor beside "Wejdź": "ok. 35%", "poniżej
  // 1%" or "ponad 99%", by the share of the server's sample fights won
  // (towerChance), "liczę…" until it comes, nothing where none came.
  function chanceBadge() {
    const badge = h('p', { class: 'tower-chance', 'data-chance': chanceKey(), 'aria-live': 'polite' });
    drawChance(badge);
    askChance();
    return badge;
  }

  function drawChance(badge) {
    const chance = chances.get(badge.dataset.chance);
    badge.hidden = chance === null;
    if (chance === null) return;
    const share = chance ? chance.won / chance.fights : null;
    badge.className = `tower-chance${share === null ? '' : share >= 0.7 ? ' tower-chance--good' : share >= 0.3 ? ' tower-chance--even' : ' tower-chance--slim'}`;
    const value =
      share === null
        ? t('liczę…')
        : share < 0.01
          ? t('poniżej 1%')
          : share > 0.99
            ? t('ponad 99%')
            : t('ok. {percent}%', { percent: Math.min(99, Math.max(1, Math.round(share * 100))) });
    fill(badge, h('span', { class: 'tower-chance-label', text: t('Szansa na wygraną') }), h('strong', { text: value }));
  }

  function askChance() {
    const key = chanceKey();
    if (chances.has(key) || asking.has(key)) return;
    asking.add(key);
    const floor = tower().top;
    call('GET', `/api/towers/chance?tower=${encodeURIComponent(tower().id)}&way=${wayNow()}`)
      .then((answer) => chances.set(key, answer.floor === floor ? answer.chance : null))
      .catch(() => chances.set(key, null))
      .finally(() => {
        asking.delete(key);
        if (gone) return;
        for (const badge of document.querySelectorAll('.tower-chance[data-chance]')) drawChance(badge);
      });
  }

  // A tap on a floor: its panel beside the board on a computer, its sheet
  // on a phone.
  function pick(floor) {
    if (desktopLayout()) {
      selected = floor;
      for (const [number, element] of drawn) element.setAttribute('aria-pressed', String(number === floor));
      drawPanel();
      return;
    }
    lineupOf(floor)
      .then((lineup) => {
        if (!gone && lineup) openSheet(h('div', { class: 'tower-board-sheet' }, floorParts(floor, lineup, { sheet: true })));
      })
      .catch(() => {});
  }

  // The panel beside the board: the floor's name and the way in at once, as an old computer
  // may wait long for the lineups or never get them (29.12.2026: a player saw only the
  // switch of the two towers), and who waits there with them.
  function drawPanel() {
    const floor = selected ?? ownFloor();
    const known = lineupNow(floor);
    const show = (lineup, note) => {
      if (!gone && floor === (selected ?? ownFloor())) fill(panel, floorParts(floor, lineup, { note }));
    };
    show(known, floor <= opened() && h('p', { class: 'muted', text: t('Wczytywanie…') }));
    if (known || floor > opened()) return;
    lineupOf(floor)
      .then((lineup) => lineup && show(lineup))
      .catch((error) => {
        show(null, [
          h('p', { class: 'muted', text: error.message ?? t('Nie udało się wczytać Wież.') }),
          h('button', { type: 'button', class: 'button button--world button--small', text: t('Spróbuj ponownie'), onClick: drawPanel }),
        ]);
      });
  }

  // The way in on a phone, in the board's bar: "Wejdź" on the character's
  // floor, or why it waits.
  function drawGo() {
    fill(go, wayIn(ownFloor(), 'next'));
  }

  // The tower's name, the character's floor and its best, who climbs beside
  // it, the floors open and the rules.
  function drawSummary() {
    const own = tower();
    const going = climb();
    const climbers = [...going.partners.map((partner) => t('{name} (poz. {level})', { name: partner.name, level: partner.level })), ...going.companions];
    fill(
      summary,
      h('h2', { class: 'card-title', text: own.name }),
      h('p', { class: 'tower-board-next', text: t('Przed Tobą piętro {floor} z {floors}.', { floor: formatNumber(own.top), floors: formatNumber(opened()) }) }),
      h('p', { class: 'muted', text: t('Najwyżej zdobyte: {best}.', { best: own.best > 0 ? t('piętro {floor}', { floor: formatNumber(own.best) }) : t('jeszcze żadne') }) }),
      climbers.length > 0 && h('p', { class: 'muted', text: t('Z Tobą: {climbers}.', { climbers: climbers.join(', ') }) }),
      h('p', { class: 'muted', text: topNote() }),
      h('p', { class: 'muted', text: t('Do Wież wchodzisz bez limitu.') }),
      howItWorks(
        t('Wejście to jedna walka na pierwszym niezdobytym piętrze, a wynik widzisz od razu.'),
        t(
          'Postać walczy z pełnym HP i nie pije mikstur leczenia ani many. Działają za to mikstury wzmacniające, bonusy i klątwy z wydarzeń oraz błogosławieństwo Ołtarza Systemu: każde wejście to jedna walka i zabiera z nich po jednej. W czasie pracy w profesji wejść można, a w czasie wyprawy Wieże czekają na powrót postaci. Wygrana prowadzi piętro wyżej, a po przegranej czeka to samo piętro z tymi samymi stworami. Każde piętro ma stały skład, ten sam dla wszystkich: od 2 do 5 stworów z różnych krain. Piętro 1 ma poziom {first}, każde następne o jeden więcej, aż do {cap}, a z każdym piętrem System coraz mocniej wzmacnia stwory. Co {eliteEvery}. piętro czeka elita, co {championEvery}. czempion z obstawą, a co {bossEvery}. kilku czempionów naraz. Co {chestEvery}. piętro daje skrzynię Wieży, a czempion zostawia trofeum tylko za pierwszym zwycięstwem na swoim piętrze. Im wyżej, tym większa szansa na rzadsze przedmioty i materiały, a przedmioty mają Twój poziom. Wieża Przymierzy ma te same piętra, ale własny postęp i silniejsze stwory, takie same dla każdej drużyny. Otwartych pięter jest {open}, a z początkiem każdego miesiąca dochodzi {more} nowych.',
          {
            first: view.firstFloorLevel,
            cap: view.levelCap,
            eliteEvery: view.eliteEvery,
            championEvery: view.championEvery,
            bossEvery: view.bossEvery,
            chestEvery: view.chestEvery,
            open: formatNumber(opened()),
            more: formatNumber(view.open.next.floors - opened()),
          },
        ),
      ),
    );
  }

  // All of the tower anew, for another tower: then measured anew (refit),
  // which on a computer draws the floor's panel too.
  function drawAll() {
    drawSwitch();
    drawGo();
    drawSummary();
    redraw();
  }

  // --- The board's size ---------------------------------------------------

  // The board as tall as the screen leaves room for: on a phone between the
  // top bar and the bottom one, on a computer under the top bar, where it
  // stays as the page scrolls; twice the pixels on a big computer screen.
  function fit() {
    if (gone) return;
    const desktop = desktopLayout();
    const topbar = document.getElementById('topbar')?.offsetHeight ?? 0;
    const bar = frame.querySelector('.tower-board-bar')?.offsetHeight ?? 0;
    const nav = desktop ? 0 : cssPixels('--nav-height');
    const page = container.closest('.screen--game');
    const padding = desktop && page ? parseFloat(getComputedStyle(page).paddingTop) || 0 : 0;
    // A phone's board keeps its height while only the window's height
    // changes, as the browser's bar hides and shows again on a scroll.
    if (desktop || fittedWidth !== window.innerWidth) {
      const height = Math.max(LOWEST, Math.floor(window.innerHeight - topbar - nav - bar - padding - BELOW - 2));
      view_.style.setProperty('--tower-stage-height', `${height}px`);
      fittedWidth = desktop ? null : window.innerWidth;
    }
    // On a computer the column beside the board ends where the board does,
    // and what does not fit in it scrolls inside it.
    if (desktop) {
      const sideTop = side.getBoundingClientRect().top + window.scrollY;
      view_.style.setProperty('--tower-side-height', `${Math.max(LOWEST, Math.floor(window.innerHeight - sideTop - BELOW))}px`);
    }
    const next = desktop && window.innerHeight >= 900 && window.innerWidth >= 1600 ? 2 : 1;
    if (view && next !== scale) {
      const floor = floorAt(stage.scrollTop + stage.clientHeight / 2);
      scale = next;
      shape();
      centre(Math.max(1, Math.min(opened(), floor)));
    } else scale = next;
    if (view) {
      for (const [number, element] of drawn) {
        if (desktop) element.setAttribute('aria-pressed', String(number === selected));
        else element.removeAttribute('aria-pressed');
      }
      if (desktop) drawPanel();
      queue();
    }
  }

  // The board measured anew: after the first look, once the page's letters
  // are in, and when the way in in its bar changes (another tower, or the
  // character set out or came back), which changes the bar's height.
  function refit() {
    fittedWidth = null;
    fit();
  }

  window.addEventListener('resize', fit);
  const stopLayout = onLayoutChange(fit);
  document.fonts?.ready.then(refit);

  fill(container, view_);
  fill(summary, h('p', { class: 'muted', text: t('Wczytywanie…') }));
  fit();
  call('GET', '/api/towers')
    .then((answer) => {
      if (gone) return;
      view = answer.towers;
      if (!view.towers.some((one) => one.id === towerId)) towerId = view.towers[0].id;
      selected = ownFloor();
      shape();
      drawSwitch();
      drawGo();
      drawSummary();
      // Measured anew with the switch and the way in in its bar; on a
      // computer the floor's panel drawn with it.
      refit();
      centre(ownFloor());
      // The floors at once, not only with the page's next frame.
      draw();
    })
    .catch((error) => {
      if (!gone) fill(container, ...heading(), systemPanel(error.message ?? t('Nie udało się wczytać Wież.')));
    });

  return {
    // The character changed (an exploration began or its report was
    // claimed): its way in, as it is now.
    update() {
      if (!view) return;
      drawGo();
      drawSummary();
      // Measured anew, and on a computer the floor's panel drawn anew.
      refit();
    },
    unmount() {
      gone = true;
      window.removeEventListener?.('resize', fit);
      stopLayout();
    },
  };
}
