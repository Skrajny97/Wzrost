// The Targowisko's own screens (the author, 22.12.2026: „przerobić targowisko by
// wyglądało i działało bardziej intuicyjnie”; accepted as 3173–3175;
// DECISIONS.md, "Targowisko od nowa"), each asked for by itself (`at`) and each
// only with what it shows, a page at a time:
//
// - home: the four squares, and what waits to be collected;
// - buy: "Czego szukasz?": for each slot how many offers its list opens with and
//   how many of them are better than what the character wears, and for each
//   kind of goods how many offers there are (shelves);
// - items: the offers of items, of one slot or all, the best for the one they
//   are looked at for first, with the search of browseOffers;
// - auctions: all that is sold by an auction, items and goods in one list, the
//   soonest to end first, with the same search;
// - goods: the offers of goods of one kind, a tile each (tilesOf); offer: one of
//   them, for its sheet; good: every offer of one good, for the page of the
//   iPhone app from before 0.8.90, which had a tile a good;
// - find: anything by its name;
// - sell: the bag's goods, each with what it usually sells for; worth: the
//   prices of one of them, for the sheet it goes up from;
// - mine: what waits, the character's own offers and its places; bids: the
//   offers it bids on;
// - merchants: Gościwit's goods and the wandering trader's.
//
// What is better, and by how much (on home, buy, items, auctions and find), goes
// by „Bez ulepszeń i kamieni” as the page says it has it (`bare`, marketScreen).
//
// The same page answers an action whose body asks for it (`at`; respond in
// market.js). Offers of the account's other characters stay out of what is to be
// bought: the characters of one account do not buy from one another (241).

import { browseOffers, firstBase, fixedPrice, gearKey, goodsOnSale, goodsRarity, itemName, kindTab, minimumBid, pieceAsk, similarPrice } from '../engine/index.js';
import { powerCounter } from './characters.js';
import { content } from './content.js';
import { perksBy } from './fresh-start.js';
import { json } from './http.js';
import {
  goodsView,
  keepsUp, listingNumbers,
  marketAverages,
  marketCards,
  offerView,
  parcelViews,
  piecesOffers,
  requireMarket,
  residentsView,
  sellable,
  teamOf,
  teamView,
  tradeNow,
} from './market.js';
import { settlementOf } from './settlement.js';

const tuning = () => content().settlement.market;

// What the page asks, from an address or from an action's body: words and
// whole numbers, anything else left out.
const word = (value) => (typeof value === 'string' && value !== '' ? value : null);
const whole = (value) => (Number.isInteger(Number(value)) && Number(value) > 0 ? Number(value) : null);

// GET /api/market/screen?at=…: one of the screens, `home` without a known one.
export async function getMarketScreen(context) {
  const { player, db } = await requireMarket(context);
  return json({ screen: await marketScreen(db, player, context.now, Object.fromEntries(new URL(context.request.url).searchParams)) });
}

// `bare`: the page has „Bez ulepszeń i kamieni” ticked (the box over an offer's
// comparisons, compare-bare.js in the client) and says so in the words of a bag
// item's preview, `upgrades=off`. What is better, and by how much, is then
// counted without what was put into the offer or into the item worn in its
// place, as the offer's own sheet has it (the author, 1.01.2027: „najlepiej
// wszędzie domyślnie pokazuj z zaznaczoną tą opcją”). The choice stays in the
// browser: a page that says nothing of it, as the iPhone app's of before
// 0.8.124, has the items counted as they are. The answer says which it was, so
// that the page's words are true of its numbers.
export async function marketScreen(db, player, now, asked) {
  const at = Object.hasOwn(SCREENS, asked?.at ?? '') ? asked.at : 'home';
  const bare = asked?.upgrades === 'off';
  return { at, ...(bare && { bare }), ...(await SCREENS[at](db, player, now, asked ?? {}, bare)) };
}

const SCREENS = { home, buy, items, auctions, goods, offer, good, find, sell, worth, mine, bids, merchants };

