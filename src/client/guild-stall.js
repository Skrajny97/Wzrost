// The Kram tab of the Gildia's page (1202 A; the server's guild-stall.js;
// DECISIONS.md, "Znaki Gildii i Kram"): the character's Znaki Gildii, a Znak
// for each point of Sława it brings its guild, and the Kram's goods as tiles
// with their prices (#429), each opening under a tap with what it is, its
// limit this week (or once) and its purchase or what keeps it from the
// purchase now. The item opens a sheet of the slots, each with what the
// character wears there, and buys for the one chosen. Outside a guild, the
// Znaki and the words that the Kram is for members. The words come with
// the answer (data/guilds.json, stall), in the page's language.

import { cosmeticArt, guildMarkArt, scrollArt } from './art.js';
import { crestFrame } from './crest.js';
import { fill, h, icon } from './dom.js';
import { formatNumber } from './format.js';
import { howButton } from './how.js';
import { t } from './i18n.js';
import { SLOT_ICONS } from './icons.js';
import { nameInFrame } from './name-color.js';
import { call, state } from './state.js';
import { closeSheet, openSheet, toast, withButton } from './ui.js';
import { shopTiles } from './shop-tiles.js';

const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (whole, name) => (Object.hasOwn(vars, name) ? String(vars[name]) : whole));

// "50 Znaków" in the page's forms of the noun.
function marksText(count, [one, few, many]) {
  const last = count % 10;
  const tens = count % 100;
  const form = count === 1 ? one : last >= 2 && last <= 4 && (tens < 12 || tens > 14) ? few : many;
  return `${formatNumber(count)} ${form}`;
}

// A good's picture: the pack of cards, the scroll, a chest, the title's
// trophy and the frame itself, with the guild's own crest (crest.js).
function goodArt(good) {
  if (good.id === 'pack') return h('img', { class: 'stall-art-image', src: '/art/cards/pack.png', alt: '', width: 30, height: 40 });
  if (good.id === 'ward-scroll') return scrollArt('ward-scroll', 32);
  if (good.id === 'frame') {
    const art = cosmeticArt('frame-guild-banner');
    return art ? crestFrame(h('img', { class: 'stall-art-image', alt: '', width: 30, height: 40 }), art, state.character?.guildCrest) : icon('star', { size: 28 });
  }
  return icon(good.id === 'item' ? 'coffer' : 'trophy', { size: 28 });
}

