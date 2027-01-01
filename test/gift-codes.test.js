// Gift codes (data/gift-codes.json): a code typed in the settings gives its
// rewards once per account until it ends.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { createHash } from 'node:crypto';

import { faintPenalty, giftCodeOf, giftMovePair, giftRewardsText, giftXp, itemName, normalCode, sellPrice, withGiftResources, xpToNext } from '../src/engine/index.js';
import { characterKey, looseKey, moveGiftRewards, returnGiftItems, usedCodes } from '../src/server/gift-codes.js';
import { content } from './helpers/content.js';
import { progressionBefore } from './helpers/curve-before.js';
import { useServer } from './helpers/server.js';

const tester = content.giftCodes.find((gift) => gift.id === 'testers-2026-11');
const before = Date.parse('2026-10-30T12:00:00+01:00');

describe('gift codes in the engine', () => {
  test('the testers\' code gives what the author asked for, until the end of 12 November in Warsaw', () => {
    assert.equal(tester.code, 'JESTEMTESTEREM');
    assert.deepEqual(tester.rewards, { systemPoints: 100, timePoints: 100, gold: 1000, resources: { wood: 100, stone: 100, 'iron-ore': 100 } });
    assert.deepEqual(Object.keys(tester.rewards.resources).sort(), content.resources.map((resource) => resource.id).sort());
    assert.equal(giftCodeOf('JESTEMTESTEREM', Date.parse('2026-11-12T23:59:00+01:00'), [], content).gift, tester);
    assert.equal(giftCodeOf('JESTEMTESTEREM', Date.parse('2026-11-13T00:00:00+01:00'), [], content).reason, 'expired');
  });

  test('JAJKO gives everybody 30 Punkty Systemu and 20 000 złota for the sieges cut short, to the end of 10 January in Warsaw', () => {
    const egg = content.giftCodes.find((gift) => gift.id === 'guild-keeper-2027-01');
    assert.deepEqual([egg.code, egg.for, egg.rewards], ['JAJKO', undefined, { systemPoints: 30, gold: 20000 }]);
    assert.equal(giftCodeOf('jajko', Date.parse('2027-01-01T15:30:00+01:00'), [], content).gift, egg);
    assert.equal(giftCodeOf('JAJKO', Date.parse('2027-01-10T23:59:00+01:00'), [], content).gift, egg);
    assert.equal(giftCodeOf('JAJKO', Date.parse('2027-01-11T00:00:00+01:00'), [], content).reason, 'expired');
    assert.equal(giftCodeOf('JAJKO', Date.parse('2027-01-02T12:00:00+01:00'), ['guild-keeper-2027-01'], content).reason, 'used');
  });

  test('TIGER gives 500 Punkty Systemu from 3 November to the end of 16 November in Warsaw (756 B: a week longer)', () => {
    const tiger = content.giftCodes.find((gift) => gift.id === 'tiger-2026-11');
    assert.equal(tiger.code, 'TIGER');
    assert.deepEqual(tiger.rewards, { systemPoints: 500 });
    assert.equal(giftCodeOf('tiger', Date.parse('2026-11-03T00:00:00+01:00'), [], content).gift, tiger);
    assert.equal(giftCodeOf('TIGER', Date.parse('2026-11-16T23:59:00+01:00'), [], content).gift, tiger);
    assert.equal(giftCodeOf('TIGER', Date.parse('2026-11-17T00:00:00+01:00'), [], content).reason, 'expired');
    assert.equal(giftCodeOf('TIGER', Date.parse('2026-11-05T12:00:00+01:00'), ['tiger-2026-11'], content).reason, 'used');
    assert.equal(giftCodeOf('TIGER', Date.parse('2026-11-05T12:00:00+01:00'), ['testers-2026-11'], content).gift, tiger);
    assert.equal(giftRewardsText(tiger.rewards, content), 'Punkty Systemu +500');
  });

  test('50 gives 50 Punkty Systemu, 100 Punktów Czasu and 5000 złota, to the end of 4 December in Warsaw', () => {
    const fifty = content.giftCodes.find((gift) => gift.id === 'fifty-accounts-2026-11');
    assert.equal(fifty.code, '50');
    assert.deepEqual(fifty.rewards, { systemPoints: 50, timePoints: 100, gold: 5000 });
    assert.equal(giftCodeOf('50', Date.parse('2026-11-07T18:00:00+01:00'), [], content).gift, fifty);
    assert.equal(giftCodeOf('50', Date.parse('2026-12-04T23:59:00+01:00'), [], content).gift, fifty);
    assert.equal(giftCodeOf('50', Date.parse('2026-12-05T00:00:00+01:00'), [], content).reason, 'expired');
  });

  test('100 gives 10 Punkty Systemu, 100 Punktów Czasu and 1000 złota, to the end of 5 December in Warsaw', () => {
    const hundred = content.giftCodes.find((gift) => gift.id === 'hundred-characters-2026-11');
    assert.equal(hundred.code, '100');
    assert.deepEqual(hundred.rewards, { systemPoints: 10, timePoints: 100, gold: 1000 });
    assert.equal(giftCodeOf('100', Date.parse('2026-11-08T09:00:00+01:00'), [], content).gift, hundred);
    assert.equal(giftCodeOf('100', Date.parse('2026-12-05T23:59:00+01:00'), [], content).gift, hundred);
    assert.equal(giftCodeOf('100', Date.parse('2026-12-06T00:00:00+01:00'), [], content).reason, 'expired');
  });

  test('1111 works on 11 November in Warsaw only, and is unknown before', () => {
    const eleven = content.giftCodes.find((gift) => gift.id === 'eleven-eleven-2026');
    assert.equal(eleven.code, '1111');
    assert.deepEqual(eleven.rewards, { systemPoints: 11, timePoints: 111, gold: 1111 });
    assert.equal(giftCodeOf('1111', Date.parse('2026-11-10T23:59:00+01:00'), [], content).reason, 'unknown');
    assert.equal(giftCodeOf('11-11', Date.parse('2026-11-11T00:00:00+01:00'), [], content).gift, eleven);
    assert.equal(giftCodeOf('1111', Date.parse('2026-11-11T23:59:00+01:00'), [], content).gift, eleven);
    assert.equal(giftCodeOf('1111', Date.parse('2026-11-12T00:00:00+01:00'), [], content).reason, 'expired');
    assert.equal(giftCodeOf('1111', Date.parse('2026-11-11T12:00:00+01:00'), ['eleven-eleven-2026'], content).reason, 'used');
  });

  test('case, spaces and dashes do not matter; an unknown code, an ended one and one taken already give nothing', () => {
    assert.equal(normalCode(' jestem-testerem '), 'JESTEMTESTEREM');
    assert.equal(giftCodeOf('Jestem Testerem', before, [], content).gift, tester);
    assert.equal(giftCodeOf('NIEMATAKIEGO', before, [], content).reason, 'unknown');
    assert.equal(giftCodeOf('', before, [], content).reason, 'unknown');
    assert.equal(giftCodeOf('JESTEMTESTEREM', before, ['testers-2026-11'], content).reason, 'used');
  });

  // The key of a name as the server works it out (characterKey).
  const key = (name) => createHash('sha256').update(name.normalize('NFC').trim().toLocaleLowerCase('pl')).digest('hex');

  test('the server keys a name by its SHA-256 in small letters, so the data never holds the name', async () => {
    assert.equal(await characterKey('Testowa'), key('Testowa'));
    assert.equal(await characterKey(' TESTOWA '), key('testowa'));
    assert.equal(await characterKey('Żółw'), key('żółw'));
  });

  test('a code given to one character is unknown to the others, and the same code can go to several characters', () => {
    const at = Date.parse('2026-11-05T12:00:00+01:00');
    const mine = { id: 'pc-test-a', code: 'PC', for: key('Testowa'), until: '2026-11-17T00:00:00+01:00', rewards: { timePoints: 60 } };
    const theirs = { ...mine, id: 'pc-test-b', for: key('Inna') };
    const world = { ...content, giftCodes: [mine, theirs] };
    assert.equal(giftCodeOf('pc', at, [], world, key('Testowa')).gift, mine);
    assert.equal(giftCodeOf('pc', at, [], world, key('Inna')).gift, theirs);
    assert.equal(giftCodeOf('pc', at, [], world, key('Ktoś')).reason, 'unknown');
    assert.equal(giftCodeOf('pc', at, [], world, null).reason, 'unknown');
    assert.equal(giftCodeOf('pc', at, ['pc-test-a'], world, key('Testowa')).reason, 'used');
    assert.equal(giftCodeOf('pc', Date.parse('2026-11-17T00:00:00+01:00'), [], world, key('Testowa')).reason, 'expired');
  });

  test('PC gives 60 Punkty Czasu to one chosen character only, until the end of 16 November in Warsaw', () => {
    const pc = content.giftCodes.find((gift) => gift.id === 'pc-2026-11-03-a');
    assert.equal(pc.code, 'PC');
    assert.match(pc.for, /^[0-9a-f]{64}$/);
    assert.deepEqual(pc.rewards, { timePoints: 60 });
    assert.equal(pc.until, '2026-11-17T00:00:00+01:00');
    assert.equal(giftRewardsText(pc.rewards, content), 'Punkty Czasu +60');
    // Every code for one character is keyed, never named.
    for (const gift of content.giftCodes.filter((each) => each.for)) assert.match(gift.for, /^[0-9a-f]{64}$/);
    assert.equal(giftCodeOf('PC', Date.parse('2026-11-05T12:00:00+01:00'), [], content, key('Kodowiec')).reason, 'unknown');
  });

  test('KAWA50, KAWA150 and KAWA100 give their Punkty Systemu once, each to one character only, until the end of 10 December in Warsaw', () => {
    // The author, 10.11.2026: one-time codes for the players who bought
    // him a coffee; the data keeps their names' keys only.
    for (const [id, code, points] of [
      ['coffee-2026-11-a', 'KAWA50', 50],
      ['coffee-2026-11-b', 'KAWA150', 150],
      ['coffee-2026-11-c', 'KAWA100', 100],
    ]) {
      const gift = content.giftCodes.find((each) => each.id === id);
      assert.equal(gift.code, code);
      assert.match(gift.for, /^[0-9a-f]{64}$/);
      assert.deepEqual(gift.rewards, { systemPoints: points });
      assert.equal(gift.until, '2026-12-11T00:00:00+01:00');
      assert.equal(giftCodeOf(code.toLowerCase(), Date.parse('2026-12-10T23:59:00+01:00'), [], content, gift.for).gift, gift);
      assert.equal(giftCodeOf(code, Date.parse('2026-12-11T00:00:00+01:00'), [], content, gift.for).reason, 'expired');
      assert.equal(giftCodeOf(code, Date.parse('2026-11-11T12:00:00+01:00'), [id], content, gift.for).reason, 'used');
      assert.equal(giftCodeOf(code, Date.parse('2026-11-11T12:00:00+01:00'), [], content, key('Kodowiec')).reason, 'unknown');
    }
  });

  test('CIASTKA gives 100 Punktów Systemu, 100 Punktów Czasu and 2000 złota once, to one character only, until the end of 15 December in Warsaw', () => {
    // The author, 15.11.2026: a code for one player; the data keeps the
    // name's key only.
    const gift = content.giftCodes.find((each) => each.id === 'cookies-2026-11');
    assert.equal(gift.code, 'CIASTKA');
    assert.match(gift.for, /^[0-9a-f]{64}$/);
    assert.deepEqual(gift.rewards, { systemPoints: 100, timePoints: 100, gold: 2000 });
    assert.equal(giftRewardsText(gift.rewards, content), 'Punkty Systemu +100, Punkty Czasu +100, złoto +2000');
    assert.equal(giftCodeOf('ciastka', Date.parse('2026-12-15T23:59:00+01:00'), [], content, gift.for).gift, gift);
    assert.equal(giftCodeOf('CIASTKA', Date.parse('2026-12-16T00:00:00+01:00'), [], content, gift.for).reason, 'expired');
    assert.equal(giftCodeOf('CIASTKA', Date.parse('2026-11-16T12:00:00+01:00'), ['cookies-2026-11'], content, gift.for).reason, 'used');
    assert.equal(giftCodeOf('CIASTKA', Date.parse('2026-11-16T12:00:00+01:00'), [], content, key('Kodowiec')).reason, 'unknown');
  });

  test('KAWA1000 gives 1000 Punktów Systemu once, to one character only, until the end of 16 December in Warsaw', () => {
    // The author, 16.11.2026: a one-time code for one player; the data keeps
    // the name's key only.
    const gift = content.giftCodes.find((each) => each.id === 'coffee-2026-11-e');
    assert.equal(gift.code, 'KAWA1000');
    assert.match(gift.for, /^[0-9a-f]{64}$/);
    assert.deepEqual(gift.rewards, { systemPoints: 1000 });
    assert.equal(giftRewardsText(gift.rewards, content), 'Punkty Systemu +1000');
    assert.equal(giftCodeOf('kawa1000', Date.parse('2026-12-16T23:59:00+01:00'), [], content, gift.for).gift, gift);
    assert.equal(giftCodeOf('KAWA1000', Date.parse('2026-12-17T00:00:00+01:00'), [], content, gift.for).reason, 'expired');
    assert.equal(giftCodeOf('KAWA1000', Date.parse('2026-11-16T18:00:00+01:00'), ['coffee-2026-11-e'], content, gift.for).reason, 'used');
    assert.equal(giftCodeOf('KAWA1000', Date.parse('2026-11-16T18:00:00+01:00'), [], content, key('Kodowiec')).reason, 'unknown');
  });

  test('DISCORD100 gives 100 Punktów Systemu and 100 Punktów Czasu once, to the winner of the first Discord draw only, until the end of 17 December in Warsaw', () => {
    // The author, 16.11.2026: the draw ends on 17 November at 18:16 and the
    // winner's name comes then; until it does, the key is nobody's name, so
    // the code works for no character.
    const gift = content.giftCodes.find((each) => each.id === 'discord-2026-11');
    assert.equal(gift.code, 'DISCORD100');
    assert.match(gift.for, /^[0-9a-f]{64}$/);
    assert.deepEqual(gift.rewards, { systemPoints: 100, timePoints: 100 });
    assert.equal(giftRewardsText(gift.rewards, content), 'Punkty Systemu +100, Punkty Czasu +100');
    assert.equal(giftCodeOf('discord100', Date.parse('2026-12-17T23:59:00+01:00'), [], content, gift.for).gift, gift);
    assert.equal(giftCodeOf('DISCORD100', Date.parse('2026-12-18T00:00:00+01:00'), [], content, gift.for).reason, 'expired');
    assert.equal(giftCodeOf('DISCORD100', Date.parse('2026-11-17T19:00:00+01:00'), ['discord-2026-11'], content, gift.for).reason, 'used');
    assert.equal(giftCodeOf('DISCORD100', Date.parse('2026-11-17T19:00:00+01:00'), [], content, key('Kodowiec')).reason, 'unknown');
  });

  test('ECHA gives back to one character the XP a faint took on a trip that went without its pact\'s echoes, with the levels it brings', () => {
    // The author, 2.12.2026: „możesz wrócić graczowi z tym problemem exp”.
    // 6 646 639 was the most a faint took at level 254 (half its level's XP
    // without its doubling from the 250th, a quarter of the level, as since
    // #471 again) on the curve of then, before the smooth one of #461 (with
    // its late levels' slowdown, test/helpers/curve-before.js).
    const then = { ...content, balance: { ...content.balance, progression: progressionBefore(content.balance.progression, { late: true, checkpoint: true }) } };
    const gift = content.giftCodes.find((each) => each.id === 'echoes-xp-2026-12');
    assert.equal(gift.code, 'ECHA');
    assert.match(gift.for, /^[0-9a-f]{64}$/);
    assert.deepEqual(gift.rewards, { xp: 6646639 });
    assert.equal(faintPenalty(254, 1e12, then), 6646639);
    assert.equal(giftRewardsText(gift.rewards, content), 'XP postaci +6\u00a0646\u00a0639');
    assert.equal(giftCodeOf('echa', Date.parse('2026-12-16T23:59:00+01:00'), [], content, gift.for).gift, gift);
    assert.equal(giftCodeOf('ECHA', Date.parse('2026-12-17T00:00:00+01:00'), [], content, gift.for).reason, 'expired');
    assert.equal(giftCodeOf('ECHA', Date.parse('2026-12-03T12:00:00+01:00'), [], content, key('Kodowiec')).reason, 'unknown');
    // Back where the faint left it: within the level, no level and no Time Points.
    assert.deepEqual(giftXp({ level: 254, xp: 0 }, 6646639, content), { level: 254, xp: 6646639, timePoints: 0 });
    // Past the level's end, a level up with its Time Points, as an exploration's.
    const toNext = xpToNext(254, content);
    assert.deepEqual(giftXp({ level: 254, xp: toNext - 100 }, 6646639, content), { level: 255, xp: 6646539, timePoints: content.balance.timePoints.perLevel });
    assert.deepEqual(giftXp({ level: 254, xp: 5 }, 0, content), { level: 254, xp: 5, timePoints: 0 });
  });

  test('the rewards in words, and the resources added to what the character has', () => {
    assert.equal(giftRewardsText(tester.rewards, content), 'Punkty Systemu +100, Punkty Czasu +100, złoto +1000, drewno +100, kamień +100, ruda żelaza +100');
    assert.deepEqual(withGiftResources({ wood: 5 }, tester.rewards), { wood: 105, stone: 100, 'iron-ore': 100 });
  });
});