// The numbers of the character's own trade: the fee, the hours, the highest
// price, its places and how many are taken.
async function numbersOf(db, row) {
  const open = await db.prepare("SELECT COUNT(*) AS open FROM market_offers WHERE seller_id = ? AND state = 'open'").bind(row.id).first('open');
  return { ...listingNumbers(perksBy(settlementOf(row))), ...keepsUp(row), open };
}

// --- The open offers of others, in a light form -----------------------------

const lightRows = (db, row, now, where = '1', binds = []) =>
  db
    .prepare(
      // `IS NOT`: the test version's own offers have no seller.
      `SELECT market_offers.id, kind, good, count, start_price, buy_now, piece_price, listed, bid, ends_at, json_extract(item, '$.base') AS base, json_extract(item, '$.slot') AS slot,
         json_extract(item, '$.rarity') AS rarity, json_extract(item, '$.level') AS item_level, market_bids.amount AS my_bid,
         seller_id, seller_name
       FROM market_offers LEFT JOIN market_bids ON market_bids.offer_id = market_offers.id AND market_bids.character_id = ?
       WHERE state = 'open' AND ends_at > ? AND seller_id IS NOT ? AND seller_user_id IS NOT ? AND ${where}`,
    )
    .bind(row.id, now, row.id, row.user_id, ...binds);

const lightOffer = (offer) => ({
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
  // The test version's own offers have no seller.
  seller: offer.seller_id === null ? tuning().testSeller : offer.seller_name,
});

const lightOf = async (db, row, now, where, binds) => (await lightRows(db, row, now, where, binds).all()).results.map(lightOffer);

// The offers of `ids` in their order, whole, as the page draws them.
async function wholeOffers(db, row, ids, team) {
  if (ids.length === 0) return [];
  const rows = (
    await db
      .prepare(
        `SELECT market_offers.*, market_bids.amount AS my_bid FROM market_offers
         LEFT JOIN market_bids ON market_bids.offer_id = market_offers.id AND market_bids.character_id = ?
         WHERE market_offers.id IN (SELECT value FROM json_each(?)) AND state = 'open'`,
      )
      .bind(row.id, JSON.stringify(ids))
      .all()
  ).results;
  const byId = new Map(rows.map((offer) => [offer.id, offerView(offer, row, team)]));
  return ids.map((id) => byId.get(id)).filter(Boolean);
}

// --- Moc --------------------------------------------------------------------

// How much stronger each offered item makes `who` (the character, 'me', or a
// companion's id): { item, change } by the offer, of those it can put on now
// (powerCounter in characters.js; `bare`: marketScreen). An item never changes
// while its offer stands, so what was counted for one just as it is, its
// numbers, what it wears and which of the two ways (`key`), is kept, for the
// pages a buyer turns one after another; those looked at longest ago go first.
const KEPT = 200;
const keptOf = new WeakMap();
async function changesOf(db, player, who, ids, bare) {
  const powers = powerCounter(player, who, { bare });
  const { key } = powers;
  if (!keptOf.has(db)) keptOf.set(db, new Map());
  const counted = keptOf.get(db);
  const known = counted.get(key) ?? new Map();
  counted.delete(key);
  counted.set(key, known);
  if (counted.size > KEPT) counted.delete(counted.keys().next().value);
  const missing = ids.filter((id) => !known.has(id));
  if (missing.length > 0) {
    const { results } = await db.prepare('SELECT id, item FROM market_offers WHERE id IN (SELECT value FROM json_each(?))').bind(JSON.stringify(missing)).all();
    for (const { id, item } of results) known.set(id, powers.of(JSON.parse(item)));
  }
  return known;
}

// --- The screens ------------------------------------------------------------

