// The Skrzynia Gildii on the Gildia page (src/server/guild-chest.js;
// DECISIONS.md, "Skrzynia Gildii"; the author, 10.11.2026: „Wspólna
// skrzynia Gildii, w której można równocześnie zostawiać przedmioty bez
// przypisania do jakiegokolwiek gracza, zeby kazdy mogl wziąć lub z
// przypisaniem do konkretnego gracza w Gildii. Cel takiego rozwiązania to
// brak konieczności bycia online przez obydwu członków Gildii na raz.”):
// the card of the "Skrzynia" tab. On top, how many items lie in the chest
// and how many wait for this character; then the items, those for it
// first, each with its picture, name, who put it in, for whom and when,
// and "Weź" ("Zabierz" for one it put in itself), or the member it waits
// for; a tap on an item opens its card, which compares it with what the
// character and its companions wear (as on the Targowisko). Under them "Włóż z plecaka", the
// bag's items with "Włóż", which asks in a sheet for whom: "Dla wszystkich"
// or one of the guild's members; and "Ostatnie ruchy", the chest's log.
// Since 25.12.2026 the chest has the Plecak's pockets (the author: „Dodaj
// podziały w Skrzyni Gildii, tak by limit 50 miejsc obejmował tylko
// przedmioty, a cała reszta kategorii była możliwa do działania tak jak w
// Plecaku.”): the row of them on top, each with its picture and how much of it
// lies in the chest, then what is in the chosen one: the items as above, or
// the goods as the bag's tiles, a stack of each, and the character's own of
// that pocket to put in. A tap on a tile asks how many.
// Below the Wymiana's level (the server's `locked`) a line says from which
// level, and "Włóż" and "Weź" only say it again (as the Wymiana w Gildii);
// "Zabierz" of its own items still works.
// The words come with the answer (data/guilds.json, chest.texts), in the
// page's language; the card's own few go through t() (i18n.js).
// mountGuildChest(container) adds the card to the container and gives
// { unmount() }, which takes it away.

import { amountPick } from './amount-pick.js';
import { herbSprite, materialSprite, mineralSprite, pantrySprite, potionSprite } from './art.js';
import { checkGuildTodo } from './chat-news.js';
import { materialIcon, materialTitle } from './craft-table.js';
import { fill, h, icon } from './dom.js';
import { dateTimeFormat, formatNumber, formatPocket } from './format.js';
import { rewardGoodArt } from './goods.js';
import { t } from './i18n.js';
import { CLASS_ICONS } from './icons.js';
import { powerBox, simpleMode } from './power.js';
import { call, onCharacterChange, state } from './state.js';
import { thingFacts } from './thing-card.js';
import { closeSheet, foldPart, framedName, howItWorks, openSheet, toast, withButton } from './ui.js';
import { bareCompare, bareOf, bareTitle, compareTable, itemDetails, itemOrder, itemSheet, itemSummary, levelLocked, sortButtons, sortedTiles, sortPlace } from './screens/character.js';
import { companionCompare, wearersFrame } from './screens/market.js';

const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ''));
const when = (at) => dateTimeFormat.format(new Date(at));

// The order of the chest's items, "Sortuj:" as in the Plecak: the chest's
// own (those for the character first, then the newest), by the gear's slot,
// the rarest or the highest Tier first (25.12.2026; each row then names its
// Tier), those for the character first in each; and whether
// only the items the character's class can wear show ("Dla Twojej
// klasy"). Both kept on the device (#421; DECISIONS.md, "Skrzynia Gildii:
// sortowanie i filtr klasy").
const SORTS = [
  { id: 'order', label: 'Kolejność' },
  { id: 'slot', label: 'Rodzaj' },
  { id: 'rarity', label: 'Rzadkość' },
  { id: 'tier', label: 'Ranga' },
];
const TOOLS_KEY = 'insight-guild-chest-sort';
function keptTools() {
  try {
    const kept = JSON.parse(localStorage.getItem(TOOLS_KEY) ?? '{}');
    return { sort: SORTS.some((one) => one.id === kept?.sort) ? kept.sort : 'order', classOnly: kept?.classOnly === true };
  } catch {
    return { sort: 'order', classOnly: false };
  }
}
function keepTools(tools) {
  try {
    localStorage.setItem(TOOLS_KEY, JSON.stringify(tools));
  } catch {
    // Kept while the page is open.
  }
}

