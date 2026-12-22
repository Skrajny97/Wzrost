// The Targowisko in the Osada (src/server/market.js, questions 237–242): the
// players' offers as auctions, the character's own offers with "Wystaw" and
// what waits to be collected, the residents' offers: the merchant's goods
// of the day and the wandering trader on his day of the week, and the
// Rejestr of the character's trade. The players' offers have filters for
// the character ("Wszystko", "Dla mnie", "Licytuję") with the categories
// under them, and the goods to put up filters by category. The search over
// the players' offers is the server's (browseOffers in the engine), over
// all of them, a page at a time (a player's remarks passed on by the
// author, 11.11.2026: "za chwilę każdy będzie wystawiał coś i strasznie
// ciężko będzie coś znaleźć"): the kinds of goods as tabs of their own, the
// class an item is for, who of the character's own can put it on, the
// rarity and the order by price.
//
// The Osada's place screen mounts the panel once and keeps it while it
// redraws itself, so a redraw never asks the server again.
//
// The price sheet of "Wystaw" opens from the bag's cards too, with their
// goods chosen ("Wystaw na Targowisku", bagListing; a player's proposal
// passed on by the author, 27.11.2026).
//
// An offer goes up as an auction, with "Kup teraz" beside if its seller
// wants, or with "Kup teraz" alone (the author, 22.12.2026: „włączyć możliwość
// sprzedawania na zasadzie tylko Kup teraz, bez licytacji”), and a stack
// then by the piece too, at a price of its own (a player's idea, the
// author: „pozwalaniu z pozycji sprzedającego włączyć opcje kupowania po
// sztuce”): "Kup sztuki" takes as many as the buyer wants (piecesSheet),
// "Kup całość" all that is left.
//
// Talia Systemu's cards too, where the game has them (`market.cards`;
// DECISIONS.md, "Karty Talii: Skrzynia Konta, Targowisko i Wymiana"): their
// copies go up and are bought as goods, with tabs of their own, each offer
// with the card's small picture and its face under a tap, with the level
// the buyer has it at. Their words come from the data (cards.json
// texts.goods), with the Targowisko's answer.

import { herbSprite, itemSprite, mineralSprite, pantrySprite, potionSprite, scrollArt } from '../art.js';
import { ALL, BIDDING, FOR_ME, categoriesOf, goodsCategory, inCategory, shownCategory } from '../categories.js';
import { cardFace, cardThumb } from '../cards.js';
import { materialIcon } from '../craft-table.js';
import { fill, h, icon } from '../dom.js';
import { countOf, dateTimeFormat, formatDecimal, formatNumber, tradePace } from '../format.js';
import { t } from '../i18n.js';
import { itemIcon } from '../icons.js';
import { pickList } from '../pick-list.js';
import { powerBox, simpleMode } from '../power.js';
import { buyPanel, goldPrice, shopTiles } from '../shop-tiles.js';
import { call, serverNow, state } from '../state.js';
import { closeSheet, confirmAction, howItWorks, openSheet, systemPanel, toast, withButton } from '../ui.js';
import { bareCompare, bareOf, bareTitle, classFits, classLines, compareTable, gemFold, itemSummary, itemTitleParts, levelLocked, levelLockText, propertyLines, starsLine, upgradeBadge } from './character.js';

// The tabs and the names of kinds and reasons below are Polish, shown
// through t(). The Rejestr of the character's trade (the author,
// 10.11.2026: "Zbudować rejestr na targowisku sprzedanych i odebranych
// przedmiotów (oraz wygranych w licytacjach)") has a tab of its own.
const TABS = [
  ['offers', 'Oferty graczy'],
  ['mine', 'Moje'],
  ['residents', 'Mieszkańcy'],
  ['log', 'Rejestr'],
];
// The filters over the players' offers (the author, 10.11.2026: "Wywalić
// aktualne filtry Targowiska i zrobić bardziej przydatne - Licytowane przeze
// mnie, Do założenia przeze mnie (czy tam moją klasę)"): what each shows when
// it holds nothing.
const OFFER_FILTERS = [
  [ALL, 'Wszystko'],
  [FOR_ME, 'Dla mnie'],
  [BIDDING, 'Licytuję'],
];
const NO_OFFERS = {
  [FOR_ME]: 'Nikt nie wystawia teraz przedmiotu, który możesz założyć.',
  [BIDDING]: 'Nie licytujesz teraz żadnej oferty.',
};
const KIND_NAMES = { herb: 'zioło', potion: 'mikstura', material: 'materiał', part: 'część', mineral: 'minerał', scroll: 'zwój' };
// A good of the Spiżarnia by what it is (the author, 18.11.2026: fish,
// crops and dishes on the Targowisko too).
const PANTRY_KINDS = { fish: 'ryba', crop: 'plon', dish: 'potrawa' };
// The same kinds as the filters name them, in their order.
// The Spiżarnia's goods put up as two (#462; the author, 18.12.2026:
// „Spiżarnia nie razem a potrawy oddzielone od składników”): the dishes,
// and the fish and crops they are cooked from; the offers' search keeps
// them together, as the server counts them.
const KIND_GROUPS = { herb: 'Zioła', potion: 'Mikstury', material: 'Materiały', part: 'Części', mineral: 'Minerały', scroll: 'Zwoje', pantry: 'Spiżarnia', dish: 'Potrawy', ingredient: 'Składniki' };
// The kinds of goods as tabs of their own under "Wszystko", items first (a
// player's remark, 11.11.2026: "osobne zakładki na mikstury, zioła i
// materiały"), each with what it holds when it holds nothing.
const KIND_TABS = [
  ['item', 'Przedmioty'],
  ['herb', 'Zioła'],
  ['potion', 'Mikstury'],
  ['material', 'Materiały'],
  ['mineral', 'Minerały'],
  ['part', 'Części'],
  // The scrolls (1061): the Kowadło's two and the Zwój Niepamięci.
  ['scroll', 'Zwoje'],
  // The Spiżarnia's fish, crops and dishes.
  ['pantry', 'Spiżarnia'],
];
const NO_KIND = {
  item: 'Nikt nie wystawia teraz przedmiotów.',
  herb: 'Nikt nie wystawia teraz ziół.',
  potion: 'Nikt nie wystawia teraz mikstur.',
  material: 'Nikt nie wystawia teraz materiałów.',
  mineral: 'Nikt nie wystawia teraz minerałów.',
  part: 'Nikt nie wystawia teraz części.',
  scroll: 'Nikt nie wystawia teraz zwojów.',
  pantry: 'Nikt nie wystawia teraz ryb, plonów ani potraw.',
};
// The order of the offers (a player's remark, 11.11.2026: "od najtańszych i
// od najdroższych"): the soonest to end first, as before, or by the price
// of a piece; and the newest offers first (17.11.2026: „sortowanie od
// najnowszych dodanych”). The choice stays on the device, as the bag's order.
const SORTS = [
  ['ends', 'Kończące się'],
  ['cheap', 'Najtańsze'],
  ['dear', 'Najdroższe'],
  ['new', 'Najnowsze'],
];
// Over the items also by their level (a player's wish passed on by the
// author, 22.12.2026: „oprócz ceny i czasu dać jeszcze po lvlu”).
const LEVEL_SORTS = [
  ['high', 'Poziom ↓', 'Od najwyższego poziomu'],
  ['low', 'Poziom ↑', 'Od najniższego poziomu'],
];
const ALL_SORTS = [...SORTS, ...LEVEL_SORTS];
const SORT_KEY = 'insight-market-sort';
function savedSort() {
  try {
    const saved = localStorage.getItem(SORT_KEY);
    return ALL_SORTS.some(([id]) => id === saved) ? saved : 'ends';
  } catch {
    return 'ends';
  }
}
function saveSort(sort) {
  try {
    localStorage.setItem(SORT_KEY, sort);
  } catch {
    // The order then lasts for this visit only.
  }
}
// How "Wystaw" puts an offer up (22.12.2026): the last choice of the player
// stays on the device, as the order of the offers does.
const WAYS = [
  ['auction', 'Licytacja'],
  ['fixed', 'Tylko „Kup teraz”'],
];
const WAY_KEY = 'insight-market-way';
const PIECES_KEY = 'insight-market-pieces';
// The levels of the items looked for, kept the same way: "mine" for "Na mój
// poziom", "40-80" for from and to (either may be missing), or nothing.
const LEVEL_KEY = 'insight-market-level';
function kept(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function keep(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // The choice then lasts for this sheet only.
  }
}
function savedLevel() {
  const saved = kept(LEVEL_KEY);
  const [, from, to] = /^(\d*)-(\d*)$/.exec(saved ?? '') ?? [];
  return { level: saved === 'mine' ? 'mine' : null, from: Number(from) || null, to: Number(to) || null };
}
const saveLevel = ({ level, from, to }) => keep(LEVEL_KEY, level ?? (from || to ? `${from ?? ''}-${to ?? ''}` : ''));
const REASONS = { won: 'wygrana licytacja', bought: 'kupione', returned: 'wraca do Ciebie', sold: 'zapłata za sprzedaż' };
// The cards of Talia Systemu as the Targowisko's last answer brings them:
// the copies of each the character has (`have`, by "kind:id"), the top
// level and the words of the data; null where the game has no cards.
let cards = null;
const isCardKind = (kind) => kind === 'card' || kind === 'effect-card';
const cardWord = (key) => cards?.texts?.[key] ?? '';
const filled = (text, vars) => String(text ?? '').replace(/\{(\w+)\}/g, (whole, name) => (Object.hasOwn(vars, name) ? String(vars[name]) : whole));
// The cards' tab and filter, effect cards under it too (kindTab in the
// engine), and the word of each kind of card in a line.
const cardKinds = () => (cards ? [{ id: 'card', name: cardWord('marketTab'), none: cardWord('marketNone') }] : []);
const CARD_WORDS = { card: 'kind', 'effect-card': 'effectKind' };
const kindName = (kind) => (KIND_NAMES[kind] ? t(KIND_NAMES[kind]) : CARD_WORDS[kind] ? cardWord(CARD_WORDS[kind]) : null);
// A good's category among the goods to put up: an effect card's the cards'.
const sellCategory = (goods) => (goods.kind === 'effect-card' ? 'card' : goods.kind === 'pantry' ? (goods.group === 'dish' ? 'dish' : 'ingredient') : goodsCategory(goods));
// What a stack is: its kind, or what a good of the Spiżarnia is.
const goodsKind = (goods) => (goods.kind === 'pantry' ? t(PANTRY_KINDS[goods.group] ?? 'Spiżarnia') : kindName(goods.kind));
const rarityOf = (id) => state.content?.rarities?.find((rarity) => rarity.id === id);

// What a piece of each good went for on the Targowisko lately (a player's
// idea passed on by the author, 15.12.2026: the average price of herbs,
// potions and goods; getMarketAverages on the server): { days, prices: {
// "kind:key": { gold, pieces } } }, null until it comes. It is asked when
// the Targowisko or a price sheet opens, at most once in ten minutes.
let averages = null;
let averagesAt = 0;
let averagesAsked = null;
const AVERAGES_FOR = 10 * 60000;
function loadAverages() {
  if (averages && Date.now() - averagesAt < AVERAGES_FOR) return Promise.resolve(averages);
  averagesAsked ??= call('GET', '/api/market/averages')
    .then((answer) => {
      averages = answer;
      averagesAt = Date.now();
      return answer;
    })
    .finally(() => {
      averagesAsked = null;
    });
  return averagesAsked;
}
// A good's average price for a piece, in a line: on an offer and over the
// goods to put up, or longer, with the pieces sold, on the price sheet
// (`full`). None for an item to put on, nor before the averages come.
function averageText(goods, full = false) {
  if (!averages?.prices || goods.kind === 'item') return null;
  const { days } = averages;
  const sold = averages.prices[`${goods.kind}:${goods.key}`];
  if (!sold) return full ? t('Średnia cena na Targowisku z {days} dni: brak sprzedaży.', { days }) : t('Średnia cena z {days} dni: brak sprzedaży', { days });
  const gold = formatDecimal(Math.round((sold.gold / sold.pieces) * 10) / 10);
  return full
    ? t('Średnia cena na Targowisku z {days} dni: {gold} zł za sztukę (sprzedano {count} szt.).', { days, gold, count: formatNumber(sold.pieces) })
    : t('Średnia cena z {days} dni: {gold} zł za sztukę', { days, gold });
}
// A rarity's name for the goods: a card's in its form for a card ("karta
// mityczna").
const rarityName = (goods, rarity) => (isCardKind(goods.kind) ? (rarity?.forms?.f ?? rarity?.name) : rarity?.name);

