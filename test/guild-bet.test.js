// The guild's weekly bet with the Czart in the engine (src/engine/guild-bet.js; data/guilds.json,
// `bet`; DECISIONS.md, „Zakład z Czartem”): the week it goes by, the three contracts offered and
// the vote, the stake's limits, each catch with its numbers and its words, what a deed brings and
// what of it counts, and how a bet ends and pays.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  betAhead,
  betCatchText,
  betCatches,
  betChosen,
  betContract,
  betCounted,
  betDone,
  betGains,
  betOffers,
  betPayout,
  betStakeAllowed,
  betStakeMost,
  betStart,
  betTerms,
  betVotes,
  betWeek,
  betWithinReach,
  exploringHourGold,
  wholeStake,
} from '../src/engine/index.js';
import { checkGuildBet, loadData } from '../tools/validate-data.mjs';
import { content } from './helpers/content.js';

const rules = content.guilds.bet;
const DEEDS = rules.deeds.map(({ id }) => id);
const LEVELS = rules.levels.map(({ id }) => id);
const CONTRACTS = DEEDS.flatMap((deed) => LEVELS.map((level) => betContract(`${deed}-${level}`, content)));
const HOUR = 3600000;
// January 2027 on the Polish clock, in winter; the 11th is a Monday.
const january = (date, hour = 0, minute = 0) => Date.UTC(2027, 0, date, hour - 1, minute);
// On high levels, open to every exploration.
const who = { level: 150, classLevel: 100, before: 0 };
const mondays = (count) => Array.from({ length: count }, (_, index) => new Date(Date.UTC(2027, 0, 11 + 7 * index)).toISOString().slice(0, 10));

describe('the week of the bet', () => {
  test('signing from Monday to Thursday, the bet from Friday to Sunday, by the Polish clock', () => {
    const week = betWeek(january(13, 12), content);
    assert.deepEqual(week, { key: '2027-01-11', startsAt: january(11), betsAt: january(15), endsAt: january(18), betting: false, next: '2027-01-18', previous: '2027-01-04' });
    const betting = (at) => betWeek(at, content).betting;
    assert.deepEqual([january(11), january(15) - 1, january(15), january(18) - 1, january(18)].map(betting), [false, false, true, true, false]);
    assert.equal(betWeek(january(18) - 1, content).key, '2027-01-11');
    assert.equal(betWeek(january(18), content).key, '2027-01-18');
  });

  test('a week in which the clocks change still begins its bet at midnight', () => {
    // Summer time comes on Sunday, 28 March 2027, at 2:00.
    const week = betWeek(Date.UTC(2027, 2, 24, 12), content);
    assert.equal(week.betsAt, Date.UTC(2027, 2, 25, 23));
    assert.equal(week.endsAt, Date.UTC(2027, 2, 28, 22));
  });
});

