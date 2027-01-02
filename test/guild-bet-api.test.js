// The guild's weekly bet with the Czart through the API (src/server/guild-bet.js, GUILD_BET;
// DECISIONS.md, „Zakład z Czartem”): the signature and the stake it takes once, the vote, the
// bet's beginning on Friday with its catch and never a word of it before, what of the members'
// deeds counts, how it ends and pays, once, and what becomes of it when a member leaves, a
// character is gone or the guild is. The names are synthetic.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { betCatches, betContract, betOffers, betStakeMost, betWeek } from '../src/engine/index.js';
import { readFeatures } from '../src/server/features.js';
import { betProgress } from '../src/server/guild-bet.js';
import { companionsOf, playerOf } from '../tools/difficulty-sim.mjs';
import { makeClimber } from './helpers/climb.js';
import { content } from './helpers/content.js';
import { linesOf } from './helpers/how-lines.js';
import { useServer } from './helpers/server.js';

const rules = content.guilds.bet;
const DEEDS = rules.deeds.map(({ id }) => id);
const [MINUTE, DAY] = [60000, 86400000];
// January 2027 on the Polish clock, in winter; the 11th is a Monday.
const january = (date, hour = 0, minute = 0) => Date.UTC(2027, 0, date, hour - 1, minute);
const [TUESDAY, THURSDAY, FRIDAY, SATURDAY, SUNDAY, MONDAY] = [january(12, 12), january(14, 12), january(15, 9), january(16, 12), january(17, 12), january(18, 9)];
const WEEK = '2027-01-11';
const NEXT = '2027-01-18';
const PURSE = 1000000;
const ON = { TEST_CLOCK: 'on', GUILD_BOARD: 'on', GUILD_BET: 'on', PROFESSIONS: 'on', ARENA: 'on' };
const NAMES = { wodz: 'Wojmir', kmiec: 'Krasa', baba: 'Bogna', dziad: 'Dalibor', obcy: 'Obcy' };
const MEMBERS = ['wodz', 'kmiec', 'baba'];

// The guild „Gontyna” of three with a full purse on the 150th level, and Obcy outside it.
function guildAt(vars) {
  const { server, call, db, signUp } = useServer(vars);
  const cookies = {};
  const here = { clock: TUESDAY, guildId: null, server };
  const as = (login, method, path, body) => call(method, path, { cookie: cookies[login], body, now: here.clock });
  const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
  const first = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).first();
  const all = async (sql, ...binds) => (await (await db()).prepare(sql).bind(...binds).all()).results;
  const idOf = async (login) => (await first('SELECT id FROM characters WHERE name = ?', NAMES[login])).id;
  const goldOf = async (login) => (await first('SELECT gold FROM characters WHERE name = ?', NAMES[login])).gold;

  async function player(login) {
    ({ cookie: cookies[login] } = await signUp(login));
    await as(login, 'POST', '/api/character', { name: NAMES[login], classId: 'warrior', appearance: 'female' });
    await run('UPDATE characters SET level = 150, class_level = 100, gold = ? WHERE name = ?', PURSE, NAMES[login]);
  }
  async function join(login) {
    await as('wodz', 'POST', '/api/guild/invite', { name: NAMES[login] });
    assert.equal((await as(login, 'POST', '/api/guild/accept', { guildId: here.guildId })).status, 200);
  }
  beforeEach(async () => {
    here.clock = TUESDAY;
    for (const login of [...MEMBERS, 'obcy']) await player(login);
    const founded = await as('wodz', 'POST', '/api/guild/found', { name: 'Gontyna', tag: 'GT' });
    assert.equal(founded.status, 200, JSON.stringify(founded.data));
    here.guildId = founded.data.guild.id;
    for (const login of MEMBERS.slice(1)) await join(login);
    await run('UPDATE characters SET gold = ?', PURSE);
    await run('UPDATE sessions SET expires_at = ?', TUESDAY + 400 * DAY);
  });
  return { ...here, here, as, run, first, all, db, idOf, goldOf, player, join };
}

