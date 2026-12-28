// The Prośby Gildii (src/server/guild-requests.js; DECISIONS.md, "Próby i
// Prośby Gildii"; the author: "346 A"): the card for the Gildia's page
// with the character's own request, its gifts with "Podziękuj" and
// "Wycofaj"; the others' open requests, each with what the character holds
// and "Daj"; and the "Dobroczyńcy tygodnia". "Poproś gildię" (askGuildButton)
// stands where pieces are missing: an order on the Tablica zleceń, the
// Kowadło, the Kuźnia and the Zaklinaczka, for a character in a guild; its
// sheet asks for the goods named there, or for one material of a rarity,
// or, from the card, for anything the character knows. The card and the
// sheet ask for the Prośby themselves and take their words from the answer
// (data/guilds.json, requests.texts), in the page's language; their own few
// words go through t() (i18n.js). mountGuildRequests(container) adds
// the card to the container and gives { unmount() }, which takes it away.
// The others' requests on it are seen: the dots a new one lights go out
// (chat-news.js, requestsSeen), and the list opens by itself for it.

import { herbSprite, mineralSprite, pantrySprite, potionSprite, scrollArt } from './art.js';
import { checkGuildTodo, onChatNews, requestNews, requestsSeen } from './chat-news.js';
import { materialIcon } from './craft-table.js';
import { fill, h, icon } from './dom.js';
import { dateTimeFormat, formatNumber, plural } from './format.js';
// [Tablica gildii]
import { openAskWindow } from './guild-ask-window.js';
// [/Tablica gildii]
import { t } from './i18n.js';
import { CLASS_ICONS } from './icons.js';
import { openProfile } from './profile.js';
import { call, state } from './state.js';
import { openThing, thingFacts } from './thing-card.js';
import { closeSheet, confirmAction, foldPart, howItWorks, openSheet, toast, withButton } from './ui.js';

const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ''));
export const KINDS = ['material', 'herb', 'potion', 'mineral', 'scroll', 'pantry'];
const rarityOf = (id) => state.content.rarities.find((rarity) => rarity.id === id);

// The picture of goods: a material's, a herb's, a potion's or a mineral's.
function goodsArt(goods, size = 24) {
  if (goods.kind === 'material') return materialIcon(goods, size);
  if (goods.kind === 'herb') return herbSprite(goods.key) ?? icon('leaf', { size });
  if (goods.kind === 'mineral') return mineralSprite(goods.key) ?? icon('ore', { size });
  // A scroll (1061).
  if (goods.kind === 'scroll') return scrollArt(goods.key, size);
  // The Spiżarnia's fish, crops and dishes.
  if (goods.kind === 'pantry') return pantrySprite(goods.key) ?? icon('fish', { size });
  return potionSprite(goods.key) ?? icon('flask', { size });
}

// Goods in one line: the picture and the name, in a material's or a
// mineral's rarity colour.
function goodsLine(goods, extra = null) {
  const rarity = rarityOf(goods.rarity);
  return h(
    'span',
    { class: 'guild-goods' },
    h('span', { class: 'guild-goods-art', 'aria-hidden': 'true' }, goodsArt(goods)),
    h('span', { class: 'item-name', vars: rarity ? { '--rarity': rarity.color } : {}, text: goods.name }),
    extra,
  );
}

// A material at a rarity, as the server names it: "Materiał rzadki", in
// English "Rare Material" (#295: the universal material's name in each
// rarity; materialView in the engine).
function materialAt(material, rarityId) {
  const name = material.names?.[rarityId] ?? material.name;
  return { kind: 'material', key: `${material.id}:${rarityId}`, name: name.charAt(0).toUpperCase() + name.slice(1), rarity: rarityId, materialId: material.id };
}

// How many pieces of the goods the character holds.
export function held(goods) {
  const character = state.character;
  if (goods.kind === 'herb') return character.herbs?.find((one) => one.id === goods.key)?.count ?? 0;
  if (goods.kind === 'potion') return character.potions?.find((one) => one.id === goods.key)?.count ?? 0;
  if (goods.kind === 'mineral') return character.minerals?.find((one) => one.id === goods.key)?.count ?? 0;
  if (goods.kind === 'scroll') return character.scrollGoods?.find((one) => one.id === goods.key)?.count ?? 0;
  if (goods.kind === 'pantry') return character.pantry?.find((one) => one.id === goods.key)?.count ?? 0;
  return character.crafting?.materials.find((one) => one.key === goods.key)?.count ?? 0;
}