describe('the three contracts of a week', () => {
  test('one of each level, each of another deed, none of the week before, each deed at every level in its turn', () => {
    for (const guild of [1, 2, 17, 404]) {
      const weeks = mondays(24).map((key) => betOffers(guild, key, DEEDS, content).map((id) => id.split('-')));
      for (const [index, offers] of weeks.entries()) {
        assert.deepEqual(offers.map(([, level]) => level), ['easy', 'medium', 'hard']);
        const deeds = offers.map(([deed]) => deed);
        assert.equal(new Set(deeds).size, 3);
        if (index > 0) assert.deepEqual(deeds.filter((deed) => weeks[index - 1].some(([before]) => before === deed)), []);
      }
      // Within as many weeks as there are deeds every contract of the game comes once.
      assert.equal(new Set(weeks.slice(0, DEEDS.length).flat().map((offer) => offer.join('-'))).size, CONTRACTS.length);
    }
  });

  test('the same for everyone in the guild, and another order for another guild', () => {
    const [key] = mondays(1);
    assert.deepEqual(betOffers(3, key, DEEDS, content), betOffers(3, key, DEEDS, content));
    const orders = new Set(Array.from({ length: 20 }, (_, guild) => betOffers(guild + 1, key, DEEDS, content).join()));
    assert.ok(orders.size > 10, `${orders.size} sets of contracts in twenty guilds`);
  });

  test('of a part of the game that is off there is no contract', () => {
    const few = ['creatures', 'hours', 'arena'];
    for (const key of mondays(8)) assert.ok(betOffers(5, key, few, content).every((id) => few.includes(id.split('-')[0])));
  });

  test('the most votes win, in a tie the easier one, and with no votes the easy one', () => {
    const offers = ['herbs-easy', 'fish-medium', 'hours-hard'];
    const [easy, medium, hard] = offers;
    assert.equal(betChosen([hard, medium, hard], offers), hard);
    assert.equal(betChosen([hard, medium], offers), medium);
    assert.equal(betChosen([hard, medium, easy], offers), easy);
    assert.equal(betChosen([hard, hard, medium, medium, easy], offers), medium);
    assert.equal(betChosen([], offers), easy);
    // A vote for what is not offered counts for nothing.
    assert.equal(betChosen(['crops-hard', 'crops-hard', medium], offers), medium);
    assert.deepEqual([...betVotes([hard, medium, hard, 'crops-hard'], offers)], [[easy, 0], [medium, 1], [hard, 2]]);
  });

  test('a contract by its id, with its part in the deed\'s pieces, and none for an id the data has not', () => {
    const { deed, level, name, part, bonus, fame } = betContract('creatures-easy', content);
    assert.deepEqual([deed.id, level, name, part, bonus, fame], ['creatures', 'easy', 'Małe polowanie', 300, 50, 8]);
    // Hours are counted in minutes.
    assert.equal(betContract('hours-hard', content).part, 55 * 60);
    for (const id of [null, undefined, '', 'creatures', 'creatures-', 'dragons-easy', 'creatures-mad', 7]) assert.equal(betContract(id, content), null);
    assert.deepEqual(rules.levels.map(({ bonus: added, fame: points }) => [added, points]), [[50, 8], [100, 16], [200, 32]]);
  });
});

describe('the stake', () => {
  test('whole thousands, and below ten thousand whole hundreds, always down', () => {
    assert.deepEqual([99, 100, 199, 9999, 10000, 10999, 173999].map(wholeStake), [0, 100, 100, 9900, 10000, 10000, 173000]);
  });

  test('at most what three days of exploring bring on the level, never under the least', () => {
    for (const level of [1, 10, 30, 80, 150, 250, 400]) {
      const most = betStakeMost(level, content);
      assert.equal(most, Math.max(100, wholeStake(72 * exploringHourGold(level, content))), `level ${level}`);
      assert.ok(most <= Math.max(100, 72 * exploringHourGold(level, content)));
    }
    // The author's numbers in the accepted mock-up (4025).
    assert.equal(betStakeMost(150, content), 173000);
  });

  test('only whole hundreds within the limits are a stake', () => {
    const most = betStakeMost(150, content);
    const allowed = (gold) => betStakeAllowed(gold, 150, content);
    assert.deepEqual([100, 1000, 12300, most].map(allowed), [true, true, true, true]);
    assert.deepEqual([0, -100, 50, 150, 100.5, most + 100, Infinity, NaN, '1000', null, undefined, [1000]].map(allowed), Array(12).fill(false));
  });
});

