// What the wagon of the Teren Bractw comes back with (huts-wagon.js;
// brotherhood-wagon.js in the engine). The author, 25.12.2026: „wypadałoby dać
// więcej możliwości, w tym jakieś materiały czy przedmioty w stosunkowo
// mniejszej ilości, wszystko skalowane z poziomem też i bractw i gracza”, and
// he chose this look (3522): the goods as the game's own cards, each in the
// frame of its rarity, with as much of it as the load by Monday will bring.
// Sobiesława's market stands over them with the load on the wagon. A card
// tapped says in a line what luck may add („ale czasem też mityczny chociaż
// musi się trafić i materiały itp.”) and what a better standing would, and one
// gold button chooses it. The same cards show what the wagon has brought.

import { goldArt, hutsArt, itemSprite, resourceArt } from './art.js';
import { fill, h, icon } from './dom.js';
import { formatNumber } from './format.js';
import { cutOut } from './huts-draw.js';
import { amountOf, counted } from './huts-now.js';
import { t } from './i18n.js';
import { sharp } from './sharp.js';
import { state } from './state.js';
import { openSheet } from './ui.js';

// Whose trade the goods are: „u Kowali”.
const guildOf = (id) => ({ hunters: t('Łowców'), smiths: t('Kowali'), merchants: t('Kupców') })[id];
// Expected gold in round tens: it hangs on what the rooms still make.
const about = (gold) => (gold < 100 ? gold : Math.round(gold / 10) * 10);
// On a card words may part, but not a number from what it counts.
const loose = (words) => words.replace(/(\D)\u00a0(?=\D)/g, '$1 ');
const colourOf = (rarity) => state.content.rarities.find((one) => one.id === rarity)?.color ?? '#a89a7a';