describe('the bet with the Czart through the API', () => {
  const { here, as, run, first, all, db, idOf, goldOf, player, join } = guildAt(ON);
  const page = async (login = 'wodz') => {
    const { status, data } = await as(login, 'GET', '/api/guild/bet');
    assert.equal(status, 200, JSON.stringify(data));
    return data;
  };
  const sign = async (login, stake = 1000, bet = null) => as(login, 'POST', '/api/guild/bet/sign', { bet: bet ?? (await page(login)).bet.id, stake });
  const claim = (login, bet) => as(login, 'POST', '/api/guild/bet/claim', { bet });
  const vote = (login, contract, week) => as(login, 'POST', '/api/guild/bet/vote', { contract, ...(week && { week }) });
  const todo = async (login) => (await as(login, 'GET', '/api/guild/todo')).data.todo.bet;
  const cron = async () => here.server.getWorker().scheduled({ cron: '* * * * *', scheduledTime: new Date(here.clock) });
  const betOf = (week = WEEK) => first('SELECT * FROM guild_bets WHERE guild_id = ? AND week = ?', here.guildId, week);
  const signature = async (login) => first('SELECT * FROM guild_bet_signers WHERE character_id = ? ORDER BY week DESC', await idOf(login));
  const text = (html) => String(html).replaceAll('\u00a0', ' ');
  // The week's contract another one than the vote made it.
  async function contract(id) {
    await page();
    const { part, bonus } = betContract(id, content);
    await run('UPDATE guild_bets SET contract = ?, part = ?, bonus = ? WHERE week = ?', id, part, bonus, WEEK);
  }
  const refused = (answer, status, code) => assert.deepEqual([answer.status, answer.data.error?.code], [status, code], JSON.stringify(answer.data).slice(0, 300));
  // Signed by all three, at `clock`.
  async function signed(id = 'creatures-easy', stake = 1000) {
    await contract(id);
    for (const login of MEMBERS) assert.equal((await sign(login, stake)).status, 200);
  }
  // What a signer has done by now, as if its deeds had been claimed.
  const did = async (login, total, more = {}) => {
    const { sunday = 0, evening = 0, hard = 0, hell = 0 } = more;
    await run('UPDATE guild_bet_signers SET total = ?, sunday = ?, evening = ?, hard = ?, hell = ? WHERE character_id = ?', total, sunday, evening, hard, hell, await idOf(login));
  };
  // The bet begun with the catch of the test's choice.
  async function begun(id, terms = {}) {
    await signed(id);
    here.clock = FRIDAY;
    await page();
    const { catch: which = null, toll = 0, cap = null } = terms;
    await run('UPDATE guild_bets SET catch = ?, toll = ?, cap = ?, goal = ?', which, toll, cap, betContract(id, content).part * 3);
  }

  test("the week's contract on the table: who signs stakes its gold once, and nobody twice", async () => {
    // The guild's first week: the easy one of its three.
    const seen = await page();
    const [easy] = betOffers(here.guildId, WEEK, DEEDS, content);
    assert.equal(seen.bet.state, 'open');
    assert.equal(seen.bet.name, betContract(easy, content).name);
    assert.equal(seen.bet.bonus, 50);
    assert.equal(seen.bet.small, 'Bez haczyka. Naprawdę.');
    assert.match(seen.bet.task.text, /^Od piątku do niedzieli .* po \{goal\} na osobę\.$/);
    assert.equal(seen.says, 'Nikt się nie odważy? Szkoda.');
    assert.equal(seen.bet.signatures, '0 podpisów');
    assert.deepEqual([seen.bet.sign.least, seen.bet.sign.most], [100, betStakeMost(150, content)]);
    assert.equal(seen.changesAt, january(15));

    await contract('creatures-medium');
    const { version } = await first('SELECT version FROM characters WHERE name = ?', NAMES.kmiec);
    const answer = await sign('kmiec', 173000);
    assert.equal(answer.status, 200, JSON.stringify(answer.data));
    assert.equal(answer.data.character.gold, PURSE - 173000);
    assert.equal(answer.data.bet.mine.stake, 173000);
    assert.equal(answer.data.bet.part, '330 stworów');
    assert.equal(answer.data.says, 'Lubię odważnych.');
    assert.equal(answer.data.bet.sign, undefined);
    assert.equal(await goldOf('kmiec'), PURSE - 173000);
    assert.equal((await first('SELECT version FROM characters WHERE name = ?', NAMES.kmiec)).version, version + 1);

    // The same again, as by a phone that lost the answer: the answer alone. Another stake: no.
    const again = await sign('kmiec', 173000);
    assert.deepEqual([again.status, again.data.bet.mine.stake], [200, 173000]);
    refused(await sign('kmiec', 1000), 409, 'signed');
    assert.equal(await goldOf('kmiec'), PURSE - 173000);

    // Two taps at once.
    const { bet } = await page('baba');
    const taps = await Promise.all([1, 2].map(() => sign('baba', 2000, bet.id)));
    assert.deepEqual(taps.map(({ status }) => status), [200, 200], JSON.stringify(taps.map(({ data }) => data.error)));
    assert.equal(await goldOf('baba'), PURSE - 2000);
    // And two with other stakes: one of them.
    const other = await Promise.all([3000, 4000].map((stake) => sign('wodz', stake, bet.id)));
    assert.deepEqual(other.map(({ status }) => status).sort(), [200, 409]);
    const { stake } = await signature('wodz');
    assert.equal(await goldOf('wodz'), PURSE - stake);

    const both = await page('baba');
    assert.deepEqual([both.bet.signed, both.bet.signatures, both.bet.pot], [3, '3 podpisy', 173000 + 2000 + stake]);
    assert.equal(both.bet.task.text, 'Od piątku do niedzieli pokonajcie razem {goal}.');
    assert.equal(both.bet.task.goal, '990 stworów');
    assert.equal(both.bet.small, 'Jest też drobny druk. Pokażę go w piątek.');
    assert.equal(both.bet.faces.length, 3);
    assert.equal((await all('SELECT id FROM guild_bet_signers')).length, 3);
  });

  test('no stake but a whole one within the limits and the purse, no other bet than the one shown, no one from outside', async () => {
    const { bet } = await page();
    const most = betStakeMost(150, content);
    for (const stake of [0, -1000, 50, 150, 1000.5, most + 1000, 1e15, '1000', null, undefined, [1000], true]) {
      const answer = await as('kmiec', 'POST', '/api/guild/bet/sign', { bet: bet.id, stake });
      refused(answer, 400, 'invalid_stake');
      if (stake === 0) assert.equal(text(answer.data.error.message), 'Możesz postawić od 100 do 173 000 zł.');
    }
    for (const id of [bet.id + 1, 0, null, undefined, String(bet.id)]) refused(await as('kmiec', 'POST', '/api/guild/bet/sign', { bet: id, stake: 1000 }), 409, 'changed');
    await run('UPDATE characters SET gold = 999 WHERE name = ?', NAMES.kmiec);
    refused(await sign('kmiec', 1000), 409, 'no_gold');
    assert.equal(await goldOf('kmiec'), 999);
    assert.equal((await sign('kmiec', 900)).status, 200);
    assert.equal(await goldOf('kmiec'), 99);
    assert.notEqual((await as('obcy', 'POST', '/api/guild/bet/sign', { bet: bet.id, stake: 1000 })).status, 200);
    assert.equal(await goldOf('obcy'), PURSE);
    assert.equal((await all('SELECT id FROM guild_bet_signers')).length, 1);
    // From Friday there is no signing.
    here.clock = FRIDAY;
    refused(await sign('baba', 1000, bet.id), 409, 'closed');
    assert.equal(await goldOf('baba'), PURSE);
  });

  test("a purse emptied between the page's look and the signature takes nothing and goes nowhere below zero", async () => {
    const { bet } = await page();
    await run('UPDATE characters SET gold = 1500 WHERE name = ?', NAMES.kmiec);
    // Two things bought at once with the same gold: the signature, and a gift to the Siedziba.
    const [answer] = await Promise.all([sign('kmiec', 1000, bet.id), run('UPDATE characters SET gold = gold - 1000, version = version + 1 WHERE name = ? AND gold >= 1000', NAMES.kmiec)]);
    const gold = await goldOf('kmiec');
    assert.equal(gold, answer.status === 200 && (await signature('kmiec')) ? 500 : 500, `${answer.status}: ${gold}`);
    assert.ok(gold >= 0);
    assert.equal(Boolean(await signature('kmiec')), answer.status === 200);
  });

  test('a contract of a place the character has not reached waits for its level', async () => {
    await contract('arena-easy');
    await run('UPDATE characters SET level = 5 WHERE name = ?', NAMES.baba);
    const { bet } = await page('baba');
    assert.equal(bet.sign, undefined);
    const { level } = content.unlocksById.arena;
    assert.equal(bet.locked, `Ten zakład podpiszesz od ${level}. poziomu.`);
    const answer = await sign('baba', 100, bet.id);
    refused(answer, 403, 'locked');
    assert.equal(answer.data.error.message, bet.locked);
    assert.equal(await goldOf('baba'), PURSE);
    await contract('fish-easy');
    assert.match((await page('baba')).bet.locked, /^Ten zakład podpiszesz od \d+\. poziomu\.$/);
    await contract('creatures-easy');
    assert.equal((await page('baba')).bet.locked, null);
  });

  test('the vote for the week to come: changed at will, the most votes win, a tie the easier, one who left decides nothing', async () => {
    const { vote: ballot } = await page();
    const [easy, medium, hard] = betOffers(here.guildId, NEXT, DEEDS, content);
    assert.deepEqual(ballot.offers.map(({ id }) => id), [easy, medium, hard]);
    assert.deepEqual(ballot.offers.map(({ bonus }) => bonus), [50, 100, 200]);
    assert.deepEqual(ballot.offers.map(({ small }) => small), ['Bez haczyka. Naprawdę.', 'Z haczykiem.', 'Z haczykiem.']);
    assert.equal(ballot.week, NEXT);
    assert.equal(ballot.line, 'nikt jeszcze nie zagłosował');

    const cast = await vote('kmiec', hard, NEXT);
    assert.equal(cast.status, 200, JSON.stringify(cast.data));
    assert.equal(cast.data.text, `Twój głos: ${betContract(hard, content).name}.`);
    assert.deepEqual(cast.data.vote.offers.map(({ votes, mine, leading }) => [votes, mine, leading]), [['0 głosów', false, false], ['0 głosów', false, false], ['1 głos', true, true]]);
    assert.equal(cast.data.vote.line, `prowadzi: ${betContract(hard, content).name}`);
    // Changed: one vote still. Then a tie, where the easier one leads.
    await vote('kmiec', medium, NEXT);
    await vote('baba', hard);
    const tied = (await page()).vote;
    assert.deepEqual(tied.offers.map(({ votes }) => votes), ['0 głosów', '1 głos', '1 głos']);
    assert.equal(tied.offers.find(({ leading }) => leading).id, medium);
    await vote('wodz', hard);

    refused(await vote('kmiec', betOffers(here.guildId, WEEK, DEEDS, content)[0]), 409, 'not_offered');
    for (const wrong of ['dragons-easy', 7, null, undefined]) refused(await vote('kmiec', wrong), 409, 'not_offered');
    refused(await vote('kmiec', easy, WEEK), 409, 'changed');
    assert.notEqual((await vote('obcy', easy, NEXT)).status, 200);

    // One that leaves takes its vote along: one against one again.
    assert.equal((await as('baba', 'POST', '/api/guild/leave')).status, 200);
    assert.deepEqual((await page()).vote.offers.map(({ votes }) => votes), ['0 głosów', '1 głos', '1 głos']);
    here.clock = january(17, 23, 59);
    assert.equal((await vote('kmiec', medium, NEXT)).status, 200);
    here.clock = january(18);
    const monday = await page();
    assert.equal(monday.bet.name, betContract(medium, content).name);
    assert.equal(monday.vote.week, '2027-01-25');
    assert.equal(monday.vote.line, 'nikt jeszcze nie zagłosował');
    // The week before's page votes for a week on the table already.
    refused(await vote('kmiec', hard, NEXT), 409, 'changed');
    // And a week nobody voted for has its easy contract, laid by the cron.
    here.clock = january(25, 0, 1);
    await cron();
    assert.equal((await betOf('2027-01-25')).contract, betOffers(here.guildId, '2027-01-25', DEEDS, content)[0]);
  });

  test('two signatures on Friday: no bet, and every stake back at once, and once', async () => {
    await contract('creatures-hard');
    await sign('kmiec', 5000);
    await sign('baba', 173000);
    here.clock = january(15) - 1;
    assert.equal((await page('kmiec')).bet.state, 'open');
    assert.equal(await goldOf('kmiec'), PURSE - 5000);
    here.clock = january(15);
    // Looked at by all at once, and by the cron.
    const [mine, , theirs] = await Promise.all([page('kmiec'), cron(), page('wodz'), page('baba')]);
    assert.equal(mine.bet.state, 'void');
    assert.equal(mine.says, 'Zabierzcie swoje złoto i wróćcie, jak będzie was więcej.');
    assert.deepEqual(mine.bet.lines, ['Czart zakłada się z co najmniej trzema osobami. Twoje złoto wróciło do Ciebie.']);
    // Back in the purse the page shows, too.
    assert.equal(mine.character.gold, PURSE);
    assert.equal(theirs.character, undefined);
    // One that staked nothing hears of no gold.
    assert.deepEqual(theirs.bet.lines, ['Czart zakłada się z co najmniej trzema osobami.']);
    assert.deepEqual([await goldOf('kmiec'), await goldOf('baba'), await goldOf('wodz')], [PURSE, PURSE, PURSE]);
    await cron();
    await page('baba');
    assert.deepEqual([await goldOf('kmiec'), await goldOf('baba')], [PURSE, PURSE]);
    refused(await claim('kmiec', (await betOf()).id), 409, 'nothing');
    // No catch was drawn, and nothing counts any more.
    assert.equal((await betOf()).catch, null);
    here.clock = MONDAY;
    await cron();
    await page('kmiec');
    assert.deepEqual([(await betOf()).state, await goldOf('kmiec')], ['void', PURSE]);
  });

  test('three signatures on Friday: the bet begins, with one catch for all, of which nothing was told before', async () => {
    await contract('creatures-hard');
    // All that is answered, but for the rules, whose example names one of the catches to everyone.
    const told = [];
    const say = async (answer) => told.push(JSON.stringify({ ...(await answer).data, rules: undefined }));
    for (const login of MEMBERS) await say(sign(login, 1000));
    await say(vote('wodz', betOffers(here.guildId, NEXT, DEEDS, content)[2]));
    here.clock = january(15) - 1;
    await cron();
    for (const path of ['/api/guild/bet', '/api/guild/todo', '/api/guild/shrine', '/api/guild', '/api/guild/chronicle', '/api/character', '/api/content', '/api/faq']) await say(as('kmiec', 'GET', path));
    const catches = rules.catches.flatMap(({ text: words, levels }) => [words, ...Object.values(levels).map((level) => level.text)]).filter(Boolean).map((words) => words.split('{count}').sort((a, b) => b.length - a.length)[0].trim());
    for (const answer of told) for (const words of catches) assert.ok(!answer.includes(words), `„${words}” in ${answer.slice(0, 200)}`);
    for (const { bet } of told.map((answer) => JSON.parse(answer)).filter((answer) => answer.bet?.state)) assert.deepEqual([bet.state, bet.small, bet.catchNew, ...['catch', 'toll', 'cap', 'goal'].map((key) => bet[key])], ['open', 'Jest też drobny druk. Pokażę go w piątek.', false, ...Array(4).fill(undefined)]);
    const before = await betOf();
    assert.deepEqual([before.state, before.catch, before.goal, before.toll, before.cap, before.began_at], ['open', null, null, 0, null, null]);

    here.clock = january(15);
    const looks = await Promise.all(MEMBERS.map(page));
    const bet = await betOf();
    assert.equal(bet.state, 'running');
    assert.ok(betCatches(betContract('creatures-hard', content), content, Array(3).fill({ level: 150, classLevel: 100, before: 0 })).includes(bet.catch), bet.catch);
    assert.equal(bet.goal, bet.catch === 'extra' ? 1425 : 1140);
    assert.equal(new Set(looks.map(({ bet: one }) => one.small)).size, 1);
    assert.match(looks[0].bet.small, /^Drobnym drukiem: /);
    // The Czart's „drobiazg” once to each who signed, then how they are doing.
    assert.ok(looks.every(({ says }) => says === 'Zapomniałem o jednym drobiazgu. Czytaliście drobny druk?'));
    here.clock = FRIDAY;
    assert.equal((await page()).says, 'Słabo wam idzie. Mnie to nie przeszkadza.');
    assert.equal(looks[0].changesAt, january(18));
    // Told by the guild's Kronika, once.
    await cron();
    const lines = (await as('wodz', 'GET', '/api/guild/chronicle')).data.lines.map((one) => one.text).filter((one) => one.includes('drobny druk'));
    assert.equal(lines.length, 1);
    assert.equal(`Drobnym drukiem: ${lines[0].replace('Czart pokazał drobny druk: ', '')}`, looks[0].bet.small);
    assert.equal(await goldOf('kmiec'), PURSE - 1000);
  });

  test('the catch is drawn anew for every bet, whatever the guild, the week and the signers', async () => {
    await signed('creatures-hard');
    here.clock = FRIDAY;
    const drawn = new Set();
    for (let turn = 0; turn < 14 && drawn.size < 2; turn += 1) {
      await run("UPDATE guild_bets SET state = 'open', catch = NULL, goal = NULL, toll = 0, cap = NULL, began_at = NULL");
      await page();
      drawn.add((await betOf()).catch);
    }
    assert.ok(drawn.size > 1, `always ${[...drawn]}`);
  });

  test('a claimed exploration counts once, by the moment of its claim, and only from Friday to Sunday', async () => {
    await signed('creatures-easy');
    const trip = async (login, at, more = {}) => {
      here.clock = at - 10 * MINUTE;
      const started = await as(login, 'POST', '/api/hunts', { areaId: 'windfalls-edge', minutes: 5, ...more });
      assert.equal(started.status, 201, JSON.stringify(started.data).slice(0, 300));
      here.clock = at;
      // Two taps at once bring it once.
      const taps = await Promise.all([1, 2].map(() => as(login, 'POST', '/api/hunts/claim')));
      const [claimed] = taps.filter(({ status }) => status === 200);
      assert.ok(claimed, JSON.stringify(taps.map(({ data }) => data)).slice(0, 300));
      return claimed.data.report.fights.filter((fight) => fight.won === true).reduce((sum, fight) => sum + fight.enemies.length, 0);
    };
    const counts = async (login = 'kmiec') => {
      const { total, sunday, evening, hard, hell } = await signature(login);
      return [total, sunday, evening, hard, hell];
    };
    assert.ok((await trip('kmiec', january(14, 23, 59))) > 0);
    assert.deepEqual(await counts(), [0, 0, 0, 0, 0]);
    // Set out on Thursday, claimed in Friday's first minutes, before the bet has begun.
    const early = await trip('kmiec', january(15, 0, 1));
    assert.ok(early > 0);
    assert.deepEqual(await counts(), [early, 0, 0, 0, 0]);
    assert.equal((await page('kmiec')).bet.done, early);
    const hard = await trip('kmiec', january(15, 15, 59), { hard: true });
    assert.deepEqual(await counts(), [early + hard, 0, 0, hard, 0]);
    const hell = await trip('kmiec', january(16, 16, 1), { hell: true });
    assert.deepEqual(await counts(), [early + hard + hell, 0, hell, hard + hell, hell]);
    const late = await trip('kmiec', january(17, 23, 59));
    assert.deepEqual(await counts(), [early + hard + hell + late, late, hell + late, hard + hell, hell]);
    await trip('kmiec', january(18, 0, 1));
    assert.deepEqual(await counts(), [early + hard + hell + late, late, hell + late, hard + hell, hell]);
    // Nothing of it is the others'.
    assert.deepEqual(await counts('baba'), [0, 0, 0, 0, 0]);
  });

  test('each deed counts for the contract of its own kind and for no other', async () => {
    await signed('creatures-easy');
    const id = await idOf('kmiec');
    const database = await db();
    readFeatures(ON);
    const at = january(17, 18);
    const gains = { creatures: { kills: { boar: 3, wolf: 4 } }, herbs: { herbs: { arnica: 20 } }, minerals: { minerals: { quartz: 5 } }, fish: { fish: { roach: 6 } }, crops: { crops: { rye: 9 } }, hours: { minutes: 480, trip: 'hard' }, arena: { arenaFights: 1, arenaWins: 1 } };
    const brought = { creatures: 7, herbs: 20, minerals: 5, fish: 6, crops: 9, hours: 480, arena: 1 };
    try {
      for (const deed of DEEDS) {
        await run('UPDATE guild_bet_signers SET deed = ?, total = 0, sunday = 0, evening = 0, hard = 0, hell = 0', deed);
        for (const progress of Object.values(gains)) await database.batch([database.prepare('SELECT 1'), ...betProgress(database, id, progress, at)]);
        // All at once the same.
        await database.batch([database.prepare('SELECT 1'), ...betProgress(database, id, Object.assign({}, ...Object.values(gains)), at)]);
        const one = brought[deed];
        const { total, sunday, evening, hard, hell } = await signature('kmiec');
        assert.deepEqual([total, sunday, evening, hard, hell], [2 * one, 2 * one, 2 * one, deed === 'hours' ? 2 * one : one, 0], deed);
      }
      // A fight lost on the Arena brings nothing, as what belongs to no bet.
      for (const none of [{ arenaFights: 1, arenaWins: 0 }, { orders: 2 }]) assert.deepEqual(betProgress(database, id, none, at), []);
      assert.deepEqual(betProgress(database, id, gains.creatures, january(14, 23)), []);
      // Nothing for a bet given back or for one of another week.
      await run('UPDATE guild_bet_signers SET total = 0, settled_at = 1');
      await database.batch([database.prepare('SELECT 1'), ...betProgress(database, id, gains.arena, at)]);
      await run('UPDATE guild_bet_signers SET settled_at = NULL');
      await database.batch([database.prepare('SELECT 1'), ...betProgress(database, id, gains.arena, at + 7 * DAY)]);
      assert.equal((await signature('kmiec')).total, 0);
    } finally {
      readFeatures({});
    }
  });

  test('each catch takes away what it says, and the page counts as the end will', async () => {
    const shown = async (id, terms, done) => {
      await run('DELETE FROM guild_bets');
      here.clock = TUESDAY;
      await begun(id, terms);
      await did('kmiec', ...done);
      await did('baba', 10);
      here.clock = SUNDAY;
      const { bet } = await page('kmiec');
      return [bet.done, text(bet.score), bet.small, bet.doers.map(({ done: one, of }) => `${one}/${of}`).join(' ')];
    };
    const much = { sunday: 50, evening: 120, hard: 90, hell: 40 };
    assert.deepEqual(await shown('creatures-easy', {}, [300, much]), [310, '{done} z 900 stworów', 'Bez haczyka. Naprawdę.', '300/300 10/300 0/300']);
    assert.deepEqual(await shown('creatures-medium', { catch: 'sunday' }, [300, much]), [260, '{done} z 990 stworów', 'Drobnym drukiem: w niedzielę nic się nie liczy.', '250/330 10/330 0/330']);
    assert.deepEqual(await shown('creatures-medium', { catch: 'toll', toll: 66 }, [300, much]), [234, '{done} z 990 stworów', 'Drobnym drukiem: pierwszych 66 stworów od każdej osoby nie liczę.', '234/330 0/330 0/330']);
    assert.deepEqual(await shown('creatures-medium', { catch: 'cap', cap: 250 }, [300, much]), [260, '{done} z 990 stworów', 'Drobnym drukiem: od jednej osoby liczy się najwyżej 250 stworów.', '250/330 10/330 0/330']);
    assert.deepEqual(await shown('creatures-medium', { catch: 'evening' }, [300, much]), [120, '{done} z 990 stworów', 'Drobnym drukiem: liczy się tylko to, co odbierzecie między 16:00 a północą.', '120/330 0/330 0/330']);
    assert.deepEqual((await shown('creatures-medium', { catch: 'hard-trips' }, [300, much]))[0], 90);
    assert.deepEqual((await shown('creatures-hard', { catch: 'hell-trips' }, [300, much]))[0], 40);
    // Hours are counted in minutes and read in whole hours.
    assert.deepEqual(await shown('hours-hard', { catch: 'toll', toll: 840 }, [840 + 119, {}]), [1, '{done} z 165 godzin', 'Drobnym drukiem: pierwszych 14 godzin od każdej osoby nie liczę.', '1/55 0/55 0/55']);
    assert.deepEqual(await shown('arena-medium', { catch: 'toll', toll: 3 }, [20, {}]), [24, '{done} z 51 wygranych', 'Drobnym drukiem: pierwszych 3 wygranych od każdej osoby nie liczę.', '17/17 7/17 0/17']);
  });

  test('won: the gold claimed once, in two taps at once too, with the stake alone for one that did nothing; and the Sława and the Kronika', async () => {
    await begun('creatures-medium', { catch: 'sunday' });
    await did('wodz', 940, { sunday: 100 });
    await did('kmiec', 150);
    here.clock = january(18) - 1;
    const sunday = await page();
    assert.equal(sunday.says, 'Już? Ktoś wam musiał pomagać.');
    assert.deepEqual(sunday.results, []);
    refused(await claim('wodz', sunday.bet.id), 409, 'nothing');

    here.clock = MONDAY;
    const ranking = async () => (await as('wodz', 'GET', '/api/ranking/guilds')).data;
    await Promise.all([cron(), page('kmiec'), page('baba')]);
    const bet = await betOf();
    assert.deepEqual([bet.state, bet.done, bet.fame, bet.fame_week], ['won', 990, 32, NEXT]);
    const won = await page();
    assert.equal(won.says, 'Niech będzie. Zabierajcie to złoto, zanim się rozmyślę.');
    const [result] = won.results;
    assert.deepEqual([result.state, result.label, result.title, result.stake, result.added, result.pays, result.idle, result.fame], ['won', 'Zakład z zeszłego tygodnia', 'Czart przegrał', 1000, 1000, 2000, null, 'Gildia dostaje 32 Sławy.']);
    assert.equal(text(result.lines[0]), 'Pokonaliście 990 stworów, a wystarczyło 990.');
    // The new week's contract is on the table under it.
    assert.equal(won.bet.state, 'open');
    assert.equal(await todo('wodz'), true);

    const taps = await Promise.all([1, 2].map(() => claim('wodz', bet.id)));
    assert.deepEqual(taps.map(({ status }) => status).sort(), [200, 409]);
    const paid = taps.find(({ status }) => status === 200).data;
    assert.deepEqual(paid.claimed, { gold: 2000, whole: true });
    assert.equal(paid.character.gold, PURSE + 1000);
    assert.deepEqual(paid.results, []);
    assert.equal(taps.find(({ status }) => status === 409).data.error.code, 'claimed');
    refused(await claim('wodz', bet.id), 409, 'claimed');
    assert.equal(await goldOf('wodz'), PURSE + 1000);

    // One that did nothing.
    const [idle] = (await page('baba')).results;
    assert.deepEqual([idle.added, idle.pays, idle.idle], [0, 1000, 'Bez ani jednego stwora na koncie wraca do Ciebie sama stawka.']);
    assert.deepEqual((await claim('baba', bet.id)).data.claimed, { gold: 1000, whole: false });
    assert.equal(await goldOf('baba'), PURSE);
    refused(await claim('obcy', bet.id), 409, 'nothing');
    for (const wrong of [null, undefined, String(bet.id), bet.id + 1]) refused(await claim('kmiec', wrong), 409, 'nothing');

    // The guild's Sława of the new week has it, and its Kronika one line.
    const { rows, texts } = await ranking();
    assert.deepEqual(rows.map(({ name, fame }) => [name, fame]), [['Gontyna', 32]]);
    assert.ok(linesOf(texts.how).includes('Zakład z Czartem: Za wygraną gildia zgarnia 8, 16 albo 32 Sławy za każdego, kto coś zrobił. Dolicza się ją do nowego tygodnia.'), linesOf(texts.how).join(' | '));
    const lines = (await as('wodz', 'GET', '/api/guild/chronicle')).data.lines.map((one) => one.text).filter((one) => one.includes('zakład z Czartem'));
    assert.deepEqual(lines, ['Gildia wygrała zakład z Czartem: Wielkie łowy.']);

    // Weeks later the gold not claimed still waits, though the bets of then are gone.
    for (const week of [1, 2, 3, 4, 5]) {
      here.clock = MONDAY + week * 7 * DAY;
      await cron();
    }
    assert.equal(await betOf(NEXT), null);
    const late = (await page('kmiec')).results;
    assert.deepEqual(late.map(({ id, label }) => [id, text(label)]), [[bet.id, 'Zakład z 15–17 stycznia']]);
    assert.equal((await claim('kmiec', bet.id)).status, 200);
    assert.equal(await goldOf('kmiec'), PURSE + 1000);
    here.clock += 7 * DAY;
    await cron();
    assert.equal(await betOf(), null);
  });

  test('lost by one creature: the stakes are the Czart\'s, and nothing is to claim', async () => {
    await begun('creatures-easy');
    await did('wodz', 400);
    await did('kmiec', 499);
    here.clock = MONDAY;
    const lost = await page();
    assert.equal(lost.says, 'Miło się z wami robi interesy.');
    assert.deepEqual(lost.results.map(({ state, title, stake, lines }) => [state, title, stake, lines]), [['lost', 'Czart wygrał', 1000, ['Zabrakło 1 stwora.']]]);
    const bet = await betOf();
    assert.deepEqual([bet.state, bet.done, bet.fame], ['lost', 899, 0]);
    refused(await claim('wodz', bet.id), 409, 'nothing');
    assert.equal(await goldOf('wodz'), PURSE - 1000);
    assert.deepEqual((await as('wodz', 'GET', '/api/guild/chronicle')).data.lines.map((one) => one.text).filter((one) => one.includes('zakład z Czartem')), ['Gildia przegrała zakład z Czartem: Małe polowanie.']);
    // It hangs there until the next one is signed.
    assert.equal((await sign('wodz', 1000)).data.says, 'Lubię odważnych.');
    assert.deepEqual((await page()).results, []);
    // A deed of this week is none of the last one's.
    await did('wodz', 400);
    assert.equal((await betOf()).state, 'lost');
  });

  test('one that leaves the guild keeps its bet, its deeds and its gold, and signs no other that week', async () => {
    await signed('creatures-easy', 2000);
    here.clock = THURSDAY;
    assert.equal((await as('kmiec', 'POST', '/api/guild/leave')).status, 200);
    assert.equal(await goldOf('kmiec'), PURSE - 2000);
    // Outside a guild the page of the Gildia shows the way to it.
    assert.equal((await as('kmiec', 'GET', '/api/guild')).data.bet, true);
    assert.equal((await as('obcy', 'GET', '/api/guild')).data.bet, undefined);
    const alone = await page('kmiec');
    assert.deepEqual([alone.guild, alone.vote, alone.bet.mine.stake], [null, null, 2000]);
    const nothing = await page('obcy');
    assert.deepEqual([nothing.bet, nothing.results, nothing.says], [null, [], null]);
    // In another guild it has signed already.
    await run("INSERT INTO guilds (name, name_key, tag, created_at) VALUES ('Inna', 'inna', 'IN', 1)");
    const other = (await first("SELECT id FROM guilds WHERE tag = 'IN'")).id;
    await run("INSERT INTO guild_members (character_id, guild_id, role, joined_at) VALUES (?, ?, 'leader', 1), (?, ?, 'member', 1)", await idOf('obcy'), other, await idOf('kmiec'), other);
    const theirs = (await page('obcy')).bet.id;
    refused(await sign('kmiec', 2000, theirs), 409, 'signed');
    refused(await sign('kmiec', 1000, theirs), 409, 'signed');
    assert.equal(await goldOf('kmiec'), PURSE - 2000);
    assert.equal((await page('kmiec')).bet.mine.stake, 2000);

    here.clock = SATURDAY;
    await page('kmiec');
    await did('kmiec', 940);
    const mate = await page('wodz');
    assert.deepEqual(mate.bet.doers.map(({ name, done }) => [name, done])[0], ['Krasa', 940]);
    here.clock = MONDAY;
    const { results } = await page('kmiec');
    assert.equal(results[0].pays, 3000);
    assert.equal((await claim('kmiec', results[0].id)).status, 200);
    assert.equal(await goldOf('kmiec'), PURSE + 1000);
  });

  test('a guild gone once its bet is going on gives nothing back: the bet goes on without it, lost or won', async () => {
    await signed('creatures-easy', 3000);
    here.clock = FRIDAY;
    await page();
    await did('wodz', 5);
    here.clock = SATURDAY;
    for (const login of MEMBERS) assert.equal((await as(login, 'POST', '/api/guild/leave')).status, 200);
    assert.equal((await all('SELECT id FROM guilds')).length, 0);
    await cron();
    assert.deepEqual(await Promise.all(MEMBERS.map(goldOf)), Array(3).fill(PURSE - 3000));
    // Each still sees it from outside, and what it does still counts.
    const outside = await page('wodz');
    assert.deepEqual([outside.guild, outside.bet.state, outside.bet.done, outside.bet.goal], [null, 'running', 5, 900]);
    await did('baba', 894);
    here.clock = MONDAY;
    await cron();
    assert.equal((await first('SELECT state FROM guild_bets')).state, 'lost');
    assert.deepEqual((await page('wodz')).results.map(({ state }) => state), ['lost']);
    assert.deepEqual(await Promise.all(MEMBERS.map(goldOf)), Array(3).fill(PURSE - 3000));
  });

  test('a guild gone before its bet begins gives every stake back once', async () => {
    await signed('creatures-easy', 3000);
    // One leaves first, then the others: the guild goes with the last of them.
    for (const login of ['kmiec', 'baba']) assert.equal((await as(login, 'POST', '/api/guild/leave')).status, 200);
    assert.deepEqual(await Promise.all(MEMBERS.map(goldOf)), Array(3).fill(PURSE - 3000));
    assert.equal((await as('wodz', 'POST', '/api/guild/leave')).status, 200);
    assert.deepEqual(await Promise.all(MEMBERS.map(goldOf)), Array(3).fill(PURSE));
    assert.deepEqual([(await all('SELECT id FROM guild_bets')).length, (await all('SELECT id FROM guild_bet_signers')).length, (await all('SELECT contract FROM guild_bet_votes')).length], [0, 0, 0]);
    here.clock = MONDAY;
    await cron();
    assert.deepEqual(await Promise.all(MEMBERS.map(goldOf)), Array(3).fill(PURSE));
    assert.deepEqual((await page('wodz')).results, []);
  });

  test('a guild that goes after its bet is over: won all the same, and claimed by each, with no guild', async () => {
    await begun('creatures-easy');
    await did('wodz', 900);
    // Midnight has passed, and nobody has looked yet.
    here.clock = january(18, 0, 0) + 1;
    for (const login of ['kmiec', 'baba', 'wodz']) assert.equal((await as(login, 'POST', '/api/guild/leave')).status, 200);
    assert.deepEqual(await Promise.all(MEMBERS.map(goldOf)), Array(3).fill(PURSE - 1000));
    await cron();
    const bet = await first('SELECT * FROM guild_bets');
    assert.equal(bet.state, 'won');
    assert.equal((await claim('wodz', bet.id)).data.claimed.gold, 1500);
    assert.equal((await claim('baba', bet.id)).data.claimed.gold, 1000);
    assert.equal((await as('kmiec', 'GET', '/api/guild')).data.bet, true);
    assert.equal((await as('baba', 'GET', '/api/guild')).data.bet, undefined);
  });

  test('a character gone: with its part before the bet begins, and after it the part stays, and nobody claims for it', async () => {
    await player('dziad');
    await join('dziad');
    await signed('creatures-easy');
    assert.equal((await sign('dziad')).status, 200);
    assert.equal((await as('dziad', 'DELETE', '/api/character')).status, 200);
    const open = await page();
    assert.deepEqual([open.bet.signed, open.bet.task.goal], [3, '900 stworów']);

    here.clock = FRIDAY;
    await page();
    await did('kmiec', 400);
    const gone = await idOf('kmiec');
    assert.equal((await as('kmiec', 'DELETE', '/api/character')).status, 200);
    const { bet } = await page();
    assert.deepEqual([bet.signed, bet.goal, bet.done, bet.pot, bet.doers.length], [3, 900, 400, 3000, 2]);
    // Another character with its id, as the database gives the highest one again.
    await run('UPDATE characters SET id = ? WHERE name = ?', gone, NAMES.obcy).catch(() => {});
    await did('wodz', 500);
    here.clock = MONDAY;
    await page();
    const won = await betOf();
    assert.deepEqual([won.state, won.fame], ['won', 16]);
    refused(await claim('obcy', won.id), 409, 'nothing');
    assert.equal(await goldOf('obcy'), PURSE);
  });

  test('a guild whose first look is on Friday has only the vote till Monday', async () => {
    here.clock = SATURDAY;
    await cron();
    const first_ = await page();
    assert.deepEqual([first_.bet.state, first_.bet.lines], ['none', ['Pierwszy cyrograf będzie na stole w poniedziałek.']]);
    assert.equal(first_.says, 'Niedługo siadamy do stołu. Wybierzcie zakład.');
    assert.equal(first_.vote.offers.length, 3);
    assert.equal(await todo('wodz'), false);
    await vote('wodz', first_.vote.offers[2].id);
    here.clock = MONDAY;
    assert.equal((await page()).bet.name, first_.vote.offers[2].name);
    assert.equal(betWeek(here.clock, content).key, NEXT);
  });

  test("a card of the vote says what its number is of, as no sentence stands round it", async () => {
    const goals = {};
    for (let week = 0; week < 3; week += 1) {
      here.clock = TUESDAY + week * 7 * DAY;
      for (const { id, goal } of (await page()).vote.offers) goals[id.split('-')[0]] = goal;
    }
    assert.deepEqual(Object.keys(goals).sort(), ['arena', 'creatures', 'crops', 'fish', 'herbs', 'hours', 'minerals']);
    assert.match(goals.hours, /^\d+ godzin wypraw$/);
    assert.match(goals.arena, /^\d+ wygranych na Arenie$/);
    assert.match(goals.creatures, /^\d+ stworów$/);
  });

  test('a dot for a new contract until the page is opened that week, for a catch not seen and for gold to claim, and for nothing else', async () => {
    assert.equal(await todo('kmiec'), true);
    await page('kmiec');
    assert.equal(await todo('kmiec'), false);
    // Nothing nags about signing or voting.
    await signed('creatures-medium');
    here.clock = THURSDAY;
    assert.equal(await todo('kmiec'), false);
    here.clock = FRIDAY;
    assert.equal(await todo('kmiec'), true);
    await page('kmiec');
    assert.equal(await todo('kmiec'), false);
    await did('kmiec', 5000, { evening: 5000, hard: 5000 });
    here.clock = MONDAY;
    await page('kmiec');
    assert.equal(await todo('kmiec'), (await betOf()).state === 'won');
    await run("UPDATE guild_bets SET state = 'won' WHERE week = ?", WEEK);
    assert.equal(await todo('kmiec'), true);
    await claim('kmiec', (await betOf()).id);
    assert.equal(await todo('kmiec'), false);
  });
});

