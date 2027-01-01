// The Skrzynia Gildii on the Gildia page (src/server/guild-chest.js;
// DECISIONS.md, "Skrzynia Gildii"; the author, 10.11.2026: „Wspólna
// skrzynia Gildii, w której można równocześnie zostawiać przedmioty bez
// przypisania do jakiegokolwiek gracza, zeby kazdy mogl wziąć lub z
// przypisaniem do konkretnego gracza w Gildii. Cel takiego rozwiązania to
// brak konieczności bycia online przez obydwu członków Gildii na raz.”):
// the Plac Wymiany's "Skrzynia". Since 28.12.2026 in the look of the Skrzynia
// Konta (3783–3785; screens/chest.js, with the panes of chest-panes.js): the
// Plecak's pockets (the author, 25.12.2026: „Dodaj podziały w Skrzyni Gildii,
// tak by limit 50 miejsc obejmował tylko przedmioty, a cała reszta kategorii
// była możliwa do działania tak jak w Plecaku.”), each with how much of it lies
// in the chest and a dot where something waits for this character; under them
// two panes in the bag's tiles, what lies in the chest, by whom it is for (for
// this character first, then for all, then for each other member), and the
// character's own. A tap on a tile opens the thing's own card: an item's of the
// chest compares it with what the character and its companions wear (as on the
// Targowisko) and has "Weź" ("Zabierz" for one it put in itself), or says whom
// it waits for; one of the bag's is its card from the Plecak with "Włóż do
// Skrzyni Gildii", which asks for whom: "Dla wszystkich" or one of the guild's
// members; a good's asks how many. "Weź zaznaczone" and "Włóż zaznaczone" mark
// many at once (marking.js). Under the panes "Ostatnie ruchy", the chest's log,
// and "Jak to działa?", each in a window (note-board.js).
// Below the Wymiana's level (the server's `locked`) a line says from which
// level, and "Włóż" and "Weź" only say it again (as the Wymiana w Gildii);
// "Zabierz" of its own items still works.
// The words come with the answer (data/guilds.json, chest.texts), in the
// page's language; the card's own few go through t() (i18n.js).
// mountGuildChest(container) adds the chest to the container and gives
// { unmount() }, which takes it away.

import { amountPick } from './amount-pick.js';
import { checkGuildTodo } from './chat-news.js';
import { chestItemTile, chestPane, chestSortRow, packArt, pieces, sortGoods } from './chest-panes.js';
import { materialTitle } from './craft-table.js';
import { fill, h, icon } from './dom.js';
import { countOf, dateTimeFormat, formatNumber, formatPocket } from './format.js';
import { t } from './i18n.js';
import { CLASS_ICONS } from './icons.js';
import { markBar, markOf, markRoom, nameList, showMarked } from './marking.js';
import { noteWindow, wayButton } from './note-board.js';
import { dishesApart, goodArt, goodTile, pocketRow, POCKET_ART, tileGroups } from './pockets.js';
import { powerBox, simpleMode } from './power.js';
import { call, onCharacterChange, state } from './state.js';
import { thingFacts } from './thing-card.js';
import { closeSheet, framedName, howItWorks, openSheet, toast, withButton } from './ui.js';
import { anyImproved, bagItemTile, bareCompare, bareOf, bareTitle, compareTable, itemDetails, itemSheet, itemSummary, itemTitle, levelLocked, sortedTiles } from './screens/character.js';
import { companionCompare, wearersFrame } from './screens/market.js';

const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ''));
const when = (at) => dateTimeFormat.format(new Date(at));

// Whether only the items the character's class can wear show ("Dla Twojej
// klasy"), kept on the device (#421; DECISIONS.md, "Skrzynia Gildii: sortowanie
// i filtr klasy"); their order is the Plecak's own "Sortuj:", for both panes.
const CLASS_KEY = 'insight-guild-chest-sort';
function keptClassOnly() {
  try {
    return JSON.parse(localStorage.getItem(CLASS_KEY) ?? '{}')?.classOnly === true;
  } catch {
    return false;
  }
}
function keepClassOnly(classOnly) {
  try {
    localStorage.setItem(CLASS_KEY, JSON.stringify({ classOnly }));
  } catch {
    // Kept while the page is open.
  }
}

