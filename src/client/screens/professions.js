// The Profesje tab: the professions as squares with their scenes, in the
// order of their rows (`rows` of data/professions.json), the Awatar's square
// last while one of the two is still to buy (#375), and the System's words
// under "Jak to działa?" at the bottom; the Zielarstwo screen: the Systemowy Zagajnik, the profession's
// level and stats, the herbs (those the System still hides are shadows),
// the herbs to gather and the time, and the gathering under way with
// "Przewiń", "Przerwij" and its report at the end; and the Alchemia screen
// in the same way: the Systemowa Pracownia, the recipes, how many potions
// and the brewing under way; and the Rzemiosło screen: the Systemowy
// Warsztat, the patterns by slot, the rarity, how many items and the order
// under way, with the scrolls, the parts' exchange and the Przechowalnia as
// parts of their own (inParts); the Górnictwo screen: the Systemowa Kopalnia,
// the time, what a digging should bring and the digging under way; and the
// Jubilerstwo screen: the Systemowa Szlifiernia in parts too, the jewellery
// by pattern and gem, the gems set in the items worn (on the character's
// figure), the przemiana of gems and the Przechowalnia. Each work can be done
// by the character or by the Awatar Systemu, bought on its own page
// (#/profesje/awatar), which works beside the character in its own card.
// Locked, or hidden in this deployment, the tab says so as before.

import { classSprite, farmArt, goldArt, itemSprite, placeArt, portraitSprite, resourceArt, scrollArt, squareArt } from '../art.js';
import { droppedCardsSection } from '../cards.js';
import { materialIcon, piecesPicker } from '../craft-table.js';
import { jewelOresAt, patternCost } from '../craft-cost.js';
import { fill, growBar, h, icon, setTimer } from '../dom.js';
import { countOf, dateTimeFormat, formatCountdown, formatDecimal, formatMinutes, formatNumber, timeFormat } from '../format.js';
import { howButton } from '../how.js';
import { t } from '../i18n.js';
import { orbField } from '../orbs.js';
import { workScene } from '../scenes.js';
import { playSound } from '../sound.js';
import { activityFinished, call, reportCache, serverNow, state, testModeOn } from '../state.js';
import { formatWait } from '../stable.js';
import { skipControl } from '../time.js';
import { closeSheet, confirmAction, openSheet, systemPanel, toast, withButton } from '../ui.js';
import { transmuteForm } from '../transmute.js';
import { playMinigame } from '../minigame.js';
import { characterLook } from '../cosmetics.js';
import { CLASS_ICONS, SLOT_ICONS } from '../icons.js';
import { anyImproved, bareCompare, bareOf, bareTitle, chancesWords, classFits, compareTable, findMark, itemDetails, itemSummary, itemTitle, salvagedText, sortedTiles, sortPlace } from './character.js';
import { detailsFold, powerBox, simpleMode } from '../power.js';
import { lockedScreen } from './locked.js';
import { squareDoors } from '../square-doors.js';
import { foldingRow } from '../folding-row.js';
import { partRow } from '../part-row.js';
import { atHand, chestUse, haveText, inChest, withChest } from '../chest-goods.js';
import { classArt } from '../class-art.js';
import { bagTitle, itemPanel, itemTiles, pantryTitle, patternTierLevel, stepTiles, stockStrip, tierLine } from '../craft-tiles.js';
import { BREW_CHOICE, COOK_CHOICE, CRAFT_CHOICE, FARM_CHOICE, FISH_CHOICE, HASHES, HERB_CHOICE, JEWEL_CHOICE, MINE_CHOICE, WORKER_CHOICE, PROFESSIONS_HOME, chestOf, cropIcon, dishIcon, fishIcon, heldBoth, herbIcon, inLine, jewelIcon, keptText, loadChoice, mineralIcon, minutesPicker, patternIcon, percentText, potionIcon, saveChoice, supplyIcon, suppliesOf, workMinutes } from '../work-parts.js';
import { anyoneTakes, collectAll, collectBox, doingText, endedCount, gainLine, minutesLeftFor, nextRow, noHours, piecesFor, queueFull, queueNote, sendWork, shortPieces, stopButton, workArt, workerName, workerState, workersOf, workersRow, workText } from '../work-queue.js';
import { farmBoard, farmField, farmPlot, farmYield, fieldTitle } from '../farm-field.js';
import { settingForm } from '../setting-form.js';
import { choiceList } from '../choice-list.js';

const HOME = PROFESSIONS_HOME;
// The addresses of the professions with a screen.
const SCREENS = { zielarstwo: 'herbalism', alchemia: 'alchemy', rzemieslnictwo: 'crafting', gornictwo: 'mining', jubilerstwo: 'jewelcrafting', rybolowstwo: 'fishing', rolnictwo: 'farming', gotowanie: 'cooking' };
// The activity of each profession's work, and what its square says meanwhile
// (in Polish, shown through t(), i18n.js).
const WORK = {
  herbalism: { kind: 'herbs', busy: 'Zbiera zioła' },
  alchemy: { kind: 'potions', busy: 'Warzy mikstury' },
  crafting: { kind: 'items', busy: 'Wykonuje przedmioty' },
  mining: { kind: 'minerals', busy: 'Kopie' },
  jewelcrafting: { kind: 'jewels', busy: 'Pracuje w Szlifierni' },
  fishing: { kind: 'fish', busy: 'Łowi ryby' },
  farming: { kind: 'crops', busy: 'Uprawia pole' },
  cooking: { kind: 'dishes', busy: 'Gotuje' },
};
// The Awatar's page, opened by its square (#375).
const AVATAR_SLUG = 'awatar';
const AVATAR_HASH = `${HOME}/${AVATAR_SLUG}`;
// The Awatar still to buy: the first, then the second (1066), or none once
// both are bought (or the second is not in this deployment).
const nextAvatar = (avatar) => (!avatar.owned ? { avatar, which: 1 } : avatar.second && !avatar.second.owned ? { avatar: avatar.second, which: 2 } : null);
// The Stół rozbiórki, where parts are made.
export const TABLE = '#/oboz/craft-table';

// A pattern asked for in the address (#/profesje/rzemieslnictwo/<base>,
// #/profesje/jubilerstwo/<base>), from the Encyklopedia's „Do Warsztatu”
// and „Do Szlifierni” (a player's wish, 24.11.2026): the screen moves to
// its own address and chooses the pattern there once, so a later „Powrót”
// to it keeps what the player chose since.
let askedPattern = null;

// The Rzemiosło's class tiles (#457) for a character and its Warsztat's
// slots: their ids, and whether a pattern shows under one. A class's tile
// shows the patterns made for it and those for every class. A character
// whose form wears kinds of its own (988: a Nekromanta's kostur, not the
// Cień's sztylet; a Wielki Inkwizytor's miecze and topory, not the Kleryk's
// kropidła) has a tile of its form beside its class (FORM_TILE), showing
// what its gear takes (classFits). Before, the class's own tile showed the
// form's: the Kleryk's the Inkwizytor's swords (#481; the author,
// 18.12.2026: „taki błąd ze sie źle wyświetlają czasem itemy (tutaj dla
// wojownika zamiast kleryka)”).
export const FORM_TILE = 'form';
export function craftClasses(character, classes, slots) {
  const ownClass = character.classId;
  const ownGear = slots.some((slot) => slot.patterns.some((pattern) => pattern.classIds && classFits(pattern, character) !== pattern.classIds.includes(ownClass)));
  const isClass = (id) => classes.some((one) => one.id === id);
  return {
    ids: classes.flatMap((one) => (ownGear && one.id === ownClass ? [one.id, FORM_TILE] : [one.id])),
    ownGear,
    // A pattern under the tile `id`; with none picked, the character's own.
    fits: (pattern, id) => (id === FORM_TILE || !isClass(id) ? classFits(pattern, character) : !pattern.classIds || pattern.classIds.includes(id)),
    pickable: (id) => isClass(id) || (ownGear && id === FORM_TILE),
  };
}

// The form's tile's picture: its bust, else the class's icon.
const formBust = (character) => {
  const look = characterLook(character);
  return portraitSprite(look.classId, look.appearance, { bust: true, skin: look.skin, evolution: look.evolution, outfit: look.outfit }) ?? classSprite(character.classId) ?? icon(CLASS_ICONS[character.classId] ?? 'unknown', { size: 22 });
};
// A form of a work, made for the character with the Skrzynia Konta's goods
// of these kinds among its own, and again once their counts come.
const atChest = (character, kinds, form) => withChest(kinds, () => form(atHand(character)));
// What the character has of each, for the row high on a form (stockStrip).
const stockOf = (list, art, count = (each) => each.count) => list.map((each) => ({ id: each.id, art: art(each), name: each.name, count: count(each) ?? 0, chest: each.chest }));
// The chances that a made item comes out upgraded already, or the level of
// Rzemiosło it may from.
export const upgradesText = (workshop) =>
  workshop.upgrades.length === 0
    ? t('Od {level}. poziomu Rzemiosła wyrób może wyjść od razu ulepszony.', { level: workshop.upgradesFrom })
    : t('Wyrób może wyjść od razu ulepszony: {chances}.', { chances: workshop.upgrades.map((tier) => `+${tier.upgrade} (${formatDecimal(tier.chance * 100)}%)`).join(', ') });

// The chances that luck alone makes an item one or two rarities above the
// ordered one, in the author's words.
export const luckText = (workshop) =>
  t('Łut szczęścia: {one}% szans na przedmiot o wyższej rzadkości, {two}% szans na przedmiot rzadkości wyższej o 2 stopnie. Szanse rosną co 20 poziomów Rzemiosła.', {
    one: formatDecimal(workshop.luck.oneUp * 100),
    two: formatDecimal(workshop.luck.twoUp * 100),
  });

// The rarities the System still hides, each with the level of the profession
// it opens at (a player's ask of 7.12.2026, the author: „rzemiosło dotyczy
// rzadkości”, from which level which rarity): one left as before, more as a
// list naming the profession once, „Kolejne rzadkości: epicki od 25. poziomu
// Rzemiosła, legendarny od 40., …”. Null when none is hidden.
const RARITY_LEVELS = {
  crafting: {
    one: (vars) => t('Następna rzadkość: {name}, od {level}. poziomu Rzemiosła.', vars),
    first: (vars) => t('{name} od {level}. poziomu Rzemiosła', vars),
  },
  jewelcrafting: {
    one: (vars) => t('Następna rzadkość: {name}, od {level}. poziomu Jubilerstwa.', vars),
    first: (vars) => t('{name} od {level}. poziomu Jubilerstwa', vars),
  },
};
export function hiddenRarities(rarities, professionId) {
  const hidden = rarities.filter((rarity) => rarity.hidden).map(({ name, level }) => ({ name, level }));
  if (hidden.length === 0) return null;
  const say = RARITY_LEVELS[professionId];
  if (hidden.length === 1) return h('p', { class: 'muted', text: say.one(hidden[0]) });
  const list = hidden.map((vars, index) => (index === 0 ? say.first(vars) : t('{name} od {level}.', vars))).join(', ');
  return h('p', { class: 'muted', text: t('Kolejne rzadkości: {list}', { list }) });
}

// A profession's level: which one of how many, its bar, and the lines under it (`work`: the
// work in the genitive, "zbierania").
const levelHead = (profession) => [h('strong', { text: t('Poziom {level}', { level: profession.level }) }), h('span', { class: 'muted', text: ` ${t('z {max}', { max: profession.maxLevel })}` })];
const levelBar = ({ xp, xpToNext }) => h('div', { class: 'bar bar--xp', role: 'presentation' }, h('div', { class: 'bar-fill', style: { width: `${xpToNext === 0 ? 100 : (xp / xpToNext) * 100}%` } }));
// What ends the works of the professions sooner, by name: the guild's Mechanika, its
// Opiekun (`keeper`, its share of the `share`), the character's mount (`mount`: its name and
// its share, `work`), or more of them, whose shares are added (workHaste on the server).
function hasteBy(share, mount, keeper = 0) {
  const own = mount?.work ?? 0;
  const names = [share - own - keeper > 0.0005 && t('Mechanika Gildii'), keeper > 0 && t('Opiekun Grodu'), own > 0 && mount.name].filter(Boolean);
  return names.length > 1 ? t('{first} i {last}', { first: names.slice(0, -1).join(', '), last: names.at(-1) }) : names[0];
}
function levelLines(profession, work) {
  const { haste = 0, keeperHaste } = state.character?.professions ?? {};
  return [
    h('p', { class: 'muted', text: profession.xpToNext === 0 ? t('Najwyższy poziom.') : t('Do następnego poziomu: {time} {work}.', { time: formatMinutes(profession.xpToNext - profession.xp), work }) }),
    h('p', { class: 'profession-stats', text: profession.stats.map((stat) => `${stat.name} +${formatNumber(stat.bonus)}`).join(' · ') }),
    // Every work here ends that much sooner, the character's and the
    // Awatar's (gracz (poz. 135), 3.12.2026).
    haste > 0 && h('p', { class: 'muted', text: t('{what}: praca w profesjach trwa o {share}% krócej.', { what: hasteBy(haste, state.character.mount, keeperHaste), share: formatDecimal(Math.round(haste * 1000) / 10) }) }),
  ];
}
export const levelCard = (profession, work) =>
  h('section', { class: 'card profession-card', 'aria-label': t('{name}, poziom {level}', { name: profession.name, level: profession.level }) }, h('p', { class: 'profession-card-head' }, levelHead(profession)), levelBar(profession), levelLines(profession, work));

// What the System still hides, as shadows: a row for each level that
// shows them, with its words (`unknown(count)` names them: "2 nieznane
// minerały").
export function shadows(hidden, art, unknown) {
  const levels = [...new Set(hidden.map((each) => each.level))].sort((a, b) => a - b);
  if (levels.length === 0) return null;
  return h(
    'ul',
    { class: 'choice-rows mine-shadows' },
    levels.map((level) => {
      const group = hidden.filter((each) => each.level === level);
      return h(
        'li',
        { class: 'choice-hidden', role: 'img', 'aria-label': `${unknown(group.length)}. ${group[0].hint}` },
        h('span', { class: 'choice-shadows' }, group.map((each) => h('span', { class: 'choice-shadow' }, art(each.id)))),
        h('span', { class: 'choice-meta', text: group[0].hint }),
      );
    }),
  );
}

// A title with a large "Powrót" on the right, as in the report.
function backHeading(title, subtitle, hash) {
  return h(
    'div',
    { class: 'page-heading page-heading--back' },
    h('div', { class: 'page-heading-text' }, h('h1', { class: 'page-title', tabindex: '-1', text: title }), subtitle && h('p', { class: 'page-subtitle', text: subtitle })),
    h('a', { class: 'button button--system back-button', href: hash }, icon('back', { size: 20 }), t('Powrót')),
  );
}

// The level of an order's items, in the Warsztat (the author, 3.12.2026:
// „Spraw by ten suwak poziomów można było ukryć jednym kliknięciem opcji…”)
// and in the Szlifiernia (13.12.2026: „Jubilerstwo powinno mieć te sama
// opcje co Rzemiosło”): a box for the character's own level, ticked as it
// starts, and with it off a slider from the pattern's Tier (`least`) up to
// the character's level (`most`), with buttons for one level at a time.
// `texts`: the box's words (`box`), the slider's name (`title`) and the
// line under it (`note`); `onTop` takes the box's state, `onLevel` a level
// let go, and what an order takes follows it.
export function itemLevelChoice({ id, least, most, level, top, texts, onTop, onLevel }) {
  const box = h('input', { type: 'checkbox', id, class: 'avoid-rare-box', checked: top, onChange: () => onTop(box.checked) });
  return [h('label', { class: 'avoid-rare', for: id }, box, h('span', { text: texts.box })), !top && itemLevelPicker({ least, most, level, texts, onLevel })];
}

function itemLevelPicker({ least, most, level, texts, onLevel }) {
  const value = h('output', { class: 'duration-value', 'aria-live': 'off' });
  const slider = h('input', {
    type: 'range',
    class: 'duration-slider',
    min: least,
    max: most,
    step: 1,
    value: level,
    'aria-label': texts.title,
    onInput: () => label(Number(slider.value)),
    onChange: () => onLevel(Number(slider.value)),
  });
  const stepButton = (sign, text) =>
    h('button', {
      type: 'button',
      class: 'button button--world duration-step',
      'aria-label': text,
      text: sign < 0 ? '−' : '+',
      disabled: sign < 0 ? level <= least : level >= most,
      onClick: () => onLevel(Math.min(most, Math.max(least, level + sign))),
    });
  function label(shown) {
    value.textContent = t('poziom {level}', { level: formatNumber(shown) });
    slider.setAttribute('aria-valuetext', value.textContent);
    slider.style.setProperty('--fill', `${((shown - least) / (most - least)) * 100}%`);
  }
  label(level);
  return [
    h(
      'div',
      { class: 'duration-picker' },
      h('p', { class: 'duration-head' }, h('span', { class: 'duration-title' }, texts.title), value),
      h('div', { class: 'duration-row' }, stepButton(-1, t('Niższy poziom')), slider, stepButton(1, t('Wyższy poziom'))),
      h('p', { class: 'duration-scale', 'aria-hidden': 'true' }, h('span', { text: formatNumber(least) }), h('span', { text: formatNumber(most) })),
    ),
    h('p', { class: 'muted', text: texts.note }),
  ];
}

// Who takes a new work until the player picks someone, of those who can (`able`, as workerState
// has them): an Awatar before the character (#377, the author, 16.12.2026: „Niech system wybiera
// domyślnie przy profesji najpierw awatara”), also one at work with room in its queue (a
// moderator, 1.01.2027: „automatycznie wrzuca mi to na postać, zamiast na awatara, który ma
// jeszcze sloty kolejki”). Of two Awatary the one free first, and of two free now the one picked
// last (`last`, its number).
/**
 * @param {{ number: number, queued: boolean, endsAt: number | null }[]} able
 * @param {number} last
 */
export function firstWorker(able, last) {
  const freeAt = ({ queued, endsAt }) => (queued ? (endsAt ?? Infinity) : 0);
  const avatars = able.filter((one) => one.number !== 0).sort((one, other) => freeAt(one) - freeAt(other) || Number(other.number === last) - Number(one.number === last));
  return (avatars[0] ?? able[0]).number;
}

