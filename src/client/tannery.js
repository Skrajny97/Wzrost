// The Garbarnia in the Osada (src/server/tannery.js; the author's 325 A:
// "Niech sprzedaje i skupuje skóry (drożej) na podobieństwo Jagny", then
// "wszystkimi materiałami włącznie z łuskami żmii i podobnymi"): Wszebor's
// tabs Kup and Sprzedaj, as Jagna's in the Chata zielarki. Kup shows the
// material he sells at the relation with him as tiles, each rarity opening
// its card and the purchase under a tap (#429); Sprzedaj the character's, which he buys for more than the
// scrapper; Przeszyj his Przeszywanie materiału (#258, of materials since
// #259), pieces of a rarity one rarity up for gold, as often as it pays.
// Since #295 there is one material in each rarity (the author, 12.12.2026:
// „Zróbmy po prostu materiał pospolity, rzadki, unikalny itd.”), so each
// tab lists its rarities in a row, from the common one, without the folds
// by rarity of #262. The Osada's place screen keeps the open tab as it
// redraws.

import { haveText, inChest, withChest } from './chest-goods.js';
import { h, icon } from './dom.js';
import { formatDecimal, formatNumber, saleGold, tradePace } from './format.js';
import { t } from './i18n.js';
import { tradeAcorn } from './oak.js';
import { call, state } from './state.js';
import { closeSheet, openSheet, toast, withButton } from './ui.js';
import { piecesPicker } from './craft-table.js';
import { goodsColor, goodsFacts, goodsMeta, stackArt } from './screens/market.js';
import { buyPanel, goldPrice, shopTiles } from './shop-tiles.js';

// The tabs, their names shown through t().
const TABS = [
  ['buy', 'Kup'],
  ['sell', 'Sprzedaj'],
  ['stitch', 'Przeszyj'],
];

// The trade's reputation today out of the day's limit, under both tabs.
const tradeLine = (trade) =>
  `${t('Handel daje relację z nim i reputację Bractwa Łowców: dziś {today} z {daily} punktów.', { today: trade.today, daily: trade.daily })}${tradePace(trade)}`;

// A rarity's adjective for many things ("rzadkie"), in the page's language.
const rarityPlural = (id) => state.content.rarities?.find((rarity) => rarity.id === id)?.forms?.pl ?? id;