// The goods to ask for: those named (`key`), or the material of a rarity
// (#295: one in each rarity); or all the goods the character knows
// (`known`, from the server).
function choices(known, { kind, key, name, rarity }) {
  if (key) return [known.find((goods) => goods.kind === kind && goods.key === key) ?? { kind, key, name, ...(kind === 'material' && materialFields(key)) }];
  if (!rarity) return known;
  return state.content.materials.map((material) => materialAt(material, rarity));
}

// The same in the order shown: a list of all the goods known by kind, a material or
// a mineral by its rarity, then by name.
export function askList(known, ask) {
  const list = choices(known, ask);
  if (ask.rarity || ask.key) return list;
  const order = (id) => state.content.rarities.findIndex((one) => one.id === id);
  const rarityOrdered = (kind) => kind === 'material' || kind === 'mineral';
  return [...list].sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || (rarityOrdered(a.kind) ? order(a.rarity) - order(b.rarity) : 0) || a.name.localeCompare(b.name, 'pl'));
}

// A material's fields from its stack key, for goods the server did not list.
function materialFields(key) {
  const at = key.lastIndexOf(':');
  const material = state.content.materials.find((one) => one.id === key.slice(0, at));
  return material ? materialAt(material, key.slice(at + 1)) : {};
}

// "Poproś gildię" where pieces are missing, for a character in a guild
// (null outside one): `kind` and `key` (with its `name`) of the goods, or a
// material's `rarity`; `missing` pieces, or
// `need` of one stack (then the count starts at what the picked stack
// lacks).
export function askGuildButton(ask) {
  if (!state.character?.guildTag) return null;
  return h(
    'button',
    {
      type: 'button',
      class: 'button button--world button--small guild-ask',
      onClick: () => openAskSheet(ask),
    },
    icon('banner', { size: 18 }),
    h('span', { text: state.content.guildAsk }),
  );
}

// The sheet of a request: the goods and how many, or why the character
// cannot ask now. `onAsked` gets the answer.
export function openAskSheet(ask = {}, onAsked = null) {
  // [Tablica gildii]
  if (state.content.guildNotice) return void openAskWindow(ask, onAsked);
  // [/Tablica gildii]
  const body = h('div', { class: 'guild-ask-sheet' }, h('p', { class: 'muted', text: t('Wczytywanie…') }));
  openSheet(h('h2', { class: 'sheet-title', text: state.content.guildAsk }), body);
  call('GET', '/api/guild/requests')
    .then((view) => {
      if (body.isConnected) fillAskSheet(body, view, ask, onAsked);
    })
    .catch((error) => {
      if (body.isConnected) fill(body, h('p', { class: 'muted', text: error.message }));
    });
}