export function mountProfessions(container, { params, navigate }) {
  const locked = lockedScreen('professions', 'Profesje');
  // null on the Awatar's page too, so no pattern asked for is taken there.
  const professionId = (params.profession && SCREENS[params.profession]) ?? null;
  const avatarPage = params.profession === AVATAR_SLUG;
  // An unknown profession in the address leads back to the tab.
  if (params.profession && !professionId && !avatarPage) {
    location.replace(HOME);
    return {};
  }
  if (params.pattern) {
    if (professionId === 'crafting' || professionId === 'jewelcrafting') askedPattern = { professionId, id: params.pattern };
    location.replace(HASHES[professionId] ?? HOME);
    return {};
  }
  const asked = askedPattern?.professionId === professionId ? askedPattern.id : null;
  askedPattern = null;
  const choice = loadChoice(HERB_CHOICE); // { herbs: [ids], minutes }
  const brewChoice = loadChoice(BREW_CHOICE); // { recipe, count }
  const craftChoice = loadChoice(CRAFT_CHOICE); // { slot, pattern, rarity, count, topLevel }
  const mineChoice = loadChoice(MINE_CHOICE); // { minutes }
  const jewelChoice = loadChoice(JEWEL_CHOICE); // { slot, pattern, rarity, count, topLevel }
  const fishChoice = loadChoice(FISH_CHOICE); // { fish: [ids], minutes }
  const farmChoice = loadChoice(FARM_CHOICE); // { plots: [id or null], crop, minutes }
  const cookChoice = loadChoice(COOK_CHOICE); // { recipe, count }
  // The pattern asked for becomes the last choice of its place, with its
  // slot, if the character knows it.
  if (asked) {
    const crafting = professionId === 'crafting';
    const place = crafting ? state.character.professions?.workshop : state.character.professions?.jewelcrafting;
    const slot = place?.slots.find((each) => each.patterns.some((pattern) => pattern.id === asked && !pattern.hidden));
    if (slot) {
      const last = crafting ? craftChoice : jewelChoice;
      Object.assign(last, { slot: slot.id, pattern: asked });
      saveChoice(crafting ? CRAFT_CHOICE : JEWEL_CHOICE, last);
    }
  }
  let lockedScreenShown = null;
  let shownState = null;
  // The open part of the Rzemiosło or of the Jubilerstwo, by its id: the first one, the
  // patterns, at every visit.
  let openPart = null;
  // The step of przemiana chosen in the Szlifiernia (913 A), by its gem.
  let transmuteChoice = null;
  // The items marked in the Przechowalnia, by id, whichever screen shows it.
  const storageMarks = new Set();
  // The Moc of the Przechowalnia's items asked so far (storageComparison).
  const storagePowers = new Map();
  // The works under way on the screen, each with its countdown, bar, scene
  // and "Przewiń": the character's and the Awatar's.
  let timers = [];
  // Who works on the tab itself, with their times (workersRow).
  let people = null;
  // Whether the System's rules stand on the tab itself, brought out for the narrator.
  let rulesOut = false;
  // Whom the player picked to work (workerPicker), for as long as this card is open.
  let picked = null;

  // What the screen shows depends on: the work under way (or not) of the
  // character and of the Awatar, whether it has ended, and test mode.
  const stateKey = (character, now = serverNow()) => {
    const works = [character.activity, character.professions?.avatar?.activity, character.professions?.avatar?.second?.activity];
    return JSON.stringify([
      ...works.flatMap((work) => [work?.kind ?? null, work?.startedAt ?? null, activityFinished(work, now)]),
      character.professions?.avatar?.owned ?? false,
      character.professions?.avatar?.second?.owned ?? false,
      state.user.testMode && testModeOn(),
      // The queues of orders: what ended and what waits in each.
      (character.professions?.queue?.workers ?? []).map((one) => [...one.done, ...one.waiting].map((order) => order.id).join()),
      character.professions?.queue?.places ?? 0,
      // What waits in the Przechowalnia.
      (character.professions?.storage?.items ?? []).map((item) => item.id).join(),
    ]);
  };

  function render() {
    const character = state.character;
    if (!character.professions) {
      lockedScreenShown ??= locked(container);
      lockedScreenShown.update();
      return;
    }
    lockedScreenShown = null;
    shownState = stateKey(character);
    timers = [];
    people = null;
    if (avatarPage) {
      renderAvatar(character);
      return;
    }
    if (professionId === 'herbalism') {
      renderHerbalism(character);
      return;
    }
    if (professionId === 'alchemy') {
      renderAlchemy(character);
      return;
    }
    // Rzemiosło locked in this deployment leads back to the tab.
    if (professionId === 'crafting' && !character.professions.workshop) {
      location.replace(HOME);
      return;
    }
    if (professionId === 'crafting') {
      renderCrafting(character);
      return;
    }
    // Górnictwo and Jubilerstwo below their level lead back to the tab.
    if (professionId === 'mining' || professionId === 'jewelcrafting') {
      if (!character.professions[professionId]) {
        location.replace(HOME);
        return;
      }
      if (professionId === 'mining') renderMining(character);
      else renderJewelcraft(character);
      return;
    }
    // Rybołówstwo below its level, or hidden in this deployment, leads back
    // to the tab.
    if (professionId === 'fishing') {
      if (!character.professions.fishing) {
        location.replace(HOME);
        return;
      }
      renderFishing(character);
      return;
    }
    // Rolnictwo below its level, or hidden in this deployment, leads back
    // to the tab.
    if (professionId === 'farming') {
      if (!character.professions.farming) {
        location.replace(HOME);
        return;
      }
      renderFarming(character);
      return;
    }
    // Gotowanie below its level, or hidden in this deployment, leads back
    // to the tab.
    if (professionId === 'cooking') {
      if (!character.professions.cooking) {
        location.replace(HOME);
        return;
      }
      renderCooking(character);
      return;
    }
    // The System's rules behind a button at the very bottom (#375; the
    // author, 15.12.2026: „info systemowe i jak to działa niech zejdzie na
    // sam dół ukryte wlasnie pod "Jak to działa?"”). The narrator asks to
    // read them while no tap gets through to the button (664): for him they
    // come out on the page itself.
    const intro = h(
      'div',
      {
        'data-guide': 'professions-intro',
        onUnfold: (event) => {
          rulesOut = true;
          fill(event.currentTarget, systemRules());
        },
      },
      rulesOut ? systemRules() : howButton(() => ({ label: t('Profesje'), rules: state.content.how?.professions })),
    );
    // Who works, over the squares: each worker's figure and queue (3197).
    people = character.professions.queue ? workersRow(character) : null;
    const ready = endedCount(character) > 0;
    fill(
      container,
      h('div', { class: 'page-heading' }, h('h1', { class: 'page-title', tabindex: '-1', text: t('Profesje') })),
      people &&
        h(
          'section',
          { class: 'wq', 'aria-label': t('Kto pracuje'), 'data-guide': 'professions-queue' },
          h('div', { class: 'wq-head' }, h('h2', { class: 'wq-label', text: t('Kto pracuje') }), !ready && h('span', { text: t('stuknij, żeby ułożyć kolejkę') })),
          people.element,
          ready && collectBox(navigate),
        ),
      doors(character),
      intro,
    );
  }

  const systemRules = () => systemPanel(...state.content.how?.professions.map(({ name, text }) => h('p', { class: 'system-text' }, h('b', { text: `${name}. ` }), text)));

  // The professions as squares (#375; the author, 15.12.2026: „Profesje z
  // kolei zrób w tym nowym stylu kwadratowych kafelków z dodatkowym
  // kafelkiem kupna Awatarów, które znika gdy oba Awatary są kupione”), in
  // the order of their rows (`rows`, data/professions.json; without rows as
  // listed), two in a row on a phone and four on a computer, each with its
  // level or the work under way there under its name and the gold dot while
  // a report waits there; last, while one of the two Awatary is still to
  // buy, the Awatar's square with its price, opening its page.
  function doors(character) {
    const { list, rows, avatar } = character.professions;
    const byId = Object.fromEntries(list.map((profession) => [profession.id, profession]));
    const order = (rows?.length > 0 ? rows.flat() : list.map((profession) => profession.id)).filter((id) => byId[id]);
    const next = nextAvatar(avatar);
    const offer = next && { id: 'avatar', art: 'professions-avatar', name: next.avatar.name, hash: AVATAR_HASH, note: t('{gold} złota', { gold: formatNumber(next.avatar.price) }) };
    return h(
      'div',
      { 'data-guide': 'professions-list' },
      squareDoors([...order.map((id) => door(byId[id], character)), ...(offer ? [offer] : [])], { label: t('Profesje'), guide: 'professions-door', open: () => {} }),
    );
  }

  // One profession's square: its level, or the work under way there of the
  // character or of an Awatar, under its name; grey under its lock with the
  // level it opens at, or with "Wkrótce" while it is still to come.
  function door(profession, character) {
    const base = { id: profession.id, art: `professions-${profession.id}`, name: profession.name, hash: HASHES[profession.id] ?? HOME };
    if (profession.soon) return { ...base, soon: true };
    // A profession that opens later than the tab waits for its level.
    if (profession.locked) {
      const { unlockLevel: level } = profession;
      return { ...base, lock: { words: t('od poz. {level}', { level }), said: t('{name}: od poziomu postaci {level}', { name: profession.name, level }) } };
    }
    const work = WORK[profession.id];
    const here = (activity) => (work && activity?.kind === work.kind ? activity : null);
    const own = here(character.activity);
    const avatarHere = here(character.professions.avatar.activity);
    // The second Awatar's (1066, 1070.2).
    const secondHere = here(character.professions.avatar.second?.activity);
    let note = t('poz. {level}', { level: profession.level });
    if (own) note = activityFinished(own) ? t('Raport gotowy') : t(work.busy);
    else if (avatarHere) note = activityFinished(avatarHere) ? t('Raport Awatara') : t('Pracuje Awatar');
    else if (secondHere) note = activityFinished(secondHere) ? t('Raport Drugiego Awatara') : t('Pracuje Drugi Awatar');
    // What ended here before a queue went on elsewhere (work-queue.js).
    const waits = work && workersOf(character).some((number) => workerState(number, character).ended.some((one) => one.kind === work.kind));
    if (waits && !own && !avatarHere && !secondHere) note = t('Gotowe');
    const ready = waits || [own, avatarHere, secondHere].some((activity) => activity && activityFinished(activity));
    return { ...base, note, dot: ready && t('Raport gotowy') };
  }

  // The Awatar's page (#375), opened by its square: the next of the two to
  // buy, what it does, its price and the button to buy it; with both
  // bought, back to the tab. The Awatary bought say nothing on the tab: the
  // squares of the professions they work in say it (the author: „info ze
  // screena o Awatarze jak jest kupiony niech przestanie występować”).
  function renderAvatar(character) {
    const next = nextAvatar(character.professions.avatar);
    if (!next) {
      location.replace(HOME);
      return;
    }
    fill(container, backHeading(next.avatar.name, null, HOME), avatarOffer(character, next.avatar, next.which));
  }

  // One Awatar's offer (`which`: 1 the first, 2 the second): its scene,
  // what it does, its price, the gold still missing and the button.
  function avatarOffer(character, avatar, which) {
    const short = avatar.price - character.gold;
    const scene = squareArt('professions-avatar');
    return h(
      'section',
      { class: 'card avatar-card', 'aria-label': avatar.name },
      scene && h('img', { class: 'avatar-offer-art', src: scene, alt: '', width: 126, height: 126, decoding: 'async', draggable: 'false' }),
      // In the simplified mode what the Awatar does, in one line, and the
      // description under "Pełny opis" (#299).
      simpleMode() && avatar.brief
        ? [h('p', { class: 'region-description', text: avatar.brief }), detailsFold(t('Pełny opis'), h('p', { class: 'region-description', text: avatar.description }), { keep: 'avatar' })]
        : h('p', { class: 'region-description', text: avatar.description }),
      h('p', { class: 'avatar-price' }, goldArt(20), ` ${t('{gold} złota, jednorazowo i na zawsze', { gold: formatNumber(avatar.price) })}`),
      short > 0 && h('p', { class: 'muted', text: t('Brakuje jeszcze {gold} złota.', { gold: formatNumber(short) }) }),
      h('button', {
        type: 'button',
        class: 'button button--system',
        text: which === 2 ? t('Kup drugiego Awatara') : t('Kup Awatara'),
        disabled: short > 0,
        onClick: async (event) => {
          const button = event.currentTarget;
          const sure = await confirmAction({
            title: t('Kupić: {name}?', { name: avatar.name }),
            text: t('Zapłacisz {gold} złota. Zakup jest jednorazowy i na zawsze.', { gold: formatNumber(avatar.price) }),
            confirmLabel: t('Kup'),
          });
          if (!sure) return;
          await withButton(button, async () => {
            const { text } = await call('POST', '/api/avatar/buy', which === 2 ? { avatar: 2 } : undefined);
            toast(text);
          });
        },
      }),
    );
  }

  function renderHerbalism(character) {
    const { list, gathering } = character.professions;
    const profession = list.find((candidate) => candidate.id === gathering.professionId);
    fill(
      container,
      backHeading(profession.name, t('poziom {level}', { level: profession.level }), HOME),
      // What the character and the Awatar are doing comes first, so a
      // report to claim is always at the top, above the place (the author).
      works(character, 'herbs', gatheringCard),
      testTools(character, 'herbs', t('Tryb testowy: zbieranie skończy się od razu, z tym samym wynikiem.')),
      placeCard(gathering.place, profession),
      levelCard(profession, t('zbierania')),
      atChest(character, ['herb'], (mine) => gatherForm(mine, mine.professions.gathering)),
    );
  }

  function renderAlchemy(character) {
    const { list, brewing } = character.professions;
    const profession = list.find((candidate) => candidate.id === brewing.professionId);
    fill(
      container,
      backHeading(profession.name, t('poziom {level}', { level: profession.level }), HOME),
      works(character, 'potions', brewingCard),
      testTools(character, 'potions', t('Tryb testowy: warzenie skończy się od razu, z tym samym wynikiem.')),
      placeCard(brewing.place),
      levelCard(profession, t('warzenia')),
      atChest(character, ['herb', 'pantry', 'part', 'potion'], (mine) => brewForm(mine, mine.professions.brewing)),
    );
  }

  // The Rzemiosło and the Jubilerstwo with their parts as small pictures in a row
  // (part-row.js), in place of the tabs (3788 B, DECISIONS.md, „Rzemiosło i Jubilerstwo w
  // kafelkach”). Over the row the works under way, an Awatar's in one row, and the level
  // with the place in another, so that the patterns show at once on a phone too; right
  // under it the open part, with how its work goes at the very bottom. `kind`, `card`,
  // `test` and `work`: the works here, as works, testTools and levelLines take them.
  // `parts`: the row's, each with `body()`, what it shows, and `how`, whose rules it has
  // (the content's `how`).
  function inParts(character, { kind, card, test, work, profession, place, parts }) {
    const open = parts.find((part) => part.id === openPart) ?? parts[0];
    fill(
      container,
      backHeading(profession.name, place.name, HOME),
      works(character, kind, card, { rows: true }),
      testTools(character, kind, test),
      foldingRow(`level-${profession.id}`, 'profession-level', [h('span', { class: 'profession-level-words' }, levelHead(profession)), levelBar(profession)], () => [levelLines(profession, work), placeCard(place)]),
      partRow(parts, {
        open: open.id,
        label: place.name,
        onPick: (id) => {
          openPart = id;
          render();
        },
      }),
      h('div', { class: 'stack open-part', role: 'tabpanel', 'aria-label': open.name }, open.body(), open.how && howButton(() => ({ label: open.name, rules: state.content.how?.[open.how] }))),
    );
  }

  // The Warsztat with its patterns, the scrolls for the Kowadło, the parts' exchange and
  // the Przechowalnia.
  function renderCrafting(character) {
    const { list, workshop, storage } = character.professions;
    inParts(character, {
      kind: 'items',
      card: craftingCard,
      test: t('Tryb testowy: wyrób skończy się od razu, z tym samym wynikiem.'),
      work: t('wyrobu'),
      profession: list.find((candidate) => candidate.id === workshop.professionId),
      place: workshop.place,
      parts: [
        { id: 'workshop', name: t('Warsztat'), art: 'professions-crafting', body: () => atChest(character, ['part', 'resource'], (mine) => craftForm(mine, workshop)) },
        {
          id: 'scrolls',
          name: t('Zwoje'),
          art: 'workshop-scrolls',
          body: () => ['scroll', 'steadyScroll'].filter((which) => workshop[which]).map((which) => atChest(character, ['part', 'scroll'], (mine) => scrollForm(mine, mine.professions.workshop, which))),
        },
        { id: 'exchange', name: workshop.exchange.title, art: 'workshop-parts', body: () => atChest(character, ['part'], (mine) => partExchange(mine, workshop)) },
        ...(storage ? [storagePart(character)] : []),
      ],
    });
  }

  // The Przechowalnia, one for both, with how many items wait in it.
  function storagePart(character) {
    const count = character.professions.storage.items.length;
    return { id: 'storage', name: t('Przechowalnia'), art: 'workshop-storage', count, said: count > 0 ? t('Przechowalnia ({count})', { count: formatNumber(count) }) : null, body: () => storageCard(character) };
  }

  // Who takes a new work (work-queue.js): the character at home or at a
  // work, and each Awatar, whose queue has a place; the free ones first.
  const anyoneFree = (number, character) => {
    const worker = workerState(number, character);
    return worker.takes && !worker.queued;
  };

  // The works of `kind` here, by `card`: the character's and the Awatar's
  // under its name. A report to claim comes first. What the character does
  // elsewhere while no one can take this work the form says, locked
  // (workerPicker). With `rows` an Awatar's work under way stands in one row
  // that unfolds its card (3788 B); the character's own stays open, for the
  // Kulki Profesji over it.
  function works(character, kind, card, { rows = false } = {}) {
    const { avatar } = character.professions;
    const activity = character.activity;
    const own = activity?.kind === kind ? card(activity, false) : null;
    // Each Awatar's (the second's too, 1066) under its name.
    const theirs = (one, which) => {
      const work = one?.activity?.kind === kind ? one.activity : null;
      if (work && rows && !activityFinished(work)) return { finished: false, element: workRow(work, one.name, which, card) };
      return work && { finished: activityFinished(work), element: h('section', { class: 'stack', 'aria-label': one.name }, h('h2', { class: 'section-title', text: one.name }), card(work, which)) };
    };
    const ownDone = activity?.kind === kind && activityFinished(activity);
    const all = [{ finished: ownDone, element: own }, theirs(avatar, true), theirs(avatar.second, 2)].filter((one) => one?.element);
    // What ended here before a work of a queue that goes on elsewhere, and
    // waits to be collected (work-queue.js).
    const ended = workersOf(character).some((number) => workerState(number, character).ended.some((work) => work.kind === kind && work.id !== undefined));
    const waits = ended && all.every((one) => !one.finished) && systemPanel(t('Gotowe zlecenia czekają na odbiór.'), claimButton(false));
    // A report to claim comes first, the character's before the Awatars'.
    return [waits, ...all.filter((one) => one.finished).map((one) => one.element), ...all.filter((one) => !one.finished).map((one) => one.element)];
  }

  // An Awatar's work under way in one row: what is made, by whom, how long yet
  // and how far it is; under it, once unfolded, its whole card.
  function workRow(activity, name, avatar, card) {
    const countdown = h('span', { class: 'work-row-left', 'aria-live': 'off' });
    const progress = h('span', { class: 'bar-fill bar-fill--system' });
    const timer = { activity, countdown, progress, skipper: { update() {} } };
    timers.push(timer);
    showTimer(timer, serverNow());
    const [art] = activity.scroll ? [scrollArt(activity.base.id, 32)] : workArt(activity);
    return foldingRow(
      `work-${avatar}`,
      'work-row',
      [
        h('span', { class: 'work-row-art', 'aria-hidden': 'true' }, art),
        h('span', { class: 'work-row-text' }, h('strong', { text: name }), h('span', { text: workText(activity) })),
        countdown,
        h('span', { class: 'work-row-bar', 'aria-hidden': 'true' }, progress),
      ],
      () => card(activity, avatar),
    );
  }

  // The one Awatar by its whole name, „Awatar Systemu”, the two of them
  // short, „Awatar” and „Drugi Awatar”.
  const pickName = (number, character) => (number === 1 && workersOf(character).length === 2 ? (character.professions.avatar.name ?? workerName(1)) : workerName(number));
  // Why no one can take a new work: what each does, in place of the choice
  // of who works, and that its queue has no place. The names and what they
  // do are joined here, as in the notes below.
  function lockNote(character) {
    const lines = workersOf(character).map((number) => {
      const { running, ended } = workerState(number, character);
      const doing = doingText(number, character);
      const name = pickName(number, character);
      if (!running && ended.length > 0) return t('{name} czeka na odbiór raportu.', { name });
      return doing && `${name} ${doing}.`;
    });
    const full = workersOf(character).some((number) => character.professions.queue && workerState(number, character).taken >= character.professions.queue.places);
    return h(
      'div',
      { class: 'stack work-locked' },
      h('p', { class: 'work-locked-title' }, icon('lock', { size: 14 }), h('span', { text: full ? t('Zablokowane, bo wszyscy są zajęci, a w kolejce nie ma miejsca:') : t('Zablokowane, bo wszyscy są zajęci:') })),
      lines.filter(Boolean).map((line) => h('p', { class: 'muted', text: line })),
    );
  }

  // Under what a work brings, takes and how long it is, a line of its own: what it brings its
  // profession (a player, 28.12.2026).
  function gainNote(id) {
    const element = h('p', { class: 'herb-estimate' });
    return {
      element,
      show(minutes) {
        element.textContent = gainLine(id, minutes) ?? '';
        element.hidden = !element.textContent;
      },
    };
  }

  // Who takes a new work, over its start button: the character, the Awatar
  // and the second Awatar (1066, 1070.4), as many as there are. Until the
  // player picks one, an Awatar that can take the work as long as it is set
  // here (`lasts`), at once or behind what it does, into its queue (3197),
  // and the character when none can (firstWorker). Postać chosen while an
  // Awatar is free asks first, saying the Awatar can do the work (the author,
  // 16.12.2026: „gdy gracz wybierze opcje Postac mimo Awatara wolnego niech
  // pyta go i informuje ze Awatar moze pracować”). `start(button, words)`
  // gives the start button its words, „Dodaj do kolejki” for a worker at
  // work, and `send` its request.
  function workerPicker(character) {
    const numbers = workersOf(character);
    const states = numbers.map((number) => workerState(number, character));
    const takes = Object.fromEntries(states.map((one) => [one.number, one.takes]));
    // No one takes a new work: the form stays, to look through, its start
    // locked, and this says why (the author, 18.12.2026: „Niech po prostu
    // Rzemiosło będzie zablokowane bo Awatar, Postać itd. coś robi”).
    if (!states.some((one) => one.takes)) {
      const start = (button, words) => {
        button.textContent = words;
        button.setAttribute('disabled', '');
      };
      return { element: lockNote(character), locked: true, lasts() {}, fits: (most) => most, short: () => null, onPick() {}, start, send: async () => {} };
    }
    const ids = ['character', 'avatar', 'avatar2'];
    const free = Object.fromEntries(numbers.map((number) => [ids[number], anyoneFree(number, character)]));
    const last = ids.indexOf(loadChoice(WORKER_CHOICE).worker);
    const able = states.filter((one) => one.takes);
    // The one to work now: picked here, or else the first of those whose queue has the hours
    // for so many `minutes`, and of all who take a work when nobody's has.
    const chosen = (minutes) => {
      if (takes[picked]) return picked;
      const fit = able.filter((one) => minutesLeftFor(one.number, null, character) >= minutes);
      return firstWorker(fit.length > 0 ? fit : able, last);
    };
    let worker = chosen(0);
    // Whose queues count for how long the work may be: the one picked here, or all of them
    // while none is, as the choice goes to one who has the hours for it.
    const taking = () => (takes[picked] ? [picked] : able.map((one) => one.number));
    const picks = [];
    const row = h('div', { class: `segmented${numbers.length > 2 ? ' segmented--three' : ''}`, role: 'group', 'aria-label': t('Kto pracuje') });
    // When each of them would begin it, once one is at work: the words of the one chosen, in
    // the place of all of them (styles.css, .worker-says), so that the slider under them stays
    // where it is as the choice changes with the length on it.
    const begins = able.some((one) => one.queued) ? able.map(({ number }) => ({ number, line: h('p', { class: 'muted', text: queueNote(number) || t('To zlecenie ruszy od razu.') }) })) : [];
    const starts = [];
    const show = () => {
      fill(
        row,
        numbers.map((number) =>
          h('button', {
            type: 'button',
            class: 'segmented-option',
            'aria-pressed': worker === number,
            disabled: !takes[number],
            text: pickName(number, character),
            onClick: async () => {
              const idle = worker !== 0 && free[ids[worker]] ? pickName(worker, character) : null;
              if (number === 0 && idle) {
                const sure = await confirmAction({
                  title: t('{name} jest wolny', { name: idle }),
                  text: t('{name} może wykonać tę pracę za postać, a postać będzie w tym czasie wolna, na przykład na wyprawę. Czy mimo to ma pracować postać?', { name: idle }),
                  confirmLabel: t('Niech pracuje postać'),
                  cancelLabel: t('Niech pracuje {name}', { name: idle }),
                });
                if (!sure) return;
              }
              worker = number;
              picked = number;
              saveChoice(WORKER_CHOICE, { worker: ids[number] });
              show();
              for (const each of picks) each();
            },
          }),
        ),
      );
      for (const { number, line } of begins) line.classList.toggle('worker-says--other', number !== worker);
      for (const each of starts) each();
    };
    const queued = () => workerState(worker).queued;
    // Why one of them cannot take it. What the character does and its name
    // are joined here, not in one text of t(): a key of nothing but
    // "{name} {doing}." would match any message the server translates by
    // its shape (translateMessage, src/server/i18n.js).
    const notes = states
      .filter((one) => !one.takes)
      .map((one) => (one.away ? `${pickName(one.number, character)} ${doingText(one.number, character)}.` : queueFull(one.number)));
    show();
    return {
      element:
        numbers.length > 1 || begins.length > 0 || notes.length > 0
          ? h(
              'div',
              { class: 'stack worker-picker' },
              numbers.length > 1 && [h('p', { class: 'duration-title', text: t('Kto pracuje') }), row],
              begins.length > 0 && h('div', { class: 'worker-says' }, begins.map(({ line }) => line)),
              ...notes.map((text) => h('p', { class: 'muted', text })),
            )
          : null,
      locked: false,
      // How many pieces of `each` minutes, of `most`, the hours of their queues hold, and why no
      // more (`fits`) or none: one order is never longer than a queue (the author, 2.01.2027).
      fits: (most, each) => Math.max(...taking().map((number) => piecesFor(number, most, each))),
      short(most, fits) {
        if (fits >= most) return null;
        if (fits < 1) return h('p', { class: 'herb-room herb-room--full', text: noHours() });
        const longest = taking().reduce((best, number) => (minutesLeftFor(number, null, character) > minutesLeftFor(best, null, character) ? number : best));
        return h('p', { class: 'muted', text: shortPieces(longest, fits) });
      },
      // Called as the player picks another of them, whose hours may be others.
      onPick: (change) => picks.push(change),
      lasts(minutes) {
        const next = chosen(minutes);
        if (next === worker) return;
        worker = next;
        show();
      },
      start(button, words, waiting = t('Dodaj do kolejki')) {
        const say = () => (button.textContent = queued() ? waiting : words);
        starts.push(say);
        say();
      },
      async send(path, body) {
        const added = await sendWork(worker, path, body);
        // The work's card is at the top, above the long form.
        window.scrollTo(0, 0);
        if (added) toast(t('Zlecenie czeka w kolejce.'));
      },
    };
  }

  // Test mode only: one button that ends the work of `kind` at once.
  function testTools(character, kind, text) {
    const going = [character.activity, character.professions.avatar.activity, character.professions.avatar.second?.activity].some((work) => work?.kind === kind && !activityFinished(work));
    if (!state.user.testMode || !testModeOn() || !going) return null;
    return h(
      'div',
      { class: 'test-tools' },
      h('p', { class: 'test-tools-text', text }),
      h('button', {
        type: 'button',
        class: 'button button--test',
        text: t('Pomiń czas'),
        onClick: (event) => withButton(event.currentTarget, () => call('POST', '/api/test/skip-time')),
      }),
    );
  }

  // The place's picture dim behind its name and the System's words, and how
  // the work of its `profession` goes under "Jak to działa?", as on the Salon
  // Gier (the author: descriptions short, the rest behind it).
  function placeCard(place, profession = null) {
    const art = placeArt(place.id);
    const card = h(
      'section',
      { class: `card place-card${art ? ' place-card--art' : ''}`, 'aria-label': place.name },
      h('h2', { class: 'card-title', text: place.name }),
      h('p', { class: 'region-description', text: place.description }),
      profession && howButton(() => ({ label: profession.name, rules: state.content.how?.[profession.id] })),
    );
    if (art) card.style.setProperty('--place-art', `url("${art}")`);
    return card;
  }

  // "Odbierz raport" of a work that has ended, the character's or the
  // Awatar's (`avatar`: true the first, 2 the second): its mini-game first
  // (minigame.js; 1006), whose taps go with the claim, or none when skipped
  // or for a work without one.
  function claimButton(avatar) {
    return h('button', {
      type: 'button',
      class: 'button button--system',
      text: endedCount() > 1 ? t('Odbierz wszystko') : t('Odbierz raport'),
      onClick: (event) =>
        withButton(event.currentTarget, async () => {
          const professions = state.character?.professions;
          const work = avatar === 2 ? professions?.avatar?.second?.activity : avatar ? professions?.avatar?.activity : state.character?.activity;
          // With more to collect, or one whose queue has gone on to the next,
          // all of it at once, with one mini-game (work-queue.js, 3141 A).
          if (endedCount() > 1 || !activityFinished(work)) {
            await collectAll(navigate);
            return;
          }
          const played = await playMinigame(work, avatar);
          const body = { ...(avatar === 2 && { avatar: 2 }), ...(played && { minigame: played }) };
          const { report } = await call('POST', avatar ? '/api/avatar/claim' : '/api/hunts/claim', Object.keys(body).length > 0 ? body : undefined);
          // A work the game can no longer finish gave back what it took.
          if (report) openReport(report);
          else toast(t('Tej pracy nie da się już dokończyć. Zabrane rzeczy wróciły.'));
        }),
    });
  }

  function openReport(report) {
    reportCache.set(String(report.id), report);
    state.freshReport = String(report.id);
    navigate(`#/raport/${report.id}`);
  }

  // A work under way: its looping scene (scenes.js), what and for how long,
  // the countdown and its bar, the time of the report, "Przewiń" (`label`
  // names the work) and the button that calls the character, or the Awatar,
  // back; `extra`, what follows them and goes on with the time (the
  // Systemowe Pole's plants), { element, update(done) }.
  function workUnderWay(activity, what, label, cancel, avatar, extra = null) {
    // A work the guild's Mechanika, its Opiekun or the mount ends sooner (workSpan in the
    // engine; `mount` and `keeper`, as the work keeps them): its time as it was chosen and
    // as it runs, so 8 h of herbs ending in 7 h 12 min is no riddle (gracz
    // (poz. 135), 3.12.2026), to the second: 1% off 15 min read "15 min
    // zamiast 15 min" (the author, 6.12.2026: „Nie pokazuje sekund ta linia
    // przez co nie informuje wcale”). A skip moves its start and end
    // together, so their span stays the work's own.
    const span = activity.endsAt - activity.startedAt;
    const share = 1 - span / (activity.minutes * 60000);
    const shorter = Math.round(share * 1000) / 10;
    const timer = {
      activity,
      countdown: h('p', { class: 'countdown', 'aria-live': 'off' }),
      progress: h('div', { class: 'bar-fill bar-fill--system' }),
      scene: workScene(activity.profession, activity, { avatar }),
      skipper: skipControl(avatar === 2 ? 'avatar2' : avatar ? 'avatar' : 'activity', (now) => activity.endsAt - now, label),
      extra,
    };
    timers.push(timer);
    const card = h(
      'div',
      { class: 'stack' },
      // The character's own work with its Kulki Profesji over it (orbs.js).
      ...(timer.scene ? [avatar ? timer.scene.element : orbField(activity, timer.scene.element, 'profession')] : []),
      systemPanel(
        what,
        timer.countdown,
        h('div', { class: 'bar bar--system' }, timer.progress),
        h('p', { class: 'system-hint', text: t('Raport będzie gotowy o {time}. Do tego czasu rozbuduj obóz albo sprawdź zadania.', { time: timeFormat.format(new Date(activity.endsAt)) }) }),
        ...(shorter > 0
          ? [
              h('p', {
                class: 'system-hint',
                text: t('{what}: praca krótsza o {share}%, potrwa {time} zamiast {full}.', { what: hasteBy(share, activity.mount, activity.keeper), share: formatDecimal(shorter), time: formatWait(span), full: formatMinutes(activity.minutes) }),
              }),
            ]
          : []),
      ),
      nextRow(avatar),
      timer.skipper.element,
      cancel,
      extra?.element,
    );
    showTimer(timer, serverNow());
    return card;
  }

  // The gathering under way, or its report waiting.
  function gatheringCard(activity, avatar) {
    const names = activity.herbs.map((herb) => herb.name).join(', ');
    if (activityFinished(activity)) {
      return systemPanel(t('Zbieranie zakończone: {herbs}, {time}.', { herbs: names, time: formatMinutes(activity.minutes) }), t('Raport czeka na odbiór.'), claimButton(avatar));
    }
    const cancel = stopButton(activity, avatar, navigate);
    return workUnderWay(activity, t('Zbieranie w toku: {herbs}, {time}.', { herbs: names, time: formatMinutes(activity.minutes) }), t('Zbieranie'), cancel, avatar);
  }

  // The brewing under way, or its report waiting. Called back early, the
  // character brings the potions done, with their report.
  function brewingCard(activity, avatar) {
    const what = `${activity.count} × ${activity.potion?.name ?? t('mikstura')}`;
    if (activityFinished(activity)) {
      return systemPanel(t('Warzenie zakończone: {what}.', { what }), t('Raport czeka na odbiór.'), claimButton(avatar));
    }
    const cancel = stopButton(activity, avatar, navigate);
    return workUnderWay(activity, t('Warzenie w toku: {what}, {time}.', { what, time: formatMinutes(activity.minutes) }), t('Warzenie'), cancel, avatar);
  }

  // The order under way, or its report waiting. Called back early, the
  // character brings the items done, with their report.
  function craftingCard(activity, avatar) {
    const what = activity.scroll ? `${activity.count} × ${activity.base.name}` : `${activity.count} × ${activity.base?.name ?? t('przedmiot')} (${activity.rarityName})`;
    if (activityFinished(activity)) {
      return systemPanel(t('Wyrób zakończony: {what}.', { what }), t('Raport czeka na odbiór.'), claimButton(avatar));
    }
    const cancel = stopButton(activity, avatar, navigate);
    return workUnderWay(activity, t('Wyrób w toku: {what}, {time}.', { what, time: formatMinutes(activity.minutes) }), t('Wyrób'), cancel, avatar);
  }

  // The herbs to gather, the time and the start.
  function gatherForm(character, gathering) {
    const who = workerPicker(character);
    const known = gathering.herbs.filter((herb) => !herb.hidden);
    const slots = gathering.slots;
    // The last choice, without herbs no longer known or too many for now.
    let chosen = (choice.herbs ?? []).filter((id) => known.some((herb) => herb.id === id)).slice(0, slots);
    if (chosen.length === 0) chosen = [known[0].id];
    const allowed = gathering.minutes;
    let index = allowed.indexOf(choice.minutes);
    if (index === -1) index = Math.max(0, allowed.indexOf(60));
    let minutes = allowed[index];

    const gain = gainNote('herbalism');
    const list = choiceList(t('Zioła'), { multi: slots > 1, unknown: (count) => countOf(count, 'nieznane zioło', 'nieznane zioła', 'nieznanych ziół') });
    const estimate = h('p', { class: 'herb-estimate' });
    // How many kinds of herbs at once, and the level of the profession that
    // adds the next (the author's words).
    const next = gathering.slotLevels.find((slot) => slot.herbs > slots);
    const kinds = countOf(slots, 'rodzaj zioła', 'rodzaje ziół', 'rodzajów ziół');
    const slotsHint = h('p', {
      class: 'muted',
      text: next
        ? t('Obecnie możesz zbierać tylko {kinds}. Potrzebujesz wyższego poziomu Profesji, by zbierać więcej rodzajów naraz. Kolejny rodzaj przy poziomie: {level}.', { kinds, level: next.level })
        : t('Obecnie możesz zbierać naraz {kinds}.', { kinds }),
    });

    const remember = () => {
      choice.herbs = chosen;
      choice.minutes = minutes;
      saveChoice(HERB_CHOICE, choice);
    };

    function toggle(id) {
      if (slots === 1) chosen = [id];
      else if (chosen.includes(id)) chosen = chosen.length > 1 ? chosen.filter((other) => other !== id) : chosen;
      else if (chosen.length < slots) chosen = [...chosen, id];
      else {
        toast(t('Naraz zbierzesz najwyżej {count}.', { count: countOf(slots, 'zioło', 'zioła', 'ziół') }));
        return;
      }
      remember();
      show();
    }

    // No line about the bag's room: herbs take none of its places (the
    // author, 29.11.2026: „zioła muszą przestać zajmować miejsce w
    // plecaku”), so all that is gathered goes in.
    function show() {
      const picked = chosen.map((id) => known.find((herb) => herb.id === id));
      list.show(
        {
          art: picked.map((herb) => herbIcon(herb.id)),
          name: picked.map((herb) => herb.name).join(', '),
          meta: slots > 1 ? t('wybrano {count} z {max}', { count: picked.length, max: slots }) : keptText(picked[0]),
        },
        known.map((herb) => ({ id: herb.id, art: herbIcon(herb.id), name: herb.name, meta: keptText(herb), on: chosen.includes(herb.id) })),
        gathering.herbs.filter((herb) => herb.hidden).map((herb) => ({ art: herbIcon(herb.id), level: herb.level, hint: herb.hint })),
        toggle,
      );
      // Each herb chosen is gathered the whole of the time (3044).
      const expected = chosen.map((id) => {
        const herb = known.find((candidate) => candidate.id === id);
        const middle = (herb.perHour * minutes) / 60;
        const low = Math.max(0, Math.floor(middle * (1 - gathering.spread)));
        const high = Math.ceil(middle * (1 + gathering.spread));
        return { herb, low, high };
      });
      who.lasts(minutes);
      gain.show(minutes);
      estimate.textContent = t('Spodziewany zbiór: {herbs}.', { herbs: expected.map(({ herb, low, high }) => `${herb.name} ${low === high ? low : `${low}–${high}`}`).join(', ') });
    }

    // A slider with buttons for one step at a time, as for explorations.
    const value = h('output', { class: 'duration-value', 'aria-live': 'off' });
    const slider = h('input', {
      type: 'range',
      class: 'duration-slider',
      min: 0,
      max: allowed.length - 1,
      step: 1,
      value: index,
      'aria-label': t('Czas zbierania'),
      onInput: () => set(Number(slider.value)),
      onChange: () => remember(),
    });
    const stepButton = (sign, label) =>
      h('button', {
        type: 'button',
        class: 'button button--world duration-step',
        'aria-label': label,
        text: sign < 0 ? '−' : '+',
        onClick: () => {
          set(index + sign);
          remember();
        },
      });
    const less = stepButton(-1, t('Krócej'));
    const more = stepButton(1, t('Dłużej'));
    function set(nextIndex) {
      index = Math.min(allowed.length - 1, Math.max(0, nextIndex));
      minutes = allowed[index];
      slider.value = String(index);
      slider.setAttribute('aria-valuetext', formatMinutes(minutes));
      slider.style.setProperty('--fill', `${(index / Math.max(1, allowed.length - 1)) * 100}%`);
      value.textContent = formatMinutes(minutes);
      less.disabled = index === 0;
      more.disabled = index === allowed.length - 1;
      show();
    }
    set(index);

    const start = h('button', {
      type: 'button',
      class: 'button button--system',
      onClick: (event) =>
        withButton(event.currentTarget, async () => {
          remember();
          await who.send('/api/professions/gather', { herbs: chosen, minutes });
        }),
    });
    who.start(start, t('Wyrusz po zioła'));

    return h(
      'section',
      { class: 'card gather-card', 'aria-labelledby': 'herbs-title' },
      h('h2', { class: 'section-title', id: 'herbs-title', text: t('Zioła') }),
      stockStrip(bagTitle(known), stockOf(known, (herb) => herbIcon(herb.id))),
      who.element,
      list.element,
      slotsHint,
      h(
        'div',
        { class: 'duration-picker' },
        h('p', { class: 'duration-head' }, h('span', { class: 'duration-title' }, t('Czas zbierania')), value),
        h('div', { class: 'duration-row' }, less, slider, more),
        h('p', { class: 'duration-scale', 'aria-hidden': 'true' }, h('span', { text: formatMinutes(allowed[0]) }), h('span', { text: formatMinutes(allowed.at(-1)) })),
      ),
      estimate,
      gain.element,
      // Past Zielarstwo's mastery, its chance of a herb twice (952.3 A).
      gathering.mastery && h('p', { class: 'muted', text: gathering.mastery }),
      start,
    );
  }

  // The recipes (those the System still hides are shadows), how many
  // potions, the time and what they take (the herbs, and for some recipes
  // an ingredient beside them: a fish, a crop or a part, 1.12.2026), the
  // room in the bag and the start.
  function brewForm(character, brewing) {
    const who = workerPicker(character);
    const known = brewing.recipes.filter((recipe) => !recipe.hidden);
    let recipe = known.find((candidate) => candidate.id === brewChoice.recipe) ?? known[0];
    let count = 1;

    // The recipes as icons with their level, and what the one picked is
    // under them, as the Warsztat's patterns (#457).
    const tiles = h('div', { class: 'craft-steps' });
    const picker = h('div', { class: 'stack' });
    const lucky = h('p', { class: 'muted' });

    const remember = () => {
      brewChoice.recipe = recipe.id;
      brewChoice.count = count;
      saveChoice(BREW_CHOICE, brewChoice);
    };

    function choose(id) {
      recipe = known.find((candidate) => candidate.id === id);
      remember();
      show();
    }

    // A recipe's ingredients beside its herbs (none for herbs alone), and
    // whether its herbs are there for one potion.
    const ingredientsOf = (each) => each.ingredients ?? [];
    const herbsShort = (each) => each.herbs.some((herb) => herb.have < herb.need);
    // How many there are, and what one potion lacks: its herbs, or its
    // ingredient.
    const recipeMeta = (each) =>
      `${keptText(each)}${each.most === 0 ? ` · ${herbsShort(each) ? t('brak ziół') : t('brak składnika')}` : ''}`;
    // What one potion takes and how many the character has, where it keeps
    // them, as in the Kuchnia: the fish and the crops in the Spiżarnia, the
    // herbs and the parts in the bag.
    const held = (one) =>
      one.chest
        ? heldBoth(one)
        : one.group === 'fish' || one.group === 'crop'
          ? t('{count} × {name} (w Spiżarni {have})', { count: one.need, name: one.name, have: formatNumber(one.have) })
          : t('{count} × {name} (w plecaku {have})', { count: one.need, name: one.name, have: formatNumber(one.have) });
    // The professions that bring a missing fish or crop; a part comes from
    // the Stół rozbiórki or the Skup złomu, as the Warsztat says.
    const SOURCES = { fish: ['fishing', 'Do Rybołówstwa'], crop: ['farming', 'Do Rolnictwa'] };

    // What one potion lacks and where to get it: the herbs, the ingredient,
    // or both.
    function shortage() {
      const missing = ingredientsOf(recipe).find((one) => one.have < one.need);
      const source = missing && SOURCES[missing.group];
      return [
        herbsShort(recipe) && [
          h('p', { class: 'herb-room herb-room--full', text: t('Brakuje ziół na tę miksturę. Zbierzesz je w Zielarstwie.') }),
          h('a', { class: 'button button--world', href: HASHES.herbalism, text: t('Do Zielarstwa') }),
        ],
        missing && [
          h('p', { class: 'herb-room herb-room--full', text: t('Brakuje składnika na tę miksturę: {name}.', { name: missing.name }) }),
          source
            ? h('a', { class: 'button button--world', href: HASHES[source[0]], text: t(source[1]) })
            : [
                h('p', { class: 'muted', text: t('Części zrobisz z materiałów na Stole rozbiórki albo kupisz w Skupie złomu.') }),
                h('a', { class: 'button button--world', href: TABLE, text: t('Do Stołu rozbiórki') }),
              ],
        ],
      ];
    }

    function show() {
      fill(
        tiles,
        itemTiles(
          t('Mikstura'),
          t('Pod ikoną: poziom Alchemii, od którego znasz przepis, a w rogu ikony: ile takich mikstur masz. Stuknij ikonę, żeby zobaczyć więcej.'),
          known.map((each) => ({ id: each.id, art: potionIcon(each.id), level: each.level, label: `${each.name}. ${recipeMeta(each)}`, on: each.id === recipe.id, count: each.count })),
          brewing.recipes.filter((each) => each.hidden).map((each) => ({ art: potionIcon(each.id), hint: each.hint })),
          () =>
            itemPanel({
              art: potionIcon(recipe.id),
              name: recipe.name,
              lines: [
                t('Masz: {count}.', { count: haveText(recipe.count, recipe.chest) }),
                recipe.description,
                t('Na jedną miksturę: {herbs}.', { herbs: [...recipe.herbs, ...ingredientsOf(recipe)].map(held).join(', ') }),
              ],
            }),
          choose,
        ),
      );
      lucky.textContent = t('Każda uwarzona mikstura ma {chance}% szans na jedną dodatkową.', { chance: formatDecimal(Math.round(brewing.bonusChance * 1000) / 10) });
      showPicker();
    }
    function showPicker() {
      if (recipe.most === 0) {
        fill(picker, shortage());
        return;
      }
      const fits = who.fits(recipe.most, brewing.potionMinutes);
      count = Math.min(fits, Math.max(1, brewChoice.count ?? 6));
      fill(picker, fits < 1 ? who.short(recipe.most, fits) : countPicker(fits));
    }
    who.onPick(showPicker);

    // A slider of the potions with buttons for one at a time, the time and
    // what they take, and the start. All of them go into the bag: potions
    // take none of its places since 15.12.2026 (#337).
    function countPicker(most) {
      const value = h('output', { class: 'duration-value', 'aria-live': 'off' });
      const estimate = h('p', { class: 'herb-estimate' });
      const gain = gainNote('alchemy');
      const slider = h('input', {
        type: 'range',
        class: 'duration-slider',
        min: 1,
        max: most,
        step: 1,
        value: count,
        'aria-label': t('Liczba mikstur'),
        onInput: () => set(Number(slider.value)),
        onChange: () => remember(),
      });
      const stepButton = (sign, label) =>
        h('button', {
          type: 'button',
          class: 'button button--world duration-step',
          'aria-label': label,
          text: sign < 0 ? '−' : '+',
          onClick: () => {
            set(count + sign);
            remember();
          },
        });
      const less = stepButton(-1, t('Mniej'));
      const more = stepButton(1, t('Więcej'));
      function set(next) {
        count = Math.min(most, Math.max(1, next));
        const label = countOf(count, 'mikstura', 'mikstury', 'mikstur');
        slider.value = String(count);
        slider.setAttribute('aria-valuetext', label);
        slider.style.setProperty('--fill', `${most > 1 ? ((count - 1) / (most - 1)) * 100 : 100}%`);
        value.textContent = label;
        less.disabled = count === 1;
        more.disabled = count === most;
        const takes = [...recipe.herbs, ...ingredientsOf(recipe)];
        const used = takes.map((one) => `${one.need * count} × ${one.name}`).join(', ');
        who.lasts(workMinutes(count, brewing.potionMinutes));
        gain.show(workMinutes(count, brewing.potionMinutes));
        estimate.textContent = inLine(t('Czas warzenia: {time}. Zużyjesz: {used}.', { time: formatMinutes(workMinutes(count, brewing.potionMinutes)), used }), chestOf(takes, count));
      }
      set(count);
      const start = h('button', {
        type: 'button',
        class: 'button button--system',
        onClick: (event) =>
          withButton(event.currentTarget, async () => {
            remember();
            await who.send('/api/professions/brew', { recipe: recipe.id, count });
          }),
      });
      who.start(start, t('Warz mikstury'));
      return [
        h(
          'div',
          { class: 'duration-picker' },
          h('p', { class: 'duration-head' }, h('span', { class: 'duration-title' }, t('Liczba mikstur')), value),
          h('div', { class: 'duration-row' }, less, slider, more),
          h('p', { class: 'duration-scale', 'aria-hidden': 'true' }, h('span', { text: '1' }), h('span', { text: formatNumber(most) })),
        ),
        who.short(recipe.most, most),
        estimate,
        gain.element,
        start,
      ];
    }

    show();
    return h(
      'section',
      { class: 'card gather-card', 'aria-labelledby': 'recipes-title' },
      h('h2', { class: 'section-title', id: 'recipes-title', text: t('Przepisy') }),
      stockStrip(t('Twoje składniki'), stockOf(suppliesOf(known.map((each) => [...each.herbs.map((herb) => ({ ...herb, group: 'herb' })), ...ingredientsOf(each)])), supplyIcon, (one) => one.have)),
      who.element,
      tiles,
      lucky,
      picker,
    );
  }

  // The slots, the patterns of the slot chosen (those the System still hides
  // are shadows), the rarity, how many items, what they take, the chance and
  // the time, and the start.
  function craftForm(character, workshop) {
    const who = workerPicker(character);
    // The class whose patterns show, as tiles (#457, craftClasses): the one
    // picked last, at first none.
    const classes = state.content?.classes ?? [];
    const ownClass = character.classId;
    const { ids: classTiles, ownGear, fits: fitsClass, pickable } = craftClasses(character, classes, workshop.slots);
    let classId = pickable(craftChoice.classId) ? craftChoice.classId : null;
    const known = (slot) => slot.patterns.filter((pattern) => !pattern.hidden && fitsClass(pattern, classId));
    const shadows = (slot) => slot.patterns.filter((pattern) => pattern.hidden && fitsClass(pattern, classId));
    const rarities = workshop.rarities.filter((rarity) => !rarity.hidden);
    let slot = workshop.slots.find((candidate) => candidate.id === craftChoice.slot) ?? null;
    // A pattern asked for elsewhere (the Encyklopedia) or chosen last brings
    // its class: the character's own where it fits, else its first.
    const asked = slot?.patterns.find((candidate) => candidate.id === craftChoice.pattern && !candidate.hidden);
    if (asked && (!classId || !fitsClass(asked, classId))) classId = classFits(asked, character) ? (ownGear ? FORM_TILE : ownClass) : (asked.classIds?.[0] ?? ownClass);
    // The steps come one by one (the author, 18.12.2026: „niech w Rzemiośle
    // i Jubilerstwie pokazują się kolejne etapy wyboru dopiero jak się
    // poprzedni wybierze (klasa -> miejsce przedmiotu itd.)”): the slots
    // once a class is picked, the patterns once a slot is, the rest once a
    // pattern is; those picked last come back on the next visit.
    const classPicked = () => classes.length < 2 || Boolean(classId);
    if (!classPicked()) slot = null;
    let pattern = (slot && known(slot).find((candidate) => candidate.id === craftChoice.pattern)) ?? null;
    let rarity = rarities.find((candidate) => candidate.id === craftChoice.rarity) ?? rarities[0];
    let count = 1;
    // The items' level: the character's own, or lower down to the pattern's
    // Tier (the author, 3.12.2026); not kept for the next visit, so items
    // come out at the character's level unless chosen.
    let itemLevel = character.level;
    // Ticked (as it starts), the items take the character's own level and
    // the slider hides (the author, 3.12.2026: „Spraw by ten suwak poziomów
    // można było ukryć jednym kliknięciem opcji…”); kept for the next visit.
    const topLevel = () => craftChoice.topLevel !== false;
    const ownPart = (id) => character.crafting.parts.find((part) => part.id === id);
    const partCount = (id) => ownPart(id)?.count ?? 0;
    const need = (resource) => resource.amount * rarity.step;
    // What one item of the pattern takes at the items' level.
    const costOf = () => patternCost(pattern, itemLevel, workshop.levelCost);

    const steps = h('div', { class: 'craft-steps' });
    const rest = h('div', { class: 'stack' });
    const rarityRow = h('div', { class: 'workshop-rarities', role: 'group', 'aria-label': t('Rzadkość') });
    const levelBox = h('div', { class: 'stack' });
    const needs = h('p', { class: 'herb-estimate' });
    const picker = h('div', { class: 'stack' });

    const remember = () => {
      craftChoice.classId = classId;
      craftChoice.slot = slot?.id ?? null;
      craftChoice.pattern = pattern?.id ?? null;
      craftChoice.rarity = rarity.id;
      craftChoice.count = count;
      saveChoice(CRAFT_CHOICE, craftChoice);
    };

    function choose(change) {
      change();
      remember();
      show();
    }

    // How many items the parts and the camp's resources allow (the author,
    // 12.11.2026: "Zrób warsztat i szlifiernie zalezna od czesci i materialow
    // po prostu"), of which an order takes as many as the queue has hours for
    // (who.fits); the bag's room does not count, as they wait in the
    // Przechowalnia (842).
    function affordable() {
      const cost = costOf();
      const byParts = Math.floor(partCount(rarity.part.id) / cost.parts);
      const byResources = Math.min(...cost.resources.map((resource) => Math.floor((character.resources[resource.id] ?? 0) / need(resource))));
      return { byParts, byResources, most: Math.min(byParts, byResources) };
    }

    // What the pattern picked is, under the icons (#457): for whom, from
    // which class level, at which levels it is made, and whether it came
    // from an item taken apart.
    const patternPanel = () =>
      itemPanel({
        art: patternIcon(pattern.id),
        name: pattern.name,
        lines: [
          pattern.classNames ? t('Dla klas: {names}.', { names: [...pattern.classNames, ...(pattern.formNames ?? [])].join(', ') }) : t('Dla każdej klasy.'),
          tierLine(pattern),
          pattern.levels.least < pattern.levels.most
            ? t('Zrobisz go na poziomie od {least} do {most}.', { least: formatNumber(pattern.levels.least), most: formatNumber(pattern.levels.most) })
            : t('Zrobisz go na poziomie {level}.', { level: formatNumber(pattern.levels.most) }),
          pattern.learned && t('Wzór poznany z rozbiórki.'),
        ],
      });
    // A slot's tile: the first pattern of the class there, or its icon.
    const slotArt = (each) => (known(each)[0] ? patternIcon(known(each)[0].id) : icon(SLOT_ICONS[each.id] ?? 'unknown', { size: 22 }));

    function show() {
      fill(
        steps,
        classes.length > 1 &&
          stepTiles(
            t('1. Klasa'),
            classTiles.map((id) => {
              if (id === FORM_TILE) return { id, art: formBust(character), name: character.className };
              const one = classes.find((each) => each.id === id);
              return { id, art: classSprite(id) ?? classArt(id) ?? icon(CLASS_ICONS[id] ?? 'unknown', { size: 22 }), name: one.name };
            }),
            classId,
            (id) =>
              choose(() => {
                classId = id;
                pattern = null;
              }),
          ),
        classPicked() &&
          stepTiles(
            classes.length > 1 ? t('2. Miejsce przedmiotu') : t('1. Miejsce przedmiotu'),
            workshop.slots.map((each) => ({ id: each.id, art: slotArt(each), name: each.name })),
            slot?.id,
            (id) =>
              choose(() => {
                slot = workshop.slots.find((each) => each.id === id);
                pattern = null;
              }),
          ),
        slot &&
          itemTiles(
            classes.length > 1 ? t('3. Przedmiot') : t('2. Przedmiot'),
            t('Pod ikoną: poziom klasy, od którego założysz przedmiot. Stuknij ikonę, żeby zobaczyć więcej.'),
            known(slot).map((each) => ({
              id: each.id,
              art: patternIcon(each.id),
              level: patternTierLevel(each),
              label: `${each.name}. ${tierLine(each)}`,
              on: each.id === pattern?.id,
            })),
            shadows(slot).map((each) => ({ art: patternIcon(each.id), hint: each.hint })),
            () => (pattern ? patternPanel() : known(slot).length === 0 && h('p', { class: 'craft-items-hint', text: t('Nie znasz jeszcze wzoru tego rodzaju dla tej klasy.') })),
            (id) => choose(() => (pattern = known(slot).find((each) => each.id === id))),
          ),
      );
      rest.hidden = !pattern;
      if (!pattern) return;
      fill(
        rarityRow,
        rarities.map((each) =>
          h('button', {
            type: 'button',
            class: 'rarity-option',
            'aria-pressed': each.id === rarity.id,
            vars: { '--rarity': each.color },
            text: each.name,
            onClick: () => choose(() => (rarity = each)),
          }),
        ),
      );
      const { least, most } = pattern.levels;
      itemLevel = topLevel() ? most : Math.min(most, Math.max(least, itemLevel));
      fill(levelBox, least < most ? levelChoice(least, most) : []);
      // What one item takes and how much of it there is, as in Jubilerstwo (a
      // player, 25.12.2026: „w rzemiośle nie widać stanów magazynowych
      // składników”).
      const cost = costOf();
      needs.textContent = t('Na sztukę: {goods}.', {
        goods: [
          { need: formatNumber(cost.parts), name: rarity.part.name, have: partCount(rarity.part.id), chest: ownPart(rarity.part.id)?.chest },
          ...cost.resources.map((resource) => ({ need: formatNumber(need(resource)), name: resource.name, have: character.resources[resource.id] ?? 0, chest: inChest('resource', resource.id) })),
        ]
          .map(heldBoth)
          .join(', '),
      });
      showPicker();
    }
    function showPicker() {
      if (!pattern) return;
      const plan = affordable();
      if (plan.most === 0) {
        fill(picker, shortage(plan));
        return;
      }
      const fits = who.fits(plan.most, rarity.itemMinutes);
      count = Math.min(fits, Math.max(1, craftChoice.count ?? 1));
      fill(picker, fits < 1 ? who.short(plan.most, fits) : countPicker(fits, plan.most));
    }
    who.onPick(showPicker);

    // What one item still lacks, and where parts come from.
    function shortage({ byParts, byResources }) {
      const cost = costOf();
      const lines = [];
      if (byParts === 0) lines.push(t('Brakuje części: {name} (masz {have}, potrzeba {need}).', { name: rarity.part.name, have: haveText(partCount(rarity.part.id), ownPart(rarity.part.id)?.chest), need: formatNumber(cost.parts) }));
      if (byResources === 0) {
        for (const resource of cost.resources) {
          const have = character.resources[resource.id] ?? 0;
          if (have < need(resource)) lines.push(t('Brakuje zasobów: {name} (masz {have}, potrzeba {need}).', { name: resource.name, have: haveText(have, inChest('resource', resource.id)), need: formatNumber(need(resource)) }));
        }
      }
      return [
        lines.map((text) => h('p', { class: 'herb-room herb-room--full', text })),
        byParts === 0 && h('p', { class: 'muted', text: t('Części zrobisz z materiałów na Stole rozbiórki albo kupisz w Skupie złomu.') }),
        byParts === 0 && h('a', { class: 'button button--world', href: TABLE, text: t('Do Stołu rozbiórki') }),
      ];
    }

    // The box of the character's own level, and without it the slider.
    function levelChoice(least, most) {
      return itemLevelChoice({
        id: 'craft-top-level',
        least,
        most,
        level: itemLevel,
        top: topLevel(),
        texts: {
          box: t('Wytwarzaj przedmioty na najwyższy dostępny poziom postaci'),
          title: t('Poziom przedmiotów'),
          note: t('Niższy poziom przyda się, gdy robisz przedmioty dla słabszych postaci. Taki wyrób zużywa mniej części i zasobów.'),
        },
        onTop: (on) => choose(() => (craftChoice.topLevel = on)),
        onLevel: (level) => choose(() => (itemLevel = level)),
      });
    }

    // A slider of the items (`most` of them, of as many as the
    // `goods` would make) with buttons for one at a time, what they take
    // and how long, the chance, where the items go (the Przechowalnia, 842,
    // or the bag, as chosen there) and the start.
    function countPicker(most, goods) {
      const value = h('output', { class: 'duration-value', 'aria-live': 'off' });
      const estimate = h('p', { class: 'herb-estimate' });
      const gain = gainNote('crafting');
      const slider = h('input', {
        type: 'range',
        class: 'duration-slider',
        min: 1,
        max: most,
        step: 1,
        value: count,
        'aria-label': t('Liczba przedmiotów'),
        onInput: () => set(Number(slider.value)),
        onChange: () => remember(),
      });
      const stepButton = (sign, label) =>
        h('button', {
          type: 'button',
          class: 'button button--world duration-step',
          'aria-label': label,
          text: sign < 0 ? '−' : '+',
          onClick: () => {
            set(count + sign);
            remember();
          },
        });
      const less = stepButton(-1, t('Mniej'));
      const more = stepButton(1, t('Więcej'));
      function set(nextCount) {
        count = Math.min(most, Math.max(1, nextCount));
        const label = countOf(count, 'przedmiot', 'przedmioty', 'przedmiotów');
        slider.value = String(count);
        slider.setAttribute('aria-valuetext', label);
        slider.style.setProperty('--fill', `${most > 1 ? ((count - 1) / (most - 1)) * 100 : 100}%`);
        value.textContent = label;
        less.disabled = count === 1;
        more.disabled = count === most;
        const cost = costOf();
        const used = [`${formatNumber(cost.parts * count)} × ${rarity.part.name}`, ...cost.resources.map((resource) => `${formatNumber(need(resource) * count)} × ${resource.name}`)];
        // The time of one item too, whatever the count (the author).
        const each = formatMinutes(workMinutes(1, rarity.itemMinutes));
        const time =
          count === 1
            ? t('Czas wyrobu jednego przedmiotu: {time}', { time: each })
            : t('Czas wyrobu: {time}, po {each} na przedmiot', { time: formatMinutes(workMinutes(count, rarity.itemMinutes)), each });
        const fromChest = chestUse([
          { name: rarity.part.name, count: cost.parts * count, have: partCount(rarity.part.id), chest: ownPart(rarity.part.id)?.chest },
          ...cost.resources.map((resource) => ({ name: resource.name, count: need(resource) * count, have: character.resources[resource.id] ?? 0, chest: inChest('resource', resource.id) })),
        ]);
        who.lasts(workMinutes(count, rarity.itemMinutes));
        gain.show(workMinutes(count, rarity.itemMinutes));
        estimate.textContent = inLine(t('{time}. Zużyjesz: {used}.', { time, used: used.join(', ') }), fromChest);
      }
      set(count);
      const chance = Math.round(rarity.chance * 100);
      const start = h('button', {
        type: 'button',
        class: 'button button--system',
        onClick: (event) =>
          withButton(event.currentTarget, async () => {
            remember();
            await who.send('/api/professions/craft', { baseId: pattern.id, rarity: rarity.id, count, level: itemLevel });
          }),
      });
      who.start(start, t('Zacznij wyrób: {rarity}', { rarity: rarity.name }), t('Dodaj do kolejki: {rarity}', { rarity: rarity.name }));
      return [
        h(
          'div',
          { class: 'duration-picker' },
          h('p', { class: 'duration-head' }, h('span', { class: 'duration-title' }, t('Liczba przedmiotów')), value),
          h('div', { class: 'duration-row' }, less, slider, more),
          h('p', { class: 'duration-scale', 'aria-hidden': 'true' }, h('span', { text: '1' }), h('span', { text: formatNumber(most) })),
        ),
        who.short(goods, most),
        estimate,
        gain.element,
        // Every item comes out since 0.5.98 (1401 A), and then the page says
        // nothing of it (the author, 2.12.2026: „trzeba w ogóle pominąć takie
        // wzmianki”); a rarity with a chance of failing would say so.
        rarity.chance < 1 &&
          h('p', {
            class: 'muted',
            text: t('Każdy przedmiot ma {chance}% szans na powodzenie. Nieudany zabiera swoje części, a zasoby wracają.', { chance }),
          }),
        h('p', { class: 'muted', text: upgradesText(workshop) }),
        h('p', { class: 'muted', text: luckText(workshop) }),
        // With the slider out, its level is in it.
        (pattern.levels.least === pattern.levels.most || topLevel()) && h('p', { class: 'muted', text: t('Przedmioty dostaną poziom postaci: {level}.', { level: formatNumber(character.level) }) }),
        h('p', {
          class: 'muted',
          text: character.professions.storage?.toBag
            ? t('Gotowe przedmioty trafią do plecaka, a gdy zabraknie w nim miejsca, do Przechowalni.')
            : t('Gotowe przedmioty poczekają w Przechowalni, poza plecakiem.'),
        }),
        start,
      ];
    }

    show();
    return h(
      'section',
      { class: 'card gather-card', 'aria-labelledby': 'patterns-title', 'data-guide': 'workshop-patterns' },
      h('h2', { class: 'visually-hidden', id: 'patterns-title', text: t('Wzory') }),
      steps,
      stockStrip(t('Twoje części i zasoby'), [
        ...stockOf(rarities.map((each) => ownPart(each.part.id) ?? { ...each.part, count: 0 }), (part) => materialIcon(part.id, 24)),
        ...(state.content.resources ?? []).map(({ id, name }) => ({ id, art: resourceArt(id, 24), name, count: character.resources[id] ?? 0, chest: inChest('resource', id) })),
      ]),
      who.element,
      fill(rest, h('h3', { class: 'workshop-subtitle', text: t('Rzadkość') }), rarityRow, hiddenRarities(workshop.rarities, 'crafting'), needs, levelBox, picker),
    );
  }

  // The parts' exchange, at once and whoever is at work: each part above the
  // commonest for `rate` of the part a rarity lower, by "Wymień 1" or
  // "Wymień 10", with what the character has of both (the author:
  // "natychmiastowa opcja wymiany Ścinek na Rzemienie itd.").
  function partExchange(character, workshop) {
    const { exchange } = workshop;
    const own = (id) => character.crafting.parts.find((part) => part.id === id);
    return h(
      'section',
      { class: 'card gather-card', 'aria-labelledby': 'part-exchange-title' },
      h('h2', { class: 'section-title', id: 'part-exchange-title', text: exchange.title }),
      h('p', { class: 'muted', text: exchange.text }),
      h(
        'ul',
        { class: 'craft-list' },
        exchange.parts.map(({ id, from }) => {
          const part = own(id);
          const source = own(from);
          return h(
            'li',
            { class: 'craft-row shop-row part-exchange-row' },
            h('span', { class: 'craft-art' }, materialIcon(id, 32)),
            h(
              'span',
              { class: 'craft-text' },
              h('span', { class: 'item-name', vars: { '--rarity': part.color }, text: part.name }),
              h(
                'span',
                { class: 'item-meta shop-meta' },
                h('strong', { class: 'shop-price', text: t('{count} × {name} za 1', { count: formatNumber(exchange.rate), name: source.name }) }),
                h('span', { text: t('masz {count}', { count: formatNumber(part.count) }) }),
              ),
              h('span', { class: 'item-meta', text: t('{name}: masz {count}', { name: source.name, count: haveText(source.count, source.chest) }) }),
            ),
            h(
              'span',
              { class: 'shop-buttons' },
              exchange.counts.map((count) =>
                h('button', {
                  type: 'button',
                  class: 'button button--world button--small shop-button',
                  disabled: source.count < count * exchange.rate,
                  'aria-label': t('Wymień {given} × {from} na {count} × {to}', { given: formatNumber(count * exchange.rate), from: source.name, count: formatNumber(count), to: part.name }),
                  text: t('Wymień {count}', { count }),
                  onClick: (event) => withButton(event.currentTarget, () => exchangeParts(id, count)),
                }),
              ),
              h('button', {
                type: 'button',
                class: 'button button--world button--small shop-button',
                'data-exchange-pick': id,
                disabled: source.count < exchange.rate,
                text: t('Wybierz ilość'),
                onClick: () => exchangeSheet(part, source, exchange.rate),
              }),
            ),
          );
        }),
      ),
    );
  }

  // Any number of exchanges at once (a player through the author,
  // 13.12.2026: „obecnie żeby wymienić 100 części muszę kliknąć 10x,
  // zamiast tego można by poprostu określić ilość wymian które chce się
  // dokonać i zamknąć akcję jednym wyborem”): the parts to get on the Stół
  // rozbiórki's slider (piecesPicker), from one up to as many as the parts a
  // rarity lower allow, what goes for them, and one "Wymień".
  function exchangeSheet(part, source, rate) {
    const most = Math.floor(source.count / rate);
    let count = 1;
    const pieces = piecesPicker(most, t('Ile części'), (next) => set(next));
    const costs = h('p', { class: 'sheet-text' });
    const go = h('button', {
      type: 'button',
      class: 'button button--world',
      'data-exchange-go': part.id,
      onClick: (event) =>
        withButton(event.currentTarget, async () => {
          await exchangeParts(part.id, count);
          closeSheet();
        }),
    });
    function set(next) {
      count = Math.min(most, Math.max(1, next));
      pieces.show(count);
      costs.textContent = inLine(
        t('Oddasz {given} × {from} i dostaniesz {amount} × {to}.', { given: formatNumber(count * rate), from: source.name, amount: formatNumber(count), to: part.name }),
        chestUse([{ name: source.name, count: count * rate, have: source.count, chest: source.chest }]),
      );
      go.textContent = t('Wymień {count}', { count: formatNumber(count) });
    }
    set(count);
    openSheet(
      h(
        'div',
        { class: 'item-details' },
        h(
          'div',
          { class: 'item-head' },
          h('span', { class: 'item-art', vars: { '--rarity': part.color } }, materialIcon(part.id, 32)),
          h('div', {}, h('h2', { class: 'item-title', vars: { '--rarity': part.color }, text: part.name }), h('p', { class: 'item-meta', text: t('masz {count}', { count: haveText(part.count, part.chest) }) })),
        ),
        h('p', { class: 'sheet-text', text: t('{name}: masz {count}', { name: source.name, count: haveText(source.count, source.chest) }) }),
        costs,
      ),
      pieces.node,
      h('div', { class: 'sheet-actions' }, go),
    );
  }

  async function exchangeParts(partId, count) {
    const { exchanged } = await call('POST', '/api/professions/exchange', { partId, count });
    playSound('collect');
    const name = (id) => state.character.crafting.parts.find((part) => part.id === id)?.name ?? id;
    toast(
      t('Wymieniono {given} × {from} na {count} × {to}.', { given: formatNumber(exchanged.given), from: name(exchanged.from), count: formatNumber(exchanged.count), to: name(exchanged.partId) }),
    );
  }

  // The Przechowalnia (the author, 12.11.2026: "Niech w warsztacie będzie
  // przechowalnia niech to nie trafia od razu do plecaka i można od razu z
  // pozycji przechowalni rozbierać i sprzedawać wyprodukowane albo wlozyc do
  // plecaka jesli jest miejsce"): what the Warsztat and the Szlifiernia made
  // waits here, out of the bag, one place for both. A tap marks an item, and
  // the marked ones go to the bag while it has room, to the scrapper for
  // gold, or onto the Stół rozbiórki, as the bag's "Rozbierz kilka" does.
  // Above them, always, where what is made goes (destinationPicker).
  function storageCard(character) {
    const { items, toBag: madeToBag } = character.professions.storage;
    const free = Math.max(0, character.bagCapacity - character.bagUsed);
    for (const id of [...storageMarks]) if (!items.some((item) => item.id === id)) storageMarks.delete(id);
    const chosen = () => items.filter((item) => storageMarks.has(item.id));
    let last = null;
    const described = h('div', { class: 'salvage-last', 'aria-live': 'polite', hidden: true });
    // The item marked last beside what the character wears in its place, as
    // the bag's card and the Targowisko compare them (the author, 13.11.2026:
    // „Niech porównywarka działa też w przechowalni w Warsztacie”).
    const compared = h('div', { class: 'storage-compare', hidden: true });
    const summary = h('p', { class: 'sheet-text', role: 'status' });
    const roomNote = h('p', { class: 'region-warning', hidden: true });
    const button = (kind, className) => h('button', { type: 'button', class: `button ${className}`, onClick: (event) => storageAct(event.currentTarget, kind, chosen()) });
    const toBag = button('take', 'button--system');
    const sell = button('sell', 'button--world');
    const salvage = button('salvage', 'button--world');
    const all = h('button', {
      type: 'button',
      class: 'button button--world button--small',
      onClick: () => {
        const every = chosen().length === items.length;
        for (const item of items) every ? storageMarks.delete(item.id) : storageMarks.add(item.id);
        for (const tile of grid.querySelectorAll('[aria-pressed]')) tile.setAttribute('aria-pressed', String(!every));
        update();
      },
    });
    // The parts the marked items make on the Stół rozbiórki, by kind.
    const partsOf = (marked) => {
      const parts = new Map();
      for (const { salvage: what } of marked) if (what?.parts > 0) parts.set(what.part, { color: what.color, count: (parts.get(what.part)?.count ?? 0) + what.parts });
      return [...parts];
    };
    function update() {
      const marked = chosen();
      const gold = marked.reduce((sum, item) => sum + (item.price ?? 0), 0);
      const shown = marked.find((item) => item.id === last) ?? marked.at(-1);
      described.hidden = !shown;
      // In the simplified mode the numbers of one the character or a
      // companion may put on wait under "Szczegóły" (storageComparison).
      const simple = Boolean(shown) && simpleMode() && (classFits(shown, character) || (state.character.team ?? []).length > 0);
      fill(described, shown && storageItem(shown, { stats: !simple }));
      const comparison = shown && storageComparison(character, shown);
      compared.hidden = !comparison;
      fill(compared, comparison);
      fill(
        summary,
        marked.length === 0
          ? t('Nic jeszcze nie zaznaczono.')
          : [
              t('Zaznaczone: {count}. Złomiarz da za nie {gold} złota, a Stół rozbiórki zrobi z nich:', { count: formatNumber(marked.length), gold: formatNumber(gold) }),
              ' ',
              partsOf(marked).map(([part, { color, count }], index) => [index > 0 && ', ', h('span', { class: 'item-name', vars: { '--rarity': color }, text: `${part} ×${formatNumber(count)}` })]),
              '.',
              chancesWords(marked) && ` ${chancesWords(marked)}`,
            ],
      );
      roomNote.hidden = marked.length <= free;
      roomNote.textContent = free === 0 ? t('Plecak jest pełny. Zrób w nim miejsce albo sprzedaj lub rozbierz przedmioty stąd.') : t('W plecaku jest miejsce na {count}.', { count: countOf(free, 'przedmiot', 'przedmioty', 'przedmiotów') });
      const count = formatNumber(marked.length);
      toBag.textContent = t('Do plecaka ({count})', { count });
      sell.textContent = t('Sprzedaj ({count})', { count });
      salvage.textContent = t('Rozbierz ({count})', { count });
      toBag.disabled = marked.length === 0 || marked.length > free;
      sell.disabled = marked.length === 0;
      salvage.disabled = marked.length === 0 || marked.some((item) => !item.salvage || item.salvage.minutes === null);
      all.textContent = marked.length === items.length ? t('Odznacz wszystkie') : t('Zaznacz wszystkie');
    }
    const tile = (item) => {
      const pick = h(
        'button',
        {
          type: 'button',
          class: 'slot slot--bag salvage-pick',
          vars: { '--rarity': item.color },
          'aria-pressed': String(storageMarks.has(item.id)),
          'aria-label': [itemTitle(item), item.rarityName, item.slotName, t('poziom {level}', { level: item.level })].join(', '),
          onClick: () => {
            if (storageMarks.has(item.id)) storageMarks.delete(item.id);
            else {
              storageMarks.add(item.id);
              last = item.id;
            }
            pick.setAttribute('aria-pressed', String(storageMarks.has(item.id)));
            update();
          },
        },
        itemSprite(item) ?? icon('sword', { size: 24 }),
        item.upgrade > 0 && h('span', { class: 'slot-level', text: `+${item.upgrade}` }),
        h('span', { class: 'salvage-check', 'aria-hidden': 'true' }, icon('check', { size: 14 })),
      );
      return h('li', {}, pick);
    };
    const grid = h('ul', { class: 'bag-grid salvage-grid' });
    const sorter = sortPlace('items', items.length, () => fill(grid, sortedTiles('items', items, tile)));
    const body =
      items.length === 0
        ? [h('p', { class: 'muted', text: t('Pusto.') })]
        : [
            h('div', { class: 'storage-head' }, h('p', { class: 'muted', text: t('Przedmiotów: {count}. Nie zajmują miejsca w plecaku.', { count: formatNumber(items.length) }) }), all),
            sorter,
            grid,
            h('div', { class: 'salvage-bar salvage-bar--inline' }, described, compared, summary, roomNote, h('div', { class: 'storage-actions' }, toBag, sell, salvage)),
          ];
    update();
    return h(
      'section',
      { class: 'card gather-card', 'aria-labelledby': 'storage-title' },
      h('h2', { class: 'section-title', id: 'storage-title', text: t('Przechowalnia') }),
      h('p', { class: 'muted', text: t('Tu czekają przedmioty z Warsztatu i biżuteria ze Szlifierni. Zaznacz je i włóż do plecaka, sprzedaj złomiarzowi albo rozbierz na Stole rozbiórki.') }),
      destinationPicker(madeToBag),
      body,
    );
  }

  // Where what the Warsztat and the Szlifiernia make goes at the claim of
  // the work (the author, 30.11.2026: „…gracz, jeśli ma miejsce w Plecaku,
  // ma prawo zdecydować czy rzecz wyląduje w Plecaku czy w Przechowalni”):
  // here, or into the bag while it has room, the rest here
  // (src/server/storage.js). Saved at once; it looks as "Kto pracuje".
  function destinationPicker(toBag) {
    const label = t('Gotowe przedmioty trafiają:');
    const option = (bag, text) =>
      h('button', {
        type: 'button',
        class: 'segmented-option',
        'aria-pressed': toBag === bag,
        text,
        onClick: (event) => {
          if (toBag !== bag) withButton(event.currentTarget, () => call('POST', '/api/professions/storage/destination', { to: bag ? 'bag' : 'storage' }));
        },
      });
    return h(
      'div',
      { class: 'stack worker-picker' },
      h('p', { class: 'duration-title', text: label }),
      h('div', { class: 'segmented', role: 'group', 'aria-label': label }, option(false, t('Do Przechowalni')), option(true, t('Do plecaka'))),
      toBag && h('p', { class: 'muted', text: t('Gdy w plecaku zabraknie miejsca, reszta trafi do Przechowalni.') }),
    );
  }

  // A marked item of the Przechowalnia beside the one worn in its place,
  // or that nothing is worn there; nothing for an item of another class.
  // In the simplified mode (1690 A) its Moc for the character and for each
  // companion who can put it on, the comparison under "Szczegóły"
  // (powerBox), each asked of the server once while the page is open and
  // the character's Moc stays the same (`storagePowers`, by the item's id
  // there and that Moc); asked also for an item of another class while the
  // character has companions, as on the Targowisko, and its numbers alone
  // when none of them can put it on either.
  function storageComparison(character, item) {
    const fits = classFits(item, character);
    const team = state.character.team ?? [];
    if (!fits && !(simpleMode() && team.length > 0)) return null;
    const worn = fits ? (character.equipment?.[item.slot] ?? null) : null;
    // "Bez ulepszeń i kamieni" over it where something was put into one of the two (bareCompare).
    const compared = !fits
      ? null
      : worn
        ? h('div', {}, bareCompare((off) => compareTable(bareOf(item, off), bareOf(worn, off), off ? { title: bareTitle(t('Porównanie z założonym')) } : {}), anyImproved(item, worn), { follows: simpleMode() }))
        : h('p', { class: 'muted', text: t('W miejscu „{slot}” postać nic teraz nie nosi.', { slot: item.slotName }) });
    if (!simpleMode()) return compared;
    const key = `${item.id}:${character.combat?.power ?? ''}`;
    const load = () => {
      if (!storagePowers.has(key)) {
        storagePowers.set(
          key,
          call('GET', `/api/professions/storage/power?id=${encodeURIComponent(item.id)}`).catch((error) => {
            storagePowers.delete(key);
            throw error;
          }),
        );
      }
      return storagePowers.get(key);
    };
    const stats = item.properties?.length > 0 && h('p', { class: 'item-stats', text: item.properties.join(' · ') });
    const moc = powerBox(load, { team, details: [stats, compared] });
    moc.start();
    return moc.box;
  }

  // A marked item of the Przechowalnia as its card describes it, as the
  // bag's "Rozbierz kilka" shows the one marked last; without its numbers
  // (`stats` false) where the simplified mode keeps them under "Szczegóły".
  const storageItem = (item, { stats = true } = {}) => [
    h('span', { class: 'salvage-last-art', vars: { '--rarity': item.color } }, itemSprite(item) ?? icon('sword', { size: 24 })),
    h(
      'span',
      { class: 'salvage-last-text' },
      h('span', { class: 'item-name', vars: { '--rarity': item.color }, text: itemTitle(item) }),
      h('span', { class: 'item-meta', text: [item.rarityName, item.slotName, t('poz. {level}', { level: item.level }), item.tier, item.raised && t('przekuty u Żelisława')].filter(Boolean).join(' · ') }),
      stats && item.properties?.length > 0 && h('span', { class: 'item-stats', text: item.properties.join(' · ') }),
    ),
  ];

  // The marked items of the Przechowalnia to the bag, to the scrapper or
  // onto the Stół rozbiórki (src/server/storage.js).
  async function storageAct(button, kind, items) {
    if (items.length === 0) return;
    await withButton(button, async () => {
      const answer = await call('POST', `/api/professions/storage/${kind}`, { ids: items.map((item) => item.id) });
      for (const item of items) storageMarks.delete(item.id);
      const pieces = (count) => countOf(count, 'przedmiot', 'przedmioty', 'przedmiotów');
      if (answer.salvaged) {
        playSound('build');
        toast(salvagedText(answer.salvaged));
      } else if (answer.sold) {
        playSound('coin');
        toast(t('Złomiarz zapłacił {gold} złota za {count}.', { gold: formatNumber(answer.sold.gold), count: pieces(answer.sold.count) }));
      } else {
        playSound('collect');
        toast(t('W plecaku: {count} z Przechowalni.', { count: pieces(answer.taken.count) }));
      }
    });
  }

  // A scroll for the Kowadło, the Zwoje ochronne or with `which`
  // "steadyScroll" the Zwoje utrwalenia: what they do and how many the
  // character has, then, from the scroll's level, how many to make from the
  // parts there are, with their time, and the start; before it, the level
  // the System shows them at.
  function scrollForm(character, workshop, which = 'scroll') {
    const scroll = workshop[which];
    const titleId = `${scroll.id}-title`;
    const head = [
      h('h2', { class: 'section-title forge-scroll-title', id: titleId }, scrollArt(scroll.id, 32), scroll.name),
      h('p', { class: 'muted', text: scroll.description }),
      h('p', { class: 'herb-estimate', text: t('Masz: {count}.', { count: scroll.chest ? haveText(scroll.owned, scroll.chest) : countOf(scroll.owned, 'zwój', 'zwoje', 'zwojów') }) }),
    ];
    const card = (...children) => h('section', { class: 'card gather-card', 'aria-labelledby': titleId }, head, children);
    if (scroll.hidden) return card(h('p', { class: 'system-hint', text: scroll.hint }));
    const { count: have = 0, chest = 0 } = character.crafting.parts.find((part) => part.id === scroll.part.id) ?? {};
    const most = Math.floor(have / scroll.parts);
    const needs = t('Jeden zwój to {count} × {part} i {time}.', { count: formatNumber(scroll.parts), part: scroll.part.name, time: formatMinutes(workMinutes(1, scroll.minutes)) });
    if (most === 0) {
      return card(
        h('p', { class: 'herb-room herb-room--full', text: inLine(needs, t('Masz: {count}.', { count: haveText(have, chest) })) }),
        h('a', { class: 'button button--world', href: TABLE, text: t('Do Stołu rozbiórki') }),
      );
    }
    const who = workerPicker(character);
    const box = h('div', { class: 'stack' });
    let count = 1;
    const draw = () => {
      const fits = who.fits(most, scroll.minutes);
      fill(box, fits < 1 ? who.short(most, fits) : countPicker(fits));
    };
    // A slider of the scrolls with buttons for one at a time, their time and
    // what they take, and the start.
    function countPicker(top) {
      const value = h('output', { class: 'duration-value', 'aria-live': 'off' });
      const estimate = h('p', { class: 'herb-estimate' });
      const gain = gainNote('crafting');
      const slider = h('input', {
        type: 'range',
        class: 'duration-slider',
        min: 1,
        max: top,
        step: 1,
        value: count,
        'aria-label': t('Liczba zwojów'),
        onInput: () => set(Number(slider.value)),
      });
      const stepButton = (sign, label) =>
        h('button', { type: 'button', class: 'button button--world duration-step', 'aria-label': label, text: sign < 0 ? '−' : '+', onClick: () => set(count + sign) });
      const less = stepButton(-1, t('Mniej'));
      const more = stepButton(1, t('Więcej'));
      function set(nextCount) {
        count = Math.min(top, Math.max(1, nextCount));
        const label = countOf(count, 'zwój', 'zwoje', 'zwojów');
        slider.value = String(count);
        slider.setAttribute('aria-valuetext', label);
        slider.style.setProperty('--fill', `${top > 1 ? ((count - 1) / (top - 1)) * 100 : 100}%`);
        value.textContent = label;
        less.disabled = count === 1;
        more.disabled = count === top;
        const each = formatMinutes(workMinutes(1, scroll.minutes));
        const time = count === 1 ? t('Czas jednego zwoju: {time}', { time: each }) : t('Czas: {time}, po {each} na zwój', { time: formatMinutes(workMinutes(count, scroll.minutes)), each });
        who.lasts(workMinutes(count, scroll.minutes));
        gain.show(workMinutes(count, scroll.minutes));
        estimate.textContent = inLine(
          t('{time}. Zużyjesz: {used}.', { time, used: heldBoth({ need: formatNumber(scroll.parts * count), name: scroll.part.name, have, chest }) }),
          chestUse([{ name: scroll.part.name, count: scroll.parts * count, have, chest }]),
        );
      }
      set(count);
      const start = h('button', {
        type: 'button',
        class: 'button button--system',
        onClick: (event) =>
          withButton(event.currentTarget, async () => {
            await who.send('/api/professions/craft', { scroll: which === 'steadyScroll' ? 'steady' : true, count });
          }),
      });
      who.start(start, t('Zrób zwoje'));
      return [
        h(
          'div',
          { class: 'duration-picker' },
          h('p', { class: 'duration-head' }, h('span', { class: 'duration-title' }, t('Liczba zwojów')), value),
          h('div', { class: 'duration-row' }, less, slider, more),
          h('p', { class: 'duration-scale', 'aria-hidden': 'true' }, h('span', { text: '1' }), h('span', { text: formatNumber(top) })),
        ),
        who.short(most, top),
        estimate,
        gain.element,
        h('p', { class: 'muted', text: t('Zwoje nie zajmują miejsca w plecaku.') }),
        start,
      ];
    }
    who.onPick(draw);
    draw();
    return card(who.element, box);
  }

  // Górnictwo: the works under way, the Systemowa Kopalnia with how digging
  // goes under "Jak to działa?", the level and the form.
  function renderMining(character) {
    const { list, mining } = character.professions;
    const profession = list.find((candidate) => candidate.id === mining.professionId);
    fill(
      container,
      backHeading(profession.name, t('poziom {level}', { level: profession.level }), HOME),
      works(character, 'minerals', miningCard),
      testTools(character, 'minerals', t('Tryb testowy: kopanie skończy się od razu, z tym samym wynikiem.')),
      placeCard(mining.place, profession),
      levelCard(profession, t('kopania')),
      atChest(character, ['mineral'], (mine) => mineForm(mine, mine.professions.mining)),
    );
  }

  // The time of a digging, what it should bring of each mineral known and
  // of the veins' gold, the shadows the System still hides and the start.
  function mineForm(character, mining) {
    const who = workerPicker(character);
    const known = mining.minerals.filter((mineral) => !mineral.hidden);
    const allowed = mining.minutes;
    let start = allowed.indexOf(mineChoice.minutes);
    if (start === -1) start = Math.max(0, allowed.indexOf(60));
    let minutes = allowed[start];
    const yields = h('ul', { class: 'herb-found mine-yield', 'aria-label': t('Spodziewany urobek') });
    const gold = h('p', { class: 'herb-estimate mine-gold' });
    const gain = gainNote('mining');
    const remember = () => {
      mineChoice.minutes = minutes;
      saveChoice(MINE_CHOICE, mineChoice);
    };
    // A count to expect: its range, or the chance of one for a rare gem.
    const expectedText = (expected) => {
      if (expected < 1) return t('szansa ok. {chance}', { chance: percentText(expected) });
      const low = Math.floor(expected * (1 - mining.spread));
      const high = Math.ceil(expected * (1 + mining.spread));
      return low === high ? formatNumber(low) : `${formatNumber(low)}–${formatNumber(high)}`;
    };
    const picker = minutesPicker(
      allowed,
      start,
      t('Czas kopania'),
      (chosen) => {
        minutes = chosen;
        const hours = minutes / 60;
        who.lasts(minutes);
        gain.show(minutes);
        fill(
          yields,
          known.map((mineral) =>
            h(
              'li',
              { class: 'herb-found-row' },
              h('span', { class: 'herb-art' }, mineralIcon(mineral.id)),
              h('span', { class: 'herb-found-name', text: mineral.name }),
              h('span', { class: 'herb-found-count', text: expectedText(mineral.perHour * hours) }),
            ),
          ),
        );
        fill(gold, goldArt(20), ` ${t('Żyły złota: średnio {gold} złota.', { gold: formatNumber(Math.round(mining.goldPerHour * hours)) })}`);
      },
      remember,
    );
    picker.start();
    const begin = h('button', {
      type: 'button',
      class: 'button button--system',
      onClick: (event) =>
        withButton(event.currentTarget, async () => {
          remember();
          await who.send('/api/professions/mine', { minutes });
        }),
    });
    who.start(begin, t('Zejdź do Kopalni'));
    return h(
      'section',
      { class: 'card gather-card', 'aria-labelledby': 'mine-title', 'data-guide': 'mining-form' },
      h('h2', { class: 'section-title', id: 'mine-title', text: t('Kopanie') }),
      stockStrip(bagTitle(known), stockOf(known, (mineral) => mineralIcon(mineral.id))),
      who.element,
      picker.element,
      h('p', { class: 'duration-title', text: t('Spodziewany urobek') }),
      yields,
      gold,
      gain.element,
      // Past Górnictwo's mastery, its chance of a mineral twice (952.4 A).
      mining.mastery && h('p', { class: 'muted', text: mining.mastery }),
      // For one between a gem's old level and its new one (3053 A).
      mining.moved && h('p', { class: 'muted', text: mining.moved }),
      shadows(
        mining.minerals.filter((mineral) => mineral.hidden),
        mineralIcon,
        (count) => countOf(count, 'nieznany minerał', 'nieznane minerały', 'nieznanych minerałów'),
      ),
      begin,
    );
  }

  // The digging under way, or its report waiting. Called back early, the
  // character comes back with nothing, as from the Zagajnik.
  function miningCard(activity, avatar) {
    if (activityFinished(activity)) {
      return systemPanel(t('Kopanie zakończone: {place}, {time}.', { place: activity.placeName, time: formatMinutes(activity.minutes) }), t('Raport czeka na odbiór.'), claimButton(avatar));
    }
    const cancel = stopButton(activity, avatar, navigate);
    return workUnderWay(activity, t('Kopanie w toku: {place}, {time}.', { place: activity.placeName, time: formatMinutes(activity.minutes) }), t('Kopanie'), cancel, avatar);
  }

  // Rybołówstwo (1057): the works under way, the Systemowy Staw with how
  // fishing goes folded under "Jak to działa?", the level and the form.
  function renderFishing(character) {
    const { list, fishing } = character.professions;
    const profession = list.find((candidate) => candidate.id === fishing.professionId);
    fill(
      container,
      backHeading(profession.name, t('poziom {level}', { level: profession.level }), HOME),
      works(character, 'fish', fishingCard),
      testTools(character, 'fish', t('Tryb testowy: połów skończy się od razu, z tym samym wynikiem.')),
      placeCard(fishing.place, profession),
      levelCard(profession, t('łowienia')),
      atChest(character, ['pantry'], (mine) => fishForm(mine, mine.professions.fishing)),
    );
  }

  // The fish to catch, as many kinds at once as the level allows, the time,
  // what the fishing should bring, past the mastery its chance of a fish
  // twice, and the start. The fish go to the Spiżarnia, which has no limit.
  function fishForm(character, fishing) {
    const who = workerPicker(character);
    const known = fishing.fish.filter((fish) => !fish.hidden);
    const slots = fishing.slots;
    // The last choice, without fish no longer known or too many for now.
    let chosen = (fishChoice.fish ?? []).filter((id) => known.some((fish) => fish.id === id)).slice(0, slots);
    if (chosen.length === 0) chosen = [known[0].id];
    const allowed = fishing.minutes;
    let start = allowed.indexOf(fishChoice.minutes);
    if (start === -1) start = Math.max(0, allowed.indexOf(60));
    let minutes = allowed[start];

    const list = choiceList(t('Ryby'), { multi: slots > 1, unknown: (count) => countOf(count, 'nieznana ryba', 'nieznane ryby', 'nieznanych ryb') });
    const estimate = h('p', { class: 'herb-estimate' });
    // How many kinds of fish at once, and the level that adds the next.
    const next = fishing.slotLevels.find((slot) => slot.fish > slots);
    const kinds = countOf(slots, 'rodzaj ryb', 'rodzaje ryb', 'rodzajów ryb');
    const slotsHint = h('p', {
      class: 'muted',
      text: next
        ? t('Obecnie możesz łowić tylko {kinds}. Kolejny rodzaj naraz przy poziomie Rybołówstwa: {level}.', { kinds, level: next.level })
        : t('Obecnie możesz łowić naraz {kinds}.', { kinds }),
    });
    const remember = () => {
      fishChoice.fish = chosen;
      fishChoice.minutes = minutes;
      saveChoice(FISH_CHOICE, fishChoice);
    };

    function toggle(id) {
      if (slots === 1) chosen = [id];
      else if (chosen.includes(id)) chosen = chosen.length > 1 ? chosen.filter((other) => other !== id) : chosen;
      else if (chosen.length < slots) chosen = [...chosen, id];
      else {
        toast(t('Naraz złowisz najwyżej {count}.', { count: kinds }));
        return;
      }
      remember();
      show();
    }

    function show() {
      const picked = chosen.map((id) => known.find((fish) => fish.id === id));
      list.show(
        {
          art: picked.map((fish) => fishIcon(fish.id)),
          name: picked.map((fish) => fish.name).join(', '),
          meta: slots > 1 ? t('wybrano {count} z {max}', { count: picked.length, max: slots }) : keptText(picked[0]),
        },
        known.map((fish) => ({ id: fish.id, art: fishIcon(fish.id), name: fish.name, meta: keptText(fish), on: chosen.includes(fish.id) })),
        fishing.fish.filter((fish) => fish.hidden).map((fish) => ({ art: fishIcon(fish.id), level: fish.level, hint: fish.hint })),
        toggle,
      );
      const expected = picked.map((fish) => {
        const middle = (fish.perHour * minutes) / 60;
        const low = Math.max(0, Math.floor(middle * (1 - fishing.spread)));
        const high = Math.ceil(middle * (1 + fishing.spread));
        return `${fish.name} ${low === high ? formatNumber(low) : `${formatNumber(low)}–${formatNumber(high)}`}`;
      });
      estimate.textContent = t('Spodziewany połów: {fish}.', { fish: expected.join(', ') });
    }

    const gain = gainNote('fishing');
    const picker = minutesPicker(
      allowed,
      start,
      t('Czas połowu'),
      (chosenMinutes) => {
        minutes = chosenMinutes;
        who.lasts(minutes);
        gain.show(minutes);
        show();
      },
      remember,
    );
    picker.start();
    const begin = h('button', {
      type: 'button',
      class: 'button button--system',
      onClick: (event) =>
        withButton(event.currentTarget, async () => {
          remember();
          await who.send('/api/professions/fish', { fish: chosen, minutes });
        }),
    });
    who.start(begin, t('Wyrusz nad Staw'));
    return h(
      'section',
      { class: 'card gather-card', 'aria-labelledby': 'fish-title' },
      h('h2', { class: 'section-title', id: 'fish-title', text: t('Ryby') }),
      stockStrip(pantryTitle(known), stockOf(known, (fish) => fishIcon(fish.id))),
      who.element,
      list.element,
      slotsHint,
      picker.element,
      estimate,
      gain.element,
      fishing.mastery && h('p', { class: 'muted', text: fishing.mastery }),
      begin,
    );
  }

  // The fishing under way, or its report waiting. Called back early, the
  // character comes back with nothing, as from the Zagajnik.
  function fishingCard(activity, avatar) {
    const names = (activity.fish ?? []).map((fish) => fish.name).join(', ');
    if (activityFinished(activity)) {
      return systemPanel(t('Połów zakończony: {fish}, {time}.', { fish: names, time: formatMinutes(activity.minutes) }), t('Raport czeka na odbiór.'), claimButton(avatar));
    }
    const cancel = stopButton(activity, avatar, navigate);
    return workUnderWay(activity, t('Połów w toku: {fish}, {time}.', { fish: names, time: formatMinutes(activity.minutes) }), t('Połów'), cancel, avatar);
  }

  // Rolnictwo (1058): the works under way, the Systemowe Pole with how
  // farming goes folded under "Jak to działa?", the level and the field.
  function renderFarming(character) {
    const { list, farming } = character.professions;
    const profession = list.find((candidate) => candidate.id === farming.professionId);
    fill(
      container,
      backHeading(profession.name, t('poziom {level}', { level: profession.level }), HOME),
      works(character, 'crops', (activity, avatar) => farmingCard(activity, avatar, farming)),
      testTools(character, 'crops', t('Tryb testowy: uprawa skończy się od razu, z tym samym wynikiem.')),
      placeCard(farming.place, profession),
      levelCard(profession, t('uprawy')),
      atChest(character, ['pantry'], (mine) => farmForm(mine, mine.professions.farming)),
    );
  }

  // The field before the work (1005.1): a plot for each the level gives,
  // each plot's crop chosen in its sheet (1005.2), "Obsiej puste" and
  // "Wyczyść pole", who works, the time, what the field should bring, past
  // the mastery its chance of a crop twice, and the start. The crops go to
  // the Spiżarnia, which has no limit.
  function farmForm(character, farming) {
    const who = workerPicker(character);
    const allowed = farming.minutes;
    let start = allowed.indexOf(farmChoice.minutes);
    if (start === -1) start = Math.max(0, allowed.indexOf(60));
    let minutes = allowed[start];
    const remember = () => {
      farmChoice.minutes = minutes;
      saveChoice(FARM_CHOICE, farmChoice);
    };
    const estimate = h('p', { class: 'herb-estimate' });
    const begin = h('button', {
      type: 'button',
      class: 'button button--system',
      onClick: (event) =>
        withButton(event.currentTarget, async () => {
          remember();
          await who.send('/api/professions/farm', { plots: field.plots(), minutes });
        }),
    });
    who.start(begin, t('Zacznij uprawę'));
    const show = () => {
      begin.disabled = who.locked || field.sown() === 0;
      estimate.textContent = farmYield(farming, field.plots(), minutes);
    };
    const field = farmField(farming, farmChoice, { onSow: show });

    const gain = gainNote('farming');
    const picker = minutesPicker(
      allowed,
      start,
      t('Czas uprawy'),
      (chosenMinutes) => {
        minutes = chosenMinutes;
        who.lasts(minutes);
        gain.show(minutes);
        show();
      },
      remember,
    );
    picker.start();
    return h(
      'section',
      { class: 'card farm-card', 'aria-labelledby': 'farm-title' },
      h('h2', { class: 'section-title', id: 'farm-title', text: field.title }),
      stockStrip(pantryTitle(farming.crops), stockOf(farming.crops.filter((crop) => !crop.hidden), (crop) => cropIcon(crop.id))),
      who.element,
      field.elements,
      picker.element,
      estimate,
      gain.element,
      farming.mastery && h('p', { class: 'muted', text: farming.mastery }),
      begin,
    );
  }

  // The field while it grows (1005.3): each sown plot's plants at the stage
  // the time gone has brought them to (four, the same for all crops) and its
  // crop's icon in the corner; ripe once the work has ended. No line of the
  // stage in words under it (#413, the author, 16.12.2026: „a ten niebieski
  // opis stadium i to co po nim to wywal”). { element, update(done) }, done
  // the share of the time gone.
  function growingField(activity, farming) {
    const stages = farming.stages.length;
    const plots = activity.plots ?? [];
    // Plots a level opened after this crop was sown: open, not locked under a
    // level already reached (a player's ticket, 23.12.2026: „25 poziom
    // rolnictwa a nie mam odblokowanych pól”), and waiting for the next one.
    const open = Math.max(plots.length, farming.plots);
    const fresh = open - plots.length;
    const locked = farming.plotLevels.filter((tier) => tier.plots > open);
    const images = [];
    const cells = plots.map((one) => {
      if (!one) return farmPlot('fallow', { label: t('pusta') });
      const cell = farmPlot('sown', { crop: one, stage: 1, label: one.name });
      images.push(cell.querySelector('.farm-stage'));
      return cell;
    });
    for (let index = 0; index < fresh; index += 1) cells.push(farmPlot('fallow', { label: t('nowa') }));
    let shown = 0;
    function update(done) {
      const stage = Math.min(stages, Math.max(1, Math.floor(done * stages) + 1));
      if (stage === shown) return;
      shown = stage;
      for (const image of images) image.src = farmArt.stage(stage);
    }
    return { element: h('section', { class: 'card farm-card', 'aria-label': t('Pole') }, h('h2', { class: 'section-title', text: fieldTitle(open, locked) }), farmBoard(cells, locked), fresh > 0 && h('p', { class: 'muted farm-legend', text: t('Nowe grządki ({count}) obsiejesz, gdy ustawisz następną uprawę.', { count: fresh }) })), update };
  }

  // The farming under way, its field growing, or its report waiting, the
  // plants ripe. Called back early, the character comes back with nothing,
  // as from the Zagajnik.
  function farmingCard(activity, avatar, farming) {
    const sown = (activity.plots ?? []).filter(Boolean).length;
    const what = countOf(sown, 'grządka', 'grządki', 'grządek');
    const field = growingField(activity, farming);
    if (activityFinished(activity)) {
      field.update(1);
      return h(
        'div',
        { class: 'stack' },
        systemPanel(t('Uprawa zakończona: {plots}, {time}.', { plots: what, time: formatMinutes(activity.minutes) }), t('Raport czeka na odbiór.'), claimButton(avatar)),
        field.element,
      );
    }
    const cancel = stopButton(activity, avatar, navigate);
    return workUnderWay(activity, t('Uprawa na Systemowym Polu: {plots}, {time}.', { plots: what, time: formatMinutes(activity.minutes) }), t('Uprawa'), cancel, avatar, field);
  }

  // Gotowanie (1059): the works under way, the Systemowa Kuchnia with how
  // cooking and the meal go folded under "Jak to działa?", the level and
  // the recipes.
  function renderCooking(character) {
    const { list, cooking } = character.professions;
    const profession = list.find((candidate) => candidate.id === cooking.professionId);
    fill(
      container,
      backHeading(profession.name, t('poziom {level}', { level: profession.level }), HOME),
      works(character, 'dishes', cookingCard),
      testTools(character, 'dishes', t('Tryb testowy: gotowanie skończy się od razu, z tym samym wynikiem.')),
      placeCard(cooking.place, profession),
      levelCard(profession, t('gotowania')),
      atChest(character, ['herb', 'pantry'], (mine) => cookForm(mine, mine.professions.cooking)),
    );
  }

  // The recipes, as Alchemia's: the recipe chosen with its meal's bonus and
  // what one dish takes (the fish and crops from the Spiżarnia, the herbs
  // from the bag), past the mastery the chance of a dish twice, how many
  // dishes, their time and what they use up, and the start. The dishes go
  // to the Spiżarnia, which has no limit.
  function cookForm(character, cooking) {
    const who = workerPicker(character);
    const known = cooking.dishes.filter((dish) => !dish.hidden);
    let recipe = known.find((candidate) => candidate.id === cookChoice.recipe) ?? known[0];
    let count = 1;
    // The dishes as icons with their level, and what the one picked is
    // under them, as the Warsztat's patterns (#457).
    const tiles = h('div', { class: 'craft-steps' });
    const picker = h('div', { class: 'stack' });
    const remember = () => {
      cookChoice.recipe = recipe.id;
      cookChoice.count = count;
      saveChoice(COOK_CHOICE, cookChoice);
    };
    // Where an ingredient is kept, and what it has there.
    const held = (ingredient) =>
      ingredient.chest
        ? heldBoth(ingredient)
        : ingredient.group === 'herb'
          ? t('{count} × {name} (w plecaku {have})', { count: ingredient.need, name: ingredient.name, have: formatNumber(ingredient.have) })
          : t('{count} × {name} (w Spiżarni {have})', { count: ingredient.need, name: ingredient.name, have: formatNumber(ingredient.have) });
    const recipeMeta = (each) => `${keptText(each)}${each.most === 0 ? ` · ${t('brak składników')}` : ''}`;
    // The professions that bring what is missing.
    const SOURCES = { fish: ['fishing', 'Do Rybołówstwa'], crop: ['farming', 'Do Rolnictwa'], herb: ['herbalism', 'Do Zielarstwa'] };

    function choose(id) {
      recipe = known.find((candidate) => candidate.id === id);
      remember();
      show();
    }

    function show() {
      fill(
        tiles,
        itemTiles(
          t('Potrawa'),
          t('Pod ikoną: poziom Gotowania, od którego znasz przepis, a w rogu ikony: ile takich potraw masz. Stuknij ikonę, żeby zobaczyć więcej.'),
          known.map((each) => ({ id: each.id, art: dishIcon(each.id), level: each.level, label: `${each.name}. ${recipeMeta(each)}`, on: each.id === recipe.id, count: each.count })),
          cooking.dishes.filter((each) => each.hidden).map((each) => ({ art: dishIcon(each.id), hint: each.hint })),
          () =>
            itemPanel({
              art: dishIcon(recipe.id),
              name: recipe.name,
              lines: [
                t('Masz: {count}.', { count: haveText(recipe.count, recipe.chest) }),
                recipe.description,
                t('Posiłek: {bonus} przez {time} wypraw.', { bonus: recipe.bonus, time: formatMinutes(cooking.mealMinutes) }),
                t('Na jedną potrawę: {ingredients}.', { ingredients: recipe.ingredients.map(held).join(', ') }),
              ],
            }),
          choose,
        ),
      );
      showPicker();
    }
    function showPicker() {
      if (recipe.most === 0) {
        const missing = [...new Set(recipe.ingredients.filter((ingredient) => ingredient.have < ingredient.need).map((ingredient) => ingredient.group))].filter((group) => SOURCES[group]);
        fill(
          picker,
          h('p', { class: 'herb-room herb-room--full', text: t('Brakuje składników na tę potrawę.') }),
          missing.length > 0 && h('div', { class: 'farm-actions' }, missing.map((group) => h('a', { class: 'button button--world', href: HASHES[SOURCES[group][0]], text: t(SOURCES[group][1]) }))),
        );
        return;
      }
      const fits = who.fits(recipe.most, cooking.dishMinutes);
      count = Math.min(fits, Math.max(1, cookChoice.count ?? 6));
      fill(picker, fits < 1 ? who.short(recipe.most, fits) : countPicker(fits));
    }
    who.onPick(showPicker);

    // A slider of the dishes with buttons for one at a time, the time and
    // what they take, and the start.
    function countPicker(most) {
      const value = h('output', { class: 'duration-value', 'aria-live': 'off' });
      const estimate = h('p', { class: 'herb-estimate' });
      const gain = gainNote('cooking');
      const slider = h('input', {
        type: 'range',
        class: 'duration-slider',
        min: 1,
        max: most,
        step: 1,
        value: count,
        'aria-label': t('Liczba potraw'),
        onInput: () => set(Number(slider.value)),
        onChange: () => remember(),
      });
      const stepButton = (sign, label) =>
        h('button', {
          type: 'button',
          class: 'button button--world duration-step',
          'aria-label': label,
          text: sign < 0 ? '−' : '+',
          onClick: () => {
            set(count + sign);
            remember();
          },
        });
      const less = stepButton(-1, t('Mniej'));
      const more = stepButton(1, t('Więcej'));
      function set(next) {
        count = Math.min(most, Math.max(1, next));
        const label = countOf(count, 'potrawa', 'potrawy', 'potraw');
        slider.value = String(count);
        slider.setAttribute('aria-valuetext', label);
        slider.style.setProperty('--fill', `${most > 1 ? ((count - 1) / (most - 1)) * 100 : 100}%`);
        value.textContent = label;
        less.disabled = count === 1;
        more.disabled = count === most;
        const used = recipe.ingredients.map((ingredient) => `${ingredient.need * count} × ${ingredient.name}`).join(', ');
        who.lasts(workMinutes(count, cooking.dishMinutes));
        gain.show(workMinutes(count, cooking.dishMinutes));
        estimate.textContent = inLine(t('Czas gotowania: {time}. Zużyjesz: {used}.', { time: formatMinutes(workMinutes(count, cooking.dishMinutes)), used }), chestOf(recipe.ingredients, count));
      }
      set(count);
      const start = h('button', {
        type: 'button',
        class: 'button button--system',
        onClick: (event) =>
          withButton(event.currentTarget, async () => {
            remember();
            await who.send('/api/professions/cook', { recipe: recipe.id, count });
          }),
      });
      who.start(start, t('Gotuj potrawy'));
      return [
        h(
          'div',
          { class: 'duration-picker' },
          h('p', { class: 'duration-head' }, h('span', { class: 'duration-title' }, t('Liczba potraw')), value),
          h('div', { class: 'duration-row' }, less, slider, more),
          h('p', { class: 'duration-scale', 'aria-hidden': 'true' }, h('span', { text: '1' }), h('span', { text: formatNumber(most) })),
        ),
        who.short(recipe.most, most),
        estimate,
        gain.element,
        h('p', { class: 'muted', text: t('Potrawy trafią do Spiżarni.') }),
        start,
      ];
    }

    show();
    return h(
      'section',
      { class: 'card gather-card', 'aria-labelledby': 'dishes-title' },
      h('h2', { class: 'section-title', id: 'dishes-title', text: t('Przepisy') }),
      stockStrip(t('Twoje składniki'), stockOf(suppliesOf(known.map((each) => each.ingredients)), supplyIcon, (one) => one.have)),
      who.element,
      tiles,
      cooking.mastery && h('p', { class: 'muted', text: cooking.mastery }),
      picker,
    );
  }

  // The cooking under way, or its report waiting. Called back early, the
  // character brings the dishes done, with their report, and the
  // ingredients for the rest go back.
  function cookingCard(activity, avatar) {
    const what = `${activity.count} × ${activity.dish?.name ?? t('potrawa')}`;
    if (activityFinished(activity)) {
      return systemPanel(t('Gotowanie zakończone: {what}.', { what }), t('Raport czeka na odbiór.'), claimButton(avatar));
    }
    const cancel = stopButton(activity, avatar, navigate);
    return workUnderWay(activity, t('Gotowanie w toku: {what}, {time}.', { what, time: formatMinutes(activity.minutes) }), t('Gotowanie'), cancel, avatar);
  }

  // Jubilerstwo: the jewellery, the setting of gems, the przemiana and the Przechowalnia.
  function renderJewelcraft(character) {
    const { list, jewelcrafting, storage } = character.professions;
    const form = (made) => atChest(character, ['mineral'], (mine) => made(mine, mine.professions.jewelcrafting));
    const parts = [
      { id: 'craft', name: t('Biżuteria'), art: 'professions-jewelcrafting', how: 'jewelcrafting', body: () => form(jewelForm) },
      // The Oprawianie's figure and „Z plecaka” show also with no one free, dim
      // (21.11.2026); its form says why no one can work then (setForm).
      { id: 'set', name: t('Oprawianie'), art: 'lapidary-setting', how: 'setting', body: () => form(setForm) },
    ];
    // The przemiana of gems (913 A): at once, so with no free worker too.
    if (jewelcrafting.transmute) parts.push({ id: 'transmute', name: t('Przemiana'), art: 'lapidary-transmute', how: 'transmute', body: transmuting });
    if (storage) parts.push(storagePart(character));
    inParts(character, {
      kind: 'jewels',
      card: jewelsCard,
      test: t('Tryb testowy: praca skończy się od razu, z tym samym wynikiem.'),
      work: t('pracy'),
      profession: list.find((candidate) => candidate.id === jewelcrafting.professionId),
      place: jewelcrafting.place,
      // The narrator's Górnictwo chapter points at the Oprawianie.
      parts: parts.map((part) => ({ ...part, guide: `jewel-tab-${part.id}` })),
    });
  }

  const transmuting = () =>
    transmuteForm({
      chosen: transmuteChoice,
      onChoose: (id) => {
        transmuteChoice = id;
        render();
      },
    });

  // The kinds of jewellery, the patterns of the kind chosen (those the
  // System still hides are shadows), the gem, which sets the rarity, how
  // many, what they take, the chance and the time, and the start.
  function jewelForm(character, jewelcrafting) {
    const who = workerPicker(character);
    const known = (slot) => slot.patterns.filter((pattern) => !pattern.hidden);
    const rarities = jewelcrafting.rarities.filter((rarity) => !rarity.hidden);
    // The steps one by one, as in the Warsztat: the patterns once a slot is
    // picked, the rest once a pattern is.
    let slot = jewelcrafting.slots.find((candidate) => candidate.id === jewelChoice.slot) ?? null;
    let pattern = (slot && known(slot).find((candidate) => candidate.id === jewelChoice.pattern)) ?? null;
    let rarity = rarities.find((candidate) => candidate.id === jewelChoice.rarity) ?? rarities[0];
    let count = 1;
    // The jewels' level: the character's own, or lower down to the
    // pattern's Tier, as in the Warsztat (the author, 13.12.2026:
    // „Jubilerstwo powinno mieć te sama opcje co Rzemiosło czyli robienie
    // przedmiotów poniżej swojego poziomu postaci”); not kept for the next
    // visit, while the box is.
    let itemLevel = character.level;
    const topLevel = () => jewelChoice.topLevel !== false;
    // The ore one jewel takes at the jewels' level.
    const oresEach = () => jewelOresAt(slot, itemLevel, jewelcrafting.oreLevelStep);

    // The slots and their patterns as tiles, as in the Warsztat (#457);
    // jewellery is for every class, so no class to pick.
    const steps = h('div', { class: 'craft-steps' });
    const rest = h('div', { class: 'stack' });
    // Each gem with the rarity it gives, and the start with the one chosen: by
    // the gem's name alone a player took a Szmaragd for a legendary one
    // (24.12.2026).
    const rarityRow = h('div', { class: 'workshop-rarities', role: 'group', 'aria-label': t('Kamień') });
    const levelBox = h('div', { class: 'stack' });
    const needs = h('p', { class: 'herb-estimate' });
    const picker = h('div', { class: 'stack' });

    const remember = () => {
      jewelChoice.slot = slot?.id ?? null;
      jewelChoice.pattern = pattern?.id ?? null;
      jewelChoice.rarity = rarity.id;
      jewelChoice.count = count;
      saveChoice(JEWEL_CHOICE, jewelChoice);
    };
    function choose(change) {
      change();
      remember();
      show();
    }
    // How many jewels the gems and the ore allow, of which an order takes as
    // many as the queue has hours for (who.fits); the bag's room does not
    // count, as they wait in the Przechowalnia (842).
    function affordable() {
      const byGems = rarity.gem.have;
      const byOre = Math.floor(rarity.ore.have / oresEach());
      return { byGems, byOre, most: Math.min(byGems, byOre) };
    }
    // What the pattern picked is, under the icons (#457), as in the
    // Warsztat: for every class, from which class level, at which levels it
    // is made, and whether it came from a jewel taken apart.
    const patternPanel = () =>
      itemPanel({
        art: jewelIcon(pattern.id),
        name: pattern.name,
        lines: [
          t('Dla każdej klasy.'),
          tierLine(pattern),
          pattern.levels.least < pattern.levels.most
            ? t('Zrobisz go na poziomie od {least} do {most}.', { least: formatNumber(pattern.levels.least), most: formatNumber(pattern.levels.most) })
            : t('Zrobisz go na poziomie {level}.', { level: formatNumber(pattern.levels.most) }),
          pattern.learned && t('Wzór poznany z rozbiórki.'),
        ],
      });

    function show() {
      fill(
        steps,
        stepTiles(
          t('1. Miejsce przedmiotu'),
          jewelcrafting.slots.map((each) => ({ id: each.id, art: known(each)[0] ? jewelIcon(known(each)[0].id) : icon(SLOT_ICONS[each.id] ?? 'unknown', { size: 22 }), name: each.name })),
          slot?.id,
          (id) =>
            choose(() => {
              slot = jewelcrafting.slots.find((each) => each.id === id);
              pattern = null;
            }),
        ),
        slot &&
          itemTiles(
            t('2. Przedmiot'),
            t('Pod ikoną: poziom klasy, od którego założysz przedmiot. Stuknij ikonę, żeby zobaczyć więcej.'),
            known(slot).map((each) => ({ id: each.id, art: jewelIcon(each.id), level: patternTierLevel(each), label: `${each.name}. ${tierLine(each)}`, on: each.id === pattern?.id })),
            slot.patterns.filter((each) => each.hidden).map((each) => ({ art: jewelIcon(each.id), hint: each.hint })),
            () => pattern && patternPanel(),
            (id) => choose(() => (pattern = known(slot).find((each) => each.id === id))),
          ),
      );
      rest.hidden = !pattern;
      if (!pattern) return;
      fill(
        rarityRow,
        rarities.map((each) =>
          h('button', {
            type: 'button',
            class: 'rarity-option rarity-option--gem',
            'aria-pressed': each.id === rarity.id,
            'aria-label': t('{gem}: rzadkość {rarity}', { gem: each.gem.name, rarity: each.name }),
            vars: { '--rarity': each.color },
            onClick: () => choose(() => (rarity = each)),
          }, each.gem.name, h('small', { text: each.name })),
        ),
      );
      const { least, most } = pattern.levels;
      itemLevel = topLevel() ? most : Math.min(most, Math.max(least, itemLevel));
      fill(levelBox, least < most ? levelChoice(least, most) : []);
      needs.textContent = t('Rzadkość: {rarity}. Na sztukę: 1 × {gem} (masz {gems}) i {count} × {ore} (masz {ores}).', {
        rarity: rarity.name,
        gem: rarity.gem.name,
        gems: haveText(rarity.gem.have, rarity.gem.chest),
        count: formatNumber(oresEach()),
        ore: rarity.ore.name,
        ores: haveText(rarity.ore.have, rarity.ore.chest),
      });
      showPicker();
    }
    function showPicker() {
      if (!pattern) return;
      const plan = affordable();
      if (plan.most === 0) {
        fill(picker, shortage(plan));
        return;
      }
      const fits = who.fits(plan.most, rarity.itemMinutes);
      count = Math.min(fits, Math.max(1, jewelChoice.count ?? 1));
      fill(picker, fits < 1 ? who.short(plan.most, fits) : countPicker(fits, plan.most));
    }
    who.onPick(showPicker);

    // What one jewel still lacks, and where gems and ore come from.
    function shortage({ byGems, byOre }) {
      const lines = [];
      if (byGems === 0) lines.push(t('Brakuje kamienia: {name} (masz 0, potrzeba 1).', { name: rarity.gem.name }));
      if (byOre === 0) lines.push(t('Brakuje kruszcu: {name} (masz {have}, potrzeba {need}).', { name: rarity.ore.name, have: haveText(rarity.ore.have, rarity.ore.chest), need: formatNumber(oresEach()) }));
      return [
        lines.map((text) => h('p', { class: 'herb-room herb-room--full', text })),
        (byGems === 0 || byOre === 0) && h('p', { class: 'muted', text: t('Kamienie i kruszce wydobędziesz w Górnictwie.') }),
        (byGems === 0 || byOre === 0) && h('a', { class: 'button button--world', href: HASHES.mining, text: t('Do Górnictwa') }),
      ];
    }

    // The box of the character's own level, and without it the slider.
    function levelChoice(least, most) {
      return itemLevelChoice({
        id: 'jewel-top-level',
        least,
        most,
        level: itemLevel,
        top: topLevel(),
        texts: {
          box: t('Wytwarzaj biżuterię na najwyższy dostępny poziom postaci'),
          title: t('Poziom biżuterii'),
          note: t('Niższy poziom przyda się, gdy robisz biżuterię dla słabszych postaci. Taka biżuteria zużywa mniej kruszcu.'),
        },
        onTop: (on) => choose(() => (jewelChoice.topLevel = on)),
        onLevel: (level) => choose(() => (itemLevel = level)),
      });
    }

    // A slider of the jewels (`most` of them, of as many as the
    // `goods` would make) with buttons for one at a time, what they take
    // and how long, the chance, where the jewels go (the Przechowalnia, 842,
    // or the bag, as chosen there) and the start.
    function countPicker(most, goods) {
      const value = h('output', { class: 'duration-value', 'aria-live': 'off' });
      const estimate = h('p', { class: 'herb-estimate' });
      const gain = gainNote('jewelcrafting');
      const slider = h('input', {
        type: 'range',
        class: 'duration-slider',
        min: 1,
        max: most,
        step: 1,
        value: count,
        'aria-label': t('Liczba sztuk'),
        onInput: () => set(Number(slider.value)),
        onChange: () => remember(),
      });
      const stepButton = (sign, label) =>
        h('button', {
          type: 'button',
          class: 'button button--world duration-step',
          'aria-label': label,
          text: sign < 0 ? '−' : '+',
          onClick: () => {
            set(count + sign);
            remember();
          },
        });
      const less = stepButton(-1, t('Mniej'));
      const more = stepButton(1, t('Więcej'));
      function set(nextCount) {
        count = Math.min(most, Math.max(1, nextCount));
        const label = countOf(count, 'sztuka', 'sztuki', 'sztuk');
        slider.value = String(count);
        slider.setAttribute('aria-valuetext', label);
        slider.style.setProperty('--fill', `${most > 1 ? ((count - 1) / (most - 1)) * 100 : 100}%`);
        value.textContent = label;
        less.disabled = count === 1;
        more.disabled = count === most;
        const each = formatMinutes(workMinutes(1, rarity.itemMinutes));
        const time =
          count === 1
            ? t('Czas wyrobu jednej sztuki: {time}', { time: each })
            : t('Czas wyrobu: {time}, po {each} na sztukę', { time: formatMinutes(workMinutes(count, rarity.itemMinutes)), each });
        who.lasts(workMinutes(count, rarity.itemMinutes));
        gain.show(workMinutes(count, rarity.itemMinutes));
        estimate.textContent = inLine(
          t('{time}. Zużyjesz: {used}.', { time, used: `${formatNumber(count)} × ${rarity.gem.name}, ${formatNumber(count * oresEach())} × ${rarity.ore.name}` }),
          chestUse([
            { name: rarity.gem.name, count, have: rarity.gem.have, chest: rarity.gem.chest },
            { name: rarity.ore.name, count: count * oresEach(), have: rarity.ore.have, chest: rarity.ore.chest },
          ]),
        );
      }
      set(count);
      const start = h('button', {
        type: 'button',
        class: 'button button--system',
        onClick: (event) =>
          withButton(event.currentTarget, async () => {
            remember();
            await who.send('/api/professions/jewel', { baseId: pattern.id, rarity: rarity.id, count, level: itemLevel });
          }),
      });
      who.start(start, t('Zacznij wyrób: {rarity}', { rarity: rarity.name }), t('Dodaj do kolejki: {rarity}', { rarity: rarity.name }));
      return [
        h(
          'div',
          { class: 'duration-picker' },
          h('p', { class: 'duration-head' }, h('span', { class: 'duration-title' }, t('Liczba sztuk')), value),
          h('div', { class: 'duration-row' }, less, slider, more),
          h('p', { class: 'duration-scale', 'aria-hidden': 'true' }, h('span', { text: '1' }), h('span', { text: formatNumber(most) })),
        ),
        who.short(goods, most),
        estimate,
        gain.element,
        // Every piece comes out since 0.5.99 (1401 A); as at the Warsztat,
        // the page says so only of a rarity that can fail.
        rarity.chance < 1 &&
          h('p', {
            class: 'muted',
            text: t('Każda sztuka ma {chance} szans na powodzenie. Nieudana zabiera swój kamień, a kruszec wraca.', { chance: percentText(rarity.chance) }),
          }),
        // Past the mastery, the chance to keep a gem (3047 A).
        jewelcrafting.mastery && h('p', { class: 'muted', text: jewelcrafting.mastery }),
        // With the slider out, its level is in it.
        (pattern.levels.least === pattern.levels.most || topLevel()) && h('p', { class: 'muted', text: t('Biżuteria dostanie poziom postaci: {level}.', { level: formatNumber(character.level) }) }),
        h('p', {
          class: 'muted',
          text: character.professions.storage?.toBag
            ? t('Gotowa biżuteria trafi do plecaka, a gdy zabraknie w nim miejsca, do Przechowalni.')
            : t('Gotowa biżuteria poczeka w Przechowalni, poza plecakiem.'),
        }),
        start,
      ];
    }

    show();
    return h(
      'section',
      { class: 'card gather-card', 'aria-labelledby': 'jewels-title', 'data-guide': 'jewel-patterns' },
      h('h2', { class: 'visually-hidden', id: 'jewels-title', text: t('Wzory') }),
      steps,
      stockStrip(t('Twoje kamienie i kruszce'), stockOf(suppliesOf([rarities.map((each) => each.gem), rarities.map((each) => each.ore)]), (mineral) => mineralIcon(mineral.id), (mineral) => mineral.have)),
      who.element,
      fill(rest, h('h3', { class: 'workshop-subtitle', text: t('Kamień') }), rarityRow, hiddenRarities(jewelcrafting.rarities, 'jewelcrafting'), jewelcrafting.moved && h('p', { class: 'muted', text: jewelcrafting.moved }), levelBox, needs, picker),
    );
  }

  // Setting a gem (912 A): the character's figure with what it wears, its
  // companions' items and the bag's (setting-form.js), with who does it over
  // them. With no one to take a new work, the figure and „Z plecaka” dim
  // both, and the line over them says why (21.11.2026: players could not
  // find „Z plecaka” then).
  function setForm(character, jewelcrafting) {
    const idle = !anyoneTakes(character);
    const who = workerPicker(character);
    const form = settingForm(character, jewelcrafting, { who, idle });
    return h(
      'section',
      { class: 'card gather-card', 'aria-labelledby': 'set-title', 'data-guide': 'jewel-setting' },
      h('h2', { class: 'section-title', id: 'set-title', text: t('Oprawianie') }),
      form.empty
        ? h('p', { class: 'muted', text: form.empty })
        : [!idle && who.element, h('p', { class: 'herb-estimate set-hint', text: form.hint }), form.waiting, form.figure, form.legend, form.companions, form.bag],
    );
  }

  // A work of the Szlifiernia under way, or its report waiting. Called back
  // early, an order brings the jewels done, with their report, and a
  // setting gives its gem back.
  function jewelsCard(activity, avatar) {
    const set = activity.set && { gem: activity.set.gem, item: activity.set.item };
    const what = !set && `${activity.count} × ${activity.base?.name ?? t('biżuteria')} (${activity.rarityName})`;
    if (activityFinished(activity)) {
      return systemPanel(set ? t('Oprawianie zakończone: {gem} w przedmiocie {item}.', set) : t('Wyrób zakończony: {what}.', { what }), t('Raport czeka na odbiór.'), claimButton(avatar));
    }
    const cancel = stopButton(activity, avatar, navigate);
    const time = formatMinutes(activity.minutes);
    return set
      ? workUnderWay(activity, t('Oprawianie w toku: {gem} w przedmiocie {item}, {time}.', { ...set, time }), t('Oprawianie'), cancel, avatar)
      : workUnderWay(activity, t('Wyrób w toku: {what}, {time}.', { what, time }), t('Wyrób'), cancel, avatar);
  }

  function tick(now) {
    const character = state.character;
    if (!character?.professions) {
      if (lockedScreenShown) return;
      render();
      return;
    }
    if (stateKey(character, now) !== shownState) {
      render();
      return;
    }
    people?.update(now);
    for (const timer of timers) showTimer(timer, now);
  }

  function showTimer({ activity, countdown, progress, scene, skipper, extra }, now) {
    skipper.update(now);
    setTimer(countdown, formatCountdown(activity.endsAt - now));
    const done = (now - activity.startedAt) / (activity.endsAt - activity.startedAt);
    growBar(progress, done);
    scene?.update(done);
    extra?.update(done);
  }

  render();
  // The pattern asked for in sight under the top bar, with its card's top,
  // as the Rdzeń's Skrytka from the Labirynt (core.js).
  const patternsCard = asked && container.querySelector('#patterns-title, #jewels-title')?.closest('section');
  if (patternsCard) {
    const covered = document.querySelector('.topbar')?.getBoundingClientRect().bottom ?? 0;
    window.scrollTo({ top: Math.max(0, window.scrollY + patternsCard.getBoundingClientRect().top - Math.max(0, covered) - 8) });
  }
  return { update: render, tick };
}

