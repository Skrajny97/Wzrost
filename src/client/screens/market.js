// What the Targowisko's goods look like and tell: the pictures and the facts of
// a stack, an item's card with its comparisons and who can wear it, and the
// fields a price is typed into. Its screens are market-screens.js, the sheet
// goods go up from market-sell.js; the Salon Gier, the Garbarnia, the gifts,
// the Skrzynia Gildii and the bag show their goods so too.
//
// Talia Systemu's cards, where the game has them (DECISIONS.md, "Karty Talii:
// Skrzynia Konta, Targowisko i Wymiana"): with the card's small picture and its
// face, and the level the character has it at. Their words come from the data
// (cards.json texts.goods), with the Targowisko's answer (setCards).

import { herbSprite, mineralSprite, pantrySprite, potionSprite, scrollArt } from '../art.js';
import { cardFace, cardThumb } from '../cards.js';
import { materialIcon } from '../craft-table.js';
import { h, icon } from '../dom.js';
import { countOf, formatDecimal, formatNumber } from '../format.js';
import { t } from '../i18n.js';
import { powerBox, simpleMode } from '../power.js';
import { serverNow, state } from '../state.js';
import { openSheet } from '../ui.js';
import { anyImproved, bareCompare, bareOf, bareTitle, classFits, classLines, compareTable, gemFold, itemSummary, levelLocked, levelLockText, propertyLines, smithLines, starsLine } from './character.js';

// The names of the kinds below are Polish, shown through t().
const KIND_NAMES = { herb: 'zioło', potion: 'mikstura', material: 'materiał', part: 'część', mineral: 'minerał', scroll: 'zwój' };
// A good of the Spiżarnia by what it is (the author, 18.11.2026: fish,
// crops and dishes on the Targowisko too).
const PANTRY_KINDS = { fish: 'ryba', crop: 'plon', dish: 'potrawa' };
// The cards of Talia Systemu as the Targowisko's last answer brings them:
// the copies of each the character has (`have`, by "kind:id"), the top
// level and the words of the data; null where the game has no cards.
let cards = null;
export const setCards = (view) => {
  cards = view;
};
export const isCardKind = (kind) => kind === 'card' || kind === 'effect-card';
export const cardWord = (key) => cards?.texts?.[key] ?? '';
export const filled = (text, vars) => String(text ?? '').replace(/\{(\w+)\}/g, (whole, name) => (Object.hasOwn(vars, name) ? String(vars[name]) : whole));
const CARD_WORDS = { card: 'kind', 'effect-card': 'effectKind' };
const kindName = (kind) => (KIND_NAMES[kind] ? t(KIND_NAMES[kind]) : CARD_WORDS[kind] ? cardWord(CARD_WORDS[kind]) : null);
// What a stack is: its kind, or what a good of the Spiżarnia is.
const goodsKind = (goods) => (goods.kind === 'pantry' ? t(PANTRY_KINDS[goods.group] ?? 'Spiżarnia') : kindName(goods.kind));
export const rarityOf = (id) => state.content?.rarities?.find((rarity) => rarity.id === id);

// A rarity's name for the goods: a card's in its form for a card ("karta
// mityczna").
const rarityName = (goods, rarity) => (isCardKind(goods.kind) ? (rarity?.forms?.f ?? rarity?.name) : rarity?.name);

// What is left until `at`: "2 dni 5 h", "5 h 12 min", "12 min".
export function left(at) {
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
export function stackLine(goods, { count = true, meta } = {}) {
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
// a gem or an ore, and how many the character has (but for `held: false`,
// where the window says it, as thing-card.js).
export function goodsFacts(goods, { held = true } = {}) {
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
      held && h('li', { text: t('Masz: {count} szt.', { count: formatNumber(owned(goods)) }) }),
    ),
  ];
}

// What a stack is, in a line under its name: its kind and rarity.
export const goodsMeta = (goods) => [goodsKind(goods), rarityName(goods, rarityOf(goods.rarity))].filter(Boolean).join(' · ');

// A stack's rarity's colour, for its frame, or null.
export const goodsColor = (goods) => rarityOf(goods.rarity)?.color ?? null;

// A stack's card (the author: "bym mogl kliknac przedmiot i go sprawdzić u
// kupca"): its picture, what it is and goodsFacts; `actions` below.
export function goodsSheet(goods, actions = null) {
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
// `follows`: a card of the Moc of the caller's own stands over it, with the
// box "Bez ulepszeń i kamieni" the comparisons here follow (bareCompare).
export function itemEntry(item, key, opened, { notes: noted = true, wearers = null, wearFrom = null, team = [], first = 'me', under = null, power = null, fold = true, follows = false } = {}) {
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
  // "Bez ulepszeń i kamieni" over the comparisons where something was put
  // into the item or one of those it is set beside (bareCompare; a player
  // through the author, 15.12.2026), each table then with the bare numbers.
  const wornBy = (companion) => companion.wear.find((place) => place.slot === item.slot)?.item ?? null;
  const beside = [usable && worn, ...companions.map(wornBy)].filter(Boolean);
  const upgraded = beside.length > 0 && anyImproved(item, ...beside);
  const simple = Boolean(power) && simpleMode() && (usable || companions.length > 0);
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
    { follows: simple || follows },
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
    // What the Kowal did to it, each once: a buyer sees it before buying
    // (the author, 12.11.2026).
    smithLines(item),
    item.price !== undefined && h('li', { class: 'item-price', text: t('U złomiarza: {gold} złota', { gold: formatNumber(item.price) }) }),
  );
  // Its numbers too wait under "Szczegóły" then, as on the bag's card
  // (simpleHead); an item that neither the character nor any of them can
  // put on keeps them in sight, as the bag's does.
  const moc = simple ? powerBox(power, { team, first, details: [properties, compared] }) : null;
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
  const links = companions.map((companion) => h('button', { type: 'button', class: 'name-button market-wearers-link', text: companion.name, onClick: (event) => open(event, companion) }));
  if (links.length === 1) return links;
  const [before, between, after] = t('{first} i {last}', { first: '\u0001', last: '\u0002' }).split(/[\u0001\u0002]/);
  const first = links.slice(0, -1).flatMap((link, index) => (index === 0 ? [link] : [', ', link]));
  return [before, ...first, between, links.at(-1), after].filter((part) => part !== '');
}

// An item beside what a companion who can put it on wears in its slot, as
// the companion's page compares them (companion-page.js); the Skrzynia
// Gildii's cards too (guild-chest.js). `off`: both bare ("Bez ulepszeń i
// kamieni", bareCompare).
export function companionCompare(companion, item, off = false) {
  const worn = companion.wear.find((place) => place.slot === item.slot)?.item ?? null;
  const title = t('Porównanie z tym, co nosi {name}', { name: companion.name });
  return worn
    ? compareTable(bareOf(item, off), bareOf(worn, off), { title: off ? bareTitle(title) : title, wornLabel: t('Nosi'), counted: {} })
    : h('p', { class: 'muted', text: t('W tym miejscu {name} nic teraz nie nosi.', { name: companion.name }) });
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

// The auction's length, an hour a step from the shortest to the longest
// (the author: "Czas licytacji powinien moc byc do wyboru od 1h do 24h po
// godzinie suwak sie przesuwający"). It starts at the usual longest, 24 h,
// also when the Kompania Kupców lets the character go on longer (592), or
// at `start` (the hours of the offer put up again).
export function hoursPicker({ minHours, hours: longest, usualHours }, start = null, onChange = () => {}) {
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
    onChange(hours);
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