async function home(db, player, now, asked, bare) {
  const { row } = player;
  const [numbers, shelf, waiting] = await Promise.all([
    numbersOf(db, row),
    shelves(db, player, now, bare),
    db.batch([
      db.prepare('SELECT reason, kind, COUNT(*) AS parcels, SUM(CASE WHEN kind = \'gold\' THEN count ELSE 0 END) AS gold FROM market_parcels WHERE character_id = ? GROUP BY reason, kind').bind(row.id),
      db
        .prepare("SELECT COUNT(*) AS bids, COALESCE(SUM(o.bidder_id IS NOT b.character_id), 0) AS outbid FROM market_bids b JOIN market_offers o ON o.id = b.offer_id WHERE b.character_id = ? AND o.state = 'open' AND o.ends_at > ?")
        .bind(row.id, now),
    ]),
  ]);
  const [parcels, bids] = waiting.map((one) => one.results);
  const waits = (reason) => parcels.filter((one) => one.reason === reason).reduce((sum, one) => sum + one.parcels, 0);
  const { merchant, wanderer } = residentsView(player, settlementOf(row), now);
  return {
    numbers,
    trade: tradeNow(row, now),
    waiting: { gold: parcels.reduce((sum, one) => sum + one.gold, 0), sold: waits('sold'), returned: waits('returned'), won: waits('won'), bought: waits('bought') },
    offers: shelf.offers,
    better: shelf.better,
    bids: bids[0],
    merchants: { endsAt: merchant.endsAt, wanderer: wanderer.goods ? wanderer.endsAt : null },
  };
}

// What the squares of "Kupuję" count, each what its page lists (a player's
// report, 23.12.2026: „Karty ofert 3, a po kliknięciu w Karty są tylko 2
// oferty”). A place of the gear opens on "Dla mnie", so its square counts what
// that shows (`near`: what the character can put on now, better than its own or
// of about its level, found by the list's own search), all the offers of the
// place (`offers`) for one who asked for "Wszystkie", and how many of them are
// better than what the character wears (`better`). A kind of goods has a tile an
// offer on its page, so its square counts the offers (`goods`, the same, for the
// page of the iPhone app from before 0.8.90). Each slot with the Tier I item of
// the character's class for its picture (`base`).
async function shelves(db, player, now, bare) {
  const { row } = player;
  const light = await lightOf(db, row, now);
  const team = { ...teamOf(row), companions: [] };
  const wearable = new Set(browseOffers(light, { show: 'for-me', limit: 1 }, team, content()).fits);
  const changes = await changesOf(db, player, 'me', [...wearable], bare);
  const better = light.filter((offer) => (changes.get(offer.id)?.change ?? 0) > 0);
  // The search a place's list opens with (items), over every place at once.
  const mine = light.filter((offer) => wearable.has(offer.id)).map((offer) => ({ ...offer, change: changes.get(offer.id)?.change }));
  const near = browseOffers(mine, { show: 'for-me', fit: 'near', limit: 1 }, team, content()).counts.categories;
  const of = (list, slot) => list.filter((offer) => offer.item?.slot === slot).length;
  const key = gearKey(row.class_id, row.evolution, content());
  const slots = content()
    .slots.filter((slot) => !slot.locked)
    .map((slot) => ({ id: slot.id, base: firstBase(slot.id, key, content()), offers: of(light, slot.id), near: near[slot.id] ?? 0, better: of(better, slot.id) }));
  const kinds = [...new Set(tuning().kinds.filter((kind) => kind !== 'item').map(kindTab))].map((kind) => {
    const offers = light.filter((offer) => kindTab(offer.kind) === kind).length;
    return { id: kind, offers, goods: offers };
  });
  // All the items of every place, and all the auctions.
  const ways = { items: light.filter((offer) => offer.kind === 'item').length, auctions: light.filter((offer) => !fixedPrice(offer)).length };
  return { offers: light.length, better: better.length, ...ways, slots, kinds, best: [...better].sort((a, b) => changes.get(b.id).change - changes.get(a.id).change).slice(0, 3).map((offer) => offer.id) };
}

async function buy(db, player, now, asked, bare) {
  const { row } = player;
  const shelf = await shelves(db, player, now, bare);
  const best = await wholeOffers(db, row, shelf.best, teamOf(row));
  return { ...shelf, ...(await cardsOf(db, row)), best: best.map((offer) => ({ base: offer.goods.item.base, color: offer.goods.item.color })) };
}

