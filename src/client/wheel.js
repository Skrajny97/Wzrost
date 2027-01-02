// The page of the Koło Fortuny in the Salon Gier (casino.js keeps its state and asks the server;
// src/server/casino.js; the author, 1.01.2027: the look of its mock-up accepted). The Wheel with
// the day's free spin and the horseshoes beside it, the stake on its slider with what a spin at
// it costs and how often a prize comes, and the day's pool in the bag's tiles, the larger the
// better the prize, each tier with its chance at the stake; on a computer the pool stands beside
// the Wheel. A tap on a prize opens its window: an item's card beside the one worn, or what a
// good gives; with enough horseshoes the prize may be taken there. Nothing spins by itself.

import { iconArt, itemSprite, resourceArt, salonArt, timePointsArt } from './art.js';
import { asCompared, followBare } from './compare-bare.js';
import { h, icon } from './dom.js';
import { formatDecimal, formatNumber } from './format.js';
import { howButton } from './how.js';
import { t } from './i18n.js';
import { verdictMark } from './screens/character.js';
import { goodsColor, goodsFacts, goodsMeta, itemEntry, stackArt } from './screens/market.js';
import { sharp } from './sharp.js';
import { call, state } from './state.js';
import { held, syllabled } from './threads.js';
import { closeSheet, openSheet } from './ui.js';

