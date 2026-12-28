// The Wymiana in the Gildia (src/server/guild-exchange.js; DECISIONS.md,
// "Wymiana zasobów w Gildii"; the author: "Dodatkowa funkcja w Gildii ->
// wymiana zasobów"): the card of the Gildia page's "Wymiana" tab with the
// character's own offers (the open ones with "Wycofaj", the last closed
// ones with how they ended) and "Wystaw ofertę", then the others' open
// offers, each "Daje X · Chce Y" with the resources' pictures and the
// poster's name, and "Wymień", or why it cannot be taken. The sheet of a new
// offer picks the resource given and the one wanted from the game's own
// buttons, each with its picture and the pieces held (as the list of
// "Poproś gildię" does, guild-requests.js), or gold for one side (the
// author: "Daj też mozliwość wymiany i wystawiania ofert w Gildii zasoby za
// złoto"), or one of the Spiżarnia's fish, crops and dishes, folded
// under "Ze Spiżarni" (those held to give, any to want), and takes the
// two counts; with the rules' sameCount the second
// one follows the first. Below the players' Wymiana's level (826 A) both
// "Wystaw ofertę" and "Wymień" only say so in a toast. The words come with
// the answer (data/guilds.json, exchange.texts), in the page's language;
// the card's own few go through t() (i18n.js).
// mountGuildExchange(container) adds the card to the container and gives
// { unmount() }, which takes it away.

import { goldArt, pantrySprite, resourceArt } from './art.js';
import { pinNotes } from './board-fx.js';
import { fill, h, icon } from './dom.js';
import { dateTimeFormat, formatNumber } from './format.js';
import { wayButton } from './guild-trial-notes.js';
import { roundFace } from './guild-trips.js';
import { t } from './i18n.js';
import { countLine, emptyPlace, fact, framed, noteCard, noteWindow } from './note-board.js';
import { openProfile } from './profile.js';
import { sharp } from './sharp.js';
import { call, state } from './state.js';
import { thingFacts } from './thing-card.js';
import { closeSheet, confirmAction, framedName, openSheet, toast, withButton } from './ui.js';

const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ''));
const resourceName = (id) => state.content.resources.find((resource) => resource.id === id)?.name ?? id;
// The Spiżarnia's fish, crops and dishes, as "pantry:<id>" (the author,
// 18.11.2026: „O wymianie miedzy graczami i w gildii nie zapomnij”).
const PANTRY = 'pantry:';
const isPantry = (id) => id.startsWith(PANTRY);
// A side's picture: the resource's, the gold coin, or the good's, its pixels even squares
// (sharp.js); and the same in a frame of the board.
const plainArt = (id) => sharp(id === 'gold' ? goldArt(32) : isPantry(id) ? (pantrySprite(id.slice(PANTRY.length)) ?? icon('fish', { size: 32 })) : resourceArt(id, 32));
const framedArt = (id) => framed(plainArt(id));
const PANTRY_GROUPS = ['fish', 'crop', 'dish'];
// "Kamień × 50", as the answers name a side of an offer, never broken
// before the count.
const sideText = (side) => `${side.name} × ${formatNumber(side.count)}`;

