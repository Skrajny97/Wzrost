// The names the game does not allow (src/engine/names.js, data/names.json;
// the author, 22.12.2026: „spróbuj zrobić cenzurę na takie”): what is
// refused and why, and what must never be, among them every name of the
// game's own.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { blockedName, refusedNameKind } from '../src/engine/index.js';
import { contentIn } from '../src/server/content.js';
import { loadData } from '../tools/validate-data.mjs';
import { content } from './helpers/content.js';
import { ORDINARY, ORDINARY_TAGS } from './helpers/ordinary-names.js';

describe('the filter of names', () => {
  test('criminal ideologies and organizations, their leaders, signs and codes', () => {
    for (const name of ['III Rzesza', '3 Rzesza', '3Rzesza', 'IIIRzesza', '111 Rzesza', 'Trzecia Rzesza', 'Żołnierze III Rzeszy', 'Third Reich', 'Hitler', 'H1tl3r', 'Mały Hitlerek', 'Waffen SS', 'WaffenSS', 'SS', 'SS-Man', 'Sieg Heil', 'sieg-heil', 'Gestapo', 'Super Nazi', 'SuperNazi', '1488', 'Tomek1488', '14 88', 'HH88', 'KKK', 'K K K', 'NKWD', 'ISIS']) {
      assert.equal(refusedNameKind(name, content), 'terror', name);
    }
  });

  test('slurs', () => {
    for (const name of ['Pedał', 'Czarnuch', 'Faggot', 'Nigga', 'Zgraja Pedałów']) assert.equal(refusedNameKind(name, content), 'hate', name);
  });

  test('vulgar words in their forms, in Polish and in English', () => {
    for (const name of ['Obsrane Jaja', 'obsrane jaja', 'Zesrany Ork', 'Zasraniec', 'Gówno', 'GÓWNIARZ', 'Dupa', 'Dupa12', 'xXDupaXx', 'Grubadupa', 'Kutas', 'Cipka', 'Ruchacz', 'Spocone Jaja', 'Kurwa', 'Skurwiel', 'Zjeb', 'Asshole', 'Big Dick', 'Whore', 'Fuck']) {
      assert.equal(refusedNameKind(name, content), 'vulgar', name);
    }
  });

  // The author, 1.01.2027: „czemu filtr nie wyłapuje takich nazw jak "fjut" czy "cipcia"?
  // powinien nie pozwalać takich zakladac postaci”.
  test('their diminutives, and words written with other letters', () => {
    for (const name of ['fjut', 'Fjut', 'FJUTEK', 'Stary Fiut', 'Cipcia', 'cipcia', 'Super Cipcia', 'mojacipcia', 'Cipuleńka', 'Cipuszka', 'Dupencja', 'dupodajka', 'Siusiak', 'Pindol', 'Burdelmama', 'Lachociąg', 'Wal Konia', 'Sukinsyn', 'Erekcja', 'Napletek']) {
      assert.equal(refusedNameKind(name, content), 'vulgar', name);
    }
    for (const name of ['Cjpka', 'Pjzda', 'kvtas', 'Kvrwa', 'Dzivka', 'Qtas', 'Qrwa', 'Doopa', 'Dooopcia', 'Hooj', 'Chooj', 'Fvck', 'Cvnt', 'Pvssy', 'Kootas Wielki']) assert.equal(refusedNameKind(name, content), 'vulgar', name);
    assert.equal(refusedNameKind('Hjtler', content), 'terror');
    assert.equal(refusedNameKind('Njgga', content), 'hate');
  });

  test('also hidden behind digits, look-alikes, doubled letters or signs between', () => {
    for (const name of ['Dup4', 'duuupa', 'd u p a', 'du pa', 'D-u_p\'a', 'gó wno', 'G0wn0', 'Kur wa', 'kuuurwa', 'Ѕhit', 'Нitler', '5raka', 'Ｄｕｐａ']) assert.equal(blockedName(name, content), true, name);
  });

  test("a guild's tag may not be a code of two or three signs, which elsewhere say nothing", () => {
    for (const tag of ['SS', 'SA', '88', '1488', 'HH88', 'KKK', 'ISIS', 'DUPA', 'CIPA', 'NAZI']) assert.equal(blockedName(tag, content, { tag: true }), true, tag);
    for (const tag of ORDINARY_TAGS) assert.equal(blockedName(tag, content, { tag: true }), false, tag);
  });

  test('ordinary names and words, those too that hold a piece of a refused one', () => {
    assert.ok(ORDINARY.length > 500);
    assert.deepEqual(ORDINARY.filter((name) => blockedName(name, content)), []);
  });

  test("none of the game's own names, in Polish and in English", () => {
    const names = new Set();
    // Every `name` of the data and each list of names, short enough for one.
    const walk = (value, key = '') => {
      if (typeof value === 'string') {
        if (/name|generated|tag$/i.test(key) && value.length <= 40 && !value.includes('{')) names.add(value);
      } else if (value && typeof value === 'object') {
        for (const [own, one] of Object.entries(value)) walk(one, Array.isArray(value) ? key : key && /names?$|generated/i.test(key) ? key : own);
      }
    };
    const { names: rules, ...data } = loadData();
    walk(data);
    walk(rules.guilds);
    walk(contentIn('en').monsters);
    walk(contentIn('en').regions);
    walk(contentIn('en').itemBases);
    assert.ok(names.size > 2500, `only ${names.size} names found`);
    assert.deepEqual([...names].filter((name) => blockedName(name, content)), []);
  });

  test('the names the System gives, neutral or drawn, are allowed', () => {
    const { placeholders, guilds } = content.names;
    const { generated } = content.chat.names;
    for (const name of [placeholders.character.replace('{id}', '12345'), placeholders.guild.replace('{id}', '123'), ...generated.female, ...generated.male, ...guilds.map((one) => one.name)]) {
      assert.equal(blockedName(name, content), false, name);
      assert.match(name, /^\p{L}[\p{L}\d ]{1,19}$/u, name);
    }
    for (const { tag } of guilds) assert.equal(blockedName(tag, content, { tag: true }), false, tag);
    assert.equal(new Set(guilds.map((one) => one.tag)).size, guilds.length);
  });
});
