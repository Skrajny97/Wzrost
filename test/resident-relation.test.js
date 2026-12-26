// The relation with a resident of the Osada on their card and in its window
// (20.11.2026, 25.12.2026): the points against the next standing's, everything
// the standing gives, everything the nearest higher one that changes anything
// with that resident adds and the two best of it, their numbers from the data
// of their services and of the Bractwo they speak for
// (src/engine/resident-relation.js), or at the top that it is the highest; in
// the engine, in English and through the API.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { brotherhoodPerk, herbalistStock, relationGives, relationPerks, residentRelation } from '../src/engine/index.js';
import { contentIn } from '../src/server/content.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const { standings } = content.settlement;
const name = (id) => standings.find((standing) => standing.id === id).name;
const line = (residentId, points, options) => residentRelation(residentId, points, content, options).line;
// The content with a part of its Osada changed.
const withSettlement = (change) => ({ ...content, settlement: { ...content.settlement, ...change(content.settlement) } });

describe('the relation with a resident in the engine', () => {
  test('the points and the next standing\'s threshold, none at the top', () => {
    assert.deepEqual(residentRelation('gamehost', 180, content), {
      points: 180,
      next: 250,
      line: 'Stały klient: pakiety kart 20% taniej',
      now: ['pakiety kart 10% taniej'],
      then: { standing: 'Stały klient', points: 250, perks: ['pakiety kart 20% taniej'] },
      grows: content.settlement.residentRelation.grows.gamehost,
    });
    for (const [points, next] of [
      [0, 50],
      [49, 50],
      [50, 250],
      [699, 700],
      [700, 1400],
      [1399, 1400],
      [1400, null],
      [123456, null],
    ]) {
      const relation = residentRelation('headman', points, content);
      assert.equal(relation.points, points);
      assert.equal(relation.next, next, `${points} pkt`);
    }
  });

  test('at the top standing the line says it is the highest, for every resident', () => {
    for (const resident of content.settlement.residents) {
      for (const points of [1400, 5000]) {
        const relation = residentRelation(resident.id, points, content);
        assert.equal(relation.line, 'Przyjaciel: najwyższy stopień');
        assert.equal(relation.then, null);
        assert.ok(relation.now.includes('podarek raz w tygodniu'), resident.id);
      }
      assert.ok(residentRelation(resident.id, 0, content).grows, resident.id);
    }
  });

  test('with a stranger there is nothing yet, and what is given once is no part of what one has', () => {
    for (const resident of content.settlement.residents) assert.deepEqual(residentRelation(resident.id, 49, content).now, [], resident.id);
    // Jagna's potions come at Zaufany and at Przyjaciel, once each.
    assert.ok(relationPerks('herbalist', 3, content).includes('3 jej mikstury w prezencie'));
    assert.ok(relationPerks('herbalist', 4, content).includes('3 jej mikstury w prezencie'));
    for (const index of [3, 4]) assert.ok(!relationGives('herbalist', index, content).some((perk) => perk.includes('w prezencie')));
    // What came at a standing before stays: her stars from Zaufany.
    assert.deepEqual(relationGives('enchantress', 4, content), ['do wyboru 3 nowe afiksy', 'Gwiazdki', 'podarek raz w tygodniu']);
  });

  // The author, 25.12.2026: „wszystkie relacje będą opierały się na relacjach z mieszkańcami”.
  test('the four who speak for a Bractwo give its perks by the relation with them', () => {
    assert.deepEqual(Object.fromEntries(content.settlement.brotherhoods.map(({ id, resident }) => [id, resident])), { herbalists: 'herbalist', smiths: 'smith', hunters: 'tanner', merchants: 'merchant' });
    const of = (residentId, points) => residentRelation(residentId, points, content);
    assert.deepEqual(of('smith', 700).now, [
      'przekucie do rzadkości „mityczny”',
      'Kowadło 15% taniej',
      'Kuźnia 15% taniej',
      'Warsztat: szansa na przedmiot o rzadkość wyżej +3 pkt proc.',
      'Warsztat pracuje 15% krócej',
      'Górnictwo daje 15% więcej kamieni i kruszców',
      'Jubilerstwo pracuje 15% krócej',
      'zlecenia specjalne: Punkt Systemu i więcej złota',
    ]);
    assert.deepEqual(of('merchant', 260).now, ['na Targowisku naraz 7 ofert', 'wędrowny handlarz wykłada 4 przedmioty', 'towar o 5% tańszy', 'opłata Targowiska 0,6%', 'ceny materiałów i ziół rosną z poziomem o 30% wolniej', 'aukcje do 36 godzin']);
    // A perk that stays as it was at the next standing is not said to come.
    assert.ok(!of('merchant', 260).then.perks.some((perk) => perk.includes('handlarz')));
    assert.ok(of('herbalist', 0).then.perks.includes('Rolnictwo daje 3% więcej plonów'));
    // Quality orders for materials from Stały klient, special ones from Zaufany.
    assert.ok(of('tanner', 50).then.perks.includes('zlecenia jakościowe na materiały: więcej złota'));
    assert.ok(of('tanner', 260).then.perks.includes('zlecenia specjalne: Punkt Systemu i więcej złota'));
    assert.ok(!of('herbalist', 50).then.perks.some((perk) => perk.startsWith('zlecenia')));
    // Every perk of the Bractwa in the data is said at one of the four, the Garbarnia's with what Wszebor pays.
    const said = Object.keys(content.settlement.residentRelation.perks);
    for (const id of Object.keys(content.settlement.brotherhoodPerks).filter((one) => one !== '$comment' && one !== 'tanneryPremium')) assert.ok(said.includes(id), id);
    // The other six speak for no Bractwo.
    for (const id of ['headman', 'enchantress', 'hermit', 'groom', 'innkeeper', 'gamehost']) assert.ok(!relationGives(id, 4, content).some((perk) => /Kowadło|Zielarstwo|Targowisk|stworów|zlecenia/.test(perk)), id);
  });

  test('with the Bractwa module, where they have standings of their own, the four say only what is their own', () => {
    const own = (residentId, points, reputation = {}) => residentRelation(residentId, points, content, { reputation });
    assert.deepEqual(own('smith', 700).now, ['przekucie do rzadkości „mityczny”']);
    assert.equal(own('merchant', 0).line, 'Znajomy: towar o 2,5% tańszy i ceny materiałów i ziół rosną z poziomem o 15% wolniej');
    // What Wszebor pays has the Bractwo Łowców's points in it, as his trade does.
    const hunters = brotherhoodPerk('tanneryPremium', { hunters: 50 }, content);
    assert.ok(own('tanner', 0, { hunters: 50 }).then.perks.includes(`płaci o ${Math.round((0.15 + hunters) * 100)}% więcej niż złomiarz`));
    assert.ok(own('tanner', 0).then.perks.includes('płaci o 15% więcej niż złomiarz'));
  });

  test("Szczęsny: the packs' discount of the next standing, from cards.json, and the friend's present at the top", () => {
    const discounts = content.cards.pack.relationDiscount;
    assert.equal(line('gamehost', 0), 'Znajomy: pakiety kart 10% taniej');
    assert.equal(line('gamehost', 180), 'Stały klient: pakiety kart 20% taniej');
    assert.equal(line('gamehost', 699), 'Zaufany: pakiety kart 30% taniej');
    assert.equal(line('gamehost', 700), 'Przyjaciel: pakiety kart 40% taniej i podarek raz w tygodniu');
    // Each standing's percent is the data's.
    for (const [index, standing] of standings.entries()) {
      if (index === 0) continue;
      assert.equal(relationPerks('gamehost', index, content)[0], `pakiety kart ${Math.round(discounts[index] * 100)}% taniej`, standing.name);
    }
    // Other numbers in the data, another line.
    const cheaper = { ...content, cards: { ...content.cards, pack: { ...content.cards.pack, relationDiscount: [0, 0.05, 0.15, 0.3, 0.5] } } };
    assert.equal(residentRelation('gamehost', 0, cheaper).line, 'Znajomy: pakiety kart 5% taniej');
    // Without Talia Systemu (CARDS off) no packs: the friend's present.
    assert.equal(line('gamehost', 0, { cards: false }), 'Przyjaciel: podarek raz w tygodniu');
  });

  test('the Zaklinaczka: more affixes to choose from, and her stars from Zaufany', () => {
    assert.equal(line('enchantress', 0), 'Znajomy: do wyboru 2 nowe afiksy');
    assert.equal(line('enchantress', 50), 'Zaufany: do wyboru 3 nowe afiksy i Gwiazdki');
    assert.equal(line('enchantress', 260), 'Zaufany: do wyboru 3 nowe afiksy i Gwiazdki');
    assert.equal(line('enchantress', 700), 'Przyjaciel: podarek raz w tygodniu');
    // Her stars from the standing of ascension.from.
    const later = withSettlement((settlement) => ({ ascension: { ...settlement.ascension, from: 'friend' } }));
    assert.equal(residentRelation('enchantress', 700, later).line, 'Przyjaciel: Gwiazdki i podarek raz w tygodniu');
  });

  test('a next standing that changes nothing: the line names the nearest one that does, or there is none', () => {
    for (const resident of ['headman', 'hermit']) {
      for (const points of [0, 50, 260, 700, 1399]) assert.equal(line(resident, points), 'Przyjaciel: podarek raz w tygodniu', `${resident} ${points}`);
    }
    // A resident with nothing at any standing: the bar and the points alone.
    const giftless = withSettlement((settlement) => ({ gifts: { ...settlement.gifts, residents: settlement.gifts.residents.filter((one) => one.resident !== 'hermit') } }));
    assert.deepEqual(residentRelation('hermit', 260, giftless), { points: 260, next: 700, line: null, now: [], then: null, grows: content.settlement.residentRelation.grows.hermit });
    assert.equal(residentRelation('hermit', 1400, giftless).line, 'Przyjaciel: najwyższy stopień');
  });

  // The author, 16.12.2026 (#394): each standing with Mirosław strengthens the mount by 1%.
  test("Mirosław: each standing adds 1% to the mount's share, and the friend's present with the last", () => {
    assert.equal(line('groom', 0), `${name('acquaintance')}: wierzchowiec skraca wyprawy o dodatkowe 1%`);
    assert.equal(line('groom', 50), `${name('regular')}: wierzchowiec skraca wyprawy o dodatkowe 2%`);
    assert.equal(line('groom', 260), `${name('trusted')}: wierzchowiec skraca wyprawy o dodatkowe 3%`);
    assert.equal(line('groom', 700), `${name('friend')}: wierzchowiec skraca wyprawy o dodatkowe 4% i podarek raz w tygodniu`);
    assert.equal(line('groom', 1400), `${name('friend')}: najwyższy stopień`);
  });

  test('Zbylut, Gościwit and Żelisław: the werbunek against the stranger\'s price, the discount to a tenth, the smith\'s rarity', () => {
    const prices = content.settlement.companions.priceByStanding;
    assert.equal(line('innkeeper', 0), `Znajomy: werbunek ${Math.round((1 - prices.acquaintance / prices.stranger) * 100)}% taniej i za jedzenie płaci o 15% więcej`);
    assert.equal(line('innkeeper', 0), 'Znajomy: werbunek 20% taniej i za jedzenie płaci o 15% więcej');
    assert.equal(line('innkeeper', 50), 'Stały klient: werbunek 35% taniej i za jedzenie płaci o 20% więcej');
    assert.equal(line('innkeeper', 700), 'Przyjaciel: werbunek 50% taniej i za jedzenie płaci o 30% więcej');
    assert.equal(line('merchant', 0), 'Znajomy: na Targowisku naraz 6 ofert i towar o 2,5% tańszy');
    assert.equal(line('merchant', 260), 'Zaufany: na Targowisku naraz 8 ofert i towar o 7,5% tańszy');
    // His material and herb prices rise with the level the slower, the
    // better the relation (1658, #428).
    assert.ok(residentRelation('merchant', 260, content).then.perks.includes('ceny materiałów i ziół rosną z poziomem o 40% wolniej'));
    const rarity = (id) => content.raritiesById[id].name;
    assert.equal(line('smith', 0), `Znajomy: przekucie do rzadkości „${rarity(content.settlement.forge.topRarity[1])}” i Kowadło 5% taniej`);
    assert.equal(line('smith', 700), `Przyjaciel: przekucie do rzadkości „${rarity('divine')}” i Kowadło 20% taniej`);
  });

  test("Jagna and Wszebor: their goods for sale, the discount and what they pay; Jagna's own potions", () => {
    const then = (residentId, points) => residentRelation(residentId, points, content).then.perks;
    const herbs = herbalistStock(700, 1, content).herbs.length;
    assert.equal(line('herbalist', 260), 'Zaufany: 3 jej mikstury w prezencie i Zielarstwo zbiera 15% więcej ziół');
    for (const perk of [`${herbs} ziół na sprzedaż`, 'towar o 7,5% tańszy', 'ceny rosną z poziomem o 40% wolniej', 'płaci o 25% więcej niż złomiarz']) assert.ok(then('herbalist', 260).includes(perk), perk);
    assert.equal(line('herbalist', 700), 'Przyjaciel: 3 jej mikstury w prezencie i mikstury na czas działają o 2 walki dłużej');
    assert.ok(then('herbalist', 700).includes('podarek raz w tygodniu'));
    // From Znajomy he sells the rare materials too (#262); his prices rise
    // with the level the slower, the better the relation (#261), and what he
    // pays has the Bractwo Łowców's perk in it, as his trade does.
    assert.equal(line('tanner', 0), `Znajomy: materiały na sprzedaż do rzadkości „${content.raritiesById.rare.name}” i ze stworów 5% więcej materiałów`);
    const hunters = content.settlement.brotherhoodPerks.tanneryPremium.byStanding;
    for (const perk of ['towar o 2,5% tańszy', 'ceny rosną z poziomem o 15% wolniej', `płaci o ${Math.round((0.15 + hunters[1]) * 100)}% więcej niż złomiarz`]) assert.ok(then('tanner', 0).includes(perk), perk);
    // Zaufany sells the epic ones (#378, from 0.7.79; Przyjaciel up to
    // 0.7.78), and since #295 no legendary ones (from 0.7.30 to 0.7.35 it
    // did, #289).
    assert.equal(line('tanner', 260), `Zaufany: materiały na sprzedaż do rzadkości „${content.raritiesById.epic.name}” i ze stworów 15% więcej materiałów`);
    assert.ok(!then('tanner', 260).some((perk) => perk.includes('legendarne')));
    // Przyjaciel, the highest, the legendary ones, five pieces a day (the
    // author at the mock-up 1759, 13.12.2026: „Wszebor musi sprzedawać
    // legendarne materiały dopiero na najwyższym stopniu relacji”).
    assert.match(line('tanner', 700), /^Przyjaciel: legendarne materiały na sprzedaż \(do 5 sztuk dziennie\) i /);
  });

  test('in English: the standings, the words and the numbers as English writes them', () => {
    const en = contentIn('en');
    assert.equal(residentRelation('gamehost', 180, en).line, 'Regular: card packs 20% cheaper');
    assert.equal(residentRelation('merchant', 0, en).line, 'Acquaintance: 6 offers at once on the Marketplace and goods 2.5% cheaper');
    assert.ok(residentRelation('merchant', 0, en).then.perks.includes('Marketplace fee 0.8%'));
    assert.equal(residentRelation('enchantress', 50, en).line, 'Trusted: 3 new affixes to choose from and Stars');
    assert.equal(residentRelation('headman', 0, en).line, 'Friend: a gift every week');
    assert.equal(residentRelation('groom', 0, en).line, 'Acquaintance: your mount shortens explorations by an extra 1%');
    assert.equal(residentRelation('tanner', 260, en).line, 'Trusted: materials for sale up to the “epic” rarity and 15% more materials from creatures');
    assert.match(residentRelation('tanner', 700, en).line, /^Friend: legendary materials for sale \(up to 5 pieces a day\) and /);
    assert.equal(residentRelation('herbalist', 1400, en).line, 'Friend: the highest standing');
    assert.ok(residentRelation('herbalist', 260, en).now.includes('timed potions last 1 fight longer'));
    assert.ok(residentRelation('herbalist', 260, en).then.perks.includes('special orders: a System Point and more gold'));
  });
});

