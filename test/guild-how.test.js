// „Jak to działa?” of the guild's pages (src/server/guild-how.js; DECISIONS.md, „Jak to działa?
// na pergaminie”): with the guild as it is in the game every page gets its rules, each with its
// numbers in; and what a rule says in words („połowę”, „w czterech ostatnich”) is what the data
// has, so a number changed there is not left untrue here.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';

import { linesOf } from './helpers/how-lines.js';
import { useServer } from './helpers/server.js';

const read = (name) => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8'));
const guilds = read('guilds');
const keeper = read('keeper');
const fame = read('fame');
const { beast, classDay, conquest, gate, heroes, laboratory, lands, map, people, rally, shrine, stall, trials, undercut } = guilds;
const { teams } = map;

describe('the words that are numbers', () => {
  // A list, its rule, the words in it, and what the data has against what they say.
  const SAID = [
    [trials.texts.how, 'Co jest w skrzyniach', 'w czterech ostatnich', trials.chests.map(({ systemPoints = 0 }) => systemPoints > 0), [false, false, false, true, true, true, true]],
    [guilds.exchange.texts.how, 'Ile za ile', 'Ile dajesz i ile chcesz, zależy od Ciebie', guilds.exchange.sameCount, false],
    [guilds.exchange.texts.how, 'Ile za ile', 'Z każdej strony może być do', guilds.exchange.gold.most, guilds.exchange.most],
    [laboratory.texts.how, 'Coraz drożej', 'dodaje połowę tej premii', laboratory.bonusShare, 0.5],
    [laboratory.texts.how, 'Kowalstwo', 'najwyżej o połowę', read('balance').upgrades.sellRefund, 0.5],
    [shrine.texts.how, 'Jeden głos', 'trzech bogów', shrine.offer, 3],
    [shrine.texts.how, 'Próby patrona', 'połowa prób', shrine.domainShare, 0.5],
    [stall.texts.how, 'Ile razy kupisz', 'Tytuł i ramkę kupujesz raz', stall.goods.filter(({ weekly }) => !weekly).map(({ id }) => id), ['title', 'frame']],
    [heroes.texts.how, 'Nagroda', 'pakiet kart', heroes.reward.packs, 1],
    [rally.texts.how, 'Kto ją zwołuje', 'najwyżej dobę naprzód', rally.aheadHours, 24],
    [gate.texts.how, 'Co noc nowy boss', 'Od poniedziałku do soboty', gate.days.length, 6],
    [gate.texts.how, 'Co noc nowy boss', 'Niepokonany czeka', gate.missedWaits, true],
    [gate.texts.how, 'Skrzynia Bestii', 'Za 2, 3 i 5 pokonanych', beast.chests.map(({ bosses, item }) => [bosses, item]), [[6, true], [5, false], [3, false], [2, false]]],
    [gate.texts.how, 'Klasy dnia', 'dwie klasy', classDay.schedule.map((classes) => classes.length), Array(7).fill(2)],
    [gate.texts.how, 'Podcięcie', 'połowę obrażeń', undercut.power, 0.5],
    [teams.texts.how, 'Pięć miejsc', 'już dwie osoby', [teams.seats.length, teams.open.least], [5, 2]],
    [teams.texts.how, 'Wzmocnienie', 'Nie leczy tylko Inkwizytor', teams.seats.find(({ role }) => role === 'healer').except, ['inquisitor']],
    [conquest.texts.how, 'Dziewięć rodzajów', 'przy ośmiu gildiach są już po dwie', [conquest.kinds.length, conquest.guildsPerCopy], [9, 7]],
    [conquest.texts.how, 'Ile możecie mieć', 'przez godzinę', conquest.protectionHours, 1],
    [conquest.texts.how, 'Za zdobycie', 'ćwierć łupu całej doby', conquest.package.taking / conquest.holdHours, 1 / 4],
    [conquest.texts.how, 'Za każdy atak', 'jedną trzecią', conquest.package.attack / conquest.package.taking, 1 / 3],
    [conquest.texts.how, 'Skrzynie Podboju', 'co najmniej ćwierć łupu doby', conquest.package.least / conquest.holdHours, 1 / 4],
    [keeper.texts.how, 'Cała premia albo pół', 'w ciągu ostatniej doby', keeper.helper, { hours: 24, others: 0.5 }],
    [keeper.texts.how, 'Szał', 'Po całej dobie głodu', keeper.rage.hours, 24],
    [keeper.texts.how, 'Szał', 'raz na 7 dni', keeper.rage.restDays, 7],
    [keeper.texts.how, 'Szał', 'połowę tego', keeper.rage.helped, 0.5],
    [keeper.texts.how, 'Odejście', 'przez cały tydzień', keeper.leaves.hours, 7 * 24],
    [guilds.fame.texts.how, 'Opiekun Grodu', 'Trzy gildie', keeper.night.places.length, 3],
    [fame.texts.how, 'Nagroda dla trójki', 'troje najlepszych', fame.rewards.places, 3],
  ];
  for (const [rules, name, words, has, said] of SAID) {
    test(`${name}: „${words}”`, () => {
      const rule = rules.find((one) => one.name === name);
      assert.ok(rule?.text.includes(words) || name.includes(words), rule?.text ?? `no rule „${name}”`);
      assert.deepEqual(has, said);
    });
  }
});

