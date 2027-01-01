// The „Rozwój” of the Opiekun Grodu: what it has learnt and what it wears, each in a ring
// that fills up to the next level or rank. A tile of all of them on its page (guild-keeper.js)
// opens the window, where the one chosen says what it gives and what a training or the next
// rank takes from the member: nothing here comes for free (the author, 31.12.2026: „każda
// inwestycja powinna cos zabierac czlonkom na rzecz pozniejszych stalych bonusow”).

import { pantrySprite, resourceArt } from './art.js';
import { h } from './dom.js';
import { formatNumber, formatShort } from './format.js';
import { goodsArt } from './goods.js';
import { keeperMeter } from './guild-keeper.js';
import { hudMedal } from './keeper-hud.js';
import { openSheet, withButton } from './ui.js';

const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ''));

const ring = (one, level, small = false) =>
  h(
    'span',
    { class: `keeper-skill-ring${small ? ' keeper-skill-ring--small' : ''}`, vars: { '--part': `${Math.round(one.part * 100)}%` } },
    h('img', { class: 'keeper-skill-art', src: `/art/keeper/grow-${one.id}.png`, alt: '', width: 32, height: 32, decoding: 'async' }),
    h('span', { class: 'keeper-skill-level', text: String(level) }),
  );

const allOf = ({ skills, gear }) => [...skills.map((one) => ({ one, level: one.level })), ...gear.map((one) => ({ one, level: one.rank }))];

/** The tile on the Opiekun's page, with a ring for each skill and piece of gear. */
export const growthTile = ({ growth, texts }, open) =>
  h('button', { type: 'button', class: 'keeper-grow-tile', onClick: open }, h('span', { class: 'keeper-duel-title', text: texts.development }), h('span', { class: 'keeper-grow-rings' }, allOf(growth).map(({ one, level }) => ring(one, level, true))));

// The picture of what a price is paid with.
export const costArt = (cost, size) => (cost.kind === 'pantry' ? pantrySprite(cost.id) : goodsArt({ ...cost, key: cost.kind === 'material' ? `${cost.id}:${cost.rarity}` : cost.id }, size));

// What something takes from the member: gold and pieces of a good, each with its picture,
// red where the member has too few.
export const takesLine = (gold, cost, { gold: own }) =>
  h(
    'p',
    { class: 'keeper-skill-takes' },
    gold > 0 && h('span', { class: own < gold ? 'keeper-skill-lacks' : '' }, resourceArt('gold', 24), h('span', { text: formatNumber(gold) })),
    h('span', { class: cost.have < cost.count ? 'keeper-skill-lacks' : '' }, costArt(cost, 24), h('span', { text: cost.text })),
  );

/**
 * The window: `view` as the server tells it, `character` as the page has it, `picked` the one
 * shown first and `train(id)` a training of a skill, which answers with the view after it.
 */
