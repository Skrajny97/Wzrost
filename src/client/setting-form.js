// Oprawianie: setting a gem on the character's figure, as the Szlifiernia's
// tab has it (screens/professions.js) and an order of the queue asks for it
// (screens/work-queue.js: „Co oprawić?”, the author, 22.12.2026: „usunąłeś
// Oprawianie na widoku postaci, nie może tak być”).

import { companionBust, coreSlotArt, itemSprite, mineralSprite } from './art.js';
import { chestUse, haveText } from './chest-goods.js';
import { choiceList } from './choice-list.js';
import { characterLook, portraitLayers } from './cosmetics.js';
import { fill, h, icon } from './dom.js';
import { countOf, formatMinutes, formatNumber } from './format.js';
import { t } from './i18n.js';
import { SLOT_ICONS } from './icons.js';
import { itemTip } from './item-tip.js';
import { settingLines } from './jewel-setting.js';
import { powerChange, simpleMode } from './power.js';
import { itemSummary, itemTitle, sortedTiles, sortPlace } from './screens/character.js';
import { DOING, buildLocked, call, state } from './state.js';
import { closeSheet, confirmAction, openSheet, withButton } from './ui.js';
import { HASHES, SET_CHOICE, inLine, loadChoice, mineralIcon, percentText, saveChoice } from './work-parts.js';
import { gainLine, worksOf } from './work-queue.js';

// How many of the bag's items „Z plecaka” shows at first, and how many more
// each „Pokaż kolejne” adds.
const SET_BAG_STEP = 20;

// Whether a gem is being set in the item, or will be: by a work under way,
// in a queue, or by one that waits for its report.
const inSetting = (character, item) =>
  worksOf(character).some(({ set }) => set && (item.core ? set.core : item.companion ? set.companionId === item.companion.id && set.slot === item.slot : set.itemId !== undefined && set.itemId === item.id));

// The gems side by side, in the shape of a choiceList: each with its share
// and how many there are, those the System hides with their level.
function gemTiles() {
  const element = h('div', { class: 'wq-gems', role: 'group', 'aria-label': t('Kamienie') });
  return {
    element,
    show: (picked, entries, hidden, pick) =>
      fill(
        element,
        entries.map((entry) =>
          h(
            'button',
            { type: 'button', class: `wq-pick${entry.have === 0 ? ' wq-pick--off' : ''}`, 'data-gem': entry.id, 'aria-pressed': String(entry.on), 'aria-label': `${entry.name}, ${entry.meta}`, onClick: () => pick(entry.id) },
            entry.art,
            h('strong', { text: entry.name }),
            h('small', { class: 'wq-good', text: entry.bonus }),
            h('small', { text: t('masz {count}', { count: formatNumber(entry.have) }) }),
            h('small', { text: entry.time }),
          ),
        ),
        hidden.map((each) => h('span', { class: 'wq-pick wq-pick--off wq-pick--hidden', role: 'img', 'aria-label': each.hint }, icon('lock', { size: 20 }), h('small', { text: t('od {level}. poz.', { level: each.level }) }))),
      ),
  };
}