// The XP, the profession's levels and the Time Points of a work's report.
// The Awatar Systemu's work names it, and since 10.11.2026 brings its share
// of the XP and of the levels too (src/server/professions.js, workGains);
// its report from before, with none, names only it.
function workSummary(report) {
  const { summary, profession } = report;
  const gains = !report.avatar || summary.xp > 0 || profession.levelAfter > profession.levelBefore;
  const rows = [
    report.avatar && [t('Wykonawca'), report.avatar === 2 ? t('Drugi Awatar Systemu') : t('Awatar Systemu')],
    gains && [t('XP postaci'), `+${formatNumber(summary.xp)} XP`],
    gains && [
      profession.name,
      profession.levelAfter > profession.levelBefore
        ? t('poziom {before} → {after}', { before: profession.levelBefore, after: profession.levelAfter })
        : t('poziom {level}', { level: profession.levelAfter }),
    ],
    gains && summary.timePoints > 0 && [t('Punkty Czasu'), `+${formatNumber(summary.timePoints)}`],
  ].filter(Boolean);
  return h(
    'dl',
    { class: 'status-list' },
    rows.map(([label, value]) => h('div', { class: 'status-row' }, h('dt', { text: label }), h('dd', { text: value }))),
  );
}

// The report of a gathering, drawn by the report screen (report.js): the
// grove's line, the herbs found and lost, the profession's levels, the XP
// and the System's lines.
export function herbsReport(report, heading) {
  return [
    heading(t('Raport ze zbierania'), `${report.placeName} · ${formatMinutes(report.minutes)} · ${dateTimeFormat.format(new Date(report.endsAt))}`),
    h(
      'section',
      { class: 'card report-summary', 'aria-label': t('Podsumowanie') },
      h('p', { class: 'herb-line', text: report.line }),
      h(
        'ul',
        { class: 'herb-found' },
        report.herbs.map((herb) =>
          h(
            'li',
            { class: 'herb-found-row' },
            h('span', { class: 'herb-art' }, herbIcon(herb.id)),
            h('span', { class: 'herb-found-name', text: herb.name }),
            h('span', { class: 'herb-found-count', text: `×${formatNumber(herb.count)}` }),
            herb.lost > 0 && h('span', { class: 'herb-found-lost', text: t('przepadło {count}', { count: formatNumber(herb.lost) }) }),
          ),
        ),
      ),
      // The herbs the mastery added (952.3 A); an older report has none.
      report.lucky && h('p', { class: 'herb-room herb-room--lucky', text: report.lucky }),
      report.lost && h('p', { class: 'herb-room herb-room--full', text: report.lost }),
      workSummary(report),
    ),
    report.system.length > 0 && systemPanel(...report.system),
    // A card of Talia Systemu the work left (903).
    droppedCardsSection(report.cards),
    h('a', { class: 'button button--system', href: HASHES.herbalism, text: t('Do Zagajnika') }),
  ];
}

