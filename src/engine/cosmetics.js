// @ts-check
// The Sklep Systemu (data/cosmetics.json; the author: "tylko ramki i tła
// wchodzą póki co do gry, wszystkie", the name shown in the frame's colour,
// and a "Tygrys szablozębny" for 1000 Punktów Systemu): cosmetics bought
// for Punkty Systemu that change only the look, each the character's that
// bought it, as its Punkty Systemu are. A frame and a background dress the
// portrait, a mount's look (mountSkin) changes the Stajnia's mount in the
// Walka scene, never what the mount does, an aura lights the figure on the
// portrait and in the Walka scene, a trail (the author: "416 akcept",
// "417 akcept", "418 akcept") leaves glowing footprints behind it there,
// and a pet ("chowaniec": the fox, the raven and the will-o'-the-wisp; 413,
// 414, "415 A") goes with the character in the Walka scene and keeps it
// company on the portrait. Up to three of them go along on an exploration, in
// the player's order (`pets`), and one of the character's own, whichever, or
// none stands on the portrait (`pet`; the author, 22.12.2026: „możliwość
// włączenia na raz więcej niż jednego chowańca (do 3) na ekranie eksploracji
// (z jednym wyświetlanym tylko w portrecie na karcie postaci - lub wcale)”).
// An outfit (skórka; 763 A, 764–768) dresses a
// character of its starting class in another look at every evolution: its
// own portrait, walk and ride, in the character's skin tone, for both
// genders with one purchase (the author: "Niech kupno przedmiotu
// kosmetycznego odblokowuje wersję i męską i żeńską").
//
// A look of evolution (`form`; the author, 2.12.2026: „Skórki powinno się
// móc dowolnie wyłączać i przełączać jeśli są kupione”, „chodzi także o te
// które uzyskujemy w trakcie ewolucji”): after its first evolution a
// character may wear, for free and at will, the look of its class from
// before it or of any form of its evolution's line up to the one it has now
// (formLooks), in the Skórki tab. Only the look: its portrait, walk, ride
// and fight figure, never the name of its class, its stats or its skills.
// One look at a time: an outfit worn takes off the look of evolution, and a
// look of evolution the outfit (afterWearing); with neither the character
// shows its current form.
//
// Stored state (characters.cosmetics): {"owned": [ids], "frame": id,
// "background": id, "mountSkin": id, "aura": id, "trail": id, "pet": id,
// "pets": [ids], "outfit": id, "campStyle": id, "form": id, "nameFromFrame": true, "nameFrame": id}; `form` is the id of the
// class (its look before the first evolution) or of an evolution of its
// line, none for its current form's. `pet` is the pet of the portrait and
// `pets` those of the way, the first first. A character saved before there
// were three has no `pets`: its one pet is in both places, as it was, so
// nothing is moved in the database and nothing is lost.

import { evolutionLine, evolutionName } from './evolutions.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {{ id: string, kind: string, price: number, classId?: string, line?: string, nameColor?: string, needs?: string[], event?: string, season?: string, since?: string, sale?: { from?: string, until: string } }} Cosmetic An entry of data/cosmetics.json. */
/** @typedef {{ code: string, message: string }} Block */
/** @typedef {{ classId: string, evolution?: string | null, appearance?: string | null }} Wearer A character as its looks of evolution take it. */

// The places a cosmetic is worn in, one of each kind at a time.
// The look of the whole camp (`campStyle`, #292; the author, 12.12.2026: „to
// ma być styl całego Obozu”, „te layouty tez beda do kupienia za Punkty
// Systemu”, and after the mock-ups „Layout obozu jednak 2000 PS”) is worn as
// they are, from „Ozdoby Obozu” in the Obóz (camp-decorations.js); without
// one the camp has its own look.
export const COSMETIC_KINDS = ['frame', 'background', 'mountSkin', 'aura', 'trail', 'pet', 'outfit', 'campStyle'];

/**
 * Whether an epic skin (`living`) is in the game with their switch, EPIC_SKINS,
 * at `state`: "test" has every one that is whole, for the author to wear on the
 * test version; "on", which is the game's, those alone whose day he has named
 * (`since`), so that one goes out while another waits; anything else has none.
 * @param {{ since?: string, unfinished?: string[] }} item
 * @param {string | undefined} state
 */