// `goodArt(good)` is the screen's own picture of a good.
export function cargoSheets({ now, change, goodArt }) {
  // A picture of a good at twice its own pixels or as much as there is room.
  function pictureOf(good) {
    const art = good.kind === 'gold' ? goldArt(32) : good.kind === 'resource' ? resourceArt(good.key, 32) : good.kind === 'item' ? itemSprite({ base: good.base }) : goodArt(good);
    const image = art?.matches?.('img') ? art : art?.querySelector?.('img');
    return image ? sharp(image) : art;
  }

  // The card itself: the goods in the frame of their rarity.
  function cardOf(goods, rarity) {
    const frame = sharp(h('img', { class: 'huts-ware-frame', src: `/art/cards/frame-${rarity}.png`, alt: '', draggable: 'false' }));
    return h('span', { class: 'huts-ware-card', vars: { '--rarity': colourOf(rarity) } }, h('span', { class: `huts-ware-art${goods.length > 1 ? ' is-two' : ''}` }, goods.map(pictureOf)), frame);
  }
  const amount = (good, count = good.count) => loose(amountOf(good, count, state.content.resources));

  // A cargo in words, with what is on its card: what Monday's load would bring
  // of it, or a piece of what it lacks yet.
  function wordsOf({ back, goods, good, rarity, lacks, rests, taken, weeks }) {
    if (back === 'gold') return { goods: [{ kind: 'gold' }], rarity: 'common', says: goods.length > 0 ? amount(goods[0], about(goods[0].count)) : t('Złoto') };
    if (back === 'timber') return { goods: ['wood', 'stone'].map((key) => ({ kind: 'resource', key })), rarity: 'common', says: goods.length > 0 ? amount(goods[0]) : t('Drewno'), more: goods.length > 0 ? t('i {goods}', { goods: amount(goods[1]) }) : t('i kamień') };
    const tag = back !== 'item' ? null : rests > 0 ? counted(rests, 'za tydzień', 'za {count} tygodnie', 'za {count} tygodni') : t('co {count} tygodnie', { count: weeks });
    // One of a kind goes by its name alone.
    const says = (one) => (back === 'item' || back === 'gem' ? good.name : amount(one));
    if (rests > 0 || taken || lacks > 0) return { goods: [good], rarity, tag, dim: true, says: says(good), more: rests === 0 && !taken && t('brakuje {gold} zł', { gold: formatNumber(about(lacks)) }) };
    const [first, rest] = goods;
    return { goods: [good], rarity, tag, says: says(first), more: rest && t('i {goods}', { goods: amount(rest, about(rest.count)) }) };
  }
  const cargoCard = (one, onClick) => {
    const { goods, rarity, says, more, tag, dim } = wordsOf(one);
    return h('button', { type: 'button', class: `huts-ware${dim ? ' is-dim' : ''}`, 'data-cargo': one.back, onClick }, tag && h('span', { class: 'huts-ware-tag', text: tag }), cardOf(goods, rarity), h('strong', { text: says }), more && h('small', { text: more }));
  };

  /** The cargo chosen, as a row that opens the window of all; `done` shows the window it stands in. */
  function chosenRow(done) {
    const { wagon } = now();
    const { goods, rarity, says, more } = wordsOf(wagon.cargo.find((one) => one.back === wagon.back) ?? wagon.cargo[0]);
    return h('button', { type: 'button', class: 'huts-switch huts-chosen', 'data-cargo-change': '', onClick: () => cargoSheet(done) }, cardOf(goods, rarity), h('span', { class: 'huts-switch-text' }, h('strong', { text: says }), more && h('span', { text: more })), h('span', { class: 'huts-chosen-act' }, h('span', { text: t('Zmień') }), icon('chevron', { size: 18 })));
  }

  // Sobiesława behind her counter, and under her the load: now, and as it
  // will be by Monday.
  function market({ load, monday }, says) {
    const bar = h('span', { class: 'huts-load', 'aria-hidden': 'true' }, h('span', { class: 'huts-load-monday' }), h('span', { class: 'huts-load-now' }));
    bar.style.setProperty('--now', `${load * 100}%`);
    bar.style.setProperty('--monday', `${monday * 100}%`);
    return h('div', { class: 'huts-grand huts-grand--market' }, cutOut('/art/brotherhoods-tale/chapter-sobieslawa-goods.png', [0, 6, 160, 56]), h('div', { class: 'huts-market-load' }, h('img', { src: hutsArt('wagon'), alt: '', class: 'sprite', draggable: 'false' }), h('b', { text: says }), bar));
  }

  // One line of what a cargo is, or what luck may add to it.
  function luckSays({ back, luck }) {
    const share = luck && `${Math.round(luck.share * 100)}%`;
    if (back === 'gold') return t('Cały towar zamieni się na złoto.');
    if (back === 'timber') return t('Przydadzą się do każdej budowy.');
    if (back === 'gem') return t('Im wyższe Górnictwo, tym rzadszy klejnot.');
    if (back === 'item') return t('Dla Twojej klasy. Szansa {share}, że będzie mityczny.', { share });
    return t('Szansa {share}, że przyjadą o rzadkość lepsze.', { share });
  }
  // Under it, what a better standing would bring, or why it cannot be chosen
  // or would not come.
  function moreSays({ back, better, lacks, rests, taken }) {
    if (rests > 0) return counted(rests, 'Znowu wybierzesz go za tydzień.', 'Znowu wybierzesz go za {count} tygodnie.', 'Znowu wybierzesz go za {count} tygodni.');
    if (taken) return t('Na koncie może to dostać jedna postać w tygodniu. Teraz czeka na to {name}.', { name: taken });
    if (lacks > 0) return t('Brakuje towaru za {gold} złota. Bez niego wóz wróci ze złotem.', { gold: formatNumber(about(lacks)) });
    if (!better) return null;
    const vars = { of: guildOf(better.of), standing: better.standing };
    return back === 'item' ? t('Od stopnia {standing} u {of} jest o rzadkość lepszy.', vars) : t('Od stopnia {standing} u {of} są o rzadkość lepsze.', vars);
  }

  /** The window the goods are chosen in; `done` shows the one it was opened from. */
  function cargoSheet(done = null, wanted = null) {
    const { wagon } = now();
    const said = h('div', { class: 'huts-ware-said', 'aria-live': 'polite' });
    const cards = wagon.cargo.map((one) => cargoCard(one, () => show(one)));
    function show(one) {
      cards.forEach((card, index) => {
        const on = wagon.cargo[index] === one;
        card.classList.toggle('is-on', on);
        card.setAttribute('aria-pressed', String(on));
      });
      const can = one.rests === 0 && !one.taken;
      const more = moreSays(one);
      fill(
        said,
        h('p', { text: luckSays(one) }),
        more && h('p', { class: can && one.lacks === 0 ? 'huts-ware-more' : 'huts-ware-more is-short', text: more }),
        wagon.shared && can && one.once && h('p', { class: 'huts-ware-more', text: t('Na koncie może to dostać jedna postać w tygodniu.') }),
        wagon.back === one.back
          ? h('p', { class: 'huts-perk-has' }, icon('check', { size: 20 }), h('span', { text: t('Wybrane') }))
          : can && h('button', { type: 'button', class: 'huts-golden', onClick: () => change('wagon', { back: one.back }, done ?? (() => cargoSheet(null, one.back))) }, h('span', { text: t('Wybierz') })),
      );
    }
    openSheet(
      h('h2', { class: 'sheet-title', text: t('Z czym ma wrócić wóz?') }),
      market(wagon, wagon.load > 0.999 ? t('Wóz jest pełny') : t('Towar do poniedziałku')),
      h('div', { class: 'huts-wares', role: 'group', 'aria-label': t('Z czym ma wrócić wóz?') }, cards),
      said,
    );
    show(wagon.cargo.find((one) => one.back === (wanted ?? wagon.back)) ?? wagon.cargo[0]);
  }

  /** What the wagon has brought, as cards; `lucky`: the market was. */
  const broughtCards = (goods, lucky) => [
    h('h2', { class: 'sheet-title', text: t('Wóz wrócił z targu.') }),
    lucky && h('p', { class: 'huts-lucky', text: goods.some(({ kind }) => kind === 'item') ? t('Szczęśliwy targ! Trafił się mityczny przedmiot.') : t('Szczęśliwy targ! Towar jest o rzadkość lepszy.') }),
    h('div', { class: 'huts-wares huts-wares--came' }, goods.map((good) => h('div', { class: 'huts-ware' }, cardOf([good], good.rarity ?? 'common'), h('strong', { text: good.kind === 'item' || good.kind === 'mineral' ? good.name : amount(good) }), good.kind === 'item' && h('small', { text: t('jest w plecaku') })))),
  ];

  return { chosenRow, cargoSheet, broughtCards, market };
}