// The report of a brewing, in the same way: the workshop's line, the
// potions brewed, the lucky and the lost ones, whether it was stopped, the
// profession's levels, the XP and the System's lines.
export function potionsReport(report, heading) {
  const { potion } = report;
  return [
    heading(t('Raport z warzenia'), `${report.placeName} · ${formatMinutes(report.minutes)} · ${dateTimeFormat.format(new Date(report.endsAt))}`),
    h(
      'section',
      { class: 'card report-summary', 'aria-label': t('Podsumowanie') },
      h('p', { class: 'herb-line', text: report.line }),
      report.stopped && h('p', { class: 'muted', text: report.stopped }),
      h(
        'ul',
        { class: 'herb-found' },
        h(
          'li',
          { class: 'herb-found-row' },
          h('span', { class: 'herb-art' }, potionIcon(potion.id)),
          h('span', { class: 'herb-found-name', text: potion.name }),
          h('span', { class: 'herb-found-count', text: `×${formatNumber(potion.count)}` }),
          potion.lost > 0 && h('span', { class: 'herb-found-lost', text: t('przepadło {count}', { count: formatNumber(potion.lost) }) }),
        ),
      ),
      report.lucky && h('p', { class: 'herb-room herb-room--lucky', text: report.lucky }),
      report.lost && h('p', { class: 'herb-room herb-room--full', text: report.lost }),
      workSummary(report),
    ),
    report.system.length > 0 && systemPanel(...report.system),
    // A card of Talia Systemu the work left (903).
    droppedCardsSection(report.cards),
    h('a', { class: 'button button--system', href: HASHES.alchemy, text: t('Do Pracowni') }),
  ];
}

