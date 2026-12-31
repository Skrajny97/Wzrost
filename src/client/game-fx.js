// The short effects of actions in the game's other modules (GAME_FX;
// DECISIONS.md, "Efekty w innych modułach"), each played once the server's
// answer is drawn, over the part of the page it changed:
// - the Kowadło (anvilSection in screens/character.js, for the character's
//   items and the companions'): an upgrade done strikes the line of the
//   item's level in its Kowadło part in gold, stamped on, its picture
//   flashing; a failure shakes the line in grey dust, a level lost rising
//   in red beside it;
// - a store of the Obóz collected from its bubble (screens/camp.js): its
//   resource flying from there into its count over the board, counted up;
//   the Staw Midasa's gold, whose count is in the top bar, bursting where
//   its bubble stood;
// - the narrator's quests (quests.js): a reward taken lights its quest in
//   gold, its rewards swelling in gold specks and "Odebrano" stamped on,
//   one after another with "Odbierz wszystkie"; the period's chest opened
//   shaking and bursting in gold, "Otwarta" stamped on;
// - the reward of the days in a row (daily-streak.js), and a window of
//   Szczodre Gody's calendar taken (winter-calendar.js), the same: today's
//   day lit in gold, its tick stamped on and its rewards swelling;
// - an achievement's reward claimed (achievements.js), as a quest's: its
//   card lit in gold, its reward line swelling in gold specks and its tick
//   stamped on;
// - Santa's gift taken in the Wigilia (wigilia.js): the gift lit in gold,
//   its words stamped on, each thing in it swelling in gold specks in turn
//   and gold thrown up over it all;
// - a blow on the Postrach Krainy (world-boss.js) or the Bestia Gildii
//   (guild-beast.js), once its fight's playback is closed: a gold cut (a
//   Podcięcie's two blue ones), the picture shaken, the damage rising and
//   the bar draining, its HP counted down; a fall in gold;
// - a chest of the Postrach opened: a chest bursting over the chests' title,
//   what it held popping in one by one (the Bestia's opens as the Gildia's
//   others do, guild-chest-open.js).
// Each plays in a layer its card clips (fx-kit.js), never holds the player
// up and never takes a tap; only where GAME_FX is on (state.content.gameFx,
// in the game from 0.6.31) and the game's "Animacje" are (motion.js).

import { formatNumber } from './format.js';
import {
  EASE_OUT,
  FLIGHT,
  RESOURCE_SPECKS,
  SPECKS,
  after,
  countTo,
  cut,
  drainBar,
  dropChest,
  floatNumber,
  flyBits,
  glideIntoSight,
  glow,
  goldBurst,
  pin,
  play,
  ring,
  shake,
  spot,
  stamp,
  sweep,
  swell,
  wordsEnd,
} from './fx-kit.js';
import { motionOn } from './motion.js';
import { state } from './state.js';
import { uiMoving } from './ui-fx.js';

export const gameFxOn = () => Boolean(state.content?.gameFx);
const moving = () => gameFxOn() && motionOn();

// A point of the screen (`at`, client pixels) in the layer's, kept a little
// inside it.
function inLayer(layer, at) {
  const origin = layer.getBoundingClientRect();
  return { x: Math.min(Math.max(at.x - origin.left, 8), layer.clientWidth - 8), y: Math.min(Math.max(at.y - origin.top, 8), layer.clientHeight - 8) };
}

// A thing flashing bright for a moment, as struck.
const flash = (run, element, { delay = 0, peak = 2.6 } = {}) =>
  element && run.animate(element, [{ filter: 'brightness(1)' }, { filter: `brightness(${peak})`, offset: 0.15 }, { filter: 'brightness(1)' }], { duration: 560, delay, easing: 'ease-out' });

// Gold thrown up from `at`, as a reward lands.
const goldUp = (sparks, at, count = 12) =>
  sparks.burst({ x: at.x, y: at.y, count, colors: SPECKS.gold, angle: -Math.PI / 2, spread: Math.PI / 1.5, speed: [50, 150], life: [320, 600], sizes: [1.5, 3], gravity: 260 });

// --- The Kowadło -----------------------------------------------------------

