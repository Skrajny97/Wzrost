// @ts-check
// How a character's HP grows with its level (balance.statRule.hpGrowth, since
// 26.12.2026, in place of the Arena's own tempo; the author: „Nie może być
// tak, że Arena ma jakieś specjalne zasady, wszystko musi być takie samo
// wszędzie”): as many times more HP as the creatures of that level strike
// harder, so an exploration goes as before it and a duel lasts a few rounds;
// the Moc leaves it out; and the HP kept in the database grows with it once
// (migrations/0344_hp_grown.sql).

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { describe, test } from 'node:test';

import { classLevelRate, combatValues, exactPower, hpGrowth, monsterCombatant, playerCombatant } from '../src/engine/index.js';
import { playerOf } from '../tools/difficulty-sim.mjs';
import { content } from './helpers/content.js';

const { balance } = content;
// The game with another table.
const withGrowth = (/** @type {number[][]} */ curve) => ({ ...content, balance: { ...balance, statRule: { ...balance.statRule, hpGrowth: curve } } });
const flat = withGrowth([[1, 1]]);
const fighter = (/** @type {string} */ classId, /** @type {number} */ level) => ({ ...playerOf('realistic', classId, level, content, 0), name: 'Ala' });

describe('the HP grown by the level', () => {
  test('the table: ×1 up to the 75th level, never less at a higher level, straight between two of its levels and as its last past it', () => {
    const curve = balance.statRule.hpGrowth;
    assert.deepEqual(curve[0], [75, 1]);
    assert.equal(hpGrowth(1, balance), 1);
    assert.equal(hpGrowth(75, balance), 1);
    assert.equal(hpGrowth(1000, balance), curve.at(-1)[1]);
    for (let i = 1; i < curve.length; i++) {
      const [[fromLevel, from], [toLevel, to]] = [curve[i - 1], curve[i]];
      assert.ok(toLevel > fromLevel && to >= from, 'the table goes up by level');
      assert.ok(Math.abs(hpGrowth((fromLevel + toLevel) / 2, balance) - (from + to) / 2) < 1e-9);
    }
  });

  test("Witalność's words name the level from which each next one raises all the HP", () => {
    const read = (/** @type {string} */ path) => JSON.parse(readFileSync(new URL(`../data/${path}`, import.meta.url), 'utf8'));
    const [from] = balance.statRule.hpGrowth[0];
    const own = read('stats.json').find((/** @type {{ id: string }} */ stat) => stat.id === 'vitality').combat;
    assert.ok(own.includes(`od ${from}. poziomu każdy następny podnosi całe maks. HP`), own);
    assert.ok(read('en/stats.json').vitality.combat.includes(`from level ${from} each next one raises all of your max HP`));
  });

  test('every character has as many times more HP as the creatures of its level strike harder, and the Moc leaves the growth out', () => {
    for (const level of [40, 75, 100, 180, 260, 400, 500]) {
      const growth = hpGrowth(level, balance);
      for (const { id: classId } of content.classes) {
        const one = fighter(classId, level);
        const [grown, plain] = [content, flat].map((game) => playerCombatant(one, game));
        assert.ok(Math.abs(grown.maxHp - plain.maxHp * growth) <= growth, `${classId} at ${level}: ${plain.maxHp} → ${grown.maxHp}`);
        assert.ok(grown.weapon.min === plain.weapon.min && grown.weapon.max === plain.weapon.max && grown.damageScale === plain.damageScale, 'its blows as they were');
        // (A shield made of mana and the summons called out of it do not grow
        // with the HP, so against blows that do they weigh less in the Moc.)
        const [values, plainly] = [content, flat].map((game) => combatValues(one.character, one.equipped, game));
        const [now, before] = [exactPower(values, content), exactPower(plainly, flat)];
        const ofMana = Boolean(values.shield || values.guard);
        assert.ok(ofMana ? now <= before * 1.001 : Math.abs(now / before - 1) < 0.001, `${classId} at ${level}: Moc ${before} → ${now}`);
      }
      const [harder, beast] = [content, flat].map((game) => monsterCombatant({ monsterId: 'boar', level }, game));
      assert.ok(Math.abs(harder.weapon.max / beast.weapon.max - growth) < 1e-9, `a boar at ${level}`);
      assert.equal(harder.maxHp, beast.maxHp);
    }
  });

  test('the Statystyki say of a class level the HP it really adds, grown by the level too, and the same mana at every level (classLevelRate)', () => {
    for (const [classId, evolution, classLevel] of /** @type {[string, string | null, number][]} */ ([...content.classes.map((/** @type {{ id: string }} */ one) => [one.id, null, 45]), ['mage', 'arcanist', 60], ['mage', 'druid', 120], ['cleric', 'saint', 230], ['warrior', 'colossus', 230], ['shadow', 'lich', 230]])) {
      const at = (/** @type {number} */ level, game = content) => classLevelRate({ classId, evolution, level, classLevel, points: {}, skills: {}, position: content.classesById[classId].position }, game);
      for (const level of [60, 110, 300, 500]) {
        const [now, later] = [classLevel, classLevel + 20].map((one) => playerCombatant({ character: { classId, evolution, level, classLevel: one, points: {}, skills: {}, position: content.classesById[classId].position }, equipped: [], name: 'Ala' }, content).maxHp);
        const [said, plain, growth] = [at(level), at(level, flat), hpGrowth(level, balance)];
        assert.ok(Math.abs((later - now) / 20 - said.hp) <= 1.1, `${evolution ?? classId} at ${level}: +${said.hp} HP said, a class level adds ${(later - now) / 20}`);
        assert.ok(Math.abs(said.hp - plain.hp * growth) <= growth + 1, `${evolution ?? classId} at ${level}: +${said.hp} HP, without the growth +${plain.hp}`);
        assert.equal(said.mana, at(60).mana);
      }
    }
  });

  test('the HP kept in the database grows by the same table, so nobody wakes up wounded: a character’s, an exploration’s under way and a defender’s bar of a Podbój', () => {
    const folder = new URL('../migrations/', import.meta.url);
    const files = readdirSync(folder).filter((name) => name.endsWith('.sql')).sort();
    const at = files.indexOf('0344_hp_grown.sql');
    const read = (/** @type {string} */ name) => readFileSync(new URL(name, folder), 'utf8');
    const db = new DatabaseSync(':memory:');
    for (const file of files.slice(0, at)) db.exec(read(file));
    db.exec('PRAGMA foreign_keys = OFF');
    // Rows with the columns that matter here, the rest filled in by their types.
    const row = (/** @type {string} */ table, /** @type {Record<string, any>} */ values) => {
      const columns = /** @type {{ name: string, type: string, notnull: number, dflt_value: any, pk: number }[]} */ (/** @type {unknown} */ (db.prepare('SELECT * FROM pragma_table_info(?)').all(table)));
      const full = Object.fromEntries(columns.filter((one) => one.notnull && one.dflt_value === null && !one.pk).map((one) => [one.name, one.type === 'TEXT' ? `x${values.id ?? values.character_id ?? ''}` : 0]));
      Object.assign(full, values);
      db.prepare(`INSERT INTO ${table} (${Object.keys(full).join(', ')}) VALUES (${Object.keys(full).map(() => '?').join(', ')})`).run(...Object.values(full));
    };
    const levels = [1, 74, 75, 76, 88, 100, 101, 137, 150, 163, 200, 249, 250, 275, 300, 333, 400, 444, 500];
    levels.forEach((level, index) => {
      const id = index + 1;
      row('characters', { id, name: `One${id}`, name_key: `one${id}`, level, hp: 1000 + index, version: 7 });
      row('activities', { character_id: id, kind: 'hunt', hp_at_start: 900 + index });
      row('hunt_runs', { character_id: id, seed: 'seed', hunt: JSON.stringify({ hpStart: 900 + index, hpEnd: 400 + index, maxHp: 1200 + index, fights: [{ units: [{ maxHp: 1200 + index }] }], gold: 5 }) });
      row('conquest_defenders', { territory_id: 1, tenure: 1, character_id: id, place: id, card_hp: index % 2 ? 1200 + index : null });
      row('conquest_defender_bars', { territory_id: 1, tenure: 1, guild_id: 1, defender_id: id, max_hp: 1200 + index, hp: 300 + index });
    });
    // An exploration kept without its end is left alone.
    row('hunt_runs', { character_id: 99, seed: 'seed', hunt: '{}' });
    db.exec(read(files[at]));
    const one = (/** @type {string} */ sql, /** @type {number} */ id) => /** @type {Record<string, any>} */ (db.prepare(sql).get(id));
    levels.forEach((level, index) => {
      const id = index + 1;
      const grown = (/** @type {number} */ hp) => Math.round(hp * hpGrowth(level, balance));
      const near = (/** @type {number} */ is, /** @type {number} */ hp) => assert.ok(Math.abs(is - grown(hp)) <= 1, `level ${level}: ${hp} → ${is}, not ${grown(hp)}`);
      const character = one('SELECT hp, version FROM characters WHERE id = ?', id);
      near(character.hp, 1000 + index);
      assert.equal(character.version, level > 75 ? 8 : 7);
      near(one('SELECT hp_at_start AS hp FROM activities WHERE character_id = ?', id).hp, 900 + index);
      const hunt = JSON.parse(one('SELECT hunt FROM hunt_runs WHERE character_id = ?', id).hunt);
      near(hunt.hpStart, 900 + index);
      near(hunt.hpEnd, 400 + index);
      near(hunt.maxHp, 1200 + index);
      assert.deepEqual([hunt.gold, hunt.fights], [5, [{ units: [{ maxHp: 1200 + index }] }]]);
      const card = one('SELECT card_hp AS hp FROM conquest_defenders WHERE character_id = ?', id).hp;
      if (index % 2) near(card, 1200 + index);
      else assert.equal(card, null);
      const bar = one('SELECT max_hp, hp FROM conquest_defender_bars WHERE defender_id = ?', id);
      near(bar.max_hp, 1200 + index);
      near(bar.hp, 300 + index);
    });
    assert.equal(one('SELECT hunt FROM hunt_runs WHERE character_id = ?', 99).hunt, '{}');
    assert.equal(/** @type {any} */ (db.prepare("SELECT COUNT(*) AS found FROM sqlite_master WHERE name LIKE 'hp_grown%'").get()).found, 0);
    db.close();
  });
});
