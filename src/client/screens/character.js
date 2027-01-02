// The character screen: a 3:4 portrait with five equipment slots on each side,
// an eye that hides the slots, and the bag with items that are not worn.
// The item card also upgrades the item on the camp's Kowadło, takes a bag
// item apart on the Stół rozbiórki and puts it up at the Targowisko.

import { coreSlotArt, herbSprite, itemSprite, keySprite, materialSprite, mineralSprite, pantrySprite, potionSprite, resourceArt, scrollArt } from '../art.js';
import { bonusList } from '../bonuses.js';
import { achievementsDot, checkAchievements, showAchievements } from '../achievements.js';
import { bindingNote, sureToBind } from '../binding.js';
import { keepCharacterOrder, orderedCharacters, orderTold, orderToTell } from '../character-order.js';
import { atHand, chestPieces, costUse, haveText, inChest, needAtHand, withChest } from '../chest-goods.js';
import { chestPut } from '../chest-put.js';
import { mealEaten } from '../hunt-supplies.js';
import { askMealSwap, mealSwapNote } from '../meal.js';
import { openCompanionFor } from '../companions.js';
import { previewNodes } from '../companion-preview.js';
import { characterLook, portraitLayers } from '../cosmetics.js';
import { MATERIALS_HINT, materialIcon, materialSheet, materialTitle, piecesPicker } from '../craft-table.js';
import { fill, h, icon } from '../dom.js';
import { keysGrid, keysHeld } from '../edge-keys.js';
import { fxAnvil } from '../game-fx.js';
import { anvilEffect } from '../game-fx-plan.js';
import { askGuildButton } from '../guild-requests.js';
import { countOf, formatCountdown, formatDecimal, formatHours, formatMinutes, formatNumber, formatPocket, formatPrecise, plural, saleGold, timeFormat } from '../format.js';
import { t } from '../i18n.js';
import { SLOT_ICONS, itemIcon } from '../icons.js';
import { desktopLayout } from '../layout-mode.js';
import { alwaysFollowBare, asCompared, BARE_LINES, companionCompared, compareBare, followBare, setCompareBare } from '../compare-bare.js';
import { bareSwitch, detailsFold, powerCard, powerChange, powerLine, raisedPower, simpleMode } from '../power.js';
import { playSound } from '../sound.js';
import { buildLocked, buildLockedText, call, costShortfall, isUnlocked, placeOpen, serverNow, state, unlockInfo, walletEntries } from '../state.js';
import { scrapperSheet } from '../scrapper.js';
import { slideInRow } from '../slide-row.js';
import { itemTip, setTipRenderer } from '../item-tip.js';
import { barFrame, markBar, markRoom, nameList, showMarked } from '../marking.js';
import { afterSheet, closeSheet, confirmAction, openSheet, pageHeading, systemLink, systemPanel, toast, wayRow, withButton } from '../ui.js';
import { bust } from './select.js';
import { bagListing } from '../market-sell.js';
import { wearersFrame } from './market.js';
import { transmutePart } from '../transmute.js';

// The words of these tables are written in Polish and shown in the page's
// language (t(), i18n.js).
const POSITION_NAMES = { front: 'przód', middle: 'środek', back: 'tył' };

// A text of the game's data in the page's language with its {name} filled in.
const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (whole, name) => (Object.hasOwn(vars, name) ? String(vars[name]) : whole));

// The Zaklinaczka's stars of an item at +10 (1180 B–1184 A), one ★ each,
// or '' for none.
const starsText = (item) => (item.stars > 0 ? '★'.repeat(item.stars) : '');

// An item's name with its upgrade, e.g. "Miecz Rysia +3", and its stars after
// it, "Miecz Rysia +10 ★★".
export const itemTitle = (item) => (item.upgrade > 0 ? `${item.name} +${item.upgrade}${item.stars > 0 ? ` ${starsText(item)}` : ''}` : item.name);

// The words of the stars (data/settlement.json `ascension.texts`), with
// their {name} filled in; '' where the game has no stars.
export const starWords = (key, vars = {}) => {
  const text = state.content?.ascension?.texts[key];
  return text ? filled(text, vars) : '';
};

// The stars after the name and the upgrade, in gold, on the lists and the
// card, read out as "Gwiazdki: 2 z 5".
const starsMark = (item) =>
  h('span', {
    class: 'item-stars',
    role: 'img',
    'aria-label': starWords('label', { stars: item.stars, max: state.content?.ascension?.max ?? item.stars }),
    text: starsText(item),
  });

// An item's name as itemTitle writes it, its stars in their own mark.
export const itemTitleParts = (item) => (item.upgrade > 0 && item.stars > 0 ? [`${item.name} +${item.upgrade} `, starsMark(item)] : itemTitle(item));

// The number in the corner of a slot: the upgrade level, and an item's
// stars beside it as one gold star and their count ("+10★2"), as the tile
// has no room for five.
export const upgradeBadge = (item) =>
  item.upgrade > 0 && h('span', { class: 'slot-level' }, `+${item.upgrade}`, item.stars > 0 && h('span', { class: 'slot-stars', text: `★${item.stars}` }));

// The gem set in a worn item (Jubilerstwo's Oprawianie), on its slot as in
// the Oprawianie tab: its picture in a ring of its colour, in the slot's top
// corner, as the +N of an upgrade keeps the bottom one (a player's remark
// the author passed on, 17.11.2026: „Czy oprawienie przedmiotu może być
// widoczne jak wejdę w postać przy przedmiocie?”). Only a gem set shows,
// no empty socket (1069 A).
export const slotGem = (gem) => {
  if (!gem) return null;
  const mark = h('span', { class: 'set-gem slot-gem', title: gem.name, 'aria-hidden': 'true' }, mineralSprite(gem.id));
  if (gem.color) mark.style.setProperty('--gem', gem.color);
  return mark;
};

// The star in the other bottom corner of a favourite's tile (favorites.js).
export const favoriteBadge = (item) => item.favorite && h('span', { class: 'slot-favorite', 'aria-hidden': 'true' }, icon('star', { size: 12 }));

// Whether an item would make the character stronger in place of what its
// slot holds, as the server counts it, every attribute by what it gives in
// a fight (equipVerdict in preview.js, 1713 A): a word for the lists of
// items and a line for the item's card.
const VERDICTS = {
  better: { text: 'lepiej', line: 'Lepiej: postać będzie silniejsza.' },
  worse: { text: 'gorzej', line: 'Gorzej: postać będzie słabsza.' },
  mixed: { text: 'coś za coś', line: 'Coś za coś: jedne wartości wzrosną, inne spadną.' },
  same: { text: 'bez zmian', line: 'Bez zmian: postać będzie tak samo silna.' },
};

// The stats the character's form counts as others (988, `countsAs` of its
// stats), each with the name of the one it counts as: { intellect: 'Siła' }
// for a Wielki Inkwizytor, none for most.
const countedStats = () => Object.fromEntries((state.character?.stats ?? []).filter((stat) => stat.countsAs).map((stat) => [stat.id, stat.countsAs.name]));

// The words after a line of an item's card whose stat the character's form
// counts as another (`propertiesAs`, from the server for the character's own
// items): „Intelekt: +70 (+81), u Ciebie jako Siła”.
const countedNote = (name) => name && h('span', { class: 'item-counted', text: `, ${t('u Ciebie jako {stat}', { stat: name })}` });

// The mark of a bag item: a green triangle up, a red one down, both for a
// trade-off (drawn in CSS, so that no font lacks them), with the word in a
// list and alone in the corner of a tile. None for an item that changes
// nothing or that the class cannot wear (verdict null).
export function verdictMark(verdict, { tile = false } = {}) {
  if (!verdict || verdict === 'same') return null;
  return tile
    ? h('span', { class: `slot-verdict verdict verdict--${verdict}`, 'aria-hidden': 'true' })
    : h('span', { class: `verdict verdict--${verdict}`, text: t(VERDICTS[verdict].text) });
}

// The character's companions a bag item is better for than what they wear
// in its slot, of those who can put it on now (the server's `betterFor`), as
// the bag's team names them: the tile of such an item has corners in the
// companions' colour (the author, 2.12.2026: „Zrób ramkę w plecaku wokół
// dostępnych przedmiotów dla towarzyszy”, then „krótkie rogi zamiast
// obwódki”, and 10.12.2026: „Niech różowe rogi pokazujące, że towarzysz
// może założyć przedmiot pokazuje się tylko wtedy, gdy ten przedmiot jest
// lepszy od założonego”). Who can put it on says the frame on its card.
// As "Bez ulepszeń i kamieni" has it (compare-bare.js).
const companionsBetter = (item) =>
  (item.wearers ?? [])
    .filter((id) => companionCompared(item, id) === 'better')
    .map((id) => (state.character.team ?? []).find((companion) => companion.id === id))
    .filter(Boolean);

// A bag tile's classes: the companions' corners on one better for one of
// them, in the bag, in "Zaznacz do sprzedaży" and in "Rozbierz kilka" (so
// none is sold or taken apart unseen).
const bagTileClass = (item, more = '') => `slot slot--bag${more}${companionsBetter(item).length > 0 ? ' slot--companion' : ''}`;

// A bag item's tile as the bag draws it (itemsGrid): its picture, the
// padlock with the level it waits for or its verdict's arrows, its upgrade,
// its star, the companions' corners and the words a screen reader says;
// also for another screen's list of the bag (the Skrzynia Konta,
// chest.js). `pick` (true or false) makes it a tile to mark, as in
// "Zaznacz do sprzedaży", pressed when true; `onClick` is its tap.
export function bagItemTile(item, { onClick, pick = null }) {
  const wait = waitLevel(item);
  const mark = () => !wait && verdictMark(asCompared(item).verdict, { tile: true });
  const label = () =>
    [
      itemTitle(item),
      item.rarityName,
      item.slotName,
      t('poziom {level}', { level: item.level }),
      wait?.words,
      mark() && t(VERDICTS[asCompared(item).verdict].text),
      item.favorite && t('ulubiony'),
      companionWords(item),
    ]
      .filter(Boolean)
      .join(', ');
  const button = h(
    'button',
    {
      type: 'button',
      class: bagTileClass(item, pick === null ? '' : ' salvage-pick'),
      vars: { '--rarity': item.color },
      'aria-pressed': pick === null ? null : String(pick),
      'aria-label': label(),
      onClick,
    },
    itemSprite(item) ?? icon(itemIcon(item), { size: 24 }),
    mark(),
    upgradeBadge(item),
    favoriteBadge(item),
    waitBadge(wait),
    pick !== null && h('span', { class: 'salvage-check', 'aria-hidden': 'true' }, icon('check', { size: 14 })),
  );
  // Its arrows and corners once "Bez ulepszeń i kamieni" is changed on a card over it.
  if (item.bare || item.companionBare)
    tileMarks.set(button, () => {
      button.querySelector('.slot-verdict')?.remove();
      const next = mark();
      if (next) button.children[0].after(next);
      button.classList.toggle('slot--companion', companionsBetter(item).length > 0);
      button.setAttribute('aria-label', label());
    });
  return itemTip(button, item);
}
const tileMarks = new WeakMap();
alwaysFollowBare(() => document.querySelectorAll('.slot--bag').forEach((tile) => tileMarks.get(tile)?.()));

// The words a screen reader says after a bag tile's own, for its corners:
// „Lepszy dla towarzyszy: Radosław, Milena”.
function companionWords(item) {
  const names = companionsBetter(item).map((companion) => companion.name);
  return names.length > 0 ? `${plural(names.length, 'Lepszy dla towarzysza:', 'Lepszy dla towarzyszy:', 'Lepszy dla towarzyszy:')} ${names.join(', ')}` : null;
}

// What a bag item would give each companion who can put it on now (a
// player's idea through the author, 11.12.2026: „w menu postaci klikając w
// ekwipunku na przedmiot była możliwość rozwinięcia pod spodem jakie staty
// daje to towarzyszom żeby nie musieć wchodzić w ekwipunek każdego z
// towarzyszy”): for each of them its verdict on the item (the server's
// `companionVerdicts`, as its own page has them) and, unfolded, what it
// wears in the item's slot and what putting the item on would change in its
// numbers (companionPreview, asked once, as its page asks it), with "Załóż"
// for it, a fold for each of them (mock-up 1653 A, accepted by the author
// on 11.12.2026 with the "Załóż towarzyszowi" button).
// None on a worn item, a report's copy or with no such companion.
function companionGains(item, { busy }) {
  if (item.id === undefined) return null;
  const team = (state.character.team ?? []).filter((companion) => item.wearers?.includes(companion.id));
  if (team.length === 0) return null;
  const who = (companion) =>
    h(
      'span',
      { class: 'companion-gain-who' },
      h('span', { class: 'companion-gain-name', text: companion.name }),
      // The level stays whole on a narrow phone („poz. 168”, not „poz.” over „168”).
      h('span', { class: 'companion-gain-class' }, `${companion.className} · `, h('span', { class: 'companion-gain-level', text: t('poz. {level}', { level: companion.level }) })),
    );
  const mark = (companion) => {
    const verdict = () => verdictMark(companionCompared(item, companion.id));
    const line = h('span', { class: 'companion-verdict' }, verdict());
    if (item.companionBare?.[companion.id])
      followBare(() => {
        if (line.isConnected === false) return false;
        fill(line, verdict());
        return true;
      });
    return line;
  };
  // The box of a companion's answer, and its asking, once.
  const gain = (companion) => {
    const box = h('div', { class: 'preview', 'aria-live': 'polite' }, h('p', { class: 'muted', text: t('Liczenie zmian…') }));
    const answerOf = (off) => call('GET', `/api/settlement/companion-preview?companionId=${encodeURIComponent(companion.id)}&itemId=${encodeURIComponent(item.id)}${off ? '&upgrades=off' : ''}`);
    let asked = false;
    const ask = async () => {
      if (asked) return;
      asked = true;
      try {
        const answer = await answerOf(false);
        const { worn, power } = answer;
        // In the simplified mode the item's Moc for the companion, its
        // numbers under "Szczegóły" (1690 A, for the companions as the
        // author asked on 12.12.2026).
        const drawn = (counted, off) =>
          power
            ? [
                powerCard(
                  { now: counted.power.now, item: counted.power.item, change: counted.power.after - counted.power.now, worn: counted.power.worn },
                  { who: companion.appearance === 'female' ? 'female' : 'male', name: companion.name, real: off ? { now: power.now, change: power.after - power.now } : null },
                ),
                detailsFold(t('Szczegóły: wszystkie liczby'), previewNodes(counted, { judged: false, bare: off }), { keep: `companion-gain ${companion.id} ${item.id}` }),
              ]
            : previewNodes(counted, { bare: off });
        // Where something was put into one of the two items, "Bez ulepszeń i
        // kamieni" over it all, as on the companion's own page: the line said
        // „lepiej” without the upgrades, and the card under it „Gorszy od
        // założonego” with them (the author, 1.01.2027: „dziwna sytuacja”).
        let without = null;
        const bare = () =>
          (without ??= answerOf(true).catch((error) => {
            without = null;
            throw error;
          }));
        const compared =
          worn && anyImproved(item, worn)
            ? bareSwitch((off) => (off ? bare().then((counted) => drawn(counted, true)) : drawn(answer, false)), { waiting: t('Liczenie zmian…') })
            : null;
        fill(
          box,
          worn
            ? h(
                'p',
                { class: 'compare-worn' },
                `${t('Nosi')}: `,
                h('span', { class: 'item-name', vars: { '--rarity': worn.color }, text: itemTitle(worn) }),
                wornMeta(worn),
              )
            : !power && h('p', { class: 'muted', text: t('W tym miejscu {name} nic teraz nie nosi.', { name: companion.name }) }),
          compared ? compared.nodes : drawn(answer, false),
        );
        compared?.start();
      } catch {
        asked = false;
        fill(box);
      }
    };
    const put = async (event) => {
      const button = event.currentTarget;
      if (!(await sureToBind(item))) return itemSheet(item, { equipped: false });
      return withButton(button, async () => {
        await call('POST', '/api/settlement/equip', { companionId: companion.id, itemId: item.id });
        closeSheet();
        toast(t('{name} nosi teraz: {item}.', { name: companion.name, item: item.name }));
      });
    };
    const actions = h(
      'div',
      { class: 'sheet-actions' },
      h('button', { type: 'button', class: 'button button--system', text: companion.appearance === 'female' ? t('Załóż towarzyszce') : t('Załóż towarzyszowi'), disabled: busy, onClick: put }),
    );
    return { box, ask, actions };
  };
  return h(
    'section',
    { class: 'companion-gains', 'aria-label': t('Co da towarzyszom') },
    h('p', { class: 'compare-title', text: t('Co da towarzyszom') }),
    h(
      'ul',
      { class: 'item-list' },
      team.map((companion) => {
        const { box, ask, actions } = gain(companion);
        return h(
          'li',
          {},
          h(
            'details',
            { class: 'wear-choice companion-gain-fold', onToggle: (event) => event.currentTarget.open && ask() },
            h('summary', {}, h('span', { class: 'item-row wear-choice-row' }, who(companion), mark(companion), h('span', { class: 'wear-choice-mark', 'aria-hidden': 'true' }))),
            h('div', { class: 'wear-choice-body' }, box, actions),
          ),
        );
      }),
    ),
  );
}

// A bag item the character cannot wear yet for a level (a player, through
// the author, 8.12.2026: „Dodaj jakieś oznaczenie że dany item już możesz
// założyć, bo dostaję pierdolca sprawdzając co chwilę ile jeszcze lvli”;
// the author: „raczej że nie możesz zrobię”, „za dużo by pokazywało tych co
// możesz”): the level it is worn from, with the words for it, for a lock
// and that number in its tile's free top right corner, gone once the
// character gets there. The tile then leaves out its verdict's arrows,
// which its card still shows: one above the level lock has none anyway
// (no fight would count it, characters.js), and a trade-off's two arrows
// and a three-digit level do not fit side by side on a 48 px tile.
// Its Tier's class level (equipBlock's 'class_level')
// or its own level above the level lock (levelLocked), the higher where
// both still stand, as its card counts them. Null for one worn now and for
// another class's, which no level opens.
function waitLevel(item) {
  const character = state.character;
  const ofClass = item.equipBlock === 'class_level' ? (item.classLevel ?? 0) : 0;
  const ofLock = (item.equipBlock === 'class_level' || item.equipBlock === 'item_level') && levelLocked(item, character) ? item.wearLevel : 0;
  if (ofLock > ofClass) return { level: ofLock, words: t('założysz od {level}. poziomu postaci albo klasy', { level: ofLock }) };
  return ofClass > 0 ? { level: ofClass, words: t('założysz od poziomu klasy {level}', { level: ofClass }) } : null;
}

export const waitBadge = (wait) => wait && h('span', { class: 'slot-wait', 'aria-hidden': 'true' }, icon('lock', { size: 10 }), String(wait.level));

// A report keeps copies of its finds; the same item in the bag has an id.
const sameItem = (a, b) =>
  a.name === b.name && a.level === b.level && a.rarityName === b.rarityName && a.properties.join('|') === b.properties.join('|');

// Where a report's copy of an item is now: in the bag or worn, or null.
export function ownedCopy(item) {
  const character = state.character;
  const inBag = character.bag.find((candidate) => sameItem(candidate, item));
  if (inBag) return { item: inBag, equipped: false };
  const worn = Object.values(character.equipment).find((candidate) => candidate && sameItem(candidate, item));
  return worn ? { item: worn, equipped: true } : null;
}

// A report's copy of an item that waits in the Przechowalnia of the
// Warsztat and the Szlifiernia (storage.js on the server), or null.
export const storedCopy = (item) => state.character.professions?.storage?.items.find((candidate) => sameItem(candidate, item)) ?? null;

// The mark of a find in a report's list, while it waits in the bag.
export function findMark(item) {
  const owned = ownedCopy(item);
  return owned && !owned.equipped ? verdictMark(asCompared(owned.item).verdict) : null;
}

// How full the bag is, or the Skrzynia Konta (chest.js), a bar beside its title; red once
// full.
export const bagMeter = (used, capacity) =>
  h(
    'div',
    { class: `bag-meter${used >= capacity ? ' bag-meter--full' : ''}`, role: 'img', 'aria-label': t('Zajęte miejsca: {used} z {capacity}', { used: formatNumber(used), capacity: formatNumber(capacity) }) },
    h('span', { class: 'bag-meter-fill', vars: { '--fill': `${Math.min(100, (used / Math.max(1, capacity)) * 100)}%` } }),
  );

// Which of the backpack's pockets shows: the items, the materials, the
// parts, the herbs, the potions, the minerals or the Spiżarnia. Remembered
// while the page is open.
let bagTab = 'items';