// A try on the Kowadło (`effect`, anvilEffect) on the item's card open again
// after it, where the player tapped "Ulepsz": its Kowadło part, the line of
// the item's level ("Ulepszenie +2 → +3", or the top one reached) struck,
// and the item's picture at the card's top, where a tall screen shows it
// too (the card stays scrolled to its Kowadło, for the next try). The part
// holds the effect's layer itself: the card's comparison above it comes a
// moment later and pushes it down, the page keeping it in its place on the
// screen. A line of two rows (what the Kowadło says of an item at its top
// or at the Kowadło's) is not stamped on: it would reach past the card.
export function fxAnvil(effect) {
  if (!moving() || !effect) return;
  const body = document.querySelector('#sheet[open] .sheet-body');
  const part = body?.querySelector('.compare.anvil');
  const line = part?.querySelector('.anvil-step, .muted, .system-hint');
  if (!line) return;
  const art = body.querySelector('.item-details .item-art');
  const sprite = art?.firstElementChild;
  const short = line.getBoundingClientRect().height <= 28;
  play(part, async ({ run, layer, sparks }) => {
    const end = wordsEnd(line, layer);
    if (effect.kind === 'success') {
      // The hammer's blow on the line of the level: gold rings and sparks
      // from its new "+N" (round it: the part's top is close above), the
      // line stamped on, gold across the Kowadło; the picture jolting and
      // flashing.
      ring(run, layer, end, 'gold', 30, { grow: 1.8 });
      ring(run, layer, end, 'gold', 30, { grow: 1.8, delay: 200 });
      sparks.burst({ x: end.x, y: end.y, count: 28, colors: SPECKS.gold, spread: Math.PI * 2, speed: [50, 150], life: [380, 720], sizes: [2, 3.5], gravity: 220, drag: 1.5 });
      if (short) stamp(run, line, { delay: 100, from: 1.3, origin: 'left center' });
      glow(run, part, 'gold', 1000);
      sweep(run, layer, spot(part, layer), 'gold', { delay: 160 });
      if (art) run.animate(art, [{ translate: '0 0' }, { translate: '0 3px', offset: 0.25 }, { translate: '0 0' }], { duration: 300, easing: EASE_OUT });
      flash(run, sprite);
      await run.wait(1200);
      return;
    }
    // A failure: the line shaken in grey dust, the level lost rising in red
    // beside it; the picture shaken and greyed for a moment.
    shake(run, line, 5, { duration: 420 });
    glow(run, part, 'danger', 800);
    sparks.burst({ x: end.x, y: end.y, count: 22, colors: SPECKS.dust, angle: Math.PI / 2, spread: Math.PI * 1.4, speed: [30, 110], life: [420, 760], sizes: [2, 3.5], gravity: 380 });
    if (effect.dropped) {
      floatNumber(run, layer, (width) => ({ x: Math.min(end.x + 12 + width / 2, layer.clientWidth - width / 2 - 4), y: end.y }), '−1', 'danger', { rise: 18, delay: 120 });
      if (short) swell(run, line, 1.06, 520, { origin: 'left center', delay: 120 });
    }
    if (art) shake(run, art, 5, { duration: 420 });
    if (sprite) run.animate(sprite, [{ filter: 'grayscale(0) brightness(1)' }, { filter: 'grayscale(0.9) brightness(0.6)', offset: 0.25 }, { filter: 'grayscale(0) brightness(1)' }], { duration: 1000, easing: 'ease-out' });
    await run.wait(1200);
  });
}

// --- The Obóz --------------------------------------------------------------