function fillAskSheet(body, view, ask, onAsked) {
  const { texts, rules } = view;
  if (!view.guild) return fill(body, h('p', { class: 'sheet-text', text: texts.noGuild }));
  // Below the level to ask and give (830 A): only the words why.
  if (view.locked) return fill(body, h('p', { class: 'sheet-text', text: texts.level }));
  const toCard = () => h('a', { class: 'button button--world', href: '#/gildia/requests', onClick: closeSheet, text: texts.title });
  if (view.waiting) return fill(body, h('p', { class: 'sheet-text', text: texts.askWaiting }), view.mine && h('p', { class: 'guild-mine-goods' }, goodsLine(view.mine.goods, h('span', { class: 'muted', text: ` × ${formatNumber(view.mine.count)}` }))), toCard());
  if (view.nextAt) return fill(body, h('p', { class: 'sheet-text', text: filled(texts.waitNext, { at: dateTimeFormat.format(new Date(view.nextAt)) }) }), toCard());
  const mixed = !(ask.rarity || ask.key);
  const list = askList(view.known, ask);
  if (list.length === 0) return fill(body, h('p', { class: 'sheet-text', text: texts.noGoods }));
  let picked = list[0];
  // What the request starts at: what is missing, of the stack picked where
  // one stack must hold it all.
  const start = () => Math.max(1, Math.min(rules.most, ask.need !== undefined ? ask.need - held(picked) : (ask.missing ?? 1)));
  const count = h('input', { type: 'number', id: 'guild-ask-count', class: 'trade-number', min: '1', max: String(rules.most), step: '1', inputmode: 'numeric', value: String(start()) });
  const goods = h('div', { class: 'guild-ask-goods' });
  // What the goods picked give (thing-card.js).
  const facts = h('div');
  // The goods to pick as the game's own list (the author: "lista ta w
  // prośbach Gildii musi być interfejsem w grze"): each with its picture,
  // its name and how many the character holds; the picked one marked. A
  // list of all the goods known is sorted in tabs by kind (the author:
  // "segregowana lista, z zakładkami"), the materials by rarity;
  // a tab opened picks its first goods, so the one asked for is in sight.
  const kinds = mixed ? KINDS.filter((kind) => list.some((one) => one.kind === kind)) : [];
  let tab = picked.kind;
  const choice = (one) =>
    h(
      'button',
      {
        type: 'button',
        class: 'guild-ask-choice',
        'aria-pressed': String(one === picked),
        onClick: () => {
          picked = one;
          count.value = String(start());
          showGoods();
        },
      },
      goodsLine(one),
      h('span', { class: 'guild-ask-have', text: filled(texts.have, { have: formatNumber(held(one)) }) }),
    );
  const tabs = () =>
    kinds.length > 1 &&
    h(
      'div',
      { class: 'chat-tabs market-tabs guild-ask-tabs', role: 'tablist', 'aria-label': texts.goods },
      kinds.map((kind) =>
        h(
          'button',
          {
            type: 'button',
            class: 'chat-tab',
            role: 'tab',
            'aria-selected': String(tab === kind),
            onClick: () => {
              if (tab === kind) return;
              tab = kind;
              picked = list.find((one) => one.kind === kind);
              count.value = String(start());
              showGoods();
            },
          },
          h('span', { class: 'chat-tab-name', text: texts.kindGroups[kind] }),
        ),
      ),
    );
  const showGoods = () => {
    fill(facts, thingFacts(picked.kind, picked.key));
    if (list.length === 1) {
      fill(goods, h('p', { class: 'guild-ask-one' }, goodsLine(picked, h('span', { class: 'muted', text: ` · ${filled(texts.have, { have: formatNumber(held(picked)) })}` }))));
      return;
    }
    const some = mixed ? list.filter((one) => one.kind === tab) : list;
    fill(
      goods,
      tabs(),
      h('div', { class: 'guild-ask-picker', role: 'group', 'aria-label': mixed ? texts.kindGroups[tab] : texts.goods }, some.map(choice)),
    );
  };
  showGoods();
  const send = h('button', {
    type: 'button',
    class: 'button button--system',
    text: texts.send,
    onClick: (event) =>
      withButton(event.currentTarget, async () => {
        const number = Number(count.value);
        if (!Number.isInteger(number) || number < 1 || number > rules.most) throw new Error(`${texts.count}: 1–${rules.most}.`);
        const answer = await call('POST', '/api/guild/requests', { kind: picked.kind, key: picked.key, count: number });
        closeSheet();
        toast(answer.text);
        onAsked?.(answer);
      }),
  });
  fill(
    body,
    h('p', { class: 'sheet-text', text: texts.askLead }),
    h('p', { class: 'field-label', text: texts.goods }),
    goods,
    facts,
    h('div', { class: 'trade-field' }, h('label', { for: 'guild-ask-count', class: 'trade-field-label', text: `${texts.count} (1–${rules.most})` }), count),
    h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'button button--world', text: t('Anuluj'), onClick: closeSheet }), send),
  );
}