// The kind of goods in the Skrzynia Konta (chest-goods.js) of each pocket.
const POCKET_GOODS = { materials: 'material', parts: 'part', herbs: 'herb', potions: 'potion', minerals: 'mineral', pantry: 'pantry' };
// How the bag's items and materials are sorted (the author: "dodaj tez
// jakas opcje sortowania w plecaku"), each tab its own choice, kept on the
// device: in the order the game gives them (items the newest first,
// materials by rarity and name), the rarest first, the highest Tier first (a
// gracz, 25.12.2026, and the author: „Dodaj te opcje w rozne miejsca nie
// tylko plecak”), the highest level first, by the gear's slot, or the most
// pieces first. The items' choice is one for every list of the bag's items:
// the bag, the sale, the rozbiórka, the Wymiana, both sides of the Skrzynia
// Konta, the Komora Czasu, the Przechowalnia and „Sprzedaję”. Two lists have
// an order of their own to begin with, so a choice of their own: the bag in
// Oprawianie (`setting`, the highest level first) and the lists of the
// Zaklinaczka and the Kowal (`service`, what is worn first).
const ITEM_SORTS = [
  { id: 'order', label: 'Najnowsze' },
  { id: 'rarity', label: 'Rzadkość' },
  { id: 'tier', label: 'Ranga' },
  { id: 'level', label: 'Poziom' },
  { id: 'slot', label: 'Rodzaj' },
];
const BAG_SORTS = {
  items: ITEM_SORTS,
  setting: ITEM_SORTS,
  service: [{ id: 'order', label: 'Założone' }, { id: 'new', label: 'Najnowsze' }, ...ITEM_SORTS.slice(1)],
  materials: [
    { id: 'order', label: 'Kolejność' },
    { id: 'rarity', label: 'Rzadkość' },
    { id: 'count', label: 'Liczba' },
  ],
};
const BAG_SORT_KEY = 'insight-bag-sort';
let bagSorts = { items: 'order', setting: 'level', service: 'order', materials: 'order' };
try {
  bagSorts = { ...bagSorts, ...JSON.parse(localStorage.getItem(BAG_SORT_KEY) ?? '{}') };
} catch {
  // Without storage the bag keeps the game's order.
}
// How two of the character's items or materials compare in an order of a
// "Sortuj:" (the bag's, the Kowadło's in camp.js): the rarest first, the
// highest Tier first (by the class level it is worn from, which every Tier
// has its own of), the highest level first, by the gear's slot, the most
// pieces first, the highest upgrade first, or the newest first (ids grow
// with each item found); null for the game's own order.
export function itemOrder(sort) {
  const rarity = (entry) => state.content.rarities.findIndex((one) => one.id === entry.rarity);
  const slot = (item) => state.content.slots.findIndex((one) => one.id === item.slot);
  const by = {
    rarity: (a, b) => rarity(b) - rarity(a) || (b.level ?? 0) - (a.level ?? 0),
    tier: (a, b) => (b.classLevel ?? 1) - (a.classLevel ?? 1) || rarity(b) - rarity(a) || b.level - a.level,
    level: (a, b) => b.level - a.level || rarity(b) - rarity(a),
    slot: (a, b) => slot(a) - slot(b) || rarity(b) - rarity(a) || b.level - a.level,
    count: (a, b) => b.count - a.count || rarity(b) - rarity(a),
    upgrade: (a, b) => (b.upgrade ?? 0) - (a.upgrade ?? 0) || rarity(b) - rarity(a) || b.level - a.level,
    new: (a, b) => b.id - a.id,
  };
  return by[sort] ?? null;
}

export function sortBag(kind, list) {
  const sort = bagSorts[kind];
  if (!BAG_SORTS[kind].some((one) => one.id === sort) || sort === 'order') return list;
  return [...list].sort(itemOrder(sort));
}

// The items of a list sorted by Tier, each made by `tile`, every Tier's
// under its name, as neither a tile nor a row tells it. `tag`, what the
// name stands in: an `li` where the list is one.
export const byTiers = (sorted, tile, tag = 'li') =>
  sorted.flatMap((item, index) => [item.tier && item.tier !== sorted[index - 1]?.tier ? h(tag, { class: 'bag-tier', text: item.tier }) : null, tile(item)]).filter(Boolean);

// The tiles or the rows of a list of items in the order chosen (sortBag),
// the first `most` of them.
export const sortsByTier = (kind) => bagSorts[kind] === 'tier';
export function sortedTiles(kind, list, tile, { most = Infinity } = {}) {
  const sorted = sortBag(kind, list).slice(0, most);
  return sortsByTier(kind) ? byTiers(sorted, tile) : sorted.map(tile);
}

// "Sortuj:" over a list that is drawn anew in its place, where the page
// itself is not (a sheet, the Stół rozbiórki's picker): `draw` fills the
// list, once now and after each choice. None over a list of one.
export function sortPlace(kind, count, draw) {
  const place = h('div', { class: 'bag-sort-place' });
  const again = () => {
    fill(
      place,
      count > 1 &&
        bagSortRow(kind, () => {
          again();
          place.querySelector('.segmented-option[aria-pressed="true"]')?.focus({ preventScroll: true });
        }),
    );
    draw();
  };
  again();
  return place;
}

// "Sortuj:" with the game's own buttons over a list, one for each of
// `orders` ({ id, label }, the labels in the page's language), the one
// `chosen` pressed; `label` names the group for a screen reader and
// `onPick` takes the id tapped.
export function sortButtons({ orders, chosen, label, onPick }) {
  return h(
    'div',
    { class: 'bag-sort' },
    h('span', { class: 'bag-sort-label', text: t('Sortuj:') }),
    h(
      'div',
      { class: `segmented bag-sort-options bag-sort-options--${orders.length}`, role: 'group', 'aria-label': label },
      orders.map((one) => h('button', { type: 'button', class: 'segmented-option', 'aria-pressed': chosen === one.id, onClick: () => onPick(one.id) }, one.label)),
    ),
  );
}

// "Sortuj:" over a list of the bag's items or materials, the choice kept on
// the device and shared by every list of that kind (BAG_SORTS); `onChange`
// draws the list again.
export function bagSortRow(kind, onChange) {
  return sortButtons({
    orders: BAG_SORTS[kind].map((one) => ({ id: one.id, label: t(one.label) })),
    chosen: bagSorts[kind],
    label: t('Sortowanie plecaka'),
    onPick: (id) => {
      bagSorts = { ...bagSorts, [kind]: id };
      try {
        localStorage.setItem(BAG_SORT_KEY, JSON.stringify(bagSorts));
      } catch {
        // Kept while the page is open.
      }
      onChange();
    },
  });
}

// A material's name as a title, from the Stół rozbiórki's module (trade.js
// takes it from here).
export { materialTitle };

// The pieces a need of materials of a rarity takes, as the server picks
// them ({ key, materialId, label, count }): "1 × Futro rysia, 1 × Skóra węgorza".
export const piecesText = (takes) => takes.map((one) => `${formatNumber(one.count)} × ${materialTitle(one)}`).join(', ');

// Why the gear cannot change now: the character is on an exploration, whose
// report is made with what it wears (inventory.js). At a profession's work
// the gear is at hand (the author: "W trakcie wykonywania Profesji.. w sumie
// powinniśmy być w stanie zarządzać Ekwipunkiem?"), and the bag always.
const onExploration = (character) => buildLocked(character);
const busyText = (character) => buildLockedText(character, t('Ekwipunek zmienisz'));

// A potion's stacks in the bag: full ones, then the rest.
function stacksOf(entry, stack) {
  const stacks = Array.from({ length: Math.floor(entry.count / stack) }, () => stack);
  if (entry.count % stack > 0) stacks.push(entry.count % stack);
  return stacks;
}

// The herbs and the potions in the bag, each with its picture, its slot
// class, its address in the API (/api/herbs/…, /api/potions/…) and its kind
// of goods on the Targowisko (bagListing). Neither takes the bag's places:
// the herbs none since 29.11.2026 (the author: „zioła muszą przestać
// zajmować miejsce w plecaku”), the potions none since 15.12.2026 (#337).
// Each herb is one slot, the potions piles of herbStack pieces.
const STACKS = {
  herbs: { art: (id) => herbSprite(id) ?? icon('leaf', { size: 24 }), slot: 'slot--herb', api: 'herbs', key: 'herbId', discard: 'Wyrzucić zioła?', goods: 'herb' },
  potions: { art: (id) => potionSprite(id) ?? icon('flask', { size: 24 }), slot: 'slot--potion', api: 'potions', key: 'potionId', discard: 'Wyrzucić mikstury?', goods: 'potion' },
};

// The account's characters as round busts over the Postać tab, the one
// played marked, a dot on one whose report waits; a tap on another plays it
// at once (players on the chat, via the author, 7.11.2026: "miniaturki
// postaci w formie ikon", instead of three taps through the Ustawienia).
// Only with two characters or more.
// Over each bust the time left of what the character does now (the author,
// 8.11.2026: "nad ikonki zmiany postaci wrzucić jeszcze timer odmierzający
// czas ich głównej aktywności aktualnie wykonywanej", "niech to obejmuje i
// wyprawy i profesje", "Obóz niech pomija"): its exploration or its
// profession's work, and the work of its Awatar
// Systemu, counted down every second; with two at once the one that ends
// first, and "Gotowe" as soon as either has ended; nothing while neither
// runs. The camp's builds are not counted. The one played follows its own
// works as they change; the others, the list asked when the tab opened.
let switchTicks = [];
// Over each bust the time left of what the character does now, and under
// it "A" with the time left of its Awatar Systemu's work (the author,
// 16.11.2026: „niech nad postaciami wyświetla się też A (jak Awatar) i czas
// ukończenia pracy przez Awatara”); "Gotowe" in gold once one has ended.
// With two Awatary (1066) the work of the one that ends first.
const avatarWorkOf = (one) => {
  const works = (one.played ? [state.character.professions?.avatar?.activity, state.character.professions?.avatar?.second?.activity] : [one.avatarActivity, one.avatar2Activity]).filter(Boolean);
  return works.sort((a, b) => a.endsAt - b.endsAt)[0] ?? null;
};
function switchTimer(one) {
  const own = h('span', { class: 'char-switch-time', 'aria-hidden': 'true' });
  const avatarTime = h('span', {});
  const avatar = h('span', { class: 'char-switch-time char-switch-time--avatar', 'aria-hidden': 'true' }, h('b', { class: 'char-switch-avatar-mark', text: t('A') }), avatarTime);
  const show = (line, text, work, now) => {
    const left = work?.endsAt ? work.endsAt - now : null;
    text.textContent = left === null ? '' : left > 0 ? formatCountdown(left) : t('Gotowe');
    line.classList.toggle('char-switch-time--done', left !== null && left <= 0);
    return left !== null;
  };
  const update = (now) => {
    show(own, own, one.played ? state.character.activity : one.activity, now);
    avatar.classList.toggle('char-switch-time--idle', !show(avatar, avatarTime, avatarWorkOf(one), now));
  };
  update(serverNow());
  switchTicks.push(update);
  return [own, avatar];
}

// The busts in the order kept on this device (character-order.js), and
// each slides into another place among them as a chat's tab does (the
// author, 20.11.2026: „W karcie postaci daj możliwość tez przenoszenia jak
// na czacie zakładek tych kółek od zmiany postaci, żeby sobie ustawić jak
// komu wygodnie”; slide-row.js): held a moment, it lifts in a gold ring and
// follows the finger along the row; let go, the order stays, and `redraw`
// draws the screen with it (after a slide broken off, as it was). A short
// tap plays the character as before.
const BUSTS_SLIDE = { items: '.char-switch-item[data-character]', lifted: 'char-switch-item--lifted', sliding: 'char-switch--sliding', key: 'character', sideways: true };
function characterSwitch(list, switchCharacter, redraw) {
  switchTicks = [];
  if (!list || list.characters.length < 2 || !switchCharacter) return null;
  const busts = orderedCharacters(list.characters).map((one) =>
    h(
      'button',
      {
        type: 'button',
        class: 'char-switch-item',
        dataset: { character: String(one.id) },
        'aria-current': one.played ? 'true' : null,
        'aria-label': one.played ? t('{name} (grasz teraz)', { name: one.name }) : t('Graj postacią {name}', { name: one.name }),
        onClick: one.played ? null : (event) => withButton(event.currentTarget, () => switchCharacter(one.id)),
      },
      switchTimer(one),
      h('span', { class: 'char-switch-bust' }, bust(one)),
      one.activity?.finished && !one.played && h('span', { class: 'char-switch-dot', 'aria-hidden': 'true' }),
      h('span', { class: 'char-switch-name', text: one.name }),
    ),
  );
  const row = h(
    'nav',
    // The Awatar's line only when one of the busts has its Awatar at work.
    { class: `char-switch${list.characters.some((one) => avatarWorkOf(one)) ? ' char-switch--avatars' : ''}`, 'aria-label': t('Twoje postacie'), 'data-guide': 'char-switch' },
    busts,
  );
  const dropped = (order) => {
    keepCharacterOrder(order);
    redraw();
  };
  for (const one of busts) slideInRow(one, row, BUSTS_SLIDE, dropped, redraw);
  return orderToTell() ? [row, slideHint()] : row;
}

// How the busts move, told under them until one is moved or the × hides it.
function slideHint() {
  const hint = h(
    'p',
    { class: 'char-switch-hint' },
    h('span', { text: t('Przytrzymaj kółko i przesuń je, żeby zmienić kolejność postaci.') }),
    h(
      'button',
      {
        type: 'button',
        class: 'char-switch-hint-close',
        'aria-label': t('Ukryj podpowiedź'),
        onClick: () => {
          orderTold();
          hint.remove();
        },
      },
      icon('close', { size: 14 }),
    ),
  );
  return hint;
}