describe('a code\'s rewards moved by the author\'s word', () => {
  test('TIGER\'s 500 Punkty Systemu move once between two characters of one account, named by keys only', () => {
    assert.equal(content.giftMoves.length, 1);
    const [move] = content.giftMoves;
    assert.deepEqual([move.id, move.gift, move.systemPoints], ['tiger-2026-11-move', 'tiger-2026-11', 500]);
    assert.ok(content.giftCodes.some((gift) => gift.id === move.gift));
    assert.match(move.from, /^[0-9a-f]{64}$/);
    assert.match(move.to, /^[0-9a-f]{64}$/);
  });

  test('a name\'s loose key keeps only its letters and digits, in small letters', async () => {
    assert.equal(await looseKey('Ala ma_Kota'), await looseKey('alamakota'));
    assert.equal(await looseKey('  Żbik  '), await looseKey('żbik'));
    assert.notEqual(await looseKey('Ala'), await looseKey('Ola'));
    assert.equal(await looseKey('alamakota'), createHash('sha256').update('alamakota').digest('hex'));
  });

  test('the giving character must have taken the code, and the other one be on its account', () => {
    const move = { id: 'm', gift: 'g', from: 'A', to: 'B', systemPoints: 500 };
    const characters = [
      { id: 1, userId: 7, key: 'A' },
      { id: 2, userId: 7, key: 'B' },
      { id: 3, userId: 8, key: 'B' },
    ];
    const pair = giftMovePair(move, characters, [{ userId: 7, characterId: 1, giftId: 'g' }]);
    assert.deepEqual([pair.from.id, pair.to.id], [1, 2]);
    // Another character of the account took the code: nothing moves.
    assert.equal(giftMovePair(move, characters, [{ userId: 7, characterId: 2, giftId: 'g' }]).reason, 'missing');
    assert.equal(giftMovePair(move, characters, [{ userId: 7, characterId: 1, giftId: 'other' }]).reason, 'missing');
    // The receiver only on another account: nothing moves.
    assert.equal(giftMovePair(move, characters.filter((one) => one.id !== 2), [{ userId: 7, characterId: 1, giftId: 'g' }]).reason, 'missing');
    // Two receivers on the account: the author did not say which, nothing moves.
    assert.equal(giftMovePair(move, [...characters, { id: 4, userId: 7, key: 'B' }], [{ userId: 7, characterId: 1, giftId: 'g' }]).reason, 'ambiguous');
  });
});