// The chest's pockets, the Plecak's (screens/character.js), the scrolls with
// the parts, as both come from the Warsztat; the chosen one stays while the
// page is open.
const POCKETS = [
  { id: 'items', name: 'Przedmioty', art: () => h('img', { src: '/art/icons/space-backpack.png', alt: '', width: 32, height: 32, class: 'sprite sprite--item', draggable: 'false' }) },
  { id: 'materials', name: 'Materiały', kinds: ['material'], art: () => materialSprite('material:unique') },
  { id: 'parts', name: 'Części i zwoje', kinds: ['part', 'scroll'], art: () => materialIcon('scraps') },
  { id: 'herbs', name: 'Zioła', kinds: ['herb'], art: () => herbSprite('nettle') },
  { id: 'potions', name: 'Mikstury', kinds: ['potion'], art: () => potionSprite('healing') },
  { id: 'minerals', name: 'Minerały', kinds: ['mineral'], art: () => mineralSprite('quartz') },
  { id: 'pantry', name: 'Spiżarnia', kinds: ['pantry'], art: () => pantrySprite('roach') },
];
let pocket = 'items';

// The character's own goods of a kind, as the chest names them.
function ownGoods(kind) {
  const { crafting, scrollGoods, herbs, potions, minerals, pantry } = state.character;
  const kept = {
    material: () => (crafting?.materials ?? []).map((one) => ({ key: one.key, name: materialTitle(one), count: one.count, color: one.color })),
    part: () => crafting?.parts ?? [],
    scroll: () => scrollGoods ?? [],
    herb: () => herbs ?? [],
    potion: () => potions ?? [],
    mineral: () => minerals ?? [],
    pantry: () => pantry ?? [],
  };
  return kept[kind]()
    .filter((one) => one.count > 0)
    .map(({ id, key = id, name, count, color, group }) => ({ kind, key, name, count, color, group }));
}

const goodArt = ({ kind, key }, size = 24) => (kind === 'material' ? materialIcon(key, size) : rewardGoodArt({ kind, id: key }, size));

