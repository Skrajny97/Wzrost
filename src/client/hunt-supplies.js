// The potions and the meal of an exploration's "Opcje wyprawy" on the Walka
// (screens/combat.js): what the character takes along and what it eats as
// it sets out, each choice remembered in this browser for the character
// alone (keptChoice in state.js; gracz, 26.11.2026). "Wyrusz ponownie" on
// a report (screens/report.js) sends them as the place's screen would, with
// what this browser remembers (keptSupplies; gracz (poz. 202), 26.11.2026:
// „Jak jesteś liderem drużyny i klikasz powtórz wyprawę, to nie dodaje z
// automatu jedzenia”). Its texts are written in Polish and shown in the
// page's language (t(), i18n.js).

import { dishSprite, potionSprite } from './art.js';
import { h, icon } from './dom.js';
import { countOf, formatMinutes } from './format.js';
import { rulesNow } from './how.js';
import { t } from './i18n.js';
import { askMealSwap } from './meal.js';
import { keepChoice, keptChoice, state } from './state.js';

// The potions to take along and the healing mark: { potions: { [id]: count },
// picks: { heal, mana }, strengths: { heal, mana }, counts: { heal, mana },
// healBelow } (picks, their strengths and counts since 959, for the kinds
// chosen from a list).
const POTION_KEY = 'wzrost.potion-choice';
// The dish last chosen to eat as an exploration sets out (mealPicker).
const MEAL_KEY = 'wzrost.meal-choice';
// And how many portions of it at once, when fewer than the most were last
// chosen (mealPicker, 24.11.2026); none for the most.
const MEAL_PORTIONS_KEY = 'wzrost.meal-portions';
// The same two of the second dish (sidePicker).
const SIDE_KEY = 'wzrost.side-meal-choice';
const SIDE_PORTIONS_KEY = 'wzrost.side-meal-portions';
// The kinds of potions taken as one choice from a list (959 B), with the
// name of the row.
const POTION_GROUPS = { heal: 'Leczenie', mana: 'Mana' };

function loadChoice(key, character) {
  try {
    return JSON.parse(keptChoice(key, character)) ?? {};
  } catch {
    return {};
  }
}

const saveChoice = (choice, key, character) => keepChoice(key, JSON.stringify(choice), character);
const keepOpen = (kept, list, open) => (open ? kept.open.add(list) : kept.open.delete(list));

// The fights of an exploration of `minutes`, and so the most potions of a
// kind it takes along (potionsPerKind in the engine).
const fightsFor = (use, minutes) => use.fightsByMinutes.filter(([from]) => from <= minutes).at(-1)?.[1] ?? 1;

// The two choices of a character's "Opcje wyprawy", each null where it has
// nothing to choose: the potions it carries that work in fights
// (potionPicker; one it may not use yet stays home: above its level, with
// its recipe unknown, 1272), and the dishes of its Spiżarnia (mealPicker).
// `onChange()` after a change of the potions, for the threat; `onMeal()` after
// a dish or its portions, for what the exploration brings. `kept`: what a
// screen keeps for the pickers of its next drawing (keptPicks), as the answers
// of the server draw it anew: which lists are unfolded, and the dish picked in
// place of the meal at work, which this browser does not remember (a player,
// 27.12.2026: „po kilku sekundach system przywraca mi poprzednie danie”), of
// each of the two dishes its own.
export const keptPicks = () => ({ open: new Set(), swap: { meal: null, side: null } });
const NO_MEAL = { chosen: () => null, portions: () => 1, replaces: () => null };
export function supplyPickers(character, onChange, kept = keptPicks(), onMeal = null) {
  const use = character.professions?.potionUse;
  const carried = use ? (character.potions ?? []).filter((potion) => potion.fight && potion.usable) : [];
  const meal = mealPicker(character, kept, onMeal);
  // The oak's Druga potrawa beside the meal (sidePicker).
  const side = sidePicker(character, kept, meal, onMeal);
  const potions = carried.length > 0 ? potionPicker(character, carried, use, onChange, kept) : null;
  return { potions, meal: side ? (meal ? withSide(meal, side) : { ...NO_MEAL, element: side.element, side, update: side.update }) : meal };
}