export function mountCharacter(container, { params = {}, switchCharacter } = {}) {
  // The account's characters for the busts at the top, asked once.
  let characters = null;
  // "Zaznacz do sprzedaży" (saleSection): the ids of the bag's items marked
  // for the scrapper while the bag is in that mode, null outside it.
  let selling = null;
  call('GET', '/api/characters')
    .then((list) => {
      characters = list;
      if (list.characters.length < 2) return;
      render();
      toBag();
    })
    .catch(() => {});

  // The Plecak's own address (#/postac/plecak, the shortcut in the top bar): the page is the
  // Postać all the same, with the bag in sight, which on a phone lies under the figure; once
  // more when the busts come over it, unless the player has moved the page meanwhile.
  let atBag = params.at && !desktopLayout() ? window.scrollY : null;
  if (params.at) history.replaceState(history.state, '', '#/postac');
  function toBag() {
    if (atBag === null || Math.abs(window.scrollY - atBag) > 2) return;
    const covered = Math.max(0, document.querySelector('.topbar')?.getBoundingClientRect().bottom ?? 0);
    window.scrollTo(0, window.scrollY + container.querySelector('.bag').getBoundingClientRect().top - covered - 8);
    atBag = window.scrollY;
  }

  function render() {
    // While a bust slides, the screen waits: drawn anew, it would take the
    // bust from under the finger. The drop draws it (characterSwitch).
    if (container.querySelector('.char-switch--sliding')) return;
    // The busts' row keeps how far it is scrolled sideways.
    const scrolled = container.querySelector('.char-switch')?.scrollLeft ?? 0;
    const character = state.character;
    const busy = onExploration(character);
    const busts = characterSwitch(characters, switchCharacter, render);
    fill(container,
      busts,
      pageHeading(character.name, `${character.evolution?.current ? t('{name} (z klasy: {base})', { name: character.className, base: character.baseClassName }) : character.className} · ${t(POSITION_NAMES[character.position])} · solo`, {
        tag: character.guildTag,
        nameColor: character.nameColor,
      }),
      // On a computer the figure and the bag side by side (styles.css); on
      // a phone these wrappers have no box of their own.
      h(
        'div',
        { class: 'character-columns' },
        h(
          'div',
          { class: 'character-figure' },
          // What works on the character now, over its figure (the author).
          bonusList(character),
          heroCard(character),
          // The achievements and their titles (1036.2), with the yellow dot
          // while a reward waits there to be claimed (achievements.js).
          h(
            'button',
            { type: 'button', class: 'button button--world button--small character-achievements', onClick: (event) => withButton(event.currentTarget, showAchievements) },
            icon('trophy', { size: 18 }),
            h('span', { text: t('Osiągnięcia') }),
            achievementsDot(),
          ),
          systemPanel(...characterMessage(character, busy)),
        ),
        bagSection(character.bag),
      ),
    );
    if (busts) busts.scrollLeft = scrolled;
  }

  // The figure's card (1877 A, 16.12.2026): the figure in a frame with gold
  // corners and the slots on both sides of it, so nothing covers it and no
  // eye is needed to see it; under it the four combat values.
  function heroCard(character) {
    const side = (column) =>
      h(
        'div',
        { class: 'slots slots--beside' },
        state.content.slots.filter((slot) => slot.column === column).map((slot) => slotButton(slot, character.equipment[slot.id])),
      );
    // The forest, or the background bought in the Sklep Systemu, and over it
    // the class's figure in the character's look; with a frame worn, both in
    // its window, under the frame (cosmetics.js).
    const portrait = h('div', { class: 'portrait portrait--hero' });
    const layers = portraitLayers(characterLook(character), character.cosmetics);
    portrait.classList.toggle('portrait--framed', layers.length > 1);
    portrait.append(...layers);
    return h(
      'section',
      { class: 'hero-card ornate', 'aria-label': t('Ekwipunek') },
      h('div', { class: 'hero-doll' }, side('left'), h('div', { class: 'hero-portrait' }, portrait), side('right')),
      heroValues(character),
    );
  }

  // The combat values of the Statystyki (stats.js) in one strip, a tap away
  // from them; none without them.
  function heroValues(character) {
    const combat = character.combat;
    if (!combat) return null;
    const values = [
      // A break may come after the dash of a long damage range.
      ['swords', t('Obrażenia'), combat.damage.replace('–', '–\u200b')],
      ['shield', t('Redukcja obrażeń'), `${combat.reduction}%`],
      ['spirit', t('Odporność na magię'), `${formatDecimal(combat.magicResist)}%`],
      ['heart', t('Maks. HP'), formatNumber(combat.maxHp)],
    ];
    return h(
      'a',
      { class: 'hero-values', href: '#/postac/statystyki' },
      values.map(([art, label, value]) =>
        h('span', { class: 'hero-value' }, icon(art, { size: 18 }), h('span', { class: 'hero-value-label', text: label }), h('span', { class: 'hero-value-number', text: value })),
      ),
    );
  }

  function slotButton(slot, item) {
    // The Rdzeń once open (screens/core.js): its slot leads to its tab, with
    // the gem set in it in the corner, as a worn item has its own (the
    // author, 10.12.2026: „Na karcie postaci nie pokazuje się teraz kamień
    // oprawiony w Rdzeń a powinien”).
    if (slot.locked && isUnlocked('core')) {
      const gem = state.character.core?.gem ?? null;
      return h(
        'a',
        {
          class: 'slot slot--core slot--open',
          href: '#/postac/rdzen',
          'data-guide': `slot-${slot.id}`,
          'aria-label': [t('{slot}: otwórz', { slot: slot.name }), gem?.name].filter(Boolean).join(', '),
        },
        coreSlotArt(),
        slotGem(gem),
      );
    }
    if (slot.locked) {
      const core = unlockInfo('core');
      return h(
        'button',
        {
          type: 'button',
          class: 'slot slot--core slot--locked',
          'data-guide': `slot-${slot.id}`,
          'aria-label': t('{slot}: zablokowany', { slot: slot.name }),
          onClick: () =>
            openSheet(
              h('h2', { class: 'sheet-title', text: slot.name }),
              // A part whose way to open is told in a whole sentence says
              // it in full (the Rdzeń: its first guardian of the Labirynt,
              // data/unlocks.json).
              systemPanel(core.locked ?? t('{name} odblokuje się {condition}.', { name: core.name, condition: core.condition })),
            ),
        },
        coreSlotArt(),
      );
    }
    if (!item) {
      return h(
        'button',
        { type: 'button', class: 'slot slot--empty', 'data-guide': `slot-${slot.id}`, 'aria-label': t('{slot}: pusty slot', { slot: slot.name }), onClick: () => slotSheet(slot) },
        icon(SLOT_ICONS[slot.id], { size: 24 }),
      );
    }
    return itemTip(
      h(
        'button',
        {
          type: 'button',
          class: 'slot',
          'data-guide': `slot-${slot.id}`,
          vars: { '--rarity': item.color },
          'aria-label': `${slot.name}: ${itemTitle(item)}, ${item.rarityName}${item.gem ? `, ${item.gem.name}` : ''}`,
          onClick: () => slotSheet(slot),
        },
        itemSprite(item) ?? icon(itemIcon(item), { size: 24 }),
        upgradeBadge(item),
        slotGem(item.gem),
      ),
      item,
    );
  }

  function bagSection(bag) {
    const capacity = state.character.bagCapacity;
    // Only items take its places: herbs none since 29.11.2026, potions none
    // since 15.12.2026 (#337).
    const used = state.character.bagUsed ?? bag.length;
    const { materials } = state.character.crafting;
    const count = h('span', {
      class: `section-count${used >= capacity ? ' section-count--full' : ''}`,
      text: `(${formatNumber(used)}/${formatNumber(capacity)})`,
    });
    if (selling) return saleSection(bag, count);
    const stacked = materials.reduce((sum, material) => sum + material.count, 0);
    // The parts for the Warsztat have their own pocket (the author: "Podzielić
    // na 3: Przedmioty, Materiały, Części").
    const parts = state.character.crafting.parts.filter((part) => part.count > 0);
    const partCount = parts.reduce((sum, part) => sum + part.count, 0);
    // The herbs have their own pocket after the parts (a player, 24.11.2026:
    // „rośliny na alchemie też powinny byc w innych zakładkach niż
    // przedmioty”) once Zielarstwo and Alchemia open, or while the character
    // has some; they take none of the bag's places (29.11.2026).
    const herbs = state.character.herbs ?? [];
    const herbCount = herbs.reduce((sum, herb) => sum + herb.count, 0);
    const showHerbs = herbCount > 0 || Boolean(state.character.professions?.gathering) || Boolean(state.character.professions?.brewing);
    // The potions have their own pocket after the herbs (#337, the author,
    // 15.12.2026: „rozdzielamy jednak mikstury od reszty przedmiotów i
    // dostają one osobną zakładkę”) once Alchemia opens, or while the
    // character has some; they take none of the bag's places either.
    const potions = state.character.potions ?? [];
    const potionCount = potions.reduce((sum, potion) => sum + potion.count, 0);
    const showPotions = potionCount > 0 || Boolean(state.character.professions?.brewing);
    // The gems and ores of Górnictwo have their own pocket once it opens, or
    // while the character has some.
    const minerals = state.character.minerals ?? [];
    const mineralCount = minerals.reduce((sum, mineral) => sum + mineral.count, 0);
    const showMinerals = mineralCount > 0 || Boolean(state.character.professions?.mining);
    // The Spiżarnia: the fish of Rybołówstwo (1057) and the crops of
    // Rolnictwo (1058), its own pocket once either opens, or while the
    // character has some.
    const pantry = state.character.pantry ?? [];
    const pantryCount = pantry.reduce((sum, good) => sum + good.count, 0);
    const showPantry = pantryCount > 0 || Boolean(state.character.professions?.fishing) || Boolean(state.character.professions?.farming) || Boolean(state.character.professions?.cooking);
    // The keys to the gates of the Skraj Wszechświata, once the first one has come.
    const keys = keysHeld();
    const grids = {
      items: () => [scrollsLine(), bag.length > 1 && sortRow('items'), itemsGrid(bag, herbs.length > 0 || potions.length > 0)],
      materials: () => [materials.length > 1 && sortRow('materials'), materialsGrid(sortBag('materials', materials))],
      parts: () => partsGrid(parts),
      herbs: () => herbsGrid(herbs),
      potions: () => potionsGrid(potions),
      minerals: () => mineralsGrid(minerals),
      pantry: () => pantryGrid(pantry),
      keys: keysGrid,
    };
    const hiddenTab = (bagTab === 'herbs' && !showHerbs) || (bagTab === 'potions' && !showPotions) || (bagTab === 'minerals' && !showMinerals) || (bagTab === 'pantry' && !showPantry) || (bagTab === 'keys' && keys.length === 0);
    const shown = hiddenTab ? 'items' : bagTab;
    // The pockets (1878 A, 16.12.2026): what the bag holds in one row, each
    // with its picture and how many, the chosen one named under them.
    const pockets = [
      ['items', t('Przedmioty'), h('img', { src: '/art/icons/space-backpack.png', alt: '', width: 32, height: 32, class: 'sprite sprite--item', draggable: 'false' }), used],
      ['materials', t('Materiały'), materialSprite('material:unique'), stacked],
      ['parts', t('Części'), materialIcon('scraps'), partCount],
      showHerbs && ['herbs', t('Zioła'), herbSprite(herbs[0]?.id ?? 'nettle'), herbCount],
      showPotions && ['potions', t('Mikstury'), potionSprite(potions[0]?.id ?? 'healing'), potionCount],
      showMinerals && ['minerals', t('Minerały'), mineralSprite(minerals[0]?.id ?? 'quartz'), mineralCount],
      showPantry && ['pantry', t('Spiżarnia'), pantrySprite(pantry[0]?.id ?? 'roach'), pantryCount],
      keys.length > 0 && ['keys', t('Klucze'), keySprite('pocket'), keys.length],
    ].filter(Boolean);
    const pocket = ([id, label, art, amount]) =>
      h(
        'button',
        {
          type: 'button',
          class: 'bag-pocket',
          'aria-pressed': shown === id,
          'aria-label': `${label}: ${formatNumber(amount)}`,
          onClick: () => {
            bagTab = id;
            render();
          },
        },
        h('span', { class: 'bag-pocket-art', 'aria-hidden': 'true' }, art),
        h('span', { class: 'bag-pocket-count' }, id === 'items' ? [`${formatNumber(amount)}/`, h('wbr'), formatNumber(capacity)] : formatPocket(amount)),
      );
    return h(
      'section',
      { class: 'bag bag--pack ornate', 'aria-labelledby': 'bag-title' },
      h('div', { class: 'bag-head bag-head--meter' }, h('h2', { class: 'section-title', id: 'bag-title' }, `${t('Plecak')} `, count), bagMeter(used, capacity)),
      bagActions(bag),
      h('div', { class: `bag-pockets${pockets.length > 7 ? ' bag-pockets--many' : ''}`, role: 'group', 'aria-label': t('Zawartość plecaka') }, pockets.map(pocket)),
      h('p', { class: 'bag-pocket-caption', text: pockets.find(([id]) => id === shown)?.[1] ?? '' }),
      POCKET_GOODS[shown] ? withChest([POCKET_GOODS[shown]], () => h('div', { class: 'bag-pocket-body' }, elsewhere(shown), grids[shown]())) : (grids[shown] ?? grids.items)(),
    );
  }

  // What of the pocket shown lies elsewhere: in the Skrzynia Konta, whose
  // goods the workshops count as at hand (chest-goods.js), and the materials
  // waiting on the Stół rozbiórki. Without it a pocket whose goods were used
  // up or ordered looked robbed, while the workshop still had them (a
  // player's report, 23.12.2026: „znikły mi z podglądu, a w warsztacie dalej
  // mam do przeróbki”).
  function elsewhere(id) {
    const chest = chestPieces(POCKET_GOODS[id]);
    const waiting = waitingPieces(id);
    const table = state.character.camp.buildings.find((building) => building.crafts);
    if (chest === 0 && waiting === 0) return null;
    return h(
      'div',
      { class: 'bag-elsewhere' },
      waiting > 0 && wayRow(table ? `#/oboz/${table.id}` : '#/oboz', t('W kolejce Stołu rozbiórki: {count} szt.', { count: formatNumber(waiting) })),
      chest > 0 && wayRow('#/oboz/skrzynia-konta', t('W Skrzyni Konta: {count} szt.', { count: formatNumber(chest) })),
    );
  }

  // The materials on the Stół rozbiórki, for their pocket alone.
  const waitingPieces = (id) => (id === 'materials' ? state.character.crafting.queue.filter((order) => order.kind === 'material').reduce((sum, order) => sum + order.count, 0) : 0);

  // An empty pocket: where its goods come from (`hint`), or only that it is
  // empty when the character has them elsewhere, as said right over it.
  const emptyPocket = (id, hint) => h('p', { class: 'muted', text: chestPieces(POCKET_GOODS[id]) + waitingPieces(id) > 0 ? t('Ta kieszeń plecaka jest pusta.') : hint });

  // The Kowadło's scrolls the character holds, over its items (632 A: they
  // are its own, bought in the Kuźnia or made in the Warsztat), each with
  // its picture; nothing without any.
  function scrollsLine() {
    const kinds = [
      ['ward-scroll', 'ochronne', state.character.scrolls ?? 0],
      ['steady-scroll', 'utrwalenia', state.character.steadyScrolls ?? 0],
      // The Zwój Niepamięci (989), used in the Statystyki.
      ['oblivion-scroll', 'niepamięci', state.character.oblivionScrolls ?? 0],
    ].filter(([, , count]) => count > 0);
    if (kinds.length === 0) return null;
    return h(
      'p',
      { class: 'bag-scrolls' },
      `${t('Zwoje:')} `,
      kinds.map(([id, name, count], index) => h('span', { class: 'bag-scroll' }, scrollArt(id, 20), `${t(name)} ${formatNumber(count)}${index < kinds.length - 1 ? ',' : ''}`)),
    );
  }

  // "Sortuj:" over a tab's grid (bagSortRow).
  const sortRow = (kind) => bagSortRow(kind, render);

  // Under the bag's title: the scrapper's sale by the handful, without going
  // to the camp (320 A), marking the items for him one by one ("Zaznacz do
  // sprzedaży", saleSection), and taking several items apart on the Stół
  // rozbiórki, once it stands.
  function bagActions(bag) {
    const sell = bag.some((item) => !(item.upgrade > 0) && !item.gem && !item.favorite);
    const pick = state.content.scrapperPick?.button && bag.some((item) => !item.favorite);
    const salvage = state.character.crafting.pace > 0 && bag.some((item) => item.salvage);
    // In the simplified mode, while an item the character may wear now
    // would raise its Moc (#287).
    const best = simpleMode() && !onExploration(state.character) && bag.some((item) => item.verdict === 'better' && !item.equipBlock);
    if (!sell && !pick && !salvage && !best) return null;
    return h(
      'div',
      { class: 'bag-actions' },
      best && h('button', { type: 'button', class: 'button button--system button--small', text: t('Załóż najlepsze'), onClick: (event) => withButton(event.currentTarget, bestSheet) }),
      sell && h('button', { type: 'button', class: 'button button--world button--small', text: t('Sprzedaj zbędne'), onClick: scrapperSheet }),
      pick &&
        h('button', {
          type: 'button',
          class: 'button button--world button--small',
          'data-guide': 'bag-pick',
          text: state.content.scrapperPick.button,
          onClick: () => {
            selling = new Set();
            render();
            showMarked(container.querySelector('.bag--sale'));
          },
        }),
      salvage && h('button', { type: 'button', class: 'button button--world button--small', text: t('Rozbierz kilka'), onClick: () => salvageManySheet() }),
    );
  }

  // "Zaznacz do sprzedaży" (a player's idea the author wants, 19.11.2026:
  // „możliwość zaznaczania ich w plecaku do sprzedaży wybranych a nie całych
  // rzadkości”): the bag shows its items alone, under its "Sortuj:", and a
  // tap marks one for the scrapper or takes its mark off, in the look of
  // "Rozbierz kilka" (a frame with a glow and a tick). A favourite stays dim
  // with its star, and a tap on it says why. The bar at the bottom of the
  // screen (marking.js) says how many are marked and which, and sells them for
  // the gold of their cards, with the Skup złomu's bonus, once the player
  // confirms; "Anuluj" leaves the mode, and so does the sale. The words of the
  // sale are the Skup złomu's (data/buildings.json: `pick`).
  function saleSection(bag, count) {
    const pick = state.content.scrapperPick;
    // The marks of items no longer in the bag (sold, worn or put away
    // meanwhile) go, and a favourite is never marked.
    const open = new Set(bag.filter((item) => !item.favorite).map((item) => item.id));
    for (const id of selling) if (!open.has(id)) selling.delete(id);
    const marked = () => bag.filter((item) => selling.has(item.id));
    const bar = markBar({
      names: () => marked().map(itemTitle),
      go: h('button', { type: 'button', class: 'button button--system', 'data-bag-sale': 'sell', onClick: (event) => sellMarked(event.currentTarget, marked()) }),
      goText: (count) => (count > 0 ? filled(pick.sell, { gold: formatNumber(marked().reduce((total, item) => total + item.price, 0)) }) : pick.sellNone),
      onCancel: leaveSale,
    });
    const tile = (item) => {
      const favorite = Boolean(item.favorite);
      const button = h(
        'button',
        {
          type: 'button',
          class: bagTileClass(item, ` salvage-pick${favorite ? ' salvage-pick--favorite' : ''}`),
          vars: { '--rarity': item.color },
          'aria-disabled': favorite ? 'true' : null,
          'aria-pressed': String(selling.has(item.id)),
          'aria-label': [
            itemTitle(item),
            item.rarityName,
            item.slotName,
            t('poziom {level}', { level: item.level }),
            favorite && t('ulubiony'),
            companionWords(item),
          ]
            .filter(Boolean)
            .join(', '),
          onClick: () => {
            if (favorite) {
              refuseFavorite('sell');
              return;
            }
            if (selling.has(item.id)) selling.delete(item.id);
            else selling.add(item.id);
            button.setAttribute('aria-pressed', String(selling.has(item.id)));
            bar.update();
          },
        },
        itemSprite(item) ?? icon(itemIcon(item), { size: 24 }),
        verdictMark(asCompared(item).verdict, { tile: true }),
        upgradeBadge(item),
        favoriteBadge(item),
        h('span', { class: 'salvage-check', 'aria-hidden': 'true' }, icon('check', { size: 14 })),
      );
      return h('li', {}, itemTip(button, item));
    };
    return markRoom(
      h(
        'section',
        { class: 'bag bag--sale bag--pack ornate', 'aria-labelledby': 'bag-title' },
        h('div', { class: 'bag-head' }, h('h2', { class: 'section-title', id: 'bag-title' }, `${t('Plecak')} `, count)),
        h('p', { class: 'bag-note', text: pick.hint }),
        bag.length > 1 && sortRow('items'),
        bag.length === 0 ? h('p', { class: 'muted', text: t('Plecak jest pusty. Łupy z wypraw trafiają tutaj.') }) : h('ul', { class: 'bag-grid salvage-grid' }, sortedTiles('items', bag, tile)),
        bag.some((item) => item.favorite) && h('p', { class: 'muted', text: pick.favorites }),
      ),
      bar.node,
    );
  }

  function leaveSale() {
    selling = null;
    render();
  }

  // The sale of the marked items, once the player confirms, in the game's
  // usual question: their names and the gold, and what goes with them, the
  // gold spent on upgrades and the gems that fall out (757 B). Turned down,
  // the marks stay; refused because an item is no longer in the bag (404;
  // on a 409 call() does it itself), the page asks for the character again
  // and the marks of items gone go with them.
  async function sellMarked(button, items) {
    if (items.length === 0) return;
    const pick = state.content.scrapperPick;
    const gold = items.reduce((total, item) => total + item.price, 0);
    const upgraded = items.filter((item) => item.upgrade > 0).length;
    const gems = items.filter((item) => item.gem).map((item) => item.gem.name);
    const sure = await confirmAction({
      title: pick.confirm.title,
      text: [
        filled(pick.confirm.text, { names: items.map(itemTitle).join(', '), gold: formatNumber(gold) }),
        upgraded > 0 && filled(state.character.oak?.refund ? pick.confirm.refunded : pick.confirm.upgraded, { count: formatNumber(upgraded) }),
        gems.length > 0 && filled(pick.confirm.gems, { gems: gems.join(', ') }),
      ]
        .filter(Boolean)
        .join(' '),
      confirmLabel: pick.confirm.yes,
    });
    if (!sure) return;
    await withButton(button, async () => {
      let sold;
      try {
        ({ sold } = await call('POST', '/api/items/sell', { ids: items.map((item) => item.id) }));
      } catch (error) {
        if (error.status === 404) call('GET', '/api/character').catch(() => {});
        throw error;
      }
      selling = null;
      playSound('coin');
      toast([filled(pick.done, { count: formatNumber(sold.count), gold: formatNumber(sold.gold) }), gemsBackText(sold.gems)].filter(Boolean).join(' '));
      render();
    });
  }

  // The parts for the Warsztat, a slot for each, outside the bag's room too.
  function partsGrid(parts) {
    if (parts.length === 0) return emptyPocket('parts', t('Nie masz jeszcze części. Stół rozbiórki robi je z materiałów i rozebranych przedmiotów.'));
    return [
      h('p', { class: 'bag-note', text: t('Części nie zajmują miejsca w plecaku.') }),
      h(
        'ul',
        { class: 'bag-grid' },
        parts.map((part) =>
          h(
            'li',
            {},
            h(
              'button',
              {
                type: 'button',
                class: 'slot slot--bag',
                vars: { '--rarity': part.color },
                'aria-label': t('{name}, {count} szt.', { name: part.name, count: formatNumber(part.count) }),
                onClick: () => partSheet(part),
              },
              materialIcon(part.id),
              h('span', { class: 'slot-level', text: formatNumber(part.count) }),
            ),
          ),
        ),
      ),
    ];
  }

  // The gems and ores of Górnictwo, a slot for each, outside the bag's room
  // too, framed in their rarity's colour.
  function mineralsGrid(minerals) {
    if (minerals.length === 0) return emptyPocket('minerals', t('Nie masz jeszcze kamieni ani kruszców. Wydobędziesz je w Górnictwie.'));
    return [
      h('p', { class: 'bag-note', text: t('Kamienie i kruszce nie zajmują miejsca w plecaku.') }),
      h(
        'ul',
        { class: 'bag-grid' },
        minerals.map((mineral) =>
          h(
            'li',
            {},
            h(
              'button',
              {
                type: 'button',
                class: 'slot slot--bag slot--mineral',
                vars: { '--rarity': mineral.color },
                'aria-label': t('{name}, {count} szt.', { name: mineral.name, count: formatNumber(mineral.count) }),
                onClick: () => mineralSheet(mineral),
              },
              mineralSprite(mineral.id) ?? icon('ore', { size: 24 }),
              h('span', { class: 'slot-level', text: formatNumber(mineral.count) }),
            ),
          ),
        ),
      ),
    ];
  }

  // A mineral's card: what it is, what a gem gives set in an item or which
  // jewellery an ore sets, and selling as many as chosen to the scrapper or
  // throwing them away, once the player confirms, as for herbs (533 A), on
  // a slider beside "−" and "+" (#330).
  function mineralSheet(mineral) {
    let count = 1;
    const price = (amount) => saleGold(mineral.price, amount);
    const sell = h('button', { type: 'button', class: 'button button--system' });
    const pieces = piecesPicker(mineral.count, t('Ile sztuk'), (next) => set(next));
    // Into the Skrzynia Konta, the pieces chosen (#376); the entry's own
    // `kind` is gem or ore, so the chest's is named.
    const toChest = chestPut({ kind: 'mineral', id: mineral.id, name: mineral.name }, () => count);
    function set(next) {
      count = Math.min(mineral.count, Math.max(1, next));
      pieces.show(count);
      sell.textContent = t('Sprzedaj za {gold} złota', { gold: formatNumber(price(count)) });
      toChest?.show(count);
    }
    set(count);
    const act = (path, done) => async (event) =>
      withButton(event.currentTarget, async () => {
        const result = await call('POST', `/api/minerals/${path}`, { mineralId: mineral.id, count });
        closeSheet();
        done?.(result);
      });
    sell.addEventListener('click', async (event) => {
      const button = event.currentTarget;
      const sure = await confirmAction({
        title: t('Sprzedać minerał?'),
        text: t('Złomiarz kupi: {name} ×{count} za {gold} złota.', { name: mineral.name, count: formatNumber(count), gold: formatNumber(price(count)) }),
        confirmLabel: t('Sprzedaj'),
      });
      if (!sure) return;
      await act('sell', ({ sold }) => {
        playSound('coin');
        toast(t('Złomiarz kupił {count} szt. za {gold} złota.', { count: formatNumber(sold.count), gold: formatNumber(sold.gold) }));
      })({ currentTarget: button });
    });
    const discard = async (event) => {
      const button = event.currentTarget;
      const sure = await confirmAction({
        title: t('Wyrzucić minerał?'),
        text: t('{name}: {count} szt. zniknie na zawsze.', { name: mineral.name, count: formatNumber(count) }),
        confirmLabel: t('Wyrzuć'),
        danger: true,
      });
      if (sure) await act('discard')({ currentTarget: button });
    };
    const art = mineralSprite(mineral.id);
    const title = h('h2', { class: 'item-title', vars: { '--rarity': mineral.color }, text: mineral.name });
    const kind = mineral.kind === 'gem' ? t('Kamień szlachetny · {rarity}', { rarity: mineral.rarityName }) : t('Kruszec');
    const meta = h('p', { class: 'item-meta', text: t('{kind} · {count} szt.', { kind, count: formatNumber(mineral.count) }) });
    const use =
      mineral.setOnly
        ? t('Oprawiony w przedmiot podnosi o {percent}% każdą jego wartość. Biżuterii z niego nie zrobisz.', { percent: formatNumber(Math.round(mineral.bonus * 100)) })
        : mineral.kind === 'gem'
        ? t('Daje biżuterii rzadkość: {rarity}. Oprawiony w przedmiot podnosi wszystkie jego liczby o {percent}%.', {
            rarity: mineral.rarityName,
            percent: formatNumber(Math.round(mineral.bonus * 100)),
          })
        : t('Idzie na oprawy biżuterii rzadkości: {rarities}.', { rarities: mineral.rarityNames.join(', ') });
    const jeweller = state.character.professions?.jewelcrafting;
    openSheet(
      h(
        'div',
        { class: 'item-details' },
        art ? h('div', { class: 'item-head' }, h('span', { class: 'item-art', vars: { '--rarity': mineral.color } }, art), h('div', {}, title, meta)) : [title, meta],
        h('p', { class: 'sheet-text', text: mineral.description }),
        h('p', { class: 'sheet-text', text: use }),
        h('p', { class: 'sheet-text', text: t('Złomiarz płaci {price} złota za sztukę.', { price: formatDecimal(mineral.price) }) }),
      ),
      pieces.node,
      jeweller && h('a', { class: 'button button--world', href: '#/profesje/jubilerstwo', onClick: closeSheet, text: t('Do Szlifierni') }),
      // The Targowisko's "Wystaw" from here (bagListing), the pieces chosen above to start with.
      bagListing({ kind: 'mineral', key: mineral.id, name: mineral.name, rarity: mineral.rarity, count: mineral.count, scrap: mineral.price }, () => count),
      toChest?.node,
      h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'button button--world', onClick: discard, text: t('Wyrzuć') }), sell),
      // The przemiana of this gem into the next one (913 B), under selling.
      transmutePart(mineral, { onDone: closeSheet }),
    );
  }

  // The Spiżarnia (1057): the fish of Rybołówstwo, the crops of Rolnictwo
  // and the dishes of Gotowanie, a slot for each, outside the bag's room
  // too, as the minerals. The dishes first, as they are eaten from here,
  // then the ingredients, each under its heading (a player, 24.11.2026:
  // „Fajnie jakby składniki na potrawy i same potrawy były w osobnych
  // kategoriach”, „często się mieszają”), each in the game's order; a group
  // with nothing in it is left out.
  function pantryGrid(pantry) {
    // The meal at work (cooking.js), with the time of explorations it still works for.
    const meal = state.character.meal;
    const mealNote = meal && h('p', { class: 'bag-note cook-bonus', text: t('Posiłek: {dish}, {bonus}. Jeszcze {time} wypraw.', { dish: meal.name, bonus: meal.bonus, time: formatMinutes(meal.left) }) });
    if (pantry.length === 0) return [mealNote, emptyPocket('pantry', t('Spiżarnia jest pusta. Ryby złowisz w Rybołówstwie, a plony zbierzesz w Rolnictwie.'))];
    const tile = (good) =>
      h(
        'li',
        {},
        h(
          'button',
          {
            type: 'button',
            class: 'slot slot--bag slot--pantry',
            'aria-label': t('{name}, {count} szt.', { name: good.name, count: formatNumber(good.count) }),
            onClick: () => pantrySheet(good),
          },
          pantrySprite(good.id) ?? icon('fish', { size: 24 }),
          h('span', { class: 'slot-level', text: formatNumber(good.count) }),
        ),
      );
    const groups = [
      [t('Potrawy'), pantry.filter((good) => good.group === 'dish')],
      [t('Składniki'), pantry.filter((good) => good.group !== 'dish')],
    ].filter(([, goods]) => goods.length > 0);
    return [
      mealNote,
      h('p', { class: 'bag-note', text: t('Spiżarnia nie zajmuje miejsca w plecaku.') }),
      groups.map(([title, goods]) => [h('h3', { class: 'bag-group-title', text: title }), h('ul', { class: 'bag-grid' }, goods.map(tile))]),
    ];
  }

  // A dish's meal on its card, and eating it now (hunts.js, eatDish; the
  // author, 20.11.2026: „Pozwól zjeść posiłek z pozycji plecaka może? To
  // ułatwi sprawę”): how many portions with −/+, as many as the Spiżarnia
  // has and the meal has room for (up to 6 of one dish since #335, those
  // past 3 lengthening the meal, the meal at work's own on top of its
  // portions, `adds`), and the meal they make, for how long. Another dish than
  // the meal at work's says on its card that the meal at work will end
  // (the author, 24.11.2026, after a player lost a meal's bonus: „za każdym
  // razem powinno mówić że poprzedni idzie out”) and asks first, as on the
  // Walka screen; on an exploration the server says to eat after it.
  function mealPart(good) {
    const current = state.character.meal ?? null;
    const swapping = Boolean(current) && current.id !== good.id;
    // A meal just eaten has room for no more: its card shows one more all the
    // same, and the server says why not.
    const makes = current?.id === good.id && current.adds.length > 0 ? current.adds : good.stacks;
    const room = Math.max(1, Math.min(good.count, current?.id === good.id ? current.adds.length : makes.length));
    let portions = 1;
    const text = h('p', { class: 'sheet-text cook-bonus' });
    const value = h('output', { class: 'potion-pick-value' });
    const less = h('button', { type: 'button', class: 'button button--world duration-step', 'aria-label': t('{name}: mniej', { name: t('Porcje') }), text: '−', onClick: () => set(portions - 1) });
    const more = h('button', { type: 'button', class: 'button button--world duration-step', 'aria-label': t('{name}: więcej', { name: t('Porcje') }), text: '+', onClick: () => set(portions + 1) });
    function set(next) {
      portions = Math.max(1, Math.min(room, next));
      const made = makes[Math.min(makes.length, portions) - 1];
      text.textContent = t('Posiłek: {dish}, {bonus}, przez {time} wypraw.', { dish: made.name, bonus: made.bonus, time: formatMinutes(made.minutes) });
      value.textContent = t('{count} z {all}', { count: portions, all: room });
      less.disabled = portions <= 1;
      more.disabled = portions >= room;
    }
    set(1);
    const eat = (event) =>
      withButton(event.currentTarget, async () => {
        if (swapping && !(await askMealSwap(current, good))) return;
        await call('POST', '/api/pantry/eat', { id: good.id, count: portions, replaces: current && { dish: current.id, portions: current.portions } });
        mealEaten(good.id, state.character);
        closeSheet();
        const now = state.character.meal;
        if (now) toast(t('Posiłek: {dish}, {bonus}. Jeszcze {time} wypraw.', { dish: now.name, bonus: now.bonus, time: formatMinutes(now.left) }));
      });
    return [
      text,
      swapping && h('p', { class: 'sheet-text meal-swap-note', text: mealSwapNote(current) }),
      h('div', { class: 'potion-pick', hidden: room < 2 }, h('span', { class: 'potion-pick-name', text: t('Porcje') }), less, value, more),
      h('button', { type: 'button', class: 'button button--system', onClick: eat, text: t('Zjedz') }),
      h('p', { class: 'sheet-text muted', text: t('Potrawę zjesz teraz albo przy wyruszaniu na wyprawę, w opcjach wyprawy.') }),
    ];
  }

  // A good of the Spiżarnia's card: what it is, and selling as many as
  // chosen to the innkeeper Zbylut or throwing them away, once the player
  // confirms, as for minerals, on the same slider (#330).
  function pantrySheet(good) {
    let count = 1;
    const price = (amount) => saleGold(good.price, amount);
    const sell = h('button', { type: 'button', class: 'button button--system' });
    const pieces = piecesPicker(good.count, t('Ile sztuk'), (next) => set(next));
    // Into the Skrzynia Konta, the pieces chosen (#376).
    const toChest = chestPut({ kind: 'pantry', id: good.id, name: good.name }, () => count);
    function set(next) {
      count = Math.min(good.count, Math.max(1, next));
      pieces.show(count);
      sell.textContent = t('Sprzedaj za {gold} złota', { gold: formatNumber(price(count)) });
      toChest?.show(count);
    }
    set(count);
    const act = (path, done) => async (event) =>
      withButton(event.currentTarget, async () => {
        const result = await call('POST', `/api/pantry/${path}`, { id: good.id, count });
        closeSheet();
        done?.(result);
      });
    sell.addEventListener('click', async (event) => {
      const button = event.currentTarget;
      const sure = await confirmAction({
        title: t('Sprzedać karczmarzowi?'),
        text: t('Zbylut kupi: {name} ×{count} za {gold} złota.', { name: good.name, count: formatNumber(count), gold: formatNumber(price(count)) }),
        confirmLabel: t('Sprzedaj'),
      });
      if (!sure) return;
      await act('sell', ({ sold }) => {
        playSound('coin');
        toast(t('Zbylut kupił {count} szt. za {gold} złota.', { count: formatNumber(sold.count), gold: formatNumber(sold.gold) }));
      })({ currentTarget: button });
    });
    const discard = async (event) => {
      const button = event.currentTarget;
      const sure = await confirmAction({
        title: t('Wyrzucić ze Spiżarni?'),
        text: t('{name}: {count} szt. zniknie na zawsze.', { name: good.name, count: formatNumber(count) }),
        confirmLabel: t('Wyrzuć'),
        danger: true,
      });
      if (sure) await act('discard')({ currentTarget: button });
    };
    const art = pantrySprite(good.id);
    // A fish leads to Rybołówstwo, a crop to Rolnictwo (1058), a dish to
    // Gotowanie (1059), and says what its meal does.
    const crop = good.group === 'crop';
    const dish = good.group === 'dish';
    const title = h('h2', { class: 'item-title', text: good.name });
    const meta = h('p', { class: 'item-meta', text: t('{kind} · {count} szt.', { kind: dish ? t('Potrawa') : crop ? t('Plon') : t('Ryba'), count: formatNumber(good.count) }) });
    const meal = dish && mealPart(good);
    openSheet(
      h(
        'div',
        { class: 'item-details' },
        art ? h('div', { class: 'item-head' }, h('span', { class: 'item-art' }, art), h('div', {}, title, meta)) : [title, meta],
        h('p', { class: 'sheet-text', text: good.description }),
        meal,
        h('p', {
          class: 'sheet-text',
          text: `${t('Karczmarz Zbylut płaci {price} złota za sztukę.', { price: formatDecimal(good.price) })}${isUnlocked('settlement') ? ` ${t('W Karczmie zapłaci więcej.')}` : ''}`,
        }),
      ),
      pieces.node,
      dish
        ? state.character.professions?.cooking && h('a', { class: 'button button--world', href: '#/profesje/gotowanie', onClick: closeSheet, text: t('Do Gotowania') })
        : crop
          ? state.character.professions?.farming && h('a', { class: 'button button--world', href: '#/profesje/rolnictwo', onClick: closeSheet, text: t('Do Rolnictwa') })
          : state.character.professions?.fishing && h('a', { class: 'button button--world', href: '#/profesje/rybolowstwo', onClick: closeSheet, text: t('Do Rybołówstwa') }),
      // The Targowisko's "Wystaw" from here (bagListing), the pieces chosen above to start with.
      bagListing({ kind: 'pantry', key: good.id, name: good.name, group: good.group, count: good.count, scrap: good.price }, () => count),
      toChest?.node,
      h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'button button--world', onClick: discard, text: t('Wyrzuć') }), sell),
    );
  }

  // The materials from beaten creatures, a slot for each stack, outside the bag's room.
  function materialsGrid(materials) {
    if (materials.length === 0) return emptyPocket('materials', t(MATERIALS_HINT));
    return [
      h('p', { class: 'bag-note', text: t('Materiały nie zajmują miejsca w plecaku.') }),
      h(
        'ul',
        { class: 'bag-grid' },
        materials.map((material) =>
          h(
            'li',
            {},
            h(
              'button',
              {
                type: 'button',
                class: 'slot slot--bag',
                vars: { '--rarity': material.color },
                'aria-label': `${materialTitle(material)}, ${material.rarityName}, ${formatNumber(material.count)}`,
                onClick: () => materialSheet(material),
              },
              materialIcon(material),
              h('span', { class: 'slot-level', text: formatNumber(material.count) }),
            ),
          ),
        ),
      ),
    ];
  }

  // The potions in piles of herbStack pieces (1000 since #337), a slot for
  // each, or the herbs, a slot for each herb, its card under a tap.
  const stackTiles = (kind, entries) =>
    entries.flatMap((entry) =>
      (kind === 'herbs' ? [entry.count] : stacksOf(entry, state.character.herbStack)).map((count) =>
        h(
          'li',
          {},
          h(
            'button',
            {
              type: 'button',
              class: `slot slot--bag ${STACKS[kind].slot}`,
              'aria-label': t('{name}, {count} szt.', { name: entry.name, count: formatNumber(count) }),
              onClick: () => stackSheet(kind, entry),
            },
            STACKS[kind].art(entry.id),
            h('span', { class: 'slot-level', text: formatNumber(count) }),
          ),
        ),
      ),
    );

  // The herbs, a slot for each (their own tab since 24.11.2026): like the
  // goods of the other tabs they take none of the bag's places (29.11.2026),
  // as the line over them says.
  function herbsGrid(herbs) {
    if (herbs.length === 0) return emptyPocket('herbs', t('Nie masz jeszcze ziół. Zbierzesz je w Zielarstwie.'));
    return [
      h('p', { class: 'bag-note', text: t('Zioła nie zajmują miejsca w plecaku.') }),
      h('ul', { class: 'bag-grid' }, stackTiles('herbs', herbs)),
    ];
  }

  // The potions, piles of up to herbStack pieces, a slot for each (their own
  // tab since 15.12.2026, #337): like the herbs they take none of the bag's
  // places, as the line over them says.
  function potionsGrid(potions) {
    if (potions.length === 0) return emptyPocket('potions', t('Nie masz jeszcze mikstur. Uwarzysz je w Alchemii.'));
    return [
      h('p', { class: 'bag-note', text: t('Mikstury nie zajmują miejsca w plecaku.') }),
      h('ul', { class: 'bag-grid' }, stackTiles('potions', potions)),
    ];
  }

  // The items; the herbs and the potions have their own tabs, so a bag with
  // those alone (`goods`) is not empty.
  function itemsGrid(bag, goods) {
    if (bag.length === 0) {
      return h('p', { class: 'muted', text: goods ? t('Nie masz przedmiotów. Łupy z wypraw trafiają tutaj.') : t('Plecak jest pusty. Łupy z wypraw trafiają tutaj.') });
    }
    return h(
      'ul',
      { class: 'bag-grid' },
      sortedTiles('items', bag, (item) => h('li', {}, bagItemTile(item, { onClick: () => itemSheet(item, { equipped: false }) }))),
    );
  }

  // A herb's or a potion's card: what it is, what the scrapper pays, and
  // selling or throwing away as many as chosen: one to start with (the
  // author: "niech domyślnie zaznaczona będzie jedna jednostka a nie
  // wszystkie"), "wszystkie" for the whole stack, on a slider beside "−"
  // and "+" (#330).
  function stackSheet(kind, entry) {
    const { art: artOf, api, key, discard: discardTitle } = STACKS[kind];
    const character = state.character;
    // On an exploration the HP is the report's: a healing potion waits.
    const exploring = character.activity?.kind === 'hunt' && entry.fight === 'heal';
    // A strengthening potion is drunk as many at once as chosen, each adding
    // its fights (brewing.js); a healing one, one at a time.
    const timed = entry.drink && !entry.fight;
    let count = 1;
    const price = (amount) => saleGold(entry.price, amount);
    const sell = h('button', { type: 'button', class: 'button button--system' });
    const drink =
      entry.drink &&
      entry.usable !== false &&
      h('button', {
        type: 'button',
        class: 'button button--system',
        disabled: exploring,
        onClick: (event) =>
          withButton(event.currentTarget, async () => {
            const { text } = await call('POST', '/api/potions/drink', { potionId: entry.id, ...(timed && { count }) });
            closeSheet();
            playSound('potion');
            toast(text);
          }),
      });
    const pieces = piecesPicker(entry.count, t('Ile sztuk'), (next) => set(next));
    // Into the Skrzynia Konta, the pieces chosen (#376).
    const toChest = chestPut({ kind: STACKS[kind].goods, id: entry.id, name: entry.name }, () => count);
    function set(next) {
      count = Math.min(entry.count, Math.max(1, next));
      pieces.show(count);
      sell.textContent = t('Sprzedaj za {gold} złota', { gold: formatNumber(price(count)) });
      if (drink) drink.textContent = timed && count > 1 ? t('{verb} {count} szt.', { verb: entry.verb, count: formatNumber(count) }) : entry.verb;
      toChest?.show(count);
    }
    set(count);
    const act = (path, done) => async (event) =>
      withButton(event.currentTarget, async () => {
        const result = await call('POST', `/api/${api}/${path}`, { [key]: entry.id, count });
        closeSheet();
        done?.(result);
      });
    sell.addEventListener('click', act('sell', ({ sold }) => {
      playSound('coin');
      toast(t('Złomiarz kupił {count} szt. za {gold} złota.', { count: formatNumber(sold.count), gold: formatNumber(sold.gold) }));
    }));
    const discard = async (event) => {
      const button = event.currentTarget;
      const sure = await confirmAction({
        title: t(discardTitle),
        text: t('{name}: {count} szt. zniknie na zawsze.', { name: entry.name, count: formatNumber(count) }),
        confirmLabel: t('Wyrzuć'),
        danger: true,
      });
      if (sure) await act('discard')({ currentTarget: button });
    };
    const art = artOf(entry.id);
    const title = h('h2', { class: 'item-title', text: entry.name });
    // Herbs and potions take none of the bag's places (29.11.2026, #337).
    const meta = h('p', { class: 'item-meta', text: t('{count} szt.', { count: formatNumber(entry.count) }) });
    openSheet(
      h(
        'div',
        { class: 'item-details' },
        art ? h('div', { class: 'item-head' }, h('span', { class: 'item-art' }, art), h('div', {}, title, meta)) : [title, meta],
        h('p', { class: 'sheet-text', text: entry.description }),
        h('p', { class: 'sheet-text', text: t('Złomiarz płaci {price} złota za sztukę.', { price: formatDecimal(entry.price) }) }),
      ),
      [
        // A healing potion or a potion for a time is drunk, or the oil put
        // on the blade, one at a time (potions.js); one above the
        // character's level whose recipe it does not know waits for either
        // (1272).
        entry.usable === false && h('p', { class: 'region-warning', text: t('Tej mikstury użyjesz od {level}. poziomu postaci albo gdy poznasz jej przepis w Alchemii.', { level: entry.level }) }),
        exploring && entry.usable !== false && h('p', { class: 'muted', text: t('Leczyć się można po powrocie z wyprawy.') }),
        drink,
        pieces.node,
        // The Targowisko's "Wystaw" from here (bagListing), the pieces chosen above to start with.
        bagListing({ kind: STACKS[kind].goods, key: entry.id, name: entry.name, count: entry.count, scrap: entry.price }, () => count),
        toChest?.node,
        h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'button button--world', onClick: discard, text: t('Wyrzuć') }), sell),
      ],
    );
  }

  render();
  toBag();
  // Whether achievements wait, asked anew as Postać opens unless an answer
  // told it within the last minute (achievements.js).
  checkAchievements(60000);
  return { update: render, tick: (now) => switchTicks.forEach((update) => update(now)) };
}

