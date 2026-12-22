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
// under way, with the parts' exchange and the Przechowalnia in tabs; the
// Górnictwo screen: the Systemowa Kopalnia, the time, what a digging should
// bring and the digging under way; and the Jubilerstwo screen: the
// Systemowa Szlifiernia with its tabs, the jewellery by pattern and gem, the
// gems set in the items worn (on the character's figure), the przemiana of
// gems and the Przechowalnia. Each work can be done by the character or by
// the Awatar Systemu, bought on its own page (#/profesje/awatar), which
// works beside the character in its own card. Locked, or hidden in this
// deployment, the tab says so as before.

import { classSprite, companionBust, coreSlotArt, cropSprite, dishSprite, farmArt, fishSprite, goldArt, herbSprite, itemSprite, mineralSprite, placeArt, portraitSprite, potionSprite, scrollArt, squareArt } from '../art.js';
import { droppedCardsSection } from '../cards.js';
import { materialIcon, piecesPicker } from '../craft-table.js';
import { jewelOresAt, patternCost } from '../craft-cost.js';
import { fill, growBar, h, icon, setTimer } from '../dom.js';
import { countOf, dateTimeFormat, formatCountdown, formatDecimal, formatMinutes, formatNumber, timeFormat } from '../format.js';
import { language, t } from '../i18n.js';
import { orbField } from '../orbs.js';
import { workScene } from '../scenes.js';
import { playSound } from '../sound.js';
import { DOING, activityFinished, buildLocked, call, reportCache, serverNow, state, testModeOn } from '../state.js';
import { formatWait } from '../stable.js';
import { skipControl } from '../time.js';
import { closeSheet, confirmAction, howItWorks, openSheet, splitLead, systemPanel, toast, withButton } from '../ui.js';
import { transmuteForm } from '../transmute.js';
import { settingLines } from '../jewel-setting.js';
import { playMinigame } from '../minigame.js';
import { characterLook, portraitLayers } from '../cosmetics.js';
import { CLASS_ICONS, SLOT_ICONS } from '../icons.js';
import { itemTip } from '../item-tip.js';
import { bareCompare, bareOf, bareTitle, chancesWords, classFits, compareTable, findMark, itemDetails, itemSummary, itemTitle, salvagedText } from './character.js';
import { detailsFold, powerBox, powerChange, simpleMode } from '../power.js';
import { lockedScreen } from './locked.js';
import { squareDoors } from '../square-doors.js';
import { atHand, chestUse, haveText, inChest, withChest } from '../chest-goods.js';
import { classArt } from '../class-art.js';
import { itemPanel, itemTiles, patternTierLevel, stepTiles, stockStrip, tierLine } from '../craft-tiles.js';

const HOME = '#/profesje';
// The addresses of the professions with a screen.
const SCREENS = { zielarstwo: 'herbalism', alchemia: 'alchemy', rzemieslnictwo: 'crafting', gornictwo: 'mining', jubilerstwo: 'jewelcrafting', rybolowstwo: 'fishing', rolnictwo: 'farming', gotowanie: 'cooking' };
const HASHES = {
  herbalism: `${HOME}/zielarstwo`,
  alchemy: `${HOME}/alchemia`,
  crafting: `${HOME}/rzemieslnictwo`,
  mining: `${HOME}/gornictwo`,
  jewelcrafting: `${HOME}/jubilerstwo`,
  fishing: `${HOME}/rybolowstwo`,
  farming: `${HOME}/rolnictwo`,
  cooking: `${HOME}/gotowanie`,
};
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
const HERB_CHOICE = 'wzrost.herb-choice';
const WORKER_CHOICE = 'wzrost.worker-choice';
const BREW_CHOICE = 'wzrost.brew-choice';
const CRAFT_CHOICE = 'wzrost.craft-choice';
const MINE_CHOICE = 'wzrost.mine-choice';
const JEWEL_CHOICE = 'wzrost.jewel-choice';
const FISH_CHOICE = 'wzrost.fish-choice';
const FARM_CHOICE = 'wzrost.farm-choice';
const COOK_CHOICE = 'wzrost.cook-choice';
const SET_CHOICE = 'wzrost.set-choice';
// How many of the bag's items Oprawianie's „Z plecaka” shows at first, and
// how many more each „Pokaż kolejne” adds.
const SET_BAG_STEP = 20;
// The Stół rozbiórki, where parts are made.
const TABLE = '#/oboz/craft-table';

// A pattern asked for in the address (#/profesje/rzemieslnictwo/<base>,
// #/profesje/jubilerstwo/<base>), from the Encyklopedia's „Do Warsztatu”
// and „Do Szlifierni” (a player's wish, 24.11.2026): the screen moves to
// its own address and chooses the pattern there once, so a later „Powrót”
// to it keeps what the player chose since.
let askedPattern = null;

function loadChoice(key) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? {};
  } catch {
    return {};
  }
}

function saveChoice(key, choice) {
  try {
    localStorage.setItem(key, JSON.stringify(choice));
  } catch {
    // Without storage the page simply forgets the last choice.
  }
}

const herbIcon = (id) => herbSprite(id) ?? icon('leaf', { size: 24 });
const potionIcon = (id) => potionSprite(id) ?? icon('flask', { size: 24 });
const patternIcon = (id) => itemSprite({ base: id }) ?? icon('hammer', { size: 24 });
const mineralIcon = (id) => mineralSprite(id) ?? icon('ore', { size: 24 });
const fishIcon = (id) => fishSprite(id) ?? icon('fish', { size: 24 });
const cropIcon = (id) => cropSprite(id) ?? icon('sprout', { size: 24 });
const dishIcon = (id) => dishSprite(id) ?? icon('pot', { size: 24 });
const jewelIcon = (id) => itemSprite({ base: id }) ?? icon('ring', { size: 24 });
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
// An ingredient's picture by its group: a herb, a fish, a crop or a part.
const supplyIcon = (one) => (one.group === 'herb' ? herbIcon(one.id) : one.group === 'fish' ? fishIcon(one.id) : one.group === 'crop' ? cropIcon(one.id) : materialIcon(one.id, 24));
// A form of a work, made for the character with the Skrzynia Konta's goods
// of these kinds among its own, and again once their counts come.
const atChest = (character, kinds, form) => withChest(kinds, () => form(atHand(character)));
// What one piece of a work takes and how many the character has, with the
// Skrzynia Konta's among them (chest-goods.js).
const heldBoth = (one) => t('{count} × {name} (masz {have})', { count: one.need, name: one.name, have: haveText(one.have, one.chest) });
// Sentences in one line, those there are.
const inLine = (...parts) => parts.filter(Boolean).join(' ');
// What a work of `count` pieces takes out of the chest, by its ingredients.
const chestOf = (ingredients, count) => chestUse(ingredients.map((one) => ({ name: one.name, count: one.need * count, have: one.have, chest: one.chest })));

// What the character has of each, for the row high on a form (stockStrip).
const stockOf = (list, art, count = (each) => each.count) => list.map((each) => ({ id: each.id, art: art(each), name: each.name, count: count(each) }));
// The ingredients of `known` recipes, each once, in their order.
const suppliesOf = (lists) => [...new Map(lists.flat().map((one) => [one.id, one])).values()];
const percentText = (share) => `${formatNumber(Math.round(share * 100))}%`;

// A work of `count` potions or items of `each` minutes in whole minutes, as
// the server counts it (brewMinutes and orderMinutes in src/engine).
const workMinutes = (count, each) => Math.ceil(Math.round(count * each * 1000) / 1000);

// The chances that a made item comes out upgraded already, or the level of
// Rzemiosło it may from.
const upgradesText = (workshop) =>
  workshop.upgrades.length === 0
    ? t('Od {level}. poziomu Rzemiosła wyrób może wyjść od razu ulepszony.', { level: workshop.upgradesFrom })
    : t('Wyrób może wyjść od razu ulepszony: {chances}.', { chances: workshop.upgrades.map((tier) => `+${tier.upgrade} (${formatDecimal(tier.chance * 100)}%)`).join(', ') });