// What is left until `at`: "2 dni 5 h", "5 h 12 min", "12 min".
function left(at) {
  const minutes = Math.ceil(Math.max(0, at - serverNow()) / 60000);
  if (minutes <= 0) return t('chwilę');
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  if (days > 0) return `${countOf(days, 'dzień', 'dni', 'dni')} ${hours % 24} h`;
  return hours > 0 ? `${hours} h ${minutes % 60} min` : `${minutes} min`;
}

// A stack's picture by its kind.
export function stackArt(goods, size = 24) {
  if (goods.kind === 'herb') return herbSprite(goods.key) ?? icon('leaf', { size });
  if (goods.kind === 'potion') return potionSprite(goods.key) ?? icon('flask', { size });
  if (goods.kind === 'material') return materialIcon(goods.material, size);
  if (goods.kind === 'part') return materialIcon(goods.key, size);
  if (goods.kind === 'mineral') return mineralSprite(goods.key) ?? icon('ore', { size });
  if (goods.kind === 'scroll') return scrollArt(goods.key, size);
  if (goods.kind === 'pantry') return pantrySprite(goods.key) ?? icon('fish', { size });
  if (isCardKind(goods.kind)) return goods.face ? cardThumb(goods.face) : icon('star', { size });
  return icon('coin', { size });
}

// A stack, or a parcel's gold, in one line; `meta` in place of its kind,
// as a price.
function stackLine(goods, { count = true, meta } = {}) {
  const rarity = rarityOf(goods.rarity);
  const name = goods.kind === 'gold' ? t('{gold} zł', { gold: formatNumber(goods.count) }) : count ? `${goods.name} ×${formatNumber(goods.count)}` : goods.name;
  return h(
    'span',
    { class: 'item-summary-art market-goods' },
    h('span', { class: 'potion-pick-art' }, stackArt(goods)),
    h(
      'span',
      { class: 'item-summary' },
      h('span', { class: 'item-name', vars: rarity ? { '--rarity': rarity.color } : {}, text: name }),
      goods.kind !== 'gold' && h('span', { class: 'item-meta', text: meta ?? [goodsKind(goods), rarityName(goods, rarity)].filter(Boolean).join(' · ') }),
    ),
  );
}

// How many of a stack's goods the character already has.
function owned(goods) {
  const character = state.character;
  if (goods.kind === 'herb') return character.herbs?.find((one) => one.id === goods.key)?.count ?? 0;
  if (goods.kind === 'potion') return character.potions?.find((one) => one.id === goods.key)?.count ?? 0;
  if (goods.kind === 'material') return character.crafting?.materials.find((one) => one.key === goods.key)?.count ?? 0;
  if (goods.kind === 'part') return character.crafting?.parts.find((one) => one.id === goods.key)?.count ?? 0;
  if (goods.kind === 'mineral') return character.minerals?.find((one) => one.id === goods.key)?.count ?? 0;
  if (goods.kind === 'scroll') return character.scrollGoods?.find((one) => one.id === goods.key)?.count ?? 0;
  if (goods.kind === 'pantry') return character.pantry?.find((one) => one.id === goods.key)?.count ?? 0;
  if (isCardKind(goods.kind)) return cards?.have?.[`${goods.kind}:${goods.key}`] ?? 0;
  return 0;
}

// A card's facts: its face, the level the character has it at, and that
// copies from others raise its level but fill no Encyklopedia.
function cardFacts(goods) {
  const have = owned(goods);
  return [
    goods.face && h('div', { class: 'chest-card-show' }, cardFace(goods.face)),
    h(
      'ul',
      { class: 'item-properties' },
      h('li', { text: have > 0 ? filled(cardWord('marketHave'), { level: Math.min(cards?.maxLevel ?? have, have), count: formatNumber(have) }) : cardWord('marketHaveNone') }),
      h('li', { class: 'muted', text: cardWord('rule') }),
    ),
  ];
}

// What a stack's card tells: its description, a dish's meal, what the
// scrapper (or the innkeeper, for the Spiżarnia's goods) pays for a piece,
// the Zielarstwo level that gathers a herb, the Górnictwo level that digs
// a gem or an ore, and how many the character has.
export function goodsFacts(goods) {
  if (isCardKind(goods.kind)) return cardFacts(goods);
  return [
    goods.description && h('p', { class: 'sheet-text', text: goods.description }),
    h(
      'ul',
      { class: 'item-properties' },
      // What it gives first: a dish's meal, a gem's or an ore's use, what a
      // herb, a fish or a crop goes into (the author, 18.11.2026: „MIAŁO
      // BYĆ CO DAJE TO A NIE OPIS”). The innkeeper Zbylut, not the
      // scrapper, buys the Spiżarnia's goods.
      goods.bonus && h('li', { class: 'goods-gives', text: t('Posiłek: {bonus} przez 4 godziny wypraw.', { bonus: goods.bonus }) }),
      goods.effect && h('li', { class: 'goods-gives', text: goods.effect }),
      goods.uses?.length > 0 && h('li', { class: 'goods-gives', text: t('Składnik: {list}.', { list: goods.uses.join(', ') }) }),
      goods.scrap !== undefined &&
        goods.scrap !== null &&
        h('li', { class: 'item-price', text: goods.kind === 'pantry' ? t('U karczmarza: {gold} złota za sztukę', { gold: formatDecimal(goods.scrap) }) : t('U złomiarza: {gold} złota za sztukę', { gold: formatDecimal(goods.scrap) }) }),
      goods.gatherLevel && h('li', { text: t('Do zebrania w Zielarstwie od poziomu {level}.', { level: goods.gatherLevel }) }),
      goods.mineLevel && h('li', { text: t('Do wydobycia w Górnictwie od poziomu {level}.', { level: goods.mineLevel }) }),
      h('li', { text: t('Masz: {count} szt.', { count: formatNumber(owned(goods)) }) }),
    ),
  ];
}

// What a stack is, in a line under its name: its kind and rarity.
export const goodsMeta = (goods) => [goodsKind(goods), rarityName(goods, rarityOf(goods.rarity))].filter(Boolean).join(' · ');

// A stack's rarity's colour, for its frame, or null.
export const goodsColor = (goods) => rarityOf(goods.rarity)?.color ?? null;

// A stack's card (the author: "bym mogl kliknac przedmiot i go sprawdzić u
// kupca"): its picture, what it is and goodsFacts; `actions` below.
function goodsSheet(goods, actions = null) {
  const rarity = rarityOf(goods.rarity);
  const colour = rarity ? { '--rarity': rarity.color } : {};
  openSheet(
    h(
      'div',
      { class: 'item-details' },
      h(
        'div',
        { class: 'item-head' },
        h('span', { class: 'item-art', vars: colour }, stackArt(goods, 32)),
        h(
          'div',
          {},
          h('h2', { class: 'item-title', vars: colour, text: goods.name }),
          h('p', { class: 'item-meta', text: goodsMeta(goods) }),
        ),
      ),
      goodsFacts(goods),
    ),
    actions,
  );
}

// A stack whose card unfolds under its line at a tap, as an item's does
// (itemEntry), everywhere on the Targowisko (the author, 18.11.2026:
// „Niech tez bedzie pelny opis wszystkiego na targowisku w ten sam
// sposób”). `opened` keeps the unfolded ones by `key` through the panel's
// redraws; `under` stands under its name, as what the scrapper pays: a line
// or several (with the average price).
function stackEntry(goods, key, opened, { under = null } = {}) {
  const lines = [under].flat().filter(Boolean);
  return h(
    'details',
    { class: 'profile-item', open: opened.has(key), onToggle: (event) => (event.currentTarget.open ? opened.add(key) : opened.delete(key)) },
    h(
      'summary',
      {},
      lines.length > 0 ? h('span', { class: 'market-pick-goods' }, stackLine(goods), lines.map((text) => h('span', { class: 'muted market-scrap', text }))) : stackLine(goods),
    ),
    goodsFacts(goods),
  );
}

// A stack in one line that opens its card under a tap (Jagna's herbs too).
export const stackButton = (goods, options, actions) =>
  h('button', { type: 'button', class: 'market-goods-button', 'aria-label': t('{name}: szczegóły', { name: goods.name }), onClick: () => goodsSheet(goods, actions?.()) }, stackLine(goods, options));

// An item to buy, its properties under a tap with the comparison to the
// one the character wears in its slot (the author: "jak klikamy dany
// przedmiot to nie tylko pojawiają się dane przedmiotu, ale i otwiera
// porównywarka z aktualnym przedmiotem"), and when the character can wear
// it: from its Tier and its own level (the level lock), as every item.
// `opened` keeps the unfolded ones by `key` through the panel's redraws.
// The Salon Gier shows its prizes so too. `notes: false` leaves out when
// the character can wear it, as the Rejestr's goods already traded.
// `wearers` (the server's, wearersOf in the engine) names the companions
// of `team` who can put it on now: the card
// compares it with what each of them wears there too (a player's remark
// passed on by the author, 11.11.2026), the one shopped for (`first`, "Dla
// mnie" for a companion) before the character, whose notes then say
// nothing. With `wearFrom` (the server's, wearFromOf), from when each of the
// others can, the frame of who can wear it stands over the comparisons
// (wearersFrame). `under` stands under its name, folded or not, as what the
// scrapper pays for an item put up (listSheet). In the simplified mode
// (1690 A) the item's Moc for each of them in place of the comparisons,
// which wait under "Szczegóły", asked of the server by `power` as the card
// unfolds (powerBox). With `fold: false` the card's body alone, unfolded,
// under a head of its own (a shop's good open under its tile, #429).
export function itemEntry(item, key, opened, { notes: noted = true, wearers = null, wearFrom = null, team = [], first = 'me', under = null, power = null, fold = true } = {}) {
  const character = state.character;
  const usable = classFits(item, character);
  const worn = character.equipment?.[item.slot] ?? null;
  const own = first === 'me';
  const notes = [
    noted && own && !usable && t('Twoja klasa nie może go używać.'),
    noted && own && character.classLevel < (item.classLevel ?? 1) && t('Założysz go od poziomu klasy {level}.', { level: item.classLevel }),
    noted && own && usable && levelLocked(item, character) && levelLockText(item),
  ].filter(Boolean);
  const companions = (wearers ?? []).map((id) => team.find((companion) => companion.id === id)).filter(Boolean);
  const chosen = companions.find((companion) => companion.id === first);
  const others = companions.filter((companion) => companion !== chosen);
  // "Bez ulepszeń" over the comparisons where the item or one of those it is
  // set beside has an upgrade (bareCompare; a player through the author,
  // 15.12.2026), each table then with the numbers without them.
  const wornBy = (companion) => companion.wear.find((place) => place.slot === item.slot)?.item ?? null;
  const beside = [usable && worn, ...companions.map(wornBy)].filter(Boolean);
  const upgraded = beside.length > 0 && [item, ...beside].some((one) => one.upgrade > 0);
  const compared = bareCompare(
    (off) => [
      chosen && companionCompare(chosen, item, off),
      usable &&
        (worn
          ? compareTable(bareOf(item, off), bareOf(worn, off), off ? { title: bareTitle(t('Porównanie z założonym')) } : {})
          : h('p', { class: 'muted', text: t('W miejscu „{slot}” postać nic teraz nie nosi.', { slot: item.slotName }) })),
      others.map((companion) => companionCompare(companion, item, off)),
    ],
    upgraded,
  );
  const properties = h(
    'ul',
    { class: 'item-properties' },
    // Its numbers and the gem set in it, as on the item's own card: with
    // a gem, each number without it and with it (906 B).
    propertyLines(item),
    item.gem && gemFold(item.gem),
    // The Zaklinaczka's stars, which stay with the item (1184 A).
    item.stars > 0 && starsLine(item),
    classLines(item),
    // Raised by the Kowal, once per item: a buyer sees it before buying
    // (the author, 12.11.2026).
    item.raised && h('li', { class: 'item-classes', text: t('Żelisław już przekuł go na wyższą rzadkość: drugi raz się nie da.') }),
    item.price !== undefined && h('li', { class: 'item-price', text: t('U złomiarza: {gold} złota', { gold: formatNumber(item.price) }) }),
  );
  // Its numbers too wait under "Szczegóły" then, as on the bag's card
  // (simpleHead); an item that neither the character nor any of them can
  // put on keeps them in sight, as the bag's does.
  const moc = power && simpleMode() && (usable || companions.length > 0) ? powerBox(power, { team, first, details: [properties, compared] }) : null;
  const notesShown = notes.map((note) => h('p', { class: 'region-warning trade-note', text: note }));
  if (!fold) {
    moc?.start();
    return [!moc && properties, wearersFrame(team, wearers, wearFrom), moc ? moc.box : compared, notesShown];
  }
  if (moc && opened.has(key)) moc.start();
  return [
    h(
      'details',
      {
        class: 'profile-item',
        open: opened.has(key),
        onToggle: (event) => {
          if (!event.currentTarget.open) return opened.delete(key);
          opened.add(key);
          moc?.start();
        },
      },
      h('summary', {}, under ? h('span', { class: 'market-pick-goods' }, itemSummary(item, { tier: true }), h('span', { class: 'muted market-scrap', text: under })) : itemSummary(item, { tier: true })),
      !moc && properties,
      wearersFrame(team, wearers, wearFrom),
      moc ? moc.box : compared,
    ),
    notesShown,
  ];
}