// „Jak to działa?” of the potions and of the meal (data/texts.json, suppliesHow), of what there
// is to choose, or null with nothing.
export function suppliesHow({ potions, meal }) {
  const on = { potions, meal: meal?.numbers };
  return on.potions || on.meal ? { label: t('Opcje wyprawy'), rules: rulesNow(state.content.how?.supplies, on), vars: on.meal || {} } : null;
}

// What "Wyrusz" sends of them: the potions taken along with the healing
// mark, and the dish eaten with its portions and the meal at work it
// replaces, and the same of the second dish. Both dishes are remembered as
// they are eaten (dishPicker).
export function suppliesSent({ potions, meal }) {
  meal?.remember?.();
  meal?.side?.remember();
  return {
    ...(potions && { potions: potions.taken(), healBelow: potions.below() }),
    ...(meal?.chosen() && { meal: meal.chosen(), mealPortions: meal.portions(), mealReplaces: meal.replaces() }),
    ...(meal?.side?.chosen() && { mealSide: meal.side.chosen(), mealSidePortions: meal.side.portions(), mealSideReplaces: meal.side.replaces() }),
  };
}

// The same for an exploration of `minutes` as the place's screen would send
// them before any tap, from what this browser remembers: "Wyrusz ponownie"
// on a report, alone or with a Drużyna, takes the potions and eats the meal
// "Wyrusz" would (a meal at work goes on, never replaced without asking).
export function keptSupplies(character, minutes) {
  const pickers = supplyPickers(character);
  pickers.potions?.update(minutes);
  pickers.meal?.update(minutes);
  return suppliesSent(pickers);
}

// A dish eaten from its card in the bag (screens/character.js): the next
// explorations go on with it where they eat one of their own accord, never
// where the player eats none.
export function mealEaten(dishId, character) {
  if (keptChoice(MEAL_KEY, character)) keepChoice(MEAL_KEY, dishId, character);
}

// The meal (cooking.js; 999.5 v2): a dish of the Spiżarnia to eat as the
// character sets out, or none, the last choice remembered in this
// browser; its bonus works for 4 hours of explorations. With a meal at
// work, the other dishes too (the author, 20.11.2026: „może dam opcję
// zjedzenia innego posiłku i zmarnowania poprzedniego bonusu”): the
// choice starts at keeping it, and another dish first asks, as the meal
// at work would end with its bonus lost (hunts.js, mealAtStart).
// Up to 3 portions of one dish at once (the author, 20.11.2026:
// „maksymalnie do 3 potraw jednego rodzaju na raz (i analogicznie dodane
// 3x procenty danej potrawy)”), 6 since #335, those past 3 lengthening the
// meal (the author, 15.12.2026: „nawet 6 na raz, by obejmował posiłek x3
// całą wyprawę”): how many to eat now with −/+, as many as
// the Spiżarnia has and the meal has room for, the meal at work's own
// dish on top of its portions; the line shows the meal they make and how
// long it works. A dish
// picked starts at the most of them, or at as many as the player last
// chose, remembered beside the dish (the author, 24.11.2026:
// „Automatyczne jedzenie w drużynie i w ogóle trzeba ustawić tak mogło
// jeść 3 te same posiłki na raz nie tylko jeden”).
// Where the meal at work would end before the exploration does
// (`update(minutes)`, its length), the choice starts at as
// many more portions of it as cover the whole road, up to those the player
// eats at once (ticket #0013, 30.12.2026: „jeśli startuje wyprawę 8h (…) a
// aktualny posiłek jest na 2:30 to postać nie zje dodatkowego”); the player
// may still keep it as it is. For one who eats by themselves only, some dish
// remembered, and also where this browser remembers another than the one at
// work, eaten on another device (ticket #0015, 2.01.2027: eight hours with a
// dish for the last half an hour of it, and a full Spiżarnia).
// `slot`: which of the two dishes this one is (FIRST, SECOND), `current` the
// one at work and `allowed` whether a dish may be it; `taken()` the dish the
// other one is, left out of the list.
// A dish picked in place of the meal at work, or more of that meal's own, is
// remembered once it is eaten (`remember()`, suppliesSent): the explorations
// after that one start at the dish last eaten, not at an older one (a player,
// 1.01.2027: „pierwsza potrawa zmienia się w głównym widoku na inną (mimo że
// oryginalna jest jeszcze w zapasie)”).
// { element, chosen(): the dish's id or null, portions(): how many of it,
// replaces(): the meal at work, { dish, portions }, or null, eats(): the dish
// eaten or else the one at work, changed(call): what to call once another is
// picked, update(minutes), draw(), lasts(): the minutes of explorations the
// meal picked or at work has, null for none }, or null.
const FIRST = { id: 'meal', title: 'Posiłek', none: 'Bez posiłku', atWork: 'Posiłek: {dish}', dish: MEAL_KEY, portions: MEAL_PORTIONS_KEY };
const SECOND = { id: 'side', title: 'Druga potrawa', none: 'Bez drugiej potrawy', atWork: 'Druga potrawa: {dish}', dish: SIDE_KEY, portions: SIDE_PORTIONS_KEY };