// A part's card: what it is and what the Warsztat makes of it, and as
// many pieces as chosen, one to start with as on every card of the bag's
// goods, for the Targowisko and the Skrzynia Konta (#376). From the bag and from
// the Stół rozbiórki (craft-table.js), which shows also those the character has
// none of: of them only what they are.
export function partSheet(part) {
  const art = materialSprite(part.id);
  const title = h('h2', { class: 'item-title', vars: { '--rarity': part.color }, text: part.name });
  const meta = h('p', { class: 'item-meta', text: t('{count} szt.', { count: formatNumber(part.count) }) });
  const workshop = state.character.professions?.workshop;
  let count = 1;
  const pieces = piecesPicker(part.count, t('Ile sztuk'), (next) => set(next));
  const toChest = part.count > 0 && chestPut({ kind: 'part', id: part.id, name: part.name }, () => count);
  function set(next) {
    count = Math.min(part.count, Math.max(1, next));
    pieces.show(count);
    if (toChest) toChest.show(count);
  }
  set(count);
  openSheet(
    h(
      'div',
      { class: 'item-details' },
      art ? h('div', { class: 'item-head' }, h('span', { class: 'item-art', vars: { '--rarity': part.color } }, art), h('div', {}, title, meta)) : [title, meta],
      part.description && h('p', { class: 'sheet-text', text: part.description }),
      h('p', { class: 'sheet-text', text: t('Z części Warsztat wykonuje przedmioty, a przy wymianie 10 części daje 1 część rzadszą.') }),
    ),
    workshop && h('a', { class: 'button button--world', href: '#/profesje/rzemieslnictwo', onClick: closeSheet, text: t('Do Warsztatu') }),
    // The pieces only where something takes them, over the two buttons
    // that take them.
    part.count > 0 && (toChest || state.character.market) && pieces.node,
    // The Targowisko's "Wystaw" from here (bagListing), the pieces chosen above to start with.
    part.count > 0 && bagListing({ kind: 'part', key: part.id, name: part.name, rarity: part.rarity, count: part.count }, () => count),
    toChest && toChest.node,
  );
}

// What the page says when a favourite item is refused, as the server does
// (src/server/favorites.js), by what was asked.
const FAVORITE_REFUSALS = {
  salvage: 'Ulubiony przedmiot: zdejmij gwiazdkę, żeby go rozebrać.',
  sell: 'Ulubiony przedmiot: zdejmij gwiazdkę, żeby go sprzedać.',
  discard: 'Ulubiony przedmiot: zdejmij gwiazdkę, żeby go wyrzucić.',
};
const refuseFavorite = (action) => toast(t(FAVORITE_REFUSALS[action]));

// The gem set in an item the character loses falls out and goes back to its
// minerals (the author's 757 B, 10.11.2026: „kamień wypada i wraca do
// Twoich minerałów”): the warning before, and the words after, for each gem
// the server gave back ({ id, name }).
const gemFallsText = (item) => item.gem && t('Kamień wypadnie i wróci do Twoich minerałów: {gem}.', { gem: item.gem.name });
const gemsBackText = (gems) => (gems ?? []).map((gem) => t('Kamień {gem} wypadł i wrócił do zapasu.', { gem: gem.name })).join(' ');

// The order of the bag's items for a slot: those that make the character
// stronger first, then the trade-offs, those that change nothing and the
// weaker; the rarer and higher first among them.
// In the simplified mode the most Moc first (1690 A). By the marks beside
// them, so without upgrades where these are (compare-bare.js).
const VERDICT_ORDER = ['better', 'mixed', 'same', 'worse'];
function bestFirst(items) {
  const rank = (item) => (VERDICT_ORDER.includes(asCompared(item).verdict) ? VERDICT_ORDER.indexOf(asCompared(item).verdict) : VERDICT_ORDER.length);
  const rarity = (item) => state.content.rarities.findIndex((one) => one.id === item.rarity);
  const gain = (item) => asCompared(item).power?.change ?? -Infinity;
  const simple = simpleMode();
  return [...items].sort((a, b) => (simple && gain(b) - gain(a)) || rank(a) - rank(b) || rarity(b) - rarity(a) || b.level - a.level);
}

// Why the character cannot wear a bag item yet, as "Załóż" refuses it
// (equipBlock in src/engine/items.js, sent with the bag).
function equipBlockText(item) {
  if (item.equipBlock === 'wrong_class') return t('Twoja klasa nie może go używać.');
  if (item.equipBlock === 'class_level') return t('Założysz go od poziomu klasy {level}.', { level: item.classLevel });
  if (item.equipBlock === 'item_level') return levelLockText(item);
  return t('Ten slot jest jeszcze zablokowany.');
}