// The report of an order in the Warsztat, in the same way: the workshop's
// line, whether it was stopped, the items made (each opens like a find of an
// exploration, by `findSheet`, and is marked like one) and the failed ones,
// the profession's levels, the XP and the System's lines.
export function itemsReport(report, heading, findSheet) {
  return [
    heading(t('Raport z wyrobu'), `${report.placeName} · ${formatMinutes(report.minutes)} · ${dateTimeFormat.format(new Date(report.endsAt))}`),
    h(
      'section',
      { class: 'card report-summary', 'aria-label': t('Podsumowanie') },
      h('p', { class: 'herb-line', text: report.line }),
      report.stopped && h('p', { class: 'muted', text: report.stopped }),
      report.made && h('p', { class: 'herb-estimate', text: report.made }),
      report.items.length > 0 &&
        h(
          'ul',
          { class: 'item-list' },
          report.items.map((item) =>
            h('li', {}, h('button', { type: 'button', class: 'item-row', onClick: () => findSheet(item) }, itemSummary(item), findMark(item), icon('chevron', { size: 18 }))),
          ),
        ),
      // Where they went: the Przechowalnia (842) or the bag, as the player
      // chose (30.11.2026); an older report has no such line.
      report.stored && h('p', { class: 'muted', text: report.stored }),
      report.failedText && h('p', { class: 'herb-room herb-room--full', text: report.failedText }),
      workSummary(report),
    ),
    report.system.length > 0 && systemPanel(...report.system),
    // A card of Talia Systemu the work left (903).
    droppedCardsSection(report.cards),
    h('a', { class: 'button button--system', href: HASHES.crafting, text: t('Do Warsztatu') }),
  ];
}

