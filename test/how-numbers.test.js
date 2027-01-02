// The numbers that the rules behind „Jak to działa?” of the cards, the Sklep, the Profesje and the
// Karczma say in words („po 20 rundach”, „trzy razy drożej”) are those of the data. When one of them
// changes, its check here names the sentence to write anew, in both languages. The chat's are in
// chat-guard-words.test.js, and what is counted for the player comes as a {name}.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { huntDurations, petsOnTrip } from '../src/engine/index.js';
import { content } from './helpers/content.js';

const read = (file) => JSON.parse(readFileSync(new URL(`../data/${file}.json`, import.meta.url), 'utf8'));
/** What a rule says, by its Polish name, in the language of `folder`. */
const sayings = (file, rulesOf) => {
  const [polish, english] = [rulesOf(read(file)), rulesOf(read(`en/${file}`))];
  return (name) => {
    const at = polish.findIndex((rule) => rule.name === name);
    assert.ok(at >= 0, `no rule „${name}” in data/${file}.json`);
    return [polish[at].text, english[at].text];
  };
};
/** The rule says the number so, in Polish and in English, as long as the data has it. */
function says(rule, [polish, english], numbers, expected) {
  assert.deepEqual(numbers, expected, `the data changed: write „${rule[0]}” anew`);
  assert.match(rule[0], polish);
  assert.match(rule[1], english);
}

test('the cards', () => {
  const { cards } = content;
  const rule = sayings('cards', ({ texts }) => texts.rules);
  says(rule('Dwanaście stworów'), [/to 12 kart\./, /is 12 cards\./], cards.deckSize, 12);
  says(rule('Kto kogo bije'), [/o połowę więcej/, /half again as much/], [cards.typeBonus, cards.types.map(({ id, target }) => `${id} ${target}`)], [0.5, ['strength dexterity', 'dexterity intellect', 'intellect strength']]);
  says(rule('Poziom karty'), [/do piątego/, /up to 5/], cards.stats.maxLevel, 5);
  says(rule('Karty efektów'), [/najwyżej dwie/, /up to two/], cards.effects.slots, 2);
  says(rule('Trzy linie'), [/to 4 karty/, /: 4 cards/], [cards.hand, cards.lines.length], [4, 3]);
  says(rule('Kto wygrywa'), [/Po 20 rundach/, /After 20 rounds/], cards.roundCap, 20);
  says(rule('O stawkę'), [/razem 10 razy dziennie/, /10 times a day in all/], cards.stakes.perDay, 10);
  says(rule('Mieszkańcy Osady'), [/ma pustelnik Sambor.*10% szansy/, /Sambor the hermit has.*10% chance/], [cards.residents.chance, cards.residents.tables.toSorted((a, b) => b.after - a.after)[0].id], [0.1, 'hermit']);
  says(rule('Z pakietów'), [/trzech losowych kart.*trzy razy drożej/, /three random cards.*three times as much/], [cards.pack.cards, cards.pack.second], [3, 3]);
  says(rule('Pełna kolekcja'), [/do 5\. poziomu/, /level 5/], cards.stats.maxLevel, 5);
  says(rule('Premia za kolekcję'), [/Co 10 różnych kart.*\+1% XP i złota.*\+15%/, /Every 10 different cards.*\+1% XP and gold.*\+15%/], { ...cards.bonuses.collection }, { every: 10, xp: 0.01, gold: 0.01, max: 0.15 });
});

test('the Sklep', () => {
  const rule = sayings('cosmetics', ({ texts }) => texts.rules);
  const { fridays } = read('cosmetics');
  says(rule('Piątkowe obniżki'), [/pięć rzeczy jest o 20% tańszych/, /five things cost 20% less/], [fridays.goods, fridays.percent], [5, 20]);
  says(rule('Chowańce'), [/do trzech naraz/, /up to three at a time/], petsOnTrip(content), 3);
});

test('the Profesje', () => {
  const professions = read('professions');
  const { cooking, jewelcrafting, avatar, minerals } = professions;
  const { minutes, portions, most } = cooking.meal;
  const meal = sayings('professions', (data) => data.cooking.how);
  const level = (id) => minerals.find((one) => one.id === id).level;
  says(meal('Jak długo działa'), [/Przez 4 godziny/, /For 4 hours/], minutes, 240);
  says(meal('Do trzech porcji'), [/dwie dają podwójną premię, a trzy potrójną/, /two give a double bonus and three a triple one/], portions, 3);
  says(meal('Do sześciu porcji'), [/Sześć porcji daje potrójną premię przez 8 godzin, czyli na całą najdłuższą wyprawę/, /Six portions give a triple bonus for 8 hours, the whole of the longest exploration/], [most, (minutes * most) / portions, Math.max(...huntDurations(330, content))], [6, 480, 480]);
  const queued = [professions.orders.hours, ...professions.orders.spaces.map((space) => space.hours)];
  says(sayings('professions', (data) => data.jewelcrafting.craftHow)('Jedno zlecenie'), [/15 godzin, a po jej powiększeniu 18 albo 24/, /15 hours, or 18 or 24 once you extend it/], queued, [15, 18, 24]);
  says(sayings('professions', (data) => data.how)('Na ile godzin'), [/najwyżej 15 godzin.*do 18, a potem do 24 godzin/, /at most 15 hours.*to 18 hours, and then to 24/], queued, [15, 18, 24]);
  says(sayings('professions', (data) => data.jewelcrafting.craftHow)('Kamień daje rzadkość'), [/z Rubinu powstanie mityczny/, /A Ruby, for example, makes a mythic one/], minerals.find(({ id }) => id === 'ruby').rarity, 'mythic');
  says(sayings('professions', (data) => data.jewelcrafting.transmuteHow)('Dziesięć za jeden'), [/Z dziesięciu/, /Ten stones/], jewelcrafting.transmute.cost, 10);
  says(sayings('professions', (data) => data.mining.how)('Kamień Peruna i Kamień Wyraju'), [/od 140\. i od 170\. poziomu/, /levels 140 and 170/], [level('perun-ore'), level('vyraj-ore')], [140, 170]);
  says(sayings('professions', (data) => data.how)('Awatar Systemu'), [/cały postęp profesji i połowę XP/, /whole progress of the profession and half/], [avatar.professionShare, avatar.share], [1, 0.5]);
});

test('the Karczma', () => {
  const rule = sayings('settlement', ({ companions }) => companions.how);
  says(rule('Nowi kandydaci'), [/czterech nowych/, /four new ones/], content.settlement.companions.candidates, 4);
});
