// "Poproś gildię" in the looks of the Tablica's notes (NOTICE_TILES), wherever
// pieces are missing: on the guild's Tablica anything the character knows, kind by
// kind in pockets as the Plecak's, each good its picture; by an order, the Kowadło,
// the Kuźnia or the Zaklinaczka the goods named there alone. Under them the one
// picked, with how many of it the character has and what it gives, how many to ask
// for, and "Poproś". The same choice and the same request as the sheet of before
// (guild-requests.js, openAskSheet), which opens this one where the switch is on.

import { herbSprite, materialSprite, mineralSprite, pantrySprite, potionSprite, scrollArt } from './art.js';
import { fill, h } from './dom.js';
import { dateTimeFormat, formatNumber } from './format.js';
import { goodsArt, rarityOf } from './guild-request-notes.js';
import { askList, held, KINDS } from './guild-requests.js';
import { t } from './i18n.js';
import { fact, framed, noteWindow, stepper } from './note-board.js';
import { sharp } from './sharp.js';
import { call, state } from './state.js';
import { thingFacts } from './thing-card.js';
import { closeSheet, toast, withButton } from './ui.js';

const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ''));

const POCKET_ART = {
  material: () => materialSprite('material:unique'),
  herb: () => herbSprite('nettle'),
  potion: () => potionSprite('healing'),
  mineral: () => mineralSprite('quartz'),
  scroll: () => scrollArt('ward-scroll', 32),
  pantry: () => pantrySprite('roach'),
};

/** `ask`: what is missing there (guild-requests.js, askGuildButton); `onAsked` gets the answer. */
export async function openAskWindow(ask = {}, onAsked = null) {
  const box = h('div', { class: 'notice-ask-box' }, h('p', { class: 'muted', text: t('Wczytywanie…') }));
  noteWindow({ look: 'list', title: state.content.guildAsk }, box);
  try {
    const view = await call('GET', '/api/guild/requests');
    if (box.isConnected) fillAsk(box, view, ask, onAsked);
  } catch (error) {
    if (box.isConnected) fill(box, fact(error.message));
  }
}

function fillAsk(box, view, ask, onAsked) {
  const { texts, rules } = view;
  // Why it cannot ask now, with the way to the Prośby.
  const toCard = () => h('a', { class: 'order-button', href: '#/gildia/requests', onClick: closeSheet, text: texts.title });
  if (!view.guild) return fill(box, fact(texts.noGuild));
  if (view.locked) return fill(box, fact(texts.level));
  if (view.waiting) return fill(box, fact(texts.askWaiting), toCard());
  if (view.nextAt) return fill(box, fact(filled(texts.waitNext, { at: dateTimeFormat.format(new Date(view.nextAt)) })), toCard());
  const list = askList(view.known, ask);
  if (list.length === 0) return fill(box, fact(texts.noGoods));
  const kinds = KINDS.filter((kind) => list.some((one) => one.kind === kind));
  let picked = list.find((one) => one.kind === kinds[0]);
  // What the request starts at: what is missing, of the stack picked where one stack
  // must hold it all.
  const start = () => Math.max(1, Math.min(rules.most, ask.need !== undefined ? ask.need - held(picked) : (ask.missing ?? 1)));
  let count = start();
  const pick = (one) => {
    picked = one;
    count = start();
    draw();
  };
  const send = async () => {
    const answer = await call('POST', '/api/guild/requests', { kind: picked.kind, key: picked.key, count });
    closeSheet();
    toast(answer.text);
    onAsked?.(answer);
  };
  function draw() {
    const shown = list.filter((one) => one.kind === picked.kind);
    fill(
      box,
      fact(texts.askLead),
      kinds.length > 1 &&
        h(
          'div',
          { class: 'bag-pockets notice-pockets', role: 'group', 'aria-label': texts.goods },
          kinds.map((kind) =>
            h(
              'button',
              { type: 'button', class: 'bag-pocket', 'aria-pressed': String(kind === picked.kind), onClick: () => kind !== picked.kind && pick(list.find((one) => one.kind === kind)) },
              h('span', { class: 'bag-pocket-art', 'aria-hidden': 'true' }, sharp(POCKET_ART[kind]())),
              h('span', { class: 'bag-pocket-count', text: texts.kindGroups[kind] }),
            ),
          ),
        ),
      kinds.length > 1 && h('p', { class: 'bag-pocket-caption', 'aria-hidden': 'true', text: texts.kindGroups[picked.kind] }),
      list.length > 1 &&
        h(
          'div',
          { class: 'notice-goods', role: 'group', 'aria-label': texts.kindGroups[picked.kind] },
          shown.map((one) => h('button', { type: 'button', class: 'notice-good', 'aria-pressed': String(one === picked), 'aria-label': one.name, title: one.name, onClick: () => pick(one) }, framed(goodsArt(one), { rarity: rarityOf(one) }), held(one) > 0 && h('small', { text: formatNumber(held(one)) }))),
        ),
      h('div', { class: 'notice-picked' }, framed(goodsArt(picked), { rarity: rarityOf(picked) }), h('div', { class: 'order-line' }, h('b', { class: 'order-name', text: picked.name }), h('span', { class: 'order-count', text: filled(texts.have, { have: formatNumber(held(picked)) }) }))),
      thingFacts(picked.kind, picked.key),
      h('div', { class: 'notice-foot' }, stepper({ most: rules.most, start: count, label: texts.count, onChange: (next) => (count = next) }), h('button', { type: 'button', class: 'order-button order-button--gold', text: texts.send, onClick: (event) => withButton(event.currentTarget, send) })),
    );
  }
  draw();
}
