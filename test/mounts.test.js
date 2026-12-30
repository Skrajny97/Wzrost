// The last mount of the Stajnia (stable.js in the engine and on the server,
// mounts.js on the server; the author, 29.12.2026: „wybrać swój rodzaj konia
// można tylko raz, nie można nimi żonglować i używać każdego w odpowiednim
// czasie. Jeden wybór”): one of three kinds, taken once and for good above the
// Rumak. Each shortens the wait as the Rumak does; one helps the character that
// sets out in the fights of its explorations, and it alone, one makes the works
// of its professions shorter, and one does a little of both.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import {
  companionCombatant,
  createRng,
  encounterCombatants,
  explorationPace,
  faintChances,
  huntReport,
  huntWait,
  laboratoryCostTo,
  mountBlock,
  mountOf,
  mountPrice,
  mountRiding,
  mountStage,
  mountView,
  playerCombatant,
  resolveEvent,
  rollEncounter,
  simulateFight,
  simulateHunt,
} from '../src/engine/index.js';
import { buildContent } from '../src/engine/content.js';
import { withPace } from '../src/engine/pace.js';
import { engineCharacter } from '../src/server/characters.js';
import { usualCharacters } from '../tools/usual-characters.mjs';
import { checkPace, loadData, validateData } from '../tools/validate-data.mjs';
import { content, easyCreatures, newCharacter } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const MINUTE = 60000;
const { stable } = content.settlement;
const steed = stable.mounts.at(-1);
// The kinds, the all-round one between the two (the author, 29.12.2026), and
// the number each is stored by. Their shares and their price are the data's
// alone, so these tests hold whatever the author sets there.
const [war, all, pack] = stable.kinds;
const [WAR, ALL, PACK] = [4, 5, 6];
const PRICE = war.gold;
const friend = { [stable.resident]: 1400 };
// The report's line of what a mount gave in the fights.
const percents = (share) => String(Math.round(share * 1000) / 10).replace('.', ',');
const lineOf = ({ name, damage, taken }) => `${name}: +${percents(damage)}% zadawanych i −${percents(taken)}% otrzymywanych obrażeń.`;