export const epicSkinShown = ({ since, unfinished }, state) => !unfinished && (state === 'test' || (state === 'on' && Boolean(since)));

/**
 * @param {unknown} id
 * @param {Content} content
 * @returns {Cosmetic | null}
 */
const itemOf = (id, content) => (typeof id === 'string' ? (content.cosmeticsById?.[id] ?? null) : null);

/**
 * Whether a look of the camp worn is its old boards („Stary Obóz”, or „Stary obóz
 * przyszłości” with another look on them), as src/client/old-boards.js has it.
 * @param {string | null} look
 */
export const looksOld = (look) => /^old(-|$)/.test(look ?? '');

// What comes with other cosmetics (`needs`: „Stary obóz przyszłości” with „Obóz
// przyszłości” and „Stary Obóz”; the author, 28.12.2026: „mając te dwa style
// pojawiałby się w Sklepie ostatni styl”) is never sold: whoever has all of those has it.
/**
 * @param {string[]} bought
 * @param {Content} content
 * @returns {string[]}
 */
const withOthers = (bought, content) =>
  Object.values(content.cosmeticsById ?? {})
    .filter(({ needs }) => needs?.every((/** @type {string} */ id) => bought.includes(id)))
    .map(({ id }) => id);

// The stored state as it holds: only the cosmetics the data has, once
// each, with what comes with them, and only an owned one of its kind worn.
/**
 * @param {Record<string, any> | null | undefined} stored
 * @param {Content} content
 */
export function cosmeticsOf(stored, content) {
  /** @type {string[]} */
  const bought = [...new Set(Array.isArray(stored?.owned) ? stored.owned : [])].filter((id) => itemOf(id, content) && !itemOf(id, content)?.needs);
  const owned = [...bought, ...withOthers(bought, content)];
  /**
   * @param {string} kind
   * @returns {string | null}
   */
  const worn = (kind) => {
    const id = stored?.[kind];
    return owned.includes(id) && itemOf(id, content)?.kind === kind ? id : null;
  };
  // The pets on the way: the player's list, or the one pet of before.
  /** @type {string[]} */
  const along = Array.isArray(stored?.pets) ? stored.pets : [stored?.pet];
  const pets = [...new Set(along)].filter((id) => owned.includes(id) && itemOf(id, content)?.kind === 'pet').slice(0, petsOnTrip(content));
  return {
    owned,
    frame: worn('frame'),
    background: worn('background'),
    mountSkin: worn('mountSkin'),
    aura: worn('aura'),
    trail: worn('trail'),
    pet: worn('pet'),
    pets,
    outfit: worn('outfit'),
    campStyle: worn('campStyle'),
    // The look of evolution worn, a class's or an evolution's id the data
    // has; whether it is one of the character's own, formWorn says.
    form: knownForm(stored?.form, content) ? stored?.form : null,
    nameFromFrame: stored?.nameFromFrame === true,
    // The frame whose colour the name has, worn or not; the name of who chose none of them has no
    // such field.
    ...(owned.includes(stored?.nameFrame) && itemOf(stored?.nameFrame, content)?.kind === 'frame' && { nameFrame: stored?.nameFrame }),
  };
}

// How many pets go along on an exploration at most (data/cosmetics.json).
/**
 * @param {Content} content
 * @returns {number}
 */
export const petsOnTrip = (content) => content.petsOnTrip ?? 1;

// Why the character cannot take the pets `pets` (ids, the first first; none:
// it goes alone) on its way, as { code, message }, or null: its own ones,
// each once, and no more than three.
/**
 * @param {unknown} pets
 * @param {Record<string, any> | null | undefined} stored
 * @param {Content} content
 * @returns {Block | null}
 */
export function petsBlock(pets, stored, content) {
  if (!Array.isArray(pets) || new Set(pets).size !== pets.length) return { code: 'invalid_pets', message: 'Wybierz chowańce jeszcze raz.' };
  if (pets.length > petsOnTrip(content)) return { code: 'too_many_pets', message: `Na wyprawę idą najwyżej ${petsOnTrip(content)} chowańce. Najpierw odznacz jednego z nich.` };
  for (const id of pets) {
    const block = id === null ? { code: 'invalid_cosmetic', message: 'Nie ma takiego przedmiotu.' } : wearBlock('pet', id, stored, content);
    if (block) return block;
  }
  return null;
}

