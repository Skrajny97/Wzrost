// What the character can do in each Profession, to read and not to start
// (#445; the author, 17.12.2026: „Trzeba stworzyć możliwość przeglądania
// listy dostępnych do stworzenia przedmiotów itd. wszystkie Profesje żeby
// pokazywało co może dany gracz robić, bez możliwości ich robienia”, 445 A):
// every herb, recipe, pattern, mineral, fish, crop or dish the character
// knows, with the level it came at, what one takes and how much of it the
// character has, and those the System still hides as shadows under the
// level that shows them. It stands on each profession's screen
// (screens/professions.js) whoever is at work, also while no one is free
// for a new work and the form is gone, and folds under its title as the
// player leaves it (foldPart). Nothing in it starts a work.

import { cropSprite, dishSprite, fishSprite, herbSprite, itemSprite, mineralSprite, potionSprite, scrollArt } from './art.js';
import { jewelOresAt, patternCost } from './craft-cost.js';
import { fill, h, icon } from './dom.js';
import { countOf, formatDecimal, formatMinutes, formatNumber } from './format.js';
import { t } from './i18n.js';
import { classFits } from './screens/character.js';
import { state } from './state.js';
import { foldPart } from './ui.js';

// The pictures, as on the profession's screen.
const herbIcon = (id) => herbSprite(id) ?? icon('leaf', { size: 24 });
const potionIcon = (id) => potionSprite(id) ?? icon('flask', { size: 24 });
const patternIcon = (id) => itemSprite({ base: id }) ?? icon('hammer', { size: 24 });
const jewelIcon = (id) => itemSprite({ base: id }) ?? icon('ring', { size: 24 });
const mineralIcon = (id) => mineralSprite(id) ?? icon('ore', { size: 24 });
const fishIcon = (id) => fishSprite(id) ?? icon('fish', { size: 24 });
const cropIcon = (id) => cropSprite(id) ?? icon('sprout', { size: 24 });
const dishIcon = (id) => dishSprite(id) ?? icon('pot', { size: 24 });

const percentText = (share) => `${formatNumber(Math.round(share * 100))}%`;
// The minutes of one piece of work, rounded up as the screen rounds them.
const oneMinutes = (each) => formatMinutes(Math.ceil(Math.round(each * 1000) / 1000));
// A time that stays on one line ("4 h", never "4" and "h" apart).
const unbroken = (text) => text.replace(/ /g, '\u00a0');
// How many an hour, or for a rare one the chance of one in an hour.
const hourly = (perHour) =>
  perHour < 1 ? t('szansa ok. {chance} na godzinę', { chance: percentText(perHour) }) : t('ok. {count} na godzinę', { count: formatDecimal(Math.round(perHour * 10) / 10) });
const inBag = (count) => t('w plecaku: {count}', { count: formatNumber(count) });
const inPantry = (count) => t('w Spiżarni: {count}', { count: formatNumber(count) });
// One ingredient as the forms say it: how many one takes and how many the
// character has where it keeps them (fish and crops in the Spiżarnia, the
// rest in the bag).
const held = (one) =>
  one.group === 'fish' || one.group === 'crop'
    ? t('{count} × {name} (w Spiżarni {have})', { count: one.need, name: one.name, have: formatNumber(one.have) })
    : t('{count} × {name} (w plecaku {have})', { count: one.need, name: one.name, have: formatNumber(one.have) });
// How many the ingredients at hand are enough for, whatever one work's time.
const enoughFor = (needs) => (needs.length > 0 ? Math.min(...needs.map((one) => Math.floor(one.have / one.need))) : 0);
const levelsText = ({ least, most }) =>
  least < most ? t('Poziom przedmiotów: {least}–{most}', { least: formatNumber(least), most: formatNumber(most) }) : t('Poziom przedmiotów: {level}', { level: formatNumber(most) });