describe('the kinds of the last mount in the engine', () => {
  test('three of them, fifty levels above the Rumak, each as quick as it and with something of its own', () => {
    assert.deepEqual(stable.kinds.map(({ id, name }) => [id, name]), [['war', 'Wierzchowiec bojowy'], ['all', 'Wierzchowiec wszechstronny'], ['pack', 'Wierzchowiec juczny']]);
    for (const { shorter, gold, level } of stable.kinds) assert.deepEqual([shorter, gold, level], [steed.shorter, PRICE, steed.level + 50]);
    // One for the fights, one for the works, and one for both that does less of each.
    assert.deepEqual([war.work, pack.damage, pack.taken], [undefined, undefined, undefined]);
    assert.ok(war.damage > all.damage && war.taken > all.taken && pack.work > all.work);
    assert.ok(all.damage > 0 && all.taken > 0 && all.work > 0);
    // In the game too (data/pace.json), and for nobody sooner: they were never open at a lower level.
    const { mounts, kinds } = buildContent(withPace(loadData(), '0')).settlement.stable;
    for (const { level, before } of kinds) assert.deepEqual([level, before], [mounts.at(-1).level + 50, undefined]);
    // The koniuszy warns of it as he shows them.
    assert.match(stable.choice.opening, /nie przyjmuję zwrotów/);
    assert.match(stable.choice.about, /raz na zawsze/);
  });

  test('each has a number of its own after the stages, which the game of before reads as the Rumak', () => {
    // Stored with characters: the order in the data never changes.
    assert.deepEqual([4, 5, 6].map((stage) => mountOf(stage, content).id), ['war', 'all', 'pack']);
    const { kinds: _, choice: __, ...before } = stable;
    const older = { ...content, settlement: { ...content.settlement, stable: before } };
    for (const mount of [WAR, ALL, PACK]) {
      assert.equal(mountStage({ mount }, content), mount);
      assert.deepEqual(mountView({ mount, relations: friend }, older), mountView({ mount: 3, relations: friend }, content));
      assert.equal(huntWait(60, mountStage({ mount }, older), older), huntWait(60, 3, content));
    }
  });

  test('one choice: any of them from any mount for its price less that mount, and never a second one', () => {
    const rich = { level: 150, gold: PRICE };
    for (const stage of [WAR, ALL, PACK]) {
      const { name } = mountOf(stage, content);
      for (const owned of [0, 1, 2, 3]) {
        const price = PRICE - (mountOf(owned, content)?.gold ?? 0);
        assert.equal(mountPrice(stage, owned, content), price);
        assert.equal(mountBlock(stage, owned, { ...rich, gold: price }, content), null);
        assert.equal(mountBlock(stage, owned, { ...rich, gold: price - 1 }, content).code, 'not_enough_gold');
        assert.deepEqual(mountBlock(stage, owned, { ...rich, level: 149 }, content), { code: 'locked', message: `${name}: od 150. poziomu postaci.` });
      }
      // With one of them no other is for sale, whatever the gold, and nothing below either.
      for (const owned of [WAR, ALL, PACK]) {
        const block = mountBlock(stage, owned, { level: 999, gold: 1e12 }, content);
        assert.deepEqual(block, stage === owned ? { code: 'owned', message: 'Masz już tego wierzchowca.' } : { code: 'chosen', message: 'Swojego konia masz już na zawsze. Wybiera się go tylko raz.' });
      }
      for (const lower of [1, 2, 3]) assert.deepEqual(mountBlock(lower, stage, { level: 999, gold: 1e12 }, content), { code: 'owned', message: 'Masz już lepszego wierzchowca.' });
    }
  });

  test("the journey is as short as the Rumak's, the relation's share with it, and the rest is told beside", () => {
    const view = (mount) => mountView({ mount, relations: friend }, content);
    const { shorter, own, relation } = view(3);
    assert.deepEqual([shorter, own, relation], [0.19, 0.15, 0.04]);
    assert.deepEqual(view(WAR), { stage: 4, id: 'war', name: war.name, shorter, own, relation, damage: war.damage, taken: war.taken });
    assert.deepEqual(view(PACK), { stage: 6, id: 'pack', name: pack.name, shorter, own, relation, work: pack.work });
    assert.deepEqual(view(ALL), { stage: 5, id: 'all', name: all.name, shorter, own, relation, damage: all.damage, taken: all.taken, work: all.work });
    for (const stage of [WAR, ALL, PACK]) assert.equal(huntWait(60, stage, content, 0, relation), 60 * MINUTE * 0.81);
    // In the fights only the two that help there.
    assert.deepEqual([1, 2, 3, WAR, ALL, PACK].map((stage) => mountRiding(view(stage))), [null, null, null, { id: 'war', damage: war.damage, taken: war.taken }, { id: 'all', damage: all.damage, taken: all.taken }, null]);
    assert.equal(mountRiding(null), null);
  });

  test('the data says so: a kind slower than the Rumak, with nothing of its own, with an id taken, or open sooner than another is refused', () => {
    const data = loadData();
    const refused = (change, expected) => {
      const changed = structuredClone(data);
      change(changed.settlement.stable, changed);
      assert.match(validateData(changed).join('\n'), expected);
    };
    refused((one) => (one.kinds[2].shorter = 0.1), /Wierzchowiec juczny musi skracać wyprawy co najmniej jak Rumak/);
    refused((one) => delete one.kinds[2].work, /Wierzchowiec juczny nic nie daje ponad Rumak/);
    refused((one) => (one.kinds[0].id = 'steed'), /powtórzone id "steed"/);
    refused((one) => delete one.kinds[0].taken, /damage i taken idą razem/);
    refused((one) => (one.kinds[2].level = 160), /od jednego poziomu/);
    refused((one) => delete one.choice, /stable\.choice/);
    const paced = structuredClone(data);
    paced.pace.mounts.war = 210;
    assert.ok(checkPace(paced).some((error) => error.includes('na jednym poziomie')));
    delete paced.pace.mounts.war;
    assert.ok(checkPace(paced).some((error) => error.includes('mają tam być pony, horse, steed, war, all, pack')));
  });
});

