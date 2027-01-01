// The Karczma's tab „Jedzenie” (the server's tavern-food.js): the player's own
// fish, crops and dishes, which Zbylut buys there for more than out of the bag.
// They are tiles that open under a tap (shop-tiles.js), as the goods of a shop,
// each with how many there are, as in the bag, and the gold a piece brings.

import { goldArt } from './art.js';
import { h } from './dom.js';
import { formatDecimal, formatNumber, saleGold, tradePace } from './format.js';
import { t } from './i18n.js';
import { tradeAcorn } from './oak.js';
import { goodsFacts, goodsMeta, stackArt } from './screens/market.js';
import { buyPanel, shopTiles } from './shop-tiles.js';
import { playSound } from './sound.js';
import { call, state } from './state.js';
import { toast } from './ui.js';

/**
 * The tab: `food` as the server gives it with the Osada, `apply` lays a sale's
 * answer on the page.
 */
export function tavernFood({ premium, best, trade }, apply) {
  const percent = Math.round(premium * 100);
  const pays = best
    ? t('W Karczmie Zbylut płaci o {percent}% więcej, niż gdy sprzedajesz mu z plecaka.', { percent })
    : t('W Karczmie Zbylut płaci o {percent}% więcej, niż gdy sprzedajesz mu z plecaka, a z lepszą relacją zapłaci jeszcze więcej.', { percent });
  // The Spiżarnia as the bag has it, the dishes first.
  const goods = [...(state.character.pantry ?? [])]
    .sort((a, b) => Number(b.group === 'dish') - Number(a.group === 'dish'))
    .map((good) => ({ ...good, kind: 'pantry', key: good.id, price: good.price * (1 + premium) }));
  const panel = (good) =>
    buyPanel('tavern-sell', {
      art: stackArt(good, 32),
      name: good.name,
      meta: [h('strong', { class: 'shop-price', text: t('{gold} złota za sztukę', { gold: formatDecimal(good.price) }) }), h('span', { text: goodsMeta(good) })],
      facts: goodsFacts(good),
      most: good.count,
      price: good.price,
      action: (count) => t('Sprzedaj za {gold} zł', { gold: formatNumber(saleGold(good.price, count)) }),
      buy: async (count) => {
        const answer = await call('POST', '/api/settlement/tavern/sell', { id: good.key, count });
        apply(answer);
        const { gold, points } = answer.sold;
        playSound('coin');
        toast(`${t('Zbylut kupił {count} szt. za {gold} złota.', { count: formatNumber(answer.sold.count), gold: formatNumber(gold) })}${points > 0 ? ` ${t('Relacja z nim +{points}.', { points })}` : ''}`);
      },
    });
  return h(
    'section',
    { class: 'stack', 'data-guide': 'tavern-sell', 'aria-label': t('Skup jedzenia') },
    goods.length === 0
      ? h('p', { class: 'muted', text: t('Spiżarnia jest pusta. Ryby złowisz w Rybołówstwie, a plony zbierzesz w Rolnictwie.') })
      : shopTiles('tavern-sell', goods, {
          key: (good) => good.key,
          art: (good) => [stackArt(good, 32), h('span', { class: 'slot-level', text: formatNumber(good.count) })],
          price: (good) => [goldArt(12), formatDecimal(good.price)],
          label: (good) => t('{name}, {count} szt.', { name: good.name, count: formatNumber(good.count) }),
          panel,
          hint: t('Stuknij, co chcesz sprzedać.'),
        }),
    h('p', { class: 'muted', text: pays }),
    h('p', { class: 'muted', text: `${t('Handel poprawia relację z nim: dziś {today} z {daily} punktów.', { today: trade.today, daily: trade.daily })}${tradePace(trade)}` }),
    tradeAcorn(trade),
  );
}