// A known one: its picture, its name (in its rarity's colour with `color`)
// and the level it came at, and under them its lines; `short` says in red
// what it still lacks.
function row({ art = null, name, level = null, color = null, lines = [], short = null }) {
  return h(
    'li',
    { class: 'catalog-row' },
    art && h('span', { class: 'choice-art' }, art),
    h(
      'span',
      { class: 'catalog-text' },
      h(
        'span',
        { class: 'catalog-head' },
        h('span', { class: color ? 'choice-name catalog-rarity' : 'choice-name', vars: color ? { '--rarity': color } : null, text: name }),
        level !== null && h('span', { class: 'catalog-level', text: t('poz. {level}', { level: formatNumber(level) }) }),
      ),
      lines.filter(Boolean).map((line) => h('span', { class: 'choice-meta', text: line })),
      short && h('span', { class: 'catalog-short', text: short }),
    ),
  );
}

// What the System still hides, folded under one line (closed at first, as
// the player leaves it after), so that the list keeps to what the character
// can do now: a row for each level that shows them, with their shadows and
// its words, as on the forms. `unknown(count)` counts them ("3 nieznane
// zioła"); `key` keeps each list's fold apart.
function hiddenFold(key, hidden, art, unknown) {
  if (hidden.length === 0) return null;
  const hints = [...new Set([...hidden].sort((a, b) => a.level - b.level).map((each) => each.hint))];
  const rows = hints.map((hint) => {
    const group = hidden.filter((each) => each.hint === hint);
    return h(
      'li',
      { class: 'choice-hidden', role: 'img', 'aria-label': `${unknown(group.length)}. ${hint}` },
      h('span', { class: 'choice-shadows' }, group.map((each) => h('span', { class: 'choice-shadow' }, art(each.id)))),
      h('span', { class: 'choice-meta', text: hint }),
    );
  });
  return foldPart(
    { key: `catalog-hidden-${key}`, title: t('Ukryte przez System'), line: unknown(hidden.length), open: false, className: 'catalog-hidden' },
    h('ul', { class: 'choice-rows catalog-rows', 'aria-label': t('Ukryte przez System') }, rows),
  );
}

const list = (label, ...rows) => h('ul', { class: 'choice-rows catalog-rows', 'aria-label': label }, rows);
const subtitle = (text) => h('h3', { class: 'workshop-subtitle', text });
const note = (text) => text && h('p', { class: 'muted', text });

// A list to open as on the Targowisko and in the Ranking (975 B), its label
// over it: the options ({ id, name }), the one picked now and what a pick
// does.
function choiceList(id, label, options, picked, choose) {
  return h(
    'div',
    { class: 'market-choice' },
    h('label', { class: 'bag-sort-label', for: id, text: label }),
    h(
      'select',
      { id, class: 'anvil-material market-choice-list', onChange: (event) => choose(event.currentTarget.value) },
      options.map((option) => h('option', { value: option.id, selected: option.id === picked, text: option.name })),
    ),
  );
}

// A row of buttons to pick what the list shows (`options`: [id, words]),
// in rows of three as the forms' kinds of items, or of two (`pair`).
function tabs(options, chosen, label, pick, { pair = false } = {}) {
  return h(
    'div',
    { class: pair ? 'segmented' : 'segmented workshop-slots', role: 'group', 'aria-label': label },
    options.map(([id, words]) => h('button', { type: 'button', class: 'segmented-option', 'aria-pressed': id === chosen, text: words, onClick: () => pick(id) })),
  );
}

const unknownHerbs = (count) => countOf(count, 'nieznane zioło', 'nieznane zioła', 'nieznanych ziół');
const unknownRecipes = (count) => countOf(count, 'nieznany przepis', 'nieznane przepisy', 'nieznanych przepisów');
const unknownPatterns = (count) => countOf(count, 'nieznany wzór', 'nieznane wzory', 'nieznanych wzorów');
const unknownMinerals = (count) => countOf(count, 'nieznany minerał', 'nieznane minerały', 'nieznanych minerałów');
const unknownFish = (count) => countOf(count, 'nieznana ryba', 'nieznane ryby', 'nieznanych ryb');
const unknownCrops = (count) => countOf(count, 'nieznana uprawa', 'nieznane uprawy', 'nieznanych upraw');
const unknownGems = (count) => countOf(count, 'nieznany kamień', 'nieznane kamienie', 'nieznanych kamieni');

