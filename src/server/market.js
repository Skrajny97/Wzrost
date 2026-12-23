// The Targowisko (the Osada, part III, questions 237–242, all A; the engine's
// market.js has the rules): the players' offers as auctions and the
// residents' offers.
//
// Putting up an offer takes its goods off the character at once; a bid takes
// the bidder's gold at once and gives the one it outbids theirs back at
// once. An offer that ends is settled once, by whoever comes first: a
// request to the Targowisko or the minute's cron. What is bought at once goes
// straight into the buyer's bag (the author, 22.12.2026, 3175; intoBag). What
// a trade gives later waits at the Targowisko as a parcel until its character
// collects it: goods won, an item bought into a full bag, goods back from an
// offer without a buyer, a sale's gold. Goods back can go up again straight
// from their parcel, at the prices of the offer they came back from
// (relistParcel). The trade's reputation with the Kompania Kupców comes with
// the goods and the gold, up to the day's limit. Each change runs as one batch whose first
// statement fails it unless everything is still as read, so two taps or two
// buyers never both get through.
//
// An offer with "Kup teraz" alone has no bids (fixedPrice in the engine), and
// a stack so put up may be sold by the piece too (22.12.2026; migration
// 0240): what is left of it stays up until its end, its seller's gold gathers
// in one parcel, and the purchases in one line of the history for each of the
// two. One purchase may take pieces of several sellers, the cheapest first
// (buyGoods), and none ever takes more gold than its button said (noDearer).
//
// The screens of the Targowisko, each asked for alone: market-pages.js.

import {
  bidBlock,
  brotherhoodPerk,
  browseOffers,
  buyCeiling,
  campLevels,
  companionAt,
  companionClassName,
  companionSlots,
  createRng,
  equipBlock,
  fixedPrice,
  gearKey,
  itemName,
  itemView,
  laterPeriod,
  listBlock,
  materialPrice,
  materialView,
  mealBonusText,
  merchantLevelGrowth,
  merchantPrice,
  merchantStock,
  minimumBid,
  offerLimit,
  relationDiscount,
  parseStack,
  piecesBlock,
  piecesCost,
  piecesPlan,
  piecesShare,
  potionPrice,
  questPeriod,
  randomItem,
  sellerShare,
  sellPrice,
  stackKey,
  tradePoints,
  tradeView,
  wandererGoods,
  wearersOf,
  wearFromOf,
  wholePrice,
} from '../engine/index.js';
import { marketScreen } from './market-pages.js';
import { bagCapacityOf, bagItems, bagPlaces, characterView, itemPowers, loadPlayer, requireNotInSetting, requireOffRack, requirePlayer, requireUnbound, UNBOUND } from './characters.js';
import { content } from './content.js';
import { assertion, atomically as atomicBatch, raced } from './atomic.js';
import { featGains } from './achievements.js';
import { favoriteIds, withoutFavorites } from './favorites.js';
import { brotherhoodsOn } from './features.js';
import { ApiError, json, readJson } from './http.js';
import { leafOf } from './oak.js';
import { t } from './i18n.js';
import { herbsOf, mineralsOf, pantryOf, potionsOf } from './professions-view.js';
import { requireOpen, settlementOf } from './settlement.js';
import { weekFor } from './weeks.js';
import { saleFamePoints } from './fame.js';
import { SCROLL_COLUMNS, scrollAdds, scrollById, scrollHeld, scrollsOf } from './scroll-goods.js';
import { addCopies, cardBusy, cardDecks, cardNames, faceOf, filled, freeCondition, givenAway, givenBack, goodsWords, heldCards, heldCondition, isCardGood, knownCard, leaving, ownedCards, setCopies } from './card-goods.js';
import { cardCollection, cardsHere, effectCollection } from './cards.js';
import { sellBonusWith, sellTermsWith } from './perks.js';

// The Spiżarnia's goods (fish, crops and dishes) too (the author, 18.11.2026:
// „dodanie opcji sprzedaży rzeczy gotowanych i składników”).
const COLUMNS = { herb: 'herbs', potion: 'potions', material: 'materials', part: 'parts', mineral: 'minerals', pantry: 'pantry' };
const STACKS = Object.keys(COLUMNS);
const tuning = () => content().settlement.market;
const jsonPath = (key) => `$."${key}"`;
const changed = () => new ApiError(409, 'character_changed', 'Coś zmieniło się w międzyczasie. Spróbuj jeszcze raz.');

// A batch that fails as a whole unless its assertion holds (atomic.js).
const atomically = (db, statements) => atomicBatch(db, statements, changed);

// What a good goes into (the author, 18.11.2026: „MIAŁO BYĆ CO DAJE TO A
// NIE OPIS”): the potions a herb is brewed into, and since 1.12.2026 those
// a fish or a crop goes into beside the herbs, and the dishes a herb, a
// fish or a crop is cooked into, by name.
const ingredientOf = (key) => [
  ...content()
    .potions.filter((potion) => potion.herbs?.[key] || potion.ingredients?.[key])
    .map((potion) => potion.name),
  ...Object.values(content().dishesById)
    .filter((dish) => dish.ingredients?.[key])
    .map((dish) => dish.name),
];
const rarityName = (id) => content().raritiesById[id]?.name ?? id;
// What a gem or an ore of Górnictwo gives: a gem set in an item raises each
// of its values by its bonus and gives jewellery its rarity; an ore sets
// the jewellery of its rarities.
function mineralEffect(mineral) {
  if (!mineral) return null;
  if (mineral.setOnly) return t('Oprawiony w przedmiot podnosi o {percent}% każdą jego wartość. Biżuterii z niego nie zrobisz.', { percent: Math.round(mineral.setBonus * 100) });
  if (mineral.kind === 'gem') return t('Oprawiony w przedmiot podnosi o {percent}% każdą jego wartość. Biżuteria z niego ma rzadkość: {rarity}.', { percent: Math.round(mineral.setBonus * 100), rarity: rarityName(mineral.rarity) });
  return t('Kruszec na oprawy biżuterii: {rarities}.', { rarities: (mineral.for ?? []).map(rarityName).join(', ') });
}

// A stack's goods by kind and key, as a parcel or an offer shows them, with
// what its card tells (the author: "bym mogl kliknac przedmiot i go
// sprawdzić u kupca"): its description, what the scrapper pays for a piece
// (`scrap`) and, for a herb, the Zielarstwo level that gathers it, for a
// gem or an ore of Górnictwo, the level that digs it.
export function goodsView(kind, key, count, item) {
  if (kind === 'item') {
    const data = JSON.parse(item);
    return { kind, count: 1, name: itemName(data, content()), rarity: data.rarity, level: data.level, item: itemView(data, content()) };
  }
  if (kind === 'material') {
    const material = materialView(key, count, content());
    const { description } = content().materialsById[material.materialId];
    return { kind, key, count, name: material.label.charAt(0).toUpperCase() + material.label.slice(1), rarity: material.rarity, material, description, scrap: materialPrice(material.rarity, content()) };
  }
  if (kind === 'part') {
    const part = content().partsById[key];
    return { kind, key, count, name: part?.name ?? key, rarity: part?.rarity, description: part?.description };
  }
  if (kind === 'herb') {
    const herb = content().herbsById[key];
    return { kind, key, count, name: herb?.name ?? key, description: herb?.description, uses: ingredientOf(key), scrap: herb?.price, gatherLevel: herb?.level };
  }
  if (kind === 'potion') {
    const potion = content().potionsById[key];
    return { kind, key, count, name: potion?.name ?? key, description: potion?.description, scrap: potion && potionPrice(potion, content()) };
  }
  if (kind === 'mineral') {
    const mineral = content().mineralsById[key];
    return { kind, key, count, name: mineral?.name ?? key, rarity: mineral && (mineral.rarity ?? mineral.for[0]), description: mineral?.description, effect: mineralEffect(mineral), scrap: mineral?.price, mineLevel: mineral?.level };
  }
  // A good of the Spiżarnia: a fish, a crop or a dish, which the innkeeper
  // Zbylut buys at its price.
  if (kind === 'pantry') {
    const good = content().pantryById[key];
    // A dish: what its meal gives; a fish or a crop: the dishes it goes into.
    return {
      kind,
      key,
      count,
      name: good?.name ?? key,
      group: good?.group,
      description: good?.description,
      scrap: good?.price,
      ...(good?.group === 'dish' ? { bonus: mealBonusText(good, content()) } : { uses: ingredientOf(key) }),
    };
  }
  // A card of Talia Systemu (card-goods.js; the author, 19.11.2026:
  // „powinno się móc nimi też handlować”): its face at the level these
  // copies alone give; the scrapper buys none.
  if (isCardGood(kind)) {
    if (!knownCard(kind, key)) return { kind, key, count, name: key };
    const face = faceOf(kind, key, count);
    return { kind, key, count, name: cardNames(kind, key).cardName, rarity: face.rarity, face };
  }
  // A scroll (1061): the scrapper buys none.
  if (kind === 'scroll') {
    const scroll = scrollById(key);
    return { kind, key, count, name: scroll?.name ?? key, description: scroll?.description };
  }
  return { kind: 'gold', count };
}

const offerOf = (row) => ({
  id: row.id,
  sellerId: row.seller_id,
  sellerUserId: row.seller_user_id,
  startPrice: row.start_price,
  buyNow: row.buy_now,
  bid: row.bid,
  bidderId: row.bidder_id,
  state: row.state,
  endsAt: row.ends_at,
  // Of one sold by the piece: what a piece costs, how many went up and how
  // many are left.
  piecePrice: row.piece_price,
  listed: row.listed,
  count: row.count,
});

// An offer for the page. The test version's own trader (no seller) is
// named in the page's language, as its offers keep the name they were put
// up with. For the filters over the offers (the author, 10.11.2026:
// "Wywalić aktualne filtry Targowiska i zrobić bardziej przydatne -
// Licytowane przeze mnie, Do założenia przeze mnie (czy tam moją klasę)"):
// `myBid`, the character's own last bid on it (market_bids), or null, so
// "Licytuję" shows whether it leads or was outbid; and for an item,
// `equipBlock`, why `wearer` cannot wear it now, or null, as "Załóż" asks
// (equipBlock in the engine), for "Dla mnie"; `wearers`, who of the
// character's own can put it on now ('me' and its companions' ids,
// wearersOf), so its card compares it with what each of them wears (a
// player's remark, 11.11.2026: compared with what a companion wears, as
// with what the character wears); and `wearFrom`, from when each of the
// other companions can (wearFromOf: never, or from which class level and
// level), for the card's frame of who can wear it (the author, 1.12.2026:
// „Może założyć: x i y”).
// Sold by the piece, "Kup teraz" is the price of all that is left, and
// `pieces` tells a piece's price, how many went up, and to the seller the
// gold paid so far (`count` of the goods: those left).
export function offerView(row, wearer, team = teamOf(wearer)) {
  const offer = offerOf(row);
  const own = row.seller_id === wearer.id;
  const buyNow = offer.piecePrice ? wholePrice(offer) : row.buy_now;
  const item = row.kind === 'item' ? JSON.parse(row.item) : null;
  return {
    id: row.id,
    seller: row.seller_id === null ? tuning().testSeller : row.seller_name,
    goods: goodsView(row.kind, row.good, row.count, row.item),
    startPrice: offer.piecePrice ? buyNow : row.start_price,
    buyNow,
    bid: row.bid,
    bids: row.bids,
    endsAt: row.ends_at,
    fixed: fixedPrice(offer),
    ...(offer.piecePrice && { pieces: { price: offer.piecePrice, listed: row.listed, ...(own && { takings: row.takings }) } }),
    minBid: offer.piecePrice ? buyNow : minimumBid(offer, content()),
    leading: row.bidder_id === wearer.id,
    own,
    // Put up until sold: to its seller alone.
    ...(own && row.keep_hours > 0 && { keep: true }),
    myBid: row.my_bid ?? null,
    ...(item && {
      equipBlock: equipBlock(item, gearKey(wearer.class_id, wearer.evolution, content()), wearer.class_level, content(), wearer.level),
      wearers: wearersOf(item, team, content()),
      wearFrom: wearFromOf(item, team, content()),
    }),
  };
}

