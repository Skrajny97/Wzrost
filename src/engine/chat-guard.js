// @ts-check
// What the chat does not send at all (data/chat.json, `guard`; DECISIONS.md,
// „Czat: automat, który pilnuje zasad”; the author, 28.12.2026): words that insult
// people for who they are ("hate"), erotic ones ("sex") and threats ("threat"). In
// a game about fighting almost every single word is innocent, so most patterns of
// the data are whole phrases, and `allowed` names the ordinary ones that only look
// like them. The plain swear words go out in stars as before (chat.js, cleanText).
//
// The patterns are written as those of the names (names.js, data/names.json):
// plain small letters, "*" at the start or the end of a word for any letters
// there, a space between neighbouring words. Here a word may also be one of
// several ("ty|wy") or one that need not be there ("ten|ta?"), ".." stands for up to
// three words of any kind, and "{name}" for a list of `groups`.
//
// A message is read past what a word hides behind: digits and signs for letters,
// accents left out, letters repeated or of another alphabet, dots and dashes
// inside a word, and spaces: a word cut in two ("dre wno") or spelled out ("d r e
// w n o").

import { digitsAsLetters, patternSource, plainText } from './names.js';

/** @typedef {{ groups: Record<string, string>, kinds: { id: string, words: string[] }[], allowed: string[] }} Guard */
/** @typedef {{ kind: string, said: RegExp, parts: Set<string> }} Pattern */
/** @typedef {{ keys: Map<string, { key: string, pattern: number }[]>, patterns: Pattern[], allowed: RegExp | null }} GuardRules */

const GAP = '..';
/** @param {string} word */
const loose = (word) => word === GAP || word.endsWith('?');
/** @param {string} word */
const formsOf = (word) => word.replace('?', '').split('|');

// A pattern over a line of words, each after its space (" ty druid "), with a "."
// where a sentence ends: ".." never goes over it. Two neighbouring words may also be
// typed as one (`glued`), unless a "*" is between them: it would take the rest of an
// ordinary word for the second one.
/**
 * @param {string} pattern
 * @param {boolean} glued
 */
const lineSource = (pattern, glued) =>
  pattern
    .split(' ')
    .map((word, at, words) => {
      if (word === GAP) return '(?: [a-z0-9]+){0,3}';
      const one = `(?:${formsOf(word).map(patternSource).join('|')})`;
      const end = at === 0 || words[at - 1] === GAP ? '' : '(?: \\.)?';
      if (loose(word)) return `(?:${end} ${one})?`;
      const apart = !glued || end === '' || words[at - 1].includes('*') || word.startsWith('*');
      return `${end}${apart ? ' ' : ' ?'}${one}`;
    })
    .join('');

// Letters in a row that are the same read as one, for a quick look only.
/** @param {string} text */
const squashed = (text) => text.replace(/([a-z0-9])\1+/g, '$1');
/** @param {string} word */
const keysIn = (word) => formsOf(word.replaceAll('*', '')).map(squashed);

// The word a pattern is looked for by: the one whose shortest form is the longest.
/** @param {string} pattern */
const keysOf = (pattern) => {
  const least = (/** @type {string[]} */ forms) => Math.min(...forms.map((form) => form.length));
  return pattern
    .split(' ')
    .filter((word) => !loose(word))
    .map(keysIn)
    .reduce((best, forms) => (least(forms) > least(best) ? forms : best));
};

// A word this long is known also when a message cuts it in two.
const LONG = 5;
// The keys are kept by their first letters, so none may be shorter.
const START = 3;

// The data's lists as expressions, made once for each content. Most messages have
// no key of any pattern in them (`keys`, by their first letters) and need no more.
/** @type {WeakMap<object, GuardRules>} */
const compiled = new WeakMap();
/**
 * @param {Guard} guard
 * @returns {GuardRules}
 */
function rulesOf(guard) {
  let rules = compiled.get(guard);
  if (!rules) {
    /** @type {GuardRules} */
    const { keys, patterns } = (rules = { keys: new Map(), patterns: [], allowed: guard.allowed.length > 0 ? new RegExp(`(?:${guard.allowed.map((one) => lineSource(one, false)).join('|')})(?= )`, 'g') : null });
    for (const { id, words } of guard.kinds) {
      for (const pattern of words.map((one) => one.replace(/\{(\w+)\}/g, (_, name) => guard.groups[name]))) {
        for (const key of new Set(keysOf(pattern))) {
          const start = key.slice(0, START);
          if (start.length < START) throw new Error(`data/chat.json, guard: „${pattern}” has no word of ${START} letters`);
          keys.set(start, [...(keys.get(start) ?? []), { key, pattern: patterns.length }]);
        }
        patterns.push({ kind: id, said: new RegExp(`${lineSource(pattern, true)}(?= )`), parts: new Set(pattern.split(/[ |*?]+/).filter((word) => word.length >= LONG)) });
      }
    }
    compiled.set(guard, rules);
  }
  return rules;
}

// The patterns a line may say something of, in the data's order.
/**
 * @param {string} line
 * @param {GuardRules} rules
 * @returns {Pattern[]}
 */