// The Kup tab: the material in each rarity his relation with the character
// opens (#262, one material since #295), dearer than he buys it and dearer
// with the character's level (#261), less so with the relation, as tiles
// (#429, as the Lada złomiarza's): a tap opens one under them with what it
// is, as many pieces as the gold allows on a slider beside "−" and "+"
// (#330), of his legendary materials no more than are left of the day's
// (#289), and "Kup za"; materials take no place in the bag. Under the tiles
// the standing that brings a rarer rarity. They count for the Tablica's orders for materials (the author:
// "ułatwi dodatkowo sprawę tym, którym braknie pare materiałów do Zleceń w
// Osadzie"). At Przyjaciel the legendary material follows them, with the
// pieces left of the day's (#289), and below it a line names the standing
// that sells it.
function shop(view, apply) {
  const { shop: offer, trade } = view;
  const legendary = offer.legendary ?? { goods: [], pieces: 0, left: 0, from: null };
  const limited = new Set(legendary.goods.map((good) => good.key));
  const leftOf = (good) => (limited.has(good.key) ? legendary.left : Infinity);
  const panel = (good) => {
    const left = leftOf(good);
    const gold = formatNumber(good.price);
    return buyPanel('tannery', {
      art: stackArt(good, 32),
      color: goodsColor(good),
      name: good.name,
      meta: [h('strong', { class: 'shop-price', text: t('{gold} złota za sztukę', { gold }) }), h('span', { text: goodsMeta(good) })],
      facts: goodsFacts(good),
      left: left < Infinity ? t('Dziś zostało: {left} z {all}', { left: formatNumber(left), all: formatNumber(legendary.pieces) }) : null,
      most: Math.min(left, Math.floor(state.character.gold / good.price)),
      price: good.price,
      why: left < 1 ? t('Na dziś Wszebor nie sprzeda Ci już legendarnych materiałów. Wróć jutro.') : t('Brakuje złota: jedna sztuka kosztuje {gold} złota.', { gold }),
      buy: async (count) => {
        const answer = await call('POST', '/api/settlement/tannery/buy', { key: good.key, count });
        apply(answer);
        const { name, count: bought, gold: paid, points } = answer.bought;
        toast(
          `${t('Kupione: {name} ×{count} za {gold} zł.', { name, count: formatNumber(bought), gold: formatNumber(paid) })}${points > 0 ? ` ${t('Relacja ze Wszeborem i reputacja Bractwa Łowców +{points}.', { points })}` : ''}`,
        );
      },
    });
  };
  return h(
    'section',
    { class: 'stack' },
    h('h2', { class: 'section-title', text: t('Towar Wszebora') }),
    h('p', {
      class: 'muted',
      text: `${t('Im lepsza relacja ze Wszeborem, tym rzadsze materiały Ci sprzeda. Sprzedaje drożej, niż skupuje, a na wyższych poziomach postaci jego ceny rosną.')} ${offer.discount > 0 ? t('Dzięki relacji z nim ceny są niższe o {discount}% i rosną z poziomem o {slower}% wolniej.', { discount: formatDecimal(offer.discount * 100), slower: formatDecimal(offer.slower * 100) }) : t('Z lepszą relacją ceny będą niższe i będą wolniej rosnąć z poziomem.')} ${tradeLine(trade)}`,
    }),
    tradeAcorn(trade),
    h('p', { class: 'muted', text: t('Kupione materiały pasują do zleceń z Tablicy zleceń.') }),
    legendary.goods.length > 0 &&
      h('p', {
        class: 'muted',
        text: t('Legendarnych materiałów kupisz u Wszebora razem najwyżej {pieces} szt. dziennie. Dziś zostało {left} szt.', { pieces: formatNumber(legendary.pieces), left: formatNumber(legendary.left) }),
      }),
    shopTiles('tannery', [...offer.goods, ...legendary.goods], {
      key: (good) => good.key,
      art: (good) => stackArt(good, 32),
      color: goodsColor,
      price: (good) => goldPrice(good.price),
      out: (good) => leftOf(good) < 1,
      label: (good) => t('{name}: {gold} złota za sztukę', { name: good.name, gold: formatNumber(good.price) }),
      panel,
    }),
    offer.next &&
      h('p', {
        class: 'muted',
        text: t('Od stopnia relacji {standing} Wszebor sprzeda Ci też {rarity} materiały.', { standing: offer.next.standing, rarity: rarityPlural(offer.next.rarity) }),
      }),
    legendary.from &&
      h('p', {
        class: 'muted',
        text: t('Od stopnia relacji {standing} Wszebor sprzeda Ci też legendarne materiały, najwyżej {pieces} szt. dziennie.', { standing: legendary.from.standing, pieces: formatNumber(legendary.from.pieces) }),
      }),
  );
}