describe('what the one for a fight gives there', () => {
  const RIDING = { id: 'war', damage: 0.1, taken: 0.1 };
  const forms = usualCharacters(content).filter(({ character }) => character.level > 200);
  const placeOf = ({ level }) => content.areas.find((area) => !area.safe && area.minLevel <= level && level <= area.maxLevel);
  const unitOf = ({ character, equipped }, riding, area) => playerCombatant({ character: { ...character, ...(riding && { riding }) }, equipped, name: 'Mira', area }, content);
  // Fights of a set length with creatures that never fall, for what one deals and takes in them.
  const fights = (one, riding, { strength = 1, count = 10, until }) => {
    const area = placeOf(one.character);
    const pace = explorationPace(240, content, one.character.level);
    let [dealt, clock] = [0, 0];
    for (let i = 0; i < count; i++) {
      const encounter = rollEncounter(area, createRng(`met:${one.character.evolution}:${i}`), content, one.character.level, pace);
      const enemies = encounterCombatants(encounter, content, { strength: [strength, 1] }).map((foe) => ({ ...foe, maxHp: foe.maxHp * 400, hp: foe.maxHp * 400 }));
      const fight = simulateFight({ allies: [unitOf(one, riding, area)], enemies, rng: createRng(`fight:${i}`), content, trait: area.trait, until, maxActions: 100000 });
      dealt += fight.dealt.a0;
      clock += Math.log(fight.clock);
    }
    return { dealt, stands: Math.exp(clock / count) };
  };

  test('the same more damage for every form: its blows, spells, poisons, sparks, summons and the healing that strikes', () => {
    assert.equal(forms.length, 15);
    for (const one of forms) {
      // (Its other share apart: a fury grows with the HP lost, so it is less the less its rider takes.)
      const calm = { strength: 0.3, until: 1500 };
      const more = fights(one, { ...RIDING, taken: 0 }, calm).dealt / fights(one, null, calm).dealt;
      assert.ok(more > 1.09 && more < 1.11, `${one.character.evolution}: ×${more.toFixed(3)}`);
    }
  });

  test('and the same less taken: each stands as long as it would against creatures a tenth weaker', () => {
    for (const one of forms) {
      const long = { until: 40000 };
      const [plain, riding, weaker] = [fights(one, null, long), fights(one, { ...RIDING, damage: 0 }, long), fights(one, null, { ...long, strength: 0.9 })];
      assert.ok(riding.stands > plain.stands, one.character.evolution);
      assert.ok(Math.abs(riding.stands / weaker.stands - 1) < 0.02, `${one.character.evolution}: ${(riding.stands / weaker.stands).toFixed(3)}`);
    }
  });

  test('a poison as well as a blow', () => {
    // A creature whose blow only opens the way for its poison.
    const [viper] = encounterCombatants({ members: [{ monsterId: 'viper', level: 20 }] }, content);
    const foe = { ...viper, maxHp: 1e9, hp: 1e9, weapon: { ...viper.weapon, min: 1000, max: 1000, dot: { ...viper.weapon.dot, chance: 1, power: 5 } } };
    const unit = { ...playerCombatant({ character: newCharacter('warrior', { level: 20, classLevel: 20 }), equipped: [], name: 'Mira' }, content), maxHp: 1e9, hp: 1e9, dodgeRating: 0, willRating: 0, armor: 0, magicResist: 0 };
    const ticks = (one) => {
      const { events } = simulateFight({ allies: [one], enemies: [foe], rng: createRng('poison'), content, record: true, until: 2000, maxActions: 1e6 });
      return { tick: events.filter((event) => event.kind === 'tick').map((event) => event.damage), blow: events.filter((event) => event.kind === 'hit' && event.target === 'a0').map((event) => event.damage) };
    };
    const [plain, riding] = [ticks(unit), ticks({ ...unit, takes: 0.9 })];
    assert.ok(plain.tick.length > 5 && plain.blow.length > 5);
    for (const kind of ['tick', 'blow']) assert.deepEqual(riding[kind], plain[kind].map((damage) => Math.round(damage * 0.9)));
  });

  test("its rider's alone: a companion and an echo beside it fight as they are", () => {
    const [one] = forms;
    const area = placeOf(one.character);
    const plain = unitOf(one, null, area);
    const riding = unitOf(one, RIDING, area);
    assert.ok(Math.abs(riding.damageScale / plain.damageScale - 1.1) < 1e-9);
    assert.deepEqual([riding.takes, plain.takes, riding.maxHp, riding.armor], [0.9, undefined, plain.maxHp, plain.armor]);
    // One without a share of either is as it was, key by key.
    assert.deepEqual(unitOf(one, { id: 'war', damage: 0, taken: 0 }, area), plain);
    const mate = { id: 'c1', name: 'Dobrava', classId: 'cleric', appearance: 'female', level: 200, xp: 0, gear: [], skills: [], traits: [], relation: 0 };
    const beside = (character) => companionCombatant(mate, { area, id: 'a1', level: character.level, classLevel: character.classLevel }, content);
    assert.deepEqual(beside({ ...one.character, riding: RIDING }), beside(one.character));
    // The trip's others are kept as they set out, so an exploration's `riding` is in the first one's part alone (parties.js).
    const hunt = (first) =>
      simulateHunt(
        {
          character: first, equipped: one.equipped, hp: plain.maxHp, name: 'Mira', areaId: area.id, minutes: 60, seed: 'trip', lootSeed: 'loot', self: 1,
          roster: [{ id: 1, name: 'Mira', character: first, equipped: one.equipped, hp: plain.maxHp }, { id: 2, name: 'Lech', character: one.character, equipped: one.equipped, hp: plain.maxHp, copy: true }],
        },
        content,
      ).fights[0].allies.map((ally) => ally.damage);
    const [without, with_] = [hunt(one.character), hunt({ ...one.character, riding: RIDING })];
    assert.notEqual(with_[0], without[0]);
    assert.equal(with_[1], without[1]);
  });

  test('an exploration is lost less often with it, its report says so, and without one it goes as it always did', () => {
    const one = forms.find(({ character }) => character.evolution === 'lich');
    const area = placeOf(one.character);
    const hp = unitOf(one, null, area).maxHp;
    const go = (riding, turn) => simulateHunt({ character: { ...one.character, ...(riding && { riding }) }, equipped: one.equipped, hp, name: 'Mira', areaId: area.id, minutes: 240, hard: true, seed: `lost:${turn}`, brief: true }, content);
    const turns = Array.from({ length: 60 }, (_, turn) => turn);
    const lost = (riding) => turns.filter((turn) => go(riding, turn).result === 'fainted').length;
    const [plain, riding] = [lost(null), lost({ ...RIDING, damage: 0.3, taken: 0.3 })];
    assert.ok(plain > 5 && riding < plain * 0.7, `${riding} of ${plain}`);
    const hunt = go(RIDING, 1);
    assert.deepEqual(hunt.riding, RIDING);
    assert.ok(!Object.hasOwn(go(null, 1), 'riding'));
    const line = (of) => {
      const applied = { characterXp: 0, classXpGain: 0, messages: [], level: 200, classLevel: 200, xp: 0, classXp: 0, penalty: 0, timePoints: 0 };
      const { system } = huntReport({ hunt: { ...hunt, riding: of }, applied, character: one.character, areaId: area.id, startedAt: 0, endsAt: 1 }, content);
      return system.filter((text) => text.includes('Wierzchowiec'));
    };
    assert.deepEqual(line({ id: 'war', damage: war.damage, taken: war.taken }), [lineOf(war)]);
    assert.deepEqual(line({ id: 'all', damage: 0.055, taken: 0.05 }), ['Wierzchowiec wszechstronny: +5,5% zadawanych i −5% otrzymywanych obrażeń.']);
    assert.deepEqual(line(undefined), []);
  });

  test("an event's fight at its end counts it, and so does the chance of a defeat", () => {
    const one = forms.find(({ character }) => character.evolution === 'prophet');
    const area = placeOf(one.character);
    const hunt = simulateHunt({ character: one.character, equipped: one.equipped, hp: unitOf(one, null, area).maxHp, name: 'Mira', areaId: area.id, minutes: 60, seed: 'calm', brief: true }, easyCreatures(content, 0.2));
    assert.equal(hunt.result, 'success');
    const met = (riding) => resolveEvent({ hunt, event: content.eventsById['wounded-woman'], optionId: 'help', caseId: 'ambush', character: { ...one.character, ...(riding && { riding }) }, equipped: one.equipped, name: 'Mira', seed: 'event' }, content).fights.at(-1).allies[0].damage;
    assert.notEqual(met(RIDING), met(null));
    // Of a Licz, who loses some of its Trudne alone and not all of them.
    const lone = forms.find(({ character }) => character.evolution === 'lich');
    const chance = (riding) => faintChances({ character: { ...lone.character, ...(riding && { riding }) }, equipped: lone.equipped, areaId: placeOf(lone.character).id, hard: true, longest: 60 }, content)[60];
    const [plain, riding] = [chance(null), chance({ ...RIDING, damage: 0.3, taken: 0.3 })];
    assert.ok(riding < plain, `${riding} < ${plain}`);
  });
});

