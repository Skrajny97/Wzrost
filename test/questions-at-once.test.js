// The looks the page takes by itself or at every opening of a screen ask the
// database at once for all that does not wait for one another
// (src/server/at-once.js, requireChatter in chat.js, requirePlayer in
// characters.js): the chat's news every 15 seconds, what waits in the guild
// every minute, the Próby, the Sława's chest, the Podbój, the Oblężenie, the
// Postrach Krainy, the Targowisko's first screen, the Skrzynia Konta and
// another player's card; and an exploration, as it sets out and as its report
// is claimed. Each answer is the one the game gives.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { questPeriod } from '../src/engine/index.js';
import { characterProfile } from '../src/server/characters.js';
import { latestChat, readChat } from '../src/server/chat.js';
import { getChest } from '../src/server/chest.js';
import { getConquest } from '../src/server/conquest.js';
import { content } from '../src/server/content.js';
import { readFeatures } from '../src/server/features.js';
import { readChronicle } from '../src/server/guild-chronicle.js';
import { getGuildFameChest } from '../src/server/guild-fame-chest.js';
import { getGuildSiege } from '../src/server/guild-siege.js';
import { getGuildTodo } from '../src/server/guild-todo.js';
import { getGuildTrials } from '../src/server/guild-trials.js';
import { claimHunt, startHunt } from '../src/server/hunts.js';
import { getMarketScreen } from '../src/server/market-pages.js';
import { getWorldBoss } from '../src/server/world-boss.js';
import { rounds } from './helpers/rounds.js';
import { useServer } from './helpers/server.js';

const ON = ['GUILD_BOARD', 'GUILD_GATE', 'GUILD_DEN', 'GUILD_MAP', 'CONQUEST', 'CONQUEST_BARS', 'SETTLEMENT', 'CARDS', 'FRIEND_DUELS', 'PROFESSIONS', 'CRAFTING', 'EVOLUTIONS', 'THIRD_EVOLUTION', 'SIEGE_TUTORIAL'];
const FLAGS = { ...Object.fromEntries(ON.map((flag) => [flag, 'on'])), PACE: 'data' };
const HOUR = 3600000;