describe('a code\'s rewards moved by the scheduled run', () => {
  const { call, db, signUp } = useServer();
  const minute = Date.parse('2026-11-04T10:00:00Z');

  test('the points go from the character that took the code to the other one once, the code\'s record with them', async () => {
    const { cookie } = await signUp('przenosiny');
    assert.equal((await call('POST', '/api/character', { cookie, body: { name: 'Darczyńca Próbny', classId: 'archer', appearance: 'female' } })).status, 201);
    const database = await db();
    const idOf = async (name) => (await database.prepare('SELECT id, user_id FROM characters WHERE name = ?').bind(name).first());
    const giver = await idOf('Darczyńca Próbny');
    // As if it took TIGER: the code's record and its 500 points, plus 30 of its own.
    await database.prepare('UPDATE characters SET system_points = 530 WHERE id = ?').bind(giver.id).run();
    await database.prepare("INSERT INTO gift_codes_used (user_id, gift_id, character_id, used_at) VALUES (?, 'tiger-2026-11', ?, ?)").bind(giver.user_id, giver.id, minute).run();
    assert.equal((await call('POST', '/api/character', { cookie, body: { name: 'Obdarowana', classId: 'mage', appearance: 'female' } })).status, 201);
    const taker = await idOf('Obdarowana');
    const points = async (id) => (await database.prepare('SELECT system_points FROM characters WHERE id = ?').bind(id).first()).system_points;
    const before = await points(taker.id);
    // The data's own move names nobody here and moves nothing.
    assert.equal(await moveGiftRewards({ DB: database }, minute), 0);
    const moves = [{ id: 'test-move', gift: 'tiger-2026-11', from: await looseKey('darczyńca_próbny'), to: await looseKey('OBDAROWANA'), systemPoints: 500 }];
    // Only every ten minutes.
    assert.equal(await moveGiftRewards({ DB: database }, minute + 5 * 60000, moves), 0);
    assert.equal(await moveGiftRewards({ DB: database }, minute, moves), 1);
    assert.deepEqual([await points(giver.id), await points(taker.id) - before], [30, 500]);
    const record = await database.prepare("SELECT character_id FROM gift_codes_used WHERE gift_id = 'tiger-2026-11'").first();
    assert.equal(record.character_id, taker.id);
    // Once only.
    assert.equal(await moveGiftRewards({ DB: database }, minute + 10 * 60000, moves), 0);
    assert.deepEqual([await points(giver.id), await points(taker.id) - before], [30, 500]);
    // The player sees it on the character's card.
    assert.equal((await call('GET', '/api/character', { cookie })).data.character.name, 'Obdarowana');
  });

  // The author, 19.11.2026: „Tę kapę identyczną zwróć graczowi” (a divine
  // armour of another class the full bag sold before every lesser item).
  test('an item given back goes once into the bag of the character with the name', async () => {
    const back = content.giftReturns.find((one) => one.id === 'divine-cope-2026-11-19');
    assert.equal(itemName(back.item, content), 'Gryfia Kapa Kazimierza Stolema');
    assert.equal(sellPrice(back.item, content), 14528);
    const { cookie } = await signUp('zwrot-konto');
    assert.equal((await call('POST', '/api/character', { cookie, body: { name: 'Łuczniczka Zwrotna', classId: 'archer', appearance: 'female' } })).status, 201);
    const database = await db();
    const archer = await database.prepare("SELECT id FROM characters WHERE name = 'Łuczniczka Zwrotna'").first();
    const bag = async () => (await database.prepare('SELECT data FROM items WHERE character_id = ? AND slot IS NULL').bind(archer.id).all()).results.map((row) => JSON.parse(row.data));
    const before = (await bag()).length;
    // The data's own return names no character here and gives nothing.
    assert.equal(await returnGiftItems({ DB: database }, minute), 0);
    // The key is loose: small letters, letters and digits only.
    const returns = [{ ...back, id: 'test-return', character: await looseKey('łuczniczka_ZWROTNA') }];
    // Only every ten minutes.
    assert.equal(await returnGiftItems({ DB: database }, minute + 5 * 60000, returns), 0);
    assert.equal(await returnGiftItems({ DB: database }, minute, returns), 1);
    const after = await bag();
    assert.equal(after.length, before + 1);
    assert.deepEqual(after.at(-1), back.item);
    const done = await database.prepare("SELECT character_id, item_id FROM gift_returns_done WHERE id = 'test-return'").first();
    assert.equal(done.character_id, archer.id);
    assert.ok(done.item_id > 0);
    // Once only.
    assert.equal(await returnGiftItems({ DB: database }, minute + 10 * 60000, returns), 0);
    assert.equal((await bag()).length, before + 1);
    // A name nobody has: it waits.
    assert.equal(await returnGiftItems({ DB: database }, minute + 20 * 60000, [{ ...back, id: 'test-return-none', character: await looseKey('Nikt Taki') }]), 0);
  });

  // The code review (0.2.71): a code for one character is keyed by its
  // name, and the one free rename frees the name for another account.
  test('a code for one character, once taken on one account, is taken for every account; a code for all stays per account', async () => {
    const personal = content.giftCodes.find((gift) => gift.for);
    const open = content.giftCodes.find((gift) => !gift.for);
    const first = await signUp('pierwsze-konto');
    const second = await signUp('drugie-konto');
    const database = await db();
    const userOf = async (login) => (await database.prepare('SELECT id FROM users WHERE login = ?').bind(login).first()).id;
    const [one, two] = [await userOf('pierwsze-konto'), await userOf('drugie-konto')];
    assert.ok(first.cookie && second.cookie);
    for (const gift of [personal, open]) {
      await database.prepare('INSERT INTO gift_codes_used (user_id, gift_id, character_id, used_at) VALUES (?, ?, 1, ?)').bind(one, gift.id, minute).run();
    }
    assert.deepEqual((await usedCodes(database, one)).sort(), [open.id, personal.id].sort());
    assert.deepEqual(await usedCodes(database, two), [personal.id]);
  });

  // The code review of 13.11.2026: "Usuń konto" took its codes' records
  // with it, so a code for one character was free again for a new character
  // of that name on another account. The records stay, detached (the
  // account's id made negative, as its purchases'), so a new account given
  // the same id takes the codes for all as any account, and an account
  // with that id deleted again goes too.
  test('a code for one character stays taken after the account that took it is deleted; a code for all does not follow its id', async () => {
    const personal = content.giftCodes.find((gift) => gift.for);
    const open = content.giftCodes.find((gift) => !gift.for);
    const database = await db();
    const idOf = async (login) => (await database.prepare('SELECT id FROM users WHERE login = ?').bind(login).first()).id;
    const first = await signUp('konto-do-usuniecia');
    const gone = await idOf('konto-do-usuniecia');
    for (const gift of [personal, open]) {
      await database.prepare('INSERT INTO gift_codes_used (user_id, gift_id, character_id, used_at) VALUES (?, ?, 0, ?)').bind(gone, gift.id, minute).run();
    }
    assert.equal((await call('DELETE', '/api/me', { cookie: first.cookie, body: { login: 'konto-do-usuniecia' } })).status, 200);
    const next = await signUp('konto-po-usunieciu');
    const after = await idOf('konto-po-usunieciu');
    // The highest id is given again (users.id is no AUTOINCREMENT).
    assert.equal(after, gone);
    // The code for one character is taken for every account still; the
    // code for all is not taken by the new account, whatever its id.
    assert.deepEqual(await usedCodes(database, after), [personal.id]);
    // The new account takes the code for all, and its deletion goes through
    // also beside the record of the account deleted before with its id.
    await database.prepare('INSERT INTO gift_codes_used (user_id, gift_id, character_id, used_at) VALUES (?, ?, 0, ?)').bind(after, open.id, minute).run();
    assert.equal((await call('DELETE', '/api/me', { cookie: next.cookie, body: { login: 'konto-po-usunieciu' } })).status, 200);
    assert.equal((await database.prepare('SELECT COUNT(*) AS count FROM gift_codes_used WHERE user_id > 0').first()).count, 0);
    assert.deepEqual(await usedCodes(database, 12345), [personal.id]);
  });

  test('a giver with fewer points than the move keeps none, never below none', async () => {
    const { cookie } = await signUp('przenosiny2');
    assert.equal((await call('POST', '/api/character', { cookie, body: { name: 'Wydawca', classId: 'archer', appearance: 'male' } })).status, 201);
    const database = await db();
    const giver = await database.prepare("SELECT id, user_id FROM characters WHERE name = 'Wydawca'").first();
    await database.prepare('UPDATE characters SET system_points = 120 WHERE id = ?').bind(giver.id).run();
    await database.prepare("INSERT INTO gift_codes_used (user_id, gift_id, character_id, used_at) VALUES (?, 'tiger-2026-11', ?, ?)").bind(giver.user_id, giver.id, minute).run();
    assert.equal((await call('POST', '/api/character', { cookie, body: { name: 'Biorca', classId: 'mage', appearance: 'male' } })).status, 201);
    const moves = [{ id: 'test-move-2', gift: 'tiger-2026-11', from: await looseKey('Wydawca'), to: await looseKey('Biorca'), systemPoints: 500 }];
    assert.equal(await moveGiftRewards({ DB: database }, minute, moves), 1);
    assert.equal((await database.prepare('SELECT system_points FROM characters WHERE id = ?').bind(giver.id).first()).system_points, 0);
  });
});