// Selling to Wszebor: as many pieces as chosen, one at first, on a slider
// beside "−" and "+", as to Jagna (#330).
function sellSheet(good, apply) {
  let count = 1;
  const sell = h('button', { type: 'button', class: 'button button--system' });
  const pieces = piecesPicker(good.count, t('Ile sztuk'), (next) => set(next));
  function set(next) {
    count = Math.min(good.count, Math.max(1, next));
    pieces.show(count);
    sell.textContent = t('Sprzedaj za {gold} zł.', { gold: formatNumber(saleGold(good.price, count)) });
  }
  set(count);
  sell.addEventListener('click', (event) =>
    withButton(event.currentTarget, async () => {
      const answer = await call('POST', '/api/settlement/tannery', { key: good.key, count });
      closeSheet();
      apply(answer);
      const { gold, points } = answer.sold;
      toast(`${t('Wszebor płaci {gold} zł.', { gold: formatNumber(gold) })}${points > 0 ? ` ${t('Relacja z nim i reputacja Bractwa Łowców +{points}.', { points })}` : ''}`);
    }),
  );
  openSheet(
    h('h2', { class: 'sheet-title', text: good.name }),
    h('p', {
      class: 'sheet-text',
      text: t('Masz {count} szt. Wszebor płaci {price} zł. za sztukę, złomiarz {scrap} zł.', {
        count: formatNumber(good.count),
        price: formatDecimal(good.price),
        scrap: formatDecimal(good.scrap),
      }),
    }),
    pieces.node,
    h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'button button--world', text: t('Anuluj'), onClick: closeSheet }), sell),
  );
}

// The Sprzedaj tab: the character's materials, which he buys for more than the
// scrapper, and for more again with a better relation, from the common one
// up, as the Przeszyj tab lists them.
function sale(view, apply) {
  const { premium, best, goods, trade } = view;
  // The material's icon by its name, as at Jagna's, and the name in its
  // rarity's colour, as in the bag, so what to sell shows at a glance (a
  // player via the author, 12.11.2026).
  const row = (good) =>
    h(
      'li',
      { class: 'settlement-good' },
      h(
        'p',
        { class: 'settlement-good-name' },
        h('span', { class: 'potion-pick-art' }, stackArt(good)),
        h('strong', { class: 'item-name', vars: { '--rarity': good.material.color }, text: `${good.name} × ${formatNumber(good.count)}` }),
      ),
      h('p', { class: 'muted', text: t('{price} zł. za sztukę, u złomiarza {scrap} zł.', { price: formatDecimal(good.price), scrap: formatDecimal(good.scrap) }) }),
      h('button', { type: 'button', class: 'button button--world button--small', text: t('Sprzedaj'), onClick: () => sellSheet(good, apply) }),
    );
  return h(
    'section',
    { class: 'stack', 'data-guide': 'tannery-sell' },
    h('h2', { class: 'section-title', text: t('Skup materiałów') }),
    h('p', {
      class: 'muted',
      text: `${best ? t('Wszebor płaci o {percent}% więcej niż złomiarz.', { percent: Math.round(premium * 100) }) : t('Wszebor płaci o {percent}% więcej niż złomiarz, a z lepszą relacją jeszcze więcej.', { percent: Math.round(premium * 100) })} ${tradeLine(trade)}`,
    }),
    tradeAcorn(trade),
    goods.length === 0 ? h('p', { class: 'muted', text: t('Nie masz materiałów na sprzedaż.') }) : h('ul', { class: 'settlement-goods' }, goods.map(row)),
  );
}

// A rarity's colour by its id, as the bag shows it.
const rarityColor = (id) => state.content.rarities.find((rarity) => rarity.id === id)?.color;

// A stack's rarity now and after a stitch, as the Kuźnia shows a raise.
export function stitchChange(from, fromName, to, toName) {
  return h(
    'p',
    { class: 'settlement-change' },
    h('span', { class: 'settlement-change-old settlement-change-rarity', vars: { '--rarity': rarityColor(from) }, text: fromName }),
    icon('chevron', { size: 18 }),
    h('span', { class: 'settlement-change-new settlement-change-rarity', vars: { '--rarity': rarityColor(to) }, text: toName }),
  );
}

// A stack's icon and name in its rarity's colour, with how many pieces.
export function stackName(good) {
  return h(
    'p',
    { class: 'settlement-good-name' },
    h('span', { class: 'potion-pick-art' }, stackArt(good)),
    h('strong', { class: 'item-name', vars: { '--rarity': good.material.color }, text: `${good.name} × ${formatNumber(good.count)}` }),
  );
}