// The report of a digging, in the same way: the mine's line, the minerals
// found, the veins of gold, the profession's levels, the XP and the System's
// lines.
export function mineralsReport(report, heading) {
  return [
    heading(t('Raport z kopania'), `${report.placeName} · ${formatMinutes(report.minutes)} · ${dateTimeFormat.format(new Date(report.endsAt))}`),
    h(
      'section',
      { class: 'card report-summary', 'aria-label': t('Podsumowanie') },
      h('p', { class: 'herb-line', text: report.line }),
      h(
        'ul',
        { class: 'herb-found' },
        report.minerals.map((mineral) =>
          h(
            'li',
            { class: 'herb-found-row' },
            h('span', { class: 'herb-art' }, mineralIcon(mineral.id)),
            h('span', { class: 'herb-found-name', text: mineral.name }),
            h('span', { class: 'herb-found-count', text: `×${formatNumber(mineral.count)}` }),
          ),
        ),
      ),
      // The minerals the mastery added (952.4 A); an older report has none.
      report.lucky && h('p', { class: 'herb-room herb-room--lucky', text: report.lucky }),
      h('p', { class: `herb-estimate mine-gold${report.gold > 0 ? ' herb-room--lucky' : ''}` }, report.gold > 0 && goldArt(20), report.gold > 0 ? ` ${report.veinsText}` : report.veinsText),
      workSummary(report),
    ),
    report.system.length > 0 && systemPanel(...report.system),
    // A card of Talia Systemu the work left (903).
    droppedCardsSection(report.cards),
    h('a', { class: 'button button--system', href: HASHES.mining, text: t('Do Kopalni') }),
  ];
}