// Whether an item's own level is still too high for the character to wear
// it (the level lock beside the Tier, 24.11.2026: equipBlock's
// 'item_level'): the level it is worn from (`wearLevel`, the item's view)
// is above the higher of the character's level and its class level. The
// words for it, on the item's card, the slot's list and the cards of the
// Targowisko, the Wymiana and the chests.
export const levelLocked = (item, character) => Boolean(item.wearLevel) && Math.max(character.level ?? 0, character.classLevel ?? 0) < item.wearLevel;
export const levelLockText = (item) => t('Założysz go od {level}. poziomu postaci albo klasy.', { level: item.wearLevel });

// Whether the character's gear takes an item's kind, as "Załóż" asks: its
// class's, or its form's own (988: a Nekromanta takes the Mag's kostury and
// no longer the Cień's sztylety; the author, 15.11.2026: „Nekromanta nie
// moze juz nosic tych przedmiotów sztyletowych”), by the kinds sent with the
// character (`gear`); by the class alone where they are not there.
export const classFits = (item, character) =>
  !item.classIds || (character.gear && item.family ? character.gear.includes(item.family) : item.classIds.includes(character.classId));

// Where items taken off went when a saved set of the Zbrojownia keeps them:
// back onto its racks, not into the bag (`racked` of the answer, inventory.js;
// #444, 17.12.2026: a player looked everywhere for such an item).
export const rackedText = (racked) =>
  racked.length === 1
    ? t('„{item}” należy do zapisanego zestawu, więc wisi teraz na stojaku w Zbrojowni, a nie w plecaku.', { item: racked[0].name })
    : t('Rzeczy z zapisanych zestawów wróciły na stojaki w Zbrojowni, a nie do plecaka: {items}.', { items: racked.map((one) => one.name).join(', ') });

// An equipment slot under a tap (the author, 10.11.2026: "Niech klikanie w
// slot ekwipunku wyświetla zakładkę z możliwymi do założenia z plecaka
// przedmiotami na to miejsce. Z porównywarką itp."): the item worn there on
// top, with its card ("Zdejmij", its star and the Kowadło; "Karta
// przedmiotu" opens the whole card, with what taking it off changes), then
// the bag's items for this place. Those the character can wear first, the
// strongest first, each unfolding its comparison with the one worn (as the
// Kwatery's "Załóż z plecaka" and the Targowisko) with "Załóż"; those it
// cannot wear yet greyed, with why: its class, the class level of its
// Tier, or its own level above the level lock, as "Załóż" refuses them
// (equipBlock in the engine). An item goes
// only to its own slot, in the place of the one there, as "Załóż" puts it
// on: the game has one ring, one talisman, the off hand as a slot of its
// own and no two-handed weapons. An empty slot opens the same, without an
// item worn.
function slotSheet(slot) {
  const character = state.character;
  const busy = onExploration(character);
  const worn = character.equipment[slot.id] ?? null;
  const fitting = character.bag.filter((item) => item.slot === slot.id);
  const wearable = bestFirst(fitting.filter((item) => !item.equipBlock));
  const later = bestFirst(fitting.filter((item) => item.equipBlock));
  const card = worn && itemCard(worn, { equipped: true, preview: false, reopen: () => reopenSlot(slot) });
  const put = (item) => async (event) => {
    const button = event.currentTarget;
    if (!(await sureToBind(item))) return slotSheet(slot);
    return withButton(button, async () => {
      const { racked } = await call('POST', `/api/items/${item.id}/equip`);
      closeSheet();
      if (racked) toast(rackedText(racked));
    });
  };
  // In the simplified mode each with its Moc in place of its numbers, and
  // unfolded the Moc's card over the comparison, which waits under
  // "Szczegóły" (1690 A).
  const simple = simpleMode();
  // "Bez ulepszeń i kamieni" over each where something was put into one of the
  // two, as on the item's own card (bareCompare; bareSwitch over its Moc).
  const compared = (item, follows = false) =>
    worn
      ? bareCompare((off) => compareTable(bareOf(item, off), bareOf(worn, off), off ? { title: bareTitle(t('Porównanie z założonym')) } : {}), anyImproved(item, worn), { follows })
      : h('p', { class: 'muted', text: t('W tym miejscu postać nic teraz nie nosi.') });
  const choice = (item) => {
    const unfolded = wearable.length === 1;
    const moc =
      simple && item.power && worn && anyImproved(item, worn)
        ? bareSwitch((off) => (off ? call('GET', `/api/items/${item.id}/preview?upgrades=off`).then(({ power }) => bareCard(item, power)) : simpleCard(item, false)))
        : null;
    if (unfolded) moc?.start();
    // Its line says what the box over any of them does.
    const row = h('span', { class: 'item-row wear-choice-row' });
    const drawRow = () => {
      const seen = asCompared(item);
      fill(row, itemSummary(item, { stats: true, power: simple ? seen.power : null }), verdictMark(seen.verdict), h('span', { class: 'wear-choice-mark', 'aria-hidden': 'true' }));
    };
    drawRow();
    if (item.bare)
      followBare(() => {
        if (row.isConnected === false) return false;
        drawRow();
        return true;
      });
    return h(
      'details',
      { class: 'wear-choice', open: unfolded, onToggle: (event) => event.currentTarget.open && moc?.start() },
      h('summary', {}, row),
      h(
        'div',
        { class: 'wear-choice-body' },
        simple && item.power
          ? [moc ? moc.nodes : simpleCard(item, false), detailsFold(t('Szczegóły: wszystkie liczby'), worn ? compared(item, true) : itemProperties(item))]
          : compared(item),
        h(
          'div',
          { class: 'sheet-actions' },
          h('button', { type: 'button', class: 'button button--world', text: t('Karta przedmiotu'), onClick: () => itemSheet(item, { equipped: false }) }),
          h('button', { type: 'button', class: 'button button--system', text: t('Załóż'), disabled: busy, onClick: put(item) }),
        ),
      ),
    );
  };
  const greyed = (item) =>
    h(
      'button',
      { type: 'button', class: 'item-row slot-later', onClick: () => itemSheet(item, { equipped: false }) },
      h('span', { class: 'slot-later-text' }, itemSummary(item, { stats: true }), h('span', { class: 'slot-later-why', text: equipBlockText(item) })),
      icon('chevron', { size: 18 }),
    );
  openSheet(
    h('h2', { class: 'sheet-title', text: slot.name }),
    card ? card.nodes : h('p', { class: 'sheet-text', text: t('Pusty slot.') }),
    h(
      'section',
      { class: 'slot-choices', 'aria-label': t('Z plecaka na to miejsce') },
      h('p', { class: 'compare-title', text: t('Z plecaka na to miejsce') }),
      fitting.length === 0
        ? h('p', { class: 'muted', text: t('W plecaku nie ma przedmiotu do tego slotu.') })
        : [
            wearable.length > 0 && h('ul', { class: 'item-list' }, wearable.map((item) => h('li', {}, choice(item)))),
            wearable.length > 0 && busy && h('p', { class: 'muted', text: busyText(character) }),
            later.length > 0 && [
              h('p', { class: 'muted slot-later-title', text: t('Jeszcze ich nie założysz:') }),
              h('ul', { class: 'item-list' }, later.map((item) => h('li', {}, greyed(item)))),
            ],
          ],
    ),
  );
}

// „Załóż najlepsze” in the simplified mode (#287; the author, 12.12.2026:
// „I pewnie wiele innych spraw, poszukaj ich”): what the server picks from
// the bag by the Moc (bestGear in the engine), each pick with what it
// replaces and its share of the rise, and the character's Moc before and
// after; „Załóż” puts it all on at once. When the bag or the worn items
// changed meanwhile, the sheet shows the picks anew.
async function bestSheet() {
  const plan = await call('GET', '/api/items/best');
  const { bag, equipment } = state.character;
  const picks = plan.picks.map((pick) => ({ ...pick, item: bag.find((one) => one.id === pick.id), off: pick.off === null ? null : equipment[pick.slot] }));
  if (picks.length === 0 || picks.some((pick) => !pick.item)) {
    toast(t('Nic w plecaku nie podniesie Mocy postaci.'));
    return;
  }
  const putOn = async () => {
    let racked;
    try {
      ({ racked } = await call('POST', '/api/items/best', { ids: picks.map((pick) => pick.id) }));
    } catch (error) {
      if (error.code !== 'picks_changed') throw error;
      toast(error.message);
      closeSheet();
      return bestSheet();
    }
    closeSheet();
    const done = t('Założono: {items}. Moc postaci: {power}.', { items: countOf(picks.length, 'przedmiot', 'przedmioty', 'przedmiotów'), power: formatNumber(plan.after) });
    toast(racked ? `${done} ${rackedText(racked)}` : done);
  };
  openSheet(
    h('h2', { class: 'sheet-title', text: t('Załóż najlepsze') }),
    h('p', { class: 'best-total' }, h('span', { text: t('Moc postaci: {before} → {after}', { before: formatNumber(plan.before), after: formatNumber(plan.after) }) }), ' ', powerChange(plan.after - plan.before)),
    h(
      'ul',
      { class: 'item-list best-picks' },
      picks.map((pick) =>
        h(
          'li',
          { class: 'best-pick' },
          h(
            'span',
            { class: 'best-pick-item' },
            itemSummary(pick.item),
            h('span', { class: 'muted best-pick-off', text: pick.off ? t('Zamiast: {name}', { name: pick.off.name }) : t('W tym miejscu postać nic teraz nie nosi.') }),
          ),
          powerChange(pick.change),
        ),
      ),
    ),
    h('p', {
      class: 'muted',
      text: picks.some((pick) => pick.off?.inSet)
        ? t('Zdjęte przedmioty trafią do plecaka, a te z zapisanych zestawów na stojaki w Zbrojowni.')
        : t('Zdjęte przedmioty trafią do plecaka.'),
    }),
    bindingNote(picks.map((pick) => pick.item)),
    h(
      'div',
      { class: 'sheet-actions' },
      h('button', { type: 'button', class: 'button button--world', text: t('Anuluj'), onClick: closeSheet }),
      h('button', { type: 'button', class: 'button button--system', text: t('Załóż'), onClick: (event) => withButton(event.currentTarget, putOn) }),
    ),
  );
}

// The slot's sheet again, as the character is now (after a star changed).
function reopenSlot(slot) {
  if (state.content.slots.some((one) => one.id === slot.id)) slotSheet(slot);
}

// The card of a character's item again, as it is now (after its star
// changed), or none when it is gone.
function reopenItem(id, chest = true) {
  const owned = ownedItem(id);
  if (owned) itemSheet(owned.item, { equipped: owned.equipped, chest });
  else closeSheet();
}

// The star of a favourite item in its card (the author, 10.11.2026: "Do
// tego opcja dodawania do ulubionych, by przypadkiem nie rozebrać czegoś na
// później"): a favourite is not taken apart on the Stół rozbiórki nor sold
// to the scrapper, by hand, by the handful or when the bag overflows
// (src/server/favorites.js). A small button with a gold star: the grey pill was
// easy to miss (a player through the author, 23.12.2026), but not as wide as
// „Ulepsz” (the author: „bardziej widoczne, tylko bez przesady”). `reopen` shows the card again after a change.
// The Skrzynia Konta's items have a star of their own (chest.js, 1.01.2027): `save` keeps it, and `note`
// says what it does there.
export function favoriteToggle(item, reopen, { save = (favorite) => call('POST', `/api/items/${item.id}/favorite`, { favorite }), note = bagStarNote() } = {}) {
  const on = Boolean(item.favorite);
  return h(
    'div',
    { class: 'favorite-row' },
    h(
      'button',
      {
        type: 'button',
        class: `button button--world button--small favorite-toggle${on ? ' favorite-toggle--on' : ''}`,
        'aria-label': on ? t('Ulubiony, usuń z ulubionych') : null,
        onClick: (event) =>
          withButton(event.currentTarget, async () => {
            await save(!on);
            reopen();
          }),
      },
      icon('star', { size: 20 }),
      h('span', { text: on ? t('Ulubiony') : t('Dodaj do ulubionych') }),
    ),
    on && h('p', { class: 'muted favorite-note', text: note }),
  );
}

// What the star does in the bag, and once the Skrzynia Konta opens to the character, there too.
const bagStarNote = () =>
  [
    t('Z gwiazdką nie trafi na Stół rozbiórki ani do złomiarza, także gdy plecak się przepełni.'),
    state.character.level >= (state.content.chestLevel ?? Infinity) && t('Zostanie też w plecaku, gdy użyjesz „Włóż wszystko” w Skrzyni Konta.'),
  ]
    .filter(Boolean)
    .join(' ');

// An item from the bag or the equipment: its properties, what wearing it
// changes (for an item the class can wear), the item beside the one worn in
// its slot, and the actions.
// `anvil`: the Kowadło part open, as after an upgrade.
// `chest: false` leaves out "Włóż do Skrzyni Konta"; a function in its
// place keeps it and gets the server's answer once the item is in (the
// Skrzynia Konta's own screen, chest.js, which shows the chest anew).
export function itemSheet(item, { equipped, anvil = false, chest = true }) {
  const card = itemCard(item, { equipped, anvil, chest, reopen: () => reopenItem(item.id, chest) });
  openSheet(...card.nodes);
  card.shown();
}

// The parts of an item's card, for its own sheet and for the top of its
// slot's (slotSheet): `nodes`, and `shown()` to call once they are on the
// screen. `preview: false` leaves out what wearing or taking it off
// changes, and "Karta przedmiotu" by "Zdejmij" opens the whole card with
// it; `reopen` shows the sheet again after its star changed.
function itemCard(item, { equipped, anvil = false, chest = true, preview: withPreview = true, reopen }) {
  const character = state.character;
  // On an exploration the bag stays at hand: only wearing and taking off
  // wait, and an item worn is changed at home or at a profession's work
  // (inventory.js).
  const busy = onExploration(character);
  const usable = classFits(item, character);
  // A later base of its kind waits for its class level (a Metin2-like tier),
  // an item from another player too (inventory.js); and one of a level too
  // high for the character's levels, for the level lock (levelLocked), no
  // fight would count, so it shows no changes of wearing it either.
  const early = usable && item.classLevel !== null && character.classLevel < item.classLevel;
  const high = usable && !equipped && levelLocked(item, character);
  const worn = equipped ? null : character.equipment[item.slot];
  const act = (path) => async (event) => {
    const button = event.currentTarget;
    if (path === 'equip' && !(await sureToBind(item))) return itemSheet(item, { equipped: false, anvil, chest });
    return withButton(button, async () => {
      const { racked } = await call('POST', `/api/items/${item.id}/${path}`);
      closeSheet();
      if (racked) toast(rackedText(racked));
    });
  };

  const discard = async (event) => {
    if (item.favorite) return refuseFavorite('discard');
    const button = event.currentTarget;
    const sure = await confirmAction({
      title: t('Wyrzucić przedmiot?'),
      text: [t('{item} zniknie na zawsze.', { item: itemTitle(item) }), gemFallsText(item)].filter(Boolean).join(' '),
      confirmLabel: t('Wyrzuć'),
      danger: true,
    });
    if (!sure) return;
    await withButton(button, async () => {
      const { discarded } = await call('POST', `/api/items/${item.id}/discard`);
      if (discarded?.gem) toast(gemsBackText([discarded.gem]));
    });
  };

  // The scrapper buys a bag item from its card, an upgraded one too; a
  // favourite once its star is off.
  const sell = async (event) => {
    if (item.favorite) return refuseFavorite('sell');
    const button = event.currentTarget;
    const sure = await confirmAction({
      title: t('Sprzedać przedmiot?'),
      text: [
        t('Złomiarz kupi: {item} za {gold} złota.', { item: itemTitle(item), gold: formatNumber(item.price) }),
        item.upgrade > 0 && (state.character.oak?.refund ? t('W tej cenie jest też całe złoto wydane na ulepszenia.') : t('W tej cenie jest też część złota wydanego na ulepszenia.')),
        gemFallsText(item),
      ]
        .filter(Boolean)
        .join(' '),
      confirmLabel: t('Sprzedaj'),
    });
    if (!sure) return;
    await withButton(button, async () => {
      const { sold } = await call('POST', `/api/items/${item.id}/sell`);
      closeSheet();
      toast([t('Sprzedano za {gold} złota.', { gold: formatNumber(sold.gold) }), gemsBackText(sold.gem && [sold.gem])].filter(Boolean).join(' '));
    });
  };

  // Into the Skrzynia Konta from the item's card (a player through the
  // author, 9.12.2026: „przydałby się przycisk włóż do skrzyni jak wejdziesz
  // w przedmiot”): an item in the bag, once the chest opens to the
  // character (its level, `chestLevel`), as its own "Włóż" (chest.js),
  // one bound to the account too (#453). From the Skrzynia Gildii its own
  // button instead (guild-chest.js: `text`, `onClick`), right under the item's
  // numbers, off with the reason under it (`why`) while the item stays out.
  const toChest =
    typeof chest === 'object'
      ? [h('button', { type: 'button', class: 'button button--world', text: chest.text, disabled: Boolean(chest.why), onClick: chest.onClick }), chest.why && h('p', { class: 'muted', text: chest.why })]
      : chest &&
        !equipped &&
        inBag(item) &&
        character.level >= (state.content.chestLevel ?? Infinity) &&
        h('button', {
          type: 'button',
          class: 'button button--world',
          text: t('Włóż do Skrzyni Konta'),
          onClick: (event) =>
            withButton(event.currentTarget, async () => {
              const answer = await call('POST', '/api/chest/put', { itemId: item.id });
              closeSheet();
              toast(t('{name}: w Skrzyni Konta.', { name: itemTitle(item) }));
              if (typeof chest === 'function') chest(answer);
            }),
        });

  const preview = withPreview && usable && !high && h('div', { class: 'preview', 'aria-live': 'polite' }, h('p', { class: 'muted', text: t('Liczenie zmian…') }));
  // The simplified mode's card (1690 A): the item's Moc, at once from the
  // bag's numbers; every other number under "Szczegóły", asked for only
  // once it is unfolded.
  const simple = simpleMode() && usable && !high && item.power ? simpleCard(item, equipped) : null;
  // In the simplified mode an item with no Moc for the character (another
  // class's, one of a level above its own) is as short: its head, why the
  // character cannot wear it, and its numbers under "Szczegóły" too (the
  // author, 12.12.2026: „tryb uproszczony miałem włączony a jeden z
  // przedmiotów dalej normalnie się pokazywał a nie w uproszczeniu”).
  const short = simpleMode();
  let unfolded = !short;
  // The comparison with the item worn in its slot, and over it and the
  // preview "Bez ulepszeń i kamieni" (compareBare) where something was put
  // into one of the two (anyImproved); in the simplified mode over the Moc's
  // card, which the numbers under "Szczegóły" follow (bareSwitch).
  const fitted = usable && worn ? compareTable(item, worn) : null;
  let table = fitted;
  const improved = Boolean(fitted) && item.id !== undefined && anyImproved(item, worn);
  const moc =
    simple && improved
      ? bareSwitch((off) => (off ? answerOf(pathOf(true)).then(({ power }) => bareCard(item, power)) : simpleCard(item, equipped)), { onChange: () => show() })
      : null;
  const bare = improved
    ? (moc?.box ??
      h('input', {
        type: 'checkbox',
        class: 'avoid-rare-box',
        id: `compare-bare-${item.id}`,
        checked: compareBare(),
        onChange: () => {
          setCompareBare(bare.checked);
          show();
        },
      }))
    : null;
  const swap = (next) => {
    next.hidden = false;
    if (next !== table) table.replaceWith(next);
    table = next;
  };
  // The preview and the comparison as the box says: the server's answer
  // for each state of it asked for once, and of answers that cross, the
  // last one asked for shown. Ticked, the comparison waits for its numbers.
  const answers = {};
  const pathOf = (off) => `/api/items/${item.id}/preview${off ? '?upgrades=off' : ''}`;
  function answerOf(path) {
    answers[path] ??= call('GET', path).catch((error) => {
      delete answers[path];
      throw error;
    });
    return answers[path];
  }
  let asked = 0;
  const show = async () => {
    if (!unfolded) return;
    const off = improved && compareBare();
    const ask = ++asked;
    if (off) table.hidden = true;
    else if (table) swap(fitted);
    if (!preview && !off) return;
    const path = pathOf(off);
    if (preview && !answers[path]) fill(preview, h('p', { class: 'muted', text: t('Liczenie zmian…') }));
    try {
      const answer = await answerOf(path);
      if (ask !== asked) return;
      if (preview) fillPreview(preview, answer, equipped, off ? item : null);
      if (off) swap(compareTable({ ...item, lines: answer.lines.item }, { ...worn, lines: answer.lines.worn }, { title: bareTitle(t('Porównanie z założonym')) }));
    } catch {
      if (ask !== asked) return;
      if (preview) fill(preview);
      if (off) {
        bare.checked = false;
        swap(fitted);
      }
    }
  };
  // Why the character cannot wear the item (yet): at once under its head and
  // Moc in the simplified mode, at the bottom of its card otherwise.
  const why = [
    !usable && h('p', { class: 'region-warning', text: t('Twoja klasa nie może używać tego przedmiotu. Sprzedasz go złomiarzowi.') }),
    early && h('p', { class: 'region-warning', text: t('Ten przedmiot założysz od poziomu klasy {level}.', { level: item.classLevel }) }),
    high && h('p', { class: 'region-warning', text: t('Ten przedmiot założysz od {level}. poziomu postaci albo klasy.', { level: item.wearLevel }) }),
  ];
  const all = [bare && !moc && h('label', { class: 'avoid-rare', for: bare.id }, bare, h('span', { text: t('Bez ulepszeń i kamieni') })), preview, table];
  return {
    nodes: [
      short ? simpleHead(item) : itemDetails(item),
      moc ? moc.nodes : simple,
      short && why,
      // A report's copy of an item has no id: no star for it.
      item.id !== undefined && favoriteToggle(item, reopen),
      // Opened from the Skrzynia Gildii: what the player came there for.
      typeof chest === 'object' && toChest,
      // A bag item's frame of who of the companions can wear it, as on the
      // Targowisko's card (the author, 2.12.2026: the bag's mark on the
      // items for the companions, and the same colour wherever the game
      // says a companion can wear one): under its numbers, over the
      // comparisons. None on a worn item or a report's copy (no `wearFrom`).
      // Each name of those who can wear it now opens the companion's page
      // at the item's slot, the item unfolded there (openCompanionFor).
      !equipped &&
        wearersFrame(state.character.team ?? [], item.wearers, item.wearFrom, {
          open: item.id === undefined ? null : (event, companion) => openCompanionFor(event, companion.id, item),
        }),
      short
        ? detailsFold(t('Szczegóły: wszystkie liczby'), [itemProperties(item), all], {
            onOpen: () => {
              unfolded = true;
              show();
            },
          })
        : all,
      // Under the character's own changes, what it would give each companion
      // who can put it on now (companionGains).
      !equipped && companionGains(item, { busy }),
      anvilSection(item, busy && equipped, anvil),
      enchanterLink(item),
      !equipped && salvageSection(item, false),
      busy && h('p', { class: 'muted', text: busyText(state.character) }),
      !short && why,
      !equipped &&
        item.price !== undefined &&
        h('button', { type: 'button', class: 'button button--world', onClick: sell, text: t('Sprzedaj za {gold} złota', { gold: formatNumber(item.price) }) }),
      // Put up at the Targowisko, as its own "Wystaw" takes the bag's items
      // (bagListing in market.js; a player's proposal, 27.11.2026): only an
      // item in the bag, not one worn or a report's copy, nor one bound to
      // the account (#418, #453).
      !equipped && inBag(item) && !item.bound && bagListing({ kind: 'item', item, itemId: item.id, name: itemTitle(item), count: 1, scrap: item.price }),
      typeof chest !== 'object' && toChest,
      // An item of a saved set comes off onto the Zbrojownia's rack, not
      // into the bag (#444): so it says before „Zdejmij”, and an item that
      // would take its place says it of the one worn.
      equipped && item.inSet && h('p', { class: 'muted', text: t('Należy do zapisanego zestawu: po zdjęciu wróci na stojak w Zbrojowni, a nie do plecaka.') }),
      !equipped &&
        usable &&
        !early &&
        !high &&
        worn?.inSet &&
        h('p', { class: 'muted', text: t('„{item}” należy do zapisanego zestawu: po zamianie wróci na stojak w Zbrojowni, a nie do plecaka.', { item: worn.name }) }),
      h(
        'div',
        { class: 'sheet-actions' },
        equipped
          ? [
              !withPreview && h('button', { type: 'button', class: 'button button--world', text: t('Karta przedmiotu'), onClick: () => itemSheet(item, { equipped: true }) }),
              h('button', { type: 'button', class: 'button button--world', disabled: busy, onClick: act('unequip'), text: t('Zdejmij') }),
            ]
          : [
              h('button', { type: 'button', class: 'button button--world', onClick: discard, text: t('Wyrzuć') }),
              h('button', { type: 'button', class: 'button button--system', disabled: busy || !usable || early || high, onClick: act('equip'), text: t('Załóż') }),
            ],
      ),
    ],
    shown: () => {
      moc?.start();
      show();
    },
  };
}