// A chance as a percent with one place at most: „35”, „5,2”.
const percent = (chance) => formatDecimal(Math.round(chance * 1000) / 10);
// A short word never ends a line, nor does a number leave its noun.
const tidy = (text) => held(text).replace(/(^|[\s„(])(za|na|do|po|co|że) (?=\S)/giu, '$1$2\u00a0').replace(/(\d+\.?) (?=\p{Ll}|zł)/gu, '$1\u00a0');
const line = (text, look = 'sheet-text') => h('p', { class: look, text: tidy(text) });

// --- A prize --------------------------------------------------------------------------

const PICTURES = {
  item: ({ item }) => itemSprite(item),
  resource: ({ key }) => resourceArt(key, 32),
  time: () => timePointsArt(32),
  shards: () => h('img', { class: 'sprite', src: '/art/labyrinth/shards.png', alt: '', width: 32, height: 32, decoding: 'async', draggable: 'false' }),
};
function pictureOf(prize) {
  const drawn = (PICTURES[prize.kind] ?? ((goods) => stackArt(goods, 32)))(prize) ?? icon('star', { size: 24 });
  return drawn instanceof HTMLImageElement ? sharp(drawn) : drawn;
}
// Of Punkty Czasu and Odłamki how many come on top, of the rest how many pieces.
const PLUS = ['time', 'shards'];
const badgeOf = ({ kind, count }) => (PLUS.includes(kind) ? `+${formatNumber(count)}` : count > 1 ? `×${formatNumber(count)}` : null);
const colorOf = (prize) => prize.item?.color ?? goodsColor(prize);
// A prize's name in one line, with how many of it where there are more.
export const prizeName = ({ name, count = 1 }) => (count > 1 ? `${name} ×${formatNumber(count)}` : name);

// The picture in its frame: how many, the mark of an item better or worse than the one worn, as
// "Bez ulepszeń i kamieni" has it (and after a change of it in a window over the pool), and a
// tick on a prize won.
function framed(prize) {
  const mark = () => prize.item && !prize.won && verdictMark(asCompared(prize.item).verdict, { tile: true });
  const slot = h(
    'span',
    { class: 'slot wheel-slot', vars: { '--rarity': colorOf(prize) }, 'aria-hidden': 'true' },
    pictureOf(prize),
    mark(),
    badgeOf(prize) && h('span', { class: 'slot-level', text: badgeOf(prize) }),
    prize.won && h('span', { class: 'wheel-won' }, icon('check', { size: 18 })),
  );
  if (prize.item?.bare && !prize.won)
    followBare(() => {
      if (!slot.isConnected) return false;
      slot.querySelector('.slot-verdict')?.remove();
      const next = mark();
      if (next) slot.children[0].after(next);
      return true;
    });
  return slot;
}

// How many of a good the character has, where its window does not count it itself (goodsFacts).
const owned = ({ kind, key }) => {
  const { character } = state;
  if (kind === 'time') return character.timePoints ?? 0;
  if (kind === 'shards') return character.core?.shards ?? null;
  return character.resources?.[key] ?? null;
};
const goodsBody = (prize) => {
  if (!PICTURES[prize.kind]) return goodsFacts(prize);
  const have = owned(prize);
  return [prize.description && line(prize.description), typeof have === 'number' && h('ul', { class: 'item-properties' }, h('li', { text: t('Masz: {count} szt.', { count: formatNumber(have) }) }))];
};

// --- The page -----------------------------------------------------------------------------

/**
 * The Wheel's page. `casino`: the Salon as the server answers; `stake`: the stake chosen, which
 * `keep` stores as the slider moves; `result`: the last spin's words ({ win, text, words, shoe });
 * `spin(event, free, day)` and `take(event, prize, day)` ask the server, with the day of the pool on
 * this page: a window of it may outlive the page past midnight. `say` fills in the Salon's texts.
 */
export function wheelPage({ casino, stake, result, say, keep, spin, take }) {
  const { texts, wheel } = casino;
  const { prizes, shoes, need, stakes } = wheel;
  // Ten horseshoes, and something in the pool they may buy.
  const choosing = shoes >= need && prizes.some((prize) => !prize.won && !prize.onlyWon);
  const blocked = wheel.itemLeft && wheel.bagFree < 1;

  const openShoes = () => openSheet(h('h2', { class: 'sheet-title', text: texts.shoes }), texts.shoesAbout.map((text) => line(say(text, { need }))));

  function openPrize(prize) {
    const index = prizes.indexOf(prize);
    const { item } = prize;
    const color = colorOf(prize);
    const whole = (words) => words.replaceAll(' ', '\u00a0');
    const meta = item ? [item.rarityName, item.slotName, t('poz. {level}', { level: item.level }), item.tier, item.bound && t('przypisany do konta')].filter(Boolean).map(whole).join('\u00a0· ') : goodsMeta(prize);
    const takes = choosing && !prize.won && !prize.onlyWon;
    openSheet(
      h(
        'div',
        { class: 'item-details wheel-window' },
        h('div', { class: 'item-head' }, h('span', { class: 'item-art', vars: { '--rarity': color } }, pictureOf(prize)), h('div', {}, h('h2', { class: 'item-title', vars: { '--rarity': color }, text: prizeName(prize) }), meta && h('p', { class: 'item-meta', text: meta }))),
        prize.won && h('p', {}, h('span', { class: 'chip chip--success', text: texts.wheelWon })),
        item &&
          prize.tier === 'great' &&
          h('p', { class: 'wheel-for' }, !prize.won && verdictMark(asCompared(item).verdict, { tile: true }), h('span', { text: tidy(say(texts.wheelForPlace, { place: item.slotName.toLowerCase() })) })),
        // Whose words come first: how the prize is got, where it is not by a spin or not by horseshoes.
        prize.tier === 'shoes' && !takes && line(say(texts.shoesOnlyAbout, { need })),
        prize.onlyWon && !prize.won && line(texts.shoesNever),
        item
          ? itemEntry(item, `casino:${index}`, new Set(), { fold: false, team: state.character.team ?? [], power: prize.won ? null : () => call('GET', `/api/settlement/casino/power?prize=${index}&day=${wheel.day}`) })
          : goodsBody(prize),
      ),
      takes &&
        h(
          'div',
          { class: 'sheet-actions' },
          h('button', { type: 'button', class: 'button button--system', text: say(texts.shoesButton, { need }), onClick: (event) => take(event, index, wheel.day) }),
          h('button', { type: 'button', class: 'button button--world', text: texts.shoesBack, onClick: closeSheet }),
        ),
    );
  }

  // --- The Wheel, the free spin and the horseshoes ---

  const disc = h(
    'div',
    { class: 'wheel-stand', 'aria-hidden': 'true' },
    h('img', { class: 'wheel-disc', src: salonArt(casino.show.wheel.art), alt: '', draggable: 'false' }),
    h('img', { class: 'wheel-pointer', src: salonArt(casino.show.wheel.pointer), alt: '', draggable: 'false' }),
  );
  const shoesRow = Array.from({ length: need }, (_, index) =>
    h('span', { class: `wheel-shoe${index < shoes ? ' is-lit' : ''}${result?.shoe && index === Math.min(shoes, need) - 1 ? ' is-new' : ''}` }, iconArt('lucky-horseshoe', 32, 'star')),
  );
  const spare = Math.max(0, shoes - need);
  const counted = [say(texts.shoesHave, { have: Math.min(shoes, need), need }), spare > 0 && say(texts.shoesSpare, { more: spare })].filter(Boolean).join(' ');
  const shoesPart = h(
    'button',
    { type: 'button', class: `wheel-shoes${choosing ? ' wheel-shoes--whole' : ''}`, 'aria-label': `${texts.shoes}: ${counted}`, onClick: openShoes },
    h('span', { class: 'wheel-shoes-row', 'aria-hidden': 'true' }, shoesRow),
    h('span', { class: 'wheel-shoes-words' }, h('b', { text: tidy(counted) }), h('small', { text: tidy(choosing ? texts.shoesTake : say(texts.shoesFor, { need })) })),
  );
  const freePart =
    wheel.free && wheel.left > 0
      ? h('button', { type: 'button', class: 'button button--system', text: tidy(texts.wheelFree), disabled: blocked, onClick: (event) => spin(event, true, wheel.day) })
      : choosing
        ? h('p', { class: 'wheel-choose', text: tidy(texts.shoesChoose) })
        : h('p', { class: 'wheel-next', text: tidy(texts.wheelFreeNext) });

  // --- The stake ---

  // Each tier's chance by its tiles, which follow the stake under the finger.
  const chances = {};
  const caption = (tier) => {
    const many = prizes.filter((prize) => prize.tier === tier).length > 1;
    const of = wheel.tiers.find((one) => one.id === tier);
    return h('span', { class: `wheel-tier wheel-tier--${tier}` }, h('span', { text: many ? of.names : of.name }), ' ', (chances[tier] = h('span', { class: 'wheel-tier-chance' })));
  };

  function stakePart() {
    if (wheel.left === 0) return h('p', { class: 'muted wheel-none', text: texts.wheelEmpty });
    let at = Math.max(0, stakes.indexOf(stake));
    const words = h('b', {});
    const chance = h('small', {});
    const button = h('button', { type: 'button', class: 'button button--world wheel-spin', onClick: (event) => spin(event, false, wheel.day) }, words, chance);
    const slider = h('input', { type: 'range', class: 'duration-slider', min: 0, max: stakes.length - 1, step: 1, 'aria-label': t('Stawka w Kole Fortuny'), onInput: () => show(Number(slider.value)) });
    const step = (sign, label) => h('button', { type: 'button', class: 'button button--world duration-step', 'aria-label': label, text: sign < 0 ? '−' : '+', onClick: () => show(at + sign) });
    const steps = [step(-1, t('Mniejsza stawka')), step(1, t('Większa stawka'))];
    function show(next) {
      at = Math.min(stakes.length - 1, Math.max(0, next));
      const value = stakes[at];
      const odds = wheel.odds[at];
      const short = state.character.gold < value;
      slider.value = at;
      slider.style.setProperty('--fill', `${(at / Math.max(1, stakes.length - 1)) * 100}%`);
      slider.setAttribute('aria-valuetext', say(texts.wheelStake, { stake: value }));
      words.textContent = tidy(short ? t('Brakuje złota') : say(texts.wheelSpin, { stake: value }));
      chance.textContent = tidy(say(texts.wheelChance, { chance: percent(1 - odds.none) }));
      button.disabled = short || blocked;
      button.title = say(texts.wheelOdds, { ...Object.fromEntries(odds.tiers.map((tier) => [tier.id, percent(tier.chance)])), none: percent(odds.none) });
      steps[0].disabled = at === 0;
      steps[1].disabled = at === stakes.length - 1;
      for (const tier of odds.tiers) if (chances[tier.id]) chances[tier.id].textContent = `${percent(tier.chance)}%`;
      keep(value);
    }
    // After the pool is drawn, whose chances it sets.
    queueMicrotask(() => show(at));
    return h('div', { class: 'wheel-stake' }, stakes.length > 1 && h('div', { class: 'duration-row' }, steps[0], slider, steps[1]), button);
  }

  // --- The pool ---

  const of = (tier) => prizes.filter((prize) => prize.tier === tier);
  const spoken = (prize) => [prizeName(prize), prize.item && `${prize.item.rarityName}, ${prize.item.slotName}`].filter(Boolean).join(', ');
  const tile = (prize, look, ...words) => {
    const verdict = prize.item && !prize.won && asCompared(prize.item).verdict;
    const label = [spoken(prize), prize.tier === 'great' && texts.wheelFor, verdict === 'better' && t('lepiej'), prize.won && texts.wheelWon].filter(Boolean).join(', ');
    return h('button', { type: 'button', class: `wheel-prize wheel-prize--${look}${prize.won ? ' is-won' : ''}`, 'aria-label': label, onClick: () => openPrize(prize) }, framed(prize), words);
  };
  // Each word in a box of its own: it goes whole to the next line, and breaks between its
  // syllables only where it is longer than a line.
  const wordsOf = (name) => name.split(' ').flatMap((word) => [h('span', { class: 'wheel-word', text: syllabled(word, 8, 3) }), ' ']);
  const mid = (prize) => tile(prize, 'mid', h('span', { class: 'wheel-prize-name' }, wordsOf(prize.plain ?? prize.name)));
  const [great] = of('great');
  const good = of('good');
  const fair = of('fair');
  const only = of('shoes');
  const onlyCaption = only.length > 0 && h('span', { class: 'wheel-tier wheel-tier--shoes', text: texts.shoesOnly });
  const pool = h(
    'div',
    { class: 'wheel-pool' },
    h(
      'div',
      { class: 'wheel-row' },
      h('p', { class: 'wheel-day-title' }, h('b', { text: texts.wheelPool }), caption('great')),
      tile(
        great,
        'great',
        h(
          'span',
          { class: 'wheel-prize-words' },
          h('b', { class: 'wheel-prize-title', vars: { '--rarity': great.item.color }, text: great.name }),
          h('span', { class: 'wheel-prize-meta', text: tidy(`${great.item.slotName}, ${great.item.tier}`) }),
          h('span', { class: 'wheel-prize-for', text: tidy(texts.wheelFor) }),
        ),
      ),
    ),
    // The good and the fair ones in one row while four tiles hold them, else a row each, with what
    // only horseshoes buy at the end of the second.
    good.length + fair.length <= 4
      ? h('div', { class: 'wheel-row wheel-row--mid' }, caption('good'), caption('fair'), [...good, ...fair].map(mid))
      : [
          h('div', { class: 'wheel-row wheel-row--mid wheel-row--whole' }, caption('good'), good.map(mid)),
          h('div', { class: `wheel-row wheel-row--mid wheel-row--${only.length > 0 ? 'halves' : 'whole'}` }, caption('fair'), onlyCaption, [...fair, ...only].map(mid)),
        ],
    h('div', { class: 'wheel-row' }, caption('weak'), h('div', { class: 'wheel-weak' }, of('weak').map((prize) => tile(prize, 'weak')))),
  );

  const how = howButton({
    label: wheel.name,
    rules: texts.wheelHow,
    vars: { low: percent(wheel.none.low), high: percent(wheel.none.high), need, ...wheel.from },
  });
  return h(
    'section',
    { class: `card casino-game wheel-card${choosing ? ' wheel-card--choosing' : ''}`, 'data-guide': 'casino-wheel' },
    h(
      'div',
      { class: 'wheel-layout' },
      h(
        'div',
        { class: 'wheel-side' },
        h('div', { class: 'wheel-top' }, disc, h('div', { class: 'wheel-free' }, freePart, shoesPart)),
        stakePart(),
        wheel.left > 0 && blocked && h('p', { class: 'region-warning', text: texts.wheelBag }),
        result &&
          h(
            'div',
            { class: `casino-result${result.win ? ' casino-result--win' : ''}`, role: 'status' },
            h('p', { class: 'settlement-greeting', text: t('„{line}”', { line: result.words }) }),
            h('p', { class: 'casino-result-text', text: result.text }),
          ),
      ),
      h('div', { class: 'wheel-day' }, pool, how),
    ),
  );
}
