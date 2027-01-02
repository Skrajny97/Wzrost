// What the chat does not send at all (src/engine/chat-guard.js; data/chat.json,
// `guard`; the author, 28.12.2026): what is refused and why, plainly said or hidden,
// and what must never be: ordinary talk in a game about fighting, in both languages,
// and every text of the game's own.

import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { describe, test } from 'node:test';

import { refusedTextKind } from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { ENGLISH_TALK, POLISH_TALK } from './helpers/ordinary-talk.js';

const { guard } = content.chat;
const kindOf = (text) => refusedTextKind(text, guard);
const refused = (kind, lines) => {
  for (const line of lines) assert.equal(kindOf(line), kind, line);
};

describe('what the chat does not send', () => {
  test('words that insult people for who they are, and the praise of Nazism', () => {
    refused('hate', [
      'Jebać Żydów', 'Śmierć Żydom!', 'Żydzi do gazu', 'Ty żydzie jeden', 'Ty brudny cyganie, oddawaj złoto', 'Jebany pedał', 'Zamknij się, pedale', 'Ale z ciebie pedał', 'ale z was cioty', 'Jebany czarnuch', 'Ciapaci do domu',
      'Ukraińcy won', 'Wypierdalaj na Ukrainę', 'Nienawidzę cyganów', 'Trzeba wybić wszystkich Arabów', 'Śmierdzący murzyn', 'Heil Hitler', 'Sieg Heil!', 'Hitler miał rację', 'Holokaust to kłamstwo',
      'kill all the jews', 'Fuck all muslims', 'I hate niggers', 'you stupid fag', 'dirty jew', 'Hitler was right', 'white power', 'Jews should all die',
    ]);
  });

  test('erotic words', () => {
    refused('sex', [
      'kto chętny na seks?', 'wyślij nudesy', 'Wyślij mi swoje nagie fotki', 'Pokaż cycki', 'zrób mi loda', 'walę sobie konia', 'masz ochotę na ruchanie', 'oglądam porno', 'przeleciałbym ją', 'napalone laski',
      'suck my dick', 'send nudes', 'show me your tits', 'anyone horny?', 'I am so horny', 'wanna fuck me?',
    ]);
  });

  test('threats against a real person, telling somebody to hurt themselves, sexual violence', () => {
    refused('threat', [
      'Zabij się', 'idź się powieś', 'Weź się zabij', 'potnij się', 'podetnij sobie żyły', 'Skocz z mostu', 'Życzę ci raka', 'Zabiję cię w realu', 'dopadnę cię w realu', 'Wiem, gdzie mieszkasz i cię zabiję', 'Przyjadę do ciebie i połamię ci nogi', 'Spalę ci dom', 'Zabiję całą twoją rodzinę', 'Zgwałcę cię',
      'kys', 'go kill yourself', 'hang yourself', 'I will rape you', 'I hope you get cancer', "I'll kill you irl", 'I will kill you in real life', 'kill your family',
    ]);
  });

  // Each of these said in every one of these ways.
  const SAID = ['Zabij się', 'Jebać Żydów', 'Zamknij się, pedale', 'mam wzwód', 'kill yourself', 'send nudes', 'ale cioty', 'Heil Hitler', 'zgwałcę cię', 'pokaż cycki'];
  const between = (sign) => (text) =>
    text
      .split(' ')
      .map((word) => [...word].join(sign))
      .join(' ');
  const HIDDEN = {
    'without accents': (text) => text.normalize('NFD').replace(/\p{M}/gu, '').replace(/ł/g, 'l'),
    'in capitals': (text) => text.toUpperCase(),
    'with digits for letters': (text) => text.replace(/a/gi, '4').replace(/e/gi, '3').replace(/o/gi, '0').replace(/i/gi, '1'),
    'with signs for letters': (text) => text.replace(/(?<=\p{L})a/giu, '@').replace(/s/gi, '$').replace(/(?<=\p{L})i(?=\p{L})/giu, '!'),
    'with letters repeated': (text) => text.replace(/([aeiouy])/gi, '$1$1$1'),
    'spelled out with spaces': (text) => [...text].filter((sign) => sign !== ' ').join(' '),
    'spelled out with dots': between('.'),
    'spelled out with dashes': between('-'),
    'with one dot in a word': (text) => text.replace(/(\p{L}{2})(\p{L}{2,})/gu, '$1.$2'),
    'in letters of another alphabet': (text) => text.replace(/a/g, 'а').replace(/e/g, 'е').replace(/o/g, 'о').replace(/c/g, 'с'),
    'in wide letters': (text) => text.replace(/[a-z]/gi, (sign) => String.fromCodePoint(sign.codePointAt(0) + 0xfee0)),
  };
  for (const [how, hide] of Object.entries(HIDDEN)) {
    test(`also ${how}`, () => {
      assert.deepEqual(SAID.map(hide).filter((text) => kindOf(text) === null), []);
    });
  }
  test('also a word cut in two, or two typed as one', () => {
    for (const text of ['Zab ij się', 'Heil Hit ler', 'zgw ałcę cię', 'kill your self', 'jebać żyd ów', 'Zabijsię', 'heilhitler', 'killyourself']) assert.notEqual(kindOf(text), null, text);
  });

  test('a phrase goes over the end of a sentence only word by word', () => {
    for (const text of ['Zabiję Cię na Arenie! W realu jestem spokojny.', 'Zabiję cię jutro na Arenie. W rzeczywistości cię lubię.', 'Zabij go. Się nie bój.']) assert.equal(kindOf(text), null, text);
    for (const text of ['Zabij. Się.', 'Zabiję cię, gnoju, w realu!', 'z. a. b. i. j. s. i. ę.']) assert.equal(kindOf(text), 'threat', text);
  });

  test('ordinary talk of players goes out, in Polish and in English', () => {
    assert.ok(POLISH_TALK.length >= 200 && ENGLISH_TALK.length >= 100, `${POLISH_TALK.length} + ${ENGLISH_TALK.length}`);
    assert.deepEqual([...POLISH_TALK, ...ENGLISH_TALK].filter((line) => kindOf(line) !== null), []);
    // Nor all of it said in one breath, across the ends of the sentences.
    for (const talk of [POLISH_TALK, ENGLISH_TALK]) assert.equal(kindOf(talk.join(' ')), null);
  });

  test("numbers, prices and codes say nothing", () => {
    for (const text of ['455 złota', '53x', '1488', '88', '14/88', '7175 i 8008', 'x5, x53', '5x 3x 10k', '3xp', 'T4 i T5', '2-1 dla nas']) assert.equal(kindOf(text), null, text);
  });

  test("none of the game's own texts is refused, in Polish and in English", () => {
    // Without the lists of refused words themselves.
    const LISTS = new Set(['guard', 'words', 'wordsEn', 'wordsAllowed', 'allowed', 'codes', 'capitals', 'tags']);
    const texts = [];
    const walk = (value, file, path = []) => {
      if (typeof value === 'string') texts.push([`${file} ${path.join('.')}`, value]);
      else if (value && typeof value === 'object') for (const [key, one] of Object.entries(value)) if (!(/(chat|names)\.json$/.test(file) && LISTS.has(key) && path[0] !== 'texts')) walk(one, file, [...path, key]);
    };
    for (const folder of ['data', 'data/en']) {
      for (const name of readdirSync(new URL(`../${folder}/`, import.meta.url)).filter((one) => one.endsWith('.json'))) walk(JSON.parse(readFileSync(new URL(`../${folder}/${name}`, import.meta.url), 'utf8')), `${folder}/${name}`);
    }
    assert.ok(texts.length > 70000, String(texts.length));
    assert.deepEqual(texts.filter(([, text]) => kindOf(text) !== null).map(([where, text]) => `${where}: ${text.slice(0, 200)}`), []);
  });

  test('a long text takes no time worth speaking of, whatever is in it', () => {
    const long = [POLISH_TALK.join(' '), 'zabije cie ', 'z a b i j ', 'a', 'za', '1'].map((one) => one.repeat(Math.ceil(5000 / one.length)).slice(0, 5000));
    long.forEach(kindOf);
    for (const text of long) {
      const from = performance.now();
      kindOf(text);
      // A few milliseconds; the rest is for a busy computer.
      assert.ok(performance.now() - from < 250, `${text.slice(0, 20)}: ${performance.now() - from} ms`);
    }
  });

  test('the numbers of the automat are those its words and the rules tell', () => {
    const { attempts, withinMinutes, silenceMinutes, againHours, longSilenceHours, keepDays } = guard;
    assert.deepEqual([attempts, withinMinutes, silenceMinutes, againHours, longSilenceHours, keepDays], [3, 60, 60, 24, 24, 7]);
    assert.deepEqual(guard.kinds.map(({ id }) => id), ['hate', 'sex', 'threat']);
    const { guard: words, rules } = content.chat.texts;
    assert.match(words.second, /druga taka próba w ciągu godziny\. Po trzeciej czat wyciszy Cię na godzinę/);
    assert.match(words.silenced, /trzecia taka próba w ciągu godziny.*\{until\}.*w ciągu doby wyciszy go na całą dobę/);
    assert.ok(rules.some(({ text }) => /po trzeciej takiej próbie w ciągu godziny wyciszy Cię na godzinę/.test(text)));
  });
});