// A store collected from its bubble (`effect`, storeEffect; `from`, where
// the bubble stood on the screen): its resource flying from there into its
// count over the board, counted up as it lands; the gold bursting there.
export function fxCampStore(effect, from) {
  if (!moving() || !effect || !from) return;
  const board = document.querySelector('.camp-board, .camp-scene');
  const host = board?.closest('.screen-body') ?? board?.parentElement;
  if (!host) return;
  const item = effect.into ? host.querySelector(`.camp-material[data-resource="${CSS.escape(effect.resource)}"]`) : null;
  const count = item?.querySelector('strong');
  play(host, { clip: true }, async ({ run, layer, sparks }) => {
    const at = inLayer(layer, from);
    const colors = RESOURCE_SPECKS[effect.resource] ?? SPECKS.gold;
    floatNumber(run, layer, at, `+${formatNumber(effect.amount)}`, 'gold', { rise: 30 });
    sparks.burst({ x: at.x, y: at.y, count: 14, colors, spread: Math.PI * 2, speed: [40, 120], life: [300, 560], sizes: [1.5, 3], gravity: 120, drag: 2 });
    if (!count) {
      ring(run, layer, at, 'gold', 34, { grow: 2.2 });
      goldUp(sparks, at, 18);
      await run.wait(1150);
      return;
    }
    const target = spot(count, layer);
    flyBits(run, layer, at, target, colors, 10);
    countTo(run, count, effect.from, effect.to, { duration: 600, delay: FLIGHT, format: (value) => formatNumber(Math.round(value)) });
    swell(run, item, 1.08, 520, { delay: FLIGHT });
    glow(run, item, 'gold', 800, { delay: FLIGHT });
    await run.wait(FLIGHT + 120);
    sparks.burst({ x: target.x, y: target.y, count: 12, colors, angle: -Math.PI / 2, spread: Math.PI / 2, speed: [40, 120], life: [300, 560], sizes: [1.5, 3], gravity: 220 });
    await run.wait(900);
  });
}

// --- The narrator's quests -------------------------------------------------

// Rewards taken on the open parchment (`page`; `claimed`, claimedQuests):
// each quest lit in turn, its rewards swelling in gold specks and its
// "Odebrano" stamped on; the chest, where it opened with them.
export function fxQuestsClaimed(page, claimed) {
  if (!moving() || !page || !claimed) return;
  const rows = page.querySelectorAll('.quests-list > .quest');
  // One after another, all of them within half a second.
  const step = Math.min(110, 440 / Math.max(1, claimed.places.length));
  play(page, { clip: true }, async ({ run, layer, sparks }) => {
    let lag = 0;
    for (const place of claimed.places) {
      const row = rows[place];
      if (!row) continue;
      const delay = lag;
      lag += step;
      glow(run, row, 'gold', 900, { delay });
      sweep(run, layer, spot(row, layer), 'gold', { delay });
      for (const chip of row.querySelectorAll('.quest-reward')) {
        swell(run, chip, 1.25, 520, { delay: delay + 80 });
        after(run, delay + 140, () => goldUp(sparks, spot(chip, layer)));
      }
      const taken = row.querySelector('.quest-taken');
      if (taken) stamp(run, taken, { delay: delay + 160, from: 1.7, origin: 'right center' });
    }
    if (claimed.chest) await chestOpened(run, layer, sparks, page.querySelector('.quest-chest'), lag);
    await run.wait(claimed.chest ? 900 : 1100 + lag);
  });
}

// The period's chest opened on the open parchment (`page`).
export function fxQuestChest(page) {
  if (!moving() || !page) return;
  play(page, { clip: true }, async ({ run, layer, sparks }) => {
    await chestOpened(run, layer, sparks, page.querySelector('.quest-chest'), 0);
    await run.wait(700);
  });
}

/** A chest of the Encyklopedia or the Bestiariusz just opened (its button, drawn anew), as the narrator's (UI_FX). */
export function fxChestTile(chest) {
  if (!uiMoving() || !chest) return;
  play(chest.parentElement, async ({ run, layer, sparks }) => {
    await chestOpened(run, layer, sparks, chest, 0, false);
    await run.wait(700);
  });
}

// The chest in the parchment's corner shaking and bursting in gold, its
// "Otwarta" stamped on, `delay` ms on; it keeps its colours while it
// shakes, greying to its opened look as it bursts.
async function chestOpened(run, layer, sparks, chest, delay, framed = true) {
  const art = chest?.querySelector('.quest-chest-art');
  if (!art) return;
  const caption = chest.querySelector('.quest-chest-caption');
  const burst = delay + 420;
  run.animate(art, [{ filter: 'none', opacity: 1 }, { filter: 'none', opacity: 1, offset: burst / (burst + 420) }, { filter: 'grayscale(1)', opacity: 0.45 }], { duration: burst + 420, easing: 'ease-in' });
  run.animate(
    art,
    [{ rotate: '0deg' }, { rotate: '-10deg', offset: 0.2 }, { rotate: '9deg', offset: 0.4 }, { rotate: '-6deg', offset: 0.6 }, { rotate: '3deg', offset: 0.8 }, { rotate: '0deg' }],
    { duration: 420, delay, easing: 'linear' },
  );
  run.animate(art, [{ scale: 1 }, { scale: 1.3, offset: 0.35 }, { scale: 1 }], { duration: 420, delay: delay + 400, easing: EASE_OUT });
  if (caption) stamp(run, caption, { delay: delay + 460, from: 1.8 });
  await run.wait(delay + 420);
  const at = spot(art, layer);
  ring(run, layer, at, 'gold', at.width, { grow: 2.2 });
  ring(run, layer, at, 'gold', at.width, { grow: 2.2, delay: 200 });
  if (framed) glow(run, chest, 'gold', 900);
  sparks.burst({ x: at.x, y: at.y, count: 30, colors: SPECKS.gold, angle: -Math.PI / 2, spread: Math.PI / 1.3, speed: [80, 210], life: [400, 740], sizes: [2, 3.5], gravity: 300 });
}