// The offers of items: `slot`, one place's, or all; `fit`, "near" what the one
// they are looked at for (`who`) can wear of about its level or better than
// what it wears, "better" those alone, "all" whatever there is; the rest of the
// search as browseOffers makes it. The best first, unless asked otherwise.
async function items(db, player, now, asked, bare) {
  const { row } = player;
  const team = teamOf(row);
  const all = asked.fit === 'all';
  const who = !all && team.companions.some((companion) => companion.id === asked.who) ? asked.who : 'me';
  const light = await lightOf(db, row, now, "kind = 'item'");
  const search = {
    show: all ? 'all' : 'for-me',
    kind: 'item',
    who,
    slot: word(asked.slot),
    fit: asked.fit === 'better' ? 'better' : 'near',
    classId: word(asked.classId),
    way: word(asked.way),
    level: word(asked.level),
    from: whole(asked.from),
    to: whole(asked.to),
    tier: word(asked.tier),
    rarity: word(asked.rarity),
    sort: word(asked.sort) ?? 'best',
    limit: whole(asked.limit),
  };
  const changesFor = async (one) => changesOf(db, player, one, browseOffers(light, { show: 'for-me', who: one, limit: 1 }, team, content()).fits, bare);
  const changes = await changesFor(who);
  const found = browseOffers(
    light.map((offer) => ({ ...offer, change: changes.get(offer.id)?.change })),
    search,
    team,
    content(),
  );
  // How many better ones there are for each who could shop, for "Dla Ciebie".
  const people = [];
  if (!search.slot && !all) {
    const open = new Set(light.map((offer) => offer.id));
    for (const one of ['me', ...team.companions.map((companion) => companion.id)]) {
      const powers = one === who ? changes : await changesFor(one);
      people.push({ id: one, better: [...powers.entries()].filter(([id, power]) => open.has(id) && power.change > 0).length });
    }
  }
  const { browse } = tuning();
  return {
    offers: (await wholeOffers(db, row, found.ids, team)).map((offer) => ({ ...offer, power: changes.get(offer.id) ?? null })),
    found: found.found,
    // All the offers of the place, worn by anyone or not, for "Pokaż wszystkie".
    counts: { ...found.counts, all: light.filter((offer) => !search.slot || offer.item?.slot === search.slot).length },
    view: { ...found.view, who, fit: all ? 'all' : found.view.fit },
    near: found.near,
    page: browse.page,
    most: browse.most,
    people,
    worn: search.slot ? powerCounter(player, who, { bare }).worn(search.slot) : null,
    team: teamView(team),
    tiers: tiersView(),
  };
}
const tiersView = () => content().encyclopedia.tiers.map((tier, index) => ({ id: String(index + 1), name: tier.name, classLevel: tier.classLevel }));

// Every auction, whatever is sold (players' remark through the author,
// 22.12.2026: to bid, one had to look into each good of each kind): `kind`, one
// kind's or all; of the items alone also their Tier, their level and the
// class, as in their own list. Each item with the change of Moc for the
// character where it can put it on.
async function auctions(db, player, now, asked, bare) {
  const { row } = player;
  const team = teamOf(row);
  const light = (await lightOf(db, row, now)).filter((offer) => !fixedPrice(offer));
  const kinds = {};
  for (const { kind } of light) kinds[kindTab(kind)] = (kinds[kindTab(kind)] ?? 0) + 1;
  const kind = kinds[asked.kind] > 0 ? asked.kind : null;
  const changes = await changesOf(db, player, 'me', browseOffers(light, { show: 'for-me', limit: 1 }, team, content()).fits, bare);
  const found = browseOffers(
    light.map((offer) => ({ ...offer, change: changes.get(offer.id)?.change })),
    { show: 'all', kind, classId: word(asked.classId), level: word(asked.level), from: whole(asked.from), to: whole(asked.to), tier: word(asked.tier), rarity: word(asked.rarity), sort: word(asked.sort), limit: whole(asked.limit) },
    team,
    content(),
  );
  const { browse } = tuning();
  return {
    ...(await cardsOf(db, row)),
    offers: (await wholeOffers(db, row, found.ids, team)).map((offer) => ({ ...offer, power: changes.get(offer.id) ?? null })),
    found: found.found,
    counts: { all: light.length, kinds, tiers: found.counts.tiers ?? {}, rarities: found.counts.rarities },
    view: { ...found.view, kind },
    near: found.near,
    page: browse.page,
    most: browse.most,
    team: teamView(team),
    tiers: tiersView(),
  };
}