describe('the guild as it is in the game', () => {
  const { call, db, signUp } = useServer({
    TEST_CLOCK: 'on', SETTLEMENT: 'on', GUILD_WARS: 'on', GUILD_BOARD: 'on', GUILD_GATE: 'on', GUILD_DEN: 'on', GUILD_MAP: 'on', GUILD_TEAMS: 'on',
    GUILD_PEOPLE: 'on', GUILD_KEEPER: 'on', GUILD_BET: 'on', CONQUEST: 'on', CONQUEST_BARS: 'on', NOTICE_TILES: 'on',
  });
  // Where each page's rules come from: the path, and the texts in its answer.
  const PAGES = [
    ['/api/guild/trials', trials, ({ texts }) => texts.how],
    ['/api/guild/requests', guilds.requests, ({ texts }) => texts.how],
    ['/api/guild/help', guilds.help, ({ texts }) => texts.how],
    ['/api/guild/exchange', guilds.exchange, ({ texts }) => texts.how],
    ['/api/guild/chest', guilds.chest, ({ texts }) => texts.how],
    ['/api/guild/laboratory', laboratory, ({ texts }) => texts.how],
    ['/api/guild/shrine', shrine, ({ texts }) => texts.how],
    ['/api/guild/stall', stall, (data) => data.stall.texts.how],
    ['/api/guild/heroes', heroes, ({ texts }) => texts.how],
    ['/api/guild/lands', lands, ({ texts }) => texts.how],
    ['/api/guild/expedition', gate, ({ texts }) => texts.how],
    ['/api/guild/expedition', rally, ({ strike }) => strike.rally.texts.how],
    ['/api/guild/map', teams, ({ texts }) => texts.how],
    ['/api/guild/keeper', keeper, ({ texts }) => texts.how],
    ['/api/fame', fame, ({ texts }) => texts.how],
    ['/api/content', people.ranks, ({ guildPeople }) => guildPeople.texts.how],
    ['/api/content', { texts: people.card }, ({ guildCard }) => guildCard.how],
    ['/api/content', conquest, (data) => data.conquest.texts.how],
  ];

  test('every page has all its rules, each with its numbers in; the league and the sieges, which are not played, stand in none', async () => {
    const { cookie } = await signUp('wodz');
    await call('POST', '/api/character', { cookie, body: { name: 'Wojmir', classId: 'warrior', appearance: 'male' } });
    await (await db()).prepare('UPDATE characters SET level = 150, class_level = 100, gold = 1000000').run();
    const founded = await call('POST', '/api/guild/found', { cookie, body: { name: 'Gontyna', tag: 'GT' } });
    assert.equal(founded.status, 200, JSON.stringify(founded.data));
    const get = async (path) => {
      const { status, data } = await call('GET', path, { cookie });
      assert.equal(status, 200, `${path}: ${JSON.stringify(data).slice(0, 200)}`);
      return data;
    };
    for (const [path, { texts }, rulesOf] of PAGES) {
      const how = linesOf(rulesOf(await get(path)));
      assert.equal(how.length, texts.how.length, path);
      for (const line of how) assert.doesNotMatch(line, /\{\w+\}|undefined|NaN/, `${path}: ${line}`);
    }
    // The two rankings of the Sława, where what is not played has no line.
    for (const [path, rules, own] of [['/api/ranking/guilds?period=week', guilds.fame.texts.how, ['league', 'siege']], ['/api/guild/ranking', guilds.members.how, ['league']]]) {
      const how = linesOf((await get(path)).texts.how);
      assert.equal(how.length, rules.filter(({ when }) => !own.includes(when)).length, path);
      for (const line of how) assert.doesNotMatch(line.replace('{since}', ''), /\{\w+\}|undefined|NaN|Liga wojen|Oblęż/, `${path}: ${line}`);
    }
  });
});