function dishPicker(character, kept, { slot, current, allowed, hint = null, taken = () => null, onChange = null }) {
  // The meals `count` portions of a dish make, eaten now: on top of the meal
  // at work when it is of the same dish (`adds`), else on their own.
  const makes = (dish) => (dish.id === current?.id ? current.adds : dish.stacks);
  const room = (dish) => (dish ? Math.min(dish.count, makes(dish).length) : 0);
  const made = (dish, count) => makes(dish)[Math.min(makes(dish).length, count) - 1];
  const all = (character.pantry ?? []).filter((good) => good.group === 'dish' && allowed(good));
  const dishes = all.filter((good) => room(good) > 0);
  if (dishes.length === 0 && (slot === FIRST || !current)) return null;
  // The most portions of one dish at once (cooking.meal.most).
  const atOnce = all[0]?.stacks.length ?? 0;
  const stored = keptChoice(slot.dish, character);
  const storedPortions = Number(keptChoice(slot.portions, character));
  // How many portions a dish picked starts at: as many as last chosen,
  // the most without a choice, then as many as there is room for (show).
  let wanted = Number.isInteger(storedPortions) && storedPortions >= 1 && storedPortions < atOnce ? storedPortions : atOnce;
  // What was picked with this meal at work before the screen was drawn anew.
  const before = current && kept.swap[slot.id]?.at === current.id ? kept.swap[slot.id] : null;
  let own = Boolean(before);
  let picked = dishes.find((dish) => dish.id === (current ? before?.dish : stored)) ?? null;
  let portions = before?.portions ?? wanted;
  // Told once another dish is picked (the other one's list).
  let onPick = null;
  const open = (dish) => dish.id !== taken();
  const now = () => (picked && open(picked) ? picked : null);
  const art = (dish) => ((dish ?? current) && dishSprite((dish ?? current).id)) ?? icon('pot', { size: 24 });
  // The meal's name over its bonuses and how many dishes there are, which
  // wrap; without one, the meal at work with its time left, or none.
  const name = (dish, count) =>
    dish
      ? `${made(dish, count).name} · ${t('na {time}', { time: formatMinutes(made(dish, count).minutes) })} · ${t('masz {count}', { count: dish.count })}`
      : current
        ? `${t(slot.atWork, { dish: current.name })} · ${t('jeszcze {time} wypraw', { time: formatMinutes(current.left) })}`
        : t(slot.none);
  const line = (dish, count = 1) => [
    h('span', { class: 'potion-pick-art' }, art(dish)),
    h(
      'span',
      { class: 'meal-kind-text' },
      h('span', { class: 'potion-kind-name', text: name(dish, count) }),
      h('span', { class: 'potion-kind-meta cook-bonus', text: dish ? made(dish, count).bonus : (current?.bonus ?? t('bez premii')) }),
    ),
  ];
  // How many portions of the dish picked, once more than one can be eaten.
  // The choice made with no meal at work is the one remembered, as the
  // dish: all there is room for counts as the most, for when the
  // Spiżarnia has more again.
  const step = (sign) => {
    portions = Math.max(1, Math.min(room(picked), portions + sign));
    own = true;
    if (!current) {
      wanted = portions >= room(picked) ? atOnce : portions;
      keepChoice(slot.portions, wanted < atOnce ? String(wanted) : null, character);
    }
    show();
    onChange?.();
  };
  const less = h('button', { type: 'button', class: 'button button--world duration-step', 'aria-label': t('{name}: mniej', { name: t('Porcje') }), text: '−', onClick: () => step(-1) });
  const more = h('button', { type: 'button', class: 'button button--world duration-step', 'aria-label': t('{name}: więcej', { name: t('Porcje') }), text: '+', onClick: () => step(1) });
  const value = h('output', { class: 'potion-pick-value' });
  const called = h('span', { class: 'potion-pick-name' });
  const portionsRow = h('div', { class: 'potion-pick', hidden: true }, called, less, value, more);
  const shown = h('span', { class: 'potion-kind-current' });
  const options = h('ul', { class: 'potion-kind-options', hidden: true, role: 'listbox', 'aria-label': t(slot.title) });
  const setOpen = (unfolded) => {
    keepOpen(kept, slot.id, unfolded);
    options.hidden = !unfolded;
    toggle.setAttribute('aria-expanded', String(unfolded));
  };
  const toggle = h('button', { type: 'button', class: 'potion-kind', 'aria-expanded': 'false', 'aria-label': t(slot.title), onClick: () => setOpen(options.hidden) }, shown, h('span', { class: 'potion-kind-caret', 'aria-hidden': 'true', text: '▾' }));
  const show = () => {
    const dish = now();
    const most = room(dish);
    portions = Math.max(1, Math.min(portions, Math.max(1, most)));
    shown.replaceChildren(...line(dish, portions));
    // One portion more for the meal at work has its row too: it says they are added.
    const adding = Boolean(dish) && dish.id === current?.id;
    portionsRow.hidden = most < (adding ? 1 : 2);
    called.textContent = adding ? t('Dołóż porcje') : t('Porcje');
    value.textContent = t('{count} z {all}', { count: portions, all: most });
    if (current && own) kept.swap[slot.id] = { at: current.id, dish: picked?.id ?? null, portions };
    less.disabled = portions <= 1;
    more.disabled = portions >= most;
    options.replaceChildren(
      ...[null, ...dishes.filter(open)].map((one) =>
        h(
          'li',
          {},
          h(
            'button',
            {
              type: 'button',
              role: 'option',
              class: 'potion-kind-option',
              'aria-selected': String((one?.id ?? null) === (dish?.id ?? null)),
              onClick: async () => {
                setOpen(false);
                // Another dish in place of the meal at work, once the player agrees.
                if (one && current && one.id !== current.id && one.id !== picked?.id && !(await askMealSwap(current, one))) return;
                if (one?.id !== picked?.id) portions = wanted;
                picked = one;
                own = true;
                onPick?.();
                // The choice made with no meal at work is the one remembered.
                if (!current) keepChoice(slot.dish, one ? one.id : null, character);
                show();
                onChange?.();
              },
            },
            // Each with the meal it makes as picked now.
            ...line(one, one?.id === dish?.id ? portions : Math.max(1, Math.min(wanted, room(one)))),
          ),
        ),
      ),
    );
  };
  // The portions a meal at work still lacks for an exploration of `minutes`,
  // as many as the player eats at once at the most: none for one that lasts it
  // or has as many portions as the player wants, nor for a player who eats none
  // as an exploration sets out (`stored`).
  const lacking = (minutes) => {
    const same = current && stored && current.left < minutes ? dishes.find((dish) => dish.id === current.id) : null;
    const most = same ? Math.min(room(same), current.portions < atOnce ? wanted - current.portions : atOnce) : 0;
    if (most < 1) return null;
    const enough = current.adds.findIndex((meal) => meal.minutes >= minutes) + 1;
    return { dish: same, portions: enough > 0 ? Math.min(enough, most) : most };
  };
  show();
  if (kept.open.has(slot.id)) setOpen(true);
  return {
    element: h(
      'div',
      { class: 'stack meal-picker' },
      h('p', { class: 'duration-title', text: t(slot.title) }),
      // Nothing to choose: the one at work alone, with the time it has left.
      dishes.length > 0 ? h('div', { class: 'potion-kind-box' }, toggle, options) : h('div', { class: 'potion-kind potion-kind--fixed' }, shown),
      portionsRow,
      hint && h('p', { class: 'muted', text: hint }),
    ),
    chosen: () => now()?.id ?? null,
    eats: () => now()?.id ?? current?.id ?? null,
    changed: (call) => {
      onPick = call;
    },
    portions: () => (now() ? portions : 1),
    replaces: () => (now() && current ? { dish: current.id, portions: current.portions } : null),
    remember: () => {
      const dish = now();
      if (!current || !own || !dish) return;
      keepChoice(slot.dish, dish.id, character);
      if (dish.id !== current.id) keepChoice(slot.portions, portions >= room(dish) ? null : String(portions), character);
    },
    update: (minutes) => {
      if (!current || own) return;
      const lacks = lacking(minutes);
      picked = lacks?.dish ?? null;
      portions = lacks?.portions ?? wanted;
      show();
    },
    draw: show,
    lasts: () => (now() ? made(now(), portions).minutes : (current?.left ?? null)),
  };
}