// Names in a sentence: "A", "A i B", "A, B i C".
const listNames = (names) => (names.length === 1 ? names[0] : t('{first} i {last}', { first: names.slice(0, -1).join(', '), last: names.at(-1) }));

// From when a companion can wear an item, in brackets after its name
// (companionWearFrom in the engine): the class level of the item's Tier (or
// of the form that takes its kind), the level the lock asks for, or both.
function wearFromText(from) {
  const parts = [
    from.classLevel && t('od {level}. poziomu klasy', { level: from.classLevel }),
    from.level && t('od {level}. poziomu postaci albo klasy', { level: from.level }),
  ].filter(Boolean);
  return parts.length > 0 ? listNames(parts) : null;
}

// Who of the character's companions can wear an item, in a frame of its own
// on the item's card (the author, 1.12.2026: „Nie widać co może założyć
// jakiś towarzysz niech będzie, że na Targowisku przy przedmiotach
// konkretnych wyświetla się co może założyć dany towarzysz. Taka osobna
// ramka po kliknieciu danej ikonki przedmiotu "Może założyć: x i y"”; a
// player asked from which class level his companion would wear an item on
// offer): „Może założyć:” those who can now (`wearers`), „Jeszcze nie:”
// those who cannot yet, those of the same "from when" together, and „Nie
// dla klasy:” those whose class never can, each with its class (`wearFrom`,
// wearFromOf in the engine). A line with nobody in it stays out. None
// without companions, nor without `wearFrom` (the Rejestr's goods, the
// Salon Gier's prizes). `open(event, companion)`: each name of those who can
// wear it now a link that does it (a bag item's card, openCompanionFor).
export function wearersFrame(team, wearers, wearFrom, { open = null } = {}) {
  if (!Array.isArray(wearFrom) || team.length === 0) return null;
  const wearing = team.filter((companion) => wearers?.includes(companion.id));
  const now = wearing.map((companion) => companion.name);
  const later = new Map();
  const never = [];
  for (const from of wearFrom) {
    const companion = team.find((one) => one.id === from.id);
    if (!companion) continue;
    if (from.never) {
      never.push(`${companion.name} (${companion.className})`);
      continue;
    }
    const when = wearFromText(from);
    later.set(when, [...(later.get(when) ?? []), companion.name]);
  }
  const notYet = [...later].map(([when, names]) => (when ? `${listNames(names)} (${when})` : listNames(names)));
  // „Może założyć:” in the companions' colour, as the corners around such an
  // item in the bag (the author, 2.12.2026: „niech tego samego koloru będzie
  // info wszędzie że Towarzysz może założyć”); the other two in the System's.
  const lines = [
    now.length > 0 && [t('Może założyć:'), open ? linkedNames(wearing, open) : listNames(now), ' market-wearers-label--now'],
    notYet.length > 0 && [t('Jeszcze nie:'), notYet.join(', '), ''],
    never.length > 0 && [t('Nie dla klasy:'), listNames(never), ''],
  ].filter(Boolean);
  if (lines.length === 0) return null;
  return h(
    'div',
    { class: 'market-wearers', role: 'group', 'aria-label': t('Kto z towarzyszy założy ten przedmiot') },
    lines.map(([label, names, mark]) => h('p', { class: 'market-wearers-line' }, h('span', { class: `market-wearers-label${mark}`, text: label }), ' ', names)),
  );
}

// Companions' names as listNames joins them, each a button for `open`.
function linkedNames(companions, open) {
  const links = companions.map((companion) => h('button', { type: 'button', class: 'market-wearers-link', text: companion.name, onClick: (event) => open(event, companion) }));
  if (links.length === 1) return links;
  const [before, between, after] = t('{first} i {last}', { first: '\u0001', last: '\u0002' }).split(/[\u0001\u0002]/);
  const first = links.slice(0, -1).flatMap((link, index) => (index === 0 ? [link] : [', ', link]));
  return [before, ...first, between, links.at(-1), after].filter((part) => part !== '');
}

// An item beside what a companion who can put it on wears in its slot, as
// the companion's page compares them (companion-page.js); the Skrzynia
// Gildii's cards too (guild-chest.js). `off`: both without their upgrades
// ("Bez ulepszeń", bareCompare).
export function companionCompare(companion, item, off = false) {
  const worn = companion.wear.find((place) => place.slot === item.slot)?.item ?? null;
  const title = t('Porównanie z tym, co nosi {name}', { name: companion.name });
  return worn
    ? compareTable(bareOf(item, off), bareOf(worn, off), { title: off ? bareTitle(title) : title, wornLabel: t('Nosi'), counted: {} })
    : h('p', { class: 'muted', text: t('W tym miejscu {name} nic teraz nie nosi.', { name: companion.name }) });
}

// The categories of goods in their order: the items by their slot, named as
// in the data (data/slots.json), then the stacks by their kind.
const goodsCategories = () => [
  ...state.content.slots.map(({ id, name }) => ({ id, name })),
  ...Object.entries(KIND_GROUPS).map(([id, name]) => ({ id, name: t(name) })),
  ...cardKinds().map(({ id, name }) => ({ id, name })),
];

// Chips over a long list of goods that show one category of them at a time
// (the author: "filtracja potrzebna w targowisku zeby szukac itemy po
// kategoriach, bo jak jest duzo w plecaku to lista przytłaczająca"):
// "Wszystko" first, then each category with something in the list, with how
// many; no chips while there is only one. `filter.id` keeps the choice
// through the panel's redraws and the sheet opened again, and gives way to
// "Wszystko" once its category is empty. `draw` makes the list of the goods
// shown, drawn anew in place under the chips.
function filtered(entries, categoryOf, filter, draw) {
  const categories = categoriesOf(entries, categoryOf, goodsCategories());
  filter.id = shownCategory(filter.id, categories);
  const list = h('div', { class: 'market-filtered' }, draw(inCategory(entries, categoryOf, filter.id)));
  if (categories.length < 2) return list;
  const options = [{ id: ALL, name: t('Wszystko'), count: entries.length }, ...categories];
  const chips = options.map(({ id, name, count }) =>
    h(
      'button',
      {
        type: 'button',
        class: 'market-filter',
        'aria-pressed': String(id === filter.id),
        onClick: (event) => {
          if (id === filter.id) return;
          filter.id = id;
          chips.forEach((chip, index) => chip.setAttribute('aria-pressed', String(options[index].id === id)));
          // A sheet keeps its height for a shorter list, so that the chips
          // stay where the finger is.
          const body = event.currentTarget.closest('.sheet-body');
          if (body) body.style.minHeight = `${body.parentElement.clientHeight}px`;
          fill(list, draw(inCategory(entries, categoryOf, id)));
        },
      },
      name,
      ' ',
      h('span', { class: 'market-filter-count', text: formatNumber(count) }),
    ),
  );
  return [h('div', { class: 'market-filters', role: 'group', 'aria-label': t('Kategoria towaru') }, chips), list];
}

// A whole number typed into a sheet, from `least` to `most`; an optional
// one may stay empty.
export function numberField(id, label, value, least, most) {
  const input = h('input', { type: 'number', id, class: 'trade-number', min: String(least), max: String(most), step: '1', inputmode: 'numeric', value: value === null ? '' : String(value) });
  const element = h('div', { class: 'trade-field' }, h('label', { for: id, class: 'trade-field-label', text: label }), input);
  const read = (optional = false) => {
    const raw = input.value.trim();
    if (optional && raw === '') return null;
    const number = Number(raw);
    if (raw === '' || !Number.isInteger(number) || number < least || number > most) throw new Error(t('{label}: wpisz od {least} do {most}.', { label, least: formatNumber(least), most: formatNumber(most) }));
    return number;
  };
  return { element, input, read };
}

// What the scrapper pays for the goods, under their name while the player
// chooses what to put up (the author: "Niech przy wyborze czegoś do
// wystawienia na licytacji pokazuje za ile dany przedmiot idzie u
// złomiarza"); goods he does not buy, as parts, show nothing.
// The Spiżarnia's goods go to the innkeeper Zbylut instead (`innkeeper`).
const scrapText = (price, each = false, innkeeper = false) =>
  typeof price === 'number'
    ? innkeeper
      ? t('U karczmarza: {gold} zł za sztukę', { gold: formatDecimal(price) })
      : each
        ? t('U złomiarza: {gold} zł za sztukę', { gold: formatDecimal(price) })
        : t('U złomiarza: {gold} zł', { gold: formatDecimal(price) })
    : null;

// How long an offer may last and what the Targowisko takes of a sale, over
// the goods to put up; `numbers`: the Targowisko's (listingNumbers on the
// server).
const listingText = (numbers) =>
  t('Ofertę wystawisz na {hours}. Przy sprzedaży Targowisko bierze {fee}% ceny.', {
    hours: `${numbers.minHours}–${countOf(numbers.hours, 'godzinę', 'godziny', 'godzin')}`,
    fee: formatDecimal(numbers.fee * 100),
  });

// The auction's length, an hour a step from the shortest to the longest
// (the author: "Czas licytacji powinien moc byc do wyboru od 1h do 24h po
// godzinie suwak sie przesuwający"). It starts at the usual longest, 24 h,
// also when the Kompania Kupców lets the character go on longer (592), or
// at `start` (the hours of the offer put up again).
function hoursPicker({ minHours, hours: longest, usualHours }, start = null) {
  let hours = Math.min(longest, Math.max(minHours, start ?? usualHours ?? longest));
  const text = (value) => `${formatNumber(value)} h`;
  const value = h('output', { class: 'duration-value', 'aria-live': 'off' });
  const slider = h('input', {
    type: 'range',
    class: 'duration-slider',
    min: minHours,
    max: longest,
    step: 1,
    value: hours,
    'aria-label': t('Czas licytacji'),
    onInput: () => set(Number(slider.value)),
  });
  const stepButton = (sign, label) =>
    h('button', { type: 'button', class: 'button button--world duration-step', 'aria-label': label, text: sign < 0 ? '−' : '+', onClick: () => set(hours + sign) });
  const less = stepButton(-1, t('Krócej'));
  const more = stepButton(1, t('Dłużej'));
  function set(next) {
    hours = Math.min(longest, Math.max(minHours, next));
    slider.value = String(hours);
    slider.setAttribute('aria-valuetext', countOf(hours, 'godzina', 'godziny', 'godzin'));
    slider.style.setProperty('--fill', `${((hours - minHours) / Math.max(1, longest - minHours)) * 100}%`);
    value.textContent = text(hours);
    less.disabled = hours === minHours;
    more.disabled = hours === longest;
  }
  set(hours);
  const title = h('span', { class: 'duration-title' }, t('Czas licytacji'));
  const element = h(
    'div',
    { class: 'duration-picker' },
    h('p', { class: 'duration-head' }, title, value),
    h('div', { class: 'duration-row' }, less, slider, more),
    h('p', { class: 'duration-scale', 'aria-hidden': 'true' }, h('span', { text: text(minHours) }), h('span', { text: text(longest) })),
  );
  // An offer without bidding has a time of its own name.
  const name = (text) => {
    title.textContent = text;
    slider.setAttribute('aria-label', text);
  };
  return { element, read: () => hours, name };
}

