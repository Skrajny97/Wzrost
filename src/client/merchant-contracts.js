// The Kontrakty Kupców (2250; DECISIONS.md, „Moduł Bractw w kodzie” 14,
// src/server/contracts.js) on the Kompania Kupców' seat of the Teren
// Bractw (#366): the four contracts, each with the standing in the
// Kompania that opens it, and the tabs of those that trade, as the
// Garbarnia's (tannery.js), with the goods as tiles (#429):
// - Skup, the Kontrakt skupu: the character's materials and parts, the
//   Kompania's price for a piece under each; a tap opens what it is, what
//   the Garbarnia and the Skup złomu pay, and the sale of as many pieces
//   as chosen on the slider;
// - Zamówienie, the Kontrakt na zamówienie: the goods someone sold on the
//   Targowisko in its last days, the Kompania's price under each; a tap
//   opens their average there and the purchase;
// - Wymiana części, the Kontrakt wymienny: the character's parts, each
//   opening its exchange for the material of its rarity.
// The Kontrakt karawanowy works by itself, on the gold of every
// exploration, so it has no tab.

import { contractArt, goldArt } from './art.js';
import { h } from './dom.js';
import { formatDecimal, formatNumber, saleGold } from './format.js';
import { t } from './i18n.js';
import { call, state } from './state.js';
import { openSheet, toast } from './ui.js';
import { goodsColor, goodsFacts, goodsMeta, stackArt } from './screens/market.js';
import { buyPanel, goldPrice, shopTiles } from './shop-tiles.js';

// The contracts that trade: their tiles show their trade under them.
const TRADES = ['buyout', 'order', 'exchange'];

// The most pieces one order brings (MOST in src/server/contracts.js).
const MOST_ORDER = 9999;

// A price under a tile with its grosze, as the Kompania pays them for a
// piece.
const decimalPrice = (gold) => [goldArt(12), formatDecimal(gold)];
// How many of a stack the character has, on its tile, as in the bag.
const countBadge = (good) => good.count > 1 && h('span', { class: 'slot-level', text: formatNumber(good.count) });
const tileKey = (good) => `${good.kind}:${good.key}`;

// The four contracts as tiles (#504, after 2631: „Za bardzo rozwlekłe dużo
// scrollowania”): each its picture and short name, the open ones in gold,
// the others dim with the standing that opens them. The tiles
// are the trade's tabs too: a tap on an open one that trades shows its
// trade under them; a tap on the one shown, on the Karawana or on a closed
// one tells what it does.
const contractTiles = (view, shown, pick) =>
  h(
    'ul',
    { class: 'contracts-tiles' },
    view.contracts.map((one) =>
      h(
        'li',
        {},
        h(
          'button',
          {
            type: 'button',
            class: `contracts-tile${one.open ? ' contracts-tile--open' : ''}${shown === one.id ? ' contracts-tile--shown' : ''}`,
            'data-guide': `contract-${one.id}`,
            ...(one.open && TRADES.includes(one.id) && { 'aria-pressed': String(shown === one.id) }),
            onClick: () => (one.open && shown !== one.id && TRADES.includes(one.id) ? pick(one.id) : contractSheet(one)),
          },
          h('span', { class: 'contracts-tile-art', 'aria-hidden': 'true' }, contractArt(one.id) ?? goldArt(32)),
          h('span', { class: 'contracts-tile-name', text: one.short ?? one.name }),
          !one.open && h('span', { class: 'contracts-tile-state', text: one.standing.name }),
        ),
      ),
    ),
  );

// What a contract does, in a sheet.
function contractSheet(one) {
  openSheet(
    h('h2', { class: 'sheet-title', text: one.name }),
    h('p', { class: 'sheet-text', text: one.text }),
    h('p', { class: 'sheet-text muted', text: one.open ? t('Masz ten kontrakt na zawsze.') : t('Dostaniesz go na stopniu {standing} w Kompanii Kupców.', { standing: one.standing.name }) }),
    h('p', { class: 'sheet-text muted', text: t('Handel na Kontraktach nie daje reputacji ani relacji.') }),
  );
}

// The Skup tab: the character's materials and parts at the Kompania's
// price, sold as many pieces as chosen, all at once with "wszystkie".
function buyout(view, apply) {
  const panel = (good) =>
    buyPanel('contracts-buyout', {
      art: stackArt(good, 32),
      color: goodsColor(good),
      name: good.name,
      meta: [h('strong', { class: 'shop-price', text: t('{gold} złota za sztukę', { gold: formatDecimal(good.price) }) }), h('span', { text: goodsMeta(good) })],
      facts: [
        goodsFacts(good),
        good.kind === 'material' && h('p', { class: 'item-meta', text: t('Garbarnia i Skup złomu płacą Ci najwyżej {gold} złota za sztukę.', { gold: formatDecimal(good.base) }) }),
      ],
      most: good.count,
      price: good.price,
      quick: t('wszystkie'),
      action: (count) => t('Sprzedaj za {gold} zł', { gold: formatNumber(saleGold(good.price, count)) }),
      why: '',
      buy: async (count) => {
        const answer = await call('POST', '/api/brotherhoods/contracts/sell', { kind: good.kind, key: good.key, count });
        apply(answer);
        const { name, count: sold, gold } = answer.sold;
        toast(t('Sprzedane: {name} ×{count} za {gold} zł.', { name, count: formatNumber(sold), gold: formatNumber(gold) }));
      },
    });
  return [
    view.buyout.length === 0
      ? h('p', { class: 'muted', text: t('Nie masz materiałów ani części na sprzedaż.') })
      : shopTiles('contracts-buyout', view.buyout, {
          key: tileKey,
          art: (good) => [stackArt(good, 32), countBadge(good)],
          color: goodsColor,
          price: (good) => decimalPrice(good.price),
          label: (good) => t('{name}: {gold} złota za sztukę', { name: good.name, gold: formatDecimal(good.price) }),
          panel,
          hint: t('Stuknij towar, żeby zobaczyć, co to jest, i go sprzedać.'),
        }),
  ];
}