describe('the catch', () => {
  test('none of an easy contract; the trips only of creatures and hours, never the evenings of hours, nor Sunday of hours or of the Arena', () => {
    for (const contract of CONTRACTS) {
      const catches = betCatches(contract, content);
      if (contract.level === 'easy') {
        assert.deepEqual(catches, []);
        continue;
      }
      const trips = contract.level === 'medium' ? 'hard-trips' : 'hell-trips';
      const expected = {
        hours: ['toll', 'extra', 'cap', trips],
        arena: ['toll', 'extra', 'cap', 'evening'],
        creatures: ['sunday', 'toll', 'extra', 'cap', 'evening', trips],
      }[contract.deed.id] ?? ['sunday', 'toll', 'extra', 'cap', 'evening'];
      assert.deepEqual(catches, expected, contract.id);
    }
  });

  test('no catch of the trips where one of the signers may not go on them yet', () => {
    // From the levels of Trudne and Piekielne explorations (balance.challenge), whatever they are.
    const gated = { ...content, balance: { ...content.balance, challenge: { ...content.balance.challenge, fromLevel: 10, hard: { ...content.balance.challenge.hard, fromLevel: 20, before: undefined }, hell: { ...content.balance.challenge.hell, fromLevel: 40, before: undefined } } } };
    const catches = (id, ...levels) => betCatches(betContract(id, gated), gated, levels.map((level) => ({ ...who, level })));
    assert.ok(catches('creatures-medium', 150, 20).includes('hard-trips'));
    assert.ok(!catches('creatures-medium', 150, 19).includes('hard-trips'));
    assert.ok(catches('hours-hard', 150, 40).includes('hell-trips'));
    assert.ok(!catches('hours-hard', 150, 39).includes('hell-trips'));
  });

  test('its numbers: the share of each part not counted, the goal raised, the most of one', () => {
    const terms = (id, count, which) => betTerms(betContract(id, content), count, which, content);
    assert.deepEqual(terms('creatures-easy', 13, null), { catch: null, goal: 3900, toll: 0, cap: null });
    assert.deepEqual(terms('creatures-medium', 13, 'sunday'), { catch: 'sunday', goal: 4290, toll: 0, cap: null });
    assert.deepEqual(terms('creatures-medium', 13, 'toll'), { catch: 'toll', goal: 4290, toll: 66, cap: null });
    assert.deepEqual(terms('creatures-hard', 13, 'toll'), { catch: 'toll', goal: 4940, toll: 95, cap: null });
    assert.deepEqual(terms('creatures-medium', 13, 'extra'), { catch: 'extra', goal: 5148, toll: 0, cap: null });
    assert.deepEqual(terms('creatures-hard', 13, 'extra'), { catch: 'extra', goal: 6175, toll: 0, cap: null });
    assert.deepEqual(terms('creatures-medium', 13, 'cap'), { catch: 'cap', goal: 4290, toll: 0, cap: 495 });
    assert.deepEqual(terms('creatures-hard', 13, 'cap'), { catch: 'cap', goal: 4940, toll: 0, cap: 475 });
    assert.deepEqual(terms('arena-medium', 13, 'toll'), { catch: 'toll', goal: 221, toll: 3, cap: null });
    assert.deepEqual(terms('arena-hard', 13, 'extra'), { catch: 'extra', goal: 325, toll: 0, cap: null });
    // Whole hours, whatever the share: a fifth of 46 hours is 9 of them.
    assert.deepEqual(terms('hours-medium', 3, 'toll'), { catch: 'toll', goal: 3 * 46 * 60, toll: 9 * 60, cap: null });
    for (const contract of CONTRACTS) for (const id of betCatches(contract, content)) for (const number of Object.values(betTerms(contract, 7, id, content)).filter(Number)) assert.equal(number % (contract.deed.unit ?? 1), 0, `${contract.id} ${id}`);
  });

  test('drawn by the one number alone, each of them as likely, and none for an easy contract', () => {
    const contract = betContract('creatures-hard', content);
    const catches = betCatches(contract, content);
    const signers = [who, who, who];
    const drawn = Array.from({ length: 600 }, (_, index) => betStart(contract, signers, (index + 0.5) / 600, content));
    for (const id of catches) assert.equal(drawn.filter((terms) => terms.catch === id).length, 600 / catches.length, id);
    assert.deepEqual(drawn[0], betTerms(contract, 3, catches[0], content));
    assert.equal(betStart(contract, signers, 0.999999, content).catch, catches.at(-1));
    assert.equal(betStart(betContract('creatures-easy', content), signers, 0.5, content).catch, null);
  });

  test('its words, with the numbers in the right form', () => {
    const said = (id, which, ...written) => {
      const contract = betContract(id, content);
      return betCatchText(contract, betTerms(contract, 3, which, content), content, ...written);
    };
    assert.equal(said('creatures-medium', 'sunday'), 'w niedzielę nic się nie liczy.');
    assert.equal(said('creatures-medium', 'toll'), 'pierwszych 66 stworów od każdej osoby nie liczę.');
    assert.equal(said('fish-medium', 'toll'), 'pierwszych 220 ryb od każdej osoby nie liczę.');
    assert.equal(said('arena-medium', 'toll'), 'pierwszych 3 wygranych od każdej osoby nie liczę.');
    assert.equal(said('hours-hard', 'toll'), 'pierwszych 14 godzin od każdej osoby nie liczę.');
    assert.equal(said('creatures-medium', 'extra'), 'do celu doliczam jeszcze jedną piątą.');
    assert.equal(said('creatures-hard', 'extra'), 'do celu doliczam jeszcze jedną czwartą.');
    assert.equal(said('herbs-hard', 'cap'), 'od jednej osoby liczy się najwyżej 2625 ziół.');
    // Written as the language writes a number.
    assert.equal(said('herbs-hard', 'cap', (count) => count.toLocaleString('en-GB')), 'od jednej osoby liczy się najwyżej 2,625 ziół.');
    assert.equal(said('hours-medium', 'cap'), 'od jednej osoby liczy się najwyżej 69 godzin.');
    assert.equal(said('arena-hard', 'cap'), 'od jednej osoby liczy się najwyżej 25 wygranych.');
    assert.equal(said('creatures-medium', 'evening'), 'liczy się tylko to, co odbierzecie między 16:00 a północą.');
    // Nobody claims a fight won.
    assert.equal(said('arena-medium', 'evening'), 'liczą się tylko walki wygrane między 16:00 a północą.');
    assert.equal(said('creatures-medium', 'hard-trips'), 'liczą się tylko Trudne i Piekielne wyprawy.');
    assert.equal(said('hours-hard', 'hell-trips'), 'liczą się tylko Piekielne wyprawy.');
    assert.equal(said('creatures-easy', null), null);
    assert.equal(betCatchText(null, { catch: 'sunday', toll: 0, cap: null }, content), null);
  });

  test('leaves no contract beyond what one can do in the three days', () => {
    // The most that a day gives: as many wins as both Arenas have fights, and its own hours; the
    // rest has no end to it.
    const { arena } = content.settlement;
    const perDay = { arena: arena.fightsPerDay + arena.teams.fightsPerDay, hours: 24 * 60 };
    for (const contract of CONTRACTS) for (const id of [null, ...betCatches(contract, content)]) assert.ok(betWithinReach(contract, id, perDay[contract.deed.id] ?? 1e9, content), `${contract.id} with ${id}`);
    // 2100 herbs are beyond one who gathers a thousand a day and has Sunday taken away.
    assert.ok(betWithinReach(betContract('herbs-hard', content), 'sunday', 1050, content));
    assert.ok(!betWithinReach(betContract('herbs-hard', content), 'sunday', 1000, content));
  });
});