// Whether `id` names a class or an evolution of the data.
/**
 * @param {unknown} id
 * @param {Content} content
 * @returns {id is string}
 */
const knownForm = (id, content) => typeof id === 'string' && (Object.hasOwn(content.classesById ?? {}, id) || Object.hasOwn(content.evolutionsById ?? {}, id));

// The looks of evolution the character has: its class's own, by the class's
// id, and each form of its evolution's line, the first evolution first and
// the one it has now last; none before its first evolution.
/**
 * @param {Wearer} character
 * @param {Content} content
 * @returns {string[]}
 */
export function formLooks(character, content) {
  const line = evolutionLine(character, content);
  return line.length > 0 ? [character.classId, ...line.map((evolution) => evolution.id)] : [];
}

// The look of evolution the character wears: its class's or an earlier
// form's id, while that is still one of its looks (a form of the line it
// has now: the Pustelnik's change of evolution or an evolution undone on the
// test version may leave another stored), else null: its current form's.
/**
 * @param {Record<string, any> | null | undefined} stored
 * @param {Wearer} character
 * @param {Content} content
 * @returns {string | null}
 */
export function formWorn(stored, character, content) {
  const form = stored?.form;
  if (typeof form !== 'string' || form === character.evolution) return null;
  return formLooks(character, content).includes(form) ? form : null;
}

// The looks of evolution as the Skórki tab shows them, in the line's
// order: each with its name for the character's look (a woman's where the
// evolution has one) and the class level its evolution came at, null for
// the class's own.
/**
 * @param {Wearer} character
 * @param {Content} content
 * @returns {{ id: string, name: string, level: number | null }[]}
 */
export function formLooksView(character, content) {
  const levels = content.balance.progression.classEvolutionLevels;
  return formLooks(character, content).map((id) => {
    const evolution = content.evolutionsById[id];
    return evolution
      ? { id, name: evolutionName(evolution, character.appearance), level: levels[(evolution.stage ?? 1) - 1] ?? null }
      : { id, name: content.classesById[id].name, level: null };
  });
}

// Whether an outfit made for a line of evolution is the character's to buy and
// to wear: while it is of that line (the author, 2.01.2027: „niech zachowują te
// skorke ale moga kupic i zakladac tylko bedac w linii Barbarzyńcy”).
/**
 * @param {Cosmetic | null} item
 * @param {Wearer} character
 * @param {Content} content
 * @returns {boolean}
 */
const ofLine = (item, character, content) => !item?.line || evolutionLine(character, content)[0]?.id === item.line;
const otherLine = { code: 'other_line', message: 'Ta skórka jest dla innej linii ewolucji.' };

// How the character looks wherever its portrait or figure shows: the
// outfit it wears (skórka) and its look of evolution, at most one of them.
// One of another line, left on as the Pustelnik changed the character's, does
// not show until the character is back in it.
/**
 * @param {Record<string, any> | null | undefined} stored
 * @param {Wearer} character
 * @param {Content} content
 * @returns {{ outfit: string | null, form: string | null }}
 */
export function wornLook(stored, character, content) {
  const { outfit: put } = cosmeticsOf(stored, content);
  const outfit = ofLine(itemOf(put, content), character, content) ? put : null;
  return { outfit, form: outfit ? null : formWorn(stored, character, content) };
}