// The chances that luck alone makes an item one or two rarities above the
// ordered one, in the author's words.
const luckText = (workshop) =>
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
function hiddenRarities(rarities, professionId) {
  const hidden = rarities.filter((rarity) => rarity.hidden).map(({ name, level }) => ({ name, level }));
  if (hidden.length === 0) return null;
  const say = RARITY_LEVELS[professionId];
  if (hidden.length === 1) return h('p', { class: 'muted', text: say.one(hidden[0]) });
  const list = hidden.map((vars, index) => (index === 0 ? say.first(vars) : t('{name} od {level}.', vars))).join(', ');
  return h('p', { class: 'muted', text: t('Kolejne rzadkości: {list}', { list }) });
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

// A folded list of the herbs, recipes or patterns, which grew too many for
// tiles (the author: the screens were long to scroll). Folded, its button
// shows the choice; open, a row for each known one and, last, the shadows
// still hidden, a row for each hint under them, by level: one for each level
// the System shows them at (`unknown(count)` names them: "3 nieznane
// zioła"). A choice folds the list, except in a list of several choices at once
// (`multi`), folded by its button or "Gotowe".
function choiceList(label, { multi = false, unknown }) {
  let open = false;
  const chosen = h('span', { class: 'choice-chosen' });
  const action = h('span', { class: 'choice-action' });
  const rows = h('ul', { class: 'choice-rows', 'aria-label': label });
  const body = h('div', { class: 'choice-body', hidden: true }, rows, multi && h('button', { type: 'button', class: 'button button--world', text: t('Gotowe'), onClick: () => setOpen(false) }));
  const toggle = h('button', { type: 'button', class: 'choice-toggle', 'aria-expanded': false, onClick: () => setOpen(!open) }, chosen, action);
  function setOpen(value) {
    open = value;
    body.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    fill(action, open ? t('Zwiń') : t('Zmień'), icon('chevron', { size: 16 }));
    // Folded after a choice far down the list, the button comes back into view.
    if (!open) toggle.scrollIntoView({ block: 'nearest' });
  }
  const text = (name, meta) => h('span', { class: 'choice-text' }, h('span', { class: 'choice-name', text: name }), meta && h('span', { class: 'choice-meta', text: meta }));
  fill(action, t('Zmień'), icon('chevron', { size: 16 }));
  return {
    element: h('div', { class: 'choice-list' }, toggle, body),
    // `picked`: the choice in the button, { art, name, meta }; `entries`:
    // the known ones, { id, art, name, meta, on }; `hidden`: the shadows,
    // { art, level, hint }; `pick(id)` takes one.
    show(picked, entries, hidden, pick) {
      fill(chosen, h('span', { class: 'choice-art' }, picked.art), text(picked.name, picked.meta));
      // The shadows by level, and by their hint within a level.
      const hints = [...new Set([...hidden].sort((a, b) => a.level - b.level).map((each) => each.hint))];
      fill(
        rows,
        entries.map((entry) =>
          h(
            'li',
            {},
            h(
              'button',
              {
                type: 'button',
                class: 'choice-row',
                'aria-pressed': entry.on,
                onClick: () => {
                  pick(entry.id);
                  if (!multi) setOpen(false);
                },
              },
              h('span', { class: 'choice-art' }, entry.art),
              text(entry.name, entry.meta),
              entry.on && icon('check', { size: 18 }),
            ),
          ),
        ),
        hints.map((hint) => {
          const group = hidden.filter((each) => each.hint === hint);
          return h(
            'li',
            { class: 'choice-hidden', role: 'img', 'aria-label': `${unknown(group.length)}. ${group[0].hint}` },
            h('span', { class: 'choice-shadows' }, group.map((each) => h('span', { class: 'choice-shadow' }, each.art))),
            h('span', { class: 'choice-meta', text: group[0].hint }),
          );
        }),
      );
    },
  };
}

// "50. i 100." in Polish, "50 and 100" in English: the levels of
// Rolnictwo that give the field more plots.
function levelList(levels) {
  const english = language() === 'en';
  const parts = levels.map((level) => (english ? String(level) : `${level}.`));
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} ${english ? 'and' : 'i'} ${parts.at(-1)}` : parts[0];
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
function itemLevelChoice({ id, least, most, level, top, texts, onTop, onLevel }) {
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

// The Systemowe Pole's title: its plots, and while later levels (`locked`)
// give more, of how many the board shows, all of them (#412: "Pole · 6 z 16
// grządek").
const fieldTitle = (count, locked) =>
  locked.length > 0
    ? t('Pole · {count} z {all} grządek', { count: formatNumber(count), all: formatNumber(locked[locked.length - 1].plots) })
    : t('Pole · {plots}', { plots: countOf(count, 'grządka', 'grządki', 'grządek') });

// One plot of the Systemowe Pole (1005): its tilled ground and over it, by
// `kind`, the crop chosen for it ('sown', `crop`; with `stage`, the plants
// of that stage of growth and the crop's icon in the corner, and with
// `count` what it brought), a "+" to sow it ('empty'), nothing ('fallow',
// left empty) or a lock ('locked'); under it `label`. With `onClick` it is
// a button.
function farmPlot(kind, { crop = null, stage = 0, count = null, label = '', onClick = null, ariaLabel = null } = {}) {
  const ground = h('span', { class: 'farm-plot-ground' }, h('img', { class: 'farm-plot-art', src: farmArt.plot, alt: '', width: 48, height: 48, draggable: 'false' }));
  if (kind === 'sown') {
    if (stage > 0) ground.append(h('img', { class: 'farm-stage', src: farmArt.stage(stage), alt: '', width: 48, height: 48, draggable: 'false' }));
    const art = cropIcon(crop.id);
    art.classList.add(stage > 0 ? 'farm-badge' : 'farm-crop');
    ground.append(art);
    if (count !== null) ground.append(h('span', { class: 'farm-count', text: `×${formatNumber(count)}` }));
  }
  if (kind === 'locked') ground.append(h('span', { class: 'farm-lock' }, icon('lock', { size: 22 })));
  const children = [ground, h('span', { class: 'farm-plot-name', text: label })];
  const className = `farm-plot farm-plot--${kind}`;
  return onClick ? h('button', { type: 'button', class: className, 'aria-label': ariaLabel ?? label, onClick }, children) : h('div', { class: className }, children);
}

// The Systemowe Pole's board (1005): the meadow with the field's plots
// (`cells`) and after them every plot the levels not reached yet give
// (`locked`, the tiers of data/professions.json farming.plots above the
// field), each locked with the level that opens it (#412, the author,
// 16.12.2026: „Niech pokazują się zatem od razu wszystkie grządki ale
// kolejne niech będą zablokowane w zależności od poziomu”). `small`: the
// report's, four plots in a row.
function farmBoard(cells, locked = [], { small = false } = {}) {
  const shut = [];
  for (const tier of locked) while (cells.length + shut.length < tier.plots) shut.push(farmPlot('locked', { label: t('poz. {level}', { level: tier.level }) }));
  return h(
    'div',
    { class: `farm-board${small ? ' farm-board--small' : ''}`, vars: { '--farm-board': `url("${farmArt.board}")` } },
    h('div', { class: 'farm-grid' }, cells, shut),
  );
}

// The worker a new work starts with (#377, the author, 16.12.2026: „Niech
// system wybiera domyślnie przy profesji najpierw awatara”): a free Awatar,
// the one chosen last of the two when it is free, else the first free one;
// the character when no Awatar is free. `ids` in the picker's order.
/**
 * @param {string[]} ids
 * @param {Record<string, boolean>} free
 * @param {string | undefined} remembered
 */
export function firstWorker(ids, free, remembered) {
  const avatars = ids.filter((id) => id !== 'character' && free[id]);
  return remembered && avatars.includes(remembered) ? remembered : (avatars[0] ?? 'character');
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
  const setChoice = loadChoice(SET_CHOICE); // { item, gem }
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
  // The Warsztat's tab: the workshop itself or its part exchange.
  let workshopTab = 'workshop';
  // The Szlifiernia's tab: the jewellery or the setting of gems.
  let jewelTab = 'craft';
  // The step of przemiana chosen in the Szlifiernia's tab (913 A), by its gem.
  let transmuteChoice = null;
  // The items marked in the Przechowalnia, by id, whichever screen shows it.
  const storageMarks = new Set();
  // The Moc of the Przechowalnia's items asked so far (storageComparison).
  const storagePowers = new Map();
  // The works under way on the screen, each with its countdown, bar, scene
  // and "Przewiń": the character's and the Awatar's.
  let timers = [];

  // What the screen shows depends on: the work under way (or not) of the
  // character and of the Awatar, whether it has ended, and test mode.
  const stateKey = (character, now = serverNow()) => {
    const works = [character.activity, character.professions?.avatar?.activity, character.professions?.avatar?.second?.activity];
    return JSON.stringify([
      ...works.flatMap((work) => [work?.kind ?? null, work?.startedAt ?? null, activityFinished(work, now)]),
      character.professions?.avatar?.owned ?? false,
      character.professions?.avatar?.second?.owned ?? false,
      state.user.testMode && testModeOn(),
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
    // The System's words at the very bottom, all of them under "Jak to
    // działa?" (#375; the author, 15.12.2026: „info systemowe i jak to
    // działa niech zejdzie na sam dół ukryte wlasnie pod "Jak to
    // działa?"”); the narrator unfolds them when he asks to read them (664).
    const [lead, rest] = splitLead(character.professions.intro ?? '');
    const intro = character.professions.intro && howItWorks(null, systemPanel(lead, ...(rest ? [rest] : [])));
    if (intro) intro.dataset.guide = 'professions-intro';
    fill(container, h('div', { class: 'page-heading' }, h('h1', { class: 'page-title', tabindex: '-1', text: t('Profesje') })), doors(character), intro);
  }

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
    const ready = [own, avatarHere, secondHere].some((activity) => activity && activityFinished(activity));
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
        ? [h('p', { class: 'region-description', text: avatar.brief }), detailsFold(t('Pełny opis'), h('p', { class: 'region-description', text: avatar.description }))]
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
      placeCard(gathering.place, gathering.about),
      levelCard(profession, t('zbierania')),
      gatherForm(character, gathering),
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
      atChest(character, ['herb', 'pantry', 'part'], (mine) => brewForm(mine, mine.professions.brewing)),
    );
  }

  // Under the works, two tabs: the Warsztat and its part exchange (the
  // author: the exchange at the top as a tab, not at the very bottom).
  function renderCrafting(character) {
    const { list, workshop, storage } = character.professions;
    const profession = list.find((candidate) => candidate.id === workshop.professionId);
    const tab = (id, label) =>
      h(
        'button',
        {
          type: 'button',
          class: 'segmented-option',
          'aria-pressed': workshopTab === id,
          onClick: () => {
            workshopTab = id;
            render();
          },
        },
        label,
      );
    fill(
      container,
      backHeading(profession.name, t('poziom {level}', { level: profession.level }), HOME),
      works(character, 'items', craftingCard),
      testTools(character, 'items', t('Tryb testowy: wyrób skończy się od razu, z tym samym wynikiem.')),
      h(
        'div',
        { class: 'segmented workshop-tabs', role: 'group', 'aria-label': workshop.place.name },
        tab('workshop', t('Warsztat')),
        tab('exchange', workshop.exchange.title),
        storage && tab('storage', storageLabel(storage)),
      ),
      workshopTab === 'storage' && storage
        ? storageCard(character)
        : workshopTab === 'exchange'
        ? atChest(character, ['part'], (mine) => partExchange(mine, workshop))
        : [
            placeCard(workshop.place),
            levelCard(profession, t('wyrobu')),
            atChest(character, ['part', 'resource'], (mine) => craftForm(mine, workshop)),
            atChest(character, ['part'], (mine) => scrollForm(mine, workshop)),
            workshop.steadyScroll && atChest(character, ['part'], (mine) => scrollForm(mine, workshop, 'steadyScroll')),
          ],
    );
  }

  // Who is free for a new work: the character at home, and the Awatar
  // Systemu and the second Awatar (1066) once bought and not at work.
  const freeWorkers = (character) => {
    const { avatar } = character.professions;
    return { character: !character.activity, avatar: avatar.owned && !avatar.activity, avatar2: Boolean(avatar.second?.owned && !avatar.second.activity) };
  };
  const anyFree = (character) => {
    const free = freeWorkers(character);
    return free.character || free.avatar || free.avatar2;
  };

  // The works of `kind` here, by `card`: the character's and the Awatar's
  // under its name. A report to claim comes first. What the character does
  // elsewhere while no one can take this work the form says, locked
  // (workerPicker).
  function works(character, kind, card) {
    const { avatar } = character.professions;
    const activity = character.activity;
    const own = activity?.kind === kind ? card(activity, false) : null;
    // Each Awatar's (the second's too, 1066) under its name.
    const theirs = (one, which) => {
      const work = one?.activity?.kind === kind ? one.activity : null;
      return work && { finished: activityFinished(work), element: h('section', { class: 'stack', 'aria-label': one.name }, h('h2', { class: 'section-title', text: one.name }), card(work, which)) };
    };
    const ownDone = activity?.kind === kind && activityFinished(activity);
    const all = [{ finished: ownDone, element: own }, theirs(avatar, true), theirs(avatar.second, 2)].filter((one) => one?.element);
    // A report to claim comes first, the character's before the Awatars'.
    return [...all.filter((one) => one.finished), ...all.filter((one) => !one.finished)].map((one) => one.element);
  }

  // Why no one can start a new work: what the character and each Awatar
  // does, in place of the choice of who works. The names and what they do
  // are joined here, as in busyNote below.
  function lockNote(character) {
    const { avatar } = character.professions;
    const second = avatar.second?.owned ? avatar.second : null;
    const names = second ? { avatar: t('Awatar'), avatar2: t('Drugi Awatar') } : { avatar: avatar.name };
    const doing = (one, name) => (activityFinished(one.activity) ? t('{name} czeka na odbiór raportu.', { name }) : `${name} ${t(DOING[one.activity.kind] ?? 'jest na wyprawie')}.`);
    const lines = [character.activity && doing(character, t('Postać')), avatar.owned && avatar.activity && doing(avatar, names.avatar), second?.activity && doing(second, names.avatar2)];
    return h(
      'div',
      { class: 'stack work-locked' },
      h('p', { class: 'work-locked-title' }, icon('lock', { size: 14 }), h('span', { text: t('Zablokowane, bo wszyscy są zajęci:') })),
      lines.filter(Boolean).map((line) => h('p', { class: 'muted', text: line })),
    );
  }

  // Who takes a new work, over its start button: with the Awatar bought,
  // the character or the Awatar when both are free, otherwise the one that
  // is free; with the second Awatar too (1066), three: Postać, Awatar and
  // Drugi Awatar (1070.4). A free Awatar first (firstWorker, #377), and
  // Postać chosen while an Awatar is free asks first, saying the Awatar can
  // do the work (the author, 16.12.2026: „gdy gracz wybierze opcje Postac
  // mimo Awatara wolnego niech pyta go i informuje ze Awatar moze
  // pracować”). `body` adds the choice to the start's request.
  function workerPicker(character) {
    const { avatar } = character.professions;
    const free = freeWorkers(character);
    // No one free for a new work: the form stays, to look through, its
    // start locked, and this says why (the author, 18.12.2026: „Niech po
    // prostu Rzemiosło będzie zablokowane bo Awatar, Postać itd. coś
    // robi”).
    if (!free.character && !free.avatar && !free.avatar2) return { element: lockNote(character), body: () => ({}), locked: true };
    if (!avatar.owned) return { element: null, body: () => ({}) };
    const second = avatar.second?.owned ? avatar.second : null;
    // With two Awatary the options and the notes name them shortly, as in
    // 1070.4; with one, by its whole name, as before.
    const names = second ? { avatar: t('Awatar'), avatar2: t('Drugi Awatar') } : { avatar: avatar.name };
    const options = [['character', t('Postać')], ['avatar', names.avatar], ...(second ? [['avatar2', names.avatar2]] : [])];
    const remembered = loadChoice(WORKER_CHOICE).worker;
    let worker = firstWorker(options.map(([id]) => id), free, remembered);
    const row = h('div', { class: `segmented${second ? ' segmented--three' : ''}`, role: 'group', 'aria-label': t('Kto pracuje') });
    const show = () =>
      fill(
        row,
        options.map(([id, name]) =>
          h('button', {
            type: 'button',
            class: 'segmented-option',
            'aria-pressed': worker === id,
            disabled: !free[id],
            text: name,
            onClick: async () => {
              const idle = worker !== 'character' && free[worker] ? names[worker] : null;
              if (id === 'character' && idle) {
                const sure = await confirmAction({
                  title: t('{name} jest wolny', { name: idle }),
                  text: t('{name} może wykonać tę pracę za postać, a postać będzie w tym czasie wolna, na przykład na wyprawę. Czy mimo to ma pracować postać?', { name: idle }),
                  confirmLabel: t('Niech pracuje postać'),
                  cancelLabel: t('Niech pracuje {name}', { name: idle }),
                });
                if (!sure) return;
              }
              worker = id;
              saveChoice(WORKER_CHOICE, { worker });
              show();
            },
          }),
        ),
      );
    show();
    // Why one of them cannot take it. The Awatar's name and what it does
    // are joined here, not in one text of t(): a key of nothing but
    // "{name} {doing}." would match any message the server translates by
    // its shape (translateMessage, src/server/i18n.js).
    const busyNote = (one, name) => (activityFinished(one.activity) ? t('{name} czeka na odbiór raportu.', { name }) : `${name} ${t(DOING[one.activity.kind])}.`);
    const notes = [];
    if (!free.character) notes.push(t('Postać {doing}, więc pracę wykona {name}.', { doing: t(DOING[character.activity.kind] ?? 'jest na wyprawie'), name: names[worker] ?? names.avatar }));
    if (!free.avatar && avatar.activity) notes.push(busyNote(avatar, names.avatar));
    if (second && !free.avatar2 && second.activity) notes.push(busyNote(second, names.avatar2));
    return {
      element: h('div', { class: 'stack worker-picker' }, h('p', { class: 'duration-title', text: t('Kto pracuje') }), row, ...notes.map((note) => h('p', { class: 'muted', text: note }))),
      body: () => (worker === 'avatar' ? { avatar: true } : worker === 'avatar2' ? { avatar: 2 } : {}),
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
  // its work goes folded under "Jak to działa?" (`about`), as on the Salon
  // Gier (the author: descriptions short, the rest folded).
  function placeCard(place, about = null) {
    const art = placeArt(place.id);
    const card = h(
      'section',
      { class: `card place-card${art ? ' place-card--art' : ''}`, 'aria-label': place.name },
      h('h2', { class: 'card-title', text: place.name }),
      h('p', { class: 'region-description', text: place.description }),
      about && howItWorks(null, about),
    );
    if (art) card.style.setProperty('--place-art', `url("${art}")`);
    return card;
  }

  // `work`: the work in the genitive, "zbierania".
  function levelCard(profession, work) {
    const top = profession.xpToNext === 0;
    const haste = Math.round((state.character?.professions?.haste ?? 0) * 1000) / 10;
    const share = top ? 100 : (profession.xp / profession.xpToNext) * 100;
    return h(
      'section',
      { class: 'card profession-card', 'aria-label': t('{name}, poziom {level}', { name: profession.name, level: profession.level }) },
      h(
        'p',
        { class: 'profession-card-head' },
        h('strong', { text: t('Poziom {level}', { level: profession.level }) }),
        h('span', { class: 'muted', text: ` ${t('z {max}', { max: profession.maxLevel })}` }),
      ),
      h('div', { class: 'bar bar--xp', role: 'presentation' }, h('div', { class: 'bar-fill', style: { width: `${share}%` } })),
      h('p', { class: 'muted', text: top ? t('Najwyższy poziom.') : t('Do następnego poziomu: {time} {work}.', { time: formatMinutes(profession.xpToNext - profession.xp), work }) }),
      h('p', { class: 'profession-stats', text: profession.stats.map((stat) => `${stat.name} +${formatNumber(stat.bonus)}`).join(' · ') }),
      // The guild's Mechanika: every work here ends that much sooner, the
      // character's and the Awatar's (gracz (poz. 135), 3.12.2026).
      haste > 0 && h('p', { class: 'muted', text: t('Mechanika Gildii: praca w profesjach trwa o {share}% krócej.', { share: formatDecimal(haste) }) }),
    );
  }

  // "Odbierz raport" of a work that has ended, the character's or the
  // Awatar's (`avatar`: true the first, 2 the second): its mini-game first
  // (minigame.js; 1006), whose taps go with the claim, or none when skipped
  // or for a work without one.
  function claimButton(avatar) {
    return h('button', {
      type: 'button',
      class: 'button button--system',
      text: t('Odbierz raport'),
      onClick: (event) =>
        withButton(event.currentTarget, async () => {
          const professions = state.character?.professions;
          const work = avatar === 2 ? professions?.avatar?.second?.activity : avatar ? professions?.avatar?.activity : state.character?.activity;
          const played = await playMinigame(work, avatar);
          const body = { ...(avatar === 2 && { avatar: 2 }), ...(played && { minigame: played }) };
          const { report } = await call('POST', avatar ? '/api/avatar/claim' : '/api/hunts/claim', Object.keys(body).length > 0 ? body : undefined);
          // A work the game can no longer finish gave back what it took.
          if (report) openReport(report);
          else toast(t('Tej pracy nie da się już dokończyć. Zabrane rzeczy wróciły.'));
        }),
    });
  }

  // Calling the character or the Awatar (the second: `avatar` 2) back early.
  const cancelWork = (avatar) => call('POST', avatar ? '/api/avatar/cancel' : '/api/hunts/cancel', avatar === 2 ? { avatar: 2 } : undefined);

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
    // A work the guild's Mechanika ends sooner (workSpan in the engine): its
    // time as it was chosen and as it runs, so 8 h of herbs ending in 7 h 12
    // min is no riddle (gracz (poz. 135), 3.12.2026), to the second: 1% off
    // 15 min read "15 min zamiast 15 min" (the author, 6.12.2026: „Nie
    // pokazuje sekund ta linia przez co nie informuje wcale”). A skip moves
    // its start and end together, so their span stays the work's own.
    const span = activity.endsAt - activity.startedAt;
    const shorter = Math.round((1 - span / (activity.minutes * 60000)) * 1000) / 10;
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
                text: t('Mechanika Gildii skraca tę pracę o {share}%: potrwa {time} zamiast {full}.', { share: formatDecimal(shorter), time: formatWait(span), full: formatMinutes(activity.minutes) }),
              }),
            ]
          : []),
      ),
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
    const cancel = h('button', {
      type: 'button',
      class: 'button button--world',
      text: t('Przerwij zbieranie'),
      onClick: async (event) => {
        const button = event.currentTarget;
        const sure = await confirmAction({
          title: t('Przerwać zbieranie?'),
          text: avatar ? t('Awatar wróci od razu, bez ziół i bez doświadczenia.') : t('Postać wróci od razu, bez ziół i bez doświadczenia.'),
          confirmLabel: t('Przerwij'),
          danger: true,
        });
        if (sure) await withButton(button, () => cancelWork(avatar));
      },
    });
    return workUnderWay(activity, t('Zbieranie w toku: {herbs}, {time}.', { herbs: names, time: formatMinutes(activity.minutes) }), t('Zbieranie'), cancel, avatar);
  }

  // The brewing under way, or its report waiting. Called back early, the
  // character brings the potions done, with their report.
  function brewingCard(activity, avatar) {
    const what = `${activity.count} × ${activity.potion?.name ?? t('mikstura')}`;
    if (activityFinished(activity)) {
      return systemPanel(t('Warzenie zakończone: {what}.', { what }), t('Raport czeka na odbiór.'), claimButton(avatar));
    }
    const cancel = h('button', {
      type: 'button',
      class: 'button button--world',
      text: t('Przerwij warzenie'),
      onClick: async (event) => {
        const button = event.currentTarget;
        const done = Math.min(activity.count, Math.floor((activity.count * (serverNow() - activity.startedAt)) / (activity.endsAt - activity.startedAt)));
        const sure = await confirmAction({
          title: t('Przerwać warzenie?'),
          text:
            done > 0
              ? t('Gotowe mikstury ({count}) trafią do plecaka, a składniki na resztę wrócą.', { count: formatNumber(done) })
              : t('Żadna mikstura nie jest jeszcze gotowa. Składniki wrócą na swoje miejsce.'),
          confirmLabel: t('Przerwij'),
          danger: true,
        });
        if (!sure) return;
        await withButton(button, async () => {
          const { report } = await cancelWork(avatar);
          if (report) openReport(report);
        });
      },
    });
    return workUnderWay(activity, t('Warzenie w toku: {what}, {time}.', { what, time: formatMinutes(activity.minutes) }), t('Warzenie'), cancel, avatar);
  }

  // The order under way, or its report waiting. Called back early, the
  // character brings the items done, with their report.
  function craftingCard(activity, avatar) {
    const what = activity.scroll ? `${activity.count} × ${activity.base.name}` : `${activity.count} × ${activity.base?.name ?? t('przedmiot')} (${activity.rarityName})`;
    if (activityFinished(activity)) {
      return systemPanel(t('Wyrób zakończony: {what}.', { what }), t('Raport czeka na odbiór.'), claimButton(avatar));
    }
    const cancel = h('button', {
      type: 'button',
      class: 'button button--world',
      text: t('Przerwij wyrób'),
      onClick: async (event) => {
        const button = event.currentTarget;
        const done = Math.min(activity.count, Math.floor((activity.count * (serverNow() - activity.startedAt)) / (activity.endsAt - activity.startedAt)));
        const sure = await confirmAction({
          title: t('Przerwać wyrób?'),
          text:
            done > 0
              ? t('Ukończone przedmioty ({count}) zostaną, a części i zasoby na resztę wrócą.', { count: formatNumber(done) })
              : t('Żaden przedmiot nie jest jeszcze ukończony. Części i zasoby wrócą.'),
          confirmLabel: t('Przerwij'),
          danger: true,
        });
        if (!sure) return;
        await withButton(button, async () => {
          const { report } = await cancelWork(avatar);
          if (report) openReport(report);
        });
      },
    });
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
          meta: slots > 1 ? t('wybrano {count} z {max}', { count: picked.length, max: slots }) : t('w plecaku: {count}', { count: formatNumber(picked[0].count) }),
        },
        known.map((herb) => ({ id: herb.id, art: herbIcon(herb.id), name: herb.name, meta: t('w plecaku: {count}', { count: formatNumber(herb.count) }), on: chosen.includes(herb.id) })),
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
      disabled: who.locked,
      text: t('Wyrusz po zioła'),
      onClick: (event) =>
        withButton(event.currentTarget, async () => {
          remember();
          await call('POST', '/api/professions/gather', { herbs: chosen, minutes, ...who.body() });
        }),
    });

    return h(
      'section',
      { class: 'card gather-card', 'aria-labelledby': 'herbs-title' },
      h('h2', { class: 'section-title', id: 'herbs-title', text: t('Zioła') }),
      stockStrip(t('W plecaku'), stockOf(known, (herb) => herbIcon(herb.id))),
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
    // In the bag, and what one potion lacks: its herbs, or its ingredient.
    const recipeMeta = (each) =>
      `${t('w plecaku: {count}', { count: formatNumber(each.count) })}${each.most === 0 ? ` · ${herbsShort(each) ? t('brak ziół') : t('brak składnika')}` : ''}`;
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
                t('W plecaku: {count}.', { count: formatNumber(recipe.count) }),
                recipe.description,
                t('Na jedną miksturę: {herbs}.', { herbs: [...recipe.herbs, ...ingredientsOf(recipe)].map(held).join(', ') }),
              ],
            }),
          choose,
        ),
      );
      lucky.textContent = t('Każda uwarzona mikstura ma {chance}% szans na jedną dodatkową.', { chance: formatDecimal(Math.round(brewing.bonusChance * 1000) / 10) });
      if (recipe.most === 0) {
        fill(picker, shortage());
        return;
      }
      count = Math.min(recipe.most, Math.max(1, brewChoice.count ?? Math.min(recipe.most, 6)));
      fill(picker, countPicker());
    }

    // A slider of the potions with buttons for one at a time, the time and
    // what they take, and the start. All of them go into the bag: potions
    // take none of its places since 15.12.2026 (#337).
    function countPicker() {
      const most = recipe.most;
      const value = h('output', { class: 'duration-value', 'aria-live': 'off' });
      const estimate = h('p', { class: 'herb-estimate' });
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
        estimate.textContent = inLine(t('Czas warzenia: {time}. Zużyjesz: {used}.', { time: formatMinutes(workMinutes(count, brewing.potionMinutes)), used }), chestOf(takes, count));
      }
      set(count);
      const start = h('button', {
        type: 'button',
        class: 'button button--system',
        disabled: who.locked,
        text: t('Warz mikstury'),
        onClick: (event) =>
          withButton(event.currentTarget, async () => {
            remember();
            await call('POST', '/api/professions/brew', { recipe: recipe.id, count, ...who.body() });
          }),
      });
      return [
        h(
          'div',
          { class: 'duration-picker' },
          h('p', { class: 'duration-head' }, h('span', { class: 'duration-title' }, t('Liczba mikstur')), value),
          h('div', { class: 'duration-row' }, less, slider, more),
          h('p', { class: 'duration-scale', 'aria-hidden': 'true' }, h('span', { text: '1' }), h('span', { text: formatNumber(most) })),
        ),
        estimate,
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

    // How many items the parts and the camp's resources allow, with no cap
    // of its own (the author, 12.11.2026: "Zrób warsztat i szlifiernie
    // zalezna od czesci i materialow po prostu"); the bag's room does not
    // count, as they wait in the Przechowalnia (842).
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
      const plan = affordable();
      if (plan.most === 0) {
        fill(picker, shortage(plan));
        return;
      }
      count = Math.min(plan.most, Math.max(1, craftChoice.count ?? 1));
      fill(picker, countPicker(plan));
    }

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

    // A slider of the items with buttons for one at a time, what they take
    // and how long, the chance, where the items go (the Przechowalnia, 842,
    // or the bag, as chosen there) and the start.
    function countPicker({ byParts, byResources, most }) {
      const value = h('output', { class: 'duration-value', 'aria-live': 'off' });
      const estimate = h('p', { class: 'herb-estimate' });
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
        estimate.textContent = inLine(t('{time}. Zużyjesz: {used}.', { time, used: used.join(', ') }), fromChest);
      }
      set(count);
      const chance = Math.round(rarity.chance * 100);
      const start = h('button', {
        type: 'button',
        class: 'button button--system',
        disabled: who.locked,
        text: t('Zacznij wyrób'),
        onClick: (event) =>
          withButton(event.currentTarget, async () => {
            remember();
            await call('POST', '/api/professions/craft', { baseId: pattern.id, rarity: rarity.id, count, level: itemLevel, ...who.body() });
            // The order's card is at the top, above the long form.
            window.scrollTo(0, 0);
          }),
      });
      return [
        h(
          'div',
          { class: 'duration-picker' },
          h('p', { class: 'duration-head' }, h('span', { class: 'duration-title' }, t('Liczba przedmiotów')), value),
          h('div', { class: 'duration-row' }, less, slider, more),
          h('p', { class: 'duration-scale', 'aria-hidden': 'true' }, h('span', { text: '1' }), h('span', { text: formatNumber(most) })),
        ),
        estimate,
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
      h('h2', { class: 'section-title', id: 'patterns-title', text: t('Wzory') }),
      who.element,
      steps,
      fill(rest, h('h3', { class: 'workshop-subtitle', text: t('Rzadkość') }), rarityRow, hiddenRarities(workshop.rarities, 'crafting'), levelBox, picker),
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

  // The tab of the Przechowalnia, with how many items wait in it.
  const storageLabel = (storage) => (storage.items.length > 0 ? t('Przechowalnia ({count})', { count: formatNumber(storage.items.length) }) : t('Przechowalnia'));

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
    const grid = h('ul', { class: 'bag-grid salvage-grid' }, items.map(tile));
    const body =
      items.length === 0
        ? [h('p', { class: 'muted', text: t('Pusto.') })]
        : [
            h('div', { class: 'storage-head' }, h('p', { class: 'muted', text: t('Przedmiotów: {count}. Nie zajmują miejsca w plecaku.', { count: formatNumber(items.length) }) }), all),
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
    // "Bez ulepszeń" over it where one of the two has an upgrade (bareCompare).
    const compared = !fits
      ? null
      : worn
        ? h('div', {}, bareCompare((off) => compareTable(bareOf(item, off), bareOf(worn, off), off ? { title: bareTitle(t('Porównanie z założonym')) } : {}), item.upgrade > 0 || worn.upgrade > 0))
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
      h('p', { class: 'herb-estimate', text: t('Masz: {count}.', { count: countOf(scroll.owned, 'zwój', 'zwoje', 'zwojów') }) }),
    ];
    const card = (...children) => h('section', { class: 'card gather-card', 'aria-labelledby': titleId }, head, children);
    if (scroll.hidden) return card(h('p', { class: 'system-hint', text: scroll.hint }));
    const { count: have = 0, chest = 0 } = character.crafting.parts.find((part) => part.id === scroll.part.id) ?? {};
    const most = Math.floor(have / scroll.parts);
    const needs = t('Jeden zwój to {count} × {part} i {time}.', { count: formatNumber(scroll.parts), part: scroll.part.name, time: formatMinutes(workMinutes(1, scroll.minutes)) });
    if (most === 0) {
      return card(
        h('p', { class: 'herb-room herb-room--full', text: t('{needs} Masz: {count} × {part}.', { needs, count: formatNumber(have), part: scroll.part.name }) }),
        h('a', { class: 'button button--world', href: TABLE, text: t('Do Stołu rozbiórki') }),
      );
    }
    const who = workerPicker(character);
    let count = 1;
    const value = h('output', { class: 'duration-value', 'aria-live': 'off' });
    const estimate = h('p', { class: 'herb-estimate' });
    const slider = h('input', {
      type: 'range',
      class: 'duration-slider',
      min: 1,
      max: most,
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
      count = Math.min(most, Math.max(1, nextCount));
      const label = countOf(count, 'zwój', 'zwoje', 'zwojów');
      slider.value = String(count);
      slider.setAttribute('aria-valuetext', label);
      slider.style.setProperty('--fill', `${most > 1 ? ((count - 1) / (most - 1)) * 100 : 100}%`);
      value.textContent = label;
      less.disabled = count === 1;
      more.disabled = count === most;
      const each = formatMinutes(workMinutes(1, scroll.minutes));
      const time = count === 1 ? t('Czas jednego zwoju: {time}', { time: each }) : t('Czas: {time}, po {each} na zwój', { time: formatMinutes(workMinutes(count, scroll.minutes)), each });
      estimate.textContent = inLine(
        t('{time}. Zużyjesz: {used}.', { time, used: `${formatNumber(scroll.parts * count)} × ${scroll.part.name}` }),
        chestUse([{ name: scroll.part.name, count: scroll.parts * count, have, chest }]),
      );
    }
    set(count);
    const start = h('button', {
      type: 'button',
      class: 'button button--system',
      disabled: who.locked,
      text: t('Zrób zwoje'),
      onClick: (event) =>
        withButton(event.currentTarget, async () => {
          await call('POST', '/api/professions/craft', { scroll: which === 'steadyScroll' ? 'steady' : true, count, ...who.body() });
          window.scrollTo(0, 0);
        }),
    });
    return card(
      who.element,
      h(
        'div',
        { class: 'duration-picker' },
        h('p', { class: 'duration-head' }, h('span', { class: 'duration-title' }, t('Liczba zwojów')), value),
        h('div', { class: 'duration-row' }, less, slider, more),
        h('p', { class: 'duration-scale', 'aria-hidden': 'true' }, h('span', { text: '1' }), h('span', { text: formatNumber(most) })),
      ),
      estimate,
      h('p', { class: 'muted', text: t('Zwoje nie zajmują miejsca w plecaku.') }),
      start,
    );
  }

  // A slider of `allowed` minutes with buttons for one step at a time, as
  // for explorations, starting at `start` (an index), for a work's time;
  // `onSet(minutes)` follows every move and `onChange` the end of one.
  function minutesPicker(allowed, start, title, onSet, onChange) {
    let index = start;
    const value = h('output', { class: 'duration-value', 'aria-live': 'off' });
    const slider = h('input', {
      type: 'range',
      class: 'duration-slider',
      min: 0,
      max: allowed.length - 1,
      step: 1,
      value: index,
      'aria-label': title,
      onInput: () => set(Number(slider.value)),
      onChange: () => onChange(),
    });
    const stepButton = (sign, label) =>
      h('button', {
        type: 'button',
        class: 'button button--world duration-step',
        'aria-label': label,
        text: sign < 0 ? '−' : '+',
        onClick: () => {
          set(index + sign);
          onChange();
        },
      });
    const less = stepButton(-1, t('Krócej'));
    const more = stepButton(1, t('Dłużej'));
    function set(next) {
      index = Math.min(allowed.length - 1, Math.max(0, next));
      const minutes = allowed[index];
      slider.value = String(index);
      slider.setAttribute('aria-valuetext', formatMinutes(minutes));
      slider.style.setProperty('--fill', `${(index / Math.max(1, allowed.length - 1)) * 100}%`);
      value.textContent = formatMinutes(minutes);
      less.disabled = index === 0;
      more.disabled = index === allowed.length - 1;
      onSet(minutes);
    }
    const element = h(
      'div',
      { class: 'duration-picker' },
      h('p', { class: 'duration-head' }, h('span', { class: 'duration-title' }, title), value),
      h('div', { class: 'duration-row' }, less, slider, more),
      h('p', { class: 'duration-scale', 'aria-hidden': 'true' }, h('span', { text: formatMinutes(allowed[0]) }), h('span', { text: formatMinutes(allowed.at(-1)) })),
    );
    return { element, start: () => set(index) };
  }

  // What the System still hides, as shadows: a row for each level that
  // shows them, with its words (`unknown(count)` names them: "2 nieznane
  // minerały").
  function shadows(hidden, art, unknown) {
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

  // Górnictwo: the works under way, the Systemowa Kopalnia with how digging
  // goes folded under "Jak to działa?", the level and the form.
  function renderMining(character) {
    const { list, mining } = character.professions;
    const profession = list.find((candidate) => candidate.id === mining.professionId);
    fill(
      container,
      backHeading(profession.name, t('poziom {level}', { level: profession.level }), HOME),
      works(character, 'minerals', miningCard),
      testTools(character, 'minerals', t('Tryb testowy: kopanie skończy się od razu, z tym samym wynikiem.')),
      placeCard(mining.place, mining.about),
      levelCard(profession, t('kopania')),
      mineForm(character, mining),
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
      disabled: who.locked,
      text: t('Zejdź do Kopalni'),
      onClick: (event) =>
        withButton(event.currentTarget, async () => {
          remember();
          await call('POST', '/api/professions/mine', { minutes, ...who.body() });
          window.scrollTo(0, 0);
        }),
    });
    return h(
      'section',
      { class: 'card gather-card', 'aria-labelledby': 'mine-title', 'data-guide': 'mining-form' },
      h('h2', { class: 'section-title', id: 'mine-title', text: t('Kopanie') }),
      stockStrip(t('W plecaku'), stockOf(known, (mineral) => mineralIcon(mineral.id))),
      who.element,
      picker.element,
      h('p', { class: 'duration-title', text: t('Spodziewany urobek') }),
      yields,
      gold,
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
    const cancel = h('button', {
      type: 'button',
      class: 'button button--world',
      text: t('Przerwij kopanie'),
      onClick: async (event) => {
        const button = event.currentTarget;
        const sure = await confirmAction({
          title: t('Przerwać kopanie?'),
          text: avatar ? t('Awatar wróci od razu, bez urobku, złota i doświadczenia.') : t('Postać wróci od razu, bez urobku, złota i doświadczenia.'),
          confirmLabel: t('Przerwij'),
          danger: true,
        });
        if (sure) await withButton(button, () => cancelWork(avatar));
      },
    });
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
      placeCard(fishing.place, fishing.about),
      levelCard(profession, t('łowienia')),
      fishForm(character, fishing),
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
          meta: slots > 1 ? t('wybrano {count} z {max}', { count: picked.length, max: slots }) : t('w Spiżarni: {count}', { count: formatNumber(picked[0].count) }),
        },
        known.map((fish) => ({ id: fish.id, art: fishIcon(fish.id), name: fish.name, meta: t('w Spiżarni: {count}', { count: formatNumber(fish.count) }), on: chosen.includes(fish.id) })),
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

    const picker = minutesPicker(
      allowed,
      start,
      t('Czas połowu'),
      (chosenMinutes) => {
        minutes = chosenMinutes;
        show();
      },
      remember,
    );
    picker.start();
    const begin = h('button', {
      type: 'button',
      class: 'button button--system',
      disabled: who.locked,
      text: t('Wyrusz nad Staw'),
      onClick: (event) =>
        withButton(event.currentTarget, async () => {
          remember();
          await call('POST', '/api/professions/fish', { fish: chosen, minutes, ...who.body() });
          window.scrollTo(0, 0);
        }),
    });
    return h(
      'section',
      { class: 'card gather-card', 'aria-labelledby': 'fish-title' },
      h('h2', { class: 'section-title', id: 'fish-title', text: t('Ryby') }),
      stockStrip(t('W Spiżarni'), stockOf(known, (fish) => fishIcon(fish.id))),
      who.element,
      list.element,
      slotsHint,
      picker.element,
      estimate,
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
    const cancel = h('button', {
      type: 'button',
      class: 'button button--world',
      text: t('Przerwij połów'),
      onClick: async (event) => {
        const button = event.currentTarget;
        const sure = await confirmAction({
          title: t('Przerwać połów?'),
          text: avatar ? t('Awatar wróci od razu, bez ryb i bez doświadczenia.') : t('Postać wróci od razu, bez ryb i bez doświadczenia.'),
          confirmLabel: t('Przerwij'),
          danger: true,
        });
        if (sure) await withButton(button, () => cancelWork(avatar));
      },
    });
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
      placeCard(farming.place, farming.about),
      levelCard(profession, t('uprawy')),
      farmForm(character, farming),
    );
  }

  // The field before the work (1005.1): a plot for each the level gives,
  // each plot's crop chosen in its sheet (1005.2), "Obsiej puste" and
  // "Wyczyść pole", who works, the time, what the field should bring, past
  // the mastery its chance of a crop twice, and the start. The crops go to
  // the Spiżarnia, which has no limit.
  function farmForm(character, farming) {
    const who = workerPicker(character);
    const known = farming.crops.filter((crop) => !crop.hidden);
    const byId = new Map(known.map((crop) => [crop.id, crop]));
    const count = farming.plots;
    const locked = farming.plotLevels.filter((tier) => tier.plots > count);
    // The last field, without crops no longer known, as many plots as the
    // level gives now (new ones empty); the first time, all of the first
    // crop. `crop`: the last one chosen, which "Obsiej puste" sows.
    const saved = Array.isArray(farmChoice.plots) ? farmChoice.plots : null;
    let plots = Array.from({ length: count }, (_, index) => (saved ? (byId.has(saved[index]) ? saved[index] : null) : known[0].id));
    let crop = byId.has(farmChoice.crop) ? farmChoice.crop : known[0].id;
    const allowed = farming.minutes;
    let start = allowed.indexOf(farmChoice.minutes);
    if (start === -1) start = Math.max(0, allowed.indexOf(60));
    let minutes = allowed[start];

    const remember = () => {
      farmChoice.plots = plots;
      farmChoice.crop = crop;
      farmChoice.minutes = minutes;
      saveChoice(FARM_CHOICE, farmChoice);
    };
    const sow = (next) => {
      plots = next;
      remember();
      show();
    };
    const board = h('div', { class: 'farm-holder' });
    const later = locked.map((tier) => tier.level);
    const legend = h('p', {
      class: 'muted farm-legend',
      text: [
        t('Stuknij grządkę, żeby wybrać, co na niej wyrośnie. Każda grządka może mieć inną roślinę.'),
        later.length > 0 && t('Więcej grządek odblokujesz na {levels} poziomie Rolnictwa.', { levels: levelList(later) }),
      ]
        .filter(Boolean)
        .join(' '),
    });
    const sowEmpty = h('button', { type: 'button', class: 'button button--world button--small', onClick: () => sow(plots.map((id) => id ?? crop)) });
    const clear = h('button', { type: 'button', class: 'button button--world button--small', text: t('Wyczyść pole'), onClick: () => sow(plots.map(() => null)) });
    const estimate = h('p', { class: 'herb-estimate' });
    const begin = h('button', {
      type: 'button',
      class: 'button button--system',
      disabled: who.locked,
      text: t('Zacznij uprawę'),
      onClick: (event) =>
        withButton(event.currentTarget, async () => {
          remember();
          await call('POST', '/api/professions/farm', { plots, minutes, ...who.body() });
          window.scrollTo(0, 0);
        }),
    });

    // A plot's sheet (1005.2): the crops known, each with its level and
    // about how many it brings an hour from this plot (each sown plot grows
    // on its own, since 0.7.97); the next crops the System still hides, as
    // shadows; "Anuluj" and "Obsiej: …".
    function chooser(index) {
      let picked = plots[index] ?? crop;
      const rows = h('ul', { class: 'choice-rows farm-choices', 'aria-label': t('Rośliny') });
      const confirm = h('button', {
        type: 'button',
        class: 'button button--system',
        onClick: () => {
          crop = picked;
          closeSheet();
          sow(plots.map((id, other) => (other === index ? picked : id)));
        },
      });
      // The soonest of the crops still hidden, one row each (1005.2).
      const hidden = farming.crops
        .filter((one) => one.hidden)
        .slice(0, 3)
        .map((one) =>
          h(
            'li',
            { class: 'choice-hidden', role: 'img', 'aria-label': one.hint },
            h('span', { class: 'choice-shadows' }, h('span', { class: 'choice-shadow' }, cropIcon(one.id))),
            h('span', { class: 'choice-meta', text: one.hint }),
          ),
        );
      function showRows() {
        fill(
          rows,
          known.map((one) =>
            h(
              'li',
              {},
              h(
                'button',
                {
                  type: 'button',
                  class: 'choice-row',
                  'aria-pressed': one.id === picked,
                  onClick: () => {
                    picked = one.id;
                    showRows();
                  },
                },
                h('span', { class: 'choice-art' }, cropIcon(one.id)),
                h(
                  'span',
                  { class: 'choice-text' },
                  h('span', { class: 'choice-name', text: one.name }),
                  // How many the Spiżarnia has, as the fish's sheet shows it
                  // (the author, 1.12.2026: „Przy wybieraniu co się uprawia co
                  // się łowi itp powinno być widoczne zawsze ile czego jest w
                  // Spiżarni”).
                  h('span', {
                    class: 'choice-meta',
                    text: `${t('od poz. {level} · ok. {count} szt. na godzinę z grządki', { level: one.level, count: formatDecimal(one.perHour) })} · ${t('w Spiżarni: {count}', { count: formatNumber(one.count ?? 0) })}`,
                  }),
                ),
                one.id === picked && icon('check', { size: 18 }),
              ),
            ),
          ),
          hidden,
        );
        confirm.textContent = t('Obsiej: {crop}', { crop: byId.get(picked).name });
      }
      showRows();
      openSheet(
        h('h2', { class: 'sheet-title', text: t('Grządka {number}: co tu wyrośnie?', { number: index + 1 }) }),
        rows,
        h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'button button--world', text: t('Anuluj'), onClick: closeSheet }), confirm),
      );
    }

    function show() {
      const sown = plots.filter(Boolean).length;
      fill(
        board,
        farmBoard(
          plots.map((id, index) =>
            id
              ? farmPlot('sown', { crop: byId.get(id), label: byId.get(id).name, ariaLabel: t('Grządka {number}: {crop}', { number: index + 1, crop: byId.get(id).name }), onClick: () => chooser(index) })
              : farmPlot('empty', { label: t('Obsiej'), ariaLabel: t('Grządka {number}: pusta', { number: index + 1 }), onClick: () => chooser(index) }),
          ),
          locked,
        ),
      );
      sowEmpty.textContent = t('Obsiej puste: {crop}', { crop: byId.get(crop).name });
      sowEmpty.disabled = plots.every(Boolean);
      clear.disabled = sown === 0;
      begin.disabled = who.locked || sown === 0;
      if (sown === 0) {
        estimate.textContent = t('Obsiej co najmniej jedną grządkę.');
        return;
      }
      // Each crop's plots, each growing on its own (perHour: one plot's).
      const counts = new Map();
      for (const id of plots) if (id) counts.set(id, (counts.get(id) ?? 0) + 1);
      const expected = [...counts].map(([id, many]) => {
        const middle = ((byId.get(id).perHour * minutes) / 60) * many;
        const low = Math.max(0, Math.floor(middle * (1 - farming.spread)));
        const high = Math.ceil(middle * (1 + farming.spread));
        return `${byId.get(id).name} ${low === high ? formatNumber(low) : `${formatNumber(low)}–${formatNumber(high)}`}`;
      });
      estimate.textContent = t('Spodziewane plony: {crops}.', { crops: expected.join(', ') });
    }

    const picker = minutesPicker(
      allowed,
      start,
      t('Czas uprawy'),
      (chosenMinutes) => {
        minutes = chosenMinutes;
        show();
      },
      remember,
    );
    picker.start();
    return h(
      'section',
      { class: 'card farm-card', 'aria-labelledby': 'farm-title' },
      h('h2', { class: 'section-title', id: 'farm-title', text: fieldTitle(count, locked) }),
      stockStrip(t('W Spiżarni'), stockOf(known, (crop) => cropIcon(crop.id))),
      who.element,
      board,
      legend,
      h('div', { class: 'farm-actions' }, sowEmpty, clear),
      picker.element,
      estimate,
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
    const locked = farming.plotLevels.filter((tier) => tier.plots > plots.length);
    const images = [];
    const cells = plots.map((one) => {
      if (!one) return farmPlot('fallow', { label: t('pusta') });
      const cell = farmPlot('sown', { crop: one, stage: 1, label: one.name });
      images.push(cell.querySelector('.farm-stage'));
      return cell;
    });
    let shown = 0;
    function update(done) {
      const stage = Math.min(stages, Math.max(1, Math.floor(done * stages) + 1));
      if (stage === shown) return;
      shown = stage;
      for (const image of images) image.src = farmArt.stage(stage);
    }
    return { element: h('section', { class: 'card farm-card', 'aria-label': t('Pole') }, h('h2', { class: 'section-title', text: fieldTitle(plots.length, locked) }), farmBoard(cells, locked)), update };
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
    const cancel = h('button', {
      type: 'button',
      class: 'button button--world',
      text: t('Przerwij uprawę'),
      onClick: async (event) => {
        const button = event.currentTarget;
        const sure = await confirmAction({
          title: t('Przerwać uprawę?'),
          text: avatar ? t('Awatar wróci od razu, bez plonów i bez doświadczenia.') : t('Postać wróci od razu, bez plonów i bez doświadczenia.'),
          confirmLabel: t('Przerwij'),
          danger: true,
        });
        if (sure) await withButton(button, () => cancelWork(avatar));
      },
    });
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
      placeCard(cooking.place, cooking.about),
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
    const recipeMeta = (each) => `${t('w Spiżarni: {count}', { count: formatNumber(each.count) })}${each.most === 0 ? ` · ${t('brak składników')}` : ''}`;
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
                t('W Spiżarni: {count}.', { count: formatNumber(recipe.count) }),
                recipe.description,
                t('Posiłek: {bonus} przez {time} wypraw.', { bonus: recipe.bonus, time: formatMinutes(cooking.mealMinutes) }),
                t('Na jedną potrawę: {ingredients}.', { ingredients: recipe.ingredients.map(held).join(', ') }),
              ],
            }),
          choose,
        ),
      );
      if (recipe.most === 0) {
        const missing = [...new Set(recipe.ingredients.filter((ingredient) => ingredient.have < ingredient.need).map((ingredient) => ingredient.group))].filter((group) => SOURCES[group]);
        fill(
          picker,
          h('p', { class: 'herb-room herb-room--full', text: t('Brakuje składników na tę potrawę.') }),
          missing.length > 0 && h('div', { class: 'farm-actions' }, missing.map((group) => h('a', { class: 'button button--world', href: HASHES[SOURCES[group][0]], text: t(SOURCES[group][1]) }))),
        );
        return;
      }
      count = Math.min(recipe.most, Math.max(1, cookChoice.count ?? Math.min(recipe.most, 6)));
      fill(picker, countPicker());
    }

    // A slider of the dishes with buttons for one at a time, the time and
    // what they take, and the start.
    function countPicker() {
      const most = recipe.most;
      const value = h('output', { class: 'duration-value', 'aria-live': 'off' });
      const estimate = h('p', { class: 'herb-estimate' });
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
        estimate.textContent = inLine(t('Czas gotowania: {time}. Zużyjesz: {used}.', { time: formatMinutes(workMinutes(count, cooking.dishMinutes)), used }), chestOf(recipe.ingredients, count));
      }
      set(count);
      const start = h('button', {
        type: 'button',
        class: 'button button--system',
        disabled: who.locked,
        text: t('Gotuj potrawy'),
        onClick: (event) =>
          withButton(event.currentTarget, async () => {
            remember();
            await call('POST', '/api/professions/cook', { recipe: recipe.id, count, ...who.body() });
            window.scrollTo(0, 0);
          }),
      });
      return [
        h(
          'div',
          { class: 'duration-picker' },
          h('p', { class: 'duration-head' }, h('span', { class: 'duration-title' }, t('Liczba potraw')), value),
          h('div', { class: 'duration-row' }, less, slider, more),
          h('p', { class: 'duration-scale', 'aria-hidden': 'true' }, h('span', { text: '1' }), h('span', { text: formatNumber(most) })),
        ),
        estimate,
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
    const cancel = h('button', {
      type: 'button',
      class: 'button button--world',
      text: t('Przerwij gotowanie'),
      onClick: async (event) => {
        const button = event.currentTarget;
        const done = Math.min(activity.count, Math.floor((activity.count * (serverNow() - activity.startedAt)) / (activity.endsAt - activity.startedAt)));
        const sure = await confirmAction({
          title: t('Przerwać gotowanie?'),
          text:
            done > 0
              ? t('Gotowe potrawy ({count}) trafią do Spiżarni, a składniki na resztę wrócą.', { count: formatNumber(done) })
              : t('Żadna potrawa nie jest jeszcze gotowa. Składniki wrócą na swoje miejsce.'),
          confirmLabel: t('Przerwij'),
          danger: true,
        });
        if (!sure) return;
        await withButton(button, async () => {
          const { report } = await cancelWork(avatar);
          if (report) openReport(report);
        });
      },
    });
    return workUnderWay(activity, t('Gotowanie w toku: {what}, {time}.', { what, time: formatMinutes(activity.minutes) }), t('Gotowanie'), cancel, avatar);
  }

  // Jubilerstwo: the works under way, its tabs (the jewellery, the setting
  // of gems, the przemiana and the Przechowalnia), the Systemowa Szlifiernia
  // with how the chosen work goes folded under "Jak to działa?", the level
  // and the tab's form.
  function renderJewelcraft(character) {
    const { list, jewelcrafting, storage } = character.professions;
    const profession = list.find((candidate) => candidate.id === jewelcrafting.professionId);
    const setting = jewelTab === 'set';
    const tab = (id, label) =>
      h(
        'button',
        {
          type: 'button',
          class: 'segmented-option',
          'aria-pressed': jewelTab === id,
          // The narrator's Górnictwo chapter points at the Oprawianie tab.
          'data-guide': `jewel-tab-${id}`,
          onClick: () => {
            jewelTab = id;
            render();
          },
        },
        label,
      );
    fill(
      container,
      backHeading(profession.name, t('poziom {level}', { level: profession.level }), HOME),
      // On the Oprawianie tab its form says why no one can work (setForm).
      works(character, 'jewels', jewelsCard),
      testTools(character, 'jewels', t('Tryb testowy: praca skończy się od razu, z tym samym wynikiem.')),
      h(
        'div',
        { class: 'segmented workshop-tabs', role: 'group', 'aria-label': jewelcrafting.place.name },
        tab('craft', t('Biżuteria')),
        tab('set', t('Oprawianie')),
        // The przemiana of gems (913 A): at once, so with no free worker too.
        jewelcrafting.transmute && tab('transmute', t('Przemiana')),
        storage && tab('storage', storageLabel(storage)),
      ),
      jewelTab === 'storage' && storage
        ? storageCard(character)
        : jewelTab === 'transmute' && jewelcrafting.transmute
          ? [
              placeCard(jewelcrafting.place, jewelcrafting.about.transmute),
              transmuteForm({
                chosen: transmuteChoice,
                onChoose: (id) => {
                  transmuteChoice = id;
                  render();
                },
              }),
            ]
          : [
              placeCard(jewelcrafting.place, setting ? jewelcrafting.about.set : jewelcrafting.about.craft),
              levelCard(profession, t('pracy')),
              // The Oprawianie's figure and „Z plecaka” show also with no
              // one free, dim (21.11.2026).
              atChest(character, ['mineral'], (mine) => (setting ? setForm : jewelForm)(mine, mine.professions.jewelcrafting)),
            ],
    );
  }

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
    // How many jewels the gems and the ore allow, and one order's time (48
    // h, the author, 1.12.2026: `maxCount`); the bag's room does not count,
    // as they wait in the Przechowalnia (842).
    function affordable() {
      const byGems = rarity.gem.have;
      const byOre = Math.floor(rarity.ore.have / oresEach());
      const byTime = rarity.maxCount ?? Infinity;
      return { byGems, byOre, byTime, most: Math.min(byGems, byOre, byTime) };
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
            class: 'rarity-option',
            'aria-pressed': each.id === rarity.id,
            'aria-label': t('{gem}: rzadkość {rarity}', { gem: each.gem.name, rarity: each.name }),
            vars: { '--rarity': each.color },
            text: each.gem.name,
            onClick: () => choose(() => (rarity = each)),
          }),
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
      const plan = affordable();
      if (plan.most === 0) {
        fill(picker, shortage(plan));
        return;
      }
      count = Math.min(plan.most, Math.max(1, jewelChoice.count ?? 1));
      fill(picker, countPicker(plan));
    }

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

    // A slider of the jewels with buttons for one at a time, what they take
    // and how long, the chance, where the jewels go (the Przechowalnia, 842,
    // or the bag, as chosen there) and the start.
    function countPicker({ byGems, byOre, byTime, most }) {
      const value = h('output', { class: 'duration-value', 'aria-live': 'off' });
      const estimate = h('p', { class: 'herb-estimate' });
      // When one order's time holds fewer than the gems and the ore allow.
      const timeCap =
        byTime < Math.min(byGems, byOre) && jewelcrafting.maxMinutes
          ? h('p', { class: 'muted', text: t('Jedno zlecenie trwa najwyżej {hours} h, więc zrobisz w nim najwyżej {count} szt.', { hours: Math.floor(jewelcrafting.maxMinutes / 60), count: formatNumber(byTime) }) })
          : null;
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
        disabled: who.locked,
        text: t('Zacznij wyrób'),
        onClick: (event) =>
          withButton(event.currentTarget, async () => {
            remember();
            await call('POST', '/api/professions/jewel', { baseId: pattern.id, rarity: rarity.id, count, level: itemLevel, ...who.body() });
            window.scrollTo(0, 0);
          }),
      });
      return [
        h(
          'div',
          { class: 'duration-picker' },
          h('p', { class: 'duration-head' }, h('span', { class: 'duration-title' }, t('Liczba sztuk')), value),
          h('div', { class: 'duration-row' }, less, slider, more),
          h('p', { class: 'duration-scale', 'aria-hidden': 'true' }, h('span', { text: '1' }), h('span', { text: formatNumber(most) })),
        ),
        estimate,
        timeCap,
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
      h('h2', { class: 'section-title', id: 'jewels-title', text: t('Wzory') }),
      who.element,
      steps,
      fill(rest, h('h3', { class: 'workshop-subtitle', text: t('Kamień') }), rarityRow, hiddenRarities(jewelcrafting.rarities, 'jewelcrafting'), jewelcrafting.moved && h('p', { class: 'muted', text: jewelcrafting.moved }), levelBox, needs, picker),
    );
  }

  // Setting a gem (912 A, the author 13.11.2026: „Przy oprawianiu
  // przedmiotów powinna wyświetlać się karta postaci z ekwipunkiem w
  // odpowiednich miejscach i po prostu powinno się klikać przedmiot i
  // oprawiać”): the character's figure with its worn items in their places,
  // each with a mark of the gem set in it or an empty socket, and the Rdzeń
  // once open; a tap opens a sheet with the item and its gem now, the gem to
  // set (those the System still hides are shadows), what it gives, the time
  // and „Oprawiaj”. A gem already in the item is lost, and only a stronger
  // one takes its place (the author, 13.11.2026). Under the figure „Z
  // plecaka”, the bag's items, which open the same sheet; while the
  // character explores only they do, the figure
  // dim (the author, 20.11.2026: „Dodatkowa rubryka na oprawianiu gdzie są
  // przedmioty z plecaka i w trakcie wyprawy ją tylko można ruszać”). With
  // no one free for a new work, the figure and „Z plecaka” dim both, and
  // the line over them says why, in place of the busy panel over the tabs
  // (21.11.2026: players could not find „Z plecaka” then).
  function setForm(character, jewelcrafting) {
    // The Rdzeń takes a gem too, once it is open (863 A, screens/core.js).
    const coreSlot = state.content.slots.find((slot) => slot.id === 'core');
    const allGems = jewelcrafting.gems;
    const coreGem = character.core?.gem ? (typeof character.core.gem === 'string' ? allGems.find((gem) => gem.id === character.core.gem) : character.core.gem) : null;
    const core = character.core?.open ? { id: 'core', core: true, name: coreSlot?.name ?? t('Rdzeń'), slotName: t('Artefakty Rdzenia'), gem: coreGem, pendingGem: character.core.pendingGem ?? null } : null;
    const worn = [...state.content.slots.map((slot) => character.equipment[slot.id]).filter(Boolean), ...(core ? [core] : [])];
    // Every item of the bag takes a gem as a worn one does (settingOrder on
    // the server), the highest level first, then the rarest.
    const rarityRank = (item) => state.content.rarities.findIndex((one) => one.id === item.rarity);
    const bag = [...character.bag].sort((a, b) => b.level - a.level || rarityRank(b) - rarityRank(a));
    // On an exploration what the character wears and the Rdzeń wait for its
    // end, as the exploration's report is made with them (requireAtHome on
    // the server).
    const away = buildLocked(character);
    // No one free for a new work: nothing takes a tap, and the hint says why.
    const idle = !anyFree(character);
    const lines = settingLines(character, idle, character.activity ? t(DOING[character.activity.kind] ?? 'jest na wyprawie') : '');
    const head = h('h2', { class: 'section-title', id: 'set-title', text: t('Oprawianie') });
    const card = (...children) => h('section', { class: 'card gather-card', 'aria-labelledby': 'set-title', 'data-guide': 'jewel-setting' }, head, children);
    // The hired companions who wear something (1.12.2026), with their items.
    const companions = jewelcrafting.companions ?? [];
    if (worn.length === 0 && bag.length === 0 && companions.length === 0) return card(h('p', { class: 'muted', text: idle ? lines.hint : t('Załóż przedmiot, żeby oprawić w nim kamień.') }));
    const gems = allGems.filter((gem) => !gem.hidden);
    const who = idle ? null : workerPicker(character);
    const itemArt = (each) => (each.core ? coreSlotArt() : (itemSprite(each) ?? icon('ring', { size: 24 })));
    const titleOf = (each) => (each.core ? each.name : itemTitle(each));
    const gemNow = (each) => (each.gem ? `${each.gem.name} +${percentText(each.gem.bonus)}` : t('bez kamienia'));
    const gemMeta = (each) =>
      `+${percentText(each.bonus)} · ${each.chest ? t('masz: {have}', { have: haveText(each.have, each.chest) }) : t('w plecaku: {count}', { count: formatNumber(each.have) })} · ${formatMinutes(each.minutes)}`;
    // A gem's mark on a slot: its picture in a ring of its colour, or a
    // dashed socket when the item has none.
    const gemMark = (gem) => {
      if (!gem) return h('span', { class: 'set-socket', 'aria-hidden': 'true' });
      const mark = h('span', { class: 'set-gem', title: gem.name, 'aria-hidden': 'true' }, mineralSprite(gem.id));
      if (gem.color) mark.style.setProperty('--gem', gem.color);
      return mark;
    };

    // The figure as the Postać tab draws it: the forest (or the bought
    // background) with the class's figure in the character's look, the
    // slots in two columns, and over each worn item its gem's mark.
    const slotButton = (slot) => {
      if (slot.locked) {
        if (!core) return h('span', { class: 'slot slot--core slot--locked', 'aria-hidden': 'true' }, coreSlotArt());
        return h(
          'button',
          {
            type: 'button',
            class: 'slot slot--core slot--open',
            'data-guide': `set-slot-${slot.id}`,
            disabled: away || idle,
            'aria-label': t('{slot}: {gem}', { slot: core.name, gem: gemNow(core) }),
            onClick: () => openSetting(core),
          },
          coreSlotArt(),
          gemMark(core.gem),
        );
      }
      const item = character.equipment[slot.id];
      if (!item) return h('span', { class: 'slot slot--empty', 'aria-hidden': 'true' }, icon(SLOT_ICONS[slot.id], { size: 24 }));
      return h(
        'button',
        {
          type: 'button',
          class: 'slot',
          'data-guide': `set-slot-${slot.id}`,
          disabled: away || idle,
          vars: { '--rarity': item.color },
          'aria-label': t('{slot}: {item}, {gem}', { slot: slot.name, item: itemTitle(item), gem: gemNow(item) }),
          onClick: () => openSetting(item),
        },
        itemSprite(item) ?? icon(SLOT_ICONS[slot.id], { size: 24 }),
        gemMark(item.gem),
      );
    };
    const column = (side) => h('div', { class: `slots slots--${side}` }, state.content.slots.filter((slot) => slot.column === side).map(slotButton));
    const layers = portraitLayers(characterLook(character), character.cosmetics);
    const frame = h('div', { class: `portrait${layers.length > 1 ? ' portrait--framed' : ''}` }, layers, column('left'), column('right'));
    const example = gems[0];
    const legend = h(
      'p',
      { class: 'set-legend muted' },
      example && h('span', {}, gemMark(example), t('oprawiony kamień')),
      h('span', {}, gemMark(null), t('bez kamienia')),
    );

    // The items the hired companions wear (the author, 1.12.2026: „Trzeba
    // też jakoś zrobić tak, by przedmioty założone przez towarzyszy też
    // mogły być oprawiane”), worn items too, so under the figure and over
    // „Z plecaka”: each companion with its face and name, and its items as
    // the figure's slots, each with its gem's mark or an empty socket, the
    // card under the mouse on a computer; a tap opens the same sheet. They
    // wait while the character explores, as what it wears does
    // (requireAtHome on the server), and dim with no one free.
    const companionSlot = (companion, item) =>
      itemTip(
        h(
          'button',
          {
            type: 'button',
            class: 'slot',
            disabled: away || idle,
            vars: { '--rarity': item.color },
            'aria-label': t('{slot}: {item}, {gem}', { slot: item.slotName, item: itemTitle(item), gem: gemNow(item) }),
            onClick: () => openSetting({ ...item, companion }),
          },
          itemSprite(item) ?? icon(SLOT_ICONS[item.slot], { size: 24 }),
          gemMark(item.gem),
        ),
        item,
      );
    const companionRow = (companion) => {
      const bust = companionBust(companion.classId, companion.appearance, companion.form);
      return h(
        'li',
        { class: 'set-companion' },
        bust && h('span', { class: 'set-companion-bust', 'aria-hidden': 'true' }, bust),
        h(
          'div',
          { class: 'set-companion-body' },
          h('p', { class: 'set-companion-name', text: companion.name }),
          h('div', { class: 'set-companion-slots', role: 'group', 'aria-label': companion.name }, companion.items.map((item) => companionSlot(companion, item))),
        ),
      );
    };
    const companionSection =
      companions.length > 0 &&
      h(
        'section',
        { class: 'set-companions', 'aria-labelledby': 'set-companions-title' },
        h('h3', { class: 'workshop-subtitle', id: 'set-companions-title', text: t('Towarzysze') }),
        h('ul', { class: 'set-companion-list' }, companions.map(companionRow)),
      );

    // „Z plecaka”: each item of the bag with its picture, name and level, and
    // its gem's mark or an empty socket as on the figure; a tap opens the
    // same sheet. A long bag shows SET_BAG_STEP of them, and as many more
    // with each „Pokaż kolejne”.
    const bagRow = (item) =>
      h(
        'button',
        { type: 'button', class: 'item-row set-bag-row', disabled: idle, onClick: () => openSetting(item) },
        itemSummary(item),
        h('span', { class: 'set-bag-gem' }, gemMark(item.gem), h('span', { class: 'visually-hidden', text: gemNow(item) })),
      );
    const bagList = h('ul', { class: 'item-list' });
    const more = h('button', { type: 'button', class: 'button button--world', text: t('Pokaż kolejne'), onClick: () => showBag(bagList.childElementCount + SET_BAG_STEP) });
    const showBag = (count) => {
      fill(bagList, bag.slice(0, count).map((item) => h('li', {}, bagRow(item))));
      more.hidden = count >= bag.length;
    };
    showBag(SET_BAG_STEP);
    const bagSection = h(
      'section',
      { class: 'set-bag', 'aria-labelledby': 'set-bag-title' },
      h('h3', { class: 'workshop-subtitle', id: 'set-bag-title', text: t('Z plecaka') }),
      // What the section is for (21.11.2026).
      lines.bag && h('p', { class: 'muted small set-bag-note', text: lines.bag }),
      bag.length === 0 ? h('p', { class: 'muted', text: t('W plecaku nie ma przedmiotów do oprawienia.') }) : [bagList, more],
    );

    // The sheet of one item: the item and its gem now, the gem to set and
    // the start, as the tab's form was before. A companion's item
    // (`item.companion`) is named by the companion and its slot, as it
    // has no id, and its line says who wears it.
    function openSetting(item) {
      setChoice.item = item.id;
      // The gem remembered, unless weaker than the one in the item; else the
      // first one the item can take that is in the bag, else the first it can take.
      const fits = (gem) => !(item.gem && (gem.id === item.gem.id || gem.bonus < item.gem.bonus));
      let gem =
        gems.find((candidate) => candidate.id === setChoice.gem && fits(candidate)) ??
        gems.find((candidate) => fits(candidate) && candidate.have > 0) ??
        gems.find(fits) ??
        gems.find((candidate) => candidate.id === setChoice.gem) ??
        gems[0];
      const stones = choiceList(t('Kamienie'), { unknown: (count) => countOf(count, 'nieznany kamień', 'nieznane kamienie', 'nieznanych kamieni') });
      const details = h('div', { class: 'stack' });
      // In the simplified mode, what the chosen gem would make of the Moc
      // (#287): the character's for what it wears and the Rdzeń, the item's
      // own for one in the bag, the companion's for its item; asked of the
      // server once, as the sheet opens (jewelSettingPower).
      let powers = null;
      const powerLine = () => {
        const after = powers?.gems[gem.id];
        if (after === undefined) return null;
        const words = { now: formatNumber(powers.now), after: formatNumber(after) };
        const female = item.companion?.appearance === 'female';
        const text =
          powers.who === 'companion'
            ? female
              ? t('Moc towarzyszki: {now} → {after}', words)
              : t('Moc towarzysza: {now} → {after}', words)
            : powers.who === 'item'
              ? t('Moc przedmiotu: {now} → {after}', words)
              : t('Moc postaci: {before} → {after}', { before: words.now, after: words.after });
        return h('p', { class: 'herb-estimate simple-set-power' }, h('span', { text }), ' ', powerChange(after - powers.now));
      };
      if (simpleMode()) {
        const query = item.core ? 'core=1' : item.companion ? `companionId=${encodeURIComponent(item.companion.id)}&slot=${encodeURIComponent(item.slot)}` : `itemId=${encodeURIComponent(item.id)}`;
        call('GET', `/api/professions/jewel/power?${query}`)
          .then((answer) => {
            powers = answer;
            if (details.isConnected) show();
          })
          .catch(() => {});
      }
      const remember = () => {
        setChoice.gem = gem.id;
        saveChoice(SET_CHOICE, setChoice);
      };
      function show() {
        stones.show(
          { art: mineralIcon(gem.id), name: gem.name, meta: gemMeta(gem) },
          gems.map((each) => ({ id: each.id, art: mineralIcon(each.id), name: each.name, meta: gemMeta(each), on: each.id === gem.id })),
          allGems.filter((each) => each.hidden).map((each) => ({ art: mineralIcon(each.id), level: each.level, hint: each.hint })),
          (id) => {
            gem = gems.find((each) => each.id === id);
            remember();
            show();
          },
        );
        const same = item.gem?.id === gem.id;
        // A gem weaker than the one in the item never takes its place.
        const weaker = !same && Boolean(item.gem) && gem.bonus < item.gem.bonus;
        const start = h('button', {
          type: 'button',
          class: 'button button--system',
          text: t('Oprawiaj'),
          disabled: same || weaker || gem.have === 0,
          onClick: async (event) => {
            const button = event.currentTarget;
            if (item.gem) {
              const sure = await confirmAction({
                title: t('Oprawić nowy kamień?'),
                text: t('{old} w przedmiocie {item} rozpadnie się, a jego miejsce zajmie {gem}.', { old: item.gem.name, item: titleOf(item), gem: gem.name }),
                confirmLabel: t('Oprawiaj'),
                danger: true,
              });
              if (!sure) return;
            }
            await withButton(button, async () => {
              remember();
              const target = item.companion ? { companionId: item.companion.id, slot: item.slot } : { itemId: item.id };
              await call('POST', '/api/professions/jewel', { set: true, ...target, gem: gem.id, ...who?.body() });
              closeSheet();
              window.scrollTo(0, 0);
            });
          },
        });
        fill(
          details,
          powerLine(),
          h('p', {
            class: 'herb-estimate',
            text: item.core
              ? t('Wszystkie liczby wchłoniętych Artefaktów wzrosną o {bonus}.', { bonus: percentText(gem.bonus) })
              : t('Wszystkie liczby przedmiotu wzrosną o {bonus}, każda co najmniej o 1.', { bonus: percentText(gem.bonus) }),
          }),
          h('p', { class: 'herb-estimate', text: inLine(t('Czas oprawiania: {time}. Zużyjesz: 1 × {gem}.', { time: formatMinutes(gem.minutes), gem: gem.name }), chestUse([{ name: gem.name, count: 1, have: gem.have, chest: gem.chest }])) }),
          item.gem && !same && !weaker && h('p', { class: 'herb-room herb-room--full', text: t('Nowy kamień zniszczy obecny: {gem}.', { gem: gemNow(item) }) }),
          same && h('p', { class: 'herb-room', text: item.core ? t('{gem} już tkwi w Rdzeniu.', { gem: gem.name }) : t('{gem} już tkwi w tym przedmiocie.', { gem: gem.name }) }),
          weaker &&
            h('p', {
              class: 'herb-room',
              text: item.core
                ? t('W Rdzeniu tkwi {gem}. Oprawisz w nim tylko mocniejszy kamień.', { gem: item.gem.name })
                : t('W tym przedmiocie tkwi {gem}. Oprawisz w nim tylko mocniejszy kamień.', { gem: item.gem.name }),
            }),
          !weaker && gem.have === 0 && h('p', { class: 'herb-room herb-room--full', text: t('Brakuje kamienia: {gem}. Wydobędziesz go w Górnictwie.', { gem: gem.name }) }),
          !weaker && gem.have === 0 && h('a', { class: 'button button--world', href: HASHES.mining, onClick: closeSheet, text: t('Do Górnictwa') }),
          start,
        );
      }
      show();
      openSheet(
        h('h2', { class: 'sheet-title', text: t('Oprawianie') }),
        h(
          'div',
          { class: 'set-chosen' },
          h('span', { class: 'set-chosen-art', vars: item.core ? {} : { '--rarity': item.color } }, itemArt(item)),
          h(
            'div',
            {},
            h('p', { class: 'item-title', vars: item.core ? {} : { '--rarity': item.color }, text: titleOf(item) }),
            h('p', { class: 'muted small', text: [item.slotName, item.companion && t('nosi {name}', { name: item.companion.name }), gemNow(item)].filter(Boolean).join(' · ') }),
          ),
        ),
        h('p', { class: 'duration-title', text: t('Kamień') }),
        stones.element,
        details,
      );
    }

    // A gem the Awatar set on the way waits for the character's return
    // (pendingGem, jewelcraft.js on the server), said under the hint.
    const waitingText = (each) => {
      const words = { gem: each.pendingGem.name, item: titleOf(each) };
      if (each.core) return t('Kamień ({gem}) czeka: trafi do Rdzenia, gdy postać wróci z wyprawy.', words);
      return t('Kamień ({gem}) czeka: trafi do przedmiotu {item}, gdy postać wróci z wyprawy.', words);
    };
    // Away or with no one free, the line in the hint's place says why the
    // figure is dim (settingLines).
    return card(
      who?.element,
      h('p', { class: 'herb-estimate set-hint', text: lines.hint }),
      worn.filter((each) => each.pendingGem).map((each) => h('p', { class: 'muted small', text: waitingText(each) })),
      h('div', { class: 'set-doll' }, h('div', { class: 'portrait-wrap' }, frame)),
      legend,
      companionSection,
      bagSection,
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
    const cancel = h('button', {
      type: 'button',
      class: 'button button--world',
      text: activity.set ? t('Przerwij oprawianie') : t('Przerwij wyrób'),
      onClick: async (event) => {
        const button = event.currentTarget;
        const done = activity.set ? 0 : Math.min(activity.count, Math.floor((activity.count * (serverNow() - activity.startedAt)) / (activity.endsAt - activity.startedAt)));
        const sure = await confirmAction({
          title: activity.set ? t('Przerwać oprawianie?') : t('Przerwać wyrób?'),
          text: activity.set
            ? t('Kamień wróci do plecaka.')
            : done > 0
              ? t('Gotowa biżuteria ({count}) zostanie, a kamienie i kruszec na resztę wrócą.', { count: formatNumber(done) })
              : t('Żadna sztuka nie jest jeszcze gotowa. Kamienie i kruszec wrócą.'),
          confirmLabel: t('Przerwij'),
          danger: true,
        });
        if (!sure) return;
        await withButton(button, async () => {
          const { report } = await cancelWork(avatar);
          if (report) openReport(report);
        });
      },
    });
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