// --- The achievements --------------------------------------------------------

// Achievements' rewards claimed (`ids`), on their window drawn anew: each
// one's card in sight lit in turn as a quest taken is, all of them within
// half a second, its reward line swelling in gold specks and its tick
// stamped on. A card out of sight ("Odbierz wszystkie" with the window
// scrolled elsewhere) plays nothing. Each card holds its own layer: the
// window is a long list, and one layer over all of it would be a canvas as
// tall. On the board of the groups, where no card is, the squares of the
// `groups` they belong to light up instead.
export function fxAchievementsClaimed(ids, groups = []) {
  if (!moving() || !ids?.length) return;
  const sheet = document.querySelector('#sheet[open]');
  if (!sheet) return;
  const box = sheet.getBoundingClientRect();
  const top = Math.max(box.top, 0);
  const bottom = Math.min(box.bottom, window.innerHeight);
  const wanted = new Set(ids);
  const cards = [...sheet.querySelectorAll('.achievement[data-achievement]')].filter((card) => {
    if (!wanted.has(card.dataset.achievement)) return false;
    const at = card.getBoundingClientRect();
    return at.bottom > top + 8 && at.top < bottom - 8;
  });
  if (cards.length === 0) return fxDoorsClaimed(groups.map((id) => sheet.querySelector(`[data-guide="achievements-door-${id}"] .combat-door-scene`)).filter(Boolean));
  const step = Math.min(110, 440 / Math.max(1, cards.length));
  cards.forEach((card, place) => {
    const delay = place * step;
    play(card, { clip: true }, async ({ run, layer, sparks }) => {
      glow(run, card, 'gold', 900, { delay });
      sweep(run, layer, spot(card, layer), 'gold', { delay });
      const reward = card.querySelector('.achievement-reward');
      if (reward) {
        swell(run, reward, 1.08, 520, { delay: delay + 80, origin: 'left center' });
        after(run, delay + 140, () => {
          const end = wordsEnd(reward, layer);
          goldUp(sparks, { x: end.x / 2, y: end.y });
          goldUp(sparks, end, 8);
        });
      }
      const check = card.querySelector('.achievement-check');
      if (check) stamp(run, check, { delay: delay + 160, from: 2.4, duration: 380 });
      await run.wait(1100 + delay);
    });
  });
}

// The squares of the groups (`scenes`) whose rewards "Odbierz wszystkie" took
// on their board, lit one after another as the cards are.
function fxDoorsClaimed(scenes) {
  const step = Math.min(110, 440 / Math.max(1, scenes.length));
  scenes.forEach((scene, place) => {
    const delay = place * step;
    play(scene, { clip: true }, async ({ run, layer, sparks }) => {
      glow(run, scene, 'gold', 900, { delay });
      sweep(run, layer, spot(scene, layer), 'gold', { delay });
      after(run, delay + 140, () => {
        const at = spot(scene, layer);
        goldUp(sparks, { x: at.x, y: at.y });
      });
      await run.wait(1100 + delay);
    });
  });
}

// --- The days in a row -----------------------------------------------------