// The kind of item shown in the Warsztat's and the Szlifiernia's lists,
// and whose patterns the Warsztat's shows, while the page is open: the
// character's class's ('mine'), every class's ('all') or one class's, by
// its id (#452, a player through the author, 18.12.2026: „tylko wybrać np
// mag i żeby tylko pokazywało te itemy, które mogę zrobić dla danej
// klasy”).
const shownSlot = {};
let shownClass = 'mine';

// Zielarstwo: the herbs, how many an hour each and how many are in the bag,
// under how many kinds the character gathers at once (the form says when
// more come).
function herbalism(character, { gathering }) {
  const known = gathering.herbs.filter((herb) => !herb.hidden);
  return {
    title: t('Co możesz zebrać'),
    line: t('Zioła: znasz {known} z {all}.', { known: formatNumber(known.length), all: formatNumber(gathering.herbs.length) }),
    body: [
      note(
        gathering.slots > 1
          ? t('Zbierasz naraz najwyżej {kinds}. Gdy zbierasz kilka, liczby na godzinę dzielą się między nie.', { kinds: countOf(gathering.slots, 'rodzaj zioła', 'rodzaje ziół', 'rodzajów ziół') })
          : t('Zbierasz naraz jeden rodzaj zioła.'),
      ),
      list(
        t('Zioła'),
        known.map((herb) => row({ art: herbIcon(herb.id), name: herb.name, level: herb.level, lines: [hourly(herb.perHour), inBag(herb.count)] })),
      ),
      hiddenFold(
        'herbalism',
        gathering.herbs.filter((herb) => herb.hidden),
        herbIcon,
        unknownHerbs,
      ),
    ],
  };
}

// Alchemia: each recipe with what its potion does, what one takes with
// what the character has, and how many that is enough for.
function alchemy(character, { brewing }) {
  const known = brewing.recipes.filter((recipe) => !recipe.hidden);
  const recipeRow = (recipe) => {
    const needs = [...recipe.herbs, ...(recipe.ingredients ?? [])];
    const enough = enoughFor(needs);
    const missing = (recipe.ingredients ?? []).find((one) => one.have < one.need);
    return row({
      art: potionIcon(recipe.id),
      name: recipe.name,
      level: recipe.level,
      lines: [
        recipe.description,
        t('Na jedną miksturę: {herbs}.', { herbs: needs.map(held).join(', ') }),
        enough > 0 && t('Starczy na {count}.', { count: countOf(enough, 'miksturę', 'mikstury', 'mikstur') }),
        t('Masz: {count}.', { count: countOf(recipe.count, 'miksturę', 'mikstury', 'mikstur') }),
      ],
      short:
        enough > 0
          ? null
          : recipe.herbs.some((herb) => herb.have < herb.need)
            ? t('Brakuje ziół na tę miksturę. Zbierzesz je w Zielarstwie.')
            : missing && t('Brakuje składnika na tę miksturę: {name}.', { name: missing.name }),
    });
  };
  return {
    title: t('Co możesz uwarzyć'),
    line: t('Przepisy: znasz {known} z {all}.', { known: formatNumber(known.length), all: formatNumber(brewing.recipes.length) }),
    body: [
      note(t('Jedna mikstura warzy się {time}.', { time: oneMinutes(brewing.potionMinutes) })),
      list(t('Przepisy'), known.map(recipeRow)),
      hiddenFold(
        'alchemy',
        brewing.recipes.filter((recipe) => recipe.hidden),
        potionIcon,
        unknownRecipes,
      ),
    ],
  };
}