// After the name of the item worn now, wherever another is held against it:
// its rarity, its level and its Tier (a player's wish, 26.12.2026: a
// companion dressed from the bag, without a look into its Kwatera first).
const wornMeta = (worn) => ` · ${[worn.rarityName, t('poz. {level}', { level: worn.level }), worn.tier].filter(Boolean).join(' · ')}`;

// The item beside the one worn in its slot, number by number: the damage of
// a weapon, the armor and each stat, and by how much the item has more or
// less of it (for damage, of its average). Also for an item of the
// Targowisko (market.js) and, with its own words, for what a companion
// wears (companions.js). `title`: a text, or nodes (bareTitle). `counted`:
// the stats counted as others, named under their rows (countedStats, the
// character's; none for a companion's gear).
export function compareTable(item, worn, { title = t('Porównanie z założonym'), wornLabel = t('Założony'), counted = countedStats() } = {}) {
  const ids = [...new Set([...item.lines, ...worn.lines].map((line) => line.id))];
  const lineOf = (of, id) => of.lines.find((line) => line.id === id);
  return h(
    'div',
    { class: 'compare' },
    h('p', { class: 'compare-title' }, title),
    h(
      'p',
      { class: 'compare-worn' },
      `${wornLabel}: `,
      h('span', { class: 'item-name', vars: { '--rarity': worn.color }, text: itemTitle(worn) }),
      wornMeta(worn),
    ),
    h(
      'table',
      { class: 'compare-table' },
      h(
        'thead',
        {},
        h('tr', {}, h('th', { scope: 'col' }, h('span', { class: 'visually-hidden', text: t('Wartość') })), [t('Ten'), wornLabel, t('Różnica')].map((text) => h('th', { scope: 'col', text }))),
      ),
      h(
        'tbody',
        {},
        ids.map((id) => {
          const mine = lineOf(item, id);
          const theirs = lineOf(worn, id);
          const change = Math.round(((mine?.value ?? 0) - (theirs?.value ?? 0)) * 10) / 10;
          return h(
            'tr',
            {},
            h('th', { scope: 'row' }, (mine ?? theirs).label, counted[id] && [' ', h('span', { class: 'compare-as', text: t('u Ciebie jako {stat}', { stat: counted[id] }) })]),
            h('td', { class: 'num', text: mine?.text ?? '—' }),
            h('td', { class: 'num', text: theirs?.text ?? '—' }),
            h('td', {
              class: `num${change > 0 ? ' compare-up' : change < 0 ? ' compare-down' : ''}`,
              text: change === 0 ? '0' : `${change > 0 ? '+' : '−'}${formatDecimal(Math.abs(change))}`,
            }),
          );
        }),
      ),
    ),
  );
}

// Whether an item is in the bag now: a report's copy has no id, and one
// worn, on a rack of the Zbrojownia or gone is not there.
const inBag = (item) => item.id !== undefined && state.character.bag.some((one) => one.id === item.id);

// Where an item is now: in the bag or worn.
function ownedItem(id) {
  const character = state.character;
  const inBag = character.bag.find((candidate) => candidate.id === id);
  if (inBag) return { item: inBag, equipped: false };
  const worn = Object.values(character.equipment).find((candidate) => candidate?.id === id);
  return worn ? { item: worn, equipped: true } : null;
}

const percent = (share) => `${formatDecimal(share * 100)}%`;

// The Stół rozbiórki part of a bag item's card: the parts that taking it
// apart gives and how long it takes, or that the table is still to be built.
// The patterns items taken apart teach, by where they are used, each name
// once: [["w Warsztacie", ["Pałasz"]], ["w Szlifierni", ["Sygnet", "Otoczak"]]].
function patternsByPlace(patterns) {
  const places = new Map();
  for (const { name, at } of patterns) {
    const names = places.get(at) ?? [];
    if (!names.includes(name)) names.push(name);
    places.set(at, names);
  }
  return [...places];
}

// The gem and the ore jewellery gives at once for Jubilerstwo when taken
// apart (salvage.minerals), as words: "Złoty kruszec ×8, Ametyst ×1".
const mineralsLine = (minerals) => (minerals ?? []).map((one) => `${one.name} ×${formatNumber(one.count)}`).join(', ');

// The parts an item gives, as words: the sure ones, with a chance of one
// more for an item that came out rarer than it was ordered, or for a small
// one of those the chance alone and what comes when it fails.
function partsWords({ part, parts, chance }) {
  if (!chance) return `${part} ×${formatNumber(parts)}`;
  const percent = formatNumber(chance.percent);
  if (!chance.otherwise) return t('{part} ×{count} i {percent}% szans na jeszcze 1', { part, count: formatNumber(parts), percent });
  return t('{percent}% szans na: {part} ×1, a gdy się nie uda: {other} ×{count}', { percent, part, other: chance.otherwise.part, count: formatNumber(chance.otherwise.parts) });
}

// The chances of the gems of some jewellery, as words: "50% szans na:
// Szafir, Rubin ×2"; empty without any.
function gemsWords(salvages) {
  const names = new Map();
  for (const { gem } of salvages) if (gem) names.set(gem.name, { percent: gem.percent, count: (names.get(gem.name)?.count ?? 0) + 1 });
  if (names.size === 0) return '';
  return t('{percent}% szans na: {gems}.', {
    percent: formatNumber([...names.values()][0].percent),
    gems: [...names].map(([name, { count }]) => (count > 1 ? `${name} ×${formatNumber(count)}` : name)).join(', '),
  });
}

// What falls or not of several items taken apart, as words: the parts of
// small ones that came out rarer than they were ordered, whether others give
// one more, and jewellery's gems; empty when all is sure.
export function chancesWords(items) {
  const found = items.filter((item) => item.salvage);
  const small = found.filter(({ salvage }) => salvage.chance?.otherwise);
  const more = found.some(({ salvage }) => salvage.chance && !salvage.chance.otherwise);
  return [
    ...small.map((item) => `${itemTitle(item)}: ${partsWords(item.salvage)}.`),
    more && t('Przedmioty rzadsze, niż je zamówiono, mogą dać o 1 część więcej.'),
    gemsWords(found.map((item) => item.salvage)),
  ]
    .filter(Boolean)
    .join(' ');
}

// What the Stół rozbiórki took from "Rozbierz kilka" (the bag's, or the
// Przechowalnia's in the Warsztat and the Szlifiernia): the items, the
// parts and when they are ready, the gems and ores for Jubilerstwo, the
// patterns learned and the gems that fell out.
export function salvagedText(salvaged) {
  const ready = Math.max(...salvaged.orders.map((order) => order.endsAt));
  return [
    t('Na stole: {items}. {parts} będą gotowe o {time}.', {
      items: countOf(salvaged.count, 'przedmiot', 'przedmioty', 'przedmiotów'),
      parts: salvaged.orders.map((order) => `${order.part} ×${formatNumber(order.parts)}`).join(', '),
      time: timeFormat.format(new Date(ready)),
    }),
    salvaged.minerals && t('Do Jubilerstwa: {minerals}.', { minerals: mineralsLine(salvaged.minerals) }),
    ...patternsByPlace(salvaged.patterns).map(([at, names]) => `${plural(names.length, 'Nowy wzór', 'Nowe wzory', 'Nowe wzory')} ${at}: ${names.join(', ')}.`),
    gemsBackText(salvaged.gems),
  ]
    .filter(Boolean)
    .join(' ');
}

function salvageSection(item, busy) {
  const { salvage } = item;
  if (!salvage) return null;
  const { crafting, camp } = state.character;
  const table = camp.buildings.find((building) => building.crafts);
  const built = crafting.pace > 0;
  // A rarity above what the table takes yet: the level it needs.
  const needs = salvage.needs;
  const full = crafting.queue.length >= crafting.limit;
  const takeApart = async (event) => {
    if (item.favorite) return refuseFavorite('salvage');
    const button = event.currentTarget;
    const sure = await confirmAction({
      title: t('Rozebrać przedmiot?'),
      text: [
        t('{item} zniknie, a stół zrobi z niego w {time}: {parts}.', { item: itemTitle(item), parts: partsWords(salvage), time: formatMinutes(salvage.minutes) }),
        salvage.minerals && t('Od razu dostaniesz do Jubilerstwa: {minerals}.', { minerals: mineralsLine(salvage.minerals) }),
        gemsWords([salvage]),
        salvage.pattern && t('System odsłoni Ci wzór {at}: {pattern}.', { at: salvage.patternAt, pattern: salvage.pattern }),
        gemFallsText(item),
      ]
        .filter(Boolean)
        .join(' '),
      confirmLabel: t('Rozbierz'),
    });
    if (!sure) return;
    await withButton(button, async () => {
      const { salvage: order } = await call('POST', `/api/items/${item.id}/salvage`);
      closeSheet();
      playSound('build');
      toast(
        [
          t('Na stole: {item}. {part} ×{count} będą gotowe o {time}.', { item: order.name, part: order.part, count: order.parts, time: timeFormat.format(new Date(order.endsAt)) }),
          order.minerals && t('Do Jubilerstwa: {minerals}.', { minerals: mineralsLine(order.minerals) }),
          order.pattern && t('Nowy wzór {at}: {pattern}.', { at: order.patternAt, pattern: order.pattern }),
          gemsBackText(order.gems),
        ]
          .filter(Boolean)
          .join(' '),
      );
    });
  };
  return h(
    'div',
    { class: 'compare' },
    h('p', { class: 'compare-title', text: table?.name ?? t('Stół rozbiórki') }),
    h(
      'p',
      { class: 'anvil-step' },
      `${t('Rozbiórka:')} `,
      h('span', { class: 'item-name', vars: { '--rarity': salvage.color }, text: partsWords(salvage) }),
      salvage.minutes !== null ? ` · ${formatMinutes(salvage.minutes)}` : '',
    ),
    state.character.oak?.twice && h('p', { class: 'system-hint', text: t('Pierwszy rozebrany dziś przedmiot da dwa razy więcej części.') }),
    salvage.rate && h('p', { class: 'muted', text: t('Rozebrany przedmiot daje części swojej rzadkości. Ten jest rzadszy, niż go zamówiono: dostaniesz 1 część za każde {rate}, które na niego poszły.', { rate: formatNumber(salvage.rate) }) }),
    salvage.minerals && h('p', { class: 'anvil-step', text: [t('Do Jubilerstwa od razu: {minerals}.', { minerals: mineralsLine(salvage.minerals) }), gemsWords([salvage])].filter(Boolean).join(' ') }),
    !built && h('p', { class: 'muted', text: t('Zbuduj w obozie Stół rozbiórki, żeby rozbierać przedmioty na części.') }),
    needs && h('p', { class: 'muted', text: t('Ta rzadkość wymaga Stołu rozbiórki na poziomie {level}.', { level: needs }) }),
    salvage.pattern && h('p', { class: 'system-hint', text: t('Rozbiórka odsłoni wzór {at}: {pattern}.', { at: salvage.patternAt, pattern: salvage.pattern }) }),
    built && !needs && full && h('p', { class: 'muted', text: t('Kolejka stołu jest pełna. Poczekaj, aż skończy się pierwsze zlecenie.') }),
    h('button', { type: 'button', class: 'button button--world', disabled: busy || !built || Boolean(needs) || full, onClick: takeApart, text: t('Rozbierz') }),
  );
}

