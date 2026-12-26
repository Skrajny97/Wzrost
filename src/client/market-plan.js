// What so many pieces of an offer sold by the piece cost, as its button says it
// while the player chooses how many (market-screens.js): the same count as the
// server's (piecesCost in src/engine/market.js, which makes the purchase and
// never takes more gold than this said; the tests hold the two together).
// Numbers only, no page. `offer` as offerView on the server gives it: how many
// are left, the price of each and of all of them together.
export const costOf = ({ goods, pieces, buyNow }, count) => (count >= goods.count ? buyNow : count * pieces.price);

// The most of its pieces that so much gold buys: all of them may cost less than
// one piece fewer.
export const mostOf = (offer, gold) => (offer.buyNow <= gold ? offer.goods.count : Math.min(offer.goods.count - 1, Math.floor(gold / offer.pieces.price)));