// Rzemiosło: the patterns of the kind of item chosen, the character's
// class's first and every class's on a tap, each with what one item at the
// character's level takes; the rarities with their parts and time; and the
// Zwoje.
function crafting(character, { workshop }) {
  const all = workshop.slots.flatMap((slot) => slot.patterns);
  const body = h('div', { class: 'stack catalog-body' });
  const partCount = (id) => character.crafting?.parts.find((part) => part.id === id)?.count ?? 0;
  const resourceCount = (id) => character.resources?.[id] ?? 0;
  // For whom a pattern is (the classes' names only in the list of every
  // class's patterns), from which class level, and whether it came from an
  // item taken apart, as the form says it.
  const forWhom = (each, names) =>
    [
      names && (each.classNames ? [...each.classNames, ...(each.formNames ?? [])].join(', ') : t('każda klasa')),
      each.classLevel && t('od poz. klasy {level}', { level: each.classLevel }),
      each.learned && t('z rozbiórki'),
    ]
      .filter(Boolean)
      .join(' · ');
  // What one item of a pattern at the top level takes, with what the
  // character has.
  const costOf = (pattern) => {
    const cost = patternCost(pattern, pattern.levels.most, workshop.levelCost);
    return [
      countOf(cost.parts, 'część', 'części', 'części'),
      ...cost.resources.map((resource) => t('{count} × {name} (masz {have})', { count: formatNumber(resource.amount), name: resource.name, have: formatNumber(resourceCount(resource.id)) })),
    ].join(', ');
  };
  // `shared`: the list says the cost once above it, as every pattern in it
  // takes the same.
  const patternRow = (pattern, names, shared) =>
    row({
      art: patternIcon(pattern.id),
      name: pattern.name,
      level: pattern.level,
      lines: [
        forWhom(pattern, names),
        levelsText(pattern.levels),
        !shared && t('Na jeden przedmiot poziomu {level}: {used}.', { level: formatNumber(pattern.levels.most), used: costOf(pattern) }),
      ],
    });
  const rarityRow = (rarity) =>
    row({
      name: rarity.name,
      color: rarity.color,
      lines: rarity.hidden
        ? [rarity.hint]
        : [
            [
              t('{part} (masz {have})', { part: rarity.part.name, have: formatNumber(partCount(rarity.part.id)) }),
              rarity.step > 1 && t('zasoby ×{step}', { step: rarity.step }),
              t('{time} na przedmiot', { time: oneMinutes(rarity.itemMinutes) }),
            ]
              .filter(Boolean)
              .join(' · '),
          ],
    });
  const scrollRow = (scroll) =>
    row({
      art: scrollArt(scroll.id, 32),
      name: scroll.name,
      level: scroll.hidden ? null : scroll.level,
      lines: scroll.hidden
        ? [scroll.hint]
        : [
            scroll.description,
            t('Jeden zwój to {count} × {part} i {time}.', { count: formatNumber(scroll.parts), part: scroll.part.name, time: oneMinutes(scroll.minutes) }),
            t('Masz: {count}.', { count: countOf(scroll.owned, 'zwój', 'zwoje', 'zwojów') }),
          ],
    });
  const draw = () => {
    const slot = workshop.slots.find((each) => each.id === shownSlot.crafting) ?? workshop.slots[0];
    // Other classes' patterns, known or still hidden, make the choice of
    // class; a class no longer in the game's list counts as 'mine'.
    const others = slot.patterns.some((pattern) => !classFits(pattern, character));
    const classes = state.content?.classes ?? [];
    const picked = shownClass === 'all' || classes.some((cls) => cls.id === shownClass) ? shownClass : 'mine';
    const every = picked === 'all' || !others;
    const fits = (pattern) => every || (picked === 'mine' ? classFits(pattern, character) : !pattern.classIds || pattern.classIds.includes(picked));
    const shown = slot.patterns.filter((pattern) => !pattern.hidden && fits(pattern));
    const hidden = slot.patterns.filter((pattern) => pattern.hidden && fits(pattern));
    const className = classes.find((cls) => cls.id === picked)?.name;
    const costs = shown.map(costOf);
    const shared = shown.length > 1 && shown.every((pattern, at) => costs[at] === costs[0] && pattern.levels.most === shown[0].levels.most);
    fill(
      body,
      tabs(
        workshop.slots.map((each) => [each.id, each.name]),
        slot.id,
        t('Rodzaj przedmiotu'),
        (id) => {
          shownSlot.crafting = id;
          draw();
        },
      ),
      others &&
        choiceList(
          'catalog-class',
          t('Klasa'),
          [{ id: 'mine', name: t('Dla Twojej klasy') }, { id: 'all', name: t('Wszystkie klasy') }, ...classes.map((cls) => ({ id: cls.id, name: cls.name }))],
          picked,
          (id) => {
            shownClass = id;
            draw();
          },
        ),
      shown.length === 0 &&
        note(
          every
            ? t('Nie znasz jeszcze wzoru tego rodzaju.')
            : className
              ? t('Nie znasz jeszcze wzoru tego rodzaju dla klasy {name}.', { name: className })
              : t('Nie znasz jeszcze wzoru tego rodzaju dla Twojej klasy.'),
        ),
      shared && note(t('Każdy z tych przedmiotów na poziomie {level} to {used}.', { level: formatNumber(shown[0].levels.most), used: costs[0] })),
      shown.length > 0 &&
        list(
          t('Wzory'),
          shown.map((pattern) => patternRow(pattern, picked !== 'mine' && others, shared)),
        ),
      hiddenFold('crafting', hidden, patternIcon, unknownPatterns),
      subtitle(t('Rzadkości')),
      note(t('Każda rzadkość zużywa swoje części, a wyższa także więcej zasobów.')),
      list(t('Rzadkości'), workshop.rarities.map(rarityRow)),
      subtitle(t('Zwoje')),
      list(t('Zwoje'), [workshop.scroll, workshop.steadyScroll].filter(Boolean).map(scrollRow)),
    );
  };
  draw();
  const known = all.filter((pattern) => !pattern.hidden);
  return { title: t('Co możesz wykonać'), line: t('Wzory: znasz {known} z {all}.', { known: formatNumber(known.length), all: formatNumber(all.length) }), body: [body] };
}