// The second step of "Wystaw": the goods chosen, their count for a stack, how
// they go up (WAYS), the prices and how long. An auction has a starting
// price and, if the seller wants, "Kup teraz"; "Tylko „Kup teraz”" one
// price, and for a stack „Sprzedawaj też na sztuki”: the price of a piece
// and, if the seller wants, one of the whole, with what a piece comes to in
// it and a word when the pieces alone are cheaper. `numbers`: the
// Targowisko's (its own answer, or the character's `market` for the bag);
// `send(button, body)` puts the offer up. From the bag (bagListing) the
// sheet comes without the Targowisko's list of goods, so `intro` says over
// the fields what that list says (how long and what the Targowisko takes),
// and a stack starts at the pieces chosen on its card (`pieces`), not all
// of them. `opened` keeps a card's face unfolded, as the panel does.
// `again`: goods back from an offer put up again from their parcel
// ("Wystaw ponownie"), whole, with that offer's prices and hours filled in
// (a player's idea passed on by the author, 7.12.2026: „wystaw ponownie”).
export function priceSheet(goods, numbers, { send, intro = false, pieces = goods.count, opened = new Set(), again = null }) {
  const { maxPrice } = numbers;
  const first = Math.min(goods.count, Math.max(1, pieces));
  const count =
    goods.kind === 'item' || again
      ? null
      : numberField('market-count', t('Ile sztuk (masz {count})', { count: formatNumber(goods.count) }), first, 1, goods.count);
  const againFixed = Boolean(again) && again.buyNow !== null && again.startPrice >= again.buyNow;
  let way = again ? (againFixed ? 'fixed' : 'auction') : kept(WAY_KEY) === 'fixed' ? 'fixed' : 'auction';
  let byPiece = again ? Boolean(again.piecePrice) : kept(PIECES_KEY) === 'on';
  const auction = againFixed ? null : again;
  const start = numberField('market-start', t('Cena wywoławcza (zł)'), auction?.startPrice ?? null, 1, maxPrice);
  const now = numberField('market-buy-now', t('„Kup teraz” (zł, może zostać puste)'), auction?.buyNow ?? null, 1, maxPrice);
  const fixed = numberField('market-price', t('Cena (zł)'), againFixed ? again.buyNow : null, 1, maxPrice);
  const piece = numberField('market-piece', t('Cena za sztukę (zł)'), again?.piecePrice ?? null, 1, maxPrice);
  const all = numberField('market-whole', t('Cena za całość (zł, może zostać puste)'), again?.piecePrice ? again.buyNow : null, 1, maxPrice);
  const length = hoursPicker(numbers, again?.hours ?? null);
  // A stack put up again goes whole: its count in the title.
  const whole = again && goods.kind !== 'item' && goods.count > 1;
  const scrap = scrapText(goods.scrap, goods.kind !== 'item', goods.kind === 'pantry');
  // What a piece went for lately (averageText), filled in when the averages
  // come, as from the bag they may not have yet.
  const averageNow = averageText(goods, true);
  const average = goods.kind !== 'item' && h('p', { class: 'muted market-average', text: averageNow ?? '', hidden: !averageNow });
  if (average && !averages) {
    loadAverages()
      .then(() => {
        average.textContent = averageText(goods, true) ?? '';
        average.hidden = !average.textContent;
      })
      .catch(() => {});
  }
  // A card: its line, its face under a tap (as on the offers), and the
  // decks its last copies put up leave incomplete (as the Skrzynia Konta
  // says).
  const card = isCardKind(goods.kind);
  const decks = card ? (goods.decks ?? []).map((deck) => (deck.name ? `„${deck.name}”` : String(deck.slot))) : [];
  const warn =
    decks.length > 0 &&
    h('p', {
      class: 'region-warning chest-card-warn',
      text: decks.length > 1 ? filled(cardWord('putDecks'), { decks: decks.join(', ') }) : filled(cardWord('putDeck'), { deck: decks[0] }),
    });
  if (warn && count) {
    const check = () => (warn.hidden = Number(count.input.value) !== goods.count);
    count.input.addEventListener('input', check);
    check();
  }
  // How it goes up: the fields of the way chosen, the tick only over two
  // pieces or more, and what the whole comes to for a piece.
  const countNow = () => (count ? Number(count.input.value || first) : goods.count);
  const stack = goods.kind !== 'item' && goods.count > 1;
  const split = () => way === 'fixed' && stack && byPiece && countNow() > 1;
  const ways = WAYS.map(([id, label]) => h('button', { type: 'button', class: 'segmented-option', 'data-way': id, text: t(label), onClick: () => choose(id) }));
  const wayNote = h('p', { class: 'muted market-way-note' });
  const tick = h('input', {
    type: 'checkbox',
    id: 'market-by-piece',
    class: 'avoid-rare-box',
    checked: byPiece,
    onChange: () => {
      byPiece = tick.checked;
      if (!again) keep(PIECES_KEY, byPiece ? 'on' : 'off');
      show();
    },
  });
  const tickRow = h('label', { class: 'avoid-rare', for: 'market-by-piece' }, tick, h('span', { text: t('Sprzedawaj też na sztuki') }));
  const share = h('p', { class: 'muted market-share', 'aria-live': 'polite' });
  const cheaper = h('p', { class: 'region-warning market-cheaper', 'aria-live': 'polite' });
  const together = h('p', { class: 'sheet-text', text: t('Cena dotyczy wszystkich wystawionych sztuk razem.') });
  function choose(id) {
    way = id;
    if (!again) keep(WAY_KEY, id);
    show();
  }
  function tell() {
    const pieces = countNow();
    const typed = (field) => {
      const value = Number(field.input.value);
      return Number.isInteger(value) && value >= 1 ? value : null;
    };
    const one = typed(piece);
    const whole = typed(all);
    const sum = one && pieces > 1 ? one * pieces : null;
    const dearer = Boolean(whole && sum && sum < whole);
    share.textContent = dearer
      ? ''
      : whole && pieces > 1
        ? t('W całości sztuka wychodzi po {gold} zł.', { gold: formatDecimal(Math.round((whole / pieces) * 10) / 10) })
        : sum
          ? t('Bez tej ceny całość kosztuje {gold} zł.', { gold: formatNumber(sum) })
          : '';
    share.hidden = !split() || !share.textContent;
    cheaper.textContent = dearer ? t('Osobno wszystkie sztuki kosztują {gold} zł, czyli mniej niż całość. Za całość kupujący też zapłaci tylko tyle.', { gold: formatNumber(sum) }) : '';
    cheaper.hidden = !split() || !cheaper.textContent;
  }
  function show() {
    const bids = way === 'auction';
    const apart = split();
    for (const button of ways) button.setAttribute('aria-pressed', String(button.dataset.way === way));
    wayNote.textContent = bids
      ? t('Gracze podbijają cenę, a „Kup teraz” kończy licytację od razu.')
      : apart
        ? t('Bez licytacji. Każdy kupi tyle sztuk, ile chce, albo wszystko, co zostało, a cena całości maleje razem z tym, co zostało.')
        : t('Stała cena, bez licytacji.');
    start.element.hidden = !bids;
    now.element.hidden = !bids;
    tickRow.hidden = bids || !stack || countNow() < 2;
    fixed.element.hidden = bids || apart;
    piece.element.hidden = !apart;
    all.element.hidden = !apart;
    together.hidden = apart;
    length.name(bids ? t('Czas licytacji') : t('Czas oferty'));
    tell();
  }
  for (const field of [piece, all]) field.input.addEventListener('input', tell);
  count?.input.addEventListener('input', show);
  const asked = () => {
    if (way === 'auction') return { startPrice: start.read(), buyNow: now.read(true) };
    if (split()) {
      const prices = { piecePrice: piece.read(), buyNow: all.read(true) };
      if (prices.piecePrice * countNow() > maxPrice) throw new Error(t('Wszystkie sztuki razem mogą kosztować najwyżej {gold} zł. Obniż cenę za sztukę albo wystaw mniej.', { gold: formatNumber(maxPrice) }));
      return prices;
    }
    const price = fixed.read();
    return { startPrice: price, buyNow: price };
  };
  show();
  // The fields read, or what is wrong with them. A stack put up again goes
  // whole, with no count to choose (the author's screenshot, 14.12.2026:
  // „Cannot read properties of null (reading 'read')” under "Wystaw").
  const list = (event) => {
    let body;
    try {
      body = {
        kind: goods.kind,
        ...(goods.kind === 'item' ? { itemId: goods.itemId } : { key: goods.key, count: count ? count.read() : goods.count }),
        ...asked(),
        hours: length.read(),
      };
    } catch (error) {
      toast(error.message);
      return;
    }
    send(event.currentTarget, body);
  };
  // From its top, the close button in sight: the sheet before it (an
  // item's card) is often scrolled to its "Wystaw na Targowisku", and the
  // dialog kept that scroll, which hid the close button on a 320 px phone
  // (tools/layout-check.cjs, 9.12.2026).
  const dialog = openSheet(
    h('h2', { class: 'sheet-title', text: whole ? `${goods.name} ×${formatNumber(goods.count)}` : goods.name }),
    card && h('div', { class: 'market-price-card' }, stackEntry(goods, `price:${goods.kind}:${goods.key}`, opened)),
    scrap && h('p', { class: 'muted market-scrap', text: scrap }),
    average,
    intro && h('p', { class: 'sheet-text', text: listingText(numbers) }),
    h('div', { class: 'segmented market-ways', role: 'group', 'aria-label': t('Jak sprzedajesz') }, ways),
    wayNote,
    (count || whole) && together,
    count?.element,
    warn,
    tickRow,
    start.element,
    now.element,
    fixed.element,
    piece.element,
    all.element,
    share,
    cheaper,
    length.element,
    h(
      'div',
      { class: 'sheet-actions' },
      h('button', { type: 'button', class: 'button button--world', text: t('Anuluj'), onClick: closeSheet }),
      h('button', { type: 'button', class: 'button button--system', text: t('Wystaw'), onClick: list }),
    ),
  );
  dialog.scrollTop = 0;
}

// "Wystaw na Targowisku" on a card of the bag (a player's proposal passed
// on by the author, 27.11.2026: „brak możliwości wystawienia przedmiotu
// bezpośrednio z menu plecaka”): the Targowisko's own price sheet over the
// bag, with these goods chosen, wherever the character may put them up
// (its `market`: null before the Osada opens, so nothing then). With as
// many offers open as the Kompania Kupców allows, the button stands
// disabled, with why over it. `goods`: as the Targowisko's list of goods
// gives them ({ kind, itemId or key, name, count, scrap }); `pieces()`: the
// pieces of a stack its card has chosen, when it has a choice. Put up, the
// goods leave the bag at once (the answer's character) and the sheet
// closes.
export function bagListing(goods, pieces = () => goods.count) {
  const numbers = state.character?.market;
  if (!numbers) return null;
  const full = numbers.open >= numbers.limit;
  const send = (button, body) =>
    withButton(button, async () => {
      await call('POST', '/api/market/list', body);
      closeSheet();
      toast(t('Wystawione na Targowisku.'));
    });
  return [
    full && h('p', { class: 'muted', text: t('Masz już {count} ofert na Targowisku. Wystawisz więcej, gdy któraś się skończy.', { count: formatNumber(numbers.limit) }) }),
    h('button', {
      type: 'button',
      class: 'button button--world',
      disabled: full,
      text: t('Wystaw na Targowisku'),
      onClick: () => priceSheet(goods, numbers, { send, intro: true, pieces: pieces() }),
    }),
  ];
}