describe('the last mount through the API', () => {
  const { call, db, signUp } = useServer({ SETTLEMENT: 'on', PROFESSIONS: 'on', PACE: '0', GUILD_BOARD: 'on' });
  const AREA = 'mossy-boulders';
  let cookie;

  beforeEach(async () => {
    ({ cookie } = await signUp('jezdziec'));
    await call('POST', '/api/character', { cookie, body: { name: 'Mira', classId: 'warrior', appearance: 'female' } });
    await set("level = 200, class_level = 200, gold = ?, hp = 9999999, settlement = '{\"mount\":3}'", 2 * PRICE);
  });

  const set = async (sql, ...binds) => (await db()).prepare(`UPDATE characters SET ${sql} WHERE name = 'Mira'`).bind(...binds).run();
  const row = async () => (await db()).prepare("SELECT * FROM characters WHERE name = 'Mira'").first();
  const stored = async () => JSON.parse((await row()).settlement);
  const as = (method, path, body) => call(method, path, { cookie, body });
  const choose = (stage) => as('POST', '/api/settlement/stable', { stage });
  const character = async () => (await as('GET', '/api/character')).data.character;
  const options = async () => JSON.parse((await (await db()).prepare('SELECT options FROM activities').first()).options);

  test('chosen once: the gold less the Rumak is taken, the relation grows, and the other two are never for sale again', async () => {
    const { stable: view } = (await as('GET', '/api/settlement')).data.settlement;
    // On the page with the share after the purchase (a Znajomy's 1%), the price less the Rumak and the words of the scene.
    assert.deepEqual(
      view.kinds.map(({ stage, id, level, gold, price, shorter, damage = 0, taken = 0, work = 0 }) => [stage, id, level, gold, price, shorter, damage, taken, work]),
      [
        [4, 'war', 200, PRICE, PRICE - steed.gold, 0.16, war.damage, war.taken, 0],
        [5, 'all', 200, PRICE, PRICE - steed.gold, 0.16, all.damage, all.taken, all.work],
        [6, 'pack', 200, PRICE, PRICE - steed.gold, 0.16, 0, 0, pack.work],
      ],
    );
    // The koniuszy's words in the form for a woman, as she is; for a man in test/stable-page.test.js.
    assert.deepEqual(view.choice, { ...stable.choice, opening: stable.choice.opening.replace('[mogła|mógł]', 'mogła') });
    const { status, data } = await choose(PACK);
    assert.equal(status, 200, JSON.stringify(data));
    assert.deepEqual(data.bought, { stage: PACK, name: pack.name, shorter: 0.16, gold: PRICE - steed.gold });
    assert.equal(data.character.gold, PRICE + steed.gold);
    assert.deepEqual(data.character.mount, { stage: PACK, id: 'pack', name: pack.name, shorter: 0.16, own: 0.15, relation: 0.01, work: pack.work });
    assert.deepEqual([data.settlement.stable.stage, data.settlement.stable.kinds.map((kind) => kind.price)], [PACK, [undefined, undefined, undefined]]);
    const { mount, relations } = await stored();
    assert.deepEqual([mount, relations], [PACK, { [stable.resident]: stable.relationGain }]);
    for (const other of [WAR, ALL]) {
      const refused = await choose(other);
      assert.deepEqual([refused.status, refused.data.error.code], [409, 'chosen']);
    }
    for (const stage of [1, 2, 3, PACK]) assert.deepEqual([(await choose(stage)).status, (await choose(stage)).data.error.code], [409, 'owned']);
    for (const stage of [0, 7, '4', 'war', null, 4.5]) assert.equal((await choose(stage)).data.error.code, 'invalid_mount', String(stage));
    assert.deepEqual([(await row()).gold, (await stored()).mount], [PRICE + steed.gold, PACK]);
    // It stays through what the Osada saves later.
    await as('POST', '/api/test/settlement', { action: 'standing', standing: 'friend' });
    assert.equal((await character()).mount.id, 'pack');
  });

  test('from the 200th level, for whoever has no other mount too, and only for the whole of the price', async () => {
    await set("level = 199, prefs = '{\"kept\":160}'");
    const early = await choose(WAR);
    assert.deepEqual([early.status, early.data.error.code, early.data.error.message], [403, 'locked', 'Wierzchowiec bojowy: od 200. poziomu postaci.']);
    await set("level = 200, gold = ?, settlement = '{}'", PRICE - 1);
    assert.deepEqual([(await choose(WAR)).data.error.code, (await stored()).mount], ['not_enough_gold', undefined]);
    await set('gold = ?', PRICE);
    const { data } = await choose(WAR);
    assert.deepEqual([data.character.gold, data.character.mount.id], [0, 'war']);
  });

  test('two tabs at once take one of them, for one price', async () => {
    for (const [one, other] of [[WAR, PACK], [ALL, ALL], [PACK, WAR]]) {
      await set("gold = ?, settlement = '{\"mount\":3}'", 5 * PRICE);
      const answers = await Promise.all([choose(one), choose(other)]);
      const [taken, ...more] = answers.filter((answer) => answer.status === 200);
      assert.ok(taken && more.length === 0, answers.map((answer) => answer.status).join());
      const refused = answers.find((answer) => answer !== taken);
      assert.equal(refused.status, 409);
      assert.ok(['character_changed', 'chosen', 'owned'].includes(refused.data.error.code), refused.data.error.code);
      assert.deepEqual([(await row()).gold, (await stored()).mount], [5 * PRICE - (PRICE - steed.gold), taken.data.bought.stage]);
    }
  });

  test('it helps in the fights of what sets out from now on, and an exploration on its way goes on as it was', async () => {
    const power = (await character()).power?.total;
    const before = (await as('POST', '/api/hunts', { areaId: AREA, minutes: 60 })).data.character.activity;
    assert.equal((await choose(WAR)).status, 200);
    assert.deepEqual([(await options()).mount, (await character()).activity.mount], [undefined, undefined]);
    await as('POST', '/api/test/skip-time');
    const helps = { id: 'war', damage: war.damage, taken: war.taken };
    const first = (await as('POST', '/api/hunts/claim')).data;
    assert.ok(!first.report.system.includes(lineOf(war)));
    // The Moc knows nothing of it, nor does what else reads the character (the Arena, the Wieże, the Portale).
    assert.equal(first.character.level === 200 ? first.character.power?.total : power, power);
    assert.equal(engineCharacter(await row()).riding, undefined);
    const went = (await as('POST', '/api/hunts', { areaId: AREA, minutes: 60 })).data.character.activity;
    assert.deepEqual((await options()).mount, helps);
    assert.deepEqual(went.mount, { ...helps, name: war.name });
    // The Rumak's wait, and the 1% of a Znajomy since the choice.
    assert.deepEqual([before.endsAt - before.startedAt, went.endsAt - went.startedAt], [60 * MINUTE * 0.85, 60 * MINUTE * 0.84]);
    await as('POST', '/api/test/skip-time');
    const { report } = (await as('POST', '/api/hunts/claim')).data;
    assert.ok(report.system.includes(lineOf(war)), report.system.join('\n'));
    assert.equal(report.minutes, 60);
  });

  test('a Szybkie Polowanie with it too, and one that carries says nothing in the report of an exploration', async () => {
    await set(`settlement = '{"mount":${ALL}}'`);
    const quick = await as('POST', '/api/hunts/quick', { areaId: AREA });
    assert.equal(quick.status, 200, JSON.stringify(quick.data));
    assert.ok(quick.data.report.system.includes(lineOf(all)));
    await set(`settlement = '{"mount":${PACK}}', hp = 9999999`);
    const other = await as('POST', '/api/hunts/quick', { areaId: AREA });
    assert.ok(!other.data.report.system.some((text) => text.includes('Wierzchowiec')), other.data.report.system.join('\n'));
  });

  test('the chance of a defeat counts it', async () => {
    // A place where a warrior in its first clothes is neither sure to win nor to lose.
    await set('level = 80, class_level = 80');
    const chances = async () => (await as('GET', '/api/hunts/options?area=spider-gully&minutes=60')).data.areas[0].faint[60];
    const plain = await chances();
    assert.ok(plain > 0.2 && plain < 0.9, `${plain}`);
    await set(`settlement = '{"mount":${WAR}}'`);
    const riding = await chances();
    assert.ok(riding < plain, `${riding} against ${plain}`);
    // The one that carries changes nothing there.
    await set(`settlement = '{"mount":${PACK}}'`);
    assert.equal(await chances(), plain);
  });

  test('with the echoes of the Przymierze it helps the one who set out alone', async () => {
    const { cookie: other } = await signUp('druh');
    await call('POST', '/api/character', { cookie: other, body: { name: 'Lech', classId: 'mage', appearance: 'male' } });
    await (await db()).prepare("UPDATE characters SET level = 200, class_level = 200, hp = 999999, settlement = '{\"mount\":4}' WHERE name = 'Lech'").run();
    await set(`settlement = '{"mount":${WAR}}'`);
    const { data } = await as('POST', '/api/party/invite', { name: 'Lech' });
    await call('POST', '/api/party/accept', { cookie: other, body: { partyId: data.party.id } });
    const went = await as('POST', '/api/party/hunt', { areaId: AREA, minutes: 60 });
    assert.equal(went.status, 201, JSON.stringify(went.data));
    const { party, mount } = await options();
    assert.deepEqual(mount, { id: 'war', damage: war.damage, taken: war.taken });
    assert.deepEqual(party.roster.map((one) => one.character.riding ?? null), [mount, null]);
    // How each looks on the way: on its own mount.
    assert.deepEqual(party.looks.map((look) => look.mount), ['war', 'war']);
  });

  test("the works are shorter by the carrier's share, the Awatar's and the queue's too, the Mechanika's added, never a Kultywacja", async () => {
    const span = (work) => work.endsAt - work.startedAt;
    const gather = async (more = {}) => {
      const { status, data } = await as('POST', '/api/professions/gather', { herbs: ['comfrey'], minutes: 60, ...more });
      assert.equal(status, 201, JSON.stringify(data));
      return data.character;
    };
    await set("herbs = '{\"comfrey\":90}', avatar_at = 1");
    assert.deepEqual([(await character()).professions.haste, span((await gather()).activity)], [0, 60 * MINUTE]);
    // The work begun keeps its end; the next ones are shorter.
    await set(`settlement = '{"mount":${PACK}}'`);
    const hour = (share) => 60 * MINUTE * (1 - share);
    assert.deepEqual([(await character()).professions.haste, (await character()).activity.mount, span((await character()).activity)], [pack.work, undefined, 60 * MINUTE]);
    const avatars = (await gather({ avatar: true })).professions.avatar.activity;
    const carrier = { id: 'pack', work: pack.work, name: pack.name };
    assert.deepEqual([avatars.minutes, span(avatars), avatars.mount], [60, hour(pack.work), carrier]);
    const waiting = (await gather({ queue: 'the-next-one' })).professions.queue.workers[0].waiting[0];
    assert.deepEqual([waiting.span, waiting.mount], [hour(pack.work), carrier]);
    const meditation = (await as('POST', '/api/cultivation', { minutes: 60, queue: 'and-then-sit' })).data.character.professions.queue.workers[0].waiting[1];
    assert.deepEqual([meditation.span, meditation.mount], [60 * MINUTE, undefined]);
    // With the guild's Mechanika at its 10th level (10%) the two are added.
    await (await db()).prepare('DELETE FROM activities').run();
    await (await db()).prepare('DELETE FROM work_orders').run();
    await set("resources = '{\"wood\":5000,\"stone\":5000,\"iron-ore\":5000}'");
    const founded = await as('POST', '/api/guild/found', { name: 'Leśni Bracia', tag: 'LB' });
    assert.equal(founded.status, 200, JSON.stringify(founded.data));
    const { gold, resource } = laboratoryCostTo(10, content);
    await (await db()).prepare("INSERT INTO guild_seat (guild_id, building_id, gold, resource) SELECT id, 'mechanics', ?, ? FROM guilds").bind(gold, resource).run();
    const both = await gather();
    assert.ok(Math.abs(both.professions.haste - (0.1 + pack.work)) < 1e-9);
    assert.deepEqual([span(both.activity), both.activity.mount], [hour(both.professions.haste), carrier]);
    // The one for the fights does nothing here.
    await (await db()).prepare('DELETE FROM activities').run();
    await set(`settlement = '{"mount":${WAR}}'`);
    const alone = await gather();
    assert.deepEqual([alone.professions.haste, span(alone.activity), alone.activity.mount], [0.1, 54 * MINUTE, undefined]);
  });
});