// Górnictwo: the minerals, all of them dug at once, how many an hour each
// and how many are in the bag.
function mining(character, { mining: mine }) {
  const known = mine.minerals.filter((mineral) => !mineral.hidden);
  const kind = (mineral) => (mineral.kind === 'gem' ? t('kamień') : t('kruszec'));
  return {
    title: t('Co możesz wydobyć'),
    line: t('Minerały: znasz {known} z {all}.', { known: formatNumber(known.length), all: formatNumber(mine.minerals.length) }),
    body: [
      note(t('W Kopalni wydobywasz naraz wszystkie znane minerały.')),
      list(
        t('Minerały'),
        known.map((mineral) => row({ art: mineralIcon(mineral.id), name: mineral.name, level: mineral.level, lines: [`${kind(mineral)} · ${hourly(mineral.perHour)}`, inBag(mineral.count)] })),
      ),
      hiddenFold(
        'mining',
        mine.minerals.filter((mineral) => mineral.hidden),
        mineralIcon,
        unknownMinerals,
      ),
    ],
  };
}

// Jubilerstwo: the patterns of the kind of jewellery chosen, what one
// jewel of each rarity takes at the character's level, and the gems to set
// with what they add.
function jewelcrafting(character, { jewelcrafting: jewels }) {
  const all = jewels.slots.flatMap((slot) => slot.patterns);
  const body = h('div', { class: 'stack catalog-body' });
  // Jewels are for every class: from which class level, and whether the
  // pattern came from a jewel taken apart.
  const forWhom = (each) => [each.classLevel && t('od poz. klasy {level}', { level: each.classLevel }), each.learned && t('z rozbiórki')].filter(Boolean).join(' · ');
  const draw = () => {
    const slot = jewels.slots.find((each) => each.id === shownSlot.jewelcrafting) ?? jewels.slots[0];
    const ores = jewelOresAt(slot, character.level, jewels.oreLevelStep);
    const rarityRow = (rarity) =>
      row({
        art: rarity.hidden ? null : mineralIcon(rarity.gem.id),
        name: rarity.name,
        color: rarity.color,
        lines: rarity.hidden
          ? [rarity.hint]
          : [
              t('Na sztukę poziomu {level}: 1 × {gem} (masz {gems}) i {count} × {ore} (masz {ores}).', {
                level: formatNumber(character.level),
                gem: rarity.gem.name,
                gems: formatNumber(rarity.gem.have),
                count: formatNumber(ores),
                ore: rarity.ore.name,
                ores: formatNumber(rarity.ore.have),
              }),
              t('{time} na sztukę', { time: oneMinutes(rarity.itemMinutes) }),
            ],
      });
    const gemRow = (gem) =>
      row({
        art: mineralIcon(gem.id),
        name: gem.name,
        lines: [t('Wszystkie liczby przedmiotu +{bonus}', { bonus: percentText(gem.bonus) }), `${inBag(gem.have)} · ${t('{time} na kamień', { time: oneMinutes(gem.minutes) })}`],
      });
    fill(
      body,
      tabs(
        jewels.slots.map((each) => [each.id, each.name]),
        slot.id,
        t('Rodzaj biżuterii'),
        (id) => {
          shownSlot.jewelcrafting = id;
          draw();
        },
      ),
      list(
        t('Wzory'),
        slot.patterns.filter((pattern) => !pattern.hidden).map((pattern) => row({ art: jewelIcon(pattern.id), name: pattern.name, level: pattern.level, lines: [forWhom(pattern), levelsText(pattern.levels)] })),
      ),
      hiddenFold(
        'jewelcrafting',
        slot.patterns.filter((pattern) => pattern.hidden),
        jewelIcon,
        unknownPatterns,
      ),
      subtitle(t('Kamienie i kruszce')),
      note(t('Kamień wyznacza rzadkość biżuterii.')),
      list(t('Kamienie i kruszce'), jewels.rarities.map(rarityRow)),
      subtitle(t('Oprawianie')),
      list(t('Oprawianie'), jewels.gems.filter((gem) => !gem.hidden).map(gemRow)),
      hiddenFold(
        'setting',
        jewels.gems.filter((gem) => gem.hidden),
        mineralIcon,
        unknownGems,
      ),
    );
  };
  draw();
  const known = all.filter((pattern) => !pattern.hidden);
  return { title: t('Co możesz wykonać'), line: t('Wzory: znasz {known} z {all}.', { known: formatNumber(known.length), all: formatNumber(all.length) }), body: [body] };
}