// The report of a fishing (1057), as of a gathering: the Staw's line, the
// fish caught and those the mastery added, where they went, the
// profession's levels, the XP and the System's lines.
export function fishReport(report, heading) {
  return [
    heading(t('Raport z połowu'), `${report.placeName} · ${formatMinutes(report.minutes)} · ${dateTimeFormat.format(new Date(report.endsAt))}`),
    h(
      'section',
      { class: 'card report-summary', 'aria-label': t('Podsumowanie') },
      h('p', { class: 'herb-line', text: report.line }),
      h(
        'ul',
        { class: 'herb-found' },
        report.fish.map((fish) =>
          h(
            'li',
            { class: 'herb-found-row' },
            h('span', { class: 'herb-art' }, fishIcon(fish.id)),
            h('span', { class: 'herb-found-name', text: fish.name }),
            h('span', { class: 'herb-found-count', text: `×${formatNumber(fish.count)}` }),
          ),
        ),
      ),
      report.lucky && h('p', { class: 'herb-room herb-room--lucky', text: report.lucky }),
      h('p', { class: 'muted', text: t('Ryby trafiły do Spiżarni. Znajdziesz ją w plecaku.') }),
      workSummary(report),
    ),
    report.system.length > 0 && systemPanel(...report.system),
    // A card of Talia Systemu the work left (903).
    droppedCardsSection(report.cards),
    h('a', { class: 'button button--system', href: HASHES.fishing, text: t('Nad Staw') }),
  ];
}

