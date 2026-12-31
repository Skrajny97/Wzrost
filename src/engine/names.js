// @ts-check
// The names the game does not allow (characters, accounts, guilds and their
// tags; data/names.json, the author, 22.12.2026: „spróbuj zrobić cenzurę na
// takie”): Nazism and other criminal ideologies, slurs and vulgar words, on
// top of the chat's strong words (data/chat.json `words`, whose own filter
// stays mild). Also when they hide behind digits or look-alike letters,
// doubled letters, or spaces, hyphens, apostrophes and underscores between
// their letters. A word counts as a whole word, its start, its end or a part
// of it, as its pattern in the data says, and never across two ordinary
// words, so a name is not refused for a word that merely looks rude.
//
// And the alphabets a name may be written in, and how it looks (review of
// 12.11.2026): letters of other scripts, as the Hangul fillers, show as
// nothing, and a name with a Cyrillic or Greek letter looking like a Latin
// one passed as another player's.

// Letters that look like Latin ones, case by case (a capital Cyrillic Н
// is an H, its small н is no h): of the Cyrillic and the Greek alphabet,
// and Latin letters seldom typed that look like common ones (a dotless ı).
/** @type {Record<string, string>} */
const LOOK_ALIKE = {
  // Cyrillic
  А: 'A', В: 'B', Е: 'E', Ё: 'Ë', К: 'K', М: 'M', Н: 'H', О: 'O', Р: 'P', С: 'C', Т: 'T', У: 'Y', Х: 'X', Ѕ: 'S', І: 'I', Ї: 'Ï', Ј: 'J', Ү: 'Y', Һ: 'H', Ԛ: 'Q', Ԝ: 'W', Ӏ: 'I',
  а: 'a', е: 'e', ё: 'ë', к: 'k', о: 'o', р: 'p', с: 'c', у: 'y', х: 'x', ѕ: 's', і: 'i', ї: 'ï', ј: 'j', ԁ: 'd', ԛ: 'q', ԝ: 'w', һ: 'h', ү: 'y', ӏ: 'l',
  // Greek
  Α: 'A', Β: 'B', Ε: 'E', Ζ: 'Z', Η: 'H', Ι: 'I', Κ: 'K', Μ: 'M', Ν: 'N', Ο: 'O', Ρ: 'P', Τ: 'T', Υ: 'Y', Χ: 'X',
  α: 'a', β: 'b', γ: 'y', ε: 'e', η: 'n', ι: 'i', κ: 'k', ν: 'v', ο: 'o', ρ: 'p', τ: 't', υ: 'u', χ: 'x', ω: 'w',
  // Latin
  ı: 'i', ɪ: 'i', ɩ: 'i', ʟ: 'l', ǀ: 'l', ɡ: 'g', ɑ: 'a',
};

// A name as it looks: each look-alike letter as the Latin letter it shows,
// in lower case. Two names that look alike look the same here.
/**
 * @param {string} name
 * @returns {string}
 */
export function nameLook(name) {
  return [...String(name)]
    .map((sign) => LOOK_ALIKE[sign] ?? sign)
    .join('')
    .toLowerCase();
}

// The alphabets a name's letters may come from, one in a name.
const ALPHABETS = /** @type {const} */ ([
  ['latin', /\p{Script=Latin}/u],
  ['greek', /\p{Script=Greek}/u],
  ['cyrillic', /\p{Script=Cyrillic}/u],
]);

// The alphabet of a letter, or null for a sign that is no letter of one.
/**
 * @param {string} sign
 * @returns {string | null}
 */
export function alphabetOf(sign) {
  if (!/^\p{L}$/u.test(sign)) return null;
  return ALPHABETS.find(([, pattern]) => pattern.test(sign))?.[0] ?? null;
}

// The alphabets of a text's letters.
/**
 * @param {string} text
 * @returns {Set<string>}
 */
export function alphabetsOf(text) {
  return new Set([...text].map(alphabetOf).filter((alphabet) => alphabet !== null));
}

// Signs standing in for Latin letters once the name is in lower case:
// digits, and the ł, which has no accent to drop.
/** @type {Record<string, string>} */
const LOOKALIKES = {
  0: 'o',
  3: 'e',
  4: 'a',
  5: 's',
  7: 't',
  8: 'b',
  ł: 'l',
};

// A text in plain Latin letters: lower case, without accents, look-alike
// letters as those they show. Wide, raised or mathematical letters (NFKD) read
// as the plain ones. What is no letter stays. The chat's automat reads the
// messages by it too (chat-guard.js), and by the two below.
/**
 * @param {string} text
 * @returns {string}
 */