describe('what the deeds bring', () => {
  const gains = (progress, at) => betGains(progress, at, content);

  test('only from Friday to Sunday, each deed in its own pieces', () => {
    const progress = { kills: { boar: 3, wolf: 4 }, herbs: { arnica: 20, mint: 2 }, minerals: { quartz: 5 }, fish: { roach: 6 }, crops: { rye: 9 }, minutes: 480, arenaFights: 1, arenaWins: 1, processed: 30, orders: 2 };
    for (const at of [january(11), january(14, 23, 59), january(18)]) assert.equal(gains(progress, at), null);
    assert.deepEqual(gains(progress, january(15)).gains, { creatures: 7, herbs: 22, minerals: 5, fish: 6, crops: 9, hours: 480, arena: 1 });
    // What belongs to no bet, a fight lost on the Arena, and nothing at all.
    for (const none of [{}, { kills: {} }, { orders: 3, gifts: 1 }, { arenaFights: 1, arenaWins: 0 }]) assert.equal(gains(none, january(15)), null);
  });

  test('with the Sunday, the evening and the mode of the trip told beside it', () => {
    const marks = (at, trip) => {
      const { gains: _brought, ...rest } = gains({ kills: { boar: 1 }, trip }, at);
      return Object.entries(rest).filter(([, is]) => is).map(([name]) => name);
    };
    assert.deepEqual(marks(january(15, 15, 59)), []);
    assert.deepEqual(marks(january(15, 16)), ['evening']);
    assert.deepEqual(marks(january(16, 23, 59)), ['evening']);
    assert.deepEqual(marks(january(17)), ['sunday']);
    assert.deepEqual(marks(january(17, 20), 'hard'), ['sunday', 'evening', 'hard']);
    assert.deepEqual(marks(january(16, 9), 'hell'), ['hard', 'hell']);
  });

  test('and the catch says how much of it counts', () => {
    const done = { total: 500, sunday: 120, evening: 310, hard: 200, hell: 80 };
    const counted = (id, more = {}) => betCounted(done, { catch: id, toll: 0, cap: null, ...more });
    assert.equal(counted(null), 500);
    assert.equal(counted('sunday'), 380);
    assert.equal(counted('evening'), 310);
    assert.equal(counted('hard-trips'), 200);
    assert.equal(counted('hell-trips'), 80);
    assert.equal(counted('extra'), 500);
    assert.equal(counted('toll', { toll: 60 }), 440);
    assert.equal(counted('cap', { cap: 450 }), 450);
    assert.equal(counted('cap', { cap: 600 }), 500);
    assert.equal(betCounted({ ...done, total: 40 }, { catch: 'toll', toll: 60, cap: null }), 0);
  });
});

