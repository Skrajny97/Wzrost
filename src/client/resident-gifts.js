// Gifts for the Osada's residents and presents from friends (818.1 and
// 818.2; src/server/resident-gifts.js): on a resident's place, under their
// greeting, "Podaruj" opens a sheet with what they like among the
// character's goods and the Skrzynia Konta's together (a player, 28.12.2026),
// each with the relation it gives and, once the oak is
// awake, how much of an acorn that is (oak.js), or with the gold of the gift
// for those who like gold; once a narrator's day, greyed with the
// reason when today's gift is given or there is nothing to give. The
// character's own go first, and where it has none „Weź i podaruj” says that
// the piece comes from the chest. A friend's
// present of the week waits above it, gold-edged, with "Odbierz". All the
// words come from the data (gifts.texts in data/settlement.json).

import { goldArt } from './art.js';
import { chestUse, haveText } from './chest-goods.js';
import { h } from './dom.js';
import { formatNumber } from './format.js';
import { t } from './i18n.js';
import { acornChip } from './oak.js';
import { call, state } from './state.js';
import { closeSheet, openSheet, toast, withButton } from './ui.js';
import { flyAway } from './ui-fx.js';
import { stackArt } from './screens/market.js';

const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ''));

// A gift or a present in words: gold as gold, Punkty Czasu by their name,
// goods by theirs, with the count when more than one.
function giftLabel(gift, words) {
  if (gift.kind === 'gold') return filled(words.goldAmount, { gold: formatNumber(gift.count) });
  const name = gift.kind === 'time-points' ? words.timePoints : gift.name;
  return gift.count > 1 ? `${name} ×${formatNumber(gift.count)}` : name;
}

// Today's gift to the resident (a piece's `key`, none for gold): the sheet
// closes, the place redraws and a toast says what went and the relation.
const giveButton = (resident, key, words, apply, { text = words.give, className = 'button button--world button--small', art = () => goldArt(28) } = {}) =>
  h('button', {
    type: 'button',
    class: className,
    text,
    onClick: (event) =>
      withButton(event.currentTarget, async () => {
        const answer = await call('POST', '/api/settlement/residents/gift', { resident: resident.id, ...(key && { key }) });
        closeSheet();
        apply(answer);
        const fromChest = answer.fromChest && chestUse([{ name: answer.given.name, count: 1, have: 1, chest: 1 }]);
        toast([filled(words.done, { gift: giftLabel(answer.given, words), relation: answer.given.relation }), fromChest].filter(Boolean).join(' '));
        // It flies to the resident (ui-fx.js).
        flyAway(art(), document.querySelector('.settlement-resident-bust'));
      }),
  });

// What the resident likes, in words: „mikstury, ryby, plony i potrawy”.
const likesOf = (gift, words) => (gift.kinds ?? [gift.kind]).map((kind) => words.kinds[kind]).join(', ');

// What the resident likes among the character's goods and the Skrzynia Konta's
// (`chest`: the server's giftChest, by the kinds they like) as one, the commonest
// first, each with how many of it lie in the chest.
function goodsTogether(gift, chest) {
  const goods = new Map(gift.goods.map((good) => [good.key, good]));
  for (const good of (gift.kinds ?? [gift.kind]).flatMap((kind) => chest[kind] ?? [])) goods.set(good.key, { ...good, count: (goods.get(good.key)?.count ?? 0) + good.count, chest: good.count });
  return [...goods.values()].sort((a, b) => a.step - b.step || a.name.localeCompare(b.name, 'pl'));
}

// Those goods, a row for each stack with its picture, how many there are and the
// relation one gives.
function goodsSheet(resident, words, apply, goods) {
  const { gift } = resident;
  openSheet(
    h('h2', { class: 'sheet-title', text: words.title }),
    h('p', { class: 'sheet-text', text: `${filled(words.likes, { name: resident.name, likes: likesOf(gift, words) })} ${filled(words.rule, { relation: gift.relation })}` }),
    h(
      'ul',
      { class: 'settlement-goods' },
      goods.map((good) =>
        h(
          'li',
          { class: 'settlement-good' },
          h('p', { class: 'settlement-good-name' }, h('span', { class: 'potion-pick-art' }, stackArt(good)), h('strong', { text: `${good.name} × ${haveText(good.count, good.chest)}` })),
          h('p', { class: 'muted settlement-gift-worth' }, filled(words.relation, { relation: good.relation }), acornChip(good.acorn)),
          giveButton(resident, good.key, words, apply, { art: () => stackArt(good, 28), ...(good.chest === good.count && { text: t('Weź i podaruj') }) }),
        ),
      ),
    ),
  );
}

// The gift of gold: how much and the relation it gives.
function goldSheet(resident, words, apply) {
  const { gift } = resident;
  openSheet(
    h('h2', { class: 'sheet-title', text: words.title }),
    h('p', { class: 'sheet-text settlement-gift-worth' }, `${filled(words.likesGold, { name: resident.name })} ${filled(words.gold, { gold: formatNumber(gift.gold), relation: gift.relation })}`, acornChip(gift.acorn)),
    h(
      'div',
      { class: 'sheet-actions' },
      h('button', { type: 'button', class: 'button button--world', text: t('Anuluj'), onClick: closeSheet }),
      giveButton(resident, null, words, apply, { text: filled(words.giveGold, { gold: formatNumber(gift.gold) }), className: 'button button--system' }),
    ),
  );
}

// The gifts' part of a resident's card (screens/settlement.js): the
// friend's present with "Odbierz", "Podaruj", and under it what they like
// or why there is no gift now. `words` are the data's gifts.texts, `apply`
// takes the server's answer, `chest` is what the residents like of the
// Skrzynia Konta (goodsTogether).
export function residentGifts(resident, words, apply, chest = {}, { beside = null, short: brief = false } = {}) {
  const { gift, present } = resident;
  if (!gift || !words) return null;
  const gold = gift.kind === 'gold';
  const goods = gold ? [] : goodsTogether(gift, chest);
  const short = gold ? state.character.gold < gift.gold : goods.length === 0;
  const likes = gold ? filled(words.likesGold, { name: resident.name }) : filled(words.likes, { name: resident.name, likes: likesOf(gift, words) });
  const reason = gift.given ? words.given : short ? `${likes} ${gold ? words.noGold : words.nothing}` : likes;
  return h(
    'div',
    { class: 'settlement-gift' },
    present &&
      h(
        'div',
        { class: 'settlement-gift-present' },
        h('p', { text: filled(words.present, { name: resident.name, gift: giftLabel(present, words) }) }),
        h('button', {
          type: 'button',
          class: 'button button--world',
          text: words.claim,
          onClick: (event) =>
            withButton(event.currentTarget, async () => {
              const answer = await call('POST', '/api/settlement/residents/present', { resident: resident.id });
              apply(answer);
              toast(filled(words.claimed, { gift: giftLabel(answer.present, words) }));
            }),
        }),
      ),
    h(
      'div',
      { class: 'settlement-gift-row' },
      h('button', {
        type: 'button',
        class: 'button button--world',
        text: words.give,
        disabled: gift.given || short,
        onClick: () => (gold ? goldSheet : goodsSheet)(resident, words, apply, goods),
      }),
      beside,
    ),
    // On the short card what they like waits in the gift's window, and only why there is no
    // gift now stays in sight.
    (!brief || gift.given || short) && h('p', { class: 'muted', text: reason }),
  );
}