export function mountGuildChest(container) {
  let view = null;
  let gone = false;
  const tools = keptTools();
  const card = h('section', { class: 'card guild-stash', 'aria-labelledby': 'guild-stash-title' }, h('p', { class: 'muted', text: t('Wczytywanie…') }));
  container.append(card);

  function show(next) {
    if (gone) return;
    view = next;
    render();
  }

  // An action answered with the chest anew, its words in a toast; the
  // Gildia's dots follow at once.
  async function act(path, body) {
    const answer = await call('POST', path, body);
    checkGuildTodo({ now: true });
    show(answer);
    if (answer.text) toast(answer.text);
  }

  const title = () => h('h2', { class: 'card-title', id: 'guild-stash-title', text: view.texts.title });

  // Who put the item in, for whom and when, and whether this character
  // wears it (as in the Skrzynia Konta, screens/chest.js). Whether the Kowal
  // has raised it already, once for good (a player's remark, 12.11.2026:
  // „informacje czy było już ulepszane w kuźni”), its line above says, as
  // every list's does (itemSummary), and its card in full.
  function note(item) {
    const { texts } = view;
    const forWhom = item.forYou ? texts.forYou : item.forName ? filled(texts.forOne, { name: item.forName }) : texts.forAll;
    const wear = !item.usable
      ? t('nie dla tej klasy')
      : item.wornFrom && item.wornFrom > state.character.classLevel
        ? t('założysz od poziomu klasy {level}', { level: item.wornFrom })
        : levelLocked(item, state.character)
          ? t('założysz od {level}. poziomu postaci albo klasy', { level: item.wearLevel })
          : null;
    return [filled(texts.from, { name: item.from }), forWhom, when(item.putAt), wear].filter(Boolean).join(' · ');
  }

  // "Weź", "Zabierz" for an item this character put in itself, or the
  // member it waits for. A full bag shows over the list; the server says
  // so too.
  function takePart(item, { closing = false } = {}) {
    const { texts } = view;
    // Not this character's to take: the member it waits for, or for a
    // Nowicjusz (1062) an item for all, from the day its days end.
    if (!item.canTake) return h('p', { class: 'guild-stash-waits', text: item.forName === null && view.novice ? view.novice.take : filled(texts.waitsFor, { name: item.forName }) });
    return h('button', {
      type: 'button',
      class: 'button button--system button--small',
      text: item.own ? texts.takeBack : texts.take,
      onClick: (event) => {
        if (view.locked && !item.own) return toast(texts.level);
        return withButton(event.currentTarget, async () => {
          await act('/api/guild/chest/take', { id: item.id });
          if (closing) closeSheet();
        });
      },
    });
  }

  // A stack of goods: who put in how many, for whom, and how many of them to
  // take, the rest left where it lies (a player's words, 24.12.2026: „Przy
  // zabieraniu rzeczy powinna być możliwość zaznaczenia ilości jaką się chce
  // zabrać”); or why it is not this character's to take.
  function openStack(stack) {
    const { texts, novice, locked } = view;
    const back = stack.forId !== null && !stack.forYou;
    const from = stack.from.length === 1 ? stack.from[0].name : stack.from.map(({ name, count }) => `${name} (${formatNumber(count)})`).join(', ');
    const forWhom = stack.forYou ? texts.forYou : stack.forId === null ? texts.forAll : filled(texts.forOne, { name: stack.forName });
    const free = locked ? stack.own : stack.canTake;
    const go = h('button', { type: 'button', class: 'button button--system' });
    const amount =
      free > 0 &&
      amountPick(free, {
        label: t('Ile sztuk wziąć'),
        onChange: (count) => {
          go.textContent = back ? t('Zabierz {count} szt.', { count: formatNumber(count) }) : t('Weź {count} szt.', { count: formatNumber(count) });
        },
      });
    go.addEventListener('click', (event) =>
      withButton(event.currentTarget, async () => {
        await act('/api/guild/chest/take-goods', { kind: stack.kind, key: stack.key, count: amount.count(), forId: stack.forId });
        closeSheet();
      }),
    );
    openSheet(
      h('h2', { class: 'sheet-title chest-sheet-title' }, h('span', { class: 'potion-pick-art' }, goodArt(stack)), h('span', { text: stack.name })),
      h('p', { class: 'sheet-text guild-stash-sheet-note', text: [t('W skrzyni: {count} szt.', { count: formatNumber(stack.count) }), forWhom, filled(texts.from, { name: from })].join(' · ') }),
      thingFacts(stack.kind, stack.key),
      amount ? amount.parts : h('p', { class: 'sheet-text', text: locked ? texts.level : back ? filled(texts.waitsFor, { name: stack.forName }) : novice.take }),
      h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'button button--world', text: amount ? t('Anuluj') : t('Zamknij'), onClick: closeSheet }), amount && go),
    );
  }

  // An item's card from the chest: its properties and gem, who left it for
  // whom, the frame of who of the companions can wear it (2.12.2026, as on
  // the Targowisko's card, „Może założyć:” in the companions' colour), then
  // how it compares with what the character wears in its place and with
  // what each companion who can put it on wears there, as on the Targowisko
  // (market.js; a player's remark, 12.11.2026: „W oknie skrzyni gildii można
  // by również dać możliwość porównania eq swojego i swoich towarzyszy z
  // włożonymi w skrzynię gildii”), and the same "Weź". The scrapper's price
  // stays off: it is not the bag's.
  // In the simplified mode (1690 A) its Moc for the character and for each
  // of those companions in place of the comparisons, which wait under
  // "Szczegóły" (powerBox, asked of the server as the card opens).
  function openItem(item) {
    const worn = state.character.equipment?.[item.slot] ?? null;
    const companions = (item.wearers ?? []).map((id) => (view.team ?? []).find((one) => one.id === id)).filter(Boolean);
    // "Bez ulepszeń" over them where one of the items has an upgrade, as on
    // the Targowisko (bareCompare).
    const beside = [item.usable && worn, ...companions.map((companion) => companion.wear.find((place) => place.slot === item.slot)?.item)].filter(Boolean);
    const compared = bareCompare(
      (off) => [
        item.usable &&
          (worn
            ? compareTable(bareOf(item, off), bareOf(worn, off), off ? { title: bareTitle(t('Porównanie z założonym')) } : {})
            : h('p', { class: 'muted', text: t('W miejscu „{slot}” postać nic teraz nie nosi.', { slot: item.slotName }) })),
        companions.map((companion) => companionCompare(companion, item, off)),
      ],
      beside.length > 0 && [item, ...beside].some((one) => one.upgrade > 0),
    );
    // Its numbers under "Szczegóły" too then, as on the bag's card
    // (simpleHead); kept in sight for an item no one of them can put on.
    const head = itemDetails({ ...item, price: undefined });
    const simple = simpleMode() && (item.usable || companions.length > 0);
    const properties = simple ? head.querySelector('.item-properties') : null;
    properties?.remove();
    const moc = simple ? powerBox(() => call('GET', `/api/guild/chest/power?id=${encodeURIComponent(item.id)}`), { team: view.team ?? [], details: [properties, compared] }) : null;
    openSheet(
      head,
      h('p', { class: 'sheet-text guild-stash-sheet-note', text: note(item) }),
      wearersFrame(view.team ?? [], item.wearers, item.wearFrom),
      moc ? moc.box : compared,
      h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'button button--world', text: t('Zamknij'), onClick: closeSheet }), takePart(item, { closing: true })),
    );
    moc?.start();
  }

  // What lies in the chest and waits for this character, and a full bag
  // while something waits to be taken.
  function headPart() {
    const { texts, capacity, count, waiting, items } = view;
    const character = state.character;
    const bagFull = pocket === 'items' && character.bagUsed >= character.bagCapacity && items.some((item) => item.canTake);
    return h(
      'div',
      { class: 'guild-stash-head' },
      h('span', { class: 'chest-art', 'aria-hidden': 'true' }, materialSprite('chest')),
      h(
        'div',
        { class: 'guild-stash-counts' },
        h('p', { class: 'guild-stash-count', text: filled(texts.inside, { count: formatNumber(count), capacity: formatNumber(capacity) }) }),
        waiting > 0 && h('p', { class: 'guild-stash-waiting', text: filled(texts.forMe, { count: formatNumber(waiting) }) }),
        bagFull && h('p', { class: 'muted', text: texts.bagFull }),
        view.locked && h('p', { class: 'muted', text: texts.level }),
        view.novice && h('p', { class: 'muted', text: view.novice.note }),
      ),
    );
  }

  // The row of pockets, as the Plecak's: each with its picture and how much
  // of it lies in the chest, the items out of its places, a dot where
  // something waits for this character; the chosen one named under them.
  function pocketsPart() {
    const { items, goods, count, capacity } = view;
    return [
      h(
        'div',
        { class: 'bag-pockets guild-stash-pockets', role: 'group', 'aria-label': t('Kieszenie Skrzyni Gildii') },
        POCKETS.map(({ id, name, kinds, art }) => {
          const inside = kinds ? goods.filter((stack) => kinds.includes(stack.kind)) : items;
          const amount = kinds ? inside.reduce((sum, stack) => sum + stack.count, 0) : count;
          return h(
            'button',
            {
              type: 'button',
              class: 'bag-pocket',
              'aria-pressed': String(pocket === id),
              'aria-label': `${t(name)}: ${formatNumber(amount)}`,
              onClick: () => {
                pocket = id;
                render();
              },
            },
            h('span', { class: 'bag-pocket-art', 'aria-hidden': 'true' }, art()),
            h('span', { class: 'bag-pocket-count' }, kinds ? formatPocket(amount) : [`${formatNumber(amount)}/`, h('wbr'), formatNumber(capacity)]),
            inside.some((one) => one.forYou) && h('span', { class: 'guild-stash-pocket-dot', role: 'img', 'aria-label': t('czeka na Ciebie') }),
          );
        }),
      ),
      h('p', { class: 'bag-pocket-caption', text: t(POCKETS.find(({ id }) => id === pocket).name) }),
    ];
  }

  // A good's tile, as in the bag: its picture, its rarity's frame and how
  // many.
  const tileOf = (good, onClick) =>
    h(
      'li',
      {},
      h(
        'button',
        {
          type: 'button',
          class: `slot slot--bag${good.kind === 'pantry' ? ' slot--pantry' : ''}`,
          vars: good.color ? { '--rarity': good.color } : undefined,
          title: good.name,
          'aria-label': t('{name}, {count} szt.', { name: good.name, count: formatNumber(good.count) }),
          onClick,
        },
        goodArt(good),
        h('span', { class: 'slot-level', text: formatNumber(good.count) }),
      ),
    );

  // Tiles under a title each, where there is more than one group of them:
  // the Spiżarnia's dishes apart from its ingredients, as in the bag.
  const tileGroups = (groups, onClick) => {
    const some = groups.filter(([, goods]) => goods.length > 0);
    return some.map(([title, goods]) => [some.length > 1 && h('h3', { class: 'bag-group-title', text: title }), h('ul', { class: 'bag-grid' }, goods.map((good) => tileOf(good, () => onClick(good))))]);
  };
  const dishesApart = (goods) => [
    [t('Potrawy'), goods.filter((good) => good.group === 'dish')],
    [t('Składniki'), goods.filter((good) => good.group !== 'dish')],
  ];

  // What of a pocket's goods lies in the chest: for this character first,
  // then for all, then what waits for each other member.
  function goodsPart(kinds) {
    const { texts, goods } = view;
    const stacks = goods.filter((stack) => kinds.includes(stack.kind));
    if (stacks.length === 0) return h('p', { class: 'muted', text: t('Ta kieszeń skrzyni jest pusta.') });
    const forAll = stacks.filter((stack) => stack.forId === null);
    const others = [...new Map(stacks.filter((stack) => stack.forId !== null && !stack.forYou).map((stack) => [stack.forId, stack.forName]))];
    const yours = stacks.filter((stack) => stack.forYou);
    const waiting = [
      [texts.forYou, yours],
      ...(kinds.includes('pantry') && yours.length + others.length === 0 ? dishesApart(forAll) : [[texts.forAll, forAll]]),
      ...others.map(([id, name]) => [filled(texts.forOne, { name }), stacks.filter((stack) => stack.forId === id)]),
    ];
    const shown = tileGroups(waiting, openStack);
    // One group alone needs its title too when it is not for all.
    return h('div', { class: 'guild-stash-goods' }, shown.length === 1 && forAll.length === 0 && h('h3', { class: 'bag-group-title', text: waiting.find(([, list]) => list.length > 0)[0] }), shown);
  }

  // The character's own goods of the pocket, to put in.
  function ownPart({ id, kinds }) {
    const { texts, locked } = view;
    const own = kinds.flatMap(ownGoods);
    const inside = view.goods.some((stack) => kinds.includes(stack.kind));
    return h(
      'div',
      { class: 'guild-part guild-stash-bag' },
      foldPart(
        { key: `guild-chest-${id}`, title: texts.bag, line: t('{count} rodz.', { count: formatNumber(own.length) }), open: !inside },
        own.length === 0
          ? h('p', { class: 'muted', text: t('Ta kieszeń plecaka jest pusta.') })
          : h('div', { class: 'guild-stash-goods' }, tileGroups(id === 'pantry' ? dishesApart(own) : [[null, own]], (good) => (locked ? toast(texts.level) : openPutSheet(null, good)))),
      ),
    );
  }

  // The chest's items in the order chosen, only those for the class with
  // "Dla Twojej klasy".
  function shownItems() {
    const listed = tools.classOnly ? view.items.filter((item) => item.usable) : view.items;
    if (tools.sort === 'order') return listed;
    const order = itemOrder(tools.sort);
    return [...listed].sort((a, b) => Number(b.forYou) - Number(a.forYou) || order(a, b));
  }

  // "Wszystko" and "Dla Twojej klasy" with their counts, as the Targowisko's
  // chips, and "Sortuj:" under them.
  function toolsPart() {
    const usable = view.items.filter((item) => item.usable).length;
    const set = (next) => {
      Object.assign(tools, next);
      keepTools(tools);
      render();
    };
    return h(
      'div',
      { class: 'guild-stash-tools' },
      h(
        'div',
        { class: 'market-filters', role: 'group', 'aria-label': t('Przedmioty w Skrzyni Gildii') },
        [
          [false, t('Wszystko'), view.items.length],
          [true, t('Dla Twojej klasy'), usable],
        ].map(([classOnly, name, count]) =>
          h(
            'button',
            { type: 'button', class: 'market-filter', 'aria-pressed': String(tools.classOnly === classOnly), onClick: () => tools.classOnly !== classOnly && set({ classOnly }) },
            name,
            ' ',
            h('span', { class: 'market-filter-count', text: formatNumber(count) }),
          ),
        ),
      ),
      sortButtons({
        orders: SORTS.map((one) => ({ id: one.id, label: t(one.label) })),
        chosen: tools.sort,
        label: t('Kolejność przedmiotów w Skrzyni Gildii'),
        onPick: (sort) => sort !== tools.sort && set({ sort }),
      }),
    );
  }

  function itemsPart() {
    const { texts } = view;
    if (view.items.length === 0) return h('p', { class: 'muted', text: texts.empty });
    const items = shownItems();
    const list =
      items.length === 0
        ? h('p', { class: 'muted', text: t('W skrzyni nie ma przedmiotów, które może nosić Twoja klasa.') })
        : h(
            'ul',
            { class: 'chest-list guild-stash-list' },
            items.map((item) =>
              h(
                'li',
                { class: `chest-row guild-stash-row${item.forYou ? ' guild-stash-row--yours' : ''}` },
                h('button', { type: 'button', class: 'chest-item chest-item--bag', onClick: () => openItem(item) }, itemSummary(item, { tier: tools.sort === 'tier' }), h('span', { class: 'chest-note', text: note(item) })),
                takePart(item),
              ),
            ),
          );
    return [view.items.length > 1 && toolsPart(), list];
  }

  // A good to put in, in one line: its picture, name and how many of it the
  // character has.
  function goodsSummary(good) {
    const { name } = POCKETS.find(({ kinds }) => kinds?.includes(good.kind));
    return h(
      'span',
      { class: 'item-summary-art market-goods' },
      h('span', { class: 'potion-pick-art' }, goodArt(good)),
      h('span', { class: 'item-summary' }, h('span', { class: 'item-name', text: `${good.name} ×${formatNumber(good.count)}` }), h('span', { class: 'item-meta', text: t(name) })),
    );
  }

  // The sheet of "Włóż": the item, and for whom it stays, "Dla wszystkich"
  // (picked first) or one of the guild's other members, each with its
  // class and level, in a box that scrolls in a big guild. A good (`good`)
  // asks how many pieces first.
  function openPutSheet(item, good = null) {
    const { texts, members } = view;
    let picked = null;
    const picker = h('div', { class: 'guild-ask-picker guild-stash-picker', role: 'group', 'aria-label': texts.putLead });
    const choice = (id, ...parts) =>
      h(
        'button',
        {
          type: 'button',
          class: 'guild-ask-choice',
          'aria-pressed': String(id === picked),
          onClick: () => {
            picked = id;
            draw();
          },
        },
        parts,
      );
    const draw = () =>
      fill(
        picker,
        choice(null, h('span', { class: 'guild-stash-choice', text: texts.forAll })),
        members.map((one) =>
          choice(
            one.id,
            h('span', { class: 'guild-stash-choice' }, icon(CLASS_ICONS[one.classId] ?? 'person', { size: 16, className: 'chat-class' }), framedName(h('span', { class: 'guild-stash-choice-name', text: one.name }), one.nameColor)),
            h('span', { class: 'guild-ask-have', text: t('poz. {level}', { level: formatNumber(one.level) }) }),
          ),
        ),
      );
    draw();
    const send = h('button', {
      type: 'button',
      class: 'button button--system',
      text: texts.put,
      onClick: (event) =>
        withButton(event.currentTarget, async () => {
          await act(good ? '/api/guild/chest/put-goods' : '/api/guild/chest/put', good ? { kind: good.kind, key: good.key, count: amount.count(), forId: picked } : { itemId: item.id, forId: picked });
          closeSheet();
        }),
    });
    // How many of the good.
    const amount = good && amountPick(good.count, { label: t('Ile sztuk włożyć') });
    openSheet(
      h('h2', { class: 'sheet-title', text: texts.putTitle }),
      h(
        'div',
        { class: 'guild-ask-sheet guild-stash-put' },
        good ? goodsSummary(good) : itemSummary(item),
        good && thingFacts(good.kind, good.key),
        amount && amount.parts,
        h('p', { class: 'field-label', text: texts.putLead }),
        picker,
        h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'button button--world', text: t('Anuluj'), onClick: closeSheet }), send),
      ),
    );
  }

  // The bag's items with "Włóż": shut while the chest is full, for an item
  // a gem is being set in (the server's `setting`) and for one bound to the
  // account (#418, #453). Unfolded at first while the chest is empty.
  function bagPart() {
    const { texts, capacity, count, setting } = view;
    const { bag } = state.character;
    const room = capacity - count;
    const busy = new Set(setting);
    const list = h('ul', { class: 'chest-list' });
    const row = (item) =>
      h(
        'li',
        { class: 'chest-row' },
        h(
          'button',
          { type: 'button', class: 'chest-item chest-item--bag', onClick: () => itemSheet(item, { equipped: false, chest: false }) },
          itemSummary(item),
          busy.has(item.id) && h('span', { class: 'chest-note', text: texts.setting }),
          item.bound && h('span', { class: 'chest-note', text: t('Przypisany do konta') }),
        ),
        h('button', {
          type: 'button',
          class: 'button button--world button--small',
          text: texts.put,
          disabled: room <= 0 || busy.has(item.id) || item.bound,
          onClick: () => (view.locked ? toast(texts.level) : openPutSheet(item)),
        }),
      );
    const sorter = sortPlace('items', bag.length, () => fill(list, sortedTiles('items', bag, row)));
    return h(
      'div',
      { class: 'guild-part guild-stash-bag' },
      foldPart(
        { key: 'guild-chest-bag', title: texts.bag, line: filled(texts.bagLine, { count: formatNumber(bag.length) }), open: count === 0 },
        room <= 0 && h('p', { class: 'muted', text: texts.full }),
        bag.length === 0
          ? h('p', { class: 'muted', text: texts.bagEmpty })
          : [sorter, list],
      ),
    );
  }

  // The last moves: each item's name in its rarity's colour, who put it in
  // (and for whom) or took it out, or the war chest of a war won
  // (guild-war.js), and when; folded under their number.
  function logPart() {
    const { log, texts } = view;
    if (log.length === 0) return h('div', { class: 'guild-part' }, h('h3', { class: 'guild-subtitle', text: texts.log }), h('p', { class: 'muted', text: texts.logEmpty }));
    const kinds = { put: (move) => (move.forName ? texts.logPutFor : texts.logPut), take: () => texts.logTake, war: () => texts.logWar };
    const line = (move) => filled((kinds[move.kind] ?? kinds.take)(move), { name: move.name, for: move.forName, at: when(move.at) });
    return h(
      'div',
      { class: 'guild-part' },
      foldPart(
        { key: 'guild-chest-log', title: texts.log, line: filled(texts.logLine, { count: formatNumber(log.length) }), open: false },
        h(
          'ol',
          { class: 'guild-stash-log' },
          log.map((move) =>
            h(
              'li',
              { class: 'guild-stash-move' },
              h('span', { class: 'guild-stash-move-item', vars: move.item.color ? { '--rarity': move.item.color } : undefined, text: move.item.name }),
              h('span', { class: 'guild-stash-move-who', text: line(move) }),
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
    const chosen = POCKETS.find(({ id }) => id === pocket);
    fill(card, title(), how, headPart(), pocketsPart(), chosen.kinds ? [goodsPart(chosen.kinds), ownPart(chosen)] : [itemsPart(), bagPart()], logPart());
  }

  // The character changed (its bag, as after a report): the card again.
  const unsubscribe = onCharacterChange((character, { stores }) => {
    if (view && !gone && !stores) render();
  });

  call('GET', '/api/guild/chest')
    .then(show)
    .catch((error) => {
      if (!gone) fill(card, h('p', { class: 'muted', text: error.message ?? t('Nie udało się wczytać Skrzyni Gildii.') }));
    });

  return {
    unmount() {
      gone = true;
      unsubscribe();
      card.remove();
    },
  };
}