export function mountGuildExchange(container) {
  let view = null;
  let gone = false;
  const card = h('div', { class: 'stack notice-page guild-exchange' }, h('p', { class: 'muted', text: t('Wczytywanie…') }));
  container.append(card);

  function show(next) {
    if (gone) return;
    view = next;
    render();
  }

  // An action answered with the Wymiana anew, its words in a toast.
  async function act(path, body) {
    const answer = await call('POST', path, body);
    closeSheet();
    show(answer);
    if (answer.text) toast(answer.text);
  }

  // A name whose tap opens the character's profile.
  const nameButton = (person) =>
    framedName(
      h('button', { type: 'button', class: 'chat-name', text: person.name, 'aria-label': t('{name}: zobacz postać', { name: person.name }), onClick: (event) => withButton(event.currentTarget, () => openProfile(person.id)) }),
      person.nameColor,
    );

  // The window of a new offer: both sides stand over it as on a note of the board, each
  // with its count, and the one tapped last (in gold) takes what is picked from the
  // pockets under them: the resources with the gold, and the Spiżarnia's fish, crops and
  // dishes, those held to give and any to want.
  function openPostSheet() {
    const { texts, rules, resources } = view;
    const gold = rules.gold.id;
    const goods = rules.pantry ?? [];
    const goodById = Object.fromEntries(goods.map((good) => [good.id, good]));
    const held = (id) => (id === gold ? view.gold : isPantry(id) ? (view.pantry?.[goodById[id]?.key] ?? 0) : (resources[id] ?? 0));
    const nameOf = (id) => (id === gold ? rules.gold.name : isPantry(id) ? (goodById[id]?.name ?? id) : resourceName(id));
    const most = (id) => (id === gold ? rules.gold.most : rules.most);
    const range = (id) => `1–${formatNumber(most(id))}`;
    // The resource held most is given first, another one wanted.
    const give = rules.resources.reduce((best, id) => (held(id) > held(best) ? id : best));
    const picked = { give, want: rules.resources.find((id) => id !== give) };
    let side = 'give';
    let pocket = 'resource';
    const number = (id, label) => h('input', { type: 'number', id, class: 'trade-number', min: '1', step: '1', inputmode: 'numeric', 'aria-label': `${label}: ${texts.count}` });
    const counts = { give: number('guild-offer-give', texts.give), want: number('guild-offer-want', texts.want) };
    if (rules.sameCount) {
      counts.want.readOnly = true;
      counts.give.addEventListener('input', () => {
        counts.want.value = counts.give.value;
      });
    }
    const pockets = [
      { id: 'resource', name: t('Zasoby'), art: () => resourceArt('wood', 32) },
      ...PANTRY_GROUPS.map((group) => ({ id: group, name: texts.pantryGroups[group], art: () => pantrySprite(goods.find((good) => good.group === group)?.key) })),
    ];
    const listOf = (id) => (id === 'resource' ? [...rules.resources, gold] : goods.filter((good) => good.group === id && (side === 'want' || held(good.id) > 0)).map((good) => good.id));
    const sides = h('div', { class: 'exchange-new' });
    const store = h('div', { class: 'exchange-store' });
    const sideButton = (id, label) =>
      h(
        'button',
        {
          type: 'button',
          class: 'exchange-new-side',
          'aria-pressed': String(side === id),
          'aria-label': `${label}: ${nameOf(picked[id])}`,
          onClick: () => {
            side = id;
            pocket = goodById[picked[id]]?.group ?? 'resource';
            draw();
          },
        },
        h('small', { text: label }),
        h('span', { class: 'exchange-new-art' }, plainArt(picked[id])),
        h('b', { text: nameOf(picked[id]) }),
        h('span', { class: 'exchange-new-have', text: filled(texts.have, { have: formatNumber(held(picked[id])) }) }),
      );
    // The good wanted is another than the one given: never gold for gold.
    const pick = (id) => {
      const other = side === 'give' ? 'want' : 'give';
      if (picked[other] === id) picked[other] = picked[side];
      picked[side] = id;
      draw();
    };
    const tile = (id) =>
      h(
        'button',
        { type: 'button', class: 'exchange-good', 'aria-pressed': String(id === picked[side]), 'aria-label': `${nameOf(id)}. ${filled(texts.have, { have: formatNumber(held(id)) })}`, onClick: () => pick(id) },
        h('span', { class: 'exchange-good-art', 'aria-hidden': 'true' }, plainArt(id)),
        h('span', { class: 'exchange-good-name', 'aria-hidden': 'true', text: nameOf(id) }),
      );
    const draw = () => {
      for (const id of ['give', 'want']) {
        counts[id].max = String(most(picked[id]));
        counts[id].placeholder = range(picked[id]);
      }
      fill(sides, sideButton('give', texts.give), h('span', { class: 'exchange-new-arrow', 'aria-hidden': 'true' }, icon('swap', { size: 22 })), sideButton('want', texts.want), counts.give, counts.want);
      const list = listOf(pocket);
      fill(
        store,
        h(
          'div',
          { class: 'exchange-pockets', role: 'group', 'aria-label': side === 'give' ? texts.give : texts.want },
          pockets.map(({ id, name, art }) =>
            h(
              'button',
              {
                type: 'button',
                class: 'bag-pocket',
                'aria-pressed': String(id === pocket),
                onClick: () => {
                  pocket = id;
                  draw();
                },
              },
              h('span', { class: 'bag-pocket-art', 'aria-hidden': 'true' }, art()),
              h('span', { class: 'exchange-pocket-name', text: name }),
            ),
          ),
        ),
        list.length === 0 ? h('p', { class: 'muted', text: texts.pantryEmpty }) : h('div', { class: 'exchange-goods' }, list.map(tile)),
      );
    };
    draw();
    const send = h('button', {
      type: 'button',
      class: 'button button--system',
      text: texts.send,
      onClick: (event) =>
        withButton(event.currentTarget, async () => {
          const [given, wanted] = [counts.give, counts.want].map((field) => Number(field.value));
          for (const [count, id] of [
            [given, picked.give],
            [wanted, picked.want],
          ]) {
            if (!(Number.isInteger(count) && count >= 1 && count <= most(id))) throw new Error(`${nameOf(id)}: ${texts.count.toLowerCase()} ${range(id)}.`);
          }
          const answer = await call('POST', '/api/guild/exchange', { give: { resource: picked.give, count: given }, want: { resource: picked.want, count: wanted } });
          closeSheet();
          show(answer);
          toast(answer.text);
        }),
    });
    openSheet(
      h('h2', { class: 'sheet-title', text: texts.post }),
      h(
        'div',
        { class: 'guild-offer-sheet' },
        sides,
        store,
        h('p', { class: 'exchange-new-note', text: texts.postNote }),
        h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'button button--world', text: t('Anuluj'), onClick: closeSheet }), send),
      ),
    );
  }

  // Below the level to post and take (826 A), the words why in a toast, as
  // the players' Wymiana tells it (trade.js), before any sheet or question.
  const levelLocked = () => {
    if (view.locked) toast(view.texts.level);
    return view.locked;
  };

  // The two sides of an offer: what it gives, an arrow and what it wants, each a
  // framed picture with its count under it.
  function deal(offer, giveLabel, wantLabel) {
    const side = (label, one) => h('span', { class: 'exchange-side' }, h('small', { text: label }), framedArt(one.resource), h('b', { text: formatNumber(one.count) }));
    return h('div', { class: 'exchange-deal' }, side(giveLabel, offer.give), side(wantLabel, offer.want), h('span', { class: 'exchange-arrow', 'aria-hidden': 'true' }, icon('swap', { size: 18 })));
  }
  const stage = (offer) => h('span', { class: 'exchange-stage' }, framedArt(offer.give.resource), icon('swap', { size: 26 }), framedArt(offer.want.resource));
  // What a dish, a fish or a crop gives, as its own card tells it.
  const facts = (side) => isPantry(side.resource) && thingFacts('pantry', side.resource.slice(PANTRY.length));
  const stateText = (offer) =>
    offer.state === 'open' ? filled(view.texts.states.open, { until: dateTimeFormat.format(new Date(offer.endsAt)) }) : filled(view.texts.states[offer.state], { name: offer.taker?.name ?? '?' });
  const openOnes = () => view.mine.filter((offer) => offer.state === 'open');
  const closedOnes = () => view.mine.filter((offer) => offer.state !== 'open');

  // --- The character's own offers ---

  // "Wystaw ofertę", or why there is no room for another.
  const postPlace = () =>
    emptyPlace(
      'order-place--thin notice-ask',
      h('span', { class: 'exchange-post-art' }, sharp(resourceArt('wood', 32)), icon('swap', { size: 20 }), sharp(resourceArt('stone', 32))),
      h('p', { text: view.texts.lead }),
      h(
        'div',
        { class: 'order-do' },
        view.open < view.rules.offers
          ? h('button', { type: 'button', class: 'order-button order-button--gold guild-offer-post', text: view.texts.post, onClick: () => levelLocked() || openPostSheet() })
          : h('p', { class: 'notice-wait', text: view.texts.full }),
      ),
    );

  async function withdraw(offer) {
    const { texts } = view;
    if (!(await confirmAction({ title: texts.withdrawTitle, text: filled(texts.withdrawText, { give: sideText(offer.give) }), confirmLabel: texts.withdraw }))) return;
    await act('/api/guild/exchange/withdraw', { offerId: offer.id });
  }

  const ownNote = (offer) =>
    noteCard(
      {
        id: `own-${offer.id}`,
        look: 'notice-note exchange-note exchange-note--own',
        label: [view.texts.mine, `${view.texts.give}: ${sideText(offer.give)}`, `${view.texts.want}: ${sideText(offer.want)}`, stateText(offer)].join('. '),
        open: () => openOwn(offer),
      },
      [h('p', { class: 'order-label exchange-who', text: view.texts.own }), deal(offer, view.texts.give, view.texts.want), h('small', { class: 'exchange-until', text: stateText(offer) })],
      h('button', { type: 'button', class: 'order-button order-button--quiet', text: view.texts.withdraw, 'aria-label': `${view.texts.withdraw}: ${sideText(offer.give)}`, onClick: (event) => withButton(event.currentTarget, () => withdraw(offer)) }),
    );

  function openOwn(offer) {
    const { texts } = view;
    noteWindow(
      { look: 'day', stage: stage(offer), label: texts.own, title: `${texts.give}: ${sideText(offer.give)}` },
      fact(`${texts.want}: ${sideText(offer.want)}`),
      fact(stateText(offer)),
      h('button', { type: 'button', class: 'order-button order-button--quiet', text: texts.withdraw, onClick: (event) => withButton(event.currentTarget, () => withdraw(offer)) }),
    );
  }

  // --- The members' offers ---

  const heldLine = (offer) => countLine(filled(view.texts.have, { have: formatNumber(offer.have) }), offer.missing === 0);
  const offerNote = (offer) =>
    noteCard(
      {
        id: `offer-${offer.id}`,
        look: 'notice-note exchange-note',
        label: [offer.poster.name, `${view.texts.gives}: ${sideText(offer.give)}`, `${view.texts.wants}: ${sideText(offer.want)}`, filled(view.texts.have, { have: formatNumber(offer.have) })].join('. '),
        open: () => openOffer(offer),
      },
      [h('p', { class: 'exchange-who' }, roundFace(offer.poster.look ?? null, { free: 'person' }), h('span', { class: 'notice-asker', text: offer.poster.name })), deal(offer, view.texts.gives, view.texts.wants), heldLine(offer)],
      offer.canTake
        ? h('div', { class: 'order-do' }, h('button', { type: 'button', class: 'order-button', 'aria-haspopup': 'dialog', 'aria-label': `${view.texts.take}: ${offer.poster.name}`, text: view.texts.take, onClick: () => openOffer(offer) }))
        : h('button', { type: 'button', class: 'order-button order-button--short', text: view.texts.take, disabled: true }),
    );

  // An offer's window asks before it takes: what goes and what comes.
  function openOffer(offer) {
    const { texts } = view;
    const take = () => levelLocked() || act('/api/guild/exchange/take', { offerId: offer.id });
    noteWindow(
      { look: 'slot', stage: stage(offer), label: texts.title, title: nameButton(offer.poster) },
      fact(filled(texts.takeText, { give: sideText(offer.give), want: sideText(offer.want) })),
      offer.sameAccount ? fact(texts.sameAccount) : fact(offer.missing > 0 ? filled(texts.short, { have: formatNumber(offer.have), missing: formatNumber(offer.missing) }) : filled(texts.have, { have: formatNumber(offer.have) })),
      facts(offer.give),
      offer.canTake && h('button', { type: 'button', class: 'order-button', text: texts.take, onClick: (event) => withButton(event.currentTarget, take) }),
    );
  }

  // --- Under the board ---

  const openClosed = () =>
    noteWindow(
      { look: 'list', label: view.texts.title, title: view.texts.closed },
      h('ul', { class: 'notice-rows exchange-closed' }, closedOnes().map((offer) => h('li', {}, deal(offer, view.texts.give, view.texts.want), h('small', { text: stateText(offer) })))),
    );
  const openHow = () => noteWindow({ look: 'list', label: view.texts.title, title: t('Jak to działa?') }, h('p', { text: view.texts.intro }), view.texts.how.map((line) => h('p', { text: line })));

  function render() {
    const { texts } = view;
    if (!view.guild) {
      fill(card, h('p', { class: 'muted', text: texts.noGuild }));
      return;
    }
    const others = view.offers.filter((offer) => !offer.own).sort((a, b) => Number(b.canTake) - Number(a.canTake));
    const own = openOnes().map(ownNote);
    const notes = [postPlace(), ...own, ...others.map(offerNote)];
    // The narrator's line about the Wymiana rings the place of a new offer and the first
    // offer (narrator.js).
    for (const note of notes.slice(0, 2)) note.setAttribute('data-guide', 'guild-exchange');
    const planks = h('div', { class: 'orders-board notice-board' }, notes, others.length === 0 && emptyPlace('order-place--thin', h('p', { text: texts.empty })));
    pinNotes(planks);
    const closed = closedOnes().length;
    fill(card, planks, h('div', { class: 'notice-ways' }, closed > 0 && wayButton('hourglass', texts.closed, filled(texts.othersLine, { count: formatNumber(closed) }), openClosed), wayButton('help', t('Jak to działa?'), null, openHow)));
  }

  call('GET', '/api/guild/exchange')
    .then(show)
    .catch((error) => {
      if (!gone) fill(card, h('p', { class: 'muted', text: error.message ?? t('Nie udało się wczytać Wymiany.') }));
    });

  return {
    unmount() {
      gone = true;
      card.remove();
    },
  };
}