export function mountGuildStall(container) {
  let view = null;
  let gone = false;
  const holder = h('div', { class: 'friends guild-stall' }, h('p', { class: 'muted', text: t('Wczytywanie…') }));
  container.append(holder);

  // A purchase: the good (for an item, the slot) with the Znaki the page
  // shows, answered with the Kram anew and its words in a toast.
  async function buy(good, slot = null) {
    const answer = await call('POST', '/api/guild/stall/buy', { good: good.id, ...(slot && { slot }), seen: view.marks.version });
    view = answer.stall;
    toast(answer.bought.text);
    render();
  }

  // The item's slots in a sheet: each with what the character wears there,
  // one picked, then the purchase for the price.
  function chooseSlot(good) {
    const { texts } = view;
    let picked = null;
    const confirm = h('button', { type: 'button', class: 'button button--system stall-slot-buy', disabled: true, text: filled(texts.buy, { price: good.priceText }) });
    const options = view.slots.map((slot) =>
      h(
        'button',
        {
          type: 'button',
          class: 'stall-slot',
          'aria-pressed': 'false',
          dataset: { slot: slot.id },
          onClick: () => {
            picked = slot.id;
            for (const one of options) one.setAttribute('aria-pressed', String(one.dataset.slot === picked));
            confirm.disabled = false;
          },
        },
        icon(SLOT_ICONS[slot.id] ?? 'unknown', { size: 22, className: 'stall-slot-icon' }),
        h(
          'span',
          { class: 'stall-slot-text' },
          h('strong', { text: slot.name }),
          slot.worn
            ? h('span', { class: 'stall-slot-worn', style: slot.worn.color ? { color: slot.worn.color } : null, text: filled(texts.worn, { item: slot.worn.name }) })
            : h('span', { class: 'stall-slot-worn muted', text: texts.empty }),
        ),
      ),
    );
    confirm.addEventListener('click', () =>
      withButton(confirm, async () => {
        if (!picked) return;
        await buy(good, picked);
        closeSheet();
      }),
    );
    openSheet(h('h2', { class: 'sheet-title', text: texts.slotTitle }), h('p', { class: 'muted', text: texts.slotLead }), h('div', { class: 'stall-slots' }, options), confirm);
  }

  // A good's line under its name: its limit this week, "once", or owned.
  function limitLine(good) {
    const { texts } = view;
    if (good.owned) return h('span', { class: 'stall-limit stall-limit--owned' }, icon('check', { size: 14 }), texts.owned);
    if (good.weekly === null) return h('span', { class: 'stall-limit', text: texts.once });
    return h('span', { class: 'stall-limit', text: filled(texts.weekly, { bought: formatNumber(good.bought), limit: formatNumber(good.weekly) }) });
  }

  // Why a good cannot be bought now, under its button.
  function reasonLine(good) {
    const { texts } = view;
    if (!good.block || good.block === 'owned' || good.block === 'no_guild') return null;
    const text =
      good.block === 'limit'
        ? texts.limitReached
        : good.block === 'too_few_marks'
          ? filled(texts.tooFew, { missing: marksText(good.missing, texts.markForms) })
          : good.block === 'bag_full'
            ? texts.bagFull
            : null;
    return text && h('p', { class: 'stall-reason', text });
  }

  // A good open under the tiles (#429, as the Lada złomiarza's): its
  // picture, name, price and limit, what it is, and its purchase, or why it
  // cannot be bought now.
  function goodPanel(good) {
    const { texts } = view;
    const button =
      view.member &&
      !good.owned &&
      !good.block &&
      h(
        'button',
        {
          type: 'button',
          class: 'button button--system stall-buy',
          'data-shop-go': 'stall',
          onClick: (event) => (good.id === 'item' ? chooseSlot(good) : withButton(event.currentTarget, () => buy(good))),
        },
        guildMarkArt(16),
        h('span', { text: filled(texts.buy, { price: formatNumber(good.price) }) }),
      );
    return h(
      'div',
      { class: 'shop-pick', 'data-shop-panel': 'stall' },
      h(
        'div',
        { class: 'item-head' },
        h('span', { class: 'item-art stall-art' }, goodArt(good)),
        h(
          'div',
          {},
          h('h3', { class: 'item-title', text: good.name }),
          h('p', { class: 'item-meta shop-meta' }, h('span', { class: 'stall-price' }, guildMarkArt(14), h('span', { text: good.priceText })), limitLine(good)),
        ),
      ),
      h('p', { class: 'sheet-text', text: good.description }),
      good.id === 'frame' && nameInFrame(state.content.cosmetics?.items.find((item) => item.id === 'frame-guild-banner')),
      good.block ? reasonLine(good) : button,
    );
  }

  // The goods as tiles, each its picture and its price by a Znak.
  const goodTiles = () =>
    shopTiles('stall', view.goods, {
      key: (good) => good.id,
      art: goodArt,
      price: (good) => [guildMarkArt(12), formatNumber(good.price)],
      out: (good) => good.owned || good.block === 'limit',
      label: (good) => [good.name, good.priceText, good.owned && view.texts.owned].filter(Boolean).join(', '),
      panel: goodPanel,
    });

  function render() {
    if (gone || !view) return;
    const { texts } = view;
    fill(
      holder,
      h(
        'section',
        { class: 'card stall-card', 'aria-labelledby': 'stall-title' },
        h('h2', { class: 'card-title', id: 'stall-title' }, icon('shop', { size: 22 }), texts.title),
        h('p', { class: 'muted', text: texts.lead }),
        h(
          'div',
          { class: 'stall-balance' },
          h('span', { class: 'stall-balance-art' }, guildMarkArt(32)),
          h('span', { class: 'stall-balance-text' }, h('span', { class: 'stall-balance-label', text: texts.balance }), h('strong', { class: 'stall-balance-count', text: formatNumber(view.marks.left) })),
        ),
        h('p', { class: view.member ? 'muted' : 'stall-outside', text: view.member ? texts.growing : texts.outside }),
        goodTiles(),
        howButton({ label: texts.title, rules: texts.how }),
      ),
    );
  }

  call('GET', '/api/guild/stall')
    .then((answer) => {
      view = answer.stall;
      render();
    })
    .catch((error) => {
      if (!gone) fill(holder, h('section', { class: 'card' }, h('p', { class: 'muted', text: error.message ?? t('Nie udało się wczytać Kramu.') })));
    });

  return {
    unmount() {
      gone = true;
    },
  };
}