// Why the character, with its Punkty Systemu, its Stajnia's mount (null for
// none) and its class, cannot buy the cosmetic `id` now, as { code,
// message }, or null when it can. A mount's look needs a mount to change,
// and an outfit is for the characters of its class, and one made for a line
// of evolution (`line`, the line's first form) for that line alone (the author,
// 2.01.2027, of „Ostatnie Cięcie”: „ustaw ją tylko dla linii Barbarzyńcy, bo
// taki był zamiar”); bought, it stays the character's for good, as any, but
// shows only while it is of that line (wornLook). A cosmetic of an event
// (`event`: the winter set of Szczodre Gody, 1044.2 B) is not sold, but
// while its limited sale is on. A
// cosmetic of a season (`season`: the winter outfits and the reindeer,
// 1049 A) is sold only while that season is on (`season` of the
// character: "winter" in December, as the winter camp, else null), and one
// with days of its own (`sale`) only on them. `sale` of the character is
// the cosmetic's limited sale now, with its price (limited-goods.js), or
// null.
/**
 * @param {unknown} id
 * @param {Record<string, any> | null | undefined} stored
 * @param {{ systemPoints: number, mount: unknown, classId: string, evolution?: string | null, season?: string | null, sale?: { price: number } | null }} character
 * @param {Content} content
 * @returns {Block | null}
 */
export function cosmeticBlock(id, stored, { systemPoints, mount, classId, evolution = null, season = null, sale = null }, content) {
  const item = itemOf(id, content);
  if (!item) return { code: 'invalid_cosmetic', message: 'Nie ma takiego przedmiotu.' };
  if (cosmeticsOf(stored, content).owned.includes(item.id)) return { code: 'owned', message: 'Masz już ten przedmiot.' };
  if (item.needs) return { code: 'comes_with_others', message: 'Tego wyglądu nie kupisz osobno: dostaniesz go z innymi.' };
  // The winter set comes from the calendar of Szczodre Gody (winter.js) and,
  // from its sale's first day to its last, for Punkty Systemu.
  if (item.event && !sale) return { code: 'event_only', message: 'Tego przedmiotu nie ma w sprzedaży: daje go tylko wydarzenie.' };
  if (item.season && item.season !== season) return { code: 'out_of_season', message: 'Ten przedmiot jest w sprzedaży tylko w grudniu.' };
  if (item.sale && !sale) return { code: 'not_on_sale', message: 'Tego przedmiotu nie ma teraz w sprzedaży.' };
  if (item.kind === 'mountSkin' && !mount) return { code: 'no_mount', message: 'Najpierw kup wierzchowca w Stajni.' };
  if (item.kind === 'outfit' && item.classId && item.classId !== classId) return { code: 'other_class', message: 'Ta skórka jest dla innej klasy.' };
  if (!ofLine(item, { classId, evolution }, content)) return otherLine;
  if (systemPoints < (sale?.price ?? item.price)) return { code: 'not_enough_points', message: 'Brakuje Punktów Systemu.' };
  return null;
}

// The Sklep Systemu's Rozszerzenia (1633 A, 1634 A; the author, 10.12.2026:
// rozszerzenie Skrzyni Konta od 20. poziomu i Plecaka, każde za 1000
// Punktów Systemu): the Większy Plecak, more places in the bag of the
// character that bought it, and the Większa Skrzynia Konta, more places in
// the Skrzynia Konta of every character of its account; each bought once
// and for good (data/cosmetics.json, space). The Dłuższa kolejka budowy
// (the author, 10.12.2026: „Dodaj też opcję rozszerzenia kolejki budowy do
// 5 w Obozie za 500 Punktów Systemu”) adds places to the build queue in the
// Obóz of the character that bought it, as the Większy Plecak does to its
// bag.
export const SPACE_KINDS = ['bag', 'chest', 'queue'];

// The places the expansion of `kind` adds where it was bought, else none.
/**
 * @param {string} kind
 * @param {boolean} bought
 * @param {Content} content
 * @returns {number}
 */
export const spacePlaces = (kind, bought, content) => (bought ? (content.cosmeticSpace?.[kind]?.plus ?? 0) : 0);

// Why the character cannot buy the expansion of `kind` now, as { code,
// message }, or null when it can: with its Punkty Systemu, its level and
// whether it has the Większy Plecak (`bag`), the Dłuższa kolejka budowy
// (`queue`) and its account the Większa Skrzynia Konta (`chest`). The
// chest's is sold from the level the Skrzynia Konta opens at
// (balance.account.chestLevel), as before it the character can neither
// put anything in nor take anything out.
/**
 * @param {unknown} kind
 * @param {{ systemPoints: number, level: number, bag: boolean, chest: boolean, queue?: boolean }} character
 * @param {Content} content
 * @returns {Block | null}
 */