describe('the bet on the Arena', () => {
  const { here, as, run, first, db, idOf } = guildAt({ ...ON, SETTLEMENT: 'on', TEAM_ARENA: 'on' });
  const page = async (login) => (await as(login, 'GET', '/api/guild/bet')).data;
  const totals = async () => Promise.all(MEMBERS.map(async (login) => (await first('SELECT total FROM guild_bet_signers WHERE character_id = ?', await idOf(login))).total));

  test('a fight won counts, a duel as a team\'s, and a lost one does not; told by its words', async () => {
    const { bet } = await page('wodz');
    await run("UPDATE guild_bets SET contract = 'arena-medium', part = 17, bonus = 100");
    for (const login of MEMBERS) assert.equal((await as(login, 'POST', '/api/guild/bet/sign', { bet: bet.id, stake: 1000 })).status, 200);
    const signed = await page('wodz');
    assert.deepEqual([signed.bet.task.text, signed.bet.task.goal], ['Od piątku do niedzieli zbierzcie na Arenie razem {goal}.', '51 wygranych']);
    // Krasa in the gear of her level, the others with bare hands, each with a companion for the
    // teams, all of one stage.
    const strong = await idOf('kmiec');
    await makeClimber(await db(), strong, 150);
    const companions = companionsOf({ ...playerOf('realistic', 'warrior', 150, content).plan, companions: 1 }, 150, 0, content).map((one) => ({ ...one, id: 'druh', name: 'Druh' }));
    await run('UPDATE characters SET level = 150, class_level = 100, evolution = NULL, tutorial = NULL, settlement = ?', JSON.stringify({ companions }));
    here.clock = january(15, 18);
    await page('wodz');
    for (const arena of ['/api/settlement/arena', '/api/settlement/arena/teams']) {
      const fight = async (login, rivalId) => {
        const answer = await as(login, 'POST', `${arena}/fight`, { rivalId });
        assert.equal(answer.status, 200, JSON.stringify(answer.data).slice(0, 300));
        return answer.data.fight.result;
      };
      const { rivals } = (await as('kmiec', 'GET', arena)).data.arena;
      assert.equal(await fight('kmiec', rivals[0].id), 'win', arena);
      await as('baba', 'GET', arena);
      assert.equal(await fight('baba', strong), 'loss', arena);
    }
    assert.deepEqual(await totals(), [0, 2, 0]);
    // Three short, and then more than enough.
    const ended = async (...done) => {
      here.clock = SUNDAY;
      await run("UPDATE guild_bets SET state = 'running', catch = NULL, toll = 0, cap = NULL, goal = 51, done = NULL WHERE week = ?", WEEK);
      for (const [index, login] of MEMBERS.entries()) await run('UPDATE guild_bet_signers SET total = ? WHERE character_id = ?', done[index], await idOf(login));
      here.clock = MONDAY;
      return String((await page('wodz')).results[0].lines[0]).replaceAll('\u00a0', ' ');
    };
    assert.equal(await ended(20, 20, 8), 'Zabrakło 3 wygranych.');
    assert.equal(await ended(20, 20, 15), 'Macie na Arenie 55 wygranych, a wystarczyło 51.');
    const idle = (await page('baba')).results[0].idle;
    assert.equal(idle, null);
    await ended(0, 30, 25);
    assert.equal((await page('wodz')).results[0].idle, 'Bez ani jednej wygranej na koncie wraca do Ciebie sama stawka.');
  });
});