// Rybołówstwo: the fish, how many an hour each and how many are in the
// Spiżarnia, under how many kinds the character fishes for at once (the
// form says when more come).
function fishing(character, { fishing: pond }) {
  const known = pond.fish.filter((fish) => !fish.hidden);
  return {
    title: t('Co możesz złowić'),
    line: t('Ryby: znasz {known} z {all}.', { known: formatNumber(known.length), all: formatNumber(pond.fish.length) }),
    body: [
      note(
        pond.slots > 1
          ? t('Łowisz naraz najwyżej {kinds}. Gdy łowisz kilka, liczby na godzinę dzielą się między nie.', { kinds: countOf(pond.slots, 'rodzaj ryb', 'rodzaje ryb', 'rodzajów ryb') })
          : t('Łowisz naraz jeden rodzaj ryb.'),
      ),
      list(
        t('Ryby'),
        known.map((fish) => row({ art: fishIcon(fish.id), name: fish.name, level: fish.level, lines: [hourly(fish.perHour), inPantry(fish.count)] })),
      ),
      hiddenFold(
        'fishing',
        pond.fish.filter((fish) => fish.hidden),
        fishIcon,
        unknownFish,
      ),
    ],
  };
}

// Rolnictwo: the crops, how many an hour one plot grows and how many are
// in the Spiżarnia, under how many plots the field has.
function farming(character, { farming: field }) {
  const known = field.crops.filter((crop) => !crop.hidden);
  const next = field.plotLevels.find((step) => step.plots > field.plots);
  const plots = countOf(field.plots, 'grządkę', 'grządki', 'grządek');
  return {
    title: t('Co możesz wyhodować'),
    line: t('Uprawy: znasz {known} z {all}.', { known: formatNumber(known.length), all: formatNumber(field.crops.length) }),
    body: [
      note(
        next
          ? t('Twoje pole ma {plots}. Więcej grządek od poziomu Rolnictwa: {level}.', { plots, level: next.level })
          : t('Twoje pole ma {plots}.', { plots }),
      ),
      list(
        t('Uprawy'),
        known.map((crop) =>
          row({
            art: cropIcon(crop.id),
            name: crop.name,
            level: crop.level,
            lines: [t('ok. {count} na godzinę z grządki', { count: formatDecimal(Math.round(crop.perHour * 10) / 10) }), inPantry(crop.count)],
          }),
        ),
      ),
      hiddenFold(
        'farming',
        field.crops.filter((crop) => crop.hidden),
        cropIcon,
        unknownCrops,
      ),
    ],
  };
}