export function spaceBlock(kind, { systemPoints, level, bag, chest, queue = false }, content) {
  const offer = typeof kind === 'string' && SPACE_KINDS.includes(kind) ? content.cosmeticSpace?.[kind] : null;
  if (!offer) return { code: 'invalid_space', message: 'Nie ma takiego rozszerzenia.' };
  if ((kind === 'bag' && bag) || (kind === 'chest' && chest) || (kind === 'queue' && queue)) return { code: 'owned', message: 'Masz już to rozszerzenie.' };
  if (kind === 'chest' && level < content.balance.account.chestLevel) return { code: 'chest_locked', message: 'Skrzynia Konta jeszcze się nie otworzyła.' };
  if (systemPoints < offer.price) return { code: 'not_enough_points', message: 'Brakuje Punktów Systemu.' };
  return null;
}

// Why the character cannot wear the cosmetic `id` as its `kind` now (null
// takes off what is worn there), as { code, message }, or null. The kind
// "form" is a look of evolution (formLooks), one of the character's own.
/**
 * @param {string} kind
 * @param {unknown} id
 * @param {Record<string, any> | null | undefined} stored
 * @param {Content} content
 * @param {Wearer | null} [character]
 * @returns {Block | null}
 */
export function wearBlock(kind, id, stored, content, character = null) {
  if (kind === 'form') {
    if (id === null) return null;
    return typeof id === 'string' && character && formLooks(character, content).includes(id) ? null : { code: 'invalid_form', message: 'Ta postać nie ma takiego wyglądu.' };
  }
  if (!COSMETIC_KINDS.includes(kind)) return { code: 'invalid_kind', message: 'Nie ma takiego miejsca na przedmiot.' };
  if (id === null) return null;
  const item = itemOf(id, content);
  if (!item || item.kind !== kind) return { code: 'invalid_cosmetic', message: 'Nie ma takiego przedmiotu.' };
  if (!cosmeticsOf(stored, content).owned.includes(item.id)) return { code: 'not_owned', message: 'Najpierw kup ten przedmiot.' };
  if (character && !ofLine(item, character, content)) return otherLine;
  return null;
}

// What the character stores after it wears `id` as `kind` (wearBlock
// allows it; null takes off what is worn there): one look at a time, so an
// outfit takes off the look of evolution, and a look of evolution the
// outfit. Its current form's look is the one worn without any: worn, it is
// kept as none, so after a further evolution the character shows its new
// form, while an earlier form's look stays, still one of its own. A pet
// worn this way is a page's from before there were three (cosmetics.js in
// the server, wearCosmetic), which knows one: it goes to both places, on the
// portrait and first on the way, in place of the one that was on the
// portrait, and the others on the way stay (cosmeticsOf keeps three); taken
// off, it leaves both.
/**
 * @param {string} kind
 * @param {string | null} id
 * @param {Record<string, any>} stored
 * @param {Wearer} character
 * @returns {Record<string, any>}
 */
export function afterWearing(kind, id, stored, character) {
  if (kind === 'form') return { ...stored, form: id === character.evolution ? null : id, ...(id !== null && { outfit: null }) };
  if (kind === 'pet') {
    const others = (stored.pets ?? []).filter((/** @type {string} */ each) => each !== id && each !== stored.pet);
    return { ...stored, pet: id, pets: id === null ? others : [id, ...others] };
  }
  return { ...stored, [kind]: id, ...(kind === 'outfit' && id !== null && { form: null }) };
}

// The colour of the character's name: that of a frame it has and has chosen for
// it, worn or not (`nameFrame`; the author, 1.01.2027: „opcja używania koloru
// nicku bez założonej ramki”), or of the one it wears, whichever it is
// (`nameFromFrame`), else null.
/**
 * @param {Record<string, any> | null | undefined} stored
 * @param {Content} content
 * @returns {string | null | undefined}
 */
export function nameColor(stored, content) {
  const { frame, nameFromFrame, nameFrame } = cosmeticsOf(stored, content);
  const from = nameFrame ?? (nameFromFrame ? frame : null);
  return from ? itemOf(from, content)?.nameColor : null;
}