// The words of a meal that will not last an exploration of `minutes`, as the
// pickers stand (`meal` of supplyPickers; the one at work alone where there is
// nothing to pick) or as „Wyrusz ponownie” would send it (mealEnds), or null
// for one that will and for none (ticket #0015).
export function shortMeal(meal, character, minutes) {
  const lasts = meal?.lasts ? meal.lasts() : (character.meal?.left ?? null);
  return lasts !== null && lasts < minutes ? t('Posiłek starczy na {time} z {whole}', { time: formatMinutes(lasts), whole: formatMinutes(minutes) }) : null;
}

export function mealEnds(character, minutes) {
  const meal = mealPicker(character, keptPicks());
  meal?.update(minutes);
  return shortMeal(meal, character, minutes);
}

// The first dish, any of the Spiżarnia, with the numbers its rules name (suppliesHow): how
// long one portion works (4 hours, 8 with the oak's Syta potrawa), and the most at once.
function mealPicker(character, kept, onChange = null) {
  const picker = dishPicker(character, kept, { slot: FIRST, current: character.meal ?? null, allowed: () => true, onChange });
  if (!picker) return null;
  const { stacks } = (character.pantry ?? []).find((good) => good.group === 'dish');
  const fullest = stacks.at(-1);
  return { ...picker, numbers: { lasts: countOf(stacks[0].minutes / 60, 'godzina', 'godziny', 'godzin'), most: stacks.length, strong: fullest.strength, time: formatMinutes(fullest.minutes) } };
}