// The character, with its levels for the Tier and the level lock, and its
// hired companions, for who can put an item on (also the Skrzynia Gildii's
// cards, guild-chest.js, and the bag's items, characters.js).
export function teamOf(row) {
  return { classId: gearKey(row.class_id, row.evolution, content()), classLevel: row.class_level, level: row.level, companions: settlementOf(row).companions ?? [] };
}

// The companions for the cards' comparisons: each with its class (its
// form's name at the character's class level, 1287 B) and level, the
// character's, and what it wears in each of its slots (all the
// character's but the Rdzeń), as its page in the Kwatery shows it.
// `wear: false` leaves out what they wear, for the frame of who can wear
// an item alone (the bag's, characters.js).
export function teamView(team, { wear = true } = {}) {
  return team.companions.map((companion) => {
    const at = companionAt(companion, { level: team.level ?? team.classLevel, classLevel: team.classLevel }, content());
    return {
      id: companion.id,
      name: companion.name,
      appearance: companion.appearance,
      className: companionClassName(at, content()).name,
      level: at.level,
      ...(wear && {
        wear: companionSlots(content()).map((slot) => {
          const worn = at.gear.find((item) => item.slot === slot);
          return { slot, slotName: content().slotsById[slot].name, item: worn ? itemView(worn, content()) : null };
        }),
      }),
    };
  });
}

// The search the page asks for (GET /api/market's query, or `view` in an
// action's body, so its answer shows the same list): which offers, the
// kind of goods, the class, who of the character's own, how it is sold, the
// item's level ("mine", or from and to), the Tier, the rarity, the category,
// the order and how many (browseOffers in the engine checks each).
function askedView(source) {
  const read = source instanceof URLSearchParams ? (key) => source.get(key) : (key) => source?.[key];
  const text = (key) => (typeof read(key) === 'string' && read(key) !== '' ? read(key) : null);
  const whole = (key) => (Number.isInteger(Number(read(key))) && Number(read(key)) > 0 ? Number(read(key)) : null);
  return { show: text('show'), kind: text('kind'), classId: text('classId'), who: text('who'), way: text('way'), level: text('level'), from: whole('from'), to: whole('to'), tier: text('tier'), rarity: text('rarity'), category: text('category'), sort: text('sort'), limit: whole('limit') };
}