// "Rozbierz kilka" (the author: "zaznaczać które chcemy (i możemy)
// przedmioty i dać do rozbiórki"): the bag's items in a grid, a tap marks
// one, and one call takes the marked ones apart. Items of a rarity the Stół
// rozbiórki does not take yet stay dim. Each kind of part takes one place in
// the table's queue; the parts and the time are as one by one. In a sheet
// from the bag, or on the table's own screen (the author: "rozbieranie
// przedmiotów dostepne tez z pozycji stolu rozbiorki"), where `onCancel` leaves
// the marking, `onSent` hears that the items are on their way to the table
// (true), or that it refused them (false), and the sum stands in the marking's
// bar (`bar`, marking.js); `back` shows the sheet again after the question
// "Rozebrać?" was turned down, with the marks still there. Returns the picker's
// nodes and the update of its sum, to call once they are in place.
// A marked item stands out with a frame and a glow, and the bar under the
// grid (at the sheet's bottom, in sight) describes the item marked last as
// its card does and names all the marked ones (the author, 10.11.2026: "Dodac
// podświetlenie przedmiotu i jego opis przy stole do rozbiórki, bo nie
// pokazuje wcale i można się pomylić"); the question before taking them
// apart names them too. A favourite is not taken apart (favorites.js): its
// tile is dim, with its star, and a tap on it says why.
export function salvagePicker(marked, { back = null, onCancel = null, onSent = null } = {}) {
  const { crafting } = state.character;
  const bag = state.character.bag.filter((item) => item.salvage);
  for (const item of bag) if (item.favorite) marked.delete(item.id);
  const takes = (item) => item.salvage.minutes !== null;
  const room = Math.max(0, crafting.limit - crafting.queue.length);
  // The marked items in the order they were marked, and the one marked last.
  const chosen = () => [...marked].map((id) => bag.find((item) => item.id === id)).filter(Boolean);
  let last = null;
  // The parts the items make, by kind: [name, { color, count }].
  const partsOf = (items) => {
    const parts = new Map();
    for (const { salvage } of items) if (salvage.parts > 0) parts.set(salvage.part, { color: salvage.color, count: (parts.get(salvage.part)?.count ?? 0) + salvage.parts });
    return [...parts];
  };
  // Every kind of part they may make, each an order of its own.
  const kindsOf = (items) => new Set(items.flatMap(({ salvage }) => [salvage.part, ...(salvage.chance?.otherwise ? [salvage.chance.otherwise.part] : [])])).size;
  const minutesOf = (items) => items.reduce((sum, item) => sum + item.salvage.minutes, 0);
  // Jewellery's gem and ore, added up by mineral.
  const mineralsOf = (items) => {
    const minerals = new Map();
    for (const { salvage } of items) for (const one of salvage.minerals ?? []) minerals.set(one.id, { ...one, count: (minerals.get(one.id)?.count ?? 0) + one.count });
    return [...minerals.values()];
  };
  const summary = h('p', { class: onCancel ? 'salvage-sum' : 'sheet-text', role: onCancel ? null : 'status' });
  // How many are marked, in the head of the marking's bar.
  const sum = onCancel && h('p', { class: 'sale-bar-sum', role: 'status' });
  const roomNote = h('p', { class: 'region-warning', hidden: true });
  const takeApart = h('button', { type: 'button', class: `button button--${onCancel ? 'system' : 'world'}`, onClick: (event) => go(event.currentTarget) });
  const described = h('div', { class: 'salvage-last', 'aria-live': 'polite', hidden: true });
  const named = h('p', { class: onCancel ? 'mark-names' : 'salvage-names', hidden: true });
  const coloured = (item) => h('span', { class: 'item-name', vars: { '--rarity': item.color }, text: itemTitle(item) });
  const update = () => {
    const items = chosen();
    const parts = partsOf(items);
    const shown = items.find((item) => item.id === last) ?? items.at(-1);
    described.hidden = !shown;
    fill(described, shown && salvageCard(shown));
    named.hidden = items.length < (onCancel ? 1 : 2);
    fill(
      named,
      !named.hidden && [
        !onCancel && `${t('Do rozbiórki:')} `,
        onCancel ? nameList(items.map(coloured)) : items.map((item, index) => [index > 0 && ', ', coloured(item)]),
      ],
    );
    const none = t('Nic jeszcze nie zaznaczono.');
    if (sum) sum.textContent = items.length === 0 ? none : t('Zaznaczone: {count}', { count: formatNumber(items.length) });
    fill(
      summary,
      items.length === 0
        ? !sum && none
        : [
            sum ? `${t('Stół zrobi z nich:')} ` : parts.length > 0 ? `${t('Zaznaczone: {count}. Stół zrobi z nich:', { count: formatNumber(items.length) })} ` : t('Zaznaczone: {count}', { count: formatNumber(items.length) }),
            sum && parts.length === 0 && t('części'),
            parts.map(([part, { color, count }], index) => [
              index > 0 && ', ',
              h('span', { class: 'item-name', vars: { '--rarity': color }, text: `${part} ×${formatNumber(count)}` }),
            ]),
            t(', w {time}.', { time: formatMinutes(minutesOf(items)).replaceAll(' ', '\u00a0') }),
            mineralsOf(items).length > 0 && ` ${t('Do Jubilerstwa od razu: {minerals}.', { minerals: mineralsLine(mineralsOf(items)) })}`,
            chancesWords(items) && ` ${chancesWords(items)}`,
          ],
    );
    const kinds = kindsOf(items);
    const tooMany = kinds > room;
    roomNote.hidden = !tooMany;
    roomNote.textContent =
      room === 0
        ? t('Kolejka stołu jest pełna. Poczekaj, aż skończy się pierwsze zlecenie.')
        : t('Każda rzadkość części to osobne zlecenie stołu. Zaznaczone potrzebują ich: {count}, a wolne miejsca w kolejce: {room}.', { count: kinds, room });
    takeApart.textContent = items.length > 0 ? t('Rozbierz ({count})', { count: formatNumber(items.length) }) : t('Rozbierz');
    takeApart.disabled = items.length === 0 || tooMany;
    markAll.textContent = allMarked() ? t('Odznacz wszystko') : t('Zaznacz wszystko ({count})', { count: formatNumber(markable.length) });
    for (const [id, button] of rarityMarks) button.setAttribute('aria-pressed', String(ofRarity(id).every((item) => marked.has(item.id))));
  };
  /** @type {Map<string, HTMLElement>} */
  const tiles = new Map();
  const tile = (item) => {
    const favorite = Boolean(item.favorite);
    const button = h(
      'button',
      {
        type: 'button',
        class: bagTileClass(item, ` salvage-pick${favorite ? ' salvage-pick--favorite' : ''}`),
        vars: { '--rarity': item.color },
        disabled: !takes(item),
        'aria-disabled': favorite ? 'true' : null,
        'aria-pressed': String(marked.has(item.id)),
        'aria-label': [
          itemTitle(item),
          item.rarityName,
          item.slotName,
          t('poziom {level}', { level: item.level }),
          t('daje: {what}', { what: [partsWords(item.salvage), mineralsLine(item.salvage.minerals), gemsWords([item.salvage])].filter(Boolean).join(', ') }),
          favorite && t('ulubiony'),
          companionWords(item),
        ]
          .filter(Boolean)
          .join(', '),
        onClick: () => {
          if (favorite) {
            refuseFavorite('salvage');
            return;
          }
          if (marked.has(item.id)) marked.delete(item.id);
          else {
            marked.add(item.id);
            last = item.id;
          }
          button.setAttribute('aria-pressed', String(marked.has(item.id)));
          update();
        },
      },
      itemSprite(item) ?? icon(itemIcon(item), { size: 24 }),
      verdictMark(asCompared(item).verdict, { tile: true }),
      upgradeBadge(item),
      favoriteBadge(item),
      h('span', { class: 'salvage-check', 'aria-hidden': 'true' }, icon('check', { size: 14 })),
    );
    tiles.set(item.id, button);
    return h('li', {}, button);
  };
  // In the simplified mode, "Zaznacz gorsze" marks every item the table
  // takes that is worse by the Moc than what the character wears in its
  // slot and better for none of its companions, never a favourite, nor one
  // without a verdict (for another class, or above the level lock, which may
  // serve later); the player can unmark any (the author, 12.12.2026: „I
  // pewnie wiele innych spraw, poszukaj ich”). Nor one whose arrow says that
  // it would be better once it had the same upgrades (compare-bare.js).
  const worse = simpleMode()
    ? bag.filter((item) => takes(item) && !item.favorite && item.verdict === 'worse' && asCompared(item).verdict === 'worse' && !(item.betterFor ?? []).length && companionsBetter(item).length === 0)
    : [];
  const markWorse = () => {
    for (const item of worse) {
      if (!marked.has(item.id)) last = item.id;
      marked.add(item.id);
      tiles.get(item.id)?.setAttribute('aria-pressed', 'true');
    }
    update();
  };
  // "Zaznacz wszystko" (the author, 15.12.2026: „w Plecaku kiedy klika się
  // rozbierz kilka i otwiera się nowe okno rozbiórki to niech w nim będzie
  // opcja "Zaznacz wszystko"”): every item the table takes now, never a
  // favourite; with all of them marked it turns into "Odznacz wszystko". In
  // the sheet from the bag and on the table's own screen alike.
  const markable = bag.filter((item) => takes(item) && !item.favorite);
  const allMarked = () => markable.length > 0 && markable.every((item) => marked.has(item.id));
  const markAll = h('button', {
    type: 'button',
    class: 'button button--system button--small',
    'data-salvage': 'all',
    onClick: () => {
      const unmark = allMarked();
      for (const item of markable) {
        if (unmark) marked.delete(item.id);
        else if (!marked.has(item.id)) {
          marked.add(item.id);
          last = item.id;
        }
        tiles.get(item.id)?.setAttribute('aria-pressed', String(!unmark));
      }
      update();
    },
  });
  // A whole rarity at once (#472, the author, 18.12.2026: „Trzeba dodać
  // rozbiórkę całej kategorii rzadkości przedmiotów”, after a player's
  // ticket: „Brak możliwości rozbioru całej grupy rzadkości przedmiotów
  // naraz, tak jak jest ze sprzedażą”): a button for each rarity among the
  // items the table takes now, which marks every one of that rarity, never
  // a favourite, or unmarks them when all of them are marked. Only with two
  // rarities or more: with one, "Zaznacz wszystko" does it.
  const ofRarity = (id) => markable.filter((item) => item.rarity === id);
  /** @type {Map<string, HTMLElement>} */
  const rarityMarks = new Map(
    state.content.rarities
      .filter((rarity) => markable.some((item) => item.rarity === rarity.id))
      .map((rarity) => {
        const items = ofRarity(rarity.id);
        const words = rarity.forms?.pl ?? rarity.name;
        const button = h('button', {
          type: 'button',
          class: 'rarity-option salvage-rarity',
          vars: { '--rarity': rarity.color },
          'data-salvage-rarity': rarity.id,
          'aria-pressed': 'false',
          text: `${words.charAt(0).toUpperCase()}${words.slice(1)} (${formatNumber(items.length)})`,
          onClick: () => {
            const unmark = items.every((item) => marked.has(item.id));
            for (const item of items) {
              if (unmark) marked.delete(item.id);
              else if (!marked.has(item.id)) {
                marked.add(item.id);
                last = item.id;
              }
              tiles.get(item.id)?.setAttribute('aria-pressed', String(!unmark));
            }
            update();
          },
        });
        return [rarity.id, button];
      }),
  );
  const tools =
    (markable.length > 1 || worse.length > 0) &&
    h(
      'div',
      { class: 'salvage-tools' },
      markable.length > 1 && markAll,
      rarityMarks.size > 1 &&
        h('div', { class: 'salvage-rarities', role: 'group', 'aria-label': t('Zaznacz całą rzadkość') }, h('span', { class: 'salvage-rarities-label', text: t('Cała rzadkość:') }), [...rarityMarks.values()]),
      worse.length > 0 && [
        h('button', { type: 'button', class: 'button button--system button--small', onClick: markWorse, text: t('Zaznacz gorsze ({count})', { count: formatNumber(worse.length) }) }),
        h('p', { class: 'muted', text: t('Zaznacza przedmioty gorsze od tych, które nosi postać, jeśli żaden towarzysz nie dostałby z nimi więcej Mocy. Ulubionych nie zaznacza.') }),
      ],
    );
  const go = async (button) => {
    const items = chosen();
    const upgraded = items.filter((item) => item.upgrade > 0).length;
    const gems = items.filter((item) => item.gem).map((item) => item.gem.name);
    const patterns = patternsByPlace(items.filter((item) => item.salvage.pattern).map((item) => ({ name: item.salvage.pattern, at: item.salvage.patternAt })));
    const sure = await confirmAction({
      title: t('Rozebrać przedmioty?'),
      text: [
        t('Do rozbiórki: {names}.', { names: items.map(itemTitle).join(', ') }),
        t('{items} {vanish} z plecaka, a stół zrobi z nich: {parts}, w {time}.', {
          items: countOf(items.length, 'przedmiot', 'przedmioty', 'przedmiotów'),
          vanish: plural(items.length, 'zniknie', 'znikną', 'zniknie'),
          parts:
            partsOf(items)
              .map(([part, { count }]) => `${part} ×${formatNumber(count)}`)
              .join(', ') || t('części'),
          time: formatMinutes(minutesOf(items)),
        }),
        mineralsOf(items).length > 0 && t('Od razu dostaniesz do Jubilerstwa: {minerals}.', { minerals: mineralsLine(mineralsOf(items)) }),
        chancesWords(items),
        upgraded > 0 && t('Ulepszone wśród nich: {count}.', { count: formatNumber(upgraded) }),
        gems.length > 0 && t('Kamienie z nich wypadną i wrócą do Twoich minerałów: {gems}.', { gems: gems.join(', ') }),
        ...patterns.map(([at, names]) => t('System odsłoni Ci {patterns} {at}: {names}.', { patterns: plural(names.length, 'wzór', 'wzory', 'wzory'), at, names: names.join(', ') })),
      ]
        .filter(Boolean)
        .join(' '),
      confirmLabel: t('Rozbierz'),
    });
    if (!sure) {
      back?.();
      return;
    }
    await withButton(button, async () => {
      // The marks go with the items, back if the table turns them down.
      marked.clear();
      onSent?.(true);
      let salvaged;
      try {
        ({ salvaged } = await call('POST', '/api/items/salvage', { ids: items.map((item) => item.id) }));
      } catch (error) {
        for (const item of items) marked.add(item.id);
        onSent?.(false);
        throw error;
      }
      playSound('build');
      toast(salvagedText(salvaged));
    });
  };
  const dim = bag.some((item) => !takes(item));
  const grid = h('ul', { class: 'bag-grid salvage-grid' });
  const sorter = sortPlace('items', bag.length, () => fill(grid, sortedTiles('items', bag, tile)));
  return {
    nodes: [
      tools,
      sorter,
      grid,
      dim && h('p', { class: 'muted', text: t('Przyciemnionych stół jeszcze nie bierze: ich rzadkość wymaga wyższego poziomu Stołu rozbiórki.') }),
      bag.some((item) => item.favorite) && h('p', { class: 'muted', text: t('Przedmiotów z gwiazdką stół nie rozbierze: to Twoje ulubione. Gwiazdkę zdejmiesz w karcie przedmiotu.') }),
      // On the table's screen the item marked last under the tiles: in the bar it
      // would hide them.
      onCancel ? described : h('div', { class: 'salvage-bar' }, described, named, summary, roomNote, takeApart),
    ],
    bar: onCancel && barFrame(sum, onCancel, takeApart, named, summary, roomNote),
    update,
  };
}

// A marked item in the bar of "Rozbierz kilka", as its card describes it:
// its picture, its name with its upgrade in its rarity's colour, its rarity,
// slot, level and Tier, its numbers and the gem set in it.
function salvageCard(item) {
  return [
    h('span', { class: 'salvage-last-art', vars: { '--rarity': item.color } }, itemSprite(item) ?? icon(itemIcon(item), { size: 24 })),
    h(
      'span',
      { class: 'salvage-last-text' },
      h('span', { class: 'item-name', vars: { '--rarity': item.color }, text: itemTitle(item) }),
      h('span', { class: 'item-meta', text: [item.rarityName, item.slotName, t('poz. {level}', { level: item.level }), item.tier, item.raised && t('przekuty u Żelisława')].filter(Boolean).join(' · ') }),
      simpleMode() && item.power
        ? h('span', { class: 'item-stats' }, `${t('Moc przedmiotu: {power}', { power: formatNumber(item.power.item) })} `, powerChange(item.power.change))
        : item.properties.length > 0 && h('span', { class: 'item-stats', text: item.properties.join(' · ') }),
      item.gem && h('span', { class: 'salvage-last-gem', vars: { '--rarity': item.gem.color } }, mineralSprite(item.gem.id), ` ${item.gem.line}`),
    ),
  ];
}

// "Rozbierz kilka" in a sheet from the bag.
function salvageManySheet(marked = new Set()) {
  const picker = salvagePicker(marked, { back: () => salvageManySheet(marked) });
  openSheet(
    h('h2', { class: 'sheet-title', text: t('Rozbierz kilka') }),
    h('p', { class: 'sheet-text', text: t('Wybierz przedmioty, które Stół rozbiórki ma rozebrać. Ponowny wybór odznacza przedmiot.') }),
    ...picker.nodes,
  );
  picker.update();
}

// The card of a character's item after an upgrade: open again with the
// Kowadło unfolded, or closed when the item broke.
function reopenOwned(done) {
  const owned = ownedItem(done.itemId);
  if (owned) itemSheet(owned.item, { equipped: owned.equipped, anvil: true });
  else closeSheet();
}

// The way from the item card to the Zaklinaczka in the Osada, once her place
// is open (the author: „Zrób też zaklinanie w plecaku (niech przenosi do
// Zaklinaczki) jak już Osada jest odblokowana”): her place opens with the
// item chosen for the zaklęcie afiksu and the zaklęcie żywiołu, and first
// among the items of her "Gwiazdki" for an item at +10 with stars to take.
// `id`: the item's id in her lists, its own by default; an item a hired
// companion wears has its companion's and its slot's (companion-page.js,
// companionItemId; gracz (poz. 213), 1.12.2026). `away`: the companion is
// out on an exploration, so the way waits for its return, as its Kowadło's
// "Ulepsz" does.
export function enchanterLink(item, { id = item.id, away = false } = {}) {
  const { reforge, imbue, stars } = item.enchant ?? {};
  if (!placeOpen('enchanter') || !(reforge || imbue || stars) || id === undefined) return null;
  const percent = Math.round((state.content?.ascension?.bonus ?? 0) * 100);
  const hint = [
    reforge && imbue
      ? t('W Osadzie wylosuje od nowa jeden afiks tego przedmiotu albo zaklnie w niego żywioł.')
      : reforge
        ? t('W Osadzie wylosuje od nowa jeden afiks tego przedmiotu.')
        : imbue && t('W Osadzie zaklnie w ten przedmiot żywioł.'),
    stars && starWords(reforge || imbue ? 'cardHintAlso' : 'cardHint', { percent }),
  ]
    .filter(Boolean)
    .join(' ');
  return h(
    'div',
    { class: 'compare' },
    h('p', { class: 'compare-title', text: t('Zaklinaczka') }),
    h('p', { class: 'system-hint', text: hint }),
    !away &&
      wayRow('#/osada/enchanter', reforge || imbue ? t('Zaklnij u Zaklinaczki') : starWords('cardButton'), () => {
        state.enchantItem = id;
        closeSheet();
      }),
  );
}

// What the Kowadło's next upgrade gives, in numbers.
const anvilLines = (next) => h('ul', { class: 'preview-list' }, next.properties.map((line) => h('li', { class: 'preview-up', text: line })));

// The Kowadło part of the item card: the next upgrade with its price, chance
// and risk, or why there is none, and where the item may break, a Zwój
// ochronny from the Warsztat to put on the Kowadło. The server rolls the
// outcome. Folded behind "Ulepsz" until `open` (the author: "Kowadło
// powinno się rozwijać przyciskiem "Ulepsz" i dopiero wtedy pelny opis").
// The character pays from its own stock. `send` makes the try with the
// player's choices and gives the server's answer, and `reopen` shows the
// card after it: by default those of the character's own item; a
// companion's item has its own (companions.js).
export function anvilSection(item, busy, open = false, { send = (choices) => call('POST', `/api/items/${item.id}/upgrade`, choices), reopen = reopenOwned } = {}) {
  if (!item.anvil) return null;
  // The Skrzynia Konta's goods pay too (chest-goods.js).
  return withChest(['resource', 'material', 'scroll'], () => anvilPart(item, busy, open, { send, reopen }));
}

function anvilPart(item, busy, open, { send, reopen }) {
  const anvil = item.anvil;
  const title = h('p', { class: 'compare-title', text: t('Kowadło') });
  if (anvil.level >= anvil.max) {
    return h('div', { class: 'compare anvil' }, title, h('p', { class: 'muted', text: t('Przedmiot ma najwyższe ulepszenie: +{max}.', { max: anvil.max }) }));
  }
  const { next } = anvil;
  if (!next) {
    const hint =
      anvil.cap === 0
        ? t('Zbuduj Kowadło w obozie, żeby ulepszać przedmioty.')
        : t('Kowadło na poziomie {level} ulepsza do +{level}. Rozbuduj je w obozie, żeby iść wyżej.', { level: anvil.cap });
    return h('div', { class: 'compare anvil' }, title, h('p', { class: 'system-hint', text: hint }), wayRow('#/oboz/anvil', t('Przejdź do Kowadła'), closeSheet));
  }
  const mine = atHand(state.character);
  const have = Object.fromEntries(walletEntries(mine).map((entry) => [entry.id, entry]));
  const short = Object.entries(next.cost).some(([resource, amount]) => (have[resource]?.amount ?? 0) < amount);
  // From +5 on materials of the item's rarity too (proposal 4: "Wyższe
  // ulepszenia biorą też materiał rzadkości przedmiotu"), since #295 the
  // one material of the rarity: the pieces held (`have`) and those the
  // server takes (`takes`, null while too few).
  const need = needAtHand(next.materials);
  const lacks = Boolean(need && !need.takes);
  const missing = short || lacks;
  const fromChest = !missing && costUse(next.cost, need);
  const rarityName = need ? (state.content.rarities.find((rarity) => rarity.id === need.rarity)?.name ?? need.rarity) : '';
  const paid = need ? t('złoto, rudę i materiały') : t('złoto i rudę');
  const risk =
    anvil.level === 0
      ? t('Porażka zabiera tylko {paid}.', { paid })
      : next.breakChance > 0
        ? [
            t('Porażka zabiera {paid}, a przedmiot spada do +{level}. Z szansą {chance} przedmiot rozpada się.', { paid, level: anvil.level - 1, chance: percent(next.breakChance) }),
            item.gem && t('Kamień z niego wróci wtedy do Twoich minerałów.'),
          ]
            .filter(Boolean)
            .join(' ')
        : t('Porażka zabiera {paid}, a przedmiot spada do +{level}.', { paid, level: anvil.level - 1 });
  const materialLine =
    need &&
    h(
      'li',
      { class: `cost${lacks ? ' cost--missing' : ''}` },
      // The material of the rarity asked for (#295: one in each rarity).
      materialIcon(`material:${need.rarity}`, 16),
      h('span', { text: t('Materiały ({rarity})', { rarity: rarityName }) }),
      h('strong', { text: `${formatNumber(need.have)} / ${formatNumber(need.count)}` }),
    );
  // The Zwój ochronny only where the item may break, and the Zwój
  // utrwalenia only where a failure would take a level (the author's of
  // 4.11.2026); the boxes start empty, so a scroll goes only when the player
  // says so.
  const scrolls = (state.character.scrolls ?? 0) + inChest('scroll', 'ward-scroll');
  const ward =
    next.breakChance > 0 && scrolls > 0 ? h('input', { type: 'checkbox', class: 'avoid-rare-box', id: `ward-${item.id}`, 'aria-describedby': `ward-note-${item.id}` }) : null;
  const steadyScrolls = (state.character.steadyScrolls ?? 0) + inChest('scroll', 'steady-scroll');
  const steady =
    anvil.level > 0 && steadyScrolls > 0 ? h('input', { type: 'checkbox', class: 'avoid-rare-box', id: `steady-${item.id}`, 'aria-describedby': `steady-note-${item.id}` }) : null;
  const failed = (done) => {
    const vars = { name: done.name, level: done.to };
    if (done.saved && done.kept) return t('Nie udało się, ale zwoje uchroniły przedmiot: {name} zostaje na +{level}.', vars);
    if (done.saved) return t('Nie udało się: {name} spada do +{level}. Zwój ochronny uchronił przedmiot przed rozpadem.', vars);
    if (done.kept) return t('Nie udało się, ale Zwój utrwalenia utrzymał {name} na +{level}.', vars);
    return done.to < done.from ? t('Nie udało się: {name} spada do +{level}.', vars) : t('Nie udało się: {name} zostaje na +0.', vars);
  };
  const upgrade = (event) =>
    withButton(event.currentTarget, async () => {
      const answer = await send({ ward: Boolean(ward?.checked), steady: Boolean(steady?.checked) });
      const done = answer.upgrade;
      if (done.result === 'success') {
        playSound('done');
        toast(t('Udało się: {name} +{level}.', { name: done.name, level: done.to }));
      } else {
        playSound('defeat');
        toast(
          done.result === 'broken'
            ? [t('Przedmiot rozpadł się na kowadle: {name} +{level}.', { name: done.name, level: done.from }), gemsBackText(done.gem && [done.gem])].filter(Boolean).join(' ')
            : failed(done),
        );
      }
      reopen(done, answer);
      // The try on the card open again (GAME_FX, game-fx.js): gold, or grey
      // dust.
      fxAnvil(anvilEffect(done));
    });
  // Where a scroll comes from: the Systemowy Warsztat (from the level of the
  // profession the scroll opens at), and the smith in the Osada's Kuźnia
  // (326 A).
  const where = (does, scroll) => {
    const workshop = scroll?.hidden ? t('w Systemowym Warsztacie od {level}. poziomu Rzemiosła', { level: scroll.level }) : t('w Systemowym Warsztacie');
    return `${does} ${
      !placeOpen('forge')
        ? t('Zrobisz go {where}.', { where: workshop })
        : state.character.professions?.workshop
          ? t('Zrobisz go {where} albo kupisz u kowala w Kuźni w Osadzie.', { where: workshop })
          : t('Kupisz go u kowala w Kuźni w Osadzie.')
    }`;
  };
  const canGet = Boolean(state.character.professions?.workshop || placeOpen('forge'));
  const step = h('p', { class: 'anvil-step', tabindex: '-1', text: t('Ulepszenie +{from} → +{to}', { from: anvil.level, to: next.level }) });
  const full = h(
    'div',
    { class: 'compare anvil' },
    title,
    step,
    // In the simplified mode the item's Moc after the upgrade, and its
    // numbers under a fold (the server's `next.power`).
    ...(simpleMode() && next.power ? [raisedPower(next.power), detailsFold(t('Szczegóły: wszystkie liczby'), anvilLines(next))] : [anvilLines(next)]),
    h('p', { class: 'anvil-chance', text: t('Szansa powodzenia: {chance}', { chance: percent(next.chance) }) }),
    h(
      'ul',
      { class: 'cost-list', 'aria-label': t('Koszt ulepszenia') },
      Object.entries(next.cost).map(([resource, amount]) =>
        h(
          'li',
          { class: `cost${(have[resource]?.amount ?? 0) < amount ? ' cost--missing' : ''}` },
          resourceArt(resource, 16),
          h('span', { text: have[resource]?.name ?? resource }),
          h('strong', { text: `${formatNumber(have[resource]?.amount ?? 0)} / ${formatNumber(amount)}` }),
        ),
      ),
      materialLine,
    ),
    // Which pieces go: the server's pick (481 B).
    need && !lacks && h('p', { class: 'muted', text: t('Ulepszenie weźmie: {pieces}.', { pieces: piecesText(need.takes) }) }),
    fromChest && h('p', { class: 'muted', text: fromChest }),
    lacks && h('p', { class: 'system-hint', text: t('To ulepszenie bierze też {count} szt. materiałów tej samej rzadkości co przedmiot.', { count: formatNumber(need.count) }) }),
    // A material of the item's rarity, from the guild (346 A): what is
    // missing in all, of whichever material is asked for.
    lacks && askGuildButton({ kind: 'material', rarity: need.rarity, missing: need.count - need.have }),
    h('p', { class: 'muted', text: risk }),
    ward &&
      h(
        'label',
        { class: 'avoid-rare', for: `ward-${item.id}` },
        ward,
        scrollArt('ward-scroll', 24),
        h('span', { text: t('Użyj Zwoju ochronnego (masz {count})', { count: haveText(scrolls, inChest('scroll', 'ward-scroll')) }) }),
      ),
    ward && h('p', { class: 'muted', id: `ward-note-${item.id}`, text: t('Zwój chroni przed rozpadem, ale nie przed spadkiem ulepszenia. Przepada przy tej próbie.') }),
    steady &&
      h(
        'label',
        { class: 'avoid-rare', for: `steady-${item.id}` },
        steady,
        scrollArt('steady-scroll', 24),
        h('span', { text: t('Użyj Zwoju utrwalenia (masz {count})', { count: haveText(steadyScrolls, inChest('scroll', 'steady-scroll')) }) }),
      ),
    steady && h('p', { class: 'muted', id: `steady-note-${item.id}`, text: t('Po nieudanej próbie przedmiot zostaje na swoim poziomie. Zwój przepada przy tej próbie.') }),
    next.breakChance > 0 && !ward && canGet && h('p', { class: 'system-hint', text: where(t('Zwój ochronny chroni przed rozpadem na Kowadle.'), state.character.professions?.workshop?.scroll) }),
    anvil.level > 0 &&
      !steady &&
      canGet &&
      h('p', { class: 'system-hint', text: where(t('Zwój utrwalenia chroni przed spadkiem ulepszenia na Kowadle.'), state.character.professions?.workshop?.steadyScroll) }),
    h('button', {
      type: 'button',
      class: 'button button--system',
      disabled: busy || missing,
      onClick: upgrade,
      text: short ? t('Brakuje: {what}', { what: costShortfall(next.cost, mine).join(', ') }) : missing ? t('Brakuje materiału') : t('Ulepsz do +{level}', { level: next.level }),
    }),
  );
  if (open) return full;
  // What the try lacks, said under "Ulepsz" instead of unfolding (the author:
  // "Niech Ulepsz jeśli chodzi o przedmiot nie otwiera się tylko pokazuje
  // czego brakuje jeśli nie da się ulepszyć").
  const lacking = [
    ...costShortfall(next.cost, mine),
    lacks && t('{count} szt. materiałów ({rarity}): to ulepszenie bierze {need} szt.', { count: formatNumber(need.count - need.have), rarity: rarityName, need: formatNumber(need.count) }),
  ].filter(Boolean);
  const note = h('p', { class: 'region-warning', role: 'status', hidden: true });
  // The materials the try lacks, from the guild (346 A), under what is
  // missing once "Ulepsz" says it.
  const ask = lacks ? askGuildButton({ kind: 'material', rarity: need.rarity, missing: need.count - need.have }) : null;
  if (ask) ask.hidden = true;
  const folded = h(
    'div',
    { class: 'compare anvil' },
    h('p', { class: 'compare-title', text: t('Kowadło') }),
    h('button', {
      type: 'button',
      class: 'button button--world',
      'aria-expanded': 'false',
      text: t('Ulepsz'),
      onClick: () => {
        if (lacking.length > 0) {
          // One full stop, also after "szt.".
          const said = lacking.join(', ');
          note.textContent = `${t('Brakuje: {what}', { what: said })}${said.endsWith('.') ? '' : '.'}`;
          note.hidden = false;
          if (ask) ask.hidden = false;
          return;
        }
        folded.replaceWith(full);
        step.focus({ preventScroll: true });
      },
    }),
    note,
    ask,
  );
  return folded;
}