// Gotowanie: each dish with its meal's bonus, what one takes with what the
// character has, and how many that is enough for.
function cooking(character, { cooking: kitchen }) {
  const known = kitchen.dishes.filter((dish) => !dish.hidden);
  // Herbs are kept in the bag, the rest in the Spiżarnia, as the form says.
  const where = (one) =>
    one.group === 'herb'
      ? t('{count} × {name} (w plecaku {have})', { count: one.need, name: one.name, have: formatNumber(one.have) })
      : t('{count} × {name} (w Spiżarni {have})', { count: one.need, name: one.name, have: formatNumber(one.have) });
  const dishRow = (dish) => {
    const enough = enoughFor(dish.ingredients);
    return row({
      art: dishIcon(dish.id),
      name: dish.name,
      level: dish.level,
      lines: [
        t('Posiłek: {bonus}', { bonus: dish.bonus }),
        t('Na jedną potrawę: {ingredients}.', { ingredients: dish.ingredients.map(where).join(', ') }),
        enough > 0 && t('Starczy na {count}.', { count: countOf(enough, 'potrawę', 'potrawy', 'potraw') }),
        t('Masz: {count}.', { count: countOf(dish.count, 'potrawę', 'potrawy', 'potraw') }),
      ],
      short: enough > 0 ? null : t('Brakuje składników na tę potrawę.'),
    });
  };
  return {
    title: t('Co możesz ugotować'),
    line: t('Przepisy: znasz {known} z {all}.', { known: formatNumber(known.length), all: formatNumber(kitchen.dishes.length) }),
    body: [
      note(t('Jedna potrawa gotuje się {time}. Posiłek działa przez {meal} wypraw.', { time: oneMinutes(kitchen.dishMinutes), meal: unbroken(formatMinutes(kitchen.mealMinutes)) })),
      list(t('Przepisy'), known.map(dishRow)),
      hiddenFold(
        'cooking',
        kitchen.dishes.filter((dish) => dish.hidden),
        dishIcon,
        unknownRecipes,
      ),
    ],
  };
}

const BUILDERS = {
  herbalism: (character) => herbalism(character, character.professions),
  alchemy: (character) => alchemy(character, character.professions),
  crafting: (character) => character.professions.workshop && crafting(character, character.professions),
  mining: (character) => character.professions.mining && mining(character, character.professions),
  jewelcrafting: (character) => character.professions.jewelcrafting && jewelcrafting(character, character.professions),
  fishing: (character) => character.professions.fishing && fishing(character, character.professions),
  farming: (character) => character.professions.farming && farming(character, character.professions),
  cooking: (character) => character.professions.cooking && cooking(character, character.professions),
};

// The card of a profession (`professionId`, as in data/professions.json),
// or none where the character has no such profession yet.
export function catalogCard(character, professionId) {
  const made = BUILDERS[professionId]?.(character);
  if (!made) return null;
  const id = `catalog-${professionId}`;
  return h(
    'section',
    { class: 'card catalog-card', 'aria-labelledby': id, 'data-guide': 'profession-catalog' },
    foldPart({ key: id, title: made.title, line: made.line, card: true, id }, made.body),
  );
}
