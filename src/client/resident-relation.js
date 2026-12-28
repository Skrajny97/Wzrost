// The relation with a resident of the Osada on their card (a player asked where
// to see when Szczęsny's packs get cheaper; the author, 19.11.2026: „może
// dodam i ją [punktację] albo jakiś pasek progressu”): the standing and the
// points against the next standing's („180 / 250”), a thin bar to it, full at
// the top, and a line with the two best things that come next. A tap opens its
// window with all the standing gives now and all the next one adds
// (resident-relation.js in the engine).
//
// Every relation is one with a resident (the author, 25.12.2026: „wszystkie
// relacje będą opierały się na relacjach z mieszkańcami”). Four of them speak
// for a Bractwo (`resident` of the brotherhoods), so their windows name it, its
// perks stand among theirs, and the reward for a new standing waits on their
// cards with „Odbierz”, as a friend's present does.

import { orderSprite } from './art.js';
import { h, icon } from './dom.js';
import { formatNumber } from './format.js';
import { t } from './i18n.js';
import { rewardPicture } from './oak.js';
import { playSound } from './sound.js';
import { call } from './state.js';
import { openSheet, toast, withButton } from './ui.js';
import { risen, slide, slideFill, swell } from './ui-fx.js';
// [Bractwa]
import { worldOn } from './screens/brotherhoods.js';
// [/Bractwa]

const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (whole, name) => (Object.hasOwn(vars, name) ? String(vars[name]) : whole));

// The Bractwo a resident speaks for, or null. `osada` is the Osada as the
// server tells it.
function guildOf(residentId, osada) {
  // [Bractwa]
  // With the Bractwa module each has a standing and rewards of its own, on the
  // Teren Bractw.
  if (worldOn()) return null;
  // [/Bractwa]
  return osada.brotherhoods?.find((one) => one.resident === residentId) ?? null;
}

/** Whether the reward for a new standing waits with a resident. */
export const rewardWaits = (residentId, osada) => Boolean(guildOf(residentId, osada)?.reward);

/** The goods of a reward as small pictures, each with how many. */
export const rewardGoods = (goods) =>
  h(
    'ul',
    { class: 'standing-gifts-goods' },
    goods.map((good) => h('li', { title: good.name, 'aria-label': `${good.name}: ${formatNumber(good.count)}` }, h('span', { 'aria-hidden': 'true' }, rewardPicture(good)), h('b', { text: formatNumber(good.count) }))),
  );

const labelOf = ({ standing }) => t('Relacja: {standing}', { standing: standing.name });
const pointsOf = ({ relation: { points, next } }, words) => filled(next ? words.points : words.pointsTop, { points: formatNumber(points), next: formatNumber(next ?? 0) });

// The standing with the points, and under them the bar to the next one.
function standingBar(resident, words) {
  const { points, next } = resident.relation;
  const share = (of) => (next ? Math.min(1, of / next) : 1);
  const fill = h('span', { class: 'meter-fill', style: { width: `${share(points) * 100}%` } });
  const standing = h('span', { class: 'resident-relation-standing', text: labelOf(resident) });
  const number = h('span', { class: 'resident-relation-points', text: pointsOf(resident, words) });
  // Grown since the page showed it last (ui-fx.js): the bar slides on from
  // there, or from its start at a new standing, which is lit.
  let higher = false;
  slide(`standing:${resident.id}`, resident.standing.id, () => {
    higher = true;
    if (standing.isConnected) swell(standing);
  });
  slide(`relation:${resident.id}`, points, (before) => {
    if (points <= before) return;
    slideFill(fill, higher ? 0 : share(before), share(points));
    risen(number, `+${formatNumber(points - before)}`);
  });
  return [
    h('span', { class: 'resident-relation-head' }, standing, number),
    h('span', { class: 'meter resident-relation-meter' }, h('span', { class: 'meter-track' }, fill)),
  ];
}

/** The relation on the resident's card; a tap opens its window. */
export function relationBlock(resident, osada, { short = false } = {}) {
  const words = osada.residentRelation;
  const { line } = resident.relation;
  return h(
    'button',
    { type: 'button', class: 'resident-relation', 'aria-haspopup': 'dialog', 'aria-label': [labelOf(resident), pointsOf(resident, words), line].filter(Boolean).join('. '), onClick: () => openRelation(resident, osada) },
    h('span', { class: 'resident-relation-words' }, standingBar(resident, words), line && !short && h('span', { class: 'resident-relation-next', text: line })),
    icon('chevron', { size: 18 }),
  );
}

// What a standing gives, a line for each thing, written large as a line of
// its own is.
const givesList = (gives, sign) => h('ul', { class: 'relation-gives' }, gives.map((text) => h('li', {}, icon(sign, { size: 16 }), h('span', { text: `${text[0].toLocaleUpperCase()}${text.slice(1)}` }))));

export function openRelation(resident, osada) {
  const { now, then, grows } = resident.relation;
  const guild = guildOf(resident.id, osada);
  openSheet(
    h(
      'div',
      { class: 'relation-window' },
      h(
        'div',
        { class: 'relation-who' },
        guild && orderSprite(`seal-${guild.id}`),
        h('div', {}, h('h2', { class: 'sheet-title', text: `${resident.name}, ${resident.title}` }), guild && h('p', { class: 'relation-guild', text: guild.name })),
      ),
      resident.story && h('p', { class: 'muted', text: resident.story }),
      h('div', { class: 'relation-bar' }, standingBar(resident, osada.residentRelation)),
      h(
        'div',
        { class: 'relation-parts' },
        now.length > 0 && h('section', {}, h('h3', { text: t('Masz teraz') }), givesList(now, 'check')),
        then &&
          h(
            'section',
            { class: 'relation-then' },
            h('h3', {}, t('Na stopniu {standing}', { standing: then.standing }), ' ', h('small', { text: t('od {points} pkt', { points: formatNumber(then.points) }) })),
            givesList(then.perks, 'plus'),
            guild?.nextReward && h('div', { class: 'relation-reward' }, h('p', { text: t('Nagroda za ten stopień:') }), rewardGoods(guild.nextReward)),
          ),
      ),
      grows && h('p', { class: 'muted', text: grows }),
    ),
  );
}

/** The reward for a new standing, waiting on the resident's card, or null. `apply` takes the server's answer. */
export function standingReward(resident, osada, apply) {
  const guild = guildOf(resident.id, osada);
  if (!guild?.reward) return null;
  const words = osada.brotherhoodsPanel;
  const { standings, goods } = guild.reward;
  const names = standings.length > 1 ? `${standings.slice(0, -1).join(', ')}${t(' i ')}${standings.at(-1)}` : standings[0];
  const claim = async () => {
    const answer = await call('POST', '/api/settlement/brotherhoods/reward', { brotherhood: guild.id });
    playSound('collect');
    toast(filled(words.claimed, { list: answer.reward.goods.map((good) => `${good.name} ×${formatNumber(good.count)}`).join(', ') }));
    apply(answer);
  };
  return h(
    'div',
    { class: 'settlement-gift-present' },
    h('p', { text: filled(standings.length > 1 ? words.rewards : words.reward, { standings: names }) }),
    rewardGoods(goods),
    h('button', { type: 'button', class: 'button button--world', text: words.claim, onClick: (event) => withButton(event.currentTarget, claim) }),
  );
}