// The combat values an item changes, named as on the stats screen, with
// their units: every one the server may send (VALUES_SHOWN in the
// engine's preview.js; test/item-change-names.test.js).
const CHANGES = {
  damage: ['Średnie obrażenia', ''],
  reduction: ['Redukcja obrażeń', '%'],
  magicResist: ['Odporność na magię', '%'],
  maxHp: ['Maks. HP', ''],
  dodge: ['Unik', '%'],
  crit: ['Trafienie krytyczne', '%'],
  effectResist: ['Odporność na efekty', '%'],
  speed: ['Szybkość', ''],
  // What a side Siła and a side Intelekt give, and Mądrość the potions.
  plain: ['Zwykłe ciosy', '%'],
  skillPower: ['Umiejętności', '%'],
  potions: ['Mikstury leczenia i many', '%'],
  // By the mana or by Percepcja, for those who have summons.
  summonForce: ['Ciosy przywołańców', '%'],
  mana: ['Maks. mana', ''],
  regen: ['Regeneracja', ' HP/min'],
  recovery: ['Odzysk HP po walce', '%'],
};
const changeName = (key) => (CHANGES[key] ? [t(CHANGES[key][0]), CHANGES[key][1]] : [key, '']);

// The simplified mode's card of an item (1690 A, powerCard in power.js),
// from the bag's and the equipment's numbers (`power`) and the character's
// Moc (combat.power); an empty slot is null in the equipment.
function simpleCard(item, equipped) {
  const now = state.character.combat?.power ?? 0;
  if (equipped) return powerCard({ now, item: item.power.item }, { equipped: true });
  const worn = state.character.equipment?.[item.slot]?.power?.item ?? null;
  return powerCard({ now, item: item.power.item, change: item.power.change, worn });
}
// The same without what was put into the two items (`power`: the server's preview with
// `?upgrades=off`), with what putting the item on at once does.
const bareCard = (item, power) => powerCard(power, { real: { now: state.character.combat?.power ?? 0, change: item.power.change } });

// The simplified mode's head of an item's card: its picture, name, kind and
// level, its lines under "Szczegóły" (itemProperties).
export function simpleHead(item) {
  const details = itemDetails(item);
  details.querySelector('.item-properties')?.remove();
  return details;
}
export const itemProperties = (item) => itemDetails(item).querySelector('.item-properties');

// What putting a bag item on at once does, by its verdict as it is, under the
// one counted without the upgrades.
const AT_ONCE = {
  better: 'Gdy założysz go od razu, postać będzie silniejsza.',
  worse: 'Gdy założysz go od razu, postać będzie słabsza.',
  mixed: 'Gdy założysz go od razu, jedne wartości wzrosną, inne spadną.',
  same: 'Gdy założysz go od razu, postać będzie tak samo silna.',
};

// What wearing (or taking off) the item changes, counted by the server
// (`changes` and `verdict` of its preview; `bare`, the bag item they are
// without the upgrades of): the verdict on the whole, then each change, as the
// author asked: "+2,5", "−4", "+1%".
function fillPreview(box, { changes, verdict }, equipped, bare = null) {
  const rows = Object.entries(changes);
  fill(
    box,
    h('p', { class: 'compare-title' }, equipped ? t('Po zdjęciu') : bare ? bareTitle(t('Po założeniu')) : t('Po założeniu')),
    // In the simplified mode the card's Moc says it over "Szczegóły" (simpleCard).
    !simpleMode() && h('p', { class: `verdict verdict-line verdict--${verdict}`, text: t(bare ? BARE_LINES[verdict] : VERDICTS[verdict].line) }),
    // What wearing it at once does, where that is another thing or good news too.
    !simpleMode() && bare?.verdict && (bare.verdict !== verdict || verdict === 'better') && h('p', { class: 'muted', text: t(AT_ONCE[bare.verdict]) }),
    rows.length > 0 &&
      h(
        'ul',
        { class: 'preview-list' },
        rows.map(([key, change]) => {
          const [label, unit] = changeName(key);
          return h(
            'li',
            { class: change > 0 ? 'preview-up' : 'preview-down' },
            h('span', { text: label }),
            h('span', { class: 'num', text: `${change > 0 ? '+' : '−'}${formatPrecise(Math.abs(change))}${unit}` }),
          );
        }),
      ),
  );
}

// "Bez ulepszeń i kamieni" on a bag item's card (a player, 24.11.2026:
// „często nie jestem w stanie powiedzieć czy jest sens coś ulepszać, bo nie
// wiem czy statystyki będą lepsze niż to co mam założone”): ticked, what
// putting it on changes and its comparison with the item worn in its slot
// count neither's upgrade, stars, gem or zaklęcie żywiołu
// (compareWithoutUpgrades in preview.js). Shown where one of the two has any
// of them (anyImproved); the choice itself, at first ticked: compare-bare.js.
export { compareBare };

// A comparison's title while the box is ticked: "(bez ulepszeń i kamieni)"
// after it, in one piece.
export const bareTitle = (title) => [title, ' ', h('span', { class: 'compare-bare-mark', text: `(${t('Bez ulepszeń i kamieni')})` })];

// Whether something was put into any of the items (`bareLines`, which the
// server gives such an item alone: itemView), so that the box has something
// to take off.
export const anyImproved = (...items) => items.some((one) => Boolean(one?.bareLines));

// An item with its numbers without what was put into it (`bareLines`) while
// the box is ticked (`off`); as it is otherwise, and an item with nothing in
// it always.
export const bareOf = (item, off) => (off && item.bareLines ? { ...item, lines: item.bareLines } : item);

// "Bez ulepszeń i kamieni" over comparisons a page draws from the items' own
// numbers (a player through the author, 15.12.2026: on the Targowisko's cards
// of other players' offers and in the companions' menu, as on the bag's card):
// `draw(off)` gives them as they are or bare (bareOf). The box stands only
// where something was put into one of them (`upgraded`, anyImproved) and starts
// as the bag's box was left (compareBare); `onChange(off)` for what else
// follows it (a companion's "Po założeniu"). `follows`: the box stands over the
// card of the Moc above them instead (bareSwitch), and these follow it.
let bareBoxes = 0;
export function bareCompare(draw, upgraded, { onChange = null, follows = false } = {}) {
  if (!upgraded) return draw(false);
  const list = h('div', { class: 'compare-bare-list' });
  const box = follows
    ? null
    : h('input', { type: 'checkbox', class: 'avoid-rare-box', id: `compare-bare-list-${++bareBoxes}`, checked: compareBare(), onChange: () => setCompareBare(box.checked) });
  // Every list on the page follows the choice, made over any of them.
  followBare((off) => {
    if (list.isConnected === false) return false;
    if (box) box.checked = off;
    fill(list, draw(off));
    onChange?.(off);
    return true;
  });
  fill(list, draw(compareBare()));
  if (!box) return list;
  return [h('label', { class: 'avoid-rare', for: box.id }, box, h('span', { text: t('Bez ulepszeń i kamieni') })), list];
}

// `tier`: its Tier too, after its level (the Targowisko's lists, the author:
// „Na targowisku nie widać tierów przedmiotów a musi być”). `power`: in the
// simplified mode, its Moc and the change it brings (`item`, `change`) in
// place of its numbers (1690 A). An item the Kowal has raised to a higher
// rarity, once for good (`raised`), says so last in its line, wherever it
// is listed, its card folded or not (the author, 15.12.2026: „należy dodać
// informację w przedmiotach, jeśli został jakiś przekuty u Żelisława,
// przede wszystkim musi się to wyświetlać na Targowisku”).
export function itemSummary(item, { stats = false, tier = false, art: withArt = true, power = null } = {}) {
  const text = h(
    'span',
    { class: 'item-summary' },
    h(
      'span',
      { class: 'item-name', vars: { '--rarity': item.color } },
      itemTitleParts(item),
      // A favourite's star after its name (favorites.js).
      item.favorite && h('span', { class: 'item-favorite', role: 'img', 'aria-label': t('ulubiony') }, icon('star', { size: 14 })),
    ),
    h('span', { class: 'item-meta', text: [item.rarityName, item.slotName, t('poz. {level}', { level: item.level }), tier && item.tier, item.raised && t('przekuty u Żelisława')].filter(Boolean).join(' · ') }),
    // With `stats`, its numbers in one line too, to tell items of one name apart.
    power
      ? h('span', { class: 'item-stats item-power' }, `${t('Moc przedmiotu: {power}', { power: formatNumber(power.item) })} `, power.change !== undefined && powerChange(power.change))
      : stats && item.properties?.length > 0 && h('span', { class: 'item-stats', text: item.properties.join(' · ') }),
  );
  // Without `art` the words alone, for a row that shows the picture apart
  // (the Skrzynia Konta's "Wyjmij zaznaczone", chest.js).
  const art = withArt && itemSprite(item);
  return art ? h('span', { class: 'item-summary-art' }, art, text) : text;
}

// Who wears an item, as its card says (the author, 15.11.2026: „tak
// logicznie to przemyśl żeby sie zgadzalo wszystko u każdej ewolucji i
// klasy”): the classes and the forms that take its kind with their own gear
// ("Dla klas: Mag, Nekromanta, Licz"), and the forms of those classes that
// no longer wear it ("Nie dla: Nekromanta, Licz"); nothing for an item any
// class wears.
export function classLines(item) {
  if (!item.classNames) return null;
  const names = [...item.classNames, ...(item.formNames ?? [])];
  return [
    h('li', { class: 'item-classes', text: t(names.length > 1 ? 'Dla klas: {classes}' : 'Dla klasy: {classes}', { classes: names.join(', ') }) }),
    item.exceptNames && h('li', { class: 'item-classes', text: t('Nie dla: {classes}', { classes: item.exceptNames.join(', ') }) }),
  ];
}

// What wearing an item asks for, and what the Kowal did to it, on its
// card and on another character's (profile.js, #365). The two requirements
// say what sets them (the author, 10.12.2026): the Tier asks for a class
// level, the item's level for a level of the class or the character,
// whichever is higher (wearLevelFor in items.js).
export function requirementLines(item) {
  return [
    item.classLevel && h('li', { class: 'item-classes', text: t('Ze względu na Rangę wymaga: {level}. poziom klasy', { level: item.classLevel }) }),
    item.wearLevel && h('li', { class: 'item-classes', text: t('Ze względu na poziom przedmiotu wymaga: {level}. poziom klasy lub postaci', { level: item.wearLevel }) }),
    smithLines(item),
    // Bound to its character (#418): made in a Profession or worn once.
    item.bound && h('li', { class: 'item-classes', text: t('Przypisany do konta: nie trafi do Wymiany, na Targowisko ani do Skrzyni Gildii, ale przez Skrzynię Konta przekażesz go innej swojej postaci.') }),
    item.wheel && h('li', { class: 'item-classes', text: t('Nagroda z Koła Fortuny: Komora Czasu nie zdejmie z niej przypisania.') }),
  ];
}

// What the Kowal did to an item, each of his two works once on it: to a
// higher rarity (the author, 12.11.2026) and to a higher level (3762-A). One
// the Pustelnik brought down to another character's level (4043) he raises no
// more, which then says it all of its level.
export const smithLines = (item) => [
  item.raised && h('li', { class: 'item-classes', text: t('Żelisław już przekuł go na wyższą rzadkość: drugi raz się nie da.') }),
  item.leveled && !item.lowered && h('li', { class: 'item-classes', text: t('Żelisław już przekuł go na wyższy poziom: drugi raz się nie da.') }),
  item.lowered && h('li', { class: 'item-classes', text: t('Pustelnik obniżył jego poziom, więc Żelisław już go nie podniesie.') }),
];

// The lines of an item's numbers on its card. With a gem set in it, each
// number as it is without the gem, and beside it in brackets, in the gem's
// colour, what the gem adds (906 B, the author: „Niech pokazują itemki
// bazowe statystyki i obok w kolorze oprawionego kamienia zmienione
// statystyki”; #518, 19.12.2026: what the gem adds, not the sum):
// „Obrażenia: 58–90 (+6–9) (fizyczne)” (gemProperties in items.js). Short
// lists and the comparisons keep the numbers with the gem alone
// (`properties`), and so does a card kept from before, without the pairs.
// A line of a stat the character's form counts as another ends with that
// one's name (countedNote; `propertiesAs`, one for one with the lines).
export function propertyLines(item) {
  const as = item.propertiesAs ?? [];
  const under = (index) => index === 0 && itemRollNote(item);
  if (!item.gem || !item.gemProperties) return item.properties.map((line, index) => h('li', {}, line, countedNote(as[index]), under(index)));
  return item.gemProperties.map(({ text, gem, rest }, index) =>
    h('li', {}, text, gem && [' ', h('span', { class: 'item-gem-value', vars: { '--rarity': item.gem.color }, text: `(${gem})` })], rest, countedNote(as[index]), under(index)),
  );
}

// Under an item's main number, the first of its lines, how high in the range of its kind it
// was drawn (itemRoll in items.js), with the bar an Artefakt has (screens/core.js).
const itemRollNote = (item) => {
  if (item.roll === undefined) return null;
  const percent = Math.round(item.roll * 100);
  return h(
    'span',
    { class: 'core-roll-note item-roll muted small' },
    h('span', { text: t('Jakość: {percent}%', { percent }) }),
    h('span', { class: 'core-roll', vars: { '--rarity': item.color, '--roll': `${percent}%` }, 'aria-hidden': 'true' }),
  );
};

// The gem set in an item in Jubilerstwo, under its numbers, which those in
// its colour include; a tap on its line folds out what it means (gemView in
// items.js).
export const gemFold = (gem) =>
  h(
    'li',
    { class: 'item-gem' },
    h(
      'details',
      { class: 'item-gem-fold' },
      h('summary', { class: 'item-gem-line', vars: { '--rarity': gem.color } }, mineralSprite(gem.id), ` ${gem.line}`),
      h('p', { class: 'item-gem-help', text: gem.help }),
    ),
  );

// The line of an item's stars on its card: all its stars in a row, those
// it has lit and those still to take dim, and what they add ("Gwiazdki: 2
// z 5 (+20% wartości)"); also on the Targowisko's cards (market.js).
export function starsLine(item) {
  const max = state.content?.ascension?.max ?? item.stars;
  const percent = Math.round(item.stars * (state.content?.ascension?.bonus ?? 0) * 100);
  return h(
    'li',
    { class: 'item-stars-line' },
    h('span', { class: 'stars-row', 'aria-hidden': 'true' }, Array.from({ length: max }, (_, index) => h('span', { class: `stars-row-star${index < item.stars ? ' stars-row-star--lit' : ''}`, text: '★' }))),
    h('span', { text: starWords('cardLine', { stars: item.stars, max, percent }) }),
  );
}

export function itemDetails(item, { small = false } = {}) {
  const title = h(small ? 'p' : 'h2', { class: 'item-title', vars: { '--rarity': item.color } }, itemTitleParts(item));
  // Raised by the Kowal: in its head too, as in every list (itemSummary), so
  // the simplified mode's card and the computer's small card show it.
  const meta = h('p', { class: 'item-meta', text: [item.rarityName, item.slotName, t('poz. {level}', { level: item.level }), item.tier, item.raised && t('przekuty u Żelisława')].filter(Boolean).join(' · ') });
  // The card of an item shows its sprite large, on a frame in its rarity colour.
  const art = !small && itemSprite(item);
  return h(
    'div',
    { class: `item-details${small ? ' item-details--small' : ''}` },
    art ? h('div', { class: 'item-head' }, h('span', { class: 'item-art', vars: { '--rarity': item.color } }, art), h('div', {}, title, meta)) : [title, meta],
    h(
      'ul',
      { class: 'item-properties' },
      propertyLines(item),
      item.gem && gemFold(item.gem),
      // The Zaklinaczka's stars, which its numbers above include (1180 B).
      item.stars > 0 && starsLine(item),
      classLines(item),
      requirementLines(item),
      item.price !== undefined && h('li', { class: 'item-price', text: t('U złomiarza: {gold} złota', { gold: formatNumber(item.price) }) }),
    ),
  );
}

// The small card of an item under the mouse on a computer (item-tip.js,
// 477 A): its name, kind and properties, and what wearing it changes; in
// the simplified mode its Moc in place of the properties (tipHead).
const tipHead = (item) => {
  const details = itemDetails(item, { small: true });
  if (simpleMode() && item.power) details.querySelector('.item-properties')?.remove();
  return details;
};
setTipRenderer((item) => {
  // As "Bez ulepszeń i kamieni" has it, as the arrow on its tile.
  const { verdict, power } = asCompared(item);
  const bare = compareBare() && Boolean(item.bare);
  return h(
    'div',
    {},
    tipHead(item),
    // In the simplified mode its Moc and the change it brings (1690 A).
    simpleMode() && power && h('p', { class: 'item-tip-power' }, `${t('Moc przedmiotu: {power}', { power: formatNumber(power.item) })} `, power.change !== undefined && powerChange(power.change)),
    VERDICTS[verdict] &&
      h('p', {
        class: `item-tip-verdict item-tip-verdict--${verdict}`,
        text: t(bare ? BARE_LINES[verdict] : (simpleMode() && powerLine(verdict, { empty: !state.character.equipment?.[item.slot] })) || VERDICTS[verdict].line),
      }),
  );
});

// The System's words over the bag, with the way to where they point.
function characterMessage(character, busy) {
  if (busy) return [busyText(character)];
  if (character.freePoints > 0 && isUnlocked('stats')) {
    return [
      t('Masz {count} {points} statystyk. Rozdziel je w Statystykach.', {
        count: formatNumber(character.freePoints),
        points: plural(character.freePoints, 'wolny punkt', 'wolne punkty', 'wolnych punktów'),
      }),
      systemLink('#/postac/statystyki', t('Rozdziel punkty')),
    ];
  }
  return [
    t('Doświadczenie: {xp} / {max}. Do poziomu {level} zostało ok. {time} eksploracji.', {
      xp: formatNumber(character.xp),
      max: formatNumber(character.xpToNext),
      level: character.level + 1,
      time: formatHours(character.hoursToNext),
    }),
  ];
}
