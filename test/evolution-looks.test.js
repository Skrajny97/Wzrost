// The looks of evolution in the Sklep Systemu's Skórki (the author,
// 2.12.2026: „Skórki powinno się móc dowolnie wyłączać i przełączać jeśli
// są kupione”, „chodzi także o te które uzyskujemy w trakcie ewolucji”):
// after its first evolution a character wears, free and at will, its
// class's look from before it or any form's of its line up to its own;
// only the look, never the class's name, stats or skills. One look at a
// time: an outfit and a look of evolution take each other off, and "Zdejmij"
// goes back to the current form's look. Others see it on the character's
// card, in the list of characters, in the Arena and in its fights. The
// page's side: evolution-looks-page.test.js.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { afterWearing, combatantView, cosmeticsOf, formLooks, formLooksView, formWorn, playerCombatant, wearBlock, wornLook } from '../src/engine/index.js';
import { content, newCharacter } from './helpers/content.js';
import { useServer } from './helpers/server.js';

// A Wojowniczka at the form `evolution` (null: before the first evolution).
const warrior = (evolution, appearance = 'female') => ({ classId: 'warrior', evolution, appearance });

describe('the looks of evolution in the engine', () => {
  test("a character has its class's look and each form of its line up to its own, none before the first evolution", () => {
    assert.deepEqual(formLooks(warrior(null), content), []);
    assert.deepEqual(formLooks(warrior('barbarian'), content), ['warrior', 'barbarian']);
    assert.deepEqual(formLooks(warrior('ravager'), content), ['warrior', 'barbarian', 'berserker', 'horde-slayer', 'ravager']);
    assert.deepEqual(formLooks({ classId: 'mage', evolution: 'archdruid' }, content), ['mage', 'arcanist', 'druid', 'archdruid']);
    // An evolution the deployment has not on: none.
    assert.deepEqual(formLooks(warrior('nope'), content), []);
    // As the Skórki tab shows them: the names for the character's look and
    // the class level each evolution came at.
    assert.deepEqual(formLooksView(warrior('ravager'), content), [
      { id: 'warrior', name: 'Wojownik', level: null },
      { id: 'barbarian', name: 'Barbarzyńca', level: 50 },
      { id: 'berserker', name: 'Berserkerka', level: 100 },
      { id: 'horde-slayer', name: 'Pogromczyni Hord', level: 200 },
      { id: 'ravager', name: 'Burzycielka', level: 300 },
    ]);
    assert.deepEqual(formLooksView(warrior('berserker', 'male'), content).map((look) => look.name), ['Wojownik', 'Barbarzyńca', 'Berserker']);
    assert.deepEqual(formLooksView(warrior(null), content), []);
  });

  test("the look worn is one of the character's own, else its current form's (none)", () => {
    const ravager = warrior('ravager');
    assert.equal(formWorn({ form: 'warrior' }, ravager, content), 'warrior');
    assert.equal(formWorn({ form: 'berserker' }, ravager, content), 'berserker');
    // Its own form's is the default, kept as none.
    assert.equal(formWorn({ form: 'ravager' }, ravager, content), null);
    // Another line's form, one not reached yet, or anything else: none.
    for (const form of ['gladiator', 'unstoppable', 'nope', 'constructor', '__proto__', 42, null, undefined]) assert.equal(formWorn({ form }, ravager, content), null, String(form));
    assert.equal(formWorn(null, ravager, content), null);
    // Before the first evolution there is no look of evolution.
    assert.equal(formWorn({ form: 'warrior' }, warrior(null), content), null);
    // A further evolution keeps it: still a form of the line.
    assert.equal(formWorn({ form: 'berserker' }, warrior('unstoppable'), content), 'berserker');
    // The Pustelnik's change of evolution to another line: the class's own
    // look stays one of the character's, the other line's form does not.
    assert.equal(formWorn({ form: 'berserker' }, warrior('arena-legend'), content), null);
    assert.equal(formWorn({ form: 'warrior' }, warrior('arena-legend'), content), 'warrior');
    // The stored state keeps a class's or an evolution's id the data has.
    assert.equal(cosmeticsOf({ form: 'berserker' }, content).form, 'berserker');
    assert.equal(cosmeticsOf({ form: 'warrior' }, content).form, 'warrior');
    for (const form of ['nope', 'constructor', 7]) assert.equal(cosmeticsOf({ form }, content).form, null, String(form));
  });

  test("a look of evolution is worn free, one of the character's own; null goes back to the current form's", () => {
    const slayer = warrior('horde-slayer');
    for (const id of ['warrior', 'barbarian', 'berserker', 'horde-slayer', null]) assert.equal(wearBlock('form', id, {}, content, slayer), null, String(id));
    for (const id of ['gladiator', 'ravager', 'mage', 'nope', 'constructor', 42, undefined]) {
      assert.deepEqual(wearBlock('form', id, {}, content, slayer), { code: 'invalid_form', message: 'Ta postać nie ma takiego wyglądu.' }, String(id));
    }
    // Before the first evolution there is none to wear.
    assert.equal(wearBlock('form', 'warrior', {}, content, warrior(null)).code, 'invalid_form');
    assert.equal(wearBlock('form', 'warrior', {}, content).code, 'invalid_form');
    // The cosmetics' places stay as they were.
    assert.equal(wearBlock('outfit', 'perun', { owned: ['perun'] }, content, slayer), null);
    assert.equal(wearBlock('outfit', 'perun', {}, content, slayer).code, 'not_owned');
  });

  test('one look at a time: an outfit takes off the look of evolution, and a look of evolution the outfit', () => {
    const slayer = warrior('horde-slayer');
    const skin = { owned: ['perun'], outfit: 'perun', form: null };
    assert.deepEqual(afterWearing('form', 'berserker', skin, slayer), { owned: ['perun'], outfit: null, form: 'berserker' });
    assert.deepEqual(afterWearing('outfit', 'perun', { owned: ['perun'], outfit: null, form: 'berserker' }, slayer), { owned: ['perun'], outfit: 'perun', form: null });
    // The current form's look is kept as none, so a further evolution shows the new form.
    assert.deepEqual(afterWearing('form', 'horde-slayer', skin, slayer), { owned: ['perun'], outfit: null, form: null });
    // "Zdejmij": back to the current form's look; an outfit taken off
    // leaves the look of evolution as it is (none).
    assert.deepEqual(afterWearing('form', null, { owned: [], outfit: null, form: 'warrior' }, slayer), { owned: [], outfit: null, form: null });
    assert.deepEqual(afterWearing('outfit', null, skin, slayer), { owned: ['perun'], outfit: null, form: null });
    // The other places neither.
    assert.deepEqual(afterWearing('frame', 'frame-gold', { owned: ['frame-gold'], form: 'warrior' }, slayer), { owned: ['frame-gold'], frame: 'frame-gold', form: 'warrior' });
    // Shown: at most one of them, an outfit before a look of evolution stored with it.
    assert.deepEqual(wornLook({ owned: ['perun'], outfit: 'perun', form: 'warrior' }, slayer, content), { outfit: 'perun', form: null });
    assert.deepEqual(wornLook({ form: 'warrior' }, slayer, content), { outfit: null, form: 'warrior' });
    assert.deepEqual(wornLook({}, slayer, content), { outfit: null, form: null });
  });

  test("the fights' figures wear it, while the form stays the character's own", () => {
    const character = { ...newCharacter('warrior', { appearance: 'female', classLevel: 210 }), evolution: 'horde-slayer', form: 'berserker' };
    const unit = playerCombatant({ character, equipped: [], name: 'Ala' }, content);
    assert.deepEqual([unit.evolution, unit.form], ['horde-slayer', 'berserker']);
    const view = combatantView(unit, 1, content);
    assert.deepEqual([view.evolution, view.form], ['horde-slayer', 'berserker']);
    // Its trait is the form's own, not the look's.
    assert.equal(unit.feat?.name, content.evolutionsById['horde-slayer'].trait.name);
    const plain = playerCombatant({ character: { ...character, form: undefined }, equipped: [], name: 'Ala' }, content);
    assert.equal('form' in plain || 'form' in combatantView(plain, 1, content), false);
  });
});