function suspected(line, { keys, patterns }) {
  const letters = squashed(line.replace(/[ .]/g, ''));
  /** @type {Set<number>} */
  const found = new Set();
  for (let at = 0; at <= letters.length - START; at += 1) {
    for (const { key, pattern } of keys.get(letters.slice(at, at + START)) ?? []) if (letters.startsWith(key, at)) found.add(pattern);
  }
  return [...found].sort((a, b) => a - b).map((index) => patterns[index]);
}

// Signs read as the letters they stand for: beside a letter or a digit ("$zabla"),
// or between two ("m!ecz"); "@" never before a word, where it tags a name.
/** @type {Record<string, string>} */
const SIGNS = { '@': 'a', $: 's', '€': 'e', '£': 'l', '!': 'i', '|': 'l' };
const SIGN = /(?<=[a-z0-9])[@$€£]|[$€£](?=[a-z])|(?<=[a-z0-9])[!|](?=[a-z0-9])/g;
// An apostrophe belongs to its word ("don't").
const APOSTROPHE = /(?<=[a-z])['\u2018\u2019\u02bc`](?=[a-z])/g;
// The end of a sentence, but no dot after a single letter ("z. a. b.").
const END = /(?<=[a-z0-9]{2})[.!?]+[^\s.!?a-z0-9]*(?=\s|$)|\n+/g;
// Whatever else stands inside a word without a space.
const INSIDE = /(?<=[a-z0-9])[^\sa-z0-9]+(?=[a-z0-9])/g;
// A number, also with its unit or its "x" ("53x", "k10"), says no word.
const NUMBER = /^(?:\d+[a-z]?|[a-z]\d+)$/;

// The lines of words a text may be read as, each different one once.
/**
 * @param {string} text
 * @returns {Set<string>}
 */
function linesOf(text) {
  const written = plainText(text).replace(APOSTROPHE, '').replace(END, ' . ');
  const lettered = written.replace(SIGN, (sign) => SIGNS[sign]);
  /** @type {Set<string>} */
  const lines = new Set();
  for (const one of new Set([written, lettered].flatMap((each) => [each, each.replace(INSIDE, '')]))) {
    // No more than two of a letter in a row: a long run of one says nothing more.
    const words = one.replace(/([a-z])\1{2,}/g, '$1$1').match(/[a-z0-9]+|(?<= )\.(?= )/g) ?? [];
    const hiding = (/** @type {string} */ word) => /\d/.test(word) && !NUMBER.test(word);
    lines.add(` ${words.join(' ')} `);
    if (words.some(hiding)) for (const letter of ['i', 'l']) lines.add(` ${words.map((word) => (hiding(word) ? digitsAsLetters(word, letter) : word)).join(' ')} `);
  }
  return lines;
}

// Letters spelled out one by one as words again: the whole of them, without a word of
// one letter by them, or, of a longer run, with the words of `pattern` found in it.
/**
 * @param {string} letters
 * @param {Pattern} pattern
 * @returns {string[] | null}
 */
function spelled(letters, { said, parts }) {
  const whole = [letters, letters.replace(/^[aiouwz]/, ''), letters.replace(/[aiouwz]$/, ''), letters.replace(/^[aiouwz]|[aiouwz]$/g, '')].find((one) => parts.has(one) || said.test(` ${one} `));
  if (whole) return [whole];
  const inside = parts.size > 0 && letters.split(new RegExp(`(${[...parts].sort((a, b) => b.length - a.length).join('|')})`)).filter(Boolean);
  return inside && inside.length > 1 ? inside : null;
}

// The same line with the words of `pattern` that it cuts in two or spells out put
// together.
/**
 * @param {string} line
 * @param {Pattern} pattern
 * @returns {string}
 */
function mended(line, pattern) {
  const { parts } = pattern;
  const words = line.trim().split(' ');
  /** @type {string[]} */
  const whole = [];
  for (let at = 0; at < words.length; at += 1) {
    let end = at;
    while (/^[a-z0-9]$/.test(words[end] ?? '')) end += 1;
    if (end - at >= START) {
      whole.push(...(spelled(digitsAsLetters(words.slice(at, end).join(''), 'i'), pattern) ?? words.slice(at, end)));
      at = end - 1;
    } else if (at + 1 < words.length && parts.has(words[at] + words[at + 1])) {
      whole.push(words[at] + words[at + 1]);
      at += 1;
    } else whole.push(words[at]);
  }
  return ` ${whole.join(' ')} `;
}

// What of `guard` a text for other players says: the id of the kind that refuses
// it, or null for one that may go out.
/**
 * @param {unknown} text
 * @param {Guard} guard
 * @returns {string | null}
 */
export function refusedTextKind(text, guard) {
  const rules = rulesOf(guard);
  const { allowed } = rules;
  // An ordinary phrase taken out leaves a "," no pattern reads over.
  const left = (/** @type {string} */ line) => (allowed ? line.replace(allowed, ' ,') : line);
  for (const line of linesOf(String(text ?? ''))) {
    const patterns = suspected(line, rules);
    if (patterns.length === 0) continue;
    const read = left(line);
    const found = patterns.find((pattern) => pattern.said.test(read) || pattern.said.test(left(mended(read, pattern))));
    if (found) return found.kind;
  }
  return null;
}