// The offers of goods, each a tile of its own, so that the same good stands
// there as many times as it is offered (the author, 26.12.2026: „to ma się
// wyświetlać jako osobne kafelki tego samego”, after a player who took the
// cheapest one's price for that of all): `from` the price of its piece and
// `all` the lower one of each where all are taken (pieceAsk), `bid` where it is only auctioned, `whole` where all of it goes at
// once, `seller` whose it is („powinno pokazywac sie od kogo pochodzi dany
// towar”). By name and then by that price, by the price alone or by how many
// there are.
const ORDERS = ['name', 'cheap', 'many'];
function tilesOf(light, order = 'name') {
  // What is said of a good, once however many offer it.
  const goods = new Map();
  const goodOf = ({ kind, key }) => {
    const id = `${kind}:${key}`;
    if (!goods.has(id)) goods.set(id, { view: goodsView(kind, key, 1, null), key, rarity: goodsRarity({ kind, key }, content()) });
    return goods.get(id);
  };
  const tiles = light.map((offer) => {
    const good = goodOf(offer);
    const { each, all, bid } = pieceAsk(offer, content());
    return { good, tile: { id: offer.id, goods: { ...good.view, count: offer.count }, from: each, ...(all !== null && { all }), bid, whole: !bid && !offer.piecePrice && offer.count > 1, seller: offer.seller } };
  });
  const names = [...goods.values()].sort((a, b) => a.view.name.localeCompare(b.view.name, 'pl') || (a.key < b.key ? -1 : 1));
  for (const [place, good] of names.entries()) good.place = place;
  const byName = (a, b) => a.good.place - b.good.place;
  const byPrice = (a, b) => Number(a.tile.bid) - Number(b.tile.bid) || a.tile.from - b.tile.from;
  const byCount = (a, b) => b.tile.goods.count - a.tile.goods.count;
  const by = { name: [byName, byPrice, byCount], cheap: [byPrice, byName, byCount], many: [byCount, byName, byPrice] }[order];
  return tiles.sort((a, b) => by.reduce((so, next) => so || next(a, b), 0) || a.tile.id - b.tile.id);
}

async function goods(db, player, now, asked) {
  const kinds = tuning().kinds.filter((kind) => kind !== 'item' && kindTab(kind) === asked.kind);
  const light = kinds.length > 0 ? await lightOf(db, player.row, now, 'kind IN (SELECT value FROM json_each(?))', [JSON.stringify(kinds)]) : [];
  const sort = ORDERS.includes(asked.sort) ? asked.sort : 'name';
  const every = tilesOf(light, sort);
  const rarities = {};
  for (const { good } of every) if (good.rarity) rarities[good.rarity] = (rarities[good.rarity] ?? 0) + 1;
  const rarity = rarities[asked.rarity] > 0 ? asked.rarity : null;
  const shown = every.filter(({ good }) => !rarity || good.rarity === rarity).map(({ tile }) => tile);
  const limit = Math.max(tuning().browse.goods, whole(asked.limit) ?? 0);
  return { ...(asked.kind === 'card' && (await cardsOf(db, player.row))), kind: kinds.length > 0 ? asked.kind : null, goods: shown.slice(0, limit), found: shown.length, page: tuning().browse.goods, counts: { rarities }, view: { sort, rarity } };
}

// How many of a good the character has, and what a piece usually costs.
async function knownOf(db, player, now, { kind, key }) {
  const cards = await marketCards(db, player.row);
  const { stacks } = sellable(player, now, cards.own);
  const averages = await marketAverages(db, now);
  return { cards: cards.view, have: stacks.find((one) => one.kind === kind && one.key === key)?.count ?? 0, usual: usualOf(averages, kind, key), days: averages.days };
}

// One offer of goods, by its tile; null once it is gone.
async function offer(db, player, now, asked) {
  const { row } = player;
  const light = await lightOf(db, row, now, "market_offers.id = ? AND kind <> 'item'", [whole(asked.id) ?? 0]);
  const [one] = await wholeOffers(db, row, light.map(({ id }) => id), teamOf(row));
  return one ? { offer: one, ...(await knownOf(db, player, now, one.goods)) } : { offer: null };
}