describe('the looks of evolution through the API', () => {
  const { call, db, signUp } = useServer({ FOURTH_EVOLUTION: 'on', SETTLEMENT: 'on', ARENA: 'on' });
  const cookies = {};
  const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
  const stored = async (name) => JSON.parse((await (await db()).prepare('SELECT cosmetics FROM characters WHERE name = ?').bind(name).first()).cosmetics ?? '{}');

  async function player(login, name, classId) {
    ({ cookie: cookies[login] } = await signUp(login));
    await call('POST', '/api/character', { cookie: cookies[login], body: { name, classId, appearance: 'female' } });
    await run('UPDATE characters SET level = 30, class_level = 30, tutorial = NULL WHERE name = ?', name);
  }
  const as = (login, method, path, body) => call(method, path, { cookie: cookies[login], body });
  const wear = (login, kind, id) => as(login, 'POST', '/api/cosmetics/wear', { kind, id });
  const own = async (login) => (await as(login, 'GET', '/api/character')).data.character;
  const card = async (name) => (await as('sasiadka', 'GET', `/api/profile/${name}`)).data.profile;

  beforeEach(async () => {
    await player('pogromczyni', 'Pogromczyni', 'warrior');
    await player('sasiadka', 'Sasiadka', 'mage');
    await run("UPDATE characters SET class_level = 210, evolution = 'horde-slayer' WHERE name = 'Pogromczyni'");
  });

  test("the Skórki offer the class's look and each form's, the current one worn; none before the first evolution", async () => {
    const character = await own('pogromczyni');
    assert.deepEqual(character.formLooks, [
      { id: 'warrior', name: 'Wojownik', level: null },
      { id: 'barbarian', name: 'Barbarzyńca', level: 50 },
      { id: 'berserker', name: 'Berserkerka', level: 100 },
      { id: 'horde-slayer', name: 'Pogromczyni Hord', level: 200 },
    ]);
    assert.deepEqual([character.cosmetics.form, character.cosmetics.outfit], [null, null]);
    assert.deepEqual((await own('sasiadka')).formLooks, []);
    const none = await wear('sasiadka', 'form', 'mage');
    assert.equal(none.status, 400);
    assert.deepEqual(none.data.error, { code: 'invalid_form', message: 'Ta postać nie ma takiego wyglądu.' });
  });

  test('a look of evolution is worn and taken off for free, and others see it; the form stays the same', async () => {
    const before = await own('pogromczyni');
    const worn = await wear('pogromczyni', 'form', 'berserker');
    assert.equal(worn.status, 200, JSON.stringify(worn.data));
    const after = worn.data.character;
    assert.equal(after.cosmetics.form, 'berserker');
    assert.equal((await stored('Pogromczyni')).form, 'berserker');
    // Only the look: the class's name, the form, the stats and the points stay.
    assert.deepEqual(
      [after.className, after.evolution.current.id, after.systemPoints, after.maxHp, Object.keys(after.skills)],
      [before.className, 'horde-slayer', before.systemPoints, before.maxHp, Object.keys(before.skills)],
    );
    // Its card, as another player sees it, and the list of its account's characters.
    const seen = await card('Pogromczyni');
    assert.deepEqual([seen.form, seen.evolution, seen.className, seen.outfit], ['berserker', 'horde-slayer', 'Pogromczyni Hord', null]);
    const listed = (await as('pogromczyni', 'GET', '/api/characters')).data.characters.find((one) => one.name === 'Pogromczyni');
    assert.deepEqual([listed.form, listed.evolution], ['berserker', 'horde-slayer']);
    // Its class's own look from before the first evolution.
    assert.equal((await wear('pogromczyni', 'form', 'warrior')).data.character.cosmetics.form, 'warrior');
    assert.equal((await card('Pogromczyni')).form, 'warrior');
    // "Zdejmij": back to the current form's look.
    assert.equal((await wear('pogromczyni', 'form', null)).data.character.cosmetics.form, null);
    assert.equal((await card('Pogromczyni')).form, null);
    // The current form's, worn, is kept as none.
    await wear('pogromczyni', 'form', 'barbarian');
    assert.equal((await wear('pogromczyni', 'form', 'horde-slayer')).data.character.cosmetics.form, null);
    assert.equal((await stored('Pogromczyni')).form, null);
    // Never a look of another line, nor of a form not reached yet.
    for (const id of ['gladiator', 'ravager', 'mage', 42]) {
      const refused = await wear('pogromczyni', 'form', id);
      assert.equal(refused.status, 400, String(id));
      assert.equal(refused.data.error.code, 'invalid_form');
    }
    // Wearing costs nothing.
    assert.equal((await own('pogromczyni')).systemPoints, before.systemPoints);
  });

  test('one look at a time: an outfit and a look of evolution take each other off', async () => {
    await run("UPDATE characters SET system_points = 800 WHERE name = 'Pogromczyni'");
    assert.equal((await as('pogromczyni', 'POST', '/api/cosmetics/buy', { id: 'perun' })).status, 200);
    await wear('pogromczyni', 'form', 'berserker');
    const skin = (await wear('pogromczyni', 'outfit', 'perun')).data.character.cosmetics;
    assert.deepEqual([skin.outfit, skin.form], ['perun', null]);
    assert.deepEqual([(await card('Pogromczyni')).outfit, (await card('Pogromczyni')).form], ['perun', null]);
    const look = (await wear('pogromczyni', 'form', 'barbarian')).data.character.cosmetics;
    assert.deepEqual([look.outfit, look.form], [null, 'barbarian']);
    // The current form's "Załóż" takes the outfit off too.
    await wear('pogromczyni', 'outfit', 'perun');
    const current = (await wear('pogromczyni', 'form', 'horde-slayer')).data.character.cosmetics;
    assert.deepEqual([current.outfit, current.form, current.owned], [null, null, ['perun']]);
    // A purchase keeps the look worn.
    await wear('pogromczyni', 'form', 'warrior');
    await run("UPDATE characters SET system_points = 300 WHERE name = 'Pogromczyni'");
    assert.equal((await as('pogromczyni', 'POST', '/api/cosmetics/buy', { id: 'frame-gold' })).data.character.cosmetics.form, 'warrior');
  });

  test("a further evolution keeps an earlier form's look; another line's form ends with the Pustelnik's change", async () => {
    await wear('pogromczyni', 'form', 'berserker');
    await run("UPDATE characters SET class_level = 310, evolution = 'ravager' WHERE name = 'Pogromczyni'");
    const further = await own('pogromczyni');
    assert.equal(further.cosmetics.form, 'berserker');
    assert.deepEqual(further.formLooks.map((look) => look.id), ['warrior', 'barbarian', 'berserker', 'horde-slayer', 'ravager']);
    // Another line's third form: its own looks, the current one's worn.
    await run("UPDATE characters SET class_level = 210, evolution = 'arena-legend' WHERE name = 'Pogromczyni'");
    const changed = await own('pogromczyni');
    assert.equal(changed.cosmetics.form, null);
    assert.deepEqual(changed.formLooks.map((look) => look.id), ['warrior', 'gladiator', 'arena-champion', 'arena-legend']);
    assert.equal((await card('Pogromczyni')).form, null);
  });

  test("the Arena's rival and the duel's figure wear the look", async () => {
    await wear('pogromczyni', 'form', 'warrior');
    const arena = await as('sasiadka', 'GET', '/api/settlement/arena');
    assert.equal(arena.status, 200, JSON.stringify(arena.data).slice(0, 300));
    const rival = arena.data.arena.rivals.find((one) => one.name === 'Pogromczyni');
    assert.deepEqual([rival.form, rival.evolution, rival.className], ['warrior', 'horde-slayer', 'Pogromczyni Hord']);
    const fought = await as('sasiadka', 'POST', '/api/settlement/arena/fight', { rivalId: rival.id });
    assert.equal(fought.status, 200, JSON.stringify(fought.data).slice(0, 300));
    const [figure] = fought.data.fight.fight.enemies;
    assert.deepEqual([figure.form, figure.evolution, figure.name], ['warrior', 'horde-slayer', 'Pogromczyni']);
    assert.equal('form' in fought.data.fight.fight.allies[0], false);
  });
});