describe('the end of a bet', () => {
  const signer = (total) => ({ total, sunday: 0, evening: 0, hard: 0, hell: 0 });

  test('the sum of all, one making up for another, and how many did anything', () => {
    assert.deepEqual(betDone([signer(900), signer(0), signer(1)], { catch: null, toll: 0, cap: null }), { done: 901, doers: 2 });
    // What a catch does not count is done all the same.
    assert.deepEqual(betDone([signer(50), signer(0)], { catch: 'toll', toll: 60, cap: null }), { done: 0, doers: 1 });
    assert.deepEqual(betDone([], { catch: null, toll: 0, cap: null }), { done: 0, doers: 0 });
  });

  test('pays the stake with its winnings, and the stake alone to one that did nothing', () => {
    assert.equal(betPayout({ stake: 173000, total: 1 }, 50), 259500);
    assert.equal(betPayout({ stake: 173000, total: 400 }, 100), 346000);
    assert.equal(betPayout({ stake: 173000, total: 400 }, 200), 519000);
    assert.equal(betPayout({ stake: 100, total: 5 }, 50), 150);
    assert.equal(betPayout({ stake: 173000, total: 0 }, 200), 173000);
  });

  test('ahead of time with as much of the goal as of the days', () => {
    const bet = { goal: 720, startsAt: 0, endsAt: 72 * HOUR };
    assert.equal(betAhead({ ...bet, done: 0 }, 0), true);
    assert.equal(betAhead({ ...bet, done: 239 }, 24 * HOUR), false);
    assert.equal(betAhead({ ...bet, done: 240 }, 24 * HOUR), true);
    assert.equal(betAhead({ ...bet, done: 719 }, 72 * HOUR), false);
  });
});

describe('the data of the bets (tools/validate-data.mjs)', () => {
  const data = loadData();
  const errorsWith = (change) => {
    const bet = structuredClone(data.guilds.bet);
    change(bet);
    return checkGuildBet({ ...data, guilds: { ...data.guilds, bet } });
  };

  test('as it is, and what the check catches', () => {
    assert.deepEqual(errorsWith(() => {}), []);
    const deed = (bet, id) => bet.deeds.find((one) => one.id === id);
    const caught = (change, words) => {
      const errors = errorsWith(change);
      assert.ok(errors.some((error) => words.test(error)), `${words}: ${errors.join(' | ')}`);
    };
    // Thirty fights on the Arena in three days, and a Sunday that does not count.
    caught((bet) => {
      bet.catches.find(({ id }) => id === 'sunday').notFor = ['hours'];
      deed(bet, 'arena').contracts.hard.part = 21;
    }, /Arena do świtu z haczykiem sunday: jedna osoba nie zdąży/);
    caught((bet) => (deed(bet, 'arena').contracts.hard.part = 25), /Arena do świtu z haczykiem extra: jedna osoba nie zdąży/);
    caught((bet) => (deed(bet, 'hours').contracts.hard.part = 60), /Bez chwili wytchnienia z haczykiem \w+: jedna osoba nie zdąży/);
    caught((bet) => (deed(bet, 'fish').contracts.medium.part = 200), /większą część na osobę/);
    caught((bet) => (deed(bet, 'fish').contracts.medium.art = 'fish/kraken'), /nie ma obrazka/);
    caught((bet) => (bet.catches.find(({ id }) => id === 'toll').levels.medium.share = 0.05), /toll zabiera mniej niż dwie sztuki/);
    caught((bet) => (deed(bet, 'creatures').contracts.easy.part = 230), /przykład w zasadach ma mówić o 230 stworach/);
    caught((bet) => (bet.catches.find(({ id }) => id === 'evening').from = 18), /liczy od 18:00/);
    caught((bet) => (bet.catches[0].notFor = ['dragons']), /nieznanym rodzaju/);
    caught((bet) => (bet.catches = bet.catches.filter(({ id }) => id === 'hell-trips')), /haczyk mają mieć wszystkie zakłady oprócz łatwych/);
    caught((bet) => (bet.deeds = bet.deeds.filter(({ id }) => id !== 'crops')), /6 rodzajów/);
  });
});