// The report of a farming (1058): the field's line, the field with what
// each plot brought, the crops together and those the mastery added, where
// they went, the profession's levels, the XP and the System's lines.
export function cropsReport(report, heading) {
  const cells = (report.plots ?? []).map((one) => (one ? farmPlot('sown', { crop: one, stage: 4, count: one.count, label: one.name }) : farmPlot('fallow', { label: t('pusta') })));
  return [
    heading(t('Raport z uprawy'), `${report.placeName} · ${formatMinutes(report.minutes)} · ${dateTimeFormat.format(new Date(report.endsAt))}`),
    h(
      'section',
      { class: 'card report-summary', 'aria-label': t('Podsumowanie') },
      h('p', { class: 'herb-line', text: report.line }),
      cells.length > 0 && farmBoard(cells, [], { small: true }),
      h(
        'ul',
        { class: 'herb-found' },
        report.crops.map((crop) =>
          h(
            'li',
            { class: 'herb-found-row' },
            h('span', { class: 'herb-art' }, cropIcon(crop.id)),
            h('span', { class: 'herb-found-name', text: crop.name }),
            h('span', { class: 'herb-found-count', text: `×${formatNumber(crop.count)}` }),
          ),
        ),
      ),
      report.lucky && h('p', { class: 'herb-room herb-room--lucky', text: report.lucky }),
      h('p', { class: 'muted', text: t('Plony trafiły do Spiżarni. Znajdziesz ją w plecaku.') }),
      workSummary(report),
    ),
    report.system.length > 0 && systemPanel(...report.system),
    // A card of Talia Systemu the work left (903).
    droppedCardsSection(report.cards),
    h('a', { class: 'button button--system', href: HASHES.farming, text: t('Na Pole') }),
  ];
}

// The report of a cooking (1059), as of a brewing: the kitchen's line,
// whether it was stopped, the dishes made with their meal's bonus and the
// lucky ones, where they went, the profession's levels, the XP and the
// System's lines.
export function dishesReport(report, heading) {
  const { dish } = report;
  return [
    heading(t('Raport z gotowania'), `${report.placeName} · ${formatMinutes(report.minutes)} · ${dateTimeFormat.format(new Date(report.endsAt))}`),
    h(
      'section',
      { class: 'card report-summary', 'aria-label': t('Podsumowanie') },
      h('p', { class: 'herb-line', text: report.line }),
      report.stopped && h('p', { class: 'muted', text: report.stopped }),
      h(
        'ul',
        { class: 'herb-found' },
        h(
          'li',
          { class: 'herb-found-row' },
          h('span', { class: 'herb-art' }, dishIcon(dish.id)),
          h('span', { class: 'herb-found-name', text: dish.name }),
          h('span', { class: 'herb-found-count', text: `×${formatNumber(dish.count)}` }),
        ),
      ),
      h('p', { class: 'herb-estimate', text: t('Posiłek: {bonus}.', { bonus: dish.meal }) }),
      report.lucky && h('p', { class: 'herb-room herb-room--lucky', text: report.lucky }),
      h('p', { class: 'muted', text: t('Potrawy trafiły do Spiżarni w plecaku. Zjesz je tam albo przy wyruszaniu na wyprawę.') }),
      workSummary(report),
    ),
    report.system.length > 0 && systemPanel(...report.system),
    // A card of Talia Systemu the work left (903).
    droppedCardsSection(report.cards),
    h('a', { class: 'button button--system', href: HASHES.cooking, text: t('Do Kuchni') }),
  ];
}

// The report of a work of the Szlifiernia: the place's line, whether it was
// stopped, and either the jewels made (each opens like a find, by
// `findSheet`) and the failed ones, or the gem set with its item and the
// gem it destroyed; then the profession's levels, the XP and the System's
// lines.
export function jewelsReport(report, heading, findSheet) {
  const { set } = report;
  // An item a companion wears (1.12.2026) is in neither the bag nor the
  // character's equipment: its card says who wears it.
  const worn = (item) => () => openSheet(itemDetails(item), h('p', { class: 'muted', text: t('{name} nosi ten przedmiot.', { name: set.companion }) }));
  const row = (item) =>
    h('li', {}, h('button', { type: 'button', class: 'item-row', onClick: set?.companion ? worn(item) : () => findSheet(item) }, itemSummary(item), findMark(item), icon('chevron', { size: 18 })));
  return [
    heading(set ? t('Raport z oprawiania') : t('Raport z wyrobu biżuterii'), `${report.placeName} · ${formatMinutes(report.minutes)} · ${dateTimeFormat.format(new Date(report.endsAt))}`),
    h(
      'section',
      { class: 'card report-summary', 'aria-label': t('Podsumowanie') },
      h('p', { class: 'herb-line', text: report.line }),
      report.stopped && h('p', { class: 'muted', text: report.stopped }),
      set && h('p', { class: 'herb-found-row' }, h('span', { class: 'herb-art' }, mineralIcon(set.gem.id)), h('span', { class: 'herb-estimate', text: set.text })),
      set?.replaced && h('p', { class: 'herb-room herb-room--full', text: set.replaced }),
      set?.item && h('ul', { class: 'item-list' }, row(set.item)),
      !set && report.made && h('p', { class: 'herb-estimate', text: report.made }),
      !set && report.items.length > 0 && h('ul', { class: 'item-list' }, report.items.map(row)),
      !set && report.stored && h('p', { class: 'muted', text: report.stored }),
      !set && report.kept && h('p', { class: 'herb-room herb-room--lucky', text: report.kept }),
      !set && report.failedText && h('p', { class: 'herb-room herb-room--full', text: report.failedText }),
      workSummary(report),
    ),
    report.system.length > 0 && systemPanel(...report.system),
    // A card of Talia Systemu the work left (903).
    droppedCardsSection(report.cards),
    h('a', { class: 'button button--system', href: HASHES.jewelcrafting, text: t('Do Szlifierni') }),
  ];
}

// What a work's report brought, for the journal's row: "Żywokost ×13",
// "Mniejsza mikstura leczenia ×12", "Miecz ×3, nieudane: 1", "Kwarc ×2,
// 170 złota" or "Szmaragd → Wilczy Pierścień", after "Awatar Systemu · " for
// the Awatar's work.
export const workSummaryText = (summary) =>
  (summary.avatar ? `${summary.avatar === 2 ? t('Drugi Awatar Systemu') : t('Awatar Systemu')} · ` : '') +
  [
    ...(summary.herbs ?? summary.potions ?? summary.items ?? summary.minerals ?? summary.fish ?? summary.crops ?? summary.dishes ?? []).map((entry) => `${entry.name} ×${formatNumber(entry.count)}`),
    summary.gold > 0 && t('{gold} złota', { gold: formatNumber(summary.gold) }),
    summary.set && (summary.set.item ? `${summary.set.gem} → ${summary.set.item}` : t('{gem} wrócił do plecaka', { gem: summary.set.gem })),
    summary.failed > 0 && t('nieudane: {count}', { count: formatNumber(summary.failed) }),
  ]
    .filter(Boolean)
    .join(', ');