export const plainText = (text) => nameLook(text.normalize('NFKD').replace(/\p{M}/gu, '')).normalize('NFKD').replace(/\p{M}/gu, '').replace(/ł/g, 'l');

// A plain word with its digits as the letters they stand for, "1" as `one`.
/**
 * @param {string} word
 * @param {string} one
 * @returns {string}
 */
export const digitsAsLetters = (word, one) => [...word].map((sign) => (sign === '1' ? one : (LOOKALIKES[sign] ?? sign))).join('').replace(/[^a-z]/g, '');

// What a word written with other letters says ("fjut", "kvrwa", "qtas", "doopa"; the author,
// 1.01.2027: „czemu filtr nie wyłapuje takich nazw jak "fjut"”): j as the i it stands for, or
// left, v as u or w, q as "ku" and a double o as u.
/** @type {[string, string][]} */
const TRICKS = [
  ['j', 'u'],
  ['j', 'w'],
  ['i', 'u'],
  ['i', 'w'],
];
/** @param {string} word */
const untricked = (word) => (/[jvq]|oo/.test(word) ? TRICKS.map(([j, v]) => word.replaceAll('j', j).replaceAll('v', v).replaceAll('q', 'ku').replace(/oo+/g, 'u')) : []);

// The readings of a word: as it is written, and with its digits as the letters they
// stand for, "1" as "i" and as "l", each also without the tricks above.
/**
 * @param {string} word
 * @returns {string[]}
 */
function readings(word) {
  const written = plain(word);
  const read = [written, digitsAsLetters(written, 'i'), digitsAsLetters(written, 'l')];
  return [...new Set([...read, ...read.flatMap(untricked)])];
}
/** @param {string} text */
const plain = (text) => plainText(text).replace(/[^a-z0-9]/g, '');

// A pattern of the data as an expression, its spaces dropped: each letter
// allowed more than once ("duuża"), "*" at an end any letters there.
/** @param {string} pattern */
export const patternSource = (pattern) => [...pattern.replaceAll(' ', '')].map((sign) => (sign === '*' ? '[a-z0-9]*' : /\d/.test(sign) ? sign : `${sign}+`)).join('');
/** @param {readonly string[]} patterns */
const anyOf = (patterns) => (patterns.length > 0 ? new RegExp(`^(?:${patterns.map(patternSource).join('|')})$`) : null);

/** @typedef {{ id: string, words: string[], codes: string[], capitals: string[], tags: string[] }} NameKind */
/** @typedef {{ any?: RegExp, allowed?: RegExp | null, kinds: { id: string, word: RegExp | null, run: RegExp | null, codes: Set<string>, capitals: Set<string>, tags: Set<string> }[] }} NameRules */

// The data's lists as expressions, made once for each content. `any`: all
// of them anywhere, a quick look that lets most names through. `run`: what
// counts across several words, the phrases and the words of five letters
// and more ("gó wno"), without their "*".
/** @type {WeakMap<object, NameRules>} */
const compiled = new WeakMap();
/**
 * @param {{ allowed: string[], kinds: NameKind[] }} names
 * @returns {NameRules}
 */
function rulesOf(names) {
  let rules = compiled.get(names);
  if (!rules) {
    const { kinds } = names;
    const inside = [...new Set(kinds.flatMap((kind) => [...kind.words.map((word) => word.replaceAll('*', '')), ...[...kind.codes, ...kind.capitals].map((code) => code.toLowerCase())]))];
    rules = {
      any: new RegExp(inside.map(patternSource).join('|')),
      allowed: anyOf(names.allowed),
      kinds: names.kinds.map((kind) => ({
        id: kind.id,
        word: anyOf(kind.words),
        run: anyOf(kind.words.map((word) => word.replaceAll('*', '')).filter((word) => word.includes(' ') || word.length >= 5)),
        codes: new Set(kind.codes),
        capitals: new Set(kind.capitals),
        tags: new Set(kind.tags),
      })),
    };
    compiled.set(names, rules);
  }
  return rules;
}

// Where a capital starts a new word inside one ("SuperBohater",
// "IIIDywizja"), and where digits meet letters ("Imię88").
const CAPITALS = /(?<=\p{Ll})(?=\p{Lu})|(?<=\p{Lu})(?=\p{Lu}\p{Ll})/u;
const DIGITS = /(?<=\p{L})(?=\p{N})|(?<=\p{N})(?=\p{L})/u;

// Every run of neighbouring words of a name, the longest first.
/**
 * @param {string[]} words
 * @returns {{ from: number, to: number, words: string[] }[]}
 */