// The chest's pockets, the Plecak's (screens/character.js), the scrolls with
// the parts, as both come from the Warsztat; the chosen one stays while the
// page is open.
const POCKETS = [
  { id: 'items', name: 'Przedmioty', art: packArt },
  { id: 'materials', name: 'Materiały', kinds: ['material'], art: POCKET_ART.material },
  { id: 'parts', name: 'Części i zwoje', kinds: ['part', 'scroll'], art: POCKET_ART.part },
  { id: 'herbs', name: 'Zioła', kinds: ['herb'], art: POCKET_ART.herb },
  { id: 'potions', name: 'Mikstury', kinds: ['potion'], art: POCKET_ART.potion },
  { id: 'minerals', name: 'Minerały', kinds: ['mineral'], art: POCKET_ART.mineral },
  { id: 'pantry', name: 'Spiżarnia', kinds: ['pantry'], art: POCKET_ART.pantry },
];
let pocket = 'items';

// The character's own goods of a kind, as the chest names them (the Skrzynia
// Konta too, screens/chest.js).
export function ownGoods(kind) {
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

export function mountGuildChest(container) {
  let view = null;
  let gone = false;
  let classOnly = keptClassOnly();
  // "Weź zaznaczone" or, `put`, "Włóż zaznaczone": the marks (an item's id, a
  // good's kind and key, and in the chest whom it is for), null outside it; and
  // the bar's sum, redrawn on each mark.
  let marking = null;
  let updateBar = () => {};
  const root = h('div', { class: 'guild-stash' }, h('p', { class: 'muted', text: t('Wczytywanie…') }));
  container.append(root);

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

  // Who put the item in, for whom and when, and whether this character
  // wears it (as in the Skrzynia Konta, screens/chest.js): on its card, and for
  // a reader on its tile. Whether the Kowal has raised it already, once for
  // good (a player's remark, 12.11.2026: „informacje czy było już ulepszane w
  // kuźni”), the card says by itself (itemDetails).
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
    // "Bez ulepszeń i kamieni" over them where something was put into one of
    // the items, as on the Targowisko (bareCompare).
    const beside = [item.usable && worn, ...companions.map((companion) => companion.wear.find((place) => place.slot === item.slot)?.item)].filter(Boolean);
    const simple = simpleMode() && (item.usable || companions.length > 0);
    const compared = bareCompare(
      (off) => [
        item.usable &&
          (worn
            ? compareTable(bareOf(item, off), bareOf(worn, off), off ? { title: bareTitle(t('Porównanie z założonym')) } : {})
            : h('p', { class: 'muted', text: t('W miejscu „{slot}” postać nic teraz nie nosi.', { slot: item.slotName }) })),
        companions.map((companion) => companionCompare(companion, item, off)),
      ],
      beside.length > 0 && anyImproved(item, ...beside),
      { follows: simple },
    );
    // Its numbers under "Szczegóły" too then, as on the bag's card
    // (simpleHead); kept in sight for an item no one of them can put on.
    const head = itemDetails({ ...item, price: undefined });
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

  const chosenPocket = () => POCKETS.find(({ id }) => id === pocket);

  // The row of pockets, as the Plecak's: each with its picture and how much
  // of it lies in the chest, the items out of its places, a dot where
  // something waits for this character; the chosen one named under them.
  function pocketsPart() {
    const { items, goods, count, capacity } = view;
    return pocketRow({
      pockets: POCKETS.map(({ id, name, kinds, art }) => {
        const inside = kinds ? goods.filter((stack) => kinds.includes(stack.kind)) : items;
        const amount = kinds ? pieces(inside) : count;
        return {
          id,
          name: t(name),
          art,
          words: formatNumber(amount),
          count: kinds ? formatPocket(amount) : [`${formatNumber(amount)}/`, h('wbr'), formatNumber(capacity)],
          mark: inside.some((one) => one.forYou) && h('span', { class: 'guild-stash-pocket-dot', role: 'img', 'aria-label': t('czeka na Ciebie') }),
        };
      }),
      chosen: pocket,
      label: t('Kieszenie Skrzyni Gildii'),
      look: 'guild-stash-pockets',
      onPick: (id) => {
        pocket = id;
        marking = null;
        render();
      },
    });
  }

  // --- The two panes ------------------------------------------------------

  // What a pane shows of the pocket: what lies in the chest (of the items only
  // those for the class with "Dla Twojej klasy"), or the character's own.
  function thingsOf({ kinds }, put) {
    if (put) return kinds ? kinds.flatMap(ownGoods) : state.character.bag;
    return kinds ? view.goods.filter((stack) => kinds.includes(stack.kind)) : classOnly ? view.items.filter((item) => item.usable) : view.items;
  }

  // Whom what lies in the chest is for: this character, all, or other members.
  const forOther = (one) => !one.forYou && typeof one.forName === 'string';
  const byWhom = (things) =>
    [
      [view.texts.forYou, things.filter((one) => one.forYou)],
      [view.texts.forAll, things.filter((one) => !one.forYou && !forOther(one))],
      [t('Dla innych'), things.filter(forOther)],
    ].filter(([, list]) => list.length > 0);

  // How many pieces of a stack this character may take: below the level only
  // those it put in itself.
  const freeOf = (stack) => (view.locked ? stack.own : stack.canTake);

  // Why an item of the bag stays out: a gem is being set in it (the server's
  // `setting`), or it is bound to the account (#418, #453).
  const whyNot = (item) => (view.setting.includes(item.id) ? view.texts.setting : item.bound ? t('Przypisany do konta') : null);
  const fullOfItems = () => view.count >= view.capacity;

  // What of a pane one may move, each with its key, its name for the bar, and
  // how the request that moves many names it (`mark`); all of a stack at once.
  function movable(chosen, put) {
    const things = thingsOf(chosen, put);
    if (put) {
      if (view.locked || (!chosen.kinds && fullOfItems())) return [];
      return chosen.kinds
        ? things.map(({ kind, key, name, count }) => ({ key: `${kind}:${key}`, name: `${name} ×${formatNumber(count)}`, mark: { kind, key } }))
        : things.filter((item) => !whyNot(item)).map((item) => ({ key: item.id, name: itemTitle(item), mark: item.id }));
    }
    return chosen.kinds
      ? things.filter((stack) => freeOf(stack) > 0).map((stack) => ({ key: stackKey(stack), name: `${stack.name} ×${formatNumber(freeOf(stack))}`, mark: { kind: stack.kind, key: stack.key, forId: stack.forId } }))
      : things.filter((item) => item.canTake && (!view.locked || item.own)).map((item) => ({ key: item.id, name: itemTitle(item), mark: item.id }));
  }
  const stackKey = (stack) => `${stack.kind}:${stack.key}:${stack.forId ?? ''}`;

  // A tile's mark of the pane being marked (marking.js).
  const marked = (key) => markOf(marking.marked, key, () => updateBar());

  // The tiles of a pane; while they are being marked, only those one may move.
  function tilesOf(chosen, put) {
    const free = marking && new Set(movable(chosen, put).map(({ key }) => key));
    const keyOf = !chosen.kinds ? (one) => one.id : put ? (one) => `${one.kind}:${one.key}` : stackKey;
    const things = thingsOf(chosen, put).filter((one) => !free || free.has(keyOf(one)));
    if (chosen.kinds) {
      const open = put ? (good) => (view.locked ? toast(view.texts.level) : openPutSheet([], good)) : openStack;
      const tile = (one) => {
        if (!marking) return named(one, goodTile(one, () => open(one)));
        const { pick, onClick } = marked(keyOf(one));
        return named(one, goodTile(put ? one : { ...one, count: freeOf(one) }, onClick, { pick }));
      };
      const groups = put || !things.some((one) => one.forId !== null) ? (chosen.id === 'pantry' ? dishesApart(sortGoods(things)) : [[null, sortGoods(things)]]) : byWhom(sortGoods(things));
      return titled(groups, tileGroups(groups, open, tile));
    }
    const tap = (item) => (marking ? marked(item.id) : { onClick: () => (put ? openOwn(item) : openItem(item)) });
    const tile = (item) => named(item, h('li', {}, put ? ownTile(item, tap(item)) : chestItemTile(item, note(item), tap(item))));
    const grid = (items) => h('ul', { class: 'bag-grid' }, sortedTiles('items', items, tile));
    if (put) return grid(things);
    const groups = byWhom(things);
    return titled(groups, groups.length === 1 ? grid(things) : groups.map(([title, items]) => [h('h3', { class: 'bag-group-title', text: title }), grid(items)]));
  }

  // Under what waits for another member, whom it waits for.
  const named = (one, place) => {
    if (forOther(one)) place.append(h('span', { class: 'guild-stash-for', 'aria-hidden': 'true', text: one.forName }));
    return place;
  };

  // One group alone needs its title too when it is not for all.
  const titled = (groups, content) => [groups.length === 1 && groups[0][0] && groups[0][0] !== view.texts.forAll && h('h3', { class: 'bag-group-title', text: groups[0][0] }), content];

  // An item of the bag, dimmed when it stays out.
  function ownTile(item, tap) {
    const tile = bagItemTile(item, tap);
    const why = whyNot(item);
    if (why) {
      tile.classList.add('chest-tile--other');
      tile.setAttribute('aria-label', `${tile.getAttribute('aria-label')}, ${why}`);
    }
    return tile;
  }

  // The chest's pane: how much is in it, what waits for this character, what
  // it cannot do yet, and its things; the character's own: its things, and why
  // no item goes in.
  function pane(chosen, put) {
    const { texts, count, capacity } = view;
    const { character } = state;
    const items = !chosen.kinds;
    const things = thingsOf(chosen, put);
    const places = !items ? null : put ? { used: character.bagUsed ?? things.length, capacity: character.bagCapacity } : { used: count, capacity };
    const bagFull = items && !put && character.bagUsed >= character.bagCapacity && view.items.some((item) => item.canTake);
    const empty = put ? (items ? texts.bagEmpty : t('Ta kieszeń plecaka jest pusta.')) : !items ? t('Ta kieszeń skrzyni jest pusta.') : view.items.length === 0 ? texts.empty : t('W skrzyni nie ma przedmiotów, które może nosić Twoja klasa.');
    return chestPane(
      { put, title: put ? t('Plecak') : t('W skrzyni'), places, count: !items && things.length > 0 ? pieces(things) : null },
      !put && [
        view.locked && h('p', { class: 'bag-note', text: texts.level }),
        view.novice && h('p', { class: 'bag-note', text: view.novice.note }),
        bagFull && h('p', { class: 'region-warning', text: texts.bagFull }),
      ],
      put && items && fullOfItems() && things.length > 0 && h('p', { class: 'region-warning', text: texts.full }),
      marking
        ? h('p', { class: 'bag-note', text: markingText(items, put) })
        : (put ? things : items ? view.items : things).length > 0 &&
            h(
              'div',
              { class: 'bag-actions guild-stash-actions' },
              h('button', { type: 'button', class: 'button button--world button--small', [put ? 'data-stash-put' : 'data-stash-take']: 'pick', disabled: movable(chosen, put).length === 0, text: put ? t('Włóż zaznaczone') : t('Weź zaznaczone'), onClick: () => startMarking(put) }),
              !put && items && view.items.length > 1 && classFilter(),
            ),
      things.length === 0 ? h('p', { class: 'muted', text: empty }) : tilesOf(chosen, put),
    );
  }

  // "Dla Twojej klasy" with how many there are, as the Targowisko's chips: lit, only those
  // show, and all again once it is tapped off.
  const classFilter = () =>
    h(
      'button',
      {
        type: 'button',
        class: 'market-filter',
        'aria-pressed': String(classOnly),
        onClick: () => {
          classOnly = !classOnly;
          keepClassOnly(classOnly);
          render();
        },
      },
      t('Dla Twojej klasy'),
      ' ',
      h('span', { class: 'market-filter-count', text: formatNumber(view.items.filter((item) => item.usable).length) }),
    );

  // --- Many things at once --------------------------------------------------

  function startMarking(put) {
    marking = { put, marked: new Set() };
    render();
    showMarked(root.querySelector('.chest-pane'));
  }

  const markingText = (items, put) =>
    items
      ? put
        ? t('Wybierz przedmioty do włożenia. Ponowny wybór odznacza przedmiot.')
        : t('Wybierz przedmioty do wyjęcia. Ponowny wybór odznacza przedmiot.')
      : put
        ? t('Wybierz towary do włożenia. Wejdą w całości, ze wszystkimi sztukami. Ponowny wybór odznacza towar.')
        : t('Wybierz towary do wyjęcia. Wyjdą w całości, ze wszystkimi sztukami. Ponowny wybór odznacza towar.');

  // The bar at the bottom of the screen while marking (marking.js); "Włóż
  // zaznaczone" asks for whom first.
  function barOf(chosen) {
    const { put } = marking;
    const things = movable(chosen, put);
    const picked = () => things.filter(({ key }) => marking?.marked.has(key));
    const go = h('button', {
      type: 'button',
      class: 'button button--system',
      [put ? 'data-stash-put' : 'data-stash-take']: 'marked',
      onClick: (event) => (put ? openPutSheet(picked()) : withButton(event.currentTarget, () => moveMany(picked(), false))),
    });
    const goText = (count) =>
      put
        ? count > 0
          ? t('Włóż zaznaczone ({count})', { count: formatNumber(count) })
          : t('Włóż zaznaczone')
        : count > 0
          ? t('Weź zaznaczone ({count})', { count: formatNumber(count) })
          : t('Weź zaznaczone');
    const bar = markBar({
      names: () => picked().map(({ name }) => name),
      go,
      goText,
      onCancel: () => {
        marking = null;
        render();
      },
    });
    updateBar = bar.update;
    return bar.node;
  }

  // The marked things moved in one request (guild-chest-many.js on the server).
  // The message says how many moved, what another member had taken meanwhile and
  // what stayed for want of room; when none could move, the chest is read again.
  async function moveMany(things, put, forId = null) {
    const items = !chosenPocket().kinds;
    const marks = things.map(({ mark }) => mark);
    let answer;
    try {
      answer = await call('POST', put ? '/api/guild/chest/put-many' : '/api/guild/chest/take-many', { ...(items ? { items: marks } : { goods: marks }), ...(put && { forId }) });
    } catch (error) {
      if ([404, 409].includes(error.status)) await load().catch(() => {});
      throw error;
    }
    marking = null;
    checkGuildTodo({ now: true });
    show(answer);
    const { count, gone: missing, full } = answer.moved;
    const of = (number) => (items ? countOf(number, 'przedmiot', 'przedmioty', 'przedmiotów') : countOf(number, 'towar', 'towary', 'towarów'));
    toast(
      (put
        ? [t('Włożono {what}.', { what: of(count) }), missing > 0 && t('Reszty nie masz już w plecaku.'), full && t('Reszta została w plecaku, bo w skrzyni zabrakło miejsca.')]
        : [t('Wyjęto {what}.', { what: of(count) }), missing > 0 && t('{what} wziął już ktoś inny.', { what: of(missing) }), full && t('Reszta została w skrzyni, bo plecak jest pełny.')]
      )
        .filter(Boolean)
        .join(' '),
    );
  }

  // The bag's item in its card from the Plecak, with "Włóż do Skrzyni Gildii",
  // or why it stays out.
  function openOwn(item) {
    const { texts } = view;
    const why = view.locked ? texts.level : (whyNot(item) ?? (fullOfItems() ? texts.full : null));
    itemSheet(item, { equipped: false, chest: { text: texts.putTitle, why, onClick: () => openPutSheet([item]) } });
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

  // The sheet of "Włóż": the item, a good (`good`), which asks how many pieces
  // first, or the marked things by their names, and for whom they stay, "Dla
  // wszystkich" (picked first) or one of the guild's other members, each with
  // its class and level, in a box that scrolls in a big guild.
  function openPutSheet(things, good = null) {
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
    const many = Boolean(marking);
    const send = h('button', {
      type: 'button',
      class: 'button button--system',
      'data-stash-put': 'send',
      text: many ? t('Włóż zaznaczone ({count})', { count: formatNumber(things.length) }) : texts.put,
      onClick: (event) =>
        withButton(event.currentTarget, async () => {
          if (many) await moveMany(things, true, picked);
          else await act(good ? '/api/guild/chest/put-goods' : '/api/guild/chest/put', good ? { kind: good.kind, key: good.key, count: amount.count(), forId: picked } : { itemId: things[0].id, forId: picked });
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
        good ? goodsSummary(good) : many ? h('p', { class: 'mark-names guild-stash-names' }, nameList(things.map(({ name }) => name))) : itemSummary(things[0]),
        good && thingFacts(good.kind, good.key),
        amount && amount.parts,
        h('p', { class: 'field-label', text: texts.putLead }),
        picker,
        h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'button button--world', text: t('Anuluj'), onClick: closeSheet }), send),
      ),
    );
  }

  // --- Under the panes --------------------------------------------------------

  // The last moves: each item's name in its rarity's colour, who put it in
  // (and for whom) or took it out, or the war chest of a war won
  // (guild-war.js), and when.
  function openLog() {
    const { log, texts } = view;
    const kinds = { put: (move) => (move.forName ? texts.logPutFor : texts.logPut), take: () => texts.logTake, war: () => texts.logWar };
    const line = (move) => filled((kinds[move.kind] ?? kinds.take)(move), { name: move.name, for: move.forName, at: when(move.at) });
    noteWindow(
      { look: 'list', label: texts.title, title: texts.log },
      log.length === 0
        ? h('p', { text: texts.logEmpty })
        : h(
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
    );
  }
  const openHow = () => noteWindow({ look: 'list', label: view.texts.title, title: t('Jak to działa?') }, h('p', { text: view.texts.intro }), view.texts.how.map((line) => h('p', { text: line })));

  function render() {
    const { texts, log } = view;
    if (!view.guild) {
      fill(root, h('section', { class: 'card', 'aria-label': texts.title }, h('h2', { class: 'card-title', text: texts.title }), h('p', { class: 'muted', text: texts.noGuild }), howItWorks(texts.intro, texts.how)));
      return;
    }
    const chosen = chosenPocket();
    if (marking) {
      const there = new Set(movable(chosen, marking.put).map(({ key }) => key));
      for (const key of marking.marked) if (!there.has(key)) marking.marked.delete(key);
      if (there.size === 0) marking = null;
    }
    const [row, caption] = pocketsPart();
    const several = Math.max(thingsOf(chosen, false).length, thingsOf(chosen, true).length) > 1;
    const shown = [
      h(
        'div',
        { class: 'chest-body' },
        row,
        h('div', { class: 'chest-tools guild-stash-line' }, caption, view.waiting > 0 && h('p', { class: 'guild-stash-waiting', text: filled(texts.forMe, { count: formatNumber(view.waiting) }) }), several && !marking && chestSortRow(!chosen.kinds, render)),
        h('div', { class: 'chest-panes' }, marking ? pane(chosen, marking.put) : [pane(chosen, false), pane(chosen, true)]),
      ),
      !marking && h('div', { class: 'notice-ways' }, wayButton('hourglass', texts.log, log.length > 0 ? filled(texts.logLine, { count: formatNumber(log.length) }) : texts.logEmpty, openLog), wayButton('help', t('Jak to działa?'), null, openHow)),
    ];
    fill(root, marking ? markRoom(shown, barOf(chosen)) : shown);
  }

  // The character changed (its bag, as after a report): the card again.
  const unsubscribe = onCharacterChange((character, { stores }) => {
    if (view && !gone && !stores) render();
  });

  const load = () => call('GET', '/api/guild/chest').then(show);
  load().catch((error) => {
    if (!gone) fill(root, h('p', { class: 'muted', text: error.message ?? t('Nie udało się wczytać Skrzyni Gildii.') }));
  });

  return {
    unmount() {
      gone = true;
      unsubscribe();
      root.remove();
    },
  };
}