describe('the bet with the Czart switched off', () => {
  const { here, as, run, first, idOf } = guildAt({ ...ON, GUILD_BET: '' });

  test('nothing of it: no page, no dot, no word, no question, and no deed is counted', async () => {
    for (const [method, path, body] of [['GET', ''], ['POST', '/sign', { bet: 1, stake: 1000 }], ['POST', '/vote', { contract: 'herbs-easy' }], ['POST', '/claim', { bet: 1 }]]) assert.equal((await as('wodz', method, `/api/guild/bet${path}`, body)).status, 404, path);
    assert.equal('bet' in (await as('wodz', 'GET', '/api/guild/todo')).data.todo, false);
    assert.equal('bet' in (await as('obcy', 'GET', '/api/guild')).data, false);
    const { data: words } = await as('wodz', 'GET', '/api/content');
    assert.equal(words.guildBet, undefined);
    assert.equal(words.guildBoard.places.find(({ id }) => id === 'shrine').line, 'Patron tygodnia i głosowanie');
    assert.ok(!JSON.stringify(words).includes('Czart czeka'));
    const { data: faq } = await as('wodz', 'GET', '/api/faq');
    assert.ok(!faq.entries.some(({ id }) => id === 'guild-bet'));
    assert.ok(!JSON.stringify((await as('wodz', 'GET', '/api/guild/ranking')).data).includes('Zakład z Czartem'));
    // No contract is laid, and a signature of when it was on moves no more.
    await here.server.getWorker().scheduled({ cron: '* * * * *', scheduledTime: new Date(here.clock) });
    assert.equal(await first('SELECT id FROM guild_bets'), null);
    await run("INSERT INTO guild_bets (guild_id, week, contract, part, bonus, state, starts_at, ends_at, goal) VALUES (?, ?, 'creatures-easy', 300, 50, 'running', ?, ?, 900)", here.guildId, WEEK, january(15), january(18));
    await run("INSERT INTO guild_bet_signers (bet_id, character_id, week, deed, stake, signed_at) VALUES ((SELECT id FROM guild_bets), ?, ?, 'creatures', 1000, 1)", await idOf('wodz'), WEEK);
    here.clock = FRIDAY;
    assert.equal((await as('wodz', 'POST', '/api/hunts', { areaId: 'windfalls-edge', minutes: 5 })).status, 201);
    here.clock += 10 * MINUTE;
    assert.equal((await as('wodz', 'POST', '/api/hunts/claim')).status, 200);
    assert.equal((await first('SELECT total FROM guild_bet_signers')).total, 0);
  });
});