const runsOf = (words) => words.flatMap((_, from) => words.slice(from).map((__, index) => ({ from, to: from + index + 1, words: words.slice(from, from + index + 1) }))).sort((a, b) => b.words.length - a.words.length);

// The parts of a name left once the ordinary words the lists only happen to
// touch are taken out ("Scunthorpe"), each as its words.
/**
 * @param {string[]} words
 * @param {RegExp | null | undefined} allowed
 * @returns {string[][]}
 */
function withoutAllowed(words, allowed) {
  const fine = allowed && runsOf(words).find((run) => readings(run.words.join('')).some((reading) => allowed.test(reading)));
  if (!fine) return words.length > 0 ? [words] : [];
  return [...withoutAllowed(words.slice(0, fine.from), allowed), ...withoutAllowed(words.slice(fine.to), allowed)];
}

// Whether neighbouring words of a name say what a kind refuses.
/**
 * @param {string[]} words
 * @param {NameRules['kinds'][number]} kind
 * @returns {boolean}
 */
function says(words, kind) {
  const read = (/** @type {string} */ text, /** @type {RegExp | null} */ pattern) => pattern !== null && readings(text).some((reading) => pattern.test(reading));
  const code = (/** @type {string} */ text) => kind.codes.has(nameLook(text).toUpperCase()) || kind.capitals.has(text);
  for (const word of words) {
    // The word, without the digits around it, and the words in it.
    const bare = word.replace(/^\p{N}+|\p{N}+$/gu, '');
    if ([word, bare, ...word.split(CAPITALS), ...bare.split(CAPITALS)].some((part) => part !== '' && read(part, kind.word))) return true;
    if ([word, ...word.split(DIGITS)].some(code)) return true;
  }
  return runsOf(words)
    .filter((run) => run.words.length > 1)
    .some((run) => {
      const joined = run.words.join('');
      // Letters alone or in twos beside each other are one word: "K u r-wa".
      const split = joined.length >= 4 && run.words.every((word) => [...word].length <= 2);
      return read(joined, kind.run) || (split && read(joined, kind.word)) || (joined.length >= 3 && code(joined));
    });
}

// Whether one of the chat's words stands anywhere in a word, or goes over
// the next ones from the start of a word ("Kur wa", but not "Rapier Dusz").
/** @type {WeakMap<readonly string[], { inside: RegExp, start: RegExp }>} */
const swearing = new WeakMap();
/**
 * @param {string[]} words
 * @param {readonly string[]} chatWords
 * @returns {boolean}
 */
function swears(words, chatWords) {
  if (chatWords.length === 0) return false;
  let found = swearing.get(chatWords);
  if (!found) {
    const any = chatWords.map((word) => patternSource(plain(word))).join('|');
    found = { inside: new RegExp(any), start: new RegExp(`^(?:${any})`) };
    swearing.set(chatWords, found);
  }
  const { inside, start } = found;
  return words.some((word, index) => readings(word).some((reading) => inside.test(reading)) || readings(words.slice(index).join('')).some((reading) => start.test(reading)));
}

// What a name says that the game does not allow: the id of a kind of
// data/names.json, "vulgar" for the chat's words, or null for a name that
// may stand. `tag`: a guild's tag, whose few signs may be a code on their
// own (kinds' `tags`).
/**
 * @param {unknown} name
 * @param {{ chat?: { words?: readonly string[] }, names?: { allowed: string[], kinds: NameKind[] } }} content
 * @param {{ tag?: boolean }} [options]
 * @returns {string | null}
 */
export function refusedNameKind(name, content, { tag = false } = {}) {
  const text = String(name ?? '').normalize('NFKC');
  const rules = content.names ? rulesOf(content.names) : { kinds: [] };
  if (tag) {
    const own = rules.kinds.find((kind) => kind.tags.has(nameLook(text).toUpperCase()));
    if (own) return own.id;
  }
  const chatWords = content.chat?.words ?? [];
  const whole = readings(text);
  const suspect = rules.any && whole.some((reading) => rules.any?.test(reading));
  if (!suspect && !swears([text], chatWords)) return null;
  const parts = withoutAllowed(text.split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean), rules.allowed);
  const kind = suspect && rules.kinds.find((one) => parts.some((words) => says(words, one)));
  if (kind) return kind.id;
  return parts.some((words) => swears(words, chatWords)) ? 'vulgar' : null;
}

/**
 * @param {unknown} name
 * @param {Parameters<typeof refusedNameKind>[1]} content
 * @param {{ tag?: boolean }} [options]
 * @returns {boolean}
 */
export const blockedName = (name, content, options) => refusedNameKind(name, content, options) !== null;
