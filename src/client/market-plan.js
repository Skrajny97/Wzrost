// What so many pieces of a good cost from the cheapest sellers together, as the
// button says it while the player chooses how many (market-screens.js): the same
// count as the server's (piecesPlan in src/engine/market.js, which makes the
// purchase and never takes more gold than this said; the tests hold the two
// together). Numbers only, no page.

const wholeCost = ({ buyNow, listed, count, piecePrice }) => Math.max(1, Math.min(Math.ceil((buyNow * count) / listed), count * piecePrice));
const costOf = (offer, pieces) => (pieces >= offer.count ? wholeCost(offer) : pieces * offer.piecePrice);

// `offers` ({ id, count, listed, buyNow, piecePrice, endsAt }), at most
// `sellers` of them. Returns how many of `wanted` there are (`count`), the
// gold for them and what of it comes from which offer (`parts`).
export function planPieces(offers, wanted, sellers) {
  const rest = [...offers];
  let left = wanted;
  let gold = 0;
  const parts = [];
  while (left > 0 && rest.length > 0 && parts.length < sellers) {
    const asks = rest.map((offer) => {
      const pieces = Math.min(left, offer.count);
      const cost = costOf(offer, pieces);
      return { offer, pieces, cost, each: cost / pieces };
    });
    asks.sort((a, b) => a.each - b.each || a.offer.endsAt - b.offer.endsAt || a.offer.id - b.offer.id);
    const [{ offer, pieces, cost }] = asks;
    left -= pieces;
    gold += cost;
    parts.push({ id: offer.id, piecePrice: offer.piecePrice, count: pieces, cost });
    rest.splice(rest.indexOf(offer), 1);
  }
  return { count: wanted - left, gold, parts };
}

// How many pieces stand at each price, the cheapest first, and how many of them
// the `parts` of a purchase take (a player, 26.12.2026, asked for ten and got
// two of them at four times the price: „Powinien pokazać że kupuje n sztuk po
// 500 z tej oferty, a m sztuk po 2k”).
export function pricesOf(offers, parts = []) {
  const prices = new Map();
  for (const { piecePrice: price, count } of offers) prices.set(price, { price, count: (prices.get(price)?.count ?? 0) + count, taken: 0 });
  for (const { piecePrice, count } of parts) prices.get(piecePrice).taken += count;
  return [...prices.values()].sort((a, b) => a.price - b.price);
}

// The most pieces that so many sellers and so much gold allow: found by
// halving, as more pieces never cost less than fewer from the same offers by
// more than their whole's discount; the last step looks a little further for
// such a whole.
export function mostPieces(offers, sellers, gold) {
  const all = planPieces(offers, offers.reduce((sum, offer) => sum + offer.count, 0), sellers).count;
  const fits = (count) => {
    const plan = planPieces(offers, count, sellers);
    return plan.count === count && plan.gold <= gold;
  };
  if (all === 0 || fits(all)) return all;
  let [low, high] = [0, all];
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);
    if (fits(middle)) low = middle;
    else high = middle;
  }
  return low;
}