describe('gift codes through the API', () => {
  const { call, db, signUp } = useServer();
  let cookie;

  beforeEach(async () => {
    ({ cookie } = await signUp('kodowiec'));
    await call('POST', '/api/character', { cookie, body: { name: 'Kodowiec', classId: 'archer', appearance: 'female' } });
  });

  const row = async () => (await db()).prepare('SELECT gold, time_points, system_points, resources FROM characters').first();

  test('the code gives its rewards to the character once per account, also after starting over', async () => {
    assert.equal((await call('POST', '/api/gift-code', { cookie, body: { code: 'niematakiego' } })).data.error.code, 'unknown_code');
    // A code given to another character is unknown here.
    assert.equal((await call('POST', '/api/gift-code', { cookie, body: { code: 'PC' } })).data.error.code, 'unknown_code');
    const start = await row();
    const taken = await call('POST', '/api/gift-code', { cookie, body: { code: 'jestem testerem' } });
    // The code ends on 13 November 2026; after that it answers so.
    if (Date.now() >= Date.parse(tester.until)) {
      assert.equal(taken.data.error.code, 'expired_code');
      return;
    }
    assert.equal(taken.status, 200, JSON.stringify(taken.data));
    assert.equal(taken.data.gift.text, 'Kod przyjęty. Odebrano: Punkty Systemu +100, Punkty Czasu +100, złoto +1000, drewno +100, kamień +100, ruda żelaza +100.');
    const after = await row();
    assert.equal(after.gold - start.gold, 1000);
    assert.equal(after.time_points - start.time_points, 100);
    assert.equal(after.system_points - start.system_points, 100);
    const resources = JSON.parse(after.resources);
    for (const id of ['wood', 'stone', 'iron-ore']) assert.equal(resources[id] - (JSON.parse(start.resources)[id] ?? 0), 100);
    const again = await call('POST', '/api/gift-code', { cookie, body: { code: 'JESTEMTESTEREM' } });
    assert.equal(again.status, 409);
    assert.equal(again.data.error.code, 'used_code');
    // A new character of the same account cannot take it again.
    assert.equal((await call('DELETE', '/api/character', { cookie })).status, 200);
    assert.ok((await call('POST', '/api/character', { cookie, body: { name: 'Kodowiec2', classId: 'mage', appearance: 'male' } })).status < 300);
    assert.equal((await call('POST', '/api/gift-code', { cookie, body: { code: 'JESTEMTESTEREM' } })).data.error.code, 'used_code');
  });
});