// One good: the offers of it by the piece, those of all of it at once and the
// auctions, how many the character has and what a piece usually costs.
async function good(db, player, now, asked) {
  const { row } = player;
  const [kind, key] = [word(asked.kind), word(asked.key)];
  const light = kind && key && kind !== 'item' ? await lightOf(db, row, now, 'kind = ? AND good = ?', [kind, key]) : [];
  const [onSale] = goodsOnSale(light, content());
  if (!onSale) return { good: null };
  const { count, offers, from, bid } = onSale;
  const whole_ = light.filter((offer) => !offer.piecePrice);
  const each = (offer) => pieceAsk(offer, content()).each;
  const limit = Math.max(tuning().browse.page, whole(asked.limit) ?? 0);
  const packs = [...whole_].sort((a, b) => Number(!a.buyNow) - Number(!b.buyNow) || each(a) - each(b) || a.endsAt - b.endsAt || a.id - b.id);
  return {
    good: { goods: goodsView(kind, key, count, null), offers, from, bid },
    ...(await knownOf(db, player, now, { kind, key })),
    pieces: (await piecesOffers(db, row, { kind, key }, now)).map((offer) => ({ id: offer.id, count: offer.count, listed: offer.listed, buyNow: offer.buy_now, piecePrice: offer.piece_price, endsAt: offer.ends_at })),
    sellers: tuning().browse.sellers,
    packs: await wholeOffers(db, row, packs.slice(0, limit).map((offer) => offer.id), teamOf(row)),
    packsFound: packs.length,
  };
}

// The cards of Talia Systemu as the page tells of them (setCards there): the
// copies the character has and the words of the data; null without them.
const cardsOf = async (db, row) => ({ cards: (await marketCards(db, row)).view });

// A piece's usual price: what players paid for it over the last days.
function usualOf(averages, kind, key) {
  const sum = averages.prices[`${kind}:${key}`];
  return sum ? { gold: sum.gold / sum.pieces, count: sum.pieces } : null;
}

// Letters as they are typed on a phone: without marks and capitals.
const plain = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').replace(/[łŁ]/g, 'l').toLowerCase();

async function find(db, player, now, asked, bare) {
  const { row } = player;
  const wanted = plain(String(asked.q ?? '').trim()).slice(0, 40);
  if (wanted.length < 2) return { q: wanted, goods: [], offers: [], found: 0 };
  const light = await lightOf(db, row, now);
  const named = tilesOf(light.filter((offer) => offer.kind !== 'item')).map(({ tile }) => tile).filter((tile) => plain(tile.goods.name).includes(wanted));
  const { results } = await db.prepare("SELECT id, item FROM market_offers WHERE state = 'open' AND ends_at > ? AND kind = 'item' AND seller_user_id IS NOT ?").bind(now, row.user_id).all();
  const ids = results.filter((offer) => plain(itemName(JSON.parse(offer.item), content())).includes(wanted)).map((offer) => offer.id);
  const team = teamOf(row);
  const fits = new Set(browseOffers(light, { show: 'for-me', limit: 1 }, team, content()).fits);
  const changes = await changesOf(db, player, 'me', ids.filter((id) => fits.has(id)), bare);
  const order = [...ids].sort((a, b) => (changes.get(b)?.change ?? -Infinity) - (changes.get(a)?.change ?? -Infinity) || a - b);
  const limit = Math.max(tuning().browse.page, whole(asked.limit) ?? 0);
  return {
    ...(await cardsOf(db, row)),
    q: wanted,
    goods: named.slice(0, tuning().browse.goods),
    offers: (await wholeOffers(db, row, order.slice(0, limit), team)).map((offer) => ({ ...offer, power: changes.get(offer.id) ?? null })),
    found: named.length + ids.length,
    team: teamView(team),
  };
}