describe('the relation with the residents through the API', () => {
  const { call, db, signUp } = useServer({ PROFESSIONS: 'on', CRAFTING: 'on', SETTLEMENT: 'on', CARDS: 'on' });
  let cookie;

  beforeEach(async () => {
    ({ cookie } = await signUp('relacyjna'));
    await call('POST', '/api/character', { cookie, body: { name: 'Relacyjna', classId: 'mage', appearance: 'female' } });
    const settlement = { relations: { gamehost: 180, herbalist: 1520, enchantress: 260 }, reputation: {} };
    await (await db()).prepare('UPDATE characters SET level = 20, class_level = 20, settlement = ?').bind(JSON.stringify(settlement)).run();
  });

  test("each resident has the relation as the engine tells it; the words of the points come along", async () => {
    const answer = await call('GET', '/api/settlement', { cookie });
    assert.equal(answer.status, 200);
    const { residents, residentRelation: words } = answer.data.settlement;
    const of = (id) => residents.find((one) => one.id === id).relation;
    for (const [id, points] of Object.entries({ gamehost: 180, herbalist: 1520, enchantress: 260, headman: 0 })) assert.deepEqual(of(id), residentRelation(id, points, content), id);
    assert.equal(of('enchantress').line, 'Zaufany: do wyboru 3 nowe afiksy i Gwiazdki');
    assert.ok(of('herbalist').now.includes('Alchemia warzy 20% krócej'));
    // The standing as before, for the card's name of it.
    assert.equal(residents.find((one) => one.id === 'gamehost').standing.name, name('acquaintance'));
    assert.deepEqual(words, { points: content.settlement.residentRelation.points, pointsTop: content.settlement.residentRelation.pointsTop });
  });
});