// Setting a gem (912 A, the author 13.11.2026: „Przy oprawianiu
// przedmiotów powinna wyświetlać się karta postaci z ekwipunkiem w
// odpowiednich miejscach i po prostu powinno się klikać przedmiot i
// oprawiać”): the character's figure with its worn items in their places,
// each with a mark of the gem set in it or an empty socket, and the Rdzeń
// once open; a tap opens a sheet with the item and its gem now, the gem to
// set (those the System still hides are shadows), what it gives, the time
// and „Oprawiaj”. A gem already in the item is lost, and only a stronger
// one takes its place (the author, 13.11.2026). Under the figure „Z
// plecaka”, the bag's items, which open the same sheet; while the
// character explores only they do, the figure
// dim (the author, 20.11.2026: „Dodatkowa rubryka na oprawianiu gdzie są
// przedmioty z plecaka i w trakcie wyprawy ją tylko można ruszać”). With
// no one free for a new work, the figure and „Z plecaka” dim both, and
// the line over them says why, in place of the busy panel over the tabs
// (21.11.2026: players could not find „Z plecaka” then).
//
// `who` takes the work (workerPicker, or the queue's worker) and is told how
// long it is (`lasts`), `idle`: no one can; `tiles`: the gems side by side in
// place of the folded list. Gives the parts for the screen to lay out, or
// { empty } with the words for a character with nothing to set a gem in.
export function settingForm(character, jewelcrafting, { who, idle = false, tiles = false }) {
  const setChoice = loadChoice(SET_CHOICE); // { item, gem }
  // The Rdzeń takes a gem too, once it is open (863 A, screens/core.js).
  const coreSlot = state.content.slots.find((slot) => slot.id === 'core');
  const allGems = jewelcrafting.gems;
  const coreGem = character.core?.gem ? (typeof character.core.gem === 'string' ? allGems.find((gem) => gem.id === character.core.gem) : character.core.gem) : null;
  const core = character.core?.open ? { id: 'core', core: true, name: coreSlot?.name ?? t('Rdzeń'), slotName: t('Artefakty Rdzenia'), gem: coreGem, pendingGem: character.core.pendingGem ?? null } : null;
  const worn = [...state.content.slots.map((slot) => character.equipment[slot.id]).filter(Boolean), ...(core ? [core] : [])];
  // Every item of the bag takes a gem as a worn one does (settingOrder on
  // the server), the highest level first until another order is chosen.
  const { bag } = character;
  // On an exploration what the character wears and the Rdzeń wait for its
  // end, as the exploration's report is made with them (requireAtHome on
  // the server).
  const away = buildLocked(character);
  const lines = settingLines(character, idle, character.activity ? t(DOING[character.activity.kind] ?? 'jest na wyprawie') : '');
  // The hired companions who wear something (1.12.2026), with their items.
  const companions = jewelcrafting.companions ?? [];
  if (worn.length === 0 && bag.length === 0 && companions.length === 0) return { empty: idle ? lines.hint : t('Załóż przedmiot, żeby oprawić w nim kamień.') };
  const gems = allGems.filter((gem) => !gem.hidden);
  const itemArt = (each) => (each.core ? coreSlotArt() : (itemSprite(each) ?? icon('ring', { size: 24 })));
  const titleOf = (each) => (each.core ? each.name : itemTitle(each));
  const gemNow = (each) => (each.gem ? `${each.gem.name} +${percentText(each.gem.bonus)}` : t('bez kamienia'));
  const gemMeta = (each) =>
    `+${percentText(each.bonus)} · ${each.chest ? t('masz: {have}', { have: haveText(each.have, each.chest) }) : t('w plecaku: {count}', { count: formatNumber(each.have) })} · ${formatMinutes(each.minutes)}`;
  // A gem's mark on a slot: its picture in a ring of its colour, or a
  // dashed socket when the item has none.
  const gemMark = (gem) => {
    if (!gem) return h('span', { class: 'set-socket', 'aria-hidden': 'true' });
    const mark = h('span', { class: 'set-gem', title: gem.name, 'aria-hidden': 'true' }, mineralSprite(gem.id));
    if (gem.color) mark.style.setProperty('--gem', gem.color);
    return mark;
  };

  // The figure as the Postać tab draws it: the forest (or the bought
  // background) with the class's figure in the character's look, the
  // slots in two columns, and over each worn item its gem's mark.
  const slotButton = (slot) => {
    if (slot.locked) {
      if (!core) return h('span', { class: 'slot slot--core slot--locked', 'aria-hidden': 'true' }, coreSlotArt());
      return h(
        'button',
        {
          type: 'button',
          class: 'slot slot--core slot--open',
          'data-guide': `set-slot-${slot.id}`,
          disabled: away || idle,
          'aria-label': t('{slot}: {gem}', { slot: core.name, gem: gemNow(core) }),
          onClick: () => openSetting(core),
        },
        coreSlotArt(),
        gemMark(core.gem),
      );
    }
    const item = character.equipment[slot.id];
    if (!item) return h('span', { class: 'slot slot--empty', 'aria-hidden': 'true' }, icon(SLOT_ICONS[slot.id], { size: 24 }));
    const button = h(
      'button',
      {
        type: 'button',
        class: 'slot',
        'data-guide': `set-slot-${slot.id}`,
        disabled: away || idle,
        vars: { '--rarity': item.color },
        'aria-label': t('{slot}: {item}, {gem}', { slot: slot.name, item: itemTitle(item), gem: gemNow(item) }),
        onClick: () => openSetting(item),
      },
      itemSprite(item) ?? icon(SLOT_ICONS[slot.id], { size: 24 }),
      gemMark(item.gem),
    );
    // Its card under the mouse on a computer, as a companion's item has (a
    // player, 30.12.2026).
    return itemTip(button, item);
  };
  const column = (side) => h('div', { class: `slots slots--${side}` }, state.content.slots.filter((slot) => slot.column === side).map(slotButton));
  const layers = portraitLayers(characterLook(character), character.cosmetics);
  const frame = h('div', { class: `portrait${layers.length > 1 ? ' portrait--framed' : ''}` }, layers, column('left'), column('right'));
  const example = gems[0];
  const legend = h(
    'p',
    { class: 'set-legend muted' },
    example && h('span', {}, gemMark(example), t('oprawiony kamień')),
    h('span', {}, gemMark(null), t('bez kamienia')),
  );

  // The items the hired companions wear (the author, 1.12.2026: „Trzeba
  // też jakoś zrobić tak, by przedmioty założone przez towarzyszy też
  // mogły być oprawiane”), worn items too, so under the figure and over
  // „Z plecaka”: each companion with its face and name, and its items as
  // the figure's slots, each with its gem's mark or an empty socket, the
  // card under the mouse on a computer; a tap opens the same sheet. They
  // wait while the character explores, as what it wears does
  // (requireAtHome on the server), and dim with no one free.
  const companionSlot = (companion, item) =>
    itemTip(
      h(
        'button',
        {
          type: 'button',
          class: 'slot',
          disabled: away || idle,
          vars: { '--rarity': item.color },
          'aria-label': t('{slot}: {item}, {gem}', { slot: item.slotName, item: itemTitle(item), gem: gemNow(item) }),
          onClick: () => openSetting({ ...item, companion }),
        },
        itemSprite(item) ?? icon(SLOT_ICONS[item.slot], { size: 24 }),
        gemMark(item.gem),
      ),
      item,
    );
  const companionRow = (companion) => {
    const bust = companionBust(companion.classId, companion.appearance, companion.form);
    return h(
      'li',
      { class: 'set-companion' },
      bust && h('span', { class: 'set-companion-bust', 'aria-hidden': 'true' }, bust),
      h(
        'div',
        { class: 'set-companion-body' },
        h('p', { class: 'set-companion-name', text: companion.name }),
        h('div', { class: 'set-companion-slots', role: 'group', 'aria-label': companion.name }, companion.items.map((item) => companionSlot(companion, item))),
      ),
    );
  };
  const companionSection =
    companions.length > 0 &&
    h(
      'section',
      { class: 'set-companions', 'aria-labelledby': 'set-companions-title' },
      h('h3', { class: 'workshop-subtitle', id: 'set-companions-title', text: t('Towarzysze') }),
      h('ul', { class: 'set-companion-list' }, companions.map(companionRow)),
    );

  // „Z plecaka”: each item of the bag with its picture, name and level, and
  // its gem's mark or an empty socket as on the figure; a tap opens the
  // same sheet. A long bag shows SET_BAG_STEP of them, and as many more
  // with each „Pokaż kolejne”.
  const bagRow = (item) => {
    const mark = h('span', { class: 'set-bag-gem' }, gemMark(item.gem), h('span', { class: 'visually-hidden', text: gemNow(item) }));
    return itemTip(h('button', { type: 'button', class: 'item-row set-bag-row', disabled: idle, onClick: () => openSetting(item) }, itemSummary(item), mark), item);
  };
  const bagList = h('ul', { class: 'item-list' });
  const more = h('button', { type: 'button', class: 'button button--world', text: t('Pokaż kolejne'), onClick: () => showBag(shownOfBag + SET_BAG_STEP) });
  let shownOfBag = SET_BAG_STEP;
  const showBag = (count = shownOfBag) => {
    shownOfBag = count;
    fill(bagList, sortedTiles('setting', bag, (item) => h('li', {}, bagRow(item)), { most: count }));
    more.hidden = count >= bag.length;
  };
  const bagSorter = sortPlace('setting', bag.length, showBag);
  const bagSection = h(
    'section',
    { class: 'set-bag', 'aria-labelledby': 'set-bag-title' },
    h('h3', { class: 'workshop-subtitle', id: 'set-bag-title', text: t('Z plecaka') }),
    // What the section is for (21.11.2026).
    !tiles && lines.bag && h('p', { class: 'muted small set-bag-note', text: lines.bag }),
    bag.length === 0 ? h('p', { class: 'muted', text: t('W plecaku nie ma przedmiotów do oprawienia.') }) : [bagSorter, bagList, more],
  );

  // The sheet of one item: the item and its gem now, the gem to set and
  // the start, as the tab's form was before. A companion's item
  // (`item.companion`) is named by the companion and its slot, as it
  // has no id, and its line says who wears it.
  function openSetting(item) {
    setChoice.item = item.id;
    // The gem remembered, unless weaker than the one in the item; else the
    // first one the item can take that is in the bag, else the first it can take.
    const fits = (gem) => !(item.gem && (gem.id === item.gem.id || gem.bonus < item.gem.bonus));
    const usual =
      gems.find((candidate) => candidate.id === setChoice.gem && fits(candidate)) ??
      gems.find((candidate) => fits(candidate) && candidate.have > 0) ??
      gems.find(fits) ??
      gems.find((candidate) => candidate.id === setChoice.gem) ??
      gems[0];
    // With tiles the gems stand side by side and none is picked at first.
    let gem = tiles ? null : usual;
    const stones = tiles ? gemTiles() : choiceList(t('Kamienie'), { unknown: (count) => countOf(count, 'nieznany kamień', 'nieznane kamienie', 'nieznanych kamieni') });
    // The gem's setting under way or in a queue already (jewelcraft.js on
    // the server lets an item have one at a time).
    const taken = inSetting(character, item);
    const details = h('div', { class: 'stack' });
    // In the simplified mode, what the chosen gem would make of the Moc
    // (#287): the character's for what it wears and the Rdzeń, the item's
    // own for one in the bag, the companion's for its item; asked of the
    // server once, as the sheet opens (jewelSettingPower).
    let powers = null;
    const powerLine = () => {
      const after = gem && powers?.gems[gem.id];
      if (after === undefined || after === null) return null;
      const words = { now: formatNumber(powers.now), after: formatNumber(after) };
      const female = item.companion?.appearance === 'female';
      const text =
        powers.who === 'companion'
          ? female
            ? t('Moc towarzyszki: {now} → {after}', words)
            : t('Moc towarzysza: {now} → {after}', words)
          : powers.who === 'item'
            ? t('Moc przedmiotu: {now} → {after}', words)
            : t('Moc postaci: {before} → {after}', { before: words.now, after: words.after });
      return h('p', { class: 'herb-estimate simple-set-power' }, h('span', { text }), ' ', powerChange(after - powers.now));
    };
    if (simpleMode()) {
      const query = item.core ? 'core=1' : item.companion ? `companionId=${encodeURIComponent(item.companion.id)}&slot=${encodeURIComponent(item.slot)}` : `itemId=${encodeURIComponent(item.id)}`;
      call('GET', `/api/professions/jewel/power?${query}`)
        .then((answer) => {
          powers = answer;
          if (details.isConnected) show();
        })
        .catch(() => {});
    }
    const remember = () => {
      setChoice.gem = gem.id;
      saveChoice(SET_CHOICE, setChoice);
    };
    function show() {
      stones.show(
        gem && { art: mineralIcon(gem.id), name: gem.name, meta: gemMeta(gem) },
        gems.map((each) => ({ id: each.id, art: mineralIcon(each.id), name: each.name, meta: gemMeta(each), on: each.id === gem?.id, bonus: `+${percentText(each.bonus)}`, have: each.have, time: formatMinutes(each.minutes) })),
        allGems.filter((each) => each.hidden).map((each) => ({ art: mineralIcon(each.id), level: each.level, hint: each.hint })),
        (id) => {
          gem = gems.find((each) => each.id === id);
          remember();
          show();
        },
      );
      if (!gem) {
        const start = h('button', { type: 'button', class: 'button button--system', disabled: true });
        who.start(start, t('Oprawiaj'));
        start.disabled = true;
        fill(details, h('p', { class: 'herb-estimate', text: t('Stuknij kamień, żeby zobaczyć, co da i ile potrwa praca.') }), taken && h('p', { class: 'herb-room', text: t('W tym przedmiocie trwa już oprawianie kamienia.') }), start);
        return;
      }
      who.lasts(gem.minutes);
      const same = item.gem?.id === gem.id;
      // A gem weaker than the one in the item never takes its place.
      const weaker = !same && Boolean(item.gem) && gem.bonus < item.gem.bonus;
      const start = h('button', {
        type: 'button',
        class: 'button button--system',
        onClick: async (event) => {
          const button = event.currentTarget;
          if (item.gem) {
            const sure = await confirmAction({
              title: t('Oprawić nowy kamień?'),
              text: t('{old} w przedmiocie {item} rozpadnie się, a jego miejsce zajmie {gem}.', { old: item.gem.name, item: titleOf(item), gem: gem.name }),
              confirmLabel: t('Oprawiaj'),
              danger: true,
            });
            if (!sure) return;
          }
          await withButton(button, async () => {
            remember();
            const target = item.companion ? { companionId: item.companion.id, slot: item.slot } : { itemId: item.id };
            await who.send('/api/professions/jewel', { set: true, ...target, gem: gem.id });
            closeSheet();
          });
        },
      });
      who.start(start, t('Oprawiaj'));
      if (same || weaker || taken || gem.have === 0) start.disabled = true;
      fill(
        details,
        powerLine(),
        h('p', {
          class: 'herb-estimate',
          text: item.core
            ? t('Wszystkie liczby wchłoniętych Artefaktów wzrosną o {bonus}.', { bonus: percentText(gem.bonus) })
            : t('Wszystkie liczby przedmiotu wzrosną o {bonus}, każda co najmniej o 1.', { bonus: percentText(gem.bonus) }),
        }),
        tiles
          ? [
              h('p', { class: 'herb-estimate', text: t('Zużyjesz: 1 × {gem} (masz {have}).', { gem: gem.name, have: haveText(gem.have, gem.chest) }) }),
              chestUse([{ name: gem.name, count: 1, have: gem.have, chest: gem.chest }]) && h('p', { class: 'muted small', text: chestUse([{ name: gem.name, count: 1, have: gem.have, chest: gem.chest }]) }),
              h('p', { class: 'herb-estimate', text: inLine(who.when(gem.minutes), gainLine('jewelcrafting', gem.minutes)) }),
            ]
          : h('p', { class: 'herb-estimate', text: inLine(t('Czas oprawiania: {time}. Zużyjesz: 1 × {gem}.', { time: formatMinutes(gem.minutes), gem: gem.name }), chestUse([{ name: gem.name, count: 1, have: gem.have, chest: gem.chest }]), gainLine('jewelcrafting', gem.minutes)) }),
        taken && h('p', { class: 'herb-room', text: t('W tym przedmiocie trwa już oprawianie kamienia.') }),
        item.gem && !same && !weaker && h('p', { class: 'herb-room herb-room--full', text: t('Nowy kamień zniszczy obecny: {gem}.', { gem: gemNow(item) }) }),
        same && h('p', { class: 'herb-room', text: item.core ? t('{gem} już tkwi w Rdzeniu.', { gem: gem.name }) : t('{gem} już tkwi w tym przedmiocie.', { gem: gem.name }) }),
        weaker &&
          h('p', {
            class: 'herb-room',
            text: item.core
              ? t('W Rdzeniu tkwi {gem}. Oprawisz w nim tylko mocniejszy kamień.', { gem: item.gem.name })
              : t('W tym przedmiocie tkwi {gem}. Oprawisz w nim tylko mocniejszy kamień.', { gem: item.gem.name }),
          }),
        !weaker && gem.have === 0 && h('p', { class: 'herb-room herb-room--full', text: t('Brakuje kamienia: {gem}. Wydobędziesz go w Górnictwie.', { gem: gem.name }) }),
        !weaker && gem.have === 0 && h('a', { class: 'button button--world', href: HASHES.mining, onClick: closeSheet, text: t('Do Górnictwa') }),
        start,
      );
    }
    show();
    openSheet(
      h('h2', { class: 'sheet-title', text: tiles ? t('Jaki kamień?') : t('Oprawianie') }),
      h(
        'div',
        { class: 'set-chosen' },
        h('span', { class: 'set-chosen-art', vars: item.core ? {} : { '--rarity': item.color } }, itemArt(item)),
        h(
          'div',
          {},
          h('p', { class: 'item-title', vars: item.core ? {} : { '--rarity': item.color }, text: titleOf(item) }),
          h('p', { class: 'muted small', text: [item.slotName, item.companion && t('nosi {name}', { name: item.companion.name }), gemNow(item)].filter(Boolean).join(' · ') }),
        ),
      ),
      !tiles && h('p', { class: 'duration-title', text: t('Kamień') }),
      stones.element,
      details,
    );
  }

  // A gem the Awatar set on the way waits for the character's return
  // (pendingGem, jewelcraft.js on the server), said under the hint.
  const waitingText = (each) => {
    const words = { gem: each.pendingGem.name, item: titleOf(each) };
    if (each.core) return t('Kamień ({gem}) czeka: trafi do Rdzenia, gdy postać wróci z wyprawy.', words);
    return t('Kamień ({gem}) czeka: trafi do przedmiotu {item}, gdy postać wróci z wyprawy.', words);
  };
  // Away or with no one free, the line in the hint's place says why the
  // figure is dim (settingLines).
  return {
    hint: lines.hint,
    waiting: worn.filter((each) => each.pendingGem).map((each) => h('p', { class: 'muted small', text: waitingText(each) })),
    figure: h('div', { class: 'set-doll' }, h('div', { class: 'portrait-wrap' }, frame)),
    legend,
    companions: companionSection,
    bag: bagSection,
  };
}