// Today's reward of the days in a row taken, on its window drawn anew:
// today's day lit in gold, its tick stamped on, its rewards swelling. The
// window of Szczodre Gody's calendar is drawn as this one (its days are
// the same tiles), so a window of it taken plays the same.
export function fxStreak() {
  if (!moving()) return;
  const body = document.querySelector('#sheet[open] .sheet-body');
  const today = body?.querySelector('.streak-day--today');
  if (!today) return;
  play(body, { clip: true }, async ({ run, layer, sparks }) => {
    const at = spot(today, layer);
    const size = Math.min(at.width, at.height);
    glow(run, today, 'gold', 1100);
    ring(run, layer, at, 'gold', size, { grow: 1.9 });
    ring(run, layer, at, 'gold', size, { grow: 1.9, delay: 200 });
    sweep(run, layer, at, 'gold', { delay: 80 });
    const check = today.querySelector('.streak-day-check');
    if (check) stamp(run, check, { delay: 160, from: 2.4, duration: 380 });
    for (const reward of today.querySelectorAll('.streak-reward')) swell(run, reward, 1.2, 520, { delay: 260 });
    const done = body.querySelector('.streak-done');
    if (done) run.animate(done, [{ opacity: 0, translate: '0 6px' }, { opacity: 1, translate: '0 0' }], { duration: 420, delay: 520, easing: EASE_OUT, fill: 'backwards' });
    await run.wait(160);
    sparks.burst({ x: at.x, y: at.y, count: 26, colors: SPECKS.gold, angle: -Math.PI / 2, spread: Math.PI / 1.3, speed: [70, 190], life: [400, 720], sizes: [2, 3.5], gravity: 280 });
    await run.wait(1050);
  });
}

// --- The Wigilia ------------------------------------------------------------

// Santa's gift taken, on its window filled anew (wigilia.js): the gift lit
// in gold, "Prezent jest Twój" stamped on, each thing in it swelling in gold
// specks one after another, all of them within half a second, and gold
// thrown up over the gift once the last has.
export function fxWigiliaGift() {
  if (!moving()) return;
  const gift = document.querySelector('#sheet[open] .wigilia-gift');
  if (!gift || gift.hidden) return;
  const lines = [...gift.querySelectorAll('.wigilia-gift-line')];
  const step = Math.min(110, 440 / Math.max(1, lines.length));
  play(gift, { clip: true }, async ({ run, layer, sparks }) => {
    glow(run, gift, 'gold', 1200);
    sweep(run, layer, spot(gift, layer), 'gold');
    const lead = gift.querySelector('.wigilia-lead');
    if (lead) stamp(run, lead, { delay: 80, from: 1.4 });
    lines.forEach((line, place) => {
      const delay = 180 + place * step;
      swell(run, line, 1.06, 520, { delay, origin: 'left center' });
      after(run, delay + 60, () => goldUp(sparks, spot(line.querySelector('.wigilia-gift-art') ?? line, layer), 10));
    });
    await run.wait(180 + lines.length * step);
    const at = spot(gift, layer);
    ring(run, layer, at, 'gold', Math.min(at.width, at.height), { grow: 1.8 });
    sparks.burst({ x: at.x, y: at.y, count: 34, colors: SPECKS.gold, angle: -Math.PI / 2, spread: Math.PI / 1.2, speed: [80, 220], life: [420, 780], sizes: [2, 3.5], gravity: 300 });
    await run.wait(1050);
  });
}

// --- The Postrach Krainy and the Bestia Gildii -------------------------------

// Their cards' parts: the Postrach's (world-boss.js) and the Bestia's
// (guild-beast.js).
export const BOSS_PARTS = {
  worldBoss: { art: '.world-boss-art', meter: '.world-boss-hp', who: '.world-boss-who', name: '.world-boss-name', fallen: '.world-boss-fallen' },
  beast: { art: '.guild-beast-art', meter: '.guild-beast-hp', who: '.guild-beast-who', name: '.guild-beast-name', fallen: '.guild-beast-fallen' },
  gate: { art: ".gate-place[aria-pressed='true']", meter: '.gate-hp', who: '.gate-boss', name: '.gate-name', fallen: '.gate-line' },
};