// The Zamówienie tab: the goods sold on the Targowisko in its last days,
// bought as many pieces as the gold allows, up to an order's most.
function order(view, apply) {
  const { days, goods } = view.order;
  const panel = (good) => {
    const gold = formatNumber(good.price);
    return buyPanel('contracts-order', {
      art: stackArt(good, 32),
      color: goodsColor(good),
      name: good.name,
      meta: [h('strong', { class: 'shop-price', text: t('{gold} złota za sztukę', { gold }) }), h('span', { text: goodsMeta(good) })],
      facts: [goodsFacts(good), h('p', { class: 'item-meta', text: t('Średnio na Targowisku: {gold} złota za sztukę.', { gold: formatDecimal(good.average) }) })],
      most: Math.min(MOST_ORDER, Math.floor(state.character.gold / good.price)),
      price: good.price,
      why: t('Brakuje złota: jedna sztuka kosztuje {gold} złota.', { gold }),
      buy: async (count) => {
        const answer = await call('POST', '/api/brotherhoods/contracts/order', { kind: good.kind, key: good.key, count });
        apply(answer);
        const { name, count: bought, gold: paid } = answer.bought;
        toast(t('Kupione: {name} ×{count} za {gold} zł.', { name, count: formatNumber(bought), gold: formatNumber(paid) }));
      },
    });
  };
  return [
    h('p', { class: 'muted', text: t('Towary sprzedane na Targowisku w ostatnich {days} dniach, po cenie Kompanii.', { days }) }),
    goods.length === 0
      ? h('p', { class: 'muted', text: t('W ostatnich {days} dniach nikt nie sprzedał na Targowisku nic, co Kompania sprowadza.', { days }) })
      : shopTiles('contracts-order', goods, {
          key: tileKey,
          art: (good) => stackArt(good, 32),
          color: goodsColor,
          price: (good) => goldPrice(good.price),
          label: (good) => t('{name}: {gold} złota za sztukę', { name: good.name, gold: formatNumber(good.price) }),
          panel,
        }),
  ];
}

// The Wymiana części tab: the character's parts, their names under the
// tiles as the Targowisko's "Wystaw" has them (#462), each exchanged for
// as many pieces of the material of its rarity as chosen.
function exchange(view, apply) {
  const { perMaterial, goods } = view.exchange;
  const panel = (good) =>
    buyPanel('contracts-exchange', {
      art: stackArt(good, 32),
      color: goodsColor(good),
      name: good.name,
      meta: [h('span', { text: goodsMeta(good) })],
      facts: [goodsFacts(good), h('p', { class: 'item-meta', text: t('Za {parts} szt. tej części dostaniesz {material} ×1.', { parts: formatNumber(perMaterial), material: good.material.name }) })],
      most: good.most,
      price: 0,
      count: t('Ile materiałów'),
      action: (count) => t('Wymień {parts} szt. na {material} ×{count}', { parts: formatNumber(count * perMaterial), material: good.material.name, count: formatNumber(count) }),
      why: t('Na wymianę potrzebujesz co najmniej {parts} szt. tej części.', { parts: formatNumber(perMaterial) }),
      buy: async (count) => {
        const answer = await call('POST', '/api/brotherhoods/contracts/exchange', { key: good.key, count });
        apply(answer);
        const { parts, part, count: got, material } = answer.exchanged;
        toast(t('Wymienione: {part} ×{parts} na {material} ×{count}.', { part, parts: formatNumber(parts), material, count: formatNumber(got) }));
      },
    });
  return [
    h('p', { class: 'muted', text: t('{parts} części za 1 materiał tej samej rzadkości.', { parts: formatNumber(perMaterial) }) }),
    goods.length === 0
      ? h('p', { class: 'muted', text: t('Nie masz części do wymiany.') })
      : shopTiles('contracts-exchange', goods, {
          key: tileKey,
          art: (good) => [stackArt(good, 32), countBadge(good)],
          color: goodsColor,
          caption: (good) => good.name,
          label: (good) => t('{name}, {count} szt.', { name: good.name, count: formatNumber(good.count) }),
          panel,
          hint: t('Stuknij część, żeby wymienić ją na materiał.'),
        }),
  ];
}

// The Kontrakty Kupców' card on the Kompania's seat: the contracts as
// tiles, then the trade of the open one picked among them. `tab` is the one
// shown (the first open one that trades when it is not), `pick` shows
// another and `apply` takes what a trade answers with.
export function contractsCard(view, { tab, pick, apply }) {
  const trading = TRADES.filter((id) => view.contracts.some((one) => one.id === id && one.open));
  const shown = trading.includes(tab) ? tab : (trading[0] ?? null);
  const panes = { buyout: () => buyout(view, apply), order: () => order(view, apply), exchange: () => exchange(view, apply) };
  return h(
    'section',
    { class: 'card brotherhoods-contracts', 'data-guide': 'merchant-contracts' },
    contractTiles(view, shown, pick),
    shown && h('div', { class: 'stack contracts-trade' }, panes[shown]()),
  );
}