describe('asked at once', () => {
  const { call, db, signUp } = useServer({ ...FLAGS, TEST_CLOCK: 'on' });

  test('the looks taken most often wait for the database two or three times', async () => {
    readFeatures(FLAGS);
    const now = questPeriod('weekly', Date.UTC(2027, 0, 12, 12), content()).startsAt + 34 * HOUR;
    const base = await db();
    const cookies = {};
    const as = async (login, method, path, body, at = now) => {
      const { status, data } = await call(method, path, { cookie: cookies[login], body, now: at });
      assert.ok(status < 300, `${path}: ${JSON.stringify(data).slice(0, 300)}`);
      return data;
    };
    for (const [login, name] of [['ada', 'Ada'], ['borys', 'Borys'], ['celina', 'Celina']]) {
      ({ cookie: cookies[login] } = await signUp(login));
      await as(login, 'POST', '/api/character', { name, classId: 'warrior', appearance: 'female' });
      await base.prepare('UPDATE characters SET level = 60, class_level = 60, gold = 5000, created_at = ?, seen_at = ? WHERE name = ?').bind(now - 720 * HOUR, now, name).run();
      await as(login, 'POST', '/api/chat/rules', {});
    }
    const id = async (name) => (await base.prepare('SELECT id FROM characters WHERE name = ?').bind(name).first()).id;
    await as('ada', 'POST', '/api/guild/found', { name: 'Trzy Osoby', tag: 'TO' });
    for (const [login, name] of [['borys', 'Borys'], ['celina', 'Celina']]) {
      await as('ada', 'POST', '/api/guild/invite', { name });
      await as(login, 'POST', '/api/guild/accept', { guildId: (await as(login, 'GET', '/api/guild')).invites[0].guildId });
    }
    await as('ada', 'POST', '/api/party/invite', { name: 'Borys' });
    const [invite] = (await as('borys', 'GET', '/api/party')).invites;
    await as('borys', 'POST', '/api/party/accept', { partyId: invite.partyId });
    // Something new for Borys in each of the channels: the Globalny, the
    // guild's with a tag, its board, the party's and a private conversation;
    // an invitation of a friend.
    const said = {};
    for (const [at, [key, body]] of Object.entries([
      ['global', { channel: 'global', text: 'Dzień dobry' }],
      ['guild', { channel: 'guild', text: '@Borys chodź' }],
      ['notice', { channel: 'notice', text: 'Zbiórka o ósmej' }],
      ['party', { channel: 'party', text: 'Idziemy' }],
      ['private', { with: await id('Borys'), text: 'Tylko do Ciebie' }],
    ])) {
      said[key] = (await as('ada', 'POST', '/api/chat', body, now + Number(at) * 60000)).message.id;
    }
    await as('celina', 'POST', '/api/friends/invite', { name: 'Borys' });
    // The guild has a crest (guild-crest.js), read with its tag.
    await as('ada', 'POST', '/api/guild/crest', { sign: 'oak', colour: 'green' });

    const later = now + HOUR;
    const looks = [
      ['/api/chat/latest', latestChat, 2],
      ['/api/chat?channel=global', readChat, 2],
      ['/api/chat?channel=guild', readChat, 2],
      ['/api/chat?channel=party', readChat, 2],
      [`/api/chat?with=${await id('Ada')}`, readChat, 2],
      ['/api/guild/trials', getGuildTrials, 2],
      ['/api/guild/fame-chest', getGuildFameChest, 3],
      ['/api/guild/chronicle', readChronicle, 1],
      ['/api/guild/todo', getGuildTodo, 4],
      ['/api/guild/conquest', getConquest, 4],
      ['/api/world-boss', getWorldBoss, 3],
      ['/api/market/screen', getMarketScreen, 4],
      ['/api/guild/siege', getGuildSiege, 4],
      ['/api/chest', getChest, 4],
      ['/api/profile/Ada', characterProfile, 2, { name: 'Ada' }],
    ];
    const answers = {};
    for (const [path, look, most, params] of looks) {
      // The first look of the week, of the day or since the last hour makes
      // what is not there yet; the next ones only read.
      answers[path] = await as('borys', 'GET', path, undefined, later);
      const { DB, count } = rounds(base);
      const answer = await look({ env: { DB }, request: new Request(`https://insightrpg.com${path}`, { headers: { Cookie: cookies.borys } }), now: later, params });
      assert.ok(count() <= most, `${path}: ${count()} in a row`);
      assert.deepEqual(JSON.parse(await answer.text()), answers[path], path);
    }

    const news = answers['/api/chat/latest'];
    assert.equal(news.latest, said.global);
    assert.deepEqual([news.guild.latest, news.guild.notice, news.guild.lead], [said.guild, said.notice, undefined]);
    assert.equal(news.mentions.guild, said.guild);
    assert.deepEqual(news.party, { latest: said.party });
    assert.deepEqual(news.conversations.map((one) => [one.name, one.latest, one.text, one.mine]), [['Ada', said.private, 'Tylko do Ciebie', false]]);
    assert.deepEqual([news.invites, news.gifts, news.unsent, news.friendDuels, news.partyInvites, news.guildInvites], [1, 0, 0, 0, 0, 0]);
    assert.deepEqual([news.trade, news.duel, news.staff, news.activityEndsAt], [null, null, null, null]);
    // The leader has the channel of the guild's leaders besides.
    assert.equal((await as('ada', 'GET', '/api/chat/latest', undefined, later)).guild.lead, 0);
    // After the System's own words of those who joined.
    assert.equal(answers['/api/chat?channel=guild'].messages.at(-1).text, '@Borys chodź');
    assert.deepEqual([answers['/api/chat?channel=guild'].canPin, answers['/api/chat?channel=guild'].canLink], [false, undefined]);
    assert.equal((await as('ada', 'GET', '/api/chat?channel=guild', undefined, later)).canPin, true);
    assert.deepEqual(answers[`/api/chat?with=${await id('Ada')}`].messages.map((one) => one.text), ['Tylko do Ciebie']);
    // The crest came in the same questions.
    for (const path of ['/api/chat?channel=global', '/api/chat?channel=party']) assert.deepEqual([answers[path].messages.at(-1).guildTag, answers[path].messages.at(-1).guildCrest], ['TO', 'oak-green'], path);
    assert.equal(answers['/api/guild/fame-chest'].guild.crest, 'oak-green');
    assert.equal(answers['/api/guild/conquest'].conquest.guild.crest, 'oak-green');
    // Ada's card: her guild, whose mate he is, and no friend of his.
    const { profile } = answers['/api/profile/Ada'];
    assert.deepEqual([profile.name, profile.guild.tag, profile.guild.crest, profile.guildInvite, profile.relation, profile.tradeBlocked], ['Ada', 'TO', 'oak-green', null, null, false]);

    // An exploration sets out after the character and what its fights count,
    // and is saved and shown; its report is claimed after the same. One that
    // brought an effect card, about 2 in 100, asks for the player's own first
    // (droppedEffect in cards.js).
    const act = async (path, way, body, at, most) => {
      const { DB, count } = rounds(base);
      const headers = { Cookie: cookies.borys, 'Content-Type': 'application/json' };
      const answer = await way({ env: { DB }, request: new Request(`https://insightrpg.com${path}`, { method: 'POST', headers, body: JSON.stringify(body) }), now: at });
      const data = JSON.parse(await answer.text());
      assert.ok(count() <= most(data), `${path}: ${count()} in a row`);
      return data;
    };
    const set = await act('/api/hunts', startHunt, { areaId: content().areas[0].id, minutes: 60 }, later, () => 4);
    assert.equal(set.character.activity.kind, 'hunt');
    const claimed = await act('/api/hunts/claim', claimHunt, {}, later + 2 * HOUR, ({ report }) => (report.cards?.some((card) => card.effect) ? 6 : 5));
    assert.ok(claimed.report.entries.length > 0);
    assert.equal(claimed.character.activity, null);
  });
});