export function openGrowth(view, character, { picked = null, pixels, train, give }) {
  const { growth, texts, keeper } = view;
  const all = allOf(growth);
  const buttons = all.map(({ one, level }, at) => h('button', { type: 'button', class: 'keeper-skill', 'aria-pressed': 'false', onClick: () => pick(at) }, ring(one, level), h('span', { class: 'keeper-skill-name', text: one.name })));
  const box = h('div', { class: 'keeper-skill-more' });
  const button = (text, onClick, disabled = false) => h('button', { type: 'button', class: 'button button--system button--small', text, disabled, onClick: (event) => withButton(event.currentTarget, onClick) });
  const words = (title, note) => h('div', { class: 'keeper-skill-words' }, h('p', { class: 'keeper-skill-title', text: title }), h('p', { class: 'keeper-skill-note', text: note }));
  function skillPart(one) {
    const lacks = character.gold < growth.gold || one.cost.have < one.cost.count;
    return [
      h('div', { class: 'keeper-skill-line' }, words(filled(texts.level, one), one.text), one.trainings && !growth.egg && button(texts.train, () => train(one.id), lacks || growth.left < 1)),
      one.trainings ? h('p', { class: 'keeper-skill-done', text: texts.trainTakes }) : h('p', { class: 'keeper-skill-done', text: texts.skillTop }),
      one.trainings && takesLine(growth.gold, one.cost, character),
      one.trainings && !growth.egg && h('p', { class: 'keeper-skill-done', text: texts.trainHelps }),
      one.trainings && h('p', { class: 'keeper-skill-done', text: growth.egg ? texts.skillEgg : `${filled(texts.skillNext, one)} ${growth.left > 0 ? filled(texts.trainLeft, { left: growth.left, of: growth.perDay }) : texts.trainNone}` }),
    ];
  }
  function gearPart(one) {
    const need = (name, { given, cost }) =>
      h(
        'li',
        {},
        h('span', { text: name }),
        h('span', { class: 'keeper-skill-count', text: filled(texts.collected, { given: formatShort(given), cost: formatShort(cost) }) }),
        keeperMeter((given / cost) * 100, 'keeper-meter--growth', name),
      );
    return [
      h('div', { class: 'keeper-skill-line' }, words(filled(texts.rank, one), one.text), one.next && button(texts.gearGive, () => give(one))),
      one.next ? h('ul', { class: 'keeper-skill-needs' }, need(texts.goldName, one.next.gold), need(one.resource.name, one.next.resource)) : h('p', { class: 'keeper-skill-done', text: texts.gearTop }),
    ];
  }
  function pick(at) {
    buttons.forEach((one, index) => one.setAttribute('aria-pressed', String(index === at)));
    const { one } = all[at];
    box.replaceChildren(...(at < growth.skills.length ? skillPart(one) : gearPart(one)).filter(Boolean));
  }
  const part = (name, from, to) => h('section', { class: 'keeper-skill-part' }, h('h3', { class: 'keeper-skill-heading', text: name }), h('div', { class: `keeper-skills keeper-skills--${to - from}` }, buttons.slice(from, to)));
  pick(Math.max(0, all.findIndex(({ one }) => one.id === picked)));
  openSheet(
    h('h2', { class: 'sheet-title', text: texts.development }),
    h(
      'div',
      { class: 'keeper-growth-sheet', vars: pixels },
      h('div', { class: 'keeper-growth-top' }, hudMedal(keeper), h('div', {}, h('p', { class: 'keeper-duel-title', text: keeper.name }), h('p', { class: 'keeper-growth-power' }, h('span', { text: `${texts.power} ` }), h('b', { text: `+${growth.percent}%` })), h('p', { class: 'keeper-skill-done', text: texts.powerHint }))),
      part(texts.skills, 0, growth.skills.length),
      part(texts.gear, growth.skills.length, all.length),
      box,
    ),
  );
}

/**
 * The window of what a member gives for the next rank of a piece of gear `one`: gold of its
 * own and the piece's resource, with what lies in the Skrzynia Konta, each up to what the rank
 * still takes. `send(amounts)` gives it; `back()` opens the growth again.
 */
export function openGive(view, one, { send }) {
  const { texts } = view;
  const field = (kind, name, { given, cost, have, inChest }) => {
    const held = have + inChest;
    const rest = Math.max(0, cost - given);
    const most = Math.min(rest, held);
    const id = `keeper-give-${kind}`;
    const input = h('input', { type: 'number', id, class: 'trade-number', min: '0', max: String(most), step: '1', inputmode: 'numeric', placeholder: '0', disabled: most === 0 });
    const part = (share) => {
      const amount = Math.floor(most * share);
      return h('button', { type: 'button', class: 'button button--world button--small', text: share === 1 ? (held >= rest ? texts.restAmount : texts.allAmount) : formatShort(amount), disabled: amount === 0, onClick: () => { input.value = String(amount); } });
    };
    return {
      kind,
      value: () => (input.value.trim() === '' ? 0 : Number(input.value)),
      element: h(
        'div',
        { class: 'keeper-give-field' },
        h('div', { class: 'keeper-give-head' }, h('label', { for: id }, resourceArt(kind === 'gold' ? 'gold' : one.resource.id, 20), h('span', { text: name })), h('span', { class: 'keeper-skill-count', text: filled(texts.collected, { given: formatNumber(given), cost: formatNumber(cost) }) })),
        keeperMeter((given / cost) * 100, 'keeper-meter--growth', name),
        rest > 0 && h('div', { class: 'keeper-give-line' }, input, h('span', { class: 'keeper-skill-done', text: filled(texts.haveAmount, { count: formatNumber(held) }) })),
        rest > 0 && h('div', { class: 'keeper-give-quick' }, part(0.25), part(0.5), part(1)),
      ),
    };
  };
  const fields = [field('gold', texts.goldName, one.next.gold), field('resource', one.resource.name, one.next.resource)];
  openSheet(
    h('h2', { class: 'sheet-title', text: filled(texts.gearTitle, { name: one.name, rank: one.rank + 1 }) }),
    h('p', { class: 'sheet-text', text: filled(texts.gearText, one) }),
    h('p', { class: 'sheet-text', text: one.helps }),
    h('div', { class: 'keeper-give' }, fields.map(({ element }) => element)),
    h('button', { type: 'button', class: 'button button--system', text: texts.gearGive, onClick: (event) => withButton(event.currentTarget, () => send(Object.fromEntries(fields.map(({ kind, value }) => [kind, value()])))) }),
  );
}
