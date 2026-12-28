// The Prośby Gildii (src/server/guild-requests.js; the author's 346 A): one
// open request a member, 1 to 10 pieces of a material, a herb or a potion,
// never items or gold; the next one 8 hours after the last, at once after
// one taken back before anybody gave anything; a gift moves the
// pieces at once, never more than held or still missing, as goods the
// Encyklopedia leaves out, and moves the giver's trial of the Próby Gildii
// on; thanks once; the week's ranking; a request's time running out; herbs
// and potions only with room in the bag; a member who left has no request
// hanging, and old requests go with their gifts; characters of one account
// give each other nothing; both sides from character level 20 (830 A); what a
// Profesja gives asked for only once the character's own level there gets or makes
// it (the author, 28.12.2026); and
// a request the others may give to and have not seen lights their dots (the
// author, 22.12.2026).

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { bagCapacity, campLevels } from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const rules = content.guilds.requests;
const HOUR = 3600000;

describe('the Prośby Gildii through the API', () => {
  const { call, db, signUp } = useServer();
  const cookies = {};

  async function player(login, name, { level = 30 } = {}) {
    ({ cookie: cookies[login] } = await signUp(login));
    await call('POST', '/api/character', { cookie: cookies[login], body: { name, classId: 'warrior', appearance: 'female' } });
    await (await db()).prepare("UPDATE characters SET level = ?, class_level = ?, gold = 5000, herbs = '{}', potions = '{}' WHERE name = ?").bind(level, Math.min(level, 25), name).run();
  }
  const as = (login, method, path, body) => call(method, path, { cookie: cookies[login], body });
  const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
  const first = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).first();
  const ask = (login, body) => as(login, 'POST', '/api/guild/requests', body);
  const give = (login, requestId, count) => as(login, 'POST', '/api/guild/requests/give', { requestId, count });
  const stacks = async (name, column) => JSON.parse((await first(`SELECT ${column} AS value FROM characters WHERE name = ?`, name)).value);
  const setStacks = (name, column, value) => run(`UPDATE characters SET ${column} = ? WHERE name = ?`, JSON.stringify(value), name);

  beforeEach(async () => {
    await player('mistrz', 'Mistrz');
    await player('druh', 'Druh', { level: content.community.trade.minLevel });
    await as('mistrz', 'POST', '/api/guild/found', { name: 'Leśni Bracia', tag: 'LB' });
    const guildId = (await as('mistrz', 'GET', '/api/guild')).data.guild.id;
    await as('mistrz', 'POST', '/api/guild/invite', { name: 'Druh' });
    await as('druh', 'POST', '/api/guild/accept', { guildId });
  });

  test('one open request a member, 1 to 10 pieces of a material, a herb or a potion, never items or gold; the next one 8 hours after the last', async () => {
    assert.equal((await ask('mistrz', { kind: 'item', key: 'sword', count: 1 })).data.error.code, 'invalid_kind');
    assert.equal((await ask('mistrz', { kind: 'gold', key: 'gold', count: 5 })).data.error.code, 'invalid_kind');
    assert.equal((await ask('mistrz', { kind: 'material', key: 'nothing:common', count: 1 })).data.error.code, 'invalid_goods');
    assert.equal((await ask('mistrz', { kind: 'herb', key: 'comfrey', count: rules.most + 1 })).data.error.code, 'invalid_count');
    assert.equal((await ask('mistrz', { kind: 'herb', key: 'comfrey', count: 0 })).data.error.code, 'invalid_count');
    const made = await ask('mistrz', { kind: 'material', key: 'material:common', count: 5 });
    assert.equal(made.status, 200, JSON.stringify(made.data).slice(0, 300));
    assert.deepEqual([made.data.mine.goods.name, made.data.mine.count, made.data.mine.given, made.data.mine.state], ['Materiał pospolity', 5, 0, 'open']);
    assert.equal(made.data.waiting, true);
    const seen = (await as('druh', 'GET', '/api/guild/requests')).data;
    assert.deepEqual(
      seen.requests.map((request) => [request.name, request.goods.key, request.left, request.have, request.give]),
      [['Mistrz', 'material:common', 5, 0, 0]],
    );
    assert.equal((await ask('mistrz', { kind: 'herb', key: 'comfrey', count: 1 })).data.error.code, 'open_request');
    // Taken back before anybody gave anything: as if never made, so the next
    // one may be made at once (the author: "wycofanie prośby w Gildii przy
    // braku realizacji aktualnej daje możliwość od razu wystawienia nowej").
    const dropped = await as('mistrz', 'POST', '/api/guild/requests/cancel');
    assert.equal(dropped.data.text, rules.texts.cancelledFree);
    assert.equal(dropped.data.mine, null);
    assert.equal(dropped.data.nextAt, null);
    assert.deepEqual((await as('druh', 'GET', '/api/guild/requests')).data.requests, []);
    assert.equal((await as('mistrz', 'POST', '/api/guild/requests/cancel')).data.error.code, 'no_request');
    // Taken back after a gift: the gift stays, and the next one waits for the
    // hours after the last one made.
    const again = await ask('mistrz', { kind: 'material', key: 'material:common', count: 5 });
    assert.equal(again.status, 200, JSON.stringify(again.data).slice(0, 300));
    await setStacks('Druh', 'materials', { 'material:common': 1 });
    assert.equal((await give('druh', again.data.mine.id, 1)).status, 200);
    const cancelled = await as('mistrz', 'POST', '/api/guild/requests/cancel');
    assert.equal(cancelled.data.text, rules.texts.cancelled);
    // The request taken back leaves the card; only the wait for the next one
    // shows (the author: "Wycofane prośby powinny znikac i tylko pokazywać
    // czas przed kolejną prośbą"), and its gift is thanked at once.
    assert.equal(cancelled.data.mine, null);
    assert.ok(cancelled.data.nextAt > Date.now());
    assert.deepEqual(cancelled.data.ranking.map((one) => [one.name, one.pieces, one.thanks]), [['Druh', 1, 1]]);
    assert.equal((await ask('mistrz', { kind: 'herb', key: 'comfrey', count: 1 })).data.error.code, 'wait');
    await run('UPDATE guild_requests SET created_at = created_at - ?', rules.waitHours * HOUR + 60000);
    assert.equal((await ask('mistrz', { kind: 'herb', key: 'comfrey', count: 1 })).status, 200);
    // Not for those outside a guild.
    await player('obcy', 'Obcy');
    assert.equal((await ask('obcy', { kind: 'herb', key: 'comfrey', count: 1 })).data.error.code, 'no_guild');
  });

  test('a gift moves the pieces at once, never more than held or still missing; the asker thanks once; the week\'s ranking', async () => {
    await setStacks('Druh', 'materials', { 'material:common': 3 });
    await setStacks('Mistrz', 'materials', { 'material:common': 1 });
    const { mine } = (await ask('mistrz', { kind: 'material', key: 'material:common', count: 5 })).data;
    const offered = (await as('druh', 'GET', '/api/guild/requests')).data.requests[0];
    assert.deepEqual([offered.have, offered.give], [3, 3]);
    assert.equal((await give('druh', mine.id, 4)).data.error.code, 'not_enough');
    assert.equal((await give('druh', mine.id, 0)).data.error.code, 'invalid_count');
    assert.equal((await give('druh', 999, 1)).data.error.code, 'no_request');
    const given = await give('druh', mine.id, 3);
    assert.equal(given.status, 200, JSON.stringify(given.data).slice(0, 300));
    assert.deepEqual(await stacks('Druh', 'materials'), {});
    assert.equal((await stacks('Mistrz', 'materials'))['material:common'], 4);
    // Bought goods for the Encyklopedia, as a trade's.
    assert.equal((await stacks('Mistrz', 'foreign_stacks'))['material:material:common'], 3);
    assert.equal((await first('SELECT given FROM guild_requests')).given, 3);
    // No more than still missing.
    await setStacks('Druh', 'materials', { 'material:common': 10 });
    assert.equal((await give('druh', mine.id, 3)).data.error.code, 'too_many');
    assert.equal((await give('druh', mine.id, 2)).status, 200);
    assert.equal((await stacks('Druh', 'materials'))['material:common'], 8);
    const filled = (await as('mistrz', 'GET', '/api/guild/requests')).data.mine;
    assert.equal(filled.state, 'filled');
    assert.deepEqual(
      filled.gifts.map((gift) => [gift.name, gift.count, gift.thanked]),
      [
        ['Druh', 3, false],
        ['Druh', 2, false],
      ],
    );
    assert.equal((await give('druh', mine.id, 1)).data.error.code, 'closed');
    assert.equal((await give('mistrz', mine.id, 1)).data.error.code, 'own');
    // A gift not thanked for lights the asker's dot of the Prośby.
    assert.equal((await as('mistrz', 'GET', '/api/guild/todo')).data.todo.requests, true);
    assert.equal((await as('druh', 'GET', '/api/guild/todo')).data.todo.requests, false);
    // Thanks: once a gift, and only from the one who asked.
    const thanked = await as('mistrz', 'POST', '/api/guild/requests/thank', { giftId: filled.gifts[0].id });
    assert.equal(thanked.status, 200);
    assert.equal(thanked.data.mine.gifts[0].thanked, true);
    assert.equal((await as('mistrz', 'POST', '/api/guild/requests/thank', { giftId: filled.gifts[0].id })).data.error.code, 'thanked');
    assert.equal((await as('druh', 'POST', '/api/guild/requests/thank', { giftId: filled.gifts[1].id })).data.error.code, 'no_gift');
    // With every gift thanked for, the filled request is gone from the card
    // and only the wait for the next one shows (the author: "spelnione
    // prośby nie znikają").
    const last = await as('mistrz', 'POST', '/api/guild/requests/thank', { giftId: filled.gifts[1].id });
    assert.equal(last.status, 200);
    assert.equal(last.data.mine, null);
    assert.ok(last.data.nextAt > Date.now());
    assert.equal((await as('mistrz', 'GET', '/api/guild/requests')).data.mine, null);
    assert.equal((await as('mistrz', 'GET', '/api/guild/todo')).data.todo.requests, false);
    const { ranking } = (await as('druh', 'GET', '/api/guild/requests')).data;
    assert.deepEqual(
      ranking.map((one) => [one.name, one.pieces, one.thanks, one.own]),
      [['Druh', 5, 2, true]],
    );
  });

  // The author's 571 ("koniecznie"): the gems and ores of Górnictwo in the
  // Prośby Gildii too.
  test('#534: a gift counts the Skrzynia Konta and takes what it lacks from it only when asked', async () => {
    await setStacks('Druh', 'materials', { 'material:common': 1 });
    const { mine } = (await ask('mistrz', { kind: 'material', key: 'material:common', count: 6 })).data;
    const druh = await first("SELECT id, user_id FROM characters WHERE name = 'Druh'");
    const inChest = async () => (await first("SELECT count FROM chest_goods WHERE good = 'material:common'"))?.count ?? 0;
    // Nothing in the chest: asked or not, not enough.
    const none = await as('druh', 'POST', '/api/guild/requests/give', { requestId: mine.id, count: 3, fromChest: true });
    assert.equal(none.status, 409);
    assert.equal(none.data.error.message, 'Brakuje Ci tego także w Skrzyni Konta.');
    await run("INSERT INTO chest_goods (user_id, character_id, kind, good, count, traded) VALUES (?, ?, 'material', 'material:common', 4, 0)", druh.user_id, druh.id);
    const offered = (await as('druh', 'GET', '/api/guild/requests')).data.requests[0];
    assert.deepEqual([offered.have, offered.inChest, offered.give, offered.giveWithChest], [1, 4, 1, 5]);
    // Not asked to: nothing leaves the chest.
    assert.equal((await give('druh', mine.id, 3)).data.error.code, 'not_enough');
    assert.equal(await inChest(), 4);
    // Asked to: the two missing pieces come from the chest, all three go to the asker.
    const given = await as('druh', 'POST', '/api/guild/requests/give', { requestId: mine.id, count: 3, fromChest: true });
    assert.equal(given.status, 200, JSON.stringify(given.data).slice(0, 300));
    assert.equal(await inChest(), 2);
    assert.deepEqual(await stacks('Druh', 'materials'), {});
    assert.equal((await stacks('Mistrz', 'materials'))['material:common'], 3);
    assert.equal((await first('SELECT given FROM guild_requests')).given, 3);
    // Holding enough, the chest is left alone even when asked.
    await setStacks('Druh', 'materials', { 'material:common': 1 });
    assert.equal((await as('druh', 'POST', '/api/guild/requests/give', { requestId: mine.id, count: 1, fromChest: true })).status, 200);
    assert.equal(await inChest(), 2);
  });

  test('a request for a gem or an ore: no room in the bag needed, the gift as goods of a trade', async () => {
    assert.equal((await ask('mistrz', { kind: 'mineral', key: 'glass', count: 1 })).data.error.code, 'invalid_goods');
    // The minerals its Górnictwo digs.
    await setStacks('Mistrz', 'minerals', { amethyst: 1 });
    await setStacks('Mistrz', 'professions', { mining: { level: 15, xp: 0 } });
    const known = (await as('mistrz', 'GET', '/api/guild/requests')).data.known.filter((goods) => goods.kind === 'mineral');
    assert.deepEqual(
      known.map((goods) => [goods.key, goods.name, goods.rarity]),
      [
        ['agate', 'Agat', 'rare'],
        ['amethyst', 'Ametyst', 'unique'],
        ['quartz', 'Kwarc', 'common'],
        ['silver-ore', 'Srebrny kruszec', 'common'],
      ],
    );
    const made = await ask('mistrz', { kind: 'mineral', key: 'amethyst', count: 3 });
    assert.equal(made.status, 200, JSON.stringify(made.data).slice(0, 300));
    assert.deepEqual([made.data.mine.goods.name, made.data.mine.count], ['Ametyst', 3]);
    await setStacks('Druh', 'minerals', { amethyst: 2 });
    const offered = (await as('druh', 'GET', '/api/guild/requests')).data.requests[0];
    assert.deepEqual([offered.goods.kind, offered.have, offered.give], ['mineral', 2, 2]);
    const given = await give('druh', made.data.mine.id, 2);
    assert.equal(given.status, 200, JSON.stringify(given.data).slice(0, 300));
    assert.deepEqual(await stacks('Druh', 'minerals'), {});
    assert.equal((await stacks('Mistrz', 'minerals')).amethyst, 3);
    assert.equal((await stacks('Mistrz', 'foreign_stacks'))['mineral:amethyst'], 2);
  });

  // The author, 28.12.2026: „nie powinniśmy - pokazywać i udostępniać rzeczy, których
  // gracz jeszcze nie odkrył Profesją.”
  test('what a Profesja gives is asked for from the level of one\'s own that gets or makes it, held and in the Encyklopedia or not; giving is open to everybody', async () => {
    const level = { herbalism: 12, fishing: 28, farming: 1, alchemy: 10, cooking: 8 };
    await setStacks('Mistrz', 'professions', Object.fromEntries(Object.entries(level).map(([id, reached]) => [id, { level: reached, xp: 0 }])));
    for (const column of ['herbs', 'potions']) await setStacks('Mistrz', column, { [column === 'herbs' ? 'mistletoe' : 'jagna-balm']: 4 });
    await setStacks('Mistrz', 'discovered', { 'herb:arnica': 1, 'potion:mana': 1, 'mineral:ruby': 1, 'material:material:epic': 1 });
    await setStacks('Mistrz', 'materials', { 'material:common': 2 });
    const { known, texts } = (await as('mistrz', 'GET', '/api/guild/requests')).data;
    const of = (kind) => known.filter((one) => one.kind === kind).map((one) => one.key);
    const upTo = (list, most) => content[list].filter((one) => one.level <= most).map((one) => one.id);
    assert.deepEqual(of('herb').sort(), upTo('herbs', level.herbalism).sort());
    assert.deepEqual(of('potion').sort(), upTo('potions', level.alchemy).sort());
    assert.deepEqual(of('pantry').sort(), [...upTo('fish', level.fishing), ...upTo('crops', level.farming), ...upTo('dishes', level.cooking)].sort());
    // One never practised is at its first level, as on its own screen.
    assert.deepEqual(of('mineral').sort(), upTo('minerals', 1).sort());
    // The materials come from no Profesja: the Encyklopedia's and those held. And the three scrolls.
    assert.deepEqual([of('material').sort(), of('scroll').length], [['material:common', 'material:epic'], 3]);
    assert.ok(texts.how.some((line) => line.includes('gdy poziom Twojej Profesji pozwala')));

    // The server refuses the rest itself, and says from which level.
    for (const [kind, key, words] of [
      ['herb', 'mistletoe', 'O tę rzecz poprosisz od 65. poziomu Zielarstwa.'],
      ['potion', 'mana', 'O tę rzecz poprosisz od 14. poziomu Alchemii.'],
      ['mineral', 'ruby', 'O tę rzecz poprosisz od 80. poziomu Górnictwa.'],
      ['pantry', 'zander', 'O tę rzecz poprosisz od 34. poziomu Rybołówstwa.'],
      ['pantry', 'peas', 'O tę rzecz poprosisz od 3. poziomu Rolnictwa.'],
      ['pantry', 'oat-kissel', 'O tę rzecz poprosisz od 12. poziomu Gotowania.'],
    ]) {
      const { status, data } = await ask('mistrz', { kind, key, count: 1 });
      assert.deepEqual([status, data.error?.code, data.error?.message], [409, 'too_early', words], key);
    }
    assert.equal((await ask('mistrz', { kind: 'pantry', key: 'pike', count: 1 })).status, 200);

    // A request made before the rule hangs on, and one whose Zielarstwo is young gives to it.
    await run("UPDATE guild_requests SET kind = 'herb', good = 'mistletoe'");
    await setStacks('Druh', 'herbs', { mistletoe: 1 });
    const [hanging] = (await as('druh', 'GET', '/api/guild/requests')).data.requests;
    assert.deepEqual([hanging.goods.key, hanging.give], ['mistletoe', 1]);
    assert.equal((await give('druh', hanging.id, 1)).status, 200);
  });

  test('a Profesja not open to the character yet gives nothing to ask for', async () => {
    await run("UPDATE characters SET level = 20, professions = '{\"fishing\":{\"level\":90,\"xp\":0}}' WHERE name = 'Mistrz'");
    const { known } = (await as('mistrz', 'GET', '/api/guild/requests')).data;
    assert.deepEqual([...new Set(known.map((one) => one.kind))].sort(), ['herb', 'potion', 'scroll']);
    assert.equal((await ask('mistrz', { kind: 'pantry', key: 'roach', count: 1 })).data.error.code, 'too_early');
  });

  test('a gift moves the giver\'s trial of the Próby Gildii on, in the same batch', async () => {
    await as('druh', 'GET', '/api/guild/trials');
    // A board of one trial of gifts, running for every member (617).
    await run('UPDATE guild_trial_boards SET trials = ?, opened = 0', JSON.stringify([{ kind: 'gifts', size: 0, roll: 0 }]));
    await run("DELETE FROM guild_trials WHERE state = 'active'");
    assert.equal((await as('druh', 'GET', '/api/guild/trials')).data.trials[0].state, 'active');
    await setStacks('Druh', 'materials', { 'material:common': 10 });
    const { mine } = (await ask('mistrz', { kind: 'material', key: 'material:common', count: 5 })).data;
    await give('druh', mine.id, 2);
    const { trials } = (await as('druh', 'GET', '/api/guild/trials')).data;
    assert.equal(trials[0].progress, 2);
  });

  test('a request\'s time runs out: it hangs no more and takes nothing', async () => {
    await setStacks('Druh', 'materials', { 'material:common': 10 });
    const { mine } = (await ask('mistrz', { kind: 'material', key: 'material:common', count: 5 })).data;
    await run('UPDATE guild_requests SET ends_at = ?', Date.now() - 1000);
    assert.deepEqual((await as('druh', 'GET', '/api/guild/requests')).data.requests, []);
    const view = (await as('mistrz', 'GET', '/api/guild/requests')).data;
    assert.equal(view.mine.state, 'expired');
    assert.equal(view.waiting, false);
    assert.equal((await give('druh', mine.id, 1)).data.error.code, 'closed');
    assert.equal((await as('mistrz', 'POST', '/api/guild/requests/cancel')).data.error.code, 'no_request');
    // A new one, the hours after the last one made: the old one closes as run out.
    await run('UPDATE guild_requests SET created_at = ?', Date.now() - rules.openHours * HOUR);
    assert.equal((await ask('mistrz', { kind: 'material', key: 'material:common', count: 2 })).status, 200);
    assert.deepEqual(
      (await (await db()).prepare('SELECT state FROM guild_requests ORDER BY id').all()).results.map((row) => row.state),
      ['expired', 'open'],
    );
  });

  // The places of the bag the asker has left: its items take one each.
  const freePlaces = async () =>
    bagCapacity(campLevels({}, Date.now(), content), content) - (await first("SELECT COUNT(*) AS count FROM items i JOIN characters c ON c.id = i.character_id WHERE c.name = 'Mistrz' AND i.slot IS NULL")).count;

  // The asker's bag full of rings, every place of it.
  const fillBag = async () =>
    run('WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ?) INSERT INTO items (character_id, slot, data, created_at) SELECT ?, NULL, ?, 0 FROM n', await freePlaces(), (await first("SELECT id FROM characters WHERE name = 'Mistrz'")).id, JSON.stringify({ base: 'ring', slot: 'ring', level: 1, rarity: 'common', affixes: [] }));

  // Potions take no places since #337 (the author, 15.12.2026: „nie będą
  // liczone do pojemności plecaka”).
  test('potions go into the bag whatever it holds: a request and a gift need no room', async () => {
    await fillBag();
    assert.equal(await freePlaces(), 0);
    const potion = content.potions[0].id;
    await setStacks('Mistrz', 'potions', {});
    const asked = await ask('mistrz', { kind: 'potion', key: potion, count: 5 });
    assert.equal(asked.status, 200, JSON.stringify(asked.data));
    await setStacks('Druh', 'potions', { [potion]: 10 });
    assert.equal((await give('druh', asked.data.mine.id, 3)).status, 200);
    assert.equal((await stacks('Mistrz', 'potions'))[potion], 3);
    assert.equal((await stacks('Mistrz', 'foreign_stacks'))[`potion:${potion}`], 3);
    assert.equal((await stacks('Druh', 'potions'))[potion], 7);
    assert.equal((await give('druh', asked.data.mine.id, 2)).status, 200);
    assert.equal((await stacks('Mistrz', 'potions'))[potion], 5);
  });

  // Herbs take no places since 29.11.2026 (the author: „zioła muszą
  // przestać zajmować miejsce w plecaku”).
  test('herbs go into the bag whatever it holds: a request and a gift need no room', async () => {
    await fillBag();
    const asked = await ask('mistrz', { kind: 'herb', key: 'comfrey', count: 5 });
    assert.equal(asked.status, 200, JSON.stringify(asked.data));
    await setStacks('Druh', 'herbs', { comfrey: 10 });
    assert.equal((await give('druh', asked.data.mine.id, 5)).status, 200);
    assert.equal((await stacks('Mistrz', 'herbs')).comfrey, 5);
    assert.equal((await stacks('Mistrz', 'foreign_stacks'))['herb:comfrey'], 5);
  });

  test('a request of a member who left hangs no more; the requests closed before last week go with their gifts', async () => {
    await setStacks('Druh', 'materials', { 'material:common': 5 });
    const { mine } = (await ask('mistrz', { kind: 'material', key: 'material:common', count: 3 })).data;
    // The goods to ask for: those the character holds or has in its Encyklopedia.
    const seen = (await as('druh', 'GET', '/api/guild/requests')).data;
    assert.ok(seen.known.some((goods) => goods.kind === 'material' && goods.key === 'material:common'));
    assert.equal(seen.requests.length, 1);
    assert.equal((await as('mistrz', 'POST', '/api/guild/leave')).status, 200);
    assert.deepEqual((await as('druh', 'GET', '/api/guild/requests')).data.requests, []);
    assert.equal((await give('druh', mine.id, 1)).data.error.code, 'closed');
    // A request filled three weeks ago, with its gift: before last week at
    // any hour of the week. (A fortnight and an hour back fell on last
    // week's Monday when the test ran on a Sunday after 23:00 in Warsaw,
    // 15.11.2026, and the request stayed.)
    const druh = (await first("SELECT id FROM characters WHERE name = 'Druh'")).id;
    const mistrz = (await first("SELECT id FROM characters WHERE name = 'Mistrz'")).id;
    const guild = (await first('SELECT guild_id FROM guild_members WHERE character_id = ?', druh)).guild_id;
    const old = Date.now() - 21 * 24 * HOUR;
    const { meta } = await run(
      "INSERT INTO guild_requests (guild_id, character_id, kind, good, count, given, state, created_at, ends_at, closed_at) VALUES (?, ?, 'herb', 'comfrey', 1, 1, 'filled', ?, ?, ?)",
      guild,
      druh,
      old,
      old + rules.openHours * HOUR,
      old + HOUR,
    );
    await run('INSERT INTO guild_gifts (request_id, guild_id, giver_id, count, created_at) VALUES (?, ?, ?, 1, ?)', meta.last_row_id, guild, mistrz, old + HOUR);
    assert.equal((await ask('druh', { kind: 'material', key: 'material:rare', count: 2 })).status, 200);
    assert.equal((await first('SELECT COUNT(*) AS count FROM guild_requests WHERE id = ?', meta.last_row_id)).count, 0);
    assert.equal((await first('SELECT COUNT(*) AS count FROM guild_gifts')).count, 0);
    assert.equal((await first('SELECT COUNT(*) AS count FROM guild_requests')).count, 2);
  });

  test('characters of one account give each other nothing', async () => {
    await setStacks('Mistrz', 'materials', { 'material:common': 5 });
    const { mine } = (await ask('mistrz', { kind: 'material', key: 'material:common', count: 3 })).data;
    // A second character of Mistrz's account, played now, in the guild too.
    await call('POST', '/api/character', { cookie: cookies.mistrz, body: { name: 'Bliźniak', classId: 'mage', appearance: 'male' } });
    const twin = await first("SELECT id FROM characters WHERE name = 'Bliźniak'");
    const guild = await first("SELECT guild_id FROM guild_members m JOIN characters c ON c.id = m.character_id WHERE c.name = 'Mistrz'");
    await run('UPDATE characters SET level = 30 WHERE id = ?', twin.id);
    await run("INSERT INTO guild_members (character_id, guild_id, role, joined_at) VALUES (?, ?, 'member', 0)", twin.id, guild.guild_id);
    await setStacks('Bliźniak', 'materials', { 'material:common': 5 });
    const seen = (await as('mistrz', 'GET', '/api/guild/requests')).data.requests[0];
    assert.deepEqual([seen.sameAccount, seen.give], [true, 0]);
    assert.equal((await give('mistrz', mine.id, 1)).data.error.code, 'same_account');
  });

  test('asking and giving open at character level 20 for both sides; a request made before by one below it shows to no one else', async () => {
    const { minLevel } = content.community.trade;
    const lockedText = `Prośby w gildii otworzą się na ${minLevel}. poziomie postaci.`;
    await setStacks('Mistrz', 'materials', { 'material:common': 5 });
    await setStacks('Druh', 'materials', { 'material:common': 5 });
    // Druh below the level: no request of its own, no gift, and the card says why.
    await run("UPDATE characters SET level = ? WHERE name = 'Druh'", minLevel - 1);
    const early = await ask('druh', { kind: 'material', key: 'material:common', count: 2 });
    assert.deepEqual([early.status, early.data.error.code, early.data.error.message], [403, 'requests_level', lockedText]);
    const { mine } = (await ask('mistrz', { kind: 'material', key: 'material:common', count: 3 })).data;
    const seen = (await as('druh', 'GET', '/api/guild/requests')).data;
    assert.deepEqual([seen.locked, seen.texts.level, seen.requests.map((one) => [one.id, one.give])], [true, lockedText, [[mine.id, 0]]]);
    assert.equal((await as('mistrz', 'GET', '/api/guild/requests')).data.locked, false);
    const gift = await give('druh', mine.id, 1);
    assert.deepEqual([gift.status, gift.data.error.code], [403, 'requests_level']);
    assert.deepEqual([await stacks('Mistrz', 'materials'), await stacks('Druh', 'materials')], [{ 'material:common': 5 }, { 'material:common': 5 }]);
    assert.equal((await as('mistrz', 'POST', '/api/guild/requests/cancel')).status, 200);
    // A request Druh made at the level, and Druh below it now (as one made
    // before the rule): no one else sees it or fills it; Druh still sees it
    // and takes it back.
    await run("UPDATE characters SET level = ? WHERE name = 'Druh'", minLevel);
    const own = (await ask('druh', { kind: 'material', key: 'material:common', count: 2 })).data.mine;
    await run("UPDATE characters SET level = ? WHERE name = 'Druh'", minLevel - 1);
    assert.deepEqual((await as('mistrz', 'GET', '/api/guild/requests')).data.requests, []);
    const other = await give('mistrz', own.id, 1);
    assert.deepEqual([other.status, other.data.error.code, other.data.error.message], [409, 'requests_level_other', `Postać Druh dostanie dary dopiero od ${minLevel}. poziomu.`]);
    assert.deepEqual([await stacks('Mistrz', 'materials'), await stacks('Druh', 'materials')], [{ 'material:common': 5 }, { 'material:common': 5 }]);
    const card = (await as('druh', 'GET', '/api/guild/requests')).data;
    assert.deepEqual([card.mine.id, card.mine.state], [own.id, 'open']);
    assert.equal((await as('druh', 'POST', '/api/guild/requests/cancel')).status, 200);
  });

  // The author, 22.12.2026: „Prośby od Gildii powinny wywoływać
  // powiadomienie u innych graczy”. The page lights the dots while `asked`
  // is past the mark the server keeps (src/client/chat-news.js).
  describe('a request lights the dots of the others', () => {
    const asked = async (login) => (await as(login, 'GET', '/api/guild/todo')).data.asked;
    const mark = async (login) => (await as(login, 'GET', '/api/chat/latest')).data.seen.requests;
    // What the page does: the dots lit, and the card looked at.
    const lit = async (login) => (await asked(login)) > (await mark(login));
    async function look(login) {
      const card = (await as(login, 'GET', '/api/guild/requests')).data;
      assert.equal((await as(login, 'POST', '/api/chat/seen', { requests: card.asked })).status, 200);
    }
    const common = { kind: 'material', key: 'material:common', count: 5 };

    test('not of the one who asked, until seen, and again for the next one', async () => {
      assert.deepEqual([await lit('mistrz'), await lit('druh')], [false, false]);
      const { mine } = (await ask('mistrz', common)).data;
      assert.deepEqual([await asked('mistrz'), await asked('druh')], [0, mine.createdAt]);
      assert.equal(await lit('druh'), true);
      // A gift to thank for is another matter: `requests` stays as it was.
      assert.equal((await as('druh', 'GET', '/api/guild/todo')).data.todo.requests, false);
      await look('druh');
      assert.equal(await lit('druh'), false);
      // The mark only goes forward, and the chat's own marks keep it.
      await as('druh', 'POST', '/api/chat/seen', { requests: 1 });
      await as('druh', 'POST', '/api/chat/seen', { global: 1 });
      assert.equal(await mark('druh'), mine.createdAt);
      // Taken back and made anew: a new request.
      await as('mistrz', 'POST', '/api/guild/requests/cancel');
      assert.equal(await lit('druh'), false);
      await ask('mistrz', common);
      assert.equal(await lit('druh'), true);
    });

    test('no more once filled, taken back or out of time', async () => {
      await player('trzeci', 'Trzeci');
      const { guild_id: guild } = await first("SELECT guild_id FROM guild_members m JOIN characters c ON c.id = m.character_id WHERE c.name = 'Mistrz'");
      await run("INSERT INTO guild_members (character_id, guild_id, role, joined_at) VALUES ((SELECT id FROM characters WHERE name = 'Trzeci'), ?, 'member', 0)", guild);
      await setStacks('Druh', 'materials', { 'material:common': 10 });
      const { mine } = (await ask('mistrz', common)).data;
      assert.equal(await lit('trzeci'), true);
      await give('druh', mine.id, 5);
      assert.deepEqual([await asked('trzeci'), await asked('druh')], [0, 0]);
      // The one who asked has the gift to thank for, as before.
      assert.equal((await as('mistrz', 'GET', '/api/guild/todo')).data.todo.requests, true);
      await ask('druh', common);
      assert.equal(await lit('trzeci'), true);
      await as('druh', 'POST', '/api/guild/requests/cancel');
      assert.equal(await asked('trzeci'), 0);
      await ask('druh', common);
      assert.equal(await lit('trzeci'), true);
      await run("UPDATE guild_requests SET ends_at = ? WHERE state = 'open'", Date.now() - 1000);
      assert.equal(await asked('trzeci'), 0);
    });

    test('none for one who may not give: below the level, or of the same account', async () => {
      await run("UPDATE characters SET level = ? WHERE name = 'Druh'", content.community.trade.minLevel - 1);
      await ask('mistrz', common);
      assert.equal(await asked('druh'), 0);
      // At the level it may give: the request still open lights.
      await run("UPDATE characters SET level = ? WHERE name = 'Druh'", content.community.trade.minLevel);
      assert.equal(await lit('druh'), true);
      // A second character of Mistrz's account in the guild, played now.
      const { guild_id: guild } = await first("SELECT guild_id FROM guild_members m JOIN characters c ON c.id = m.character_id WHERE c.name = 'Mistrz'");
      await call('POST', '/api/character', { cookie: cookies.mistrz, body: { name: 'Bliźniak', classId: 'mage', appearance: 'male' } });
      await run("UPDATE characters SET level = 30 WHERE name = 'Bliźniak'");
      await run("INSERT INTO guild_members (character_id, guild_id, role, joined_at) VALUES ((SELECT id FROM characters WHERE name = 'Bliźniak'), ?, 'member', 0)", guild);
      assert.equal(await asked('mistrz'), 0);
    });

    test('one who joins hears of the requests still open, not of those closed, whatever it saw in the guild before', async () => {
      // Seen in the guild of before, after the request here was made.
      const { mine } = (await ask('mistrz', common)).data;
      await player('obcy', 'Obcy');
      await as('obcy', 'POST', '/api/guild/found', { name: 'Inna Gildia', tag: 'IG' });
      await as('obcy', 'POST', '/api/chat/seen', { requests: Date.now() });
      assert.equal(await asked('obcy'), 0);
      assert.equal((await as('obcy', 'POST', '/api/guild/leave')).status, 200);
      const guildId = (await as('mistrz', 'GET', '/api/guild')).data.guild.id;
      await as('mistrz', 'POST', '/api/guild/invite', { name: 'Obcy' });
      assert.equal((await as('obcy', 'POST', '/api/guild/accept', { guildId })).status, 200);
      assert.ok((await asked('obcy')) > mine.createdAt);
      assert.equal(await lit('obcy'), true);
      await look('obcy');
      assert.equal(await lit('obcy'), false);
      // Closed before it joined: nothing.
      await as('mistrz', 'POST', '/api/guild/requests/cancel');
      await player('nowy', 'Nowy');
      await as('mistrz', 'POST', '/api/guild/invite', { name: 'Nowy' });
      assert.equal((await as('nowy', 'POST', '/api/guild/accept', { guildId })).status, 200);
      assert.equal(await asked('nowy'), 0);
    });
  });
});