// The items players sold on the Targowisko in its last `averageDays` days, for
// what those like one of the character's go for (similarPrice). The same for
// everyone, so kept a few minutes.
const SOLD_FOR = 5 * 60000;
let soldKept = { at: -Infinity, db: null, items: [] };
async function soldItems(db, now) {
  if (soldKept.db === db && now >= soldKept.at && now < soldKept.at + SOLD_FOR) return soldKept.items;
  const since = now - tuning().averageDays * 86400000;
  const { results } = await db
    .prepare(
      `SELECT json_extract(item, '$.slot') AS slot, json_extract(item, '$.rarity') AS rarity, json_extract(item, '$.level') AS level, bid AS gold FROM market_offers
       WHERE state = 'sold' AND ends_at >= ? AND settled_at >= ? AND kind = 'item' AND seller_id IS NOT NULL`,
    )
    .bind(since, since)
    .all();
  soldKept = { at: now, db, items: results };
  return results;
}

async function sell(db, player, now) {
  const cards = await marketCards(db, player.row);
  const own = sellable(player, now, cards.own);
  const [sold, averages] = [await soldItems(db, now), await marketAverages(db, now)];
  return {
    cards: cards.view,
    numbers: await numbersOf(db, player.row),
    days: averages.days,
    items: own.items.map((item) => ({ ...item, usual: similarPrice(sold, item, content()) })),
    stacks: own.stacks.map((one) => ({ ...one, usual: usualOf(averages, one.kind, one.key) })),
  };
}

// What one of the character's goods may be put up for: what it, or an item
// like it, went for lately, and the cheapest that stands now.
async function worth(db, player, now, asked) {
  const { row } = player;
  const { averageDays } = tuning();
  const item = whole(asked.itemId) && player.items.find((one) => one.id === whole(asked.itemId));
  if (item) {
    const like = await lightOf(db, row, now, "kind = 'item'");
    const usual = similarPrice(await soldItems(db, now), item, content());
    const open = similarPrice(like.map((offer) => ({ ...offer.item, gold: offer.buyNow ?? minimumBid(offer, content()) })), item, content());
    return { days: averageDays, usual, cheapest: open?.least ?? null };
  }
  const [kind, key] = [word(asked.kind), word(asked.key)];
  const [onSale] = kind && key && kind !== 'item' ? goodsOnSale(await lightOf(db, row, now, 'kind = ? AND good = ?', [kind, key]), content()) : [];
  return { days: averageDays, usual: kind && key ? usualOf(await marketAverages(db, now), kind, key) : null, cheapest: onSale && !onSale.bid ? onSale.from : null };
}

async function mine(db, player, now) {
  const { row } = player;
  const team = teamOf(row);
  const [parcels, own, bids] = [
    await parcelViews(db, row),
    (await db.prepare("SELECT * FROM market_offers WHERE state = 'open' AND seller_id = ? ORDER BY ends_at").bind(row.id).all()).results,
    await bidRows(db, row, now),
  ];
  return {
    ...(await cardsOf(db, row)),
    numbers: await numbersOf(db, row),
    trade: tradeNow(row, now),
    parcels,
    offers: own.map((offer) => offerView(offer, row, team)),
    bids: { bids: bids.length, outbid: bids.filter((offer) => offer.bidder_id !== row.id).length },
  };
}

const bidRows = async (db, row, now) =>
  (
    await db
      .prepare("SELECT market_offers.*, market_bids.amount AS my_bid FROM market_bids JOIN market_offers ON market_offers.id = market_bids.offer_id WHERE market_bids.character_id = ? AND state = 'open' AND ends_at > ? ORDER BY ends_at, market_offers.id")
      .bind(row.id, now)
      .all()
  ).results;

async function bids(db, player, now, asked) {
  const { row } = player;
  const rows = await bidRows(db, row, now);
  const team = teamOf(row);
  const limit = Math.max(tuning().browse.page, whole(asked.limit) ?? 0);
  return { ...(await cardsOf(db, row)), offers: rows.slice(0, limit).map((offer) => offerView(offer, row, team)), found: rows.length, team: teamView(team) };
}

async function merchants(db, player, now) {
  const { row } = player;
  return { ...residentsView(player, settlementOf(row), now), team: teamView(teamOf(row)) };
}