// A parcel for `characterId` of an offer's goods. Goods coming back to the
// seller carry how many of the stack came from other players (923 A); of
// one sold by the piece the seller's own pieces went first, as wherever
// stacks leave the bag.
const goodsParcel = (db, offer, characterId, reason, price, now) =>
  db
    .prepare('INSERT INTO market_parcels (character_id, offer_id, kind, good, count, item, reason, price, foreign_count, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(characterId, offer.id, offer.kind, offer.good, offer.count, offer.item, reason, price, reason === 'returned' ? Math.min(offer.count, offer.foreign_count ?? 0) : 0, now);

// The seller's parcel of a sale's gold, without the Targowisko's fee, the
// one the offer was put up with (lower with the Kompania Kupców, 592); the
// test version's own offers have no seller to get it. With the seller's
// Punkty Sławy for the sale (saleFamePoints in fame.js: at most `weekly`
// sales a week, 839 A).
const goldParcel = (db, offer, price, now) =>
  offer.seller_id === null
    ? []
    : [
        db
          .prepare("INSERT INTO market_parcels (character_id, offer_id, kind, count, reason, price, created_at) VALUES (?, ?, 'gold', ?, 'sold', ?, ?)")
          .bind(offer.seller_id, offer.id, sellerShare(price, content(), offer.fee ?? tuning().fee), price, now),
        ...saleFamePoints(db, offer.seller_id, offer.id, now),
      ];

// The gold one more purchase of pieces brings their seller: added to the
// parcel of the offer's gold while that still waits, else a parcel of its own
// (`price` what the pieces cost).
const joinGold = (db, offer, count, price, now) => [
  db.prepare("UPDATE market_parcels SET count = count + ?, price = price + ? WHERE character_id = ? AND offer_id = ? AND reason = 'sold'").bind(count, price, offer.seller_id, offer.id),
  db
    .prepare(
      `INSERT INTO market_parcels (character_id, offer_id, kind, count, reason, price, created_at)
       SELECT ?, ?, 'gold', ?, 'sold', ?, ? WHERE NOT EXISTS (SELECT 1 FROM market_parcels WHERE character_id = ? AND offer_id = ? AND reason = 'sold')`,
    )
    .bind(offer.seller_id, offer.id, count, price, now, offer.seller_id, offer.id),
];

// The line of the Rejestr of an offer sold by the piece for `characterId`
// (`event`: sold or bought), which one more purchase moves on: its pieces,
// price and gold added to the line so far, which goes, so that the newest
// stays on top. `other` of the seller's is "many" once there was more than
// one buyer.
const joinLine = (db, offer, characterId, { event, name, count, price, gold = null }, now) => {
  const same = [characterId, offer.id, event];
  return [
    db
      .prepare(
        `INSERT INTO market_log (character_id, event, other, other_name, kind, good, count, price, gold, created_at, offer_id, listed)
         SELECT ?, ?, CASE WHEN ? = 'bought' OR old.id IS NULL OR old.other_name IS ? THEN 'player' ELSE 'many' END, CASE WHEN ? = 'bought' OR old.id IS NULL OR old.other_name IS ? THEN ? END,
           ?, ?, ? + COALESCE(old.count, 0), ? + COALESCE(old.price, 0), ? + COALESCE(old.gold, 0), ?, ?, ?
         FROM (SELECT 1) LEFT JOIN market_log old ON old.character_id = ? AND old.offer_id = ? AND old.event = ?`,
      )
      .bind(characterId, event, event, name, event, name, name, offer.kind, offer.good, count, price, gold, now, offer.id, offer.listed, ...same),
    db
      .prepare('DELETE FROM market_log WHERE character_id = ? AND offer_id = ? AND event = ? AND id < (SELECT MAX(id) FROM market_log WHERE character_id = ? AND offer_id = ? AND event = ?)')
      .bind(...same, ...same),
    logTrim(db, characterId),
  ];
};

// The Rejestr (the author, 10.11.2026: "Zbudować rejestr na targowisku
// sprzedanych i odebranych przedmiotów (oraz wygranych w licytacjach)"): a
// line of a character's trade, written in the batch of the trade itself,
// and its oldest lines past the data's number (market.log.entries) gone,
// as the design lets nothing run out with time. `event`: sold, bought,
// won, lost (lostLines), expired or withdrawn; `other` the other side, a player's character
// (`name`, as it is called then) or 'merchant', 'wanderer' or 'test' (the
// test version's own trader), named in the page's language when the
// Rejestr is shown.
// `listed`: of the rest of an offer sold by the piece, how many went up.
function logLine(db, characterId, { event, other = 'player', name = null, kind, good = null, count = 1, item = null, price = 0, gold = null, listed = null }, now) {
  return [
    db
      .prepare('INSERT INTO market_log (character_id, event, other, other_name, kind, good, count, item, price, gold, created_at, listed) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(characterId, event, other, name, kind, good, count, item, price, gold, now, listed),
    logTrim(db, characterId),
  ];
}

// A character's oldest lines past the data's number go.
const logTrim = (db, characterId) =>
  db.prepare('DELETE FROM market_log WHERE character_id = ? AND id NOT IN (SELECT id FROM market_log WHERE character_id = ? ORDER BY id DESC LIMIT ?)').bind(characterId, characterId, tuning().log.entries);

// The Rejestr's line of an offer's goods for `characterId`.
const offerLine = (db, offer, characterId, line, now) => logLine(db, characterId, { kind: offer.kind, good: offer.good, count: offer.count, item: offer.item, ...line }, now);

// The seller's side of an offer, for the buyer's line: a player's
// character, or the test version's own trader.
const sellerSide = (offer) => (offer.seller_id === null ? { other: 'test' } : { name: offer.seller_name });

// The lines of an offer sold for `price` to `buyerId`, named `buyerName`:
// the buyer's (`event`: won or bought) and the seller's, with the gold it
// gets after the fee (none for the test version's own trader).
const soldLines = (db, offer, event, buyerId, buyerName, price, now) => [
  ...offerLine(db, offer, buyerId, { event, price, ...sellerSide(offer) }, now),
  ...(offer.seller_id === null
    ? []
    : offerLine(db, offer, offer.seller_id, { event: 'sold', price, name: buyerName, gold: sellerShare(price, content(), offer.fee ?? tuning().fee) }, now)),
  // A deal for both sides, for the achievements (achievements.js).
  ...featGains(db, buyerId, { deals: 1 }),
  ...(offer.seller_id === null ? [] : featGains(db, offer.seller_id, { deals: 1 })),
];

// The Rejestr's line of every bidder who did not win the offer, sold to
// `winnerId` (named `winnerName`) for `price` at its end or by "Kup teraz"
// (the author, 17.11.2026: „Niech rejestr pokazuje też przegrane
// licytacje”, after a player asked: „Da się jakoś zobaczyć historię
// licytacji? Które się wygrało, które nie?”): its own last bid (`gold`)
// beside the price that won (`price`) and the winner. Written from the
// bids kept for "Licytuję", in the batch that settles the offer, before
// they go; each of those bidders' oldest lines past the data's number go.
const lostLines = (db, offer, winnerId, winnerName, price, now) => [
  db
    .prepare(
      `INSERT INTO market_log (character_id, event, other, other_name, kind, good, count, item, price, gold, created_at)
       SELECT character_id, 'lost', 'player', ?, ?, ?, ?, ?, ?, amount, ? FROM market_bids WHERE offer_id = ? AND character_id != ?`,
    )
    .bind(winnerName, offer.kind, offer.good, offer.count, offer.item, price, now, offer.id, winnerId),
  db
    .prepare(
      `DELETE FROM market_log WHERE character_id IN (SELECT character_id FROM market_bids WHERE offer_id = ? AND character_id != ?)
       AND id NOT IN (SELECT kept.id FROM market_log kept WHERE kept.character_id = market_log.character_id ORDER BY kept.id DESC LIMIT ?)`,
    )
    .bind(offer.id, winnerId, tuning().log.entries),
];

// The bids kept for "Licytuję" go once their offer is settled.
const bidsGone = (db, offer) => db.prepare('DELETE FROM market_bids WHERE offer_id = ?').bind(offer.id);

// An offer sold by the piece closed (`event`: expired at its end or
// withdrawn by its seller): what is left goes back to the seller. With some
// of it sold, it is a sale as any other from now on, of the pieces sold for
// the gold paid: one for the averages and for the seller's Punkty Sławy.
function piecesClosed(db, offer, event, now) {
  const sold = offer.listed - offer.count;
  return [
    db
      .prepare('UPDATE market_offers SET state = ?, count = ?, bid = ?, settled_at = ?, version = version + 1 WHERE id = ?')
      .bind(sold > 0 ? 'sold' : event === 'withdrawn' ? 'cancelled' : 'expired', sold > 0 ? sold : offer.count, sold > 0 ? offer.takings : null, now, offer.id),
    goodsParcel(db, offer, offer.seller_id, 'returned', 0, now),
    ...offerLine(db, offer, offer.seller_id, { event, listed: sold > 0 ? offer.listed : null }, now),
    ...(sold > 0 ? saleFamePoints(db, offer.seller_id, offer.id, now) : []),
    db.prepare('DELETE FROM market_buyers WHERE offer_id = ?').bind(offer.id),
  ];
}

// Whether an offer that ran out stands on: put up until sold (the oak's Do
// skutku, `keep_hours`), with nobody bidding and its goods still known.
const goesOn = (offer) => brotherhoodsOn() && offer.keep_hours > 0 && offer.bidder_id === null && (offer.kind === 'item' || isCardGood(offer.kind) || knownGood(offer.kind, offer.good));

// The offers whose time ran out (questions 238 A, 239 A): a sold one gives
// its bidder the goods and its seller the gold, and one without a bid goes
// back to its seller (the test version's own trader just takes it away).
// Each settles once, in a batch of its own; one that fails waits for the
// next time and keeps the others from nothing. The Rejestr writes it down
// for both sides.
export async function settleMarket(db, now) {
  const ended = await db
    .prepare("SELECT *, (SELECT name FROM characters WHERE id = market_offers.bidder_id) AS bidder_name FROM market_offers WHERE state = 'open' AND ends_at <= ? ORDER BY ends_at LIMIT 100")
    .bind(now)
    .all();
  for (const offer of ended.results) {
    if (goesOn(offer)) {
      // As long again as it was put up for, or as many times as that has
      // passed since it ran out.
      const length = offer.keep_hours * 3600000;
      const until = offer.ends_at + Math.ceil((now - offer.ends_at + 1) / length) * length;
      await db.prepare("UPDATE market_offers SET ends_at = ?, version = version + 1 WHERE id = ? AND state = 'open' AND version = ?").bind(until, offer.id, offer.version).run();
      continue;
    }
    if (offer.piece_price !== null) {
      try {
        await db.batch([assertion(db, "EXISTS (SELECT 1 FROM market_offers WHERE id = ? AND state = 'open' AND version = ?)", [offer.id, offer.version]), ...piecesClosed(db, offer, 'expired', now)]);
      } catch (error) {
        if (!raced(error)) console.error(error);
      }
      continue;
    }
    const sold = offer.bidder_id !== null;
    const goods = sold
      ? [goodsParcel(db, offer, offer.bidder_id, 'won', offer.bid, now)]
      : offer.seller_id === null
        ? []
        : [goodsParcel(db, offer, offer.seller_id, 'returned', 0, now)];
    const lines = sold
      ? soldLines(db, offer, 'won', offer.bidder_id, offer.bidder_name, offer.bid, now)
      : offer.seller_id === null
        ? []
        : offerLine(db, offer, offer.seller_id, { event: 'expired' }, now);
    try {
      await db.batch([
        assertion(db, "EXISTS (SELECT 1 FROM market_offers WHERE id = ? AND state = 'open' AND version = ?)", [offer.id, offer.version]),
        db.prepare('UPDATE market_offers SET state = ?, settled_at = ?, version = version + 1 WHERE id = ?').bind(sold ? 'sold' : 'expired', now, offer.id),
        ...goods,
        ...(sold ? goldParcel(db, offer, offer.bid, now) : []),
        ...lines,
        ...(sold ? lostLines(db, offer, offer.bidder_id, offer.bidder_name, offer.bid, now) : []),
        bidsGone(db, offer),
      ]);
    } catch (error) {
      if (!raced(error)) console.error(error);
    }
  }
}

// A stack the game still knows; one it no longer has is not put up (nor
// traded under the Kontrakty Kupców, contracts.js).
export function knownGood(kind, key) {
  if (kind === 'herb') return Boolean(content().herbsById[key]);
  if (kind === 'potion') return Boolean(content().potionsById[key]);
  if (kind === 'part') return Boolean(content().partsById[key]);
  if (kind === 'mineral') return Object.hasOwn(content().mineralsById, key);
  if (kind === 'scroll') return Boolean(scrollById(key));
  if (kind === 'pantry') return Boolean(content().pantryById[key]);
  if (isCardGood(kind)) return knownCard(kind, key);
  if (kind !== 'material') return false;
  const { materialId, rarityId } = parseStack(key);
  return Boolean(content().materialsById[materialId] && content().raritiesById[rarityId]);
}

// What the character can put up: the items in its bag and its stacks, each
// with what the scrapper pays this character for it (`price` of an item,
// `scrap` of one piece), with the Skup złomu's bonus, as in the bag (the
// author: "Niech przy wyborze czegoś do wystawienia na licytacji pokazuje za
// ile dany przedmiot idzie u złomiarza"); and its cards of Talia Systemu
// (`cards`, ownedCards in card-goods.js), each with whether a match running
// now holds it (`busy`). An item bound to the account (#418, #453) never
// goes up, so it is not on the list.
export function sellable(player, now, cards = []) {
  const { row } = player;
  const levels = campLevels(player.buildings, now, content());
  const sellBonus = sellBonusWith(player.row, levels);
  const sellTerms = sellTermsWith(player, levels);
  const stacks = { herb: herbsOf(row), potion: potionsOf(row), material: JSON.parse(row.materials ?? '{}'), part: JSON.parse(row.parts ?? '{}'), mineral: mineralsOf(row), pantry: pantryOf(row) };
  // The innkeeper pays the Spiżarnia's goods their own price, without it.
  const withBonus = (goods) => (typeof goods.scrap === 'number' && goods.kind !== 'pantry' ? { ...goods, scrap: goods.scrap * (1 + sellBonus) } : goods);
  // A favourite may go up too, and is no favourite after it (favorites.js);
  // its star shows on the list.
  const favorites = favoriteIds(row);
  return {
    items: bagItems(player)
      .filter((item) => !item.bound)
      .map((item) => ({ id: item.id, ...itemView(item, content(), { sellBonus: sellTerms }), ...(favorites.has(item.id) && { favorite: true }) })),
    stacks: [
      ...STACKS.flatMap((kind) =>
        Object.entries(stacks[kind])
          .filter(([key, count]) => count > 0 && knownGood(kind, key))
          .map(([key, count]) => withBonus(goodsView(kind, key, count))),
      ),
      // The scrolls (1061), each in a number column of its own.
      ...Object.entries(scrollsOf(row)).map(([key, count]) => goodsView('scroll', key, count)),
      ...cards.map((card) => ({ ...goodsView(card.kind, card.id, card.copies), ...(card.busy && { busy: true }), decks: card.decks })),
    ],
  };
}

// The character's cards for the Targowisko, where the game has them: those
// it can put up (ownedCards, each with the decks it is in), and the copies
// of each it has (`have`, by "kind:id"), which every card's offer tells it,
// with the words of the page.
export async function marketCards(db, row) {
  if (!cardsHere()) return { own: [], view: null };
  const [collection, effects] = await Promise.all([cardCollection(db, row.id), effectCollection(db, row.id)]);
  const have = Object.fromEntries([...[...collection].map(([id, copies]) => [`card:${id}`, copies]), ...[...effects].map(([id, copies]) => [`effect-card:${id}`, copies])]);
  const inDecks = await cardDecks(db, row.id, collection);
  return { own: await ownedCards(db, row.id, { collection, effects, with: (kind, id) => ({ decks: inDecks(kind, id) }) }), view: { have, texts: goodsWords(), maxLevel: content().cards.stats.maxLevel } };
}

// The wandering trader for the character: on his day of the week, or today
// when "Testuj Osadę" called him on the test version.
function wandererFor(row, stored, now) {
  const today = questPeriod('daily', now, content());
  const called = stored.market?.wandererCalled === today.key ? today : undefined;
  return wandererGoods({ level: row.level, classId: gearKey(row.class_id, row.evolution, content()), classLevel: row.class_level, seed: row.id }, now, content(), called, brotherhoodPerk('wandererItems', stored.reputation, content()), leafOf(row, 'legendary-goods') > 0);
}

// The residents' offers (242 A): the merchant's goods of the day with what
// the character may still buy of each, at its relation with him (287 A),
// and the wandering trader's items on his day.
export function residentsView(player, stored, now) {
  const stock = merchantStock(now, content());
  const bought = stored.market?.day === stock.day ? (stored.market.bought ?? {}) : {};
  const { row } = player;
  const wanderer = wandererFor(row, stored, now);
  const taken = stored.market?.wandererDay === wanderer.comes.key ? (stored.market.wanderer ?? []) : [];
  const points = merchantPoints(stored);
  const team = teamOf(row);
  return {
    merchant: {
      endsAt: stock.endsAt,
      discount: relationDiscount(points, content()),
      // How much slower than a stranger's his material prices rise with
      // the character's level (1658).
      slower: 1 - merchantLevelGrowth(points, content()),
      goods: stock.goods.map((good) => ({ ...goodsView(good.kind, good.key, 1), id: good.id, price: merchantPrice(good, points, row.level, content()), left: Math.max(0, good.stock - (bought[good.id] ?? 0)) })),
    },
    wanderer: {
      startsAt: wanderer.comes.startsAt,
      endsAt: wanderer.comes.endsAt,
      goods:
        wanderer.goods?.map((good) => ({
          id: good.id,
          name: itemName(good.item, content()),
          rarity: good.item.rarity,
          level: good.item.level,
          item: itemView(good.item, content()),
          price: good.price,
          bought: taken.includes(good.id),
          wearers: wearersOf(good.item, team, content()),
          wearFrom: wearFromOf(good.item, team, content()),
        })) ?? null,
    },
  };
}

// The other players' open offers in a light form, with the character's own
// last bid on each (market_bids), for the search's filters and counts.
const lightOffers = (db, row, now) =>
  db
    .prepare(
      // `IS NOT`: the test version's own offers have no seller.
      `SELECT market_offers.id, kind, good, count, start_price, buy_now, piece_price, listed, bid, ends_at, json_extract(item, '$.base') AS base, json_extract(item, '$.slot') AS slot,
         json_extract(item, '$.rarity') AS rarity, json_extract(item, '$.level') AS item_level, market_bids.amount AS my_bid
       FROM market_offers LEFT JOIN market_bids ON market_bids.offer_id = market_offers.id AND market_bids.character_id = ?
       WHERE state = 'open' AND ends_at > ? AND seller_id IS NOT ?`,
    )
    .bind(row.id, now, row.id);

// The offers the search `asked` shows (browseOffers in the engine) among
// the `light` ones, and the views of the page's offers only, in the page's
// order.
async function browsed(db, row, team, asked, light) {
  const found = browseOffers(
    light.map((offer) => ({
      id: offer.id,
      kind: offer.kind,
      key: offer.good,
      count: offer.count,
      item: offer.kind === 'item' ? { base: offer.base, slot: offer.slot, rarity: offer.rarity, level: offer.item_level } : null,
      startPrice: offer.start_price,
      buyNow: offer.buy_now,
      piecePrice: offer.piece_price,
      listed: offer.listed,
      bid: offer.bid,
      endsAt: offer.ends_at,
      myBid: offer.my_bid,
    })),
    asked,
    team,
    content(),
  );
  const rows =
    found.ids.length === 0
      ? []
      : (
          await db
            .prepare(
              `SELECT market_offers.*, market_bids.amount AS my_bid FROM market_offers
               LEFT JOIN market_bids ON market_bids.offer_id = market_offers.id AND market_bids.character_id = ?
               WHERE market_offers.id IN (SELECT value FROM json_each(?)) AND state = 'open'`,
            )
            .bind(row.id, JSON.stringify(found.ids))
            .all()
        ).results;
  const byId = new Map(rows.map((offer) => [offer.id, offer]));
  return { ...found, offers: found.ids.map((id) => byId.get(id)).filter(Boolean) };
}

// The numbers of putting up an offer: the character's own fee and longest
// auction, by the Kompania Kupców (592), the longest without it, which the
// hours start at, the shortest, the highest price, and how many offers it
// may have open at once (240 A).
export function listingNumbers(reputation) {
  const { minHours, maxPrice, hours: usualHours } = tuning();
  return {
    fee: brotherhoodPerk('marketFee', reputation, content()),
    hours: brotherhoodPerk('auctionHours', reputation, content()),
    usualHours,
    minHours,
    maxPrice,
    limit: offerLimit(reputation, content()),
  };
}

// Whether the character may put an offer up until it is sold (the oak's Do
// skutku).
export const keepsUp = (row) => (leafOf(row, 'relist') > 0 ? { keep: true } : {});

// The Targowisko for "Wystaw na Targowisku" on a card of the bag (a
// player's proposal passed on by the author, 27.11.2026: „brak możliwości
// wystawienia przedmiotu bezpośrednio z menu plecaka”), in the character's
// view: the numbers of putting up an offer and the offers open now (`open`).
// `ends`: when each of the character's open offers ends, as playerOf reads
// them; one past its end is settled at the next request to the Targowisko
// and holds no place any more.
export function bagMarket(row, ends, now) {
  return { ...listingNumbers(settlementOf(row).reputation), ...keepsUp(row), open: ends.filter((at) => at > now).length };
}

// Goods back without a buyer, or taken back, that can go up again straight
// from their parcel (relistParcel): goods the Targowisko takes and the game
// still knows.
const relistable = (parcel) => parcel.reason === 'returned' && tuning().kinds.includes(parcel.kind) && (parcel.kind === 'item' || knownGood(parcel.kind, parcel.good));

// What "Wystaw ponownie" fills in (a player's idea passed on by the author,
// 7.12.2026: „wystaw ponownie”, with the same price, to change if need be):
// the starting price, "Kup teraz" and the hours of the offer they came back
// from, the hours within what the character may choose now. Of one sold by
// the piece, its price and what is left's share of the price of the whole;
// a single piece left goes up for that price alone.
function relistView(parcel, reputation) {
  const { minHours } = tuning();
  const longest = brotherhoodPerk('auctionHours', reputation, content());
  const hours = parcel.offer_ends_at && parcel.offer_created_at ? Math.round((parcel.offer_ends_at - parcel.offer_created_at) / 3600000) : longest;
  const length = { hours: Math.min(longest, Math.max(minHours, hours)) };
  if (parcel.offer_piece_price) {
    const whole = wholePrice({ buyNow: parcel.offer_buy_now, listed: parcel.offer_listed, count: parcel.count, piecePrice: parcel.offer_piece_price });
    return { startPrice: whole, buyNow: whole, ...(parcel.count > 1 && { piecePrice: parcel.offer_piece_price }), ...length };
  }
  return { startPrice: parcel.offer_start_price ?? null, buyNow: parcel.offer_buy_now ?? null, ...length };
}

// What waits for a character, with the offer each parcel came from: for
// "Wystaw ponownie" (relistView), and for what gold is for.
const waitingParcels = (db, row) =>
  db
    .prepare(
      `SELECT market_parcels.*, market_offers.start_price AS offer_start_price, market_offers.buy_now AS offer_buy_now,
              market_offers.piece_price AS offer_piece_price, market_offers.listed AS offer_listed,
              market_offers.created_at AS offer_created_at, market_offers.ends_at AS offer_ends_at,
              market_offers.state AS offer_state, market_offers.kind AS offer_kind, market_offers.good AS offer_good, market_offers.count AS offer_count, market_offers.item AS offer_item
       FROM market_parcels LEFT JOIN market_offers ON market_offers.id = market_parcels.offer_id
       WHERE market_parcels.character_id = ? ORDER BY market_parcels.id`,
    )
    .bind(row.id);

const parcelView = (parcel, reputation) => ({
  id: parcel.id,
  reason: parcel.reason,
  goods: goodsView(parcel.kind, parcel.good, parcel.count, parcel.item),
  ...(relistable(parcel) && { relist: relistView(parcel, reputation) }),
});

// The same for the Targowisko's own screen, the gold of a sale with what was
// sold (`of`) and of how many put up, of an offer sold by the piece; goods
// back say how they came (`back`): what nobody bought of a stack sold by the
// piece ("rest"), or taken back by their seller ("withdrawn").
const BACK = { sold: 'rest', cancelled: 'withdrawn' };
export async function parcelViews(db, row) {
  const { reputation } = settlementOf(row);
  const { results } = await waitingParcels(db, row).all();
  return results.map((parcel) => {
    const part = parcel.offer_listed !== null && parcel.offer_state === 'open';
    return {
      ...parcelView(parcel, reputation),
      ...(parcel.reason === 'sold' &&
        parcel.offer_kind && {
          of: goodsView(parcel.offer_kind, parcel.offer_good, part ? parcel.offer_listed - parcel.offer_count : parcel.offer_count, parcel.offer_item),
          ...(parcel.offer_listed !== null && { listed: parcel.offer_listed }),
        }),
      ...(parcel.reason === 'returned' && BACK[parcel.offer_state] && { back: BACK[parcel.offer_state] }),
    };
  });
}

// The reputation for trade today, and how much of it a day gives.
export const tradeNow = (row, now) => tradeView(settlementOf(row).marketTrade, row.level, now, content(), tuning().reputation);

async function marketView(db, player, now, asked = {}) {
  const { row } = player;
  const stored = settlementOf(row);
  const team = teamOf(row);
  const [light, mine, parcels] = await db.batch([
    lightOffers(db, row, now),
    db.prepare("SELECT * FROM market_offers WHERE state = 'open' AND seller_id = ? ORDER BY ends_at").bind(row.id),
    waitingParcels(db, row),
  ]);
  const [found, cards] = await Promise.all([browsed(db, row, team, asked, light.results), marketCards(db, row)]);
  const day = questPeriod('daily', now, content()).key;
  const { reputation, browse } = tuning();
  return {
    ...listingNumbers(stored.reputation),
    ...keepsUp(row),
    // The page of the search (browseOffers): the offers in its order, how
    // many it found in all, how many each choice holds, the search as made,
    // and how many more "Pokaż kolejne" adds, up to the most.
    offers: found.offers.map((offer) => offerView(offer, row, team)),
    found: found.found,
    counts: found.counts,
    view: found.view,
    near: found.near,
    page: browse.page,
    most: browse.most,
    // The companions, for the comparison with what each wears.
    team: teamView(team),
    // The Tiers the search's Tier choice names (counts.tiers by their
    // number), from the class level each asks for.
    tiers: content().encyclopedia.tiers.map((/** @type {{ name: string, classLevel: number }} */ tier, index) => ({ id: String(index + 1), name: tier.name, classLevel: tier.classLevel })),
    mine: mine.results.map((offer) => offerView(offer, row, team)),
    parcels: parcels.results.map((parcel) => parcelView(parcel, stored.reputation)),
    sellable: sellable(player, now, cards.own),
    ...(cards.view && { cards: cards.view }),
    trade: tradeView(stored.marketTrade, row.level, now, content(), reputation),
    ...residentsView(player, stored, now),
  };
}

// The answer: the Targowisko after the request, with the search the page
// asked for (askedView).
async function respond(db, session, now, extra = {}, body = {}) {
  const player = await loadPlayer(db, session.userId);
  // The Targowisko's own screens (market-pages.js) get the one they show.
  if (body?.at) return json({ ...extra, screen: await marketScreen(db, player, now, body.at), character: characterView(player, now) });
  return json({ ...extra, market: await marketView(db, player, now, askedView(body?.view)), character: characterView(player, now) });
}

export async function requireMarket(context) {
  const { session, player } = await requirePlayer(context);
  requireOpen(player.row);
  await settleMarket(context.env.DB, context.now);
  return { session, player, db: context.env.DB };
}

// GET /api/market?show=&kind=&classId=&who=&tier=&rarity=&category=&sort=&limit=:
// the Targowisko for the page, the players' offers as the search asks.
export async function getMarket(context) {
  const { session, db } = await requireMarket(context);
  return respond(db, session, context.now, {}, { view: new URL(context.request.url).searchParams });
}

// GET /api/market/power?offerId= (or ?wanderer=, a good of the Wędrowny
// handlarz by its id): in the simplified mode (1690 A), what an offer's
// item would give the character and each companion who can put it on now
// (itemPowers), asked for when its card unfolds.
export async function getOfferPower(context) {
  const { player } = await requirePlayer(context);
  requireOpen(player.row);
  const params = new URL(context.request.url).searchParams;
  if (params.has('wanderer')) {
    const good = wandererFor(player.row, settlementOf(player.row), context.now).goods?.find((one) => one.id === params.get('wanderer'));
    if (!good) throw new ApiError(404, 'no_goods', 'Wędrownego handlarza dziś nie ma.');
    return json(itemPowers(player, good.item));
  }
  const id = Number(params.get('offerId'));
  const offer = Number.isSafeInteger(id) ? await context.env.DB.prepare("SELECT kind, item FROM market_offers WHERE id = ? AND state = 'open'").bind(id).first() : null;
  if (offer?.kind !== 'item') throw new ApiError(404, 'no_offer', 'Tej oferty już nie ma.');
  return json(itemPowers(player, JSON.parse(offer.item)));
}

// The other side of a line of the Rejestr, named in the page's language.
function otherName(line) {
  if (line.other === 'merchant') return content().residentsById[tuning().resident]?.name ?? null;
  if (line.other === 'wanderer') return t('Wędrowny handlarz');
  if (line.other === 'test') return tuning().testSeller;
  if (line.other === 'many') return null;
  return line.other_name;
}

// The goods of a line as an offer shows them; ones the game no longer
// knows by their name alone, as the line may be older than a change of the
// data.
function lineGoods(line) {
  try {
    return goodsView(line.kind, line.good, line.count, line.item);
  } catch {
    return { kind: line.kind, key: line.good, count: line.count, name: line.good ?? '?' };
  }
}

// GET /api/market/log: the character's Rejestr, the newest first (the
// author, 10.11.2026: "Zbudować rejestr na targowisku sprzedanych i
// odebranych przedmiotów (oraz wygranych w licytacjach)"): what it sold, to
// whom and for how much (with the gold it got after the fee), what it
// bought or won and from whom, and what came back without a buyer or was
// taken back; `since`, the version of the game it is kept from, and
// `limit`, how many lines it keeps. The offers that ended are settled
// first, so their lines are there.
export async function getMarketLog(context) {
  const { player, db } = await requireMarket(context);
  const { log } = tuning();
  const lines = await db.prepare('SELECT * FROM market_log WHERE character_id = ? ORDER BY id DESC LIMIT ?').bind(player.row.id, log.entries).all();
  return json({
    since: log.since,
    limit: log.entries,
    log: lines.results.map((line) => ({
      id: line.id,
      event: line.event,
      at: line.created_at,
      goods: lineGoods(line),
      price: line.price,
      gold: line.gold,
      // Of an offer sold by the piece: how many went up in all.
      ...(line.listed !== null && { listed: line.listed }),
      ...(line.other === 'many' && { many: true }),
      with: otherName(line),
    })),
  });
}

// GET /api/market/averages: what a piece of each good went for on the
// Targowisko lately (a player's idea passed on by the author, 15.12.2026:
// the average price of herbs, potions and goods): over the offers sold in
// the last `averageDays` days, the gold their buyers paid and the pieces
// they bought, by "kind:key", for every good but the items to put on. The
// test version's own trader (no seller) does not count. The offers that
// ended are settled first, so their sales are in it. An offer that ended
// before those days and was settled only after their start is left out,
// so that the search keeps to the index of the state and the end.
export async function getMarketAverages(context) {
  const { db } = await requireMarket(context);
  return json(await marketAverages(db, context.now));
}

// The goods players sold on the Targowisko in its last `averageDays` days,
// by "kind:good", with the gold paid for them and their pieces (also the
// prices of the Kontrakt na zamówienie, contracts.js). The pieces sold so far
// of an offer still open count at once.
export async function marketAverages(db, now) {
  const days = tuning().averageDays;
  const since = now - days * 86400000;
  const sold = await db
    .prepare(
      `SELECT kind, good, SUM(gold) AS gold, SUM(pieces) AS pieces FROM (
         SELECT kind, good, bid AS gold, count AS pieces FROM market_offers
         WHERE state = 'sold' AND ends_at >= ? AND settled_at >= ? AND kind <> 'item' AND good IS NOT NULL AND seller_id IS NOT NULL
         UNION ALL
         SELECT kind, good, takings, listed - count FROM market_offers WHERE state = 'open' AND piece_price IS NOT NULL AND listed > count)
       GROUP BY kind, good`,
    )
    .bind(since, since)
    .all();
  const prices = {};
  for (const row of sold.results) if (row.pieces > 0) prices[`${row.kind}:${row.good}`] = { gold: row.gold, pieces: row.pieces };
  return { days, prices };
}

// The prices a request asks for `count` pieces: the starting price and "Kup
// teraz" (null without one) of an auction, the two the same with "Kup teraz"
// alone (fixedPrice in the engine); or, sold by the piece, `piecePrice` and the
// price of the whole, all the pieces at that price where the seller left it
// empty.
function askedPrices(body, count) {
  const empty = (value) => value === null || value === undefined || value === '';
  if (empty(body.piecePrice)) return { startPrice: body.startPrice, buyNow: empty(body.buyNow) ? null : body.buyNow, piecePrice: null };
  const whole = empty(body.buyNow) ? count * body.piecePrice : body.buyNow;
  return { startPrice: whole, buyNow: whole, piecePrice: body.piecePrice };
}

// The auction's length asked for (from minHours to hours, the longest
// without a choice).
const askedHours = (body) => (body.hours === null || body.hours === undefined ? tuning().hours : body.hours);

// The row of an offer `row`'s character puts up now, with the fee of its
// standing with the Kompania Kupców (592), which stays with the offer.
const opened = (db, row, { kind, good, count, item = null, prices, hours, foreignCount, keep = false }, now) =>
  db
    .prepare(
      `INSERT INTO market_offers (seller_id, seller_user_id, seller_name, kind, good, count, item, start_price, buy_now, created_at, ends_at, fee, foreign_count, piece_price, listed, keep_hours)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      row.id,
      row.user_id,
      row.name,
      kind,
      good,
      count,
      item,
      prices.startPrice,
      prices.buyNow,
      now,
      now + hours * 3600000,
      brotherhoodPerk('marketFee', settlementOf(row).reputation, content()),
      foreignCount,
      prices.piecePrice,
      prices.piecePrice === null ? null : count,
      // Until sold, with the oak's Do skutku (oak.js).
      keep === true && leafOf(row, 'relist') > 0 ? hours : 0,
    );

// POST /api/market/list { kind, key or itemId, count, startPrice, buyNow,
// piecePrice, hours }: the goods leave the character and the offer opens for
// the hours chosen (from minHours to hours, the longest without a choice).
export async function listOffer(context) {
  const { session, player, db } = await requireMarket(context);
  const { row } = player;
  const body = await readJson(context.request);
  const kind = body.kind;
  // Copies of a card of Talia Systemu leave the collection (listCard).
  if (isCardGood(kind)) return listCard(context, session, player, body);
  const item = kind === 'item' ? player.items.find((one) => one.id === Number(body.itemId) && !one.equippedSlot) : null;
  requireOffRack(player, item);
  requireNotInSetting(player, item);
  // An item bound to the account is not for sale to others (#418, #453).
  requireUnbound(item);
  const column = COLUMNS[kind];
  const key = typeof body.key === 'string' ? body.key : null;
  // A scroll is kept in a number column of its own (1061).
  const scroll = kind === 'scroll' && knownGood(kind, key) ? SCROLL_COLUMNS[key] : null;
  const held = kind === 'item' ? (item ? 1 : 0) : scroll ? scrollHeld(row, key) : column && key && knownGood(kind, key) ? (JSON.parse(row[column] ?? '{}')[key] ?? 0) : 0;
  const open = (await db.prepare("SELECT COUNT(*) AS open FROM market_offers WHERE seller_id = ? AND state = 'open'").bind(row.id).first()).open;
  const { reputation } = settlementOf(row);
  const limit = offerLimit(reputation, content());
  const count = kind === 'item' ? 1 : body.count;
  const prices = askedPrices(body, count);
  const hours = askedHours(body);
  // Longer auctions with the Kompania Kupców (592).
  const block = listBlock({ kind, count, ...prices, hours }, held, open, limit, content(), brotherhoodPerk('auctionHours', reputation, content()));
  if (block) throw new ApiError(block.code === 'too_many' || block.code === 'not_enough' ? 409 : 400, block.code, block.message);
  // How many of the stack's pieces came from other players: they go along
  // with the offer and come back so if nobody buys it (923 A). The
  // character's own pieces leave first, as wherever stacks leave the bag
  // (settleDiscoveries counts the trade's pieces out of what stays).
  const foreignHeld = item || scroll ? 0 : Math.min(held, JSON.parse(row.foreign_stacks ?? '{}')[`${kind}:${key}`] ?? 0);
  const foreignCount = item ? 0 : Math.max(0, count - (held - foreignHeld));
  const now = context.now;
  const data = item ? JSON.stringify(Object.fromEntries(Object.entries(item).filter(([field]) => field !== 'id' && field !== 'equippedSlot'))) : null;
  const still = item
    ? [`(SELECT COUNT(*) FROM items WHERE id = ? AND character_id = ? AND slot IS NULL AND ${UNBOUND}) = 1`, [item.id, row.id]]
    : scroll
      ? [`(SELECT ${scroll} FROM characters WHERE id = ?) >= ?`, [row.id, count]]
      : [`COALESCE((SELECT json_extract(${column}, ?) FROM characters WHERE id = ?), 0) >= ?`, [jsonPath(key), row.id, count]];
  await atomically(db, [
    assertion(db, `(SELECT version FROM characters WHERE id = ?) = ? AND (SELECT COUNT(*) FROM market_offers WHERE seller_id = ? AND state = 'open') < ? AND ${still[0]}`, [
      row.id,
      row.version,
      row.id,
      limit,
      ...still[1],
    ]),
    item
      ? db.prepare('DELETE FROM items WHERE id = ? AND character_id = ? AND slot IS NULL').bind(item.id, row.id)
      : scroll
        ? db.prepare(`UPDATE characters SET ${scroll} = ${scroll} - ? WHERE id = ?`).bind(count, row.id)
        : db
            .prepare(
              `UPDATE characters SET ${column} = CASE WHEN json_extract(${column}, ?) > ? THEN json_set(${column}, ?, json_extract(${column}, ?) - ?) ELSE json_remove(${column}, ?) END WHERE id = ?`,
            )
            .bind(jsonPath(key), count, jsonPath(key), jsonPath(key), count, jsonPath(key), row.id),
    // An item put up is no favourite any more (favorites.js).
    db.prepare(`UPDATE characters SET favorites = ${withoutFavorites}, version = version + 1 WHERE id = ?`).bind(JSON.stringify(item ? [item.id] : []), row.id),
    opened(db, row, { kind, good: item ? null : key, count, item: data, prices, hours, foreignCount, keep: body.keep }, now),
    // An offer put up, for the masters' trials (the Bractwa module, #366).
    ...featGains(db, row.id, { listings: 1 }),
  ]);
  return respond(db, session, now, {}, body);
}

// "Wystaw" of a card of Talia Systemu (card-goods.js; the author,
// 19.11.2026: „powinno się móc nimi też handlować”): the copies asked leave
// the character's collection, those from others first (cardAfter), while
// it holds them and no match running now plays the card; how many of them
// came from others goes with the offer, and comes back so if nobody buys it
// (as goods do, 923 A).
// The deck it was in keeps its place: with every copy gone it is incomplete
// until the card comes back.
async function listCard(context, session, player, body) {
  const { row } = player;
  const db = context.env.DB;
  const { kind } = body;
  const key = typeof body.key === 'string' ? body.key : null;
  const known = knownCard(kind, key);
  const [held, busy, open] = await Promise.all([
    known ? heldCards(db, row.id, kind, [key]).then((found) => found.get(key)) : { copies: 0, traded: 0 },
    known ? cardBusy(db, kind, row.id, key) : false,
    db.prepare("SELECT COUNT(*) AS open FROM market_offers WHERE seller_id = ? AND state = 'open'").bind(row.id).first('open'),
  ]);
  const { reputation } = settlementOf(row);
  const limit = offerLimit(reputation, content());
  const prices = askedPrices(body, body.count);
  const hours = askedHours(body);
  const block = listBlock({ kind, count: body.count, ...prices, hours }, held.copies, open, limit, content(), brotherhoodPerk('auctionHours', reputation, content()));
  if (block?.code === 'not_enough') throw new ApiError(409, 'not_enough', held.copies > 0 ? filled(goodsWords().fewer, { count: held.copies }) : goodsWords().missing);
  if (block) throw new ApiError(block.code === 'too_many' ? 409 : 400, block.code, block.message);
  if (busy) throw new ApiError(409, 'card_in_match', goodsWords().inMatch);
  const { count } = body;
  const { after, foreign, own } = leaving(held, count);
  const same = heldCondition(kind, row.id, key, held);
  const free = freeCondition(kind, row.id, key);
  const now = context.now;
  await atomically(db, [
    assertion(db, `(SELECT version FROM characters WHERE id = ?) = ? AND (SELECT COUNT(*) FROM market_offers WHERE seller_id = ? AND state = 'open') < ? AND ${same.sql} AND ${free.sql}`, [
      row.id,
      row.version,
      row.id,
      limit,
      ...same.binds,
      ...free.binds,
    ]),
    setCopies(db, kind, row.id, key, after, now),
    ...givenAway(db, kind, row.id, { [key]: own }),
    // The version moves with the collection (card-goods.js).
    db.prepare('UPDATE characters SET version = version + 1 WHERE id = ?').bind(row.id),
    opened(db, row, { kind, good: key, count, prices, hours, foreignCount: foreign, keep: body.keep }, now),
    // An offer put up, for the masters' trials (the Bractwa module, #366).
    ...featGains(db, row.id, { listings: 1 }),
  ]);
  return respond(db, session, now, {}, body);
}

// POST /api/market/relist { parcel, startPrice, buyNow, piecePrice, hours }: goods that
// came back without a buyer, or were taken back, go up again straight from
// their parcel, without going through the bag (a player's idea passed on by
// the author, 7.12.2026: „wystaw ponownie”), whole, as they were put up,
// with the pieces from others that came along (923 A) and the fee of now.
// The parcel goes in the same batch as the offer opens, so two taps never
// put it up twice.
export async function relistParcel(context) {
  const { session, player, db } = await requireMarket(context);
  const { row } = player;
  const body = await readJson(context.request);
  const parcel = await db.prepare("SELECT * FROM market_parcels WHERE id = ? AND character_id = ? AND reason = 'returned'").bind(Number(body.parcel), row.id).first();
  if (!parcel) throw new ApiError(409, 'nothing', 'Tej paczki już nie ma.');
  if (!relistable(parcel)) throw new ApiError(400, 'invalid_kind', 'Tego nie wystawisz na Targowisku.');
  const open = await db.prepare("SELECT COUNT(*) AS open FROM market_offers WHERE seller_id = ? AND state = 'open'").bind(row.id).first('open');
  const { reputation } = settlementOf(row);
  const limit = offerLimit(reputation, content());
  const prices = askedPrices(body, parcel.count);
  const hours = askedHours(body);
  const block = listBlock({ kind: parcel.kind, count: parcel.count, ...prices, hours }, parcel.count, open, limit, content(), brotherhoodPerk('auctionHours', reputation, content()));
  if (block) throw new ApiError(block.code === 'too_many' || block.code === 'not_enough' ? 409 : 400, block.code, block.message);
  const now = context.now;
  await atomically(db, [
    assertion(db, "EXISTS (SELECT 1 FROM market_parcels WHERE id = ? AND character_id = ?) AND (SELECT COUNT(*) FROM market_offers WHERE seller_id = ? AND state = 'open') < ?", [
      parcel.id,
      row.id,
      row.id,
      limit,
    ]),
    db.prepare('DELETE FROM market_parcels WHERE id = ? AND character_id = ?').bind(parcel.id, row.id),
    opened(db, row, { kind: parcel.kind, good: parcel.good, count: parcel.count, item: parcel.item, prices, hours, foreignCount: parcel.foreign_count ?? 0, keep: body.keep }, now),
    // An offer put up, for the masters' trials (the Bractwa module, #366).
    ...featGains(db, row.id, { listings: 1 }),
  ]);
  return respond(db, session, now, {}, body);
}

async function offerRow(db, id) {
  const offer = await db.prepare('SELECT * FROM market_offers WHERE id = ?').bind(Number(id)).first();
  if (!offer) throw new ApiError(404, 'no_offer', 'Tej oferty już nie ma.');
  return offer;
}

// The outbid gets the gold of their bid back at once (238 A).
const refund = (db, offer) => (offer.bidder_id === null ? [] : [db.prepare('UPDATE characters SET gold = gold + ? WHERE id = ?').bind(offer.bid, offer.bidder_id)]);

// POST /api/market/bid { offerId, amount }: the bid takes the gold at once.
export async function bidOnOffer(context) {
  const { session, player, db } = await requireMarket(context);
  const { row } = player;
  const body = await readJson(context.request);
  const offer = await offerRow(db, body.offerId);
  const now = context.now;
  const block = bidBlock(offerOf(offer), { amount: body.amount, characterId: row.id, userId: row.user_id, gold: row.gold, now }, content());
  if (block) throw new ApiError(409, block.code, block.message);
  await atomically(db, [
    assertion(db, "EXISTS (SELECT 1 FROM market_offers WHERE id = ? AND state = 'open' AND version = ? AND ends_at > ?) AND (SELECT gold FROM characters WHERE id = ?) >= ?", [
      offer.id,
      offer.version,
      now,
      row.id,
      body.amount,
    ]),
    db.prepare('UPDATE market_offers SET bid = ?, bidder_id = ?, bidder_user_id = ?, bids = bids + 1, version = version + 1 WHERE id = ?').bind(body.amount, row.id, row.user_id, offer.id),
    db.prepare('UPDATE characters SET gold = gold - ?, version = version + 1 WHERE id = ?').bind(body.amount, row.id),
    ...refund(db, offer),
    // The bid kept for "Licytuję", which shows it also once outbid.
    db
      .prepare(
        'INSERT INTO market_bids (offer_id, character_id, amount, created_at) VALUES (?, ?, ?, ?) ON CONFLICT (offer_id, character_id) DO UPDATE SET amount = excluded.amount, created_at = excluded.created_at',
      )
      .bind(offer.id, row.id, body.amount, now),
  ]);
  return respond(db, session, now, { bid: { amount: body.amount } }, body);
}

// POST /api/market/buy { offerId, count }: "Kup teraz": the offer is sold at
// once, its goods wait for the buyer and its gold for the seller; of one
// sold by the piece, `count` pieces (buyPieces).
export async function buyOffer(context) {
  const { session, player, db } = await requireMarket(context);
  const { row } = player;
  const body = await readJson(context.request);
  const offer = await offerRow(db, body.offerId);
  if (offer.piece_price !== null) return buyPieces(context, session, player, body);
  const now = context.now;
  const block = bidBlock(offerOf(offer), { buyNow: true, characterId: row.id, userId: row.user_id, gold: row.gold, now }, content());
  if (block) throw new ApiError(409, block.code, block.message);
  const price = offer.buy_now;
  noDearer(price, body);
  // Straight into the bag (the author, 22.12.2026, 3175), and only where it is
  // full an item waits at the Targowisko as before.
  const got = intoBag(db, player, [{ ...offer, reason: 'bought', price }], now);
  await atomically(db, [
    assertion(db, "EXISTS (SELECT 1 FROM market_offers WHERE id = ? AND state = 'open' AND version = ? AND ends_at > ?) AND EXISTS (SELECT 1 FROM characters WHERE id = ? AND version = ? AND gold >= ?)", [
      offer.id,
      offer.version,
      now,
      row.id,
      row.version,
      price,
    ]),
    db
      .prepare("UPDATE market_offers SET state = 'sold', bid = ?, bidder_id = ?, bidder_user_id = ?, bids = bids + 1, settled_at = ?, version = version + 1 WHERE id = ?")
      .bind(price, row.id, row.user_id, now, offer.id),
    db.prepare('UPDATE characters SET gold = gold - ?, version = version + 1 WHERE id = ?').bind(price, row.id),
    ...refund(db, offer),
    ...(got.taken.length > 0 ? got.statements : [goodsParcel(db, offer, row.id, 'bought', price, now)]),
    ...goldParcel(db, offer, price, now),
    ...soldLines(db, offer, 'bought', row.id, row.name, price, now),
    ...lostLines(db, offer, row.id, row.name, price, now),
    bidsGone(db, offer),
  ]);
  return respond(db, session, now, { bought: { price, waits: got.taken.length === 0 } }, body);
}

// How many times a purchase of pieces is tried while others buy of the same
// offers at the same moment.
const TRIES = 4;

// Nobody pays more than the button said (`price` of the request: the author,
// 22.12.2026, 3175): what costs more by now is refused, with what it costs.
function noDearer(cost, { price }) {
  if (price === undefined || price === null) return;
  if (!Number.isInteger(price) || cost > price) throw new ApiError(409, 'dearer', `Cena się zmieniła. Teraz to ${cost} zł.`);
}

// Pieces bought of offers sold by the piece (22.12.2026): `parts`, who sells
// how many for how much ({ offer, count, cost }), in one batch. The goods go
// straight into the buyer's bag, which has room for any stack, the gold is
// taken once for all of them, and each seller's gathers in one parcel for the
// whole offer, the fee counted on all it has taken (piecesShare). A buyer's
// purchases of one offer are one deal for the achievements, and the seller's
// Punkty Sławy come once, as the offer closes: here with its last piece, else
// in piecesClosed. All of it holds only for the offers and the buyer's row as
// read (`atomically`), so two buyers at once never get more than there is, and
// two taps never buy twice.
async function takePieces(db, player, parts, now) {
  const { row } = player;
  const [{ offer: first }] = parts;
  const cost = parts.reduce((sum, part) => sum + part.cost, 0);
  const count = parts.reduce((sum, part) => sum + part.count, 0);
  const wanted = JSON.stringify(parts.map(({ offer }) => [offer.id, offer.version]));
  const known = new Set((await db.prepare('SELECT offer_id FROM market_buyers WHERE character_id = ? AND offer_id IN (SELECT value FROM json_each(?))').bind(row.id, JSON.stringify(parts.map(({ offer }) => offer.id))).all()).results.map((one) => one.offer_id));
  const deals = parts.filter(({ offer }) => !known.has(offer.id)).length;
  const { statements } = intoBag(db, player, [{ kind: first.kind, good: first.good, count, reason: 'bought', price: cost }], now);
  await atomically(db, [
    assertion(
      db,
      `(SELECT COUNT(*) FROM json_each(?) AS w JOIN market_offers AS o ON o.id = json_extract(w.value, '$[0]')
        WHERE o.version = json_extract(w.value, '$[1]') AND o.state = 'open' AND o.ends_at > ?) = ?
       AND EXISTS (SELECT 1 FROM characters WHERE id = ? AND version = ? AND gold >= ?)`,
      [wanted, now, parts.length, row.id, row.version, cost],
    ),
    db.prepare('UPDATE characters SET gold = gold - ?, version = version + 1 WHERE id = ?').bind(cost, row.id),
    ...statements,
    ...parts.flatMap((part) => soldPieces(db, row, part, now)),
    ...(deals > 0 ? featGains(db, row.id, { deals }) : []),
  ]);
  return { cost, count };
}

// The seller's side of pieces bought by `row`, and the lines of the Rejestr of
// both.
function soldPieces(db, row, { offer, count, cost }, now) {
  const left = offer.count - count;
  const share = piecesShare(offer.takings, cost, content(), offer.fee ?? tuning().fee);
  return [
    left > 0
      ? db.prepare('UPDATE market_offers SET count = ?, takings = takings + ?, version = version + 1 WHERE id = ?').bind(left, cost, offer.id)
      : db
          .prepare("UPDATE market_offers SET state = 'sold', count = listed, takings = takings + ?, bid = takings + ?, settled_at = ?, version = version + 1 WHERE id = ?")
          .bind(cost, cost, now, offer.id),
    ...joinGold(db, offer, share, cost, now),
    ...joinLine(db, offer, row.id, { event: 'bought', name: offer.seller_name, count, price: cost }, now),
    ...joinLine(db, offer, offer.seller_id, { event: 'sold', name: row.name, count, price: cost, gold: share }, now),
    ...(offer.count === offer.listed ? featGains(db, offer.seller_id, { deals: 1 }) : []),
    ...(left > 0
      ? [db.prepare('INSERT OR IGNORE INTO market_buyers (offer_id, character_id) VALUES (?, ?)').bind(offer.id, row.id)]
      : [...saleFamePoints(db, offer.seller_id, offer.id, now), db.prepare('DELETE FROM market_buyers WHERE offer_id = ?').bind(offer.id)]),
  ];
}

// A purchase of pieces, tried again on the offers as they are now while others
// buy of them: `choose(gold)` reads them and gives the parts to take, or
// refuses. The buyer's own row has to stay as read.
async function buyParts(context, session, player, body, choose) {
  const db = context.env.DB;
  const { row } = player;
  const now = context.now;
  for (let tries = 1; ; tries += 1) {
    const buyer = tries === 1 ? row : await db.prepare('SELECT gold, version FROM characters WHERE id = ?').bind(row.id).first();
    if (buyer?.version !== row.version) throw changed();
    const parts = await choose(buyer.gold);
    noDearer(parts.reduce((sum, part) => sum + part.cost, 0), body);
    try {
      const { cost, count } = await takePieces(db, player, parts, now);
      const left = parts.length === 1 ? parts[0].offer.count - count : null;
      return respond(db, session, now, { bought: { price: cost, count, sellers: parts.length, ...(left !== null && { left }) } }, body);
    } catch (error) {
      if (!(error instanceof ApiError) || error.code !== 'character_changed' || tries >= TRIES) throw error;
    }
  }
}

// Pieces of one offer sold by the piece: `count` of them, at the price of
// each, or all that is left at the price of the whole (piecesCost; all of it
// without a count, as "Kup teraz" of a page from before).
function buyPieces(context, session, player, body) {
  const db = context.env.DB;
  const { row } = player;
  return buyParts(context, session, player, body, async (gold) => {
    const offer = await offerRow(db, body.offerId);
    const seen = offerOf(offer);
    const count = body.count ?? offer.count;
    const block = piecesBlock(seen, { count, characterId: row.id, userId: row.user_id, gold, now: context.now });
    if (block) throw new ApiError(409, block.code, block.message);
    return [{ offer, count, cost: piecesCost(seen, count) }];
  });
}

// The open offers of a good sold by the piece that `row` may buy of: none of
// its own account's.
export const piecesOffers = async (db, row, { kind, key }, now) =>
  (
    await db
      .prepare("SELECT * FROM market_offers WHERE state = 'open' AND ends_at > ? AND piece_price IS NOT NULL AND kind = ? AND good = ? AND seller_user_id IS NOT ? ORDER BY ends_at, id")
      .bind(now, kind, key, row.user_id)
      .all()
  ).results;

// POST /api/market/buy-goods { kind, key, count, price }: that many pieces of a
// good from the cheapest sellers together (piecesPlan), for at most `price`
// gold, the sum the button showed (the author, 22.12.2026, 3175).
export async function buyGoods(context) {
  const { session, player, db } = await requireMarket(context);
  const { row } = player;
  const body = await readJson(context.request);
  if (!Number.isInteger(body.count) || body.count < 1) throw new ApiError(400, 'invalid_count', 'Podaj, ile sztuk kupujesz.');
  if (!Number.isInteger(body.price)) throw new ApiError(400, 'invalid_price', 'Podaj cenę za całość w złocie.');
  if (typeof body.kind !== 'string' || typeof body.key !== 'string') throw new ApiError(404, 'no_offer', 'Tej oferty już nie ma.');
  return buyParts(context, session, player, body, async (gold) => {
    const offers = await piecesOffers(db, row, body, context.now);
    const plan = piecesPlan(offers.map((offer) => ({ ...offerOf(offer), id: offer.id })), body.count, content());
    if (plan.count < body.count) throw new ApiError(409, 'fewer_left', `Ktoś był szybszy. Zostało ${plan.count} szt.`);
    noDearer(plan.gold, body);
    if (gold < plan.gold) throw new ApiError(409, 'not_enough_gold', 'Brakuje złota.');
    const byId = new Map(offers.map((offer) => [offer.id, offer]));
    return plan.parts.map(({ id, count, cost }) => ({ offer: byId.get(id), count, cost }));
  });
}

// POST /api/market/cancel { offerId }: the seller takes back an offer no one
// has bid on; its goods wait at the Targowisko. Of one sold by the piece,
// what is left.
export async function cancelOffer(context) {
  const { session, player, db } = await requireMarket(context);
  const { row } = player;
  const body = await readJson(context.request);
  const offer = await offerRow(db, body.offerId);
  if (offer.seller_id !== row.id || offer.state !== 'open') throw new ApiError(404, 'no_offer', 'Tej oferty już nie ma.');
  if (offer.bidder_id !== null) throw new ApiError(409, 'has_bids', 'Ktoś już licytuje: oferta zostaje do końca.');
  const now = context.now;
  const same = assertion(db, "EXISTS (SELECT 1 FROM market_offers WHERE id = ? AND state = 'open' AND version = ? AND bidder_id IS NULL)", [offer.id, offer.version]);
  if (offer.piece_price !== null) {
    await atomically(db, [same, ...piecesClosed(db, offer, 'withdrawn', now)]);
    return respond(db, session, now, {}, body);
  }
  await atomically(db, [
    same,
    db.prepare("UPDATE market_offers SET state = 'cancelled', settled_at = ?, version = version + 1 WHERE id = ?").bind(now, offer.id),
    goodsParcel(db, offer, row.id, 'returned', 0, now),
    ...offerLine(db, offer, row.id, { event: 'withdrawn' }, now),
    bidsGone(db, offer),
  ]);
  return respond(db, session, now, {}, body);
}

// One change of a JSON column of counts: `adds` by key, with what the SQL
// needs bound. All of them go as one value, however many keys there are: D1
// takes a hundred bound values a query, and three for each key left no room
// for the goods of a trader's day.
export function counted(column, adds) {
  if (Object.keys(adds).length === 0) return { sql: column, binds: [] };
  const sum = `a.value + COALESCE((SELECT b.value FROM json_each(${column}) AS b WHERE b.key = a.key), 0)`;
  return { sql: `json_patch(${column}, (SELECT json_group_object(a.key, ${sum}) FROM json_each(?) AS a))`, binds: [JSON.stringify(adds)] };
}

// Pieces taken off a JSON column of counts of the characters row, `taken`
// by key (e.g. piecesOfRarity in the engine, from several stacks): `sql`
// is the column after it, each stack less by its pieces and one left at 0
// gone, and `enough` the condition that each stack still holds its
// pieces, each with what its SQL needs bound in order. Nothing taken leaves
// the column as it is.
export function takenOff(column, taken) {
  const entries = Object.entries(taken ?? {});
  if (entries.length === 0) return { sql: column, binds: [], enough: '1', enoughBinds: [] };
  const less = counted(`characters.${column}`, Object.fromEntries(entries.map(([key, count]) => [key, -count])));
  return {
    sql: `(SELECT COALESCE(json_group_object(key, value), '{}') FROM json_each(${less.sql}) WHERE value > 0)`,
    binds: less.binds,
    enough: `NOT EXISTS (SELECT 1 FROM json_each(?) AS n WHERE COALESCE((SELECT h.value FROM json_each(${column}) AS h WHERE h.key = n.key), 0) < n.value)`,
    enoughBinds: [JSON.stringify(taken)],
  };
}

// The kinds of goods whose pieces got from others foreign_stacks keeps.
export const FOREIGN_KINDS = ['herb', 'potion', 'material', 'part', 'mineral', 'pantry'];

// The goods got from other players count as a trade's for the Encyklopedia
// (ownDiscoveries in the engine), as those of the Wymiana do: the parts too,
// which it has a tab of (the code review, 12.11.2026: a part bought from
// another player was a discovery).
export function foreign(adds) {
  const keyed = {};
  for (const kind of FOREIGN_KINDS) for (const [key, count] of Object.entries(adds[kind] ?? {})) keyed[`${kind}:${key}`] = count;
  return counted('foreign_stacks', keyed);
}

// The day's reputation with the Kompania Kupców for trade worth `value`;
// buying at the merchant's stall (`relation`) brings as many points of the
// relation with him (question 278 A).
function marketReputation(row, stored, value, now, { relation = false } = {}) {
  // The reputation with the week's share (weeks.js).
  const { points, reputation: gained, trade } = tradePoints(value, row.level, stored.marketTrade, now, content(), tuning().reputation, weekFor(row, now));
  const { brotherhood, resident } = tuning();
  return {
    ...stored,
    reputation: { ...stored.reputation, [brotherhood]: (stored.reputation[brotherhood] ?? 0) + gained },
    ...(relation && { relations: { ...stored.relations, [resident]: (stored.relations[resident] ?? 0) + points } }),
    marketTrade: trade,
  };
}

// The character's relation points with the merchant, which lower his
// prices (287 A).
const merchantPoints = (stored) => stored.relations[tuning().resident] ?? 0;

// What goes into the bag of `player` of `parcels` (rows of market_parcels, or
// what was bought just now, the same shape): each stack and card, the gold, and
// the items while there is a place for them. Returns the change's `statements`,
// the parcels it takes (`taken`) and the gold of them. The settlement is
// written whole and the places are those read, so the batch has to hold the
// character to its `version`.
function intoBag(db, player, parcels, now) {
  const { row } = player;
  const free = bagCapacityOf(player, now) - bagPlaces(player);
  const adds = { herb: {}, potion: {}, material: {}, part: {}, mineral: {}, pantry: {}, scroll: {} };
  // Of those, the pieces got from other players: all of a purchase or a
  // win, of goods back only what came from others before (923 A). The
  // scrolls are in no Encyklopedia, so foreign() leaves them out.
  const traded = { herb: {}, potion: {}, material: {}, part: {}, mineral: {}, pantry: {}, scroll: {} };
  const fromOthers = (parcel) => {
    const count = parcel.reason === 'returned' ? Math.min(parcel.count, parcel.foreign_count ?? 0) : parcel.count;
    if (count > 0) traded[parcel.kind][parcel.good] = (traded[parcel.kind][parcel.good] ?? 0) + count;
  };
  const items = [];
  // Copies of cards of Talia Systemu (card-goods.js): into the collection, all
  // of a purchase or a win as from others, of copies back only what came
  // from others before; the character's own back with it (givenBack).
  const cards = [];
  const taken = [];
  let gold = 0;
  let value = 0;
  let used = 0;
  for (const parcel of parcels) {
    if (parcel.kind === 'item') {
      if (used + 1 > free) continue;
      used += 1;
      // An item back without a buyer is as it was before the offer (923 A):
      // the character's own find stays its own.
      items.push(parcel.reason === 'returned' ? JSON.parse(parcel.item) : { ...JSON.parse(parcel.item), traded: 1 });
    } else if (parcel.kind === 'gold') {
      gold += parcel.count;
    } else if (isCardGood(parcel.kind)) {
      const others = parcel.reason === 'returned' ? Math.min(parcel.count, parcel.foreign_count ?? 0) : parcel.count;
      cards.push(addCopies(db, parcel.kind, row.id, parcel.good, parcel.count, others, now), ...givenBack(db, parcel.kind, row.id, { [parcel.good]: parcel.count - others }));
    } else {
      adds[parcel.kind][parcel.good] = (adds[parcel.kind][parcel.good] ?? 0) + parcel.count;
      fromOthers(parcel);
    }
    // A purchase or a sale counts for the reputation, goods back do not.
    if (parcel.reason !== 'returned') value += parcel.price;
    taken.push(parcel);
  }
  if (taken.length === 0) return { statements: [], taken, gold };
  const next = marketReputation(row, settlementOf(row), value, now);
  const changes = Object.fromEntries(STACKS.map((kind) => [kind, counted(COLUMNS[kind], adds[kind])]));
  // The scrolls to their own number columns (1061).
  const scrolls = scrollAdds(adds.scroll);
  const others = foreign(traded);
  const statements = [
    db
      .prepare(
        `UPDATE characters SET gold = gold + ?, herbs = ${changes.herb.sql}, potions = ${changes.potion.sql}, materials = ${changes.material.sql}, parts = ${changes.part.sql},
           minerals = ${changes.mineral.sql}, pantry = ${changes.pantry.sql}${scrolls.sql}, foreign_stacks = ${others.sql}, settlement = ?, version = version + 1 WHERE id = ?`,
      )
      .bind(
        gold,
        ...changes.herb.binds,
        ...changes.potion.binds,
        ...changes.material.binds,
        ...changes.part.binds,
        ...changes.mineral.binds,
        ...changes.pantry.binds,
        ...scrolls.binds,
        ...others.binds,
        JSON.stringify(next),
        row.id,
      ),
    ...items.map((item) => db.prepare('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, NULL, ?, ?)').bind(row.id, JSON.stringify(item), now)),
    ...cards,
  ];
  return { statements, taken, gold };
}

// POST /api/market/collect: everything waiting that fits: gold and the
// goods always (herbs take none of the bag's places since 29.11.2026,
// potions none since 15.12.2026, #337), items while the bag has places.
// The trade's reputation comes with it.
export async function collectParcels(context) {
  const { session, player, db } = await requireMarket(context);
  const { row } = player;
  const now = context.now;
  // Its body carries only the page's search, so it may come without one.
  const body = (context.request.headers.get('Content-Type') ?? '').toLowerCase().startsWith('application/json') ? await readJson(context.request) : {};
  const parcels = (await db.prepare('SELECT * FROM market_parcels WHERE character_id = ? ORDER BY id').bind(row.id).all()).results;
  if (parcels.length === 0) throw new ApiError(409, 'nothing', 'Nic tu na Ciebie nie czeka.');
  const { statements, taken, gold } = intoBag(db, player, parcels, now);
  if (taken.length === 0) throw new ApiError(409, 'bag_full', 'Plecak jest pełny. Zrób w nim miejsce, żeby odebrać towar.');
  // One bound list however many wait: D1 takes a hundred values a query.
  const ids = JSON.stringify(taken.map((parcel) => parcel.id));
  // A parcel of an offer sold by the piece grows with each sale
  // (joinGold): all of them must still hold what was read, or the gold of a
  // sale at this very moment would go with its parcel.
  await atomically(db, [
    assertion(
      db,
      `(SELECT version FROM characters WHERE id = ?) = ? AND (SELECT COUNT(*) FROM market_parcels WHERE character_id = ? AND id IN (SELECT value FROM json_each(?))) = ?
       AND (SELECT SUM(count) + SUM(price) FROM market_parcels WHERE character_id = ? AND id IN (SELECT value FROM json_each(?))) = ?`,
      [row.id, row.version, row.id, ids, taken.length, row.id, ids, taken.reduce((sum, parcel) => sum + parcel.count + parcel.price, 0)],
    ),
    ...statements,
    db.prepare('DELETE FROM market_parcels WHERE character_id = ? AND id IN (SELECT value FROM json_each(?))').bind(row.id, ids),
  ]);
  return respond(db, session, now, { collected: { count: taken.length, left: parcels.length - taken.length, gold } }, body);
}

// POST /api/market/resident { from: merchant, id, count } or { from:
// wanderer, id }: buying from the residents (242 A). The merchant's goods go
// straight to the character, up to the day's stock of each, his herbs too,
// as they take none of the bag's places (29.11.2026); the wandering trader's
// item to the bag, once each.
export async function buyFromResident(context) {
  const { session, player, db } = await requireMarket(context);
  const { row } = player;
  const now = context.now;
  const body = await readJson(context.request);
  const stored = settlementOf(row);
  const free = bagCapacityOf(player, now) - bagPlaces(player);
  if (body.from === 'wanderer') {
    const wanderer = wandererFor(row, stored, now);
    const good = wanderer.goods?.find((one) => one.id === body.id);
    // A purchase of a later day leaves the day gone none (laterPeriod in
    // quests.js): a request still of that day buys no more and writes no
    // day back (the code review, 12.11.2026).
    if (!good || laterPeriod(stored.market?.wandererDay, wanderer.comes.key)) throw new ApiError(404, 'no_goods', 'Wędrownego handlarza dziś nie ma.');
    const taken = stored.market?.wandererDay === wanderer.comes.key ? (stored.market.wanderer ?? []) : [];
    if (taken.includes(good.id)) throw new ApiError(409, 'sold_out', 'Ten przedmiot już kupiono.');
    noDearer(good.price, body);
    if (row.gold < good.price) throw new ApiError(409, 'not_enough_gold', 'Brakuje złota.');
    if (free < 1) throw new ApiError(409, 'bag_full', 'Plecak jest pełny.');
    const next = marketReputation(row, { ...stored, market: { ...stored.market, wandererDay: wanderer.comes.key, wanderer: [...taken, good.id] } }, good.price, now);
    await atomically(db, [
      assertion(db, '(SELECT version FROM characters WHERE id = ?) = ? AND (SELECT gold FROM characters WHERE id = ?) >= ?', [row.id, row.version, row.id, good.price]),
      db.prepare('UPDATE characters SET gold = gold - ?, settlement = ?, version = version + 1 WHERE id = ?').bind(good.price, JSON.stringify(next), row.id),
      db.prepare('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, NULL, ?, ?)').bind(row.id, JSON.stringify({ ...good.item, traded: 1 }), now),
      ...logLine(db, row.id, { event: 'bought', other: 'wanderer', kind: 'item', item: JSON.stringify({ ...good.item, traded: 1 }), price: good.price }, now),
    ]);
    return respond(db, session, now, { bought: { name: itemName(good.item, content()), price: good.price } }, body);
  }
  const stock = merchantStock(now, content());
  const good = stock.goods.find((one) => one.id === body.id);
  // As the wandering trader's: the merchant's stock of a later day leaves
  // the day gone none.
  if (!good || laterPeriod(stored.market?.day, stock.day)) throw new ApiError(404, 'no_goods', 'Kupiec ma już inny towar.');
  const bought = stored.market?.day === stock.day ? (stored.market.bought ?? {}) : {};
  const count = body.count;
  if (!Number.isInteger(count) || count < 1 || count > good.stock - (bought[good.id] ?? 0)) throw new ApiError(409, 'sold_out', 'Kupiec nie ma już tyle.');
  const price = merchantPrice(good, merchantPoints(stored), row.level, content()) * count;
  noDearer(price, body);
  if (row.gold < price) throw new ApiError(409, 'not_enough_gold', 'Brakuje złota.');
  const market = { ...stored.market, day: stock.day, bought: { ...bought, [good.id]: (bought[good.id] ?? 0) + count } };
  const next = marketReputation(row, { ...stored, market }, price, now, { relation: true });
  const column = COLUMNS[good.kind];
  const change = counted(column, { [good.key]: count });
  // Bought, not found: the Encyklopedia leaves it out, as a trade's.
  const others = foreign({ [good.kind]: { [good.key]: count } });
  await atomically(db, [
    assertion(db, '(SELECT version FROM characters WHERE id = ?) = ? AND (SELECT gold FROM characters WHERE id = ?) >= ?', [row.id, row.version, row.id, price]),
    db
      .prepare(`UPDATE characters SET gold = gold - ?, ${column} = ${change.sql}, foreign_stacks = ${others.sql}, settlement = ?, version = version + 1 WHERE id = ?`)
      .bind(price, ...change.binds, ...others.binds, JSON.stringify(next), row.id),
    ...logLine(db, row.id, { event: 'bought', other: 'merchant', kind: good.kind, good: good.key, count, price }, now),
  ]);
  return respond(db, session, now, { bought: { name: goodsView(good.kind, good.key, count).name, count, price } }, body);
}

// "Testuj Osadę" on the test version, where one account has no one to trade
// with. "market": the wandering trader comes today, and a trader of the
// test version's own puts up an item, herbs and a material for `testMinutes`
// minutes, two of them with "Kup teraz". "marketEnd": every open offer of the
// character's, and of that trader's, ends now and settles at once.
export async function testMarket(db, player, stored, action, now) {
  const { row } = player;
  if (action === 'marketEnd') {
    await db.prepare("UPDATE market_offers SET ends_at = ? WHERE state = 'open' AND (seller_id = ? OR seller_id IS NULL)").bind(now, row.id).run();
    await settleMarket(db, now);
    return stored;
  }
  const rng = createRng(`market:test:${row.id}:${now}`);
  const item = randomItem(row.level, rng, content(), { classId: gearKey(row.class_id, row.evolution, content()), maxClassLevel: row.class_level ?? 1, rarityId: 'rare' });
  const herb = rng.pick(content().herbs);
  // The universal material (#295), in its rare grade.
  const material = content().materials[0];
  const herbs = 5;
  const materials = 3;
  const offers = [
    { kind: 'item', good: null, count: 1, item: JSON.stringify(item), start: sellPrice(item, content()) * 2, buyNow: sellPrice(item, content()) * 4 },
    { kind: 'herb', good: herb.id, count: herbs, item: null, start: Math.ceil(buyCeiling({ kind: 'herb', key: herb.id }, content()) * herbs), buyNow: null },
    (() => {
      const key = stackKey(material.id, 'rare');
      const start = Math.ceil(buyCeiling({ kind: 'material', key }, content()) * materials);
      return { kind: 'material', good: key, count: materials, item: null, start, buyNow: start * 2 };
    })(),
  ];
  const endsAt = now + tuning().testMinutes * 60000;
  await db.batch(
    offers.map((offer) =>
      db
        .prepare(
          `INSERT INTO market_offers (seller_id, seller_user_id, seller_name, kind, good, count, item, start_price, buy_now, created_at, ends_at)
           VALUES (NULL, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(tuning().testSeller, offer.kind, offer.good, offer.count, offer.item, offer.start, offer.buyNow, now, endsAt),
    ),
  );
  return { ...stored, market: { ...stored.market, wandererCalled: questPeriod('daily', now, content()).key } };
}

// What removing characters does at the Targowisko: the leading bidders on
// their open offers get their gold back, their own leading bids are void
// (the gold went with them, and the offer goes on without a bid), and their
// offers and parcels go. `who` is SQL that names the characters' ids, with
// `binds` for it.
export function marketRemoval(db, who, binds) {
  return [
    db
      .prepare(
        `UPDATE characters SET gold = gold + (SELECT SUM(bid) FROM market_offers WHERE state = 'open' AND seller_id IN (${who}) AND bidder_id = characters.id)
         WHERE id IN (SELECT bidder_id FROM market_offers WHERE state = 'open' AND seller_id IN (${who}))`,
      )
      .bind(...binds, ...binds),
    db.prepare(`UPDATE market_offers SET bid = NULL, bidder_id = NULL, bidder_user_id = NULL, version = version + 1 WHERE state = 'open' AND bidder_id IN (${who})`).bind(...binds),
    db.prepare(`DELETE FROM market_parcels WHERE character_id IN (${who})`).bind(...binds),
    // Their Rejestr and bids, and the bids on their offers, and who bought
    // pieces of them.
    db.prepare(`DELETE FROM market_log WHERE character_id IN (${who})`).bind(...binds),
    ...['market_bids', 'market_buyers'].map((table) =>
      db.prepare(`DELETE FROM ${table} WHERE character_id IN (${who}) OR offer_id IN (SELECT id FROM market_offers WHERE seller_id IN (${who}))`).bind(...binds, ...binds),
    ),
    db.prepare(`DELETE FROM market_offers WHERE seller_id IN (${who})`).bind(...binds),
  ];
}
