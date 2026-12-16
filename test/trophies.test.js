import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { createRng, encyclopediaView, fightsBeaten, heldTrophies, trophiesWonLine, trophyBook, trophyDiscoveries, trophyDrops, trophyFamilies, trophyKey } from '../src/engine/index.js';
import { rngOf } from '../src/engine/rng.js';
import { content } from './helpers/content.js';

// The trophies of the creatures (#343): one for each creature, kept in the
// record of discoveries, shown land by land in the Encyklopedia.
describe('trophies', () => {
  const creatures = content.trophies.map((trophy) => trophy.monster);

  test('every creature has exactly one trophy', () => {
    assert.equal(new Set(creatures).size, creatures.length);
    for (const id of creatures) assert.ok(content.monstersById[id], id);
    for (const id of creatures) assert.equal(content.trophyByMonster[id].monster, id);
  });

  test('a trophy won is kept as a discovery and read back', () => {
    const won = trophyDiscoveries([creatures[3], creatures[0], 'no-such-creature'], content);
    assert.deepEqual(Object.keys(won).sort(), [trophyKey(creatures[0]), trophyKey(creatures[3])].sort());
    // In the order of the trophies' list, whatever the order won.
    assert.deepEqual(heldTrophies(won, content), [creatures[0], creatures[3]]);
    assert.deepEqual(heldTrophies({}, content), []);
  });

  test('the wall counts the trophies of each family', () => {
    const families = trophyFamilies([], content);
    assert.equal(families.reduce((sum, family) => sum + family.all, 0), creatures.length);
    assert.ok(families.every((family) => family.held === 0 && family.all > 0));
    const first = content.monstersById[creatures[0]].family;
    const held = trophyFamilies([creatures[0]], content);
    assert.equal(held.find((family) => family.id === first)?.held, 1);
  });

  test('the Encyklopedia shows every trophy once, land by land, unnamed until won', () => {
    const book = trophyBook({}, [], content);
    assert.equal(book.all, creatures.length);
    assert.equal(book.found, 0);
    const shown = book.lands.flatMap((land) => land.trophies.map((trophy) => trophy.monster));
    assert.equal(shown.length, creatures.length);
    assert.deepEqual([...shown].sort(), [...creatures].sort());
    for (const trophy of book.lands.flatMap((land) => land.trophies)) {
      assert.equal(trophy.found, false);
      assert.equal(trophy.description, null);
      assert.notEqual(trophy.name, content.trophyByMonster[trophy.monster].name);
    }
    // One in twenty for an ordinary creature, always for an elite or a champion.
    assert.match(book.how[1], /20/);
    const land = book.lands[0];
    const plain = land.trophies.find((trophy) => !trophy.rank);
    const ranked = land.trophies.find((trophy) => trophy.rank);
    assert.ok(plain && ranked);
    assert.match(plain.sources[2], /20/);
    assert.doesNotMatch(ranked.sources[2], /20/);
  });

  test('a won trophy shows its name and description, a met creature its name', () => {
    const land = trophyBook({}, [], content).lands[0];
    const id = land.trophies[0].monster;
    const book = trophyBook({ [trophyKey(id)]: 1 }, [id], content);
    const trophy = book.lands[0].trophies[0];
    assert.equal(book.found, 1);
    assert.equal(trophy.found, true);
    assert.equal(trophy.name, content.trophyByMonster[id].name);
    assert.equal(trophy.description, content.trophyByMonster[id].description);
    assert.ok(trophy.sources[0].includes(content.monstersById[id].name));
    // A creature not met yet stays unnamed in the sources.
    const stranger = trophyBook({}, [], content).lands[0].trophies[0];
    assert.ok(!stranger.sources[0].includes(content.monstersById[id].name));
  });

  test('the Encyklopedia has a Trofea tab with chests for trophies won', () => {
    const view = encyclopediaView({ discovered: {}, claimed: [], met: [] }, content);
    assert.equal(view.trophies.all, creatures.length);
    assert.ok(view.trophies.chests.length > 0);
    assert.ok(content.encyclopedia.tabs.some((tab) => tab.id === 'trophies'));
  });
});

// How trophies fall (#343, 1870 A): 1 in 20 for each creature beaten, for
// sure of an elite, a champion and a wanted poster's target, only those not
// held yet, each once.
describe('trophies won in fights', () => {
  const ordinary = content.trophies.map((trophy) => trophy.monster).filter((id) => !content.monstersById[id].elite && !content.monstersById[id].champion);
  const elite = content.trophies.map((trophy) => trophy.monster).find((id) => content.monstersById[id].elite);
  const champion = content.trophies.map((trophy) => trophy.monster).find((id) => content.monstersById[id].champion);
  const never = rngOf(() => 0.999);
  const always = rngOf(() => 0);

  test('an elite, a champion and a wanted target always leave their trophies, others by chance', () => {
    const beaten = [{ monsterId: ordinary[0] }, { monsterId: elite, sure: true }, { monsterId: champion, sure: true }, { monsterId: ordinary[1], sure: true }];
    assert.deepEqual(trophyDrops(beaten, {}, never, content), [elite, champion, ordinary[1]]);
    assert.deepEqual(trophyDrops(beaten, {}, always, content), [ordinary[0], elite, champion, ordinary[1]]);
  });

  test('a trophy held does not fall again, nor one twice, nor one of a creature without a trophy', () => {
    const held = trophyDiscoveries([elite], content);
    const beaten = [{ monsterId: elite, sure: true }, { monsterId: ordinary[0] }, { monsterId: ordinary[0] }, { monsterId: 'no-such-creature', sure: true }];
    assert.deepEqual(trophyDrops(beaten, held, always, content), [ordinary[0]]);
  });

  test('each creature beaten has the chance of the balance', () => {
    const rng = createRng('trophy-chance');
    const tries = 20000;
    let won = 0;
    for (let i = 0; i < tries; i += 1) won += trophyDrops([{ monsterId: ordinary[0] }], {}, rng, content).length;
    const chance = content.balance.rewards.trophyChance;
    assert.ok(Math.abs(won / tries - chance) < chance * 0.15, `${won / tries}`);
  });

  test('only won fights count, the elite of a floor for sure but not its company, no people of an event', () => {
    const foe = Object.keys(content.eventFoesById)[0];
    const fights = [
      { won: true, elite: true, enemies: [{ monsterId: elite }, { monsterId: ordinary[0] }] },
      { won: false, enemies: [{ monsterId: ordinary[1] }] },
      { won: true, wanted: true, enemies: [{ monsterId: ordinary[2] }] },
      { won: true, enemies: [{ monsterId: foe }, { monsterId: champion }] },
    ];
    assert.deepEqual(fightsBeaten(fights, content), [
      { monsterId: elite, sure: true },
      { monsterId: ordinary[0], sure: false },
      { monsterId: ordinary[2], sure: true },
      { monsterId: champion, sure: true },
    ]);
  });

  test("the report's line names the trophies won", () => {
    assert.equal(trophiesWonLine([], content), null);
    const one = trophiesWonLine([elite], content);
    assert.ok(one?.includes(content.trophyByMonster[elite].name), one ?? '');
    const two = trophiesWonLine([elite, champion], content);
    assert.ok(two?.includes(`${content.trophyByMonster[elite].name}, ${content.trophyByMonster[champion].name}`), two ?? '');
    assert.notEqual(one?.split(':')[0], two?.split(':')[0]);
  });
});