// The Targowisko's panel in `holder`: it loads its own data and redraws
// itself. `refresh` redraws it from what it has, as the character changes.
export function mountMarket(holder) {
  let market = null;
  const powers = new Map();
  let failure = null;
  let tab = 'offers';
  let timer = null;
  let gone = false;
  const opened = new Set();
  // The category chosen over the goods to put up, for this visit to the
  // Targowisko.
  const filters = { sellable: { id: ALL } };
  // The search over the players' offers, for this visit to the Targowisko
  // but its order (savedSort): which offers (`show`: "Wszystko", "Dla mnie"
  // or "Licytuję"), the tab of the kind of goods, the class an item is for,
  // who of the character's own shops ("Dla mnie": 'me' or a companion's
  // id), how an offer is sold (`way`: an auction or "Kup teraz" alone), the
  // Tier of an item, the rarity, the category, the order and how many offers
  // (null: a page), and the levels of the items (savedLevel), which stay
  // from visit to visit as the order does. The server answers with the
  // search as it made it (`view`), a choice with nothing left in it given way.
  const view = { show: ALL, kind: 'item', classId: null, who: 'me', way: null, tier: null, rarity: null, category: ALL, sort: savedSort(), limit: null, ...savedLevel() };
  // Whether the list is of items, which have levels.
  const ofItems = () => view.show === FOR_ME || (view.show === ALL && view.kind === 'item');
  // The search as the server takes it, in a query or an action's body.
  const asked = () => {
    const search = { show: view.show, sort: view.sort };
    if (view.show === ALL) search.kind = view.kind;
    if (view.show === ALL && view.kind === 'item' && view.classId) search.classId = view.classId;
    if (view.show === FOR_ME) search.who = view.who;
    if (view.way && view.show !== BIDDING) search.way = view.way;
    if (ofItems() && view.level) search.level = view.level;
    if (ofItems() && view.from) search.from = String(view.from);
    if (ofItems() && view.to) search.to = String(view.to);
    if (view.tier) search.tier = view.tier;
    if (view.rarity) search.rarity = view.rarity;
    if (view.category !== ALL) search.category = view.category;
    if (view.limit) search.limit = String(view.limit);
    return search;
  };
  // The answer's search over the page's: the choices that gave way.
  const answered = (made) => {
    if (made.show !== BIDDING) view.way = made.way ?? null;
    view.tier = made.tier ?? null;
    view.rarity = made.rarity;
    view.category = made.category;
    view.limit = made.limit;
    if (made.show === FOR_ME) view.who = made.who;
    if (made.show === ALL && made.kind === 'item') view.classId = made.classId;
  };
  // The answer asked for last; one overtaken by a later choice is left.
  let asks = 0;
  let searching = false;
  // The Rejestr, asked each time its tab opens: { since, limit, log }, or
  // null while on its way.
  let register = null;
  let registerFailure = null;
  // The times left on the screen, moved on each half minute in place.
  let clocks = [];
  const clock = (at) => {
    const element = h('span', { text: left(at) });
    clocks.push({ element, at });
    return element;
  };
  // An offer's goods; an item compared with what the character and each of
  // its companions who can put it on wear (among the players' offers "Dla
  // mnie" for a companion: that one first), with the frame of who of them
  // can wear it (`offer`: its `wearers` and `wearFrom`).
  // In the simplified mode each offer's item with its Moc, asked once for
  // each answer of the Targowisko (`powers`, by the offer's id, or by
  // "wanderer:" and the id of a good of the Wędrowny handlarz).
  const askedPower = (key, query) => {
    if (!powers.has(key)) {
      powers.set(
        key,
        call('GET', `/api/market/power?${query}`).catch((error) => {
          powers.delete(key);
          throw error;
        }),
      );
    }
    return powers.get(key);
  };
  const offerPower = (id) => askedPower(id, `offerId=${encodeURIComponent(id)}`);
  const wandererPower = (id) => askedPower(`wanderer:${id}`, `wanderer=${encodeURIComponent(id)}`);
  // A bag item's Moc as the bag has it (characterView), for "Wystaw": the
  // character's alone, without asking the server.
  const bagPower = (id) => {
    const character = state.character;
    const own = character.bag?.find((one) => one.id === id);
    if (!own?.power) return null;
    const worn = character.equipment?.[own.slot]?.power?.item ?? null;
    return () => Promise.resolve({ power: { now: character.combat?.power ?? 0, item: own.power.item, change: own.power.change, worn }, companions: {} });
  };
  const goodsEntry = (goods, key, offer = null) =>
    goods.kind === 'item'
      ? itemEntry(goods.item, key, opened, {
          wearers: offer?.wearers ?? null,
          wearFrom: offer?.wearFrom ?? null,
          team: market?.team ?? [],
          first: tab === 'offers' && view.show === FOR_ME ? view.who : 'me',
          power: offer ? () => offerPower(offer.id) : null,
        })
      : stackEntry(goods, key, opened);

  async function load() {
    const ask = ++asks;
    searching = true;
    try {
      const answer = await call('GET', `/api/market?${new URLSearchParams(asked())}`);
      if (ask !== asks) return;
      market = answer.market;
      powers.clear();
      cards = market.cards ?? null;
      answered(market.view);
      failure = null;
    } catch (error) {
      if (ask !== asks) return;
      searching = false;
      // With the Targowisko already on the screen, it stays and the game
      // asks again in half a minute (as the Osada does).
      if (market) {
        if (gone) return;
        render();
        clearTimeout(timer);
        timer = setTimeout(load, 30000);
        return;
      }
      failure = error;
    }
    searching = false;
    if (!gone) render();
    if (tab === 'log') loadRegister();
  }

  // A choice of the search: the controls show it at once over the list as
  // it was, dimmed, until the server's answer; "Pokaż kolejne" asks for a
  // page more of the same.
  function search(changes) {
    Object.assign(view, { limit: null }, changes);
    searching = true;
    render();
    load();
  }

  // The Rejestr, from the server anew: what ended meanwhile is in it.
  async function loadRegister() {
    try {
      register = await call('GET', '/api/market/log');
      registerFailure = null;
    } catch (error) {
      if (!register) registerFailure = error;
    }
    if (!gone && tab === 'log') render();
  }

  // An action's answer is the Targowisko after it, with the page's search;
  // `send` for a button that already waits on it (a shop's open good,
  // shop-tiles.js), `act` for any other.
  async function send(path, body, done) {
    const answer = await call('POST', path, { ...body, view: asked() });
    asks += 1;
    searching = false;
    market = answer.market;
    powers.clear();
    cards = market.cards ?? null;
    answered(market.view);
    closeSheet();
    if (done) toast(typeof done === 'function' ? done(answer) : done);
    if (!gone) render();
  }
  const act = (button, path, body, done) => withButton(button, () => send(path, body, done));

  // Reads a sheet's fields and acts, or says what is wrong with them.
  const submit = (path, read, done) => (event) => {
    let body;
    try {
      body = read();
    } catch (error) {
      toast(error.message);
      return;
    }
    act(event.currentTarget, path, body, done);
  };

  function bidSheet(offer) {
    const field = numberField('market-bid', t('Twoja oferta (zł)'), offer.minBid, offer.minBid, Math.max(offer.minBid, state.character.gold));
    openSheet(
      h('h2', { class: 'sheet-title', text: t('Licytuj') }),
      goodsEntry(offer.goods, `bid:${offer.id}`, offer),
      h(
        'p',
        { class: 'sheet-text' },
        t('Najmniej {gold} zł. Złoto odchodzi od razu. Gdy ktoś Cię przebije, wraca do Ciebie, a gdy licytacja się skończy, towar czeka w zakładce „Moje”.', { gold: formatNumber(offer.minBid) }),
      ),
      offer.buyNow && h('p', { class: 'muted', text: t('Za {gold} zł kupisz od razu przyciskiem „Kup teraz”.', { gold: formatNumber(offer.buyNow) }) }),
      field.element,
      h(
        'div',
        { class: 'sheet-actions' },
        h('button', { type: 'button', class: 'button button--world', text: t('Anuluj'), onClick: closeSheet }),
        h('button', {
          type: 'button',
          class: 'button button--system',
          text: t('Licytuj'),
          onClick: submit('/api/market/bid', () => ({ offerId: offer.id, amount: field.read() }), (answer) => t('Prowadzisz: {gold} zł.', { gold: formatNumber(answer.bid.amount) })),
        }),
      ),
    );
  }

  async function buyNow(offer, button) {
    const what = offer.goods.kind === 'item' ? offer.goods.name : `${offer.goods.name} ×${formatNumber(offer.goods.count)}`;
    const sure = await confirmAction({
      title: t('Kupić teraz?'),
      text: t('{what} za {gold} zł. Towar odbierzesz w zakładce „Moje”.', { what, gold: formatNumber(offer.buyNow) }),
      confirmLabel: t('Kup'),
    });
    if (sure) act(button, '/api/market/buy', { offerId: offer.id }, t('Kupione. Towar czeka w zakładce „Moje”.'));
  }

  // "Kup sztuki" of an offer sold by the piece: how many, typed or by the
  // buttons, up to those left and what the gold allows, with what they cost
  // together; all that is left at the price of the whole, which the sheet
  // points out when so many pieces would cost no less.
  const piecesOf = (offer, count) => (count >= offer.goods.count ? offer.buyNow : count * offer.pieces.price);
  const affordable = (offer) => (state.character.gold >= offer.buyNow ? offer.goods.count : Math.min(offer.goods.count, Math.floor(state.character.gold / offer.pieces.price)));
  // A purchase of what someone else took meanwhile: the offers asked anew.
  const buyPieces = (offer, count) =>
    send('/api/market/buy', { offerId: offer.id, count }, ({ bought }) => t('Kupione: {name} ×{count}. Towar czeka w zakładce „Moje”.', { name: offer.goods.name, count: formatNumber(bought.count) })).catch((error) => {
      if (error.status === 409) {
        closeSheet();
        load();
      }
      throw error;
    });

  function piecesSheet(offer) {
    const left = offer.goods.count;
    const most = affordable(offer);
    const input = h('input', { type: 'number', id: 'market-pieces', class: 'trade-number', min: '1', max: String(most), step: '1', inputmode: 'numeric', 'aria-label': t('Ile sztuk'), onInput: () => tell() });
    const typed = () => (Number.isInteger(Number(input.value)) ? Number(input.value) : 0);
    const set = (count) => {
      input.value = String(Math.min(most, Math.max(1, count)));
      tell();
    };
    const step = (sign, label) => h('button', { type: 'button', class: 'button button--world duration-step', 'aria-label': label, text: sign < 0 ? '−' : '+', onClick: () => set(typed() + sign) });
    const less = step(-1, t('Mniej'));
    const more = step(1, t('Więcej'));
    const quick = [1, 10, 100].filter((count) => count < most);
    const chip = (count, text) => h('button', { type: 'button', class: 'market-filter', text, onClick: () => set(count) });
    const note = h('p', { class: 'muted market-share', 'aria-live': 'polite' });
    const go = h('button', { type: 'button', class: 'button button--system', onClick: (event) => withButton(event.currentTarget, () => buyPieces(offer, typed())) });
    function tell() {
      const count = typed();
      const fits = count >= 1 && count <= most;
      go.disabled = !fits;
      go.textContent = fits ? t('Kup {count} szt. za {gold} zł', { count: formatNumber(count), gold: formatNumber(piecesOf(offer, count)) }) : t('Kup sztuki');
      less.disabled = count <= 1;
      more.disabled = count >= most;
      note.textContent =
        count > left
          ? t('Zostało {count} szt.', { count: formatNumber(left) })
          : count > most
            ? t('Stać Cię na {count} szt.', { count: formatNumber(most) })
            : count < left && most === left && count * offer.pieces.price >= offer.buyNow
              ? t('Całość ({count} szt.) kosztuje {gold} zł, więc wyjdzie Ci taniej.', { count: formatNumber(left), gold: formatNumber(offer.buyNow) })
              : '';
      note.hidden = !note.textContent;
    }
    openSheet(
      h('h2', { class: 'sheet-title', text: t('Kup sztuki') }),
      goodsEntry(offer.goods, `pieces:${offer.id}`, offer),
      h('p', { class: 'sheet-text', text: t('Sztuka kosztuje {gold} zł. Towar odbierzesz w zakładce „Moje”.', { gold: formatNumber(offer.pieces.price) }) }),
      h('div', { class: 'market-pieces-row' }, less, input, more),
      h(
        'div',
        { class: 'market-filters', role: 'group', 'aria-label': t('Ile sztuk') },
        quick.map((count) => chip(count, formatNumber(count))),
        chip(most, most === left ? t('Wszystkie ({count})', { count: formatNumber(left) }) : t('Na ile Cię stać ({count})', { count: formatNumber(most) })),
      ),
      note,
      h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'button button--world', text: t('Anuluj'), onClick: closeSheet }), go),
    );
    set(1);
  }

  // "Kup całość": all that is left, as the page shows it.
  async function buyWhole(offer, button) {
    const sure = await confirmAction({
      title: t('Kupić całość?'),
      text: t('{what} za {gold} zł. Towar odbierzesz w zakładce „Moje”.', { what: `${offer.goods.name} ×${formatNumber(offer.goods.count)}`, gold: formatNumber(offer.buyNow) }),
      confirmLabel: t('Kup'),
    });
    if (sure) withButton(button, () => buyPieces(offer, offer.goods.count));
  }

  async function cancel(offer, button) {
    const part = offer.pieces && offer.goods.count < offer.pieces.listed;
    const sure = await confirmAction({ title: t('Wycofać ofertę?'), text: part ? t('To, co zostało ({count} szt.), wróci do Ciebie przez „Do odebrania” w zakładce „Moje”.', { count: formatNumber(offer.goods.count) }) : t('Towar wróci do Ciebie przez „Do odebrania” w zakładce „Moje”.'), confirmLabel: t('Wycofaj') });
    if (sure) act(button, '/api/market/cancel', { offerId: offer.id }, t('Oferta wycofana.'));
  }

  function offerCard(offer) {
    const { pieces: split, fixed } = offer;
    const gold = state.character.gold;
    const price = split
      ? t('Sztuka: {piece} zł · całość: {gold} zł', { piece: formatNumber(split.price), gold: formatNumber(offer.buyNow) })
      : fixed
        ? t('Cena: {gold} zł', { gold: formatNumber(offer.buyNow) })
        : offer.bid
          ? t('Najwyższa oferta: {gold} zł ({bids})', { gold: formatNumber(offer.bid), bids: countOf(offer.bids, 'licytacja', 'licytacje', 'licytacji') })
          : t('Cena wywoławcza: {gold} zł', { gold: formatNumber(offer.startPrice) });
    const own = () => [
      offer.bid
        ? h('p', { class: 'muted', text: t('Ktoś licytuje, więc oferta zostaje do końca.') })
        : h('button', { type: 'button', class: 'button button--world button--small', text: t('Wycofaj'), onClick: (event) => cancel(offer, event.currentTarget) }),
    ];
    // Sold by the piece: some of them, or all that is left, for the prices
    // over them.
    const byPiece = () => [
      h('button', { type: 'button', class: 'button button--world button--small', text: t('Kup sztuki'), disabled: affordable(offer) < 1, onClick: () => piecesSheet(offer) }),
      h('button', {
        type: 'button',
        class: 'button button--system button--small',
        text: t('Kup całość'),
        disabled: gold < offer.buyNow,
        onClick: (event) => buyWhole(offer, event.currentTarget),
      }),
    ];
    // An auction it bids on says whether it leads or was outbid
    // ("Licytuję").
    const bidding = () => [
      !offer.leading && offer.myBid !== null && offer.myBid !== undefined && h('span', { class: 'market-outbid', text: t('Przebito Cię') }),
      offer.leading
        ? h('span', { class: 'market-leading', text: t('Prowadzisz') })
        : h('button', {
            type: 'button',
            class: 'button button--world button--small',
            text: t('Licytuj od {gold} zł', { gold: formatNumber(offer.minBid) }),
            disabled: gold < offer.minBid || Boolean(offer.buyNow && offer.minBid >= offer.buyNow),
            onClick: () => bidSheet(offer),
          }),
    ];
    const atOnce = () =>
      offer.buyNow &&
      h('button', {
        type: 'button',
        class: 'button button--system button--small',
        text: t('Kup teraz: {gold} zł', { gold: formatNumber(offer.buyNow) }),
        disabled: gold < offer.buyNow,
        onClick: (event) => buyNow(offer, event.currentTarget),
      });
    const actions = offer.own ? own() : split ? byPiece() : [!fixed && bidding(), atOnce()].flat();
    // A stack's price for a piece, as the order by price counts it.
    const pieces = offer.goods.kind !== 'item' && offer.goods.count > 1 ? (offer.bid ?? offer.startPrice) / offer.goods.count : null;
    // Of one sold by the piece, only where the whole makes a piece cheaper.
    const inWhole = split && pieces !== null && pieces < split.price;
    // What went of an offer sold by the piece.
    const gone = split ? split.listed - offer.goods.count : 0;
    // What a piece of these goods went for lately (averageText).
    const average = averageText(offer.goods);
    return h(
      'li',
      { class: 'card market-offer' },
      goodsEntry(offer.goods, `offer:${offer.id}`, offer),
      h('p', { class: 'market-price', text: price }),
      fixed && h('p', { class: 'market-piece market-fixed', text: split ? t('Na sztuki, bez licytacji') : t('Tylko „Kup teraz”, bez licytacji') }),
      split
        ? inWhole && h('p', { class: 'muted market-piece', text: t('W całości sztuka wychodzi po {gold} zł.', { gold: formatDecimal(Math.round(pieces * 10) / 10) }) })
        : pieces !== null && h('p', { class: 'muted market-piece', text: t('Za sztukę: {gold} zł', { gold: formatDecimal(Math.round(pieces * 10) / 10) }) }),
      gone > 0 &&
        h('p', {
          class: 'market-piece',
          text: offer.own
            ? t('Sprzedane: {count} z {listed} szt. za {gold} zł', { count: formatNumber(gone), listed: formatNumber(split.listed), gold: formatNumber(split.takings) })
            : t('Zostało {count} z {listed} szt.', { count: formatNumber(offer.goods.count), listed: formatNumber(split.listed) }),
        }),
      average && h('p', { class: 'muted market-piece', text: average }),
      !offer.own && !offer.leading && offer.myBid && h('p', { class: 'muted', text: t('Twoja ostatnia oferta: {gold} zł', { gold: formatNumber(offer.myBid) }) }),
      offer.own && offer.buyNow && !fixed && h('p', { class: 'muted', text: t('„Kup teraz”: {gold} zł', { gold: formatNumber(offer.buyNow) }) }),
      h('p', { class: 'muted' }, offer.own ? t('Twoja oferta · koniec za ') : t('Wystawia: {name} · koniec za ', { name: offer.seller }), clock(offer.endsAt)),
      h('div', { class: `settlement-actions${split && !offer.own ? ' market-actions--split' : ''}` }, actions),
    );
  }

  const pickWithScrap = (summary, text) => (text ? h('span', { class: 'market-pick-goods' }, summary, h('span', { class: 'muted market-scrap', text })) : summary);

  // "Wystaw": the goods first, then the count and the prices (priceSheet).
  const listed = (button, body) => act(button, '/api/market/list', body, t('Wystawione na Targowisku.'));
  // The goods to put up as tiles (#462; the author, 18.12.2026:
  // „Wystawiając przedmioty na Targowisku też powinny być ikonami
  // wyświetlane z samymi nazwami, żeby nie trzeba było tyle scrollować”):
  // each its picture in its rarity's frame, a stack's count in its corner
  // and an item's upgrade, as in the bag, and its name under it. A tap
  // opens under the tiles its whole card (an item's with the comparisons
  // with what is worn, 13.11.2026; a stack's description, 18.11.2026), what
  // the scrapper or the innkeeper pays, the average price and "Wybierz",
  // which goes on to the count and the prices.
  function listSheet() {
    const { items, stacks } = market.sellable;
    const choose = (goods) => h('button', { type: 'button', class: 'button button--system', 'data-shop-go': 'market-sell', text: t('Wybierz'), onClick: () => priceSheet(goods, market, { send: listed, opened }) });
    // The bag's items as goods, so that the filters sort them with the stacks.
    const goods = [...items.map((item) => ({ kind: 'item', item })), ...stacks];
    const nameOf = (one) => (one.kind === 'item' ? one.item.name : one.name);
    const itemArt = (item) => itemSprite(item) ?? icon(itemIcon(item), { size: 32 });
    const head = (art, tint, title, meta) => h('div', { class: 'item-head' }, h('span', { class: 'item-art', vars: tint }, art), h('div', {}, h('h3', { class: 'item-title', vars: tint }, title), h('p', { class: 'item-meta', text: meta })));
    const lines = (texts) => [texts].flat().filter(Boolean).map((text) => h('p', { class: 'muted market-scrap', text }));
    function panel(one) {
      if (one.kind === 'item') {
        const { item } = one;
        const tint = { '--rarity': item.color };
        return h(
          'div',
          { class: 'shop-pick', 'data-shop-panel': 'market-sell' },
          head(itemArt(item), tint, itemTitleParts(item), [item.rarityName, item.slotName, t('poz. {level}', { level: item.level }), item.tier].filter(Boolean).join(' · ')),
          itemEntry({ ...item, price: undefined }, `sell:${item.id}`, opened, { notes: false, power: bagPower(item.id), fold: false }),
          lines(scrapText(item.price)),
          choose({ kind: 'item', itemId: item.id, name: item.name, count: 1, scrap: item.price }),
        );
      }
      const rarity = rarityOf(one.rarity);
      return h(
        'div',
        { class: 'shop-pick', 'data-shop-panel': 'market-sell' },
        head(stackArt(one, 32), rarity ? { '--rarity': rarity.color } : {}, one.name, goodsMeta(one)),
        goodsFacts(one),
        // goodsFacts tells already what the scrapper or the innkeeper pays,
        // but of a card.
        one.busy ? lines(cardWord('busy')) : lines([isCardKind(one.kind) && scrapText(one.scrap, true, false), averageText(one)]),
        one.busy
          ? h('button', { type: 'button', class: 'button button--system', text: t('Wybierz'), 'aria-disabled': 'true', onClick: () => toast(cardWord('inMatch')) })
          : choose(one),
      );
    }
    const picks = (shown) =>
      shopTiles('market-sell', shown, {
        key: (one) => (one.kind === 'item' ? `item:${one.item.id}` : `${one.kind}:${one.key}`),
        art: (one) => (one.kind === 'item' ? [itemArt(one.item), upgradeBadge(one.item)] : [stackArt(one, 32), one.count > 1 && h('span', { class: 'slot-level', text: formatNumber(one.count) })]),
        color: (one) => (one.kind === 'item' ? one.item.color : (rarityOf(one.rarity)?.color ?? null)),
        caption: nameOf,
        out: (one) => Boolean(one.busy),
        label: (one) => (one.kind === 'item' || one.count <= 1 ? nameOf(one) : `${nameOf(one)}, ${formatNumber(one.count)}`),
        panel,
        hint: t('Stuknij przedmiot, żeby zobaczyć jego opis i go wystawić.'),
      });
    openSheet(
      h('h2', { class: 'sheet-title', text: t('Wystaw na Targowisku') }),
      h('p', { class: 'sheet-text', text: listingText(market) }),
      goods.length === 0
        ? h('p', { class: 'muted', text: t('W plecaku nie ma nic do wystawienia. Założonych przedmiotów się nie wystawia.') })
        : filtered(goods, sellCategory, filters.sellable, picks),
    );
  }

  function mineTab() {
    const collect = (event) =>
      act(event.currentTarget, '/api/market/collect', {}, ({ collected }) =>
        collected.left > 0
          ? t('Odebrane. Reszta poczeka, aż zrobisz miejsce w plecaku: {parcels}.', { parcels: countOf(collected.left, 'paczka', 'paczki', 'paczek') })
          : t('Odebrane.'),
      );
    // "Wystaw ponownie" (a player's idea passed on by the author, 7.12.2026:
    // „wystaw ponownie”): goods back without a buyer go up again straight
    // from their parcel, with the prices of their last offer filled in, to
    // change if need be; while every place for offers is taken, the button
    // stands disabled, as "Wystaw" does.
    const full = market.mine.length >= market.limit;
    const relist = (parcel) =>
      priceSheet(parcel.goods, market, {
        intro: true,
        opened,
        again: parcel.relist,
        send: (button, body) =>
          act(button, '/api/market/relist', { parcel: parcel.id, startPrice: body.startPrice, buyNow: body.buyNow, ...(body.piecePrice && { piecePrice: body.piecePrice }), hours: body.hours }, t('Wystawione na Targowisku.')),
      });
    return [
      h(
        'section',
        { class: 'stack' },
        h('h2', { class: 'section-title', text: t('Do odebrania') }),
        market.parcels.length === 0
          ? h('p', { class: 'muted', text: t('Nic na Ciebie nie czeka.') })
          : [
              h(
                'ul',
                { class: 'market-picks' },
                // Each with its whole card under a tap, as everywhere on the
                // Targowisko, and why it came back or what it is for under
                // its name.
                market.parcels.map((parcel) => {
                  const reason = REASONS[parcel.reason] ? t(REASONS[parcel.reason]) : null;
                  const key = `parcel:${parcel.id}`;
                  return h(
                    'li',
                    { class: 'market-parcel' },
                    parcel.goods.kind === 'item'
                      ? itemEntry(parcel.goods.item, key, opened, { notes: false, under: reason })
                      : parcel.goods.kind === 'gold'
                        ? h('span', { class: 'market-pick-goods' }, stackLine(parcel.goods), reason && h('span', { class: 'muted market-scrap', text: reason }))
                        : stackEntry(parcel.goods, key, opened, { under: reason }),
                    parcel.relist &&
                      h(
                        'div',
                        { class: 'market-parcel-actions' },
                        h('button', { type: 'button', class: 'button button--world button--small', text: t('Wystaw ponownie'), disabled: full, onClick: () => relist(parcel) }),
                      ),
                  );
                }),
              ),
              h('button', { type: 'button', class: 'button button--system', text: t('Odbierz wszystko'), onClick: collect }),
            ],
      ),
      h(
        'section',
        { class: 'stack' },
        h('h2', { class: 'section-title', text: t('Moje oferty: {count} z {all}', { count: market.mine.length, all: market.limit }) }),
        h('p', { class: 'muted', text: t('Każdy kolejny stopień reputacji Kompanii Kupców daje miejsce na jeszcze jedną ofertę.') }),
        h('button', { type: 'button', class: 'button button--world', text: t('Wystaw'), disabled: market.mine.length >= market.limit, onClick: listSheet }),
        market.mine.length > 0 && h('ul', { class: 'stack market-list' }, market.mine.map(offerCard)),
      ),
    ];
  }

  // The merchant's goods as tiles, as the Lada złomiarza's (#429): a tap
  // opens one under them with what it is, as many as today's stock and the
  // gold allow on a slider beside "−" and "+" (#330), "Kup wszystkie" for
  // the most at once (a moderator's idea the author passed on, 4.12.2026,
  // as in the Kuźnia) and "Kup za".
  function merchantPanel(good) {
    const most = Math.min(good.left, Math.floor(state.character.gold / good.price));
    const words = { count: formatNumber(most), gold: formatNumber(most * good.price) };
    return buyPanel('merchant', {
      art: stackArt(good, 32),
      color: goodsColor(good),
      name: good.name,
      meta: [h('strong', { class: 'shop-price', text: t('{gold} złota za sztukę', { gold: formatNumber(good.price) }) }), h('span', { text: goodsMeta(good) })],
      facts: goodsFacts(good),
      left: good.left > 0 ? t('Dziś jeszcze {left} szt.', { left: formatNumber(good.left) }) : null,
      most,
      price: good.price,
      all: most === good.left ? t('Kup wszystkie ({count} szt.) za {gold} zł', words) : t('Kup {count} szt. za {gold} zł', words),
      why: good.left < 1 ? t('Na dziś wykupione.') : t('Brakuje złota: jedna sztuka kosztuje {gold} złota.', { gold: formatNumber(good.price) }),
      buy: (count) =>
        send('/api/market/resident', { from: 'merchant', id: good.id, count }, ({ bought }) => t('Kupione: {name} ×{count}.', { name: bought.name, count: formatNumber(bought.count) })),
    });
  }

  // The wandering trader's items as tiles too: a tap opens one under them
  // with its picture, name and price over its card (its numbers and the
  // comparisons with what the character and the companions wear) and "Kup
  // za", which puts it in the bag.
  function wandererPanel(good) {
    const { item } = good;
    const gold = formatNumber(good.price);
    const tint = { '--rarity': item.color };
    return h(
      'div',
      { class: 'shop-pick', 'data-shop-panel': 'wanderer' },
      h(
        'div',
        { class: 'item-head' },
        h('span', { class: 'item-art', vars: tint }, itemSprite(item) ?? icon(itemIcon(item), { size: 32 })),
        h(
          'div',
          {},
          h('h3', { class: 'item-title', vars: tint }, itemTitleParts(item)),
          h(
            'p',
            { class: 'item-meta shop-meta' },
            h('strong', { class: 'shop-price', text: t('{gold} złota', { gold }) }),
            h('span', { text: [item.rarityName, item.slotName, t('poz. {level}', { level: item.level }), item.tier].filter(Boolean).join(' · ') }),
          ),
        ),
      ),
      itemEntry(item, `wanderer:${good.id}`, opened, { wearers: good.wearers, wearFrom: good.wearFrom, team: market.team ?? [], power: () => wandererPower(good.id), fold: false }),
      good.bought
        ? h('p', { class: 'store-hint', text: t('Kupione') })
        : state.character.gold < good.price
          ? h('p', { class: 'store-hint', text: t('Brakuje złota: przedmiot kosztuje {gold} złota.', { gold }) })
          : h('button', {
              type: 'button',
              class: 'button button--system',
              'data-shop-go': 'wanderer',
              text: t('Kup za {gold} zł', { gold }),
              onClick: (event) =>
                withButton(event.currentTarget, () => send('/api/market/resident', { from: 'wanderer', id: good.id }, ({ bought }) => t('{name}: w plecaku.', { name: bought.name }))),
            }),
    );
  }

  function residentsTab() {
    const { merchant, wanderer } = market;
    return [
      h(
        'section',
        { class: 'stack' },
        h('h2', { class: 'section-title', text: t('Kupiec') }),
        h('p', { class: 'muted' }, t('Towar i ceny zmieniają się codziennie. Nowe za '), clock(merchant.endsAt), '. ', t('Na wyższych poziomach postaci ceny materiałów i ziół rosną.')),
        // The relation with him lowers his prices (287 A) and slows the
        // rise of his material and herb prices with the level (1658, #428).
        h('p', {
          class: 'muted',
          text:
            merchant.discount > 0
              ? t('Dzięki relacji z Gościwitem ceny są niższe o {discount}%, a ceny materiałów i ziół rosną z poziomem o {slower}% wolniej.', {
                  discount: formatDecimal(merchant.discount * 100),
                  slower: formatDecimal(merchant.slower * 100),
                })
              : t('Z lepszą relacją z Gościwitem ceny będą niższe, a ceny materiałów i ziół będą wolniej rosnąć z poziomem.'),
        }),
        shopTiles('merchant', merchant.goods, {
          key: (good) => good.id,
          art: (good) => stackArt(good, 32),
          color: goodsColor,
          price: (good) => goldPrice(good.price),
          out: (good) => good.left < 1,
          label: (good) =>
            good.left > 0
              ? t('{name}: {gold} złota za sztukę, dziś jeszcze {left} szt.', { name: good.name, gold: formatNumber(good.price), left: formatNumber(good.left) })
              : t('{name}: na dziś wykupione', { name: good.name }),
          panel: merchantPanel,
        }),
      ),
      h(
        'section',
        { class: 'stack' },
        h('h2', { class: 'section-title', text: t('Wędrowny handlarz') }),
        wanderer.goods
          ? [
              h('p', { class: 'muted' }, t('Przyszedł tylko na dziś. Odejdzie za '), clock(wanderer.endsAt), '.'),
              shopTiles('wanderer', wanderer.goods, {
                key: (good) => good.id,
                art: (good) => itemSprite(good.item) ?? icon(itemIcon(good.item), { size: 24 }),
                color: (good) => good.item.color ?? null,
                price: (good) => goldPrice(good.price),
                out: (good) => good.bought,
                label: (good) =>
                  good.bought
                    ? t('{name}: kupione', { name: good.name })
                    : t('{name}, {rarity}: {gold} złota', { name: good.name, rarity: good.item.rarityName, gold: formatNumber(good.price) }),
                hint: t('Stuknij przedmiot, żeby zobaczyć, co to jest, i go kupić.'),
                panel: wandererPanel,
              }),
            ]
          : wanderer.startsAt > serverNow()
            ? h('p', { class: 'muted' }, t('Przychodzi raz w tygodniu na jeden dzień. Będzie za '), clock(wanderer.startsAt), '.')
            // The author's words (1.11.2026).
            : h('p', { class: 'muted', text: t('W tym tygodniu już go tu nie uświadczysz. Wyczekuj w kolejnym.') }),
      ),
    ];
  }

  // A row of buttons, each with how many it holds under its name, one of
  // them pressed: the filter for the character over the offers and the
  // tabs of the kinds of goods.
  const switchRow = (classes, label, options, chosen, choose) =>
    h(
      'div',
      { class: `segmented market-top ${classes}`, role: 'group', 'aria-label': label },
      options.map(({ id, name, count }) =>
        h(
          'button',
          { type: 'button', class: `segmented-option${count === 0 ? ' market-top--empty' : ''}`, 'aria-pressed': String(id === chosen), onClick: () => id !== chosen && choose(id) },
          h('span', { class: 'market-top-name', text: name }),
          h('span', { class: 'market-filter-count', text: formatNumber(count) }),
        ),
      ),
    );

  // A list to choose from with its name over it, in the game's look
  // (pick-list.js); '' is "any".
  const choice = (id, label, value, options, choose) =>
    pickList({ id, label, options: options.map((option) => ({ id: option.value, name: option.text })), picked: value ?? '', onPick: (picked) => choose(picked || null) });

  // The levels of the items looked for (22.12.2026): "Na mój poziom" with
  // the levels it means and how many there are, one tap on and off, and the
  // sheet of from and to.
  const chooseLevel = (level) => {
    saveLevel(level);
    search(level);
  };
  const levelText = () => (view.from && view.to ? t('Poziom {from}–{to}', view) : view.from ? t('Poziom od {from}', view) : view.to ? t('Poziom do {to}', view) : t('Poziom od–do'));
  function levelSheet() {
    const from = numberField('market-level-from', t('Od poziomu'), view.from, 1, 9999);
    const to = numberField('market-level-to', t('Do poziomu'), view.to, 1, 9999);
    const choose = (level) => {
      closeSheet();
      chooseLevel({ level: null, ...level });
    };
    openSheet(
      h('h2', { class: 'sheet-title', text: t('Poziom przedmiotu') }),
      h('p', { class: 'sheet-text', text: t('Wystarczy wypełnić jedno pole.') }),
      from.element,
      to.element,
      h(
        'div',
        { class: 'sheet-actions' },
        h('button', { type: 'button', class: 'button button--world', text: t('Każdy poziom'), onClick: () => choose({ from: null, to: null }) }),
        h('button', {
          type: 'button',
          class: 'button button--system',
          text: t('Pokaż'),
          onClick: () => {
            try {
              const [low, high] = [from.read(true), to.read(true)];
              choose(low && high && low > high ? { from: high, to: low } : { from: low, to: high });
            } catch (error) {
              toast(error.message);
            }
          },
        }),
      ),
    );
  }
  const levelRow = () =>
    h(
      'div',
      { class: 'market-filters', role: 'group', 'aria-label': t('Poziom przedmiotu') },
      h(
        'button',
        { type: 'button', class: 'market-filter', 'data-level': 'mine', 'aria-pressed': String(view.level === 'mine'), onClick: () => chooseLevel({ level: view.level === 'mine' ? null : 'mine', from: null, to: null }) },
        t('Na mój poziom: {from}–{to}', market.near),
        ' ',
        h('span', { class: 'market-filter-count', text: formatNumber(market.counts.near ?? 0) }),
      ),
      h('button', { type: 'button', class: 'market-filter', 'data-level': 'range', 'aria-pressed': String(Boolean(view.from || view.to)), text: levelText(), onClick: levelSheet }),
    );

  // The search's controls over the players' offers (a player's remarks
  // passed on by the author, 11.11.2026): under "Wszystko" the kinds of
  // goods as tabs, and for items the class they are for (the player looks
  // for items for companions of other classes); under "Dla mnie" who of the
  // character's own shops, the character or one of its companions; over
  // items their Tier (a player's remark passed on by the author, 12.11.2026:
  // "żeby szybciej znaleźć przedmiot odpowiedni dla poziomu naszej
  // postaci"), with the class level it asks for, and their level (levelRow);
  // the rarity, the categories
  // as chips (2.11.2026) and the order.
  function searchControls() {
    const { counts, team = [] } = market;
    const companion = view.show === FOR_ME ? team.find((one) => one.id === view.who) : null;
    const rarities = (state.content?.rarities ?? []).filter((rarity) => counts.rarities?.[rarity.id] > 0);
    const tiers = (market.tiers ?? []).filter((tier) => counts.tiers?.[tier.id] > 0);
    const categories = [...state.content.slots.map(({ id, name }) => ({ id, name })), ...Object.entries(KIND_GROUPS).map(([id, name]) => ({ id, name: t(name) })), ...cardKinds().map(({ id, name }) => ({ id, name }))]
      .filter(({ id }) => counts.categories?.[id] > 0)
      .map((category) => ({ ...category, count: counts.categories[category.id] }));
    const lists = [
      view.show === ALL &&
        view.kind === 'item' &&
        choice('market-class', t('Klasa'), view.classId, [{ value: '', text: t('Każda klasa') }, ...state.content.classes.map((cls) => ({ value: cls.id, text: `${cls.name} (${formatNumber(counts.classes?.[cls.id] ?? 0)})` }))], (classId) =>
          search({ classId }),
        ),
      view.show === FOR_ME &&
        team.length > 0 &&
        choice(
          'market-who',
          t('Dla kogo'),
          view.who,
          [{ value: 'me', text: `${t('Ty')} (${formatNumber(counts.people?.me ?? 0)})` }, ...team.map((one) => ({ value: one.id, text: `${one.name} (${formatNumber(counts.people?.[one.id] ?? 0)})` }))],
          (who) => search({ who: who ?? 'me' }),
        ),
      // Auctions or the offers with "Kup teraz" alone (22.12.2026).
      view.show !== BIDDING &&
        (Object.keys(counts.ways ?? {}).length > 1 || view.way) &&
        choice('market-way', t('Sprzedaż'), view.way, [{ value: '', text: t('Każda') }, ...WAYS.filter(([id]) => counts.ways?.[id] > 0).map(([id, name]) => ({ value: id, text: `${t(name)} (${formatNumber(counts.ways[id])})` }))], (way) =>
          search({ way }),
        ),
      (tiers.length > 1 || view.tier) &&
        choice(
          'market-tier',
          t('Tier'),
          view.tier,
          [
            { value: '', text: t('Każdy Tier') },
            ...tiers.map((tier) => ({ value: tier.id, text: t('{tier}, od poz. klasy {level} ({count})', { tier: tier.name, level: tier.classLevel, count: formatNumber(counts.tiers[tier.id]) }) })),
          ],
          (tier) => search({ tier }),
        ),
      (rarities.length > 1 || view.rarity) &&
        choice('market-rarity', t('Rzadkość'), view.rarity, [{ value: '', text: t('Każda rzadkość') }, ...rarities.map((rarity) => ({ value: rarity.id, text: `${rarity.name} (${formatNumber(counts.rarities[rarity.id])})` }))], (rarity) =>
          search({ rarity }),
        ),
    ].filter(Boolean);
    const total = categories.reduce((sum, category) => sum + category.count, 0);
    // The orders by level stand over items only; elsewhere the server falls
    // back to the soonest to end.
    const sorts = ofItems() ? ALL_SORTS : SORTS;
    const sort = sorts.some(([id]) => id === view.sort) ? view.sort : 'ends';
    return [
      view.show === ALL &&
        switchRow(
          'market-kinds',
          t('Rodzaj towaru'),
          [...KIND_TABS.map(([id, name]) => ({ id, name: t(name), count: counts.kinds?.[id] ?? 0 })), ...cardKinds().map(({ id, name }) => ({ id, name, count: counts.kinds?.[id] ?? 0 }))],
          view.kind,
          (kind) => search({ kind, category: ALL, tier: null, rarity: null }),
        ),
      ofItems() && market.near && levelRow(),
      lists.length > 0 && h('div', { class: 'market-choices' }, lists),
      // Who a companion is and what it wears, as the list holds only what
      // it can put on now.
      companion && h('p', { class: 'muted market-who', text: t('{className}, poz. {level}. Nosi przedmioty w tych samych miejscach co postać, poza Rdzeniem.', { className: companion.className, level: companion.level }) }),
      (categories.length > 1 || view.category !== ALL) &&
        h(
          'div',
          { class: 'market-filters', role: 'group', 'aria-label': t('Kategoria towaru') },
          [{ id: ALL, name: t('Wszystko'), count: total }, ...categories].map(({ id, name, count }) =>
            h(
              'button',
              { type: 'button', class: 'market-filter', 'aria-pressed': String(id === view.category), onClick: () => id !== view.category && search({ category: id }) },
              name,
              ' ',
              h('span', { class: 'market-filter-count', text: formatNumber(count) }),
            ),
          ),
        ),
      h(
        'div',
        { class: 'bag-sort market-sort' },
        h('span', { class: 'bag-sort-label', text: t('Sortuj:') }),
        h(
          'div',
          { class: `segmented bag-sort-options bag-sort-options--${sorts.length}`, role: 'group', 'aria-label': t('Kolejność ofert') },
          sorts.map(([id, label, name = null]) =>
            h('button', {
              type: 'button',
              class: 'segmented-option',
              'aria-pressed': String(id === sort),
              'aria-label': name && t(name),
              text: t(label),
              onClick: () => {
                if (id === sort) return;
                saveSort(id);
                search({ sort: id });
              },
            }),
          ),
        ),
      ),
    ];
  }

  // What the search shows when it finds nothing.
  function nothingFound() {
    if (ofItems() && (view.level || view.from || view.to)) return t('Nic tu nie pasuje do wybranych filtrów.');
    if (view.show === FOR_ME) {
      const companion = market.team?.find((one) => one.id === view.who);
      return companion ? t('Nikt nie wystawia teraz przedmiotu, który {name} może założyć.', { name: companion.name }) : t(NO_OFFERS[FOR_ME]);
    }
    if (view.show === BIDDING) return t(NO_OFFERS[BIDDING]);
    if (view.classId || view.way || view.tier || view.rarity || view.category !== ALL) return t('Nic tu nie pasuje do wybranych filtrów.');
    const card = cardKinds().find((one) => one.id === view.kind);
    if (card) return card.none;
    return t(NO_KIND[view.kind] ?? 'Nikt nic teraz nie wystawia.');
  }

  // The players' offers: the filter for the character over them ("Dla
  // mnie": the items it could wear now, its class and Tier as "Załóż" asks,
  // or one of its companions; "Licytuję": the auctions with its bid,
  // leading or outbid), each with how many it holds, and under it the
  // search (searchControls), the page of offers it found and "Pokaż
  // kolejne", up to the most the server gives at once.
  function offersTab() {
    const { counts, offers, found, most } = market;
    if (counts.shows.all === 0) return h('p', { class: 'muted', text: t('Nikt nic teraz nie wystawia.') });
    const more = found > offers.length;
    return [
      switchRow(
        'segmented--three',
        t('Które oferty'),
        OFFER_FILTERS.map(([id, label]) => ({ id, name: t(label), count: counts.shows[id] ?? 0 })),
        view.show,
        (show) => search({ show, category: ALL }),
      ),
      searchControls(),
      h(
        'div',
        { class: `market-results${searching ? ' market-results--busy' : ''}`, 'aria-busy': String(searching) },
        offers.length === 0 ? h('p', { class: 'muted', text: nothingFound() }) : h('ul', { class: 'stack market-list' }, offers.map(offerCard)),
        more &&
          (offers.length < most
            ? [
                h('p', { class: 'muted market-more', text: t('Widać {shown} z {found} ofert.', { shown: formatNumber(offers.length), found: formatNumber(found) }) }),
                h('button', { type: 'button', class: 'button button--world', text: t('Pokaż kolejne'), onClick: () => search({ limit: offers.length + market.page }) }),
              ]
            : h('p', { class: 'muted market-more', text: t('Widać pierwsze {shown} z {found} ofert. Zawęź wyszukiwanie, żeby zobaczyć resztę.', { shown: formatNumber(offers.length), found: formatNumber(found) }) })),
      ),
    ];
  }

  // A line of the Rejestr: what happened and for how much, the goods (an
  // item in its rarity's colour, its card under a tap, as on the offers; a
  // stack's card too), the other side and when.
  function registerLine(line) {
    const gold = (value) => formatNumber(value);
    const said = {
      sold: () => {
        const sold = line.listed ? t('Sprzedane: {count} z {listed} szt. za {gold} zł', { count: formatNumber(line.goods.count), listed: formatNumber(line.listed), gold: gold(line.price) }) : t('Sprzedane za {gold} zł', { gold: gold(line.price) });
        return line.gold !== null && line.gold !== line.price ? `${sold} · ${t('po opłacie: {gold} zł', { gold: gold(line.gold) })}` : sold;
      },
      bought: () => t('Kupione za {gold} zł', { gold: gold(line.price) }),
      won: () => t('Wygrana licytacja za {gold} zł', { gold: gold(line.price) }),
      // A bid that did not win (17.11.2026): its own last bid and the price that won.
      lost: () => t('Przegrana licytacja: Twoja oferta {mine} zł, wygrała {gold} zł', { mine: gold(line.gold ?? 0), gold: gold(line.price) }),
      // Of an offer sold by the piece, what was left of it.
      expired: () => (line.listed ? t('Bez kupca: reszta wróciła do Ciebie') : t('Bez kupca: wróciło do Ciebie')),
      withdrawn: () => (line.listed ? t('Wycofane z Targowiska: reszta wróciła do Ciebie') : t('Wycofane z Targowiska: wróciło do Ciebie')),
    }[line.event];
    const who = !line.with
      ? line.many
        ? t('Kupiło kilku graczy')
        : null
      : line.event === 'sold'
        ? t('Kupuje: {name}', { name: line.with })
        : line.event === 'bought' || line.event === 'won'
          ? t('Sprzedaje: {name}', { name: line.with })
          : line.event === 'lost'
            ? t('Wygrywa: {name}', { name: line.with })
            : null;
    return h(
      'li',
      { class: `card market-offer market-log market-log--${line.event}` },
      h('p', { class: 'market-log-event', text: said ? said() : line.event }),
      line.goods.kind === 'item' && line.goods.item ? itemEntry(line.goods.item, `log:${line.id}`, opened, { notes: false }) : line.goods.kind === 'gold' ? stackLine(line.goods) : stackEntry(line.goods, `log:${line.id}`, opened),
      h('p', { class: 'muted', text: [who, dateTimeFormat.format(new Date(line.at))].filter(Boolean).join(' · ') }),
    );
  }

  // The Rejestr (the author, 10.11.2026: "Zbudować rejestr na targowisku
  // sprzedanych i odebranych przedmiotów (oraz wygranych w licytacjach)"),
  // the newest first, kept from the version that brought it.
  function registerTab() {
    if (!register) return registerFailure ? systemPanel(registerFailure.message) : h('p', { class: 'muted', text: t('Wczytywanie rejestru…') });
    if (register.log.length === 0) {
      return h('p', {
        class: 'muted',
        text: t('Rejestr jest pusty. Targowisko zapisuje tu Twój handel od wersji {version}: co sprzedajesz, kupujesz, wygrywasz i przegrywasz w licytacjach oraz co wraca do Ciebie bez kupca.', {
          version: register.since,
        }),
      });
    }
    return [
      h('p', { class: 'muted', text: t('Najnowsze na górze, do {count} ostatnich wpisów. Rejestr działa od wersji {version}.', { count: formatNumber(register.limit), version: register.since }) }),
      h('ul', { class: 'stack market-list' }, register.log.map(registerLine)),
    ];
  }

  // The times it shows: when one of them passes, the Targowisko is asked
  // again, as an offer ended or a resident came or went.
  const deadlines = () => [
    ...market.offers.map((offer) => offer.endsAt),
    ...market.mine.map((offer) => offer.endsAt),
    market.merchant.endsAt,
    market.wanderer.goods ? market.wanderer.endsAt : market.wanderer.startsAt,
  ];

  // Each half minute the times left move on; when one of them passes, as an
  // offer ends or a resident comes or goes, the Targowisko is asked anew.
  function tick() {
    clearTimeout(timer);
    if (gone || !market) return;
    const now = serverNow();
    if (deadlines().some((at) => at <= now && at > shownAt)) {
      load();
      return;
    }
    // The offers drawn anew under a filter left their old clocks behind.
    clocks = clocks.filter(({ element }) => element.isConnected);
    for (const { element, at } of clocks) element.textContent = left(at);
    timer = setTimeout(tick, 30000);
  }
  let shownAt = 0;

  function render() {
    clearTimeout(timer);
    clocks = [];
    if (failure) {
      holder.replaceChildren(systemPanel(failure.message));
      return;
    }
    if (!market) {
      holder.replaceChildren(h('p', { class: 'muted', text: t('Wczytywanie Targowiska…') }));
      return;
    }
    const body = tab === 'offers' ? offersTab() : tab === 'mine' ? mineTab() : tab === 'log' ? registerTab() : residentsTab();
    holder.replaceChildren(
      h(
        'div',
        { class: 'stack' },
        h(
          'section',
          { class: 'card market-intro', 'data-guide': 'market-intro' },
          howItWorks(
            t('Oferta stoi od {from} do {to} godzin, tyle, ile wybierze wystawiający.', { from: countOf(market.minHours, 'godziny', 'godzin', 'godzin'), to: market.hours }),
            [
              t('Towar się licytuje albo kupuje od razu, gdy ma cenę „Kup teraz”. Niektóre oferty mają tylko „Kup teraz”, bez licytacji.'),
              t('Zioła, mikstury, materiały i inne rzeczy w większej liczbie bywają też na sztuki. Kupisz tyle, ile chcesz, albo wszystko, co zostało, a cena całości maleje razem z tym, co zostało.'),
              t('Przebity gracz od razu dostaje złoto z powrotem, a Targowisko bierze {fee}% ceny sprzedaży.', { fee: formatDecimal(market.fee * 100) }),
              `${t('Handel daje reputację Kompanii Kupców, dziś {today} z {daily} pkt.', { today: market.trade.today, daily: market.trade.daily })}${tradePace(market.trade)} ${t('Postacie z jednego konta nie kupują od siebie.')}`,
            ],
          ),
        ),
        h(
          'div',
          { class: 'chat-tabs market-tabs market-tabs--four', role: 'tablist', 'aria-label': t('Targowisko') },
          TABS.map(([id, label]) =>
            h(
              'button',
              {
                type: 'button',
                class: 'chat-tab',
                role: 'tab',
                'data-guide': `market-tab-${id}`,
                'aria-selected': String(tab === id),
                onClick: () => {
                  tab = id;
                  render();
                  // The Rejestr is asked anew each time its tab opens.
                  if (id === 'log') loadRegister();
                },
              },
              h('span', { class: 'chat-tab-name', text: t(label) }),
              id === 'mine' && market.parcels.length > 0 && h('span', { class: 'community-dot', role: 'img', 'aria-label': t('czeka do odebrania') }),
            ),
          ),
        ),
        body,
      ),
    );
    shownAt = serverNow();
    timer = setTimeout(tick, 30000);
  }

  render();
  load();
  // The average prices, for the offers and the goods to put up: the panel
  // redraws when they come.
  loadAverages()
    .then(() => {
      if (!gone && market) render();
    })
    .catch(() => {});
  return {
    refresh: () => {
      if (!gone) render();
    },
    unmount() {
      gone = true;
      clearTimeout(timer);
    },
  };
}