export function mountGuildRequests(container) {
  let view = null;
  let gone = false;
  // A request not seen before came with the card: its list is unfolded.
  let fresh = false;
  const card = h('section', { class: 'card guild-requests', 'aria-labelledby': 'guild-requests-title' }, h('p', { class: 'muted', text: t('Wczytywanie…') }));
  container.append(card);

  function show(next) {
    if (gone) return;
    view = next;
    if (view.guild && requestsSeen(view.asked)) fresh = true;
    render();
  }

  // An action answered with the Prośby anew, its words in a toast.
  async function act(path, body) {
    const answer = await call('POST', path, body);
    checkGuildTodo({ now: true });
    show(answer);
    if (answer.text) toast(answer.text);
  }

  const title = () => h('h2', { class: 'card-title', id: 'guild-requests-title', text: view.texts.title });
  const subtitle = (text) => h('h3', { class: 'guild-subtitle', text });
  const pieces = (count) => `${formatNumber(count)} ${plural(count, ...view.texts.pieceForms)}`;
  const who = (person) =>
    h(
      'span',
      { class: 'guild-who' },
      icon(CLASS_ICONS[person.classId] ?? 'person', { size: 16, className: 'chat-class' }),
      person.name
        ? h('button', { type: 'button', class: 'chat-name', text: person.name, 'aria-label': t('{name}: zobacz postać', { name: person.name }), onClick: (event) => withButton(event.currentTarget, () => openProfile(person.name)) })
        : h('span', { class: 'muted', text: '?' }),
    );

  // The character's own request: its goods, the gifts with "Podziękuj",
  // "Wycofaj" while it hangs; then when it may ask again, or "Poproś gildię";
  // below the level to ask and give (830 A), the words why instead.
  function minePart() {
    const { mine, texts } = view;
    const ask = h('button', {
      type: 'button',
      class: 'button button--system',
      text: texts.ask,
      onClick: () => openAskSheet({}, show),
    });
    return h(
      'div',
      // The narrator's line about the Prośby rings this part and the
      // others' (narrator.js).
      { class: 'guild-part guild-mine', 'data-guide': 'guild-requests' },
      subtitle(texts.mine),
      mine && [
        h('p', { class: 'guild-mine-goods' }, goodsLine(mine.goods, h('span', { class: 'muted', text: ` × ${formatNumber(mine.count)}` }))),
        h('p', { class: 'guild-mine-state', text: [filled(texts.given, { given: formatNumber(mine.given), count: formatNumber(mine.count) }), filled(texts.states[mine.state], { until: dateTimeFormat.format(new Date(mine.endsAt)) })].join('. ') }),
        mine.gifts.length === 0
          ? h('p', { class: 'muted', text: texts.noGifts })
          : h(
              'ul',
              { class: 'guild-ranking' },
              mine.gifts.map((gift) =>
                h(
                  'li',
                  { class: 'guild-row' },
                  who(gift),
                  h('span', { class: 'guild-row-value', text: pieces(gift.count) }),
                  gift.thanked
                    ? h('span', { class: 'chip guild-chip', text: texts.thanked })
                    : h('button', { type: 'button', class: 'button button--system button--small', text: texts.thank, onClick: (event) => withButton(event.currentTarget, () => act('/api/guild/requests/thank', { giftId: gift.id })) }),
                ),
              ),
            ),
        mine.state === 'open' &&
          h(
            'div',
            { class: 'guild-actions' },
            h('button', {
              type: 'button',
              class: 'button button--world button--small',
              text: texts.cancel,
              onClick: (event) =>
                withButton(event.currentTarget, async () => {
                  // One nobody gave anything to goes as if never made: a new
                  // one may be made at once.
                  const text = mine.given > 0 ? texts.cancelText : texts.cancelTextFree;
                  if (!(await confirmAction({ title: texts.cancelTitle, text, confirmLabel: texts.cancel }))) return;
                  await act('/api/guild/requests/cancel');
                }),
            }),
          ),
      ],
      view.locked
        ? h('p', { class: 'muted', text: texts.level })
        : !view.waiting && (view.nextAt ? h('p', { class: 'muted', text: filled(texts.waitNext, { at: dateTimeFormat.format(new Date(view.nextAt)) }) }) : ask),
    );
  }

  // Another member's request: who asks, for what, what is missing and what
  // this character holds, with "Daj" for as many as it may give.
  function requestRow(request) {
    const { texts } = view;
    // Up to what the Skrzynia Konta adds to what the character holds (#534);
    // the game asks before it takes anything from the chest.
    const most = Math.max(request.give, request.giveWithChest ?? 0);
    const field = most > 0 && h('input', { type: 'number', class: 'trade-number guild-give-count', min: '1', max: String(most), step: '1', inputmode: 'numeric', value: String(request.give > 0 ? request.give : most), 'aria-label': texts.giveCount });
    const give = async () => {
      const number = Number(field.value);
      if (!Number.isInteger(number) || number < 1 || number > most) throw new Error(`${texts.giveCount}: 1–${most}.`);
      const fromChest = number > request.have;
      if (fromChest && !(await confirmAction({ title: texts.chestTitle, text: filled(texts.chestText, { count: formatNumber(number - request.have) }), confirmLabel: texts.chestConfirm }))) return;
      return act('/api/guild/requests/give', { requestId: request.id, count: number, ...(fromChest && { fromChest: true }) });
    };
    return h(
      'li',
      { class: 'guild-request' },
      h(
        'div',
        { class: 'guild-request-head' },
        who(request),
        h('button', { type: 'button', class: 'guild-goods-open', 'aria-label': t('{name}: szczegóły', { name: request.goods.name }), onClick: () => openThing(request.goods, goodsArt(request.goods, 28)) }, goodsLine(request.goods)),
      ),
      h('p', {
        class: 'guild-request-state',
        text: [
          filled(texts.left, { left: formatNumber(request.left), count: formatNumber(request.count) }),
          filled(texts.have, { have: formatNumber(request.have) }),
          request.inChest > 0 && texts.inChest && filled(texts.inChest, { count: formatNumber(request.inChest) }),
        ]
          .filter(Boolean)
          .join(' · '),
      }),
      request.sameAccount
        ? h('p', { class: 'muted', text: texts.sameAccount })
        : field && h('div', { class: 'guild-give' }, field, h('button', { type: 'button', class: 'button button--system button--small', text: texts.give, onClick: (event) => withButton(event.currentTarget, give) })),
    );
  }

  // The members' requests, folded under their number once there are some.
  function othersPart() {
    const { requests, texts } = view;
    const others = requests.filter((request) => !request.own);
    if (others.length === 0) return h('div', { class: 'guild-part', 'data-guide': 'guild-requests' }, subtitle(texts.others), h('p', { class: 'muted', text: texts.empty }));
    return h(
      'div',
      { class: 'guild-part', 'data-guide': 'guild-requests' },
      foldPart(
        { key: 'guild-requests-others', title: texts.others, line: filled(texts.othersLine, { count: formatNumber(others.length) }), force: fresh },
        h('ul', { class: 'guild-requests-list' }, others.map(requestRow)),
      ),
    );
  }

  // The "Dobroczyńcy tygodnia": the pieces each gave since Monday and the
  // thanks they brought.
  function rankingPart() {
    const { ranking, texts } = view;
    if (ranking.length === 0) return h('div', { class: 'guild-part' }, subtitle(texts.rankingTitle), h('p', { class: 'muted', text: texts.ranking }), h('p', { class: 'muted', text: texts.rankingEmpty }));
    return h(
      'div',
      { class: 'guild-part' },
      foldPart(
        { key: 'guild-requests-ranking', title: texts.rankingTitle, line: filled(texts.rankingLine, { count: formatNumber(ranking.length) }), open: false },
        h('p', { class: 'muted', text: texts.ranking }),
        h(
            'ol',
            { class: 'guild-ranking' },
            ranking.map((one) =>
              h(
                'li',
                { class: `guild-row${one.own ? ' guild-row--own' : ''}` },
                h('span', { class: 'guild-row-name', text: one.name }),
                h('span', { class: 'guild-row-value', text: [pieces(one.pieces), one.thanks > 0 && `${formatNumber(one.thanks)} ${plural(one.thanks, ...texts.thankForms)}`].filter(Boolean).join(' · ') }),
              ),
            ),
          ),
      ),
    );
  }

  function render() {
    const { texts } = view;
    const how = howItWorks(texts.intro, texts.how);
    if (!view.guild) {
      fill(card, title(), h('p', { class: 'muted', text: texts.noGuild }), how);
      return;
    }
    fill(card, title(), how, minePart(), othersPart(), rankingPart());
  }

  // Its answer is left out when another one came onto the card meanwhile (an
  // action's, newer than this one may be).
  const load = () => {
    const shown = view;
    return call('GET', '/api/guild/requests').then((next) => view === shown && show(next));
  };
  load().catch((error) => {
    if (!gone) fill(card, h('p', { class: 'muted', text: error.message ?? t('Nie udało się wczytać Próśb Gildii.') }));
  });
  // A request made while the card is open comes onto it, so its dot does not
  // stay lit over the list; not while the player writes how many to give, as
  // the number would go.
  const writing = () => [...card.querySelectorAll('.guild-give-count')].some((field) => field === document.activeElement || field.value !== field.defaultValue);
  const stopNews = onChatNews(() => {
    if (view && requestNews() && !writing()) load().catch(() => {});
  });

  return {
    unmount() {
      gone = true;
      stopNews();
      card.remove();
    },
  };
}