// The second dish of an exploration, with the privilege of the brotherhoods'
// oak (`character.oak.side`, oak.js on the server): a dish with no bonus to
// gold or XP, other than the first one (`first`, its picker), by the same
// rules and with the same portions. Null without the privilege.
function sidePicker(character, kept, first, onChange = null) {
  const side = character.oak?.side;
  if (!side) return null;
  const picker = dishPicker(character, kept, {
    slot: SECOND,
    current: side.current,
    allowed: (dish) => side.dishes.includes(dish.id),
    hint: side.dishes.length > 0 && t('Może to być każda potrawa oprócz tych, które dają złoto albo XP.'),
    taken: () => (first ? first.eats() : (character.meal?.id ?? null)),
    onChange,
  });
  // Another first dish leaves the second one's list.
  if (picker) first?.changed(picker.draw);
  return picker;
}

// The meal's picker with the second dish's under it, as one.
function withSide(meal, side) {
  meal.element.append(side.element);
  return {
    ...meal,
    side,
    update: (minutes) => {
      meal.update(minutes);
      side.update(minutes);
      side.draw();
    },
  };
}

// The potions to take along, up to one for each fight of the length, and
// the healing mark, all remembered in this browser. Of healing and of mana
// the kind is picked from a list and how many with −/+, the weaker ones of
// the kind making up for what the bag lacks (959 B, the author: "biorę
// tylko jeden dostępny rodzaj lub jeśli nie mam tyle zapasów uzupełniam
// wtedy tymi słabszymi"); the cures and the revivals each with −/+ (a
// revival one at all: its `carry`).
// The wish is kept apart from what a shorter length allows, so it comes
// back with a longer one. A change is saved, then `onChange()`: the place's
// screen asks for the threat again.
function potionPicker(character, carried, use, onChange, kept) {
  const stored = loadChoice(POTION_KEY, character);
  const wanted = { ...stored.potions };
  const picks = { ...stored.picks };
  // How strong the kind picked is, for when the bag runs out of it.
  const strengths = { ...stored.strengths };
  const counts = { ...stored.counts };
  let below = use.healBelowChoices.includes(stored.healBelow) ? stored.healBelow : use.healBelow;
  let fights = 1;
  const save = () => saveChoice({ potions: wanted, picks, strengths, counts, healBelow: below }, POTION_KEY, character);
  const changed = () => {
    save();
    onChange?.();
  };
  const stepper = (label, onStep) => {
    const less = h('button', { type: 'button', class: 'button button--world duration-step', 'aria-label': t('{name}: mniej', { name: label }), text: '−', onClick: () => onStep(-1) });
    const more = h('button', { type: 'button', class: 'button button--world duration-step', 'aria-label': t('{name}: więcej', { name: label }), text: '+', onClick: () => onStep(1) });
    return { less, more };
  };
  const art = (potion) => potionSprite(potion.id) ?? icon('flask', { size: 20 });
  // The cures and the revivals one by one, as before.
  const rows = carried
    .filter((potion) => !POTION_GROUPS[potion.fight])
    .map((potion) => {
      const limit = () => Math.min(potion.count, fights, potion.carry ?? Infinity);
      const count = () => Math.min(wanted[potion.id] ?? 0, limit());
      const value = h('output', { class: 'potion-pick-value' });
      const { less, more } = stepper(potion.name, (sign) => {
        wanted[potion.id] = Math.max(0, Math.min(limit(), count() + sign));
        show();
        changed();
      });
      const show = () => {
        value.textContent = t('{count} z {all}', { count: count(), all: limit() });
        less.disabled = count() === 0;
        more.disabled = count() >= limit();
      };
      const element = h('div', { class: 'potion-pick' }, h('span', { class: 'potion-pick-art' }, art(potion)), h('span', { class: 'potion-pick-name', text: potion.name }), less, value, more);
      return { taken: () => ({ [potion.id]: count() }), show, element };
    });
  // Healing and mana: the kind chosen from a list and how many, the weaker
  // ones of the kind making up for what the bag lacks, the strongest of
  // them first.
  const groups = Object.entries(POTION_GROUPS).flatMap(([kind, title]) => {
    const kinds = carried.filter((potion) => potion.fight === kind).sort((a, b) => (b.amount ?? 0) - (a.amount ?? 0));
    if (kinds.length === 0) return [];
    // A kind picked that the bag has run out of gives way to the strongest
    // of those weaker than it (the stronger ones stay home), or to the
    // weakest there is. A choice kept from the list of single potions:
    // the strongest of them wished for, and as many as all of them together.
    if (!kinds.some((potion) => potion.id === picks[kind])) {
      const weaker = Number.isFinite(strengths[kind]) ? (kinds.find((potion) => (potion.amount ?? 0) < strengths[kind]) ?? kinds.at(-1)) : null;
      picks[kind] = (weaker ?? kinds.find((potion) => (wanted[potion.id] ?? 0) > 0) ?? kinds[0]).id;
      counts[kind] ??= kinds.reduce((sum, potion) => sum + (wanted[potion.id] ?? 0), 0);
    }
    const chosen = () => kinds.find((potion) => potion.id === picks[kind]) ?? kinds[0];
    strengths[kind] = chosen().amount;
    const line = () => kinds.slice(kinds.indexOf(chosen()));
    const limit = () => Math.min(fights, line().reduce((sum, potion) => sum + potion.count, 0));
    const count = () => Math.min(counts[kind] ?? 0, limit());
    const taken = () => {
      let left = count();
      /** @type {Record<string, number>} */
      const out = {};
      for (const potion of line()) {
        const take = Math.min(left, potion.count);
        if (take > 0) out[potion.id] = take;
        left -= take;
      }
      return out;
    };
    const strength = (potion) => t(kind === 'heal' ? '+{amount}% HP' : '+{amount}% many', { amount: Math.round((potion.amount ?? 0) * 100) });
    const label = t(title);
    const headArt = h('span', { class: 'potion-pick-art' });
    const value = h('output', { class: 'potion-pick-value' });
    const { less, more } = stepper(label, (sign) => {
      counts[kind] = Math.max(0, Math.min(limit(), count() + sign));
      show();
      changed();
    });
    const note = h('p', { class: 'potion-group-note muted', hidden: true });
    const choose = (id) => {
      picks[kind] = id;
      strengths[kind] = chosen().amount;
      show();
      changed();
    };
    // The list unfolds under the row, with the potions' pictures, their
    // strength and how many the bag holds (959 B).
    const shown = h('span', { class: 'potion-kind-current' });
    const options = h('ul', { class: 'potion-kind-options', hidden: true, role: 'listbox', 'aria-label': label });
    const toggle = h('button', { type: 'button', class: 'potion-kind', 'aria-expanded': 'false', 'aria-label': t('{name}: rodzaj', { name: label }), onClick: () => setOpen(options.hidden) }, shown, h('span', { class: 'potion-kind-caret', 'aria-hidden': 'true', text: '▾' }));
    const setOpen = (open) => {
      keepOpen(kept, kind, open);
      options.hidden = !open;
      toggle.setAttribute('aria-expanded', String(open));
    };
    const showChooser = () => {
      const potion = chosen();
      shown.replaceChildren(
        h('span', { class: 'potion-pick-art' }, art(potion)),
        h('span', { class: 'potion-kind-name', text: potion.name }),
        h('span', { class: 'potion-kind-meta', text: `${strength(potion)} · ${t('masz {count}', { count: potion.count })}` }),
      );
      options.replaceChildren(
        ...kinds.map((one) =>
          h(
            'li',
            {},
            h(
              'button',
              {
                type: 'button',
                role: 'option',
                class: 'potion-kind-option',
                'aria-selected': String(one.id === potion.id),
                onClick: () => {
                  setOpen(false);
                  choose(one.id);
                },
              },
              h('span', { class: 'potion-pick-art' }, art(one)),
              h('span', { class: 'potion-kind-name', text: one.name }),
              h('span', { class: 'potion-kind-meta', text: `${strength(one)} · ${t('masz {count}', { count: one.count })}` }),
            ),
          ),
        ),
      );
    };
    const chooser = h('div', { class: 'potion-kind-box' }, toggle, options);
    if (kept.open.has(kind)) setOpen(true);
    const show = () => {
      headArt.replaceChildren(art(chosen()));
      value.textContent = t('{count} z {all}', { count: count(), all: limit() });
      less.disabled = count() === 0;
      more.disabled = count() >= limit();
      showChooser();
      const parts = Object.entries(taken());
      note.hidden = parts.length < 2;
      note.textContent = t('Weźmiesz: {potions}.', { potions: parts.map(([id, many]) => `${many} × ${kinds.find((potion) => potion.id === id)?.name}`).join(', ') });
    };
    const element = h(
      'div',
      { class: 'potion-group' },
      h('div', { class: 'potion-pick' }, headArt, h('span', { class: 'potion-pick-name potion-group-title', text: label }), less, value, more),
      chooser,
      note,
    );
    return [{ kind, taken, show, element, count }];
  });
  const heal = groups.find((group) => group.kind === 'heal');
  const manaGroup = groups.find((group) => group.kind === 'mana');
  const markValue = h('output', { class: 'potion-pick-value' });
  const mark = stepper(t('Próg leczenia'), (sign) => {
    const choices = use.healBelowChoices;
    below = choices[Math.max(0, Math.min(choices.length - 1, choices.indexOf(below) + sign))];
    showMark();
    changed();
  });
  const showMark = () => {
    markValue.textContent = `${Math.round(below * 100)}% HP`;
    mark.less.disabled = below === use.healBelowChoices[0];
    mark.more.disabled = below === use.healBelowChoices.at(-1);
  };
  showMark();
  const all = [...groups, ...rows];
  const element = h(
    'section',
    { class: 'potion-picks', 'aria-label': t('Mikstury na wyprawę') },
    h('p', { class: 'duration-title', text: t('Mikstury na wyprawę') }),
    heal?.element,
    heal && h('div', { class: 'potion-pick' }, h('span', { class: 'potion-pick-name', text: t('Lecz poniżej') }), mark.less, markValue, mark.more),
    groups.filter((group) => group !== heal).map((group) => group.element),
    rows.map((row) => row.element),
  );
  return {
    element,
    update(minutes) {
      fights = fightsFor(use, minutes);
      for (const one of all) one.show();
    },
    taken: () => Object.fromEntries(all.flatMap((one) => Object.entries(one.taken())).filter(([, count]) => count > 0)),
    // The healing potions wished for, whatever the length: the server
    // takes one for each fight of every length.
    healing: () => heal && { count: counts.heal ?? 0, below, kind: picks.heal },
    // And the mana potions, the same way (1220 B).
    mana: () => manaGroup && { count: counts.mana ?? 0, kind: picks.mana },
    below: () => below,
  };
}