// The Przeszyj tab: the Przeszywanie materiału (#258; the author,
// 11.12.2026: „coś jak Żelisław przekuwania na wyższą rzadkość, z tym, że
// Wszebor bez ograniczeń, nie jednorazowo, ale za to drogo pod względem
// złota, szczególnie kolejne przeszycia”, and then: „Wszebor miał
// przeszywac tylko materiały”, #259): the character's materials, as the
// Sprzedaj tab lists them, each with the rarity a stitch gives and the gold
// for a piece, and the day's trade it counts for. `open` opens a stack's sheet (stitchSheet on the Osada's
// screen).
function stitching(view, open) {
  // With the rarities the Skrzynia Konta alone holds, which he re-stitches
  // too (chest-goods.js), in the order of their rarities.
  const order = view.stitch.others ? [...view.stitch.goods, ...view.stitch.others.filter((good) => inChest('material', good.key) > 0)] : view.stitch.goods;
  const rank = (good) => state.content.rarities.findIndex((one) => one.id === good.rarity);
  const goods = [...order].sort((a, b) => rank(a) - rank(b));
  const row = (good) =>
    h(
      'li',
      { class: 'settlement-good' },
      stackName({ ...good, count: good.count + inChest('material', good.key) }),
      inChest('material', good.key) > 0 && h('p', { class: 'muted', text: t('Masz: {have}', { have: haveText(good.count + inChest('material', good.key), inChest('material', good.key)) }) }),
      good.gold === undefined
        ? h('p', { class: 'muted', text: t('Wyżej tej rzadkości już nie ma.') })
        : [
            stitchChange(good.rarity, good.rarityName, good.next, good.nextName),
            h('p', { class: 'muted', text: t('{gold} zł. za sztukę', { gold: formatNumber(good.gold) }) }),
            h('button', { type: 'button', class: 'button button--world button--small', text: t('Przeszyj'), onClick: () => open(good) }),
          ],
    );
  return h(
    'section',
    { class: 'stack', 'data-guide': 'tannery-stitch' },
    h('h2', { class: 'section-title', text: t('Przeszywanie materiału') }),
    h('p', {
      class: 'muted',
      text: `${t('Wszebor przeszywa materiały na wyższą rzadkość, o stopień naraz, ile razy chcesz, aż do boskiej. Płacisz samym złotem, a każdy kolejny stopień kosztuje dwa razy tyle co poprzedni.')} ${tradeLine(view.trade)}`,
    }),
    tradeAcorn(view.trade),
    goods.length === 0 ? h('p', { class: 'muted', text: t('Nie masz materiałów do przeszycia.') }) : h('ul', { class: 'settlement-goods' }, goods.map(row)),
  );
}

// Wszebor's services on the Garbarnia's screen: the tabs Kup, Sprzedaj and
// Przeszyj. `tab` is the one open, `pick` opens another, `apply` takes what
// a trade answers with and `stitch` opens the Przeszywanie's sheet for a
// stack.
export function tanneryCard(view, { tab, pick, apply, stitch }) {
  const tabs = h(
    'div',
    { class: 'chat-tabs market-tabs', role: 'tablist', 'aria-label': t('Garbarnia') },
    TABS.map(([id, label]) =>
      h(
        'button',
        {
          type: 'button',
          class: 'chat-tab',
          role: 'tab',
          'data-guide': `tannery-tab-${id}`,
          'aria-selected': String(tab === id),
          onClick: () => pick(id),
        },
        h('span', { class: 'chat-tab-name', text: t(label) }),
      ),
    ),
  );
  const open = { buy: () => shop(view, apply), sell: () => sale(view, apply), stitch: () => withChest(['material'], () => stitching(view, stitch)) };
  return h('div', { class: 'stack' }, tabs, (open[tab] ?? open.buy)());
}