// A blow (`blow`, bossBlow) on the card's boss (`parts`, BOSS_PARTS), once
// its fight's playback is closed: as the Podbój's on a guardian, a gold cut
// (a Podcięcie's two blue ones), the picture shaken and flashing, the
// damage rising beside its name and the bar draining, its HP counted down;
// a blow that felled it, then in gold, its fall's words stamped on. The bar
// and its number stand as before the blow while the page glides to them.
export function fxBossBlow(card, blow, parts) {
  if (!moving() || !blow || !card?.isConnected) return;
  const art = card.querySelector(parts.art);
  const meter = card.querySelector(parts.meter);
  if (!art) return;
  const undercut = blow.kind === 'undercut';
  const HIT = 120;
  play(card, { clip: true }, async ({ run, layer, sparks }) => {
    const fill = meter?.querySelector('.meter-fill');
    const value = meter?.querySelector('.meter-value');
    const words = value?.textContent ?? '';
    const now = formatNumber(blow.hp.to);
    const fallen = blow.fell ? card.querySelector(parts.fallen) : null;
    const held = [pin(run, fill, { width: `${Math.round(blow.from * 100)}%` }), pin(run, fallen, { opacity: 0 })];
    if (value && words.includes(now)) value.textContent = words.replace(now, formatNumber(blow.hp.from));
    await glideIntoSight(art, { then: meter });
    held.forEach((release) => release());
    if (value) value.textContent = words;
    drainBar(run, layer, meter, blow, { delay: HIT });
    const at = spot(art, layer);
    cut(run, layer, at, { length: at.width * 1.35, angle: undercut ? 14 : -40, tone: undercut ? 'system' : 'gold', double: undercut });
    if (fallen) run.animate(fallen, [{ opacity: 0 }, { opacity: 0 }], { duration: HIT + 900, fill: 'backwards' });
    await run.wait(HIT);
    shake(run, art, undercut ? 3 : 5, { duration: 400 });
    glow(run, art, undercut ? 'system' : 'danger', 620);
    flash(run, art.firstElementChild);
    sparks.burst({ x: at.x, y: at.y, count: 18, colors: undercut ? SPECKS.system : SPECKS.hit, angle: undercut ? 0 : -Math.PI / 4, spread: Math.PI / 1.6, speed: [80, 200], life: [240, 480], sizes: [1.5, 2.5], gravity: 120, shape: 'streak' });
    const who = card.querySelector(parts.who);
    const name = card.querySelector(parts.name);
    const beside = (width) => {
      if (!who || !name) return { x: at.x, y: at.y - at.height * 0.15 };
      const end = wordsEnd(name, layer);
      return { x: end.x + 12 + width / 2, y: end.y };
    };
    floatNumber(run, layer, beside, `−${formatNumber(blow.damage)}`, undercut ? 'system' : 'danger', { rise: 16 });
    if (!blow.fell) {
      await run.wait(1050);
      return;
    }
    // Felled: gold over it, its fall's words stamped on.
    await run.wait(780);
    goldBurst(run, layer, sparks, at, spot(art.parentElement ?? art, layer));
    if (fallen) stamp(run, fallen, { from: 1.25, origin: 'left center' });
    await run.wait(1000);
  });
}

// A chest of the Postrach's card opened: a chest bursting over the chests'
// title past its words, the words of what it held coming in and its pieces
// popping in one by one, each in gold.
export function fxBossChest(card) {
  if (!moving() || !card?.isConnected) return;
  const part = card.querySelector('.guild-beast-chests');
  const title = part?.querySelector('.guild-beast-subtitle');
  const opened = part?.querySelector('.guild-beast-opened');
  if (!title || !opened) return;
  const slots = [...part.querySelectorAll('.guild-beast-loot .slot')];
  play(part, { clip: true }, async ({ run, layer, sparks }) => {
    const held = [opened, ...slots].map((element) => pin(run, element, { opacity: 0 }));
    await glideIntoSight(title, { then: slots.at(-1) ?? opened });
    held.forEach((release) => release());
    const end = wordsEnd(title, layer);
    const head = spot(title, layer);
    const at = { x: Math.min(Math.max(end.x + 40, layer.clientWidth * 0.62), layer.clientWidth - 30), y: head.y };
    const opening = dropChest(run, layer, sparks, at);
    run.animate(opened, [{ opacity: 0, translate: '0 6px' }, { opacity: 1, translate: '0 0' }], { duration: 420, delay: 760, easing: EASE_OUT, fill: 'backwards' });
    slots.forEach((slot, index) => {
      const delay = 980 + index * 90;
      run.animate(slot, [{ opacity: 0, scale: 0.3 }, { opacity: 1, scale: 1.15, offset: 0.6 }, { opacity: 1, scale: 1 }], { duration: 380, delay, easing: EASE_OUT, fill: 'backwards' });
      after(run, delay + 200, () => goldUp(sparks, spot(slot, layer), 10));
    });
    await opening;
    await run.wait(700 + slots.length * 90);
  });
}
