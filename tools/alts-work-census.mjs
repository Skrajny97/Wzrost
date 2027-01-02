// How players divide the Professions between their characters (the author, 2.01.2027: „oni sobie porobili
// multipostacie na podobnych poziomach i jedna specjalizuje sie w rzemiośle i czymś, druga zielarstwie i
// czymś i oni tłuką na nich praktycznie tylko te Profesje”): how much of a character's profession time goes
// to its two best ones, how many works an account has on at once, how long it has worked in all, and what
// one limit for the whole account would take. The repository and its logs are public: numbers of groups of
// at least five accounts only, no name, no id. Run by .github/workflows/evening-census.yml, `what`
// "alts-work".

import * as engine from '../src/engine/index.js';
import { loadData } from './validate-data.mjs';

function stop(error) {
  const places = String(error?.stack ?? '').match(/(?:tools|src)\/[\w./-]+\.m?js:\d+/g) ?? [];
  console.log(`stopped: ${error?.name ?? 'error'} at ${places.slice(0, 5).join(', ') || 'an unknown place'}`);
  process.exit(1);
}
process.on('uncaughtException', stop);
process.on('unhandledRejection', stop);

async function openDatabase() {
  const at = process.argv.indexOf('--file');
  if (at > 0) {
    const { DatabaseSync } = await import('node:sqlite');
    const local = new DatabaseSync(process.argv[at + 1], { readOnly: true });
    return async (sql) => local.prepare(sql).all();
  }
  const token = String(process.env.CLOUDFLARE_API_TOKEN ?? '').trim();
  const account = String(process.env.CLOUDFLARE_ACCOUNT_ID ?? '').trim();
  if (!token || !account) throw new Error('no access');
  const ask = async (address, init = {}) => {
    for (let attempt = 1; ; attempt++) {
      const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}${address}`, { ...init, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } });
      const answer = await response.json().catch(() => null);
      await new Promise((done) => setTimeout(done, response.status === 429 && attempt < 8 ? 15000 : 400));
      if (response.status === 200) return answer;
      if (response.status !== 429 || attempt >= 8) throw new Error('no answer');
    }
  };
  const base = ((await ask('/d1/database?name=wzrost'))?.result ?? []).find((one) => one.name === 'wzrost')?.uuid;
  if (!base) throw new Error('no database');
  return async (sql) => (await ask(`/d1/database/${base}/query`, { method: 'POST', body: JSON.stringify({ sql }) }))?.result?.[0]?.results ?? [];
}

const content = engine.buildContent(loadData());
const LOCAL = process.argv.includes('--file');
const LEAST = LOCAL ? 1 : 5;
const DAY = 86400000;
const query = await openDatabase();
const now = LOCAL ? ((await query('SELECT MAX(seen_at) AS at FROM characters'))[0].at ?? Date.now()) : Date.now();
const quantile = (list, q) => (list.length ? [...list].sort((a, b) => a - b)[Math.round(q * (list.length - 1))] : 0);
const median = (list) => quantile(list, 0.5);
const mean = (list) => (list.length ? list.reduce((sum, one) => sum + one, 0) / list.length : 0);
const pct = (part, whole) => (whole > 0 ? `${Math.round((100 * part) / whole)}%` : '–');
const few = (list, say) => (list.length < LEAST ? `<${LEAST}` : say(list));
const BANDS = [[20, 99], [100, 199], [200, 299], [300, 999]];
const bandOf = (level) => BANDS.findIndex(([from, to]) => level >= from && level <= to);

const PROFESSIONS = content.professions.map((one) => one.id);
// The hours a profession took to come to its level: each level L asks L × levelMinutes (professionXpToNext).
const hoursOf = (profession, held) => {
  const level = held?.level ?? 1;
  const { levelMinutes } = content.professions.find((one) => one.id === profession);
  return ((levelMinutes * level * (level - 1)) / 2 + (held?.xp ?? 0)) / 60;
};
const people = (await query("SELECT id, user_id, role, level, class_level, class_id, seen_at, professions, avatar_at, avatar2_at FROM characters WHERE role IN ('player', 'aside')")).map((row) => {
  const held = JSON.parse(row.professions || '{}');
  const hours = Object.fromEntries(PROFESSIONS.map((id) => [id, hoursOf(id, held[id])]));
  return { ...row, held, hours, total: Object.values(hours).reduce((sum, one) => sum + one, 0), hands: 1 + (row.avatar_at ? 1 : 0) + (row.avatar2_at ? 1 : 0) };
});
const accounts = new Map();
for (const one of people) (accounts.get(one.user_id) ?? accounts.set(one.user_id, []).get(one.user_id)).push(one);
for (const list of accounts.values()) list.sort((a, b) => b.level - a.level || b.class_level - a.class_level);
const alive = (one) => one.seen_at >= now - 3 * DAY;
const active = [...accounts.values()].map((list) => list.filter(alive)).filter((list) => list.length > 0 && list[0].level >= 50);
const PLAIN = [['gra jedną', (count) => count === 1], ['dwiema', (count) => count === 2], ['trzema albo więcej', (count) => count >= 3]];
const best = (one, count) => Object.values(one.hours).sort((a, b) => b - a).slice(0, count).reduce((sum, hours) => sum + hours, 0) / Math.max(1e-9, one.total);
console.log(`== Konta z grającą postacią od 50. poziomu: ${active.length}`);
console.log('-- Jaka część czasu postaci w Profesjach poszła w jej dwie najlepsze (równo we wszystkich ośmiu: 25%)');
for (const [name, fits] of PLAIN) {
  const here = active.filter((list) => fits(list.length)).flat().filter((one) => one.total >= 20);
  console.log(`   ${name}: ${few(here, () => `${here.length} postaci; środek ${Math.round(100 * median(here.map((one) => best(one, 2))))}%, ćwiartki ${Math.round(100 * quantile(here.map((one) => best(one, 2)), 0.25))}–${Math.round(100 * quantile(here.map((one) => best(one, 2)), 0.75))}%; ponad 60% w dwóch: ${pct(here.filter((one) => best(one, 2) > 0.6).length, here.length)}`)}`);
}
const top = (one) => PROFESSIONS.filter((id) => one.hours[id] >= 0.25 * one.total);
const many = active.filter((list) => list.length >= 2);
const shared = many.filter((list) => list.filter((one) => one.total >= 20).length >= 2).map((list) => {
  const sets = list.filter((one) => one.total >= 20).map(top);
  const all = sets.flat();
  return all.length ? new Set(all).size / all.length : null;
}).filter((one) => one !== null);
console.log(`-- Konta z kilkoma postaciami w Profesjach: czy każda ma inne główne Profesje (1,00 = żadna się nie powtarza): ${few(shared, () => `${shared.length} kont; środek ${median(shared).toFixed(2)}, bez żadnego powtórzenia ${pct(shared.filter((one) => one === 1).length, shared.length)}`)}`);
const split = many.map((list) => {
  const lead = PROFESSIONS.filter((id) => list.slice(1).some((one) => (one.held[id]?.level ?? 1) > (list[0].held[id]?.level ?? 1) + 10)).length;
  return lead;
});
console.log(`-- W ilu z ośmiu Profesji inna postać konta jest o ponad 10 poziomów lepsza od głównej: ${few(split, () => `środek ${median(split)}, średnio ${mean(split).toFixed(1)}, co najmniej w trzech ${pct(split.filter((one) => one >= 3).length, split.length)}`)}`);
// The works on now: the characters' own and their Awatary's.
const works = new Map();
for (const row of await query(`SELECT character_id AS who FROM activities WHERE kind != 'hunt' UNION ALL SELECT character_id FROM avatar_activities UNION ALL SELECT character_id FROM avatar2_activities`)) works.set(row.who, (works.get(row.who) ?? 0) + 1);
const worksOf = (list) => list.reduce((sum, one) => sum + (works.get(one.id) ?? 0), 0);
console.log('-- Ile prac w Profesjach idzie teraz naraz na koncie, i ile rąk ma (postać i jej Awatary)');
for (const [name, fits] of PLAIN) {
  const here = active.filter((list) => fits(list.length));
  const now3 = here.filter((list) => worksOf(list) > 3);
  console.log(`   ${name}: ${few(here, () => `${here.length} kont; prac środek ${median(here.map(worksOf))}, średnio ${mean(here.map(worksOf)).toFixed(1)}, dziesiąte najwyższe ${quantile(here.map(worksOf), 0.9)}; rąk środek ${median(here.map((list) => list.reduce((sum, one) => sum + one.hands, 0)))}; ponad trzy prace naraz ${pct(now3.length, here.length)}`)}`);
}
console.log('-- Godziny przepracowane w Profesjach na całym koncie, według poziomu najsilniejszej');
for (const [from, to] of [[50, 99], [100, 199], [200, 999]]) for (const [name, fits] of PLAIN) {
  const here = active.filter((list) => list[0].level >= from && list[0].level <= to && fits(list.length));
  const hours = here.map((list) => list.reduce((sum, one) => sum + one.total, 0));
  console.log(`   poziom ${from}–${to}, ${name}: ${few(here, () => `${here.length} kont; konto środek ${Math.round(median(hours))} h, sama główna ${Math.round(median(here.map((list) => list[0].total)))} h; najlepsze poziomy konta średnio ${Math.round(mean(here.map((list) => mean(PROFESSIONS.map((id) => Math.max(...list.map((one) => one.held[id]?.level ?? 1)))))))}, głównej ${Math.round(mean(here.map((list) => mean(PROFESSIONS.map((id) => list[0].held[id]?.level ?? 1)))))}`)}`);
}
// And those who only work on the others: how much they explore.
const hunts = new Map((await query(`SELECT character_id AS who, COUNT(*) AS count FROM reports WHERE kind = 'hunt' AND created_at >= ${now - 3 * DAY} GROUP BY character_id`)).map((row) => [row.who, row.count]));
const jobs = new Map((await query(`SELECT character_id AS who, COUNT(*) AS count FROM reports WHERE kind IN ('crops', 'dishes', 'fish', 'herbs', 'items', 'jewels', 'minerals', 'potions') AND created_at >= ${now - 3 * DAY} GROUP BY character_id`)).map((row) => [row.who, row.count]));
const others = many.flatMap((list) => list.slice(1)).filter((one) => (jobs.get(one.id) ?? 0) + (hunts.get(one.id) ?? 0) >= 3);
console.log(`-- Pozostałe postacie z trzech dni: ${few(others, () => `${others.length}; tylko Profesje, bez eksploracji ${pct(others.filter((one) => !(hunts.get(one.id) > 0)).length, others.length)}, więcej raportów z Profesji niż z eksploracji ${pct(others.filter((one) => (jobs.get(one.id) ?? 0) > (hunts.get(one.id) ?? 0)).length, others.length)}`)}`);
// What was bought for the other characters that a limit for the whole account would make idle: the two
// Awatary for gold and the longer queues for Punkty Systemu (work_places, a row a step).
const places = new Map((await query('SELECT character_id AS who, COUNT(*) AS count FROM work_places GROUP BY character_id')).map((row) => [row.who, row.count]));
const spare = many.flatMap((list) => list.slice(1));
const first = spare.filter((one) => one.avatar_at).length;
const second = spare.filter((one) => one.avatar2_at).length;
const queues = spare.filter((one) => places.has(one.id));
console.log(`-- Kupione na pozostałych grających postaciach: ${few(spare, () => `pierwszy Awatar u ${first}, drugi u ${second}, dłuższa kolejka zleceń za Punkty Systemu u ${queues.length < LEAST ? `<${LEAST}` : `${queues.length} (stopni ${queues.reduce((sum, one) => sum + places.get(one.id), 0)})`}`)}`);
// Who knows all eight already, for a reward that would go to a character that learns them all: the
// strongest ones and the others apart, by the level of the weakest Profession.
console.log('-- Ile postaci zna wszystkie osiem Profesji co najmniej na danym poziomie (postać od 50. poziomu)');
for (const [name, list] of [
  ['jedyna grająca postać konta', active.filter((one) => one.length === 1).map((one) => one[0])],
  ['główna przy dwóch', active.filter((one) => one.length === 2).map((one) => one[0])],
  ['główna przy trzech i więcej', active.filter((one) => one.length >= 3).map((one) => one[0])],
  ['pozostałe postacie', many.flatMap((one) => one.slice(1)).filter((one) => one.level >= 50)],
]) {
  const weakest = list.map((one) => Math.min(...PROFESSIONS.map((id) => one.held[id]?.level ?? 1)));
  const known = list.map((one) => PROFESSIONS.filter((id) => (one.held[id]?.level ?? 1) >= 10).length);
  const strongest = list.map((one) => Math.max(...PROFESSIONS.map((id) => one.held[id]?.level ?? 1)));
  console.log(`   ${name}: ${few(list, () => `${list.length}; najsłabsza Profesja ≥5: ${pct(weakest.filter((one) => one >= 5).length, list.length)}, ≥10: ${pct(weakest.filter((one) => one >= 10).length, list.length)}, ≥20: ${pct(weakest.filter((one) => one >= 20).length, list.length)}, ≥30: ${pct(weakest.filter((one) => one >= 30).length, list.length)}; Profesji na co najmniej 10. poziomie środek ${median(known)}; najlepsza środek ${median(strongest)}, najsłabsza środek ${median(weakest)}`)}`);
}
// Three rules that would touch only the characters kept for the Professions (the author, 2.01.2027: „ja
// mogę zabrać coś, byle nie zabierać normalnym graczom”), tried on the reports each character still has of
// three days: its hours of exploring, of its own work and of its Awatary's.
const WORK = "'crops', 'dishes', 'fish', 'herbs', 'items', 'jewels', 'minerals', 'potions'";
const time = new Map();
for (const row of await query(`SELECT character_id AS who, CASE WHEN kind = 'hunt' THEN 'hunt' WHEN instr(activity_key, ':avatar') > 0 THEN 'avatar' ELSE 'own' END AS who_did, SUM(COALESCE(json_extract(summary, '$.minutes'), 0)) AS minutes FROM reports WHERE (kind = 'hunt' OR kind IN (${WORK})) AND created_at >= ${now - 3 * DAY} GROUP BY 1, 2`)) {
  (time.get(row.who) ?? time.set(row.who, { hunt: 0, own: 0, avatar: 0 }).get(row.who))[row.who_did] = row.minutes / 60;
}
const hoursOfDay = (one) => time.get(one.id) ?? { hunt: 0, own: 0, avatar: 0 };
const worked = (one) => hoursOfDay(one).own + hoursOfDay(one).avatar;
const GROUPS = [
  ['jedyna postać konta', active.filter((list) => list.length === 1).flat()],
  ['dwie postacie: obie', active.filter((list) => list.length === 2).flat()],
  ['trzy i więcej: główna', active.filter((list) => list.length >= 3).map((list) => list[0])],
  ['trzy i więcej: pozostałe, które chodzą na wyprawy (co najmniej 12 h przez trzy dni)', active.filter((list) => list.length >= 3).flatMap((list) => list.slice(1)).filter((one) => hoursOfDay(one).hunt >= 12)],
  ['trzy i więcej: pozostałe, które prawie nie chodzą', active.filter((list) => list.length >= 3).flatMap((list) => list.slice(1)).filter((one) => hoursOfDay(one).hunt < 12 && worked(one) > 0)],
];
const twoOnly = new Set(active.flatMap((list) => [...list].sort((a, b) => worked(b) - worked(a)).slice(2).map((one) => one.id)));
const spread = (one) => Math.max(...PROFESSIONS.map((id) => one.held[id]?.level ?? 1)) - Math.min(...PROFESSIONS.map((id) => one.held[id]?.level ?? 1));
console.log('-- Trzy zasady na prawdziwych postaciach (raporty z trzech dni)');
for (const [name, list] of GROUPS) {
  const busy = list.filter((one) => worked(one) > 0);
  const all = busy.reduce((sum, one) => sum + worked(one), 0);
  const fuel = (one, times) => Math.max(0, hoursOfDay(one).avatar - times * hoursOfDay(one).hunt);
  const lost = (rule) => `${pct(busy.reduce((sum, one) => sum + rule(one), 0), all)} pracy, dotyczy ${pct(busy.filter((one) => rule(one) > 1).length, busy.length)}`;
  console.log(`   ${name}: ${few(busy, () => `${busy.length} z ${list.length} pracuje; na postać wypraw ${median(busy.map((one) => hoursOfDay(one).hunt)).toFixed(0)} h, pracy własnej ${median(busy.map((one) => hoursOfDay(one).own)).toFixed(0)} h, Awatarów ${median(busy.map((one) => hoursOfDay(one).avatar)).toFixed(0)} h`)}`);
  if (busy.length < LEAST) continue;
  console.log(`      Awatary pracują najwyżej dwa razy tyle, co postać na wyprawach: traci ${lost((one) => fuel(one, 2))}; najwyżej trzy razy tyle: ${lost((one) => fuel(one, 3))}; cztery: ${lost((one) => fuel(one, 4))}`);
  console.log(`      najwyżej dwie pracujące postacie na koncie: traci ${lost((one) => (twoOnly.has(one.id) ? worked(one) : 0))}`);
  console.log(`      najlepsza Profesja wyprzedza najsłabszą o ponad 30 poziomów: ${pct(busy.filter((one) => spread(one) > 30).length, busy.length)}, ponad 40: ${pct(busy.filter((one) => spread(one) > 40).length, busy.length)}, ponad 50: ${pct(busy.filter((one) => spread(one) > 50).length, busy.length)}`);
}
// Who hands the Professions' goods from one own character to another (the author, 2.01.2027, on the rule
// above: „niewiele to zmieni, tylko Postać przestanie wtedy pracować dla maina”): what lies in the Skrzynia
// Konta, and how much of each character's stock came from somebody else, by the number of characters in use.
const MADE = { herb: 'herbs', potion: 'potions', mineral: 'minerals', pantry: 'pantry' };
const lying = await query("SELECT user_id AS user, character_id AS who, SUM(count) AS count FROM chest_goods WHERE kind IN ('herb', 'potion', 'mineral', 'pantry') GROUP BY user_id, character_id");
const stock = new Map((await query(`SELECT id, foreign_stacks, herbs, potions, minerals, pantry FROM characters WHERE id IN (${active.flat().map((one) => one.id).join(',')})`)).map((row) => [row.id, row]));
const pieces = (text) => Object.values(JSON.parse(text || '{}')).reduce((sum, count) => sum + (Number(count) || 0), 0);
const fromOthers = (one) => {
  const row = stock.get(one.id);
  const others = Object.entries(JSON.parse(row?.foreign_stacks || '{}')).filter(([key]) => Object.keys(MADE).some((kind) => key.startsWith(`${kind}:`))).reduce((sum, [, count]) => sum + (Number(count) || 0), 0);
  const held = Object.values(MADE).reduce((sum, column) => sum + pieces(row?.[column]), 0);
  return held >= 50 ? Math.min(1, others / held) : null;
};
console.log('-- Rzeczy z Profesji (zioła, mikstury, minerały, Spiżarnia) między postaciami konta');
for (const [name, fits] of PLAIN) {
  const here = active.filter((list) => fits(list.length));
  const uses = here.filter((list) => lying.filter((row) => row.user === list[0].user_id).reduce((sum, row) => sum + row.count, 0) >= 20);
  const main = here.map((list) => fromOthers(list[0])).filter((one) => one !== null);
  const rest = here.flatMap((list) => list.slice(1)).map(fromOthers).filter((one) => one !== null);
  console.log(`   ${name}: ${few(here, () => `${here.length} kont; trzyma je w Skrzyni Konta ${pct(uses.length, here.length)}; w zapasach głównej od kogoś innego średnio ${Math.round(100 * mean(main))}%, ponad ćwierć u ${pct(main.filter((one) => one > 0.25).length, main.length)}; u pozostałych ${rest.length < LEAST ? '–' : `${Math.round(100 * mean(rest))}%, ponad ćwierć u ${pct(rest.filter((one) => one > 0.25).length, rest.length)}`}`)}`);
}
// What each kind of thing in the Skrzynia Konta is to the accounts with two characters in use and to those
// with more, for a chest that would hand over the finds alone (the author, 2.01.2027: „tylko, że można sobie
// przekazywać wydropione itemy i te, które odsiedziały swoje w komorze czasu oraz ewentualnie materiały”),
// and who bought more room in it.
const chestKinds = await query('SELECT user_id AS user, kind, SUM(count) AS count FROM chest_goods GROUP BY user_id, kind');
const chestItems = new Map((await query('SELECT user_id AS user, COUNT(*) AS count, SUM(json_extract(data, \'$.crafted\') IS NOT NULL) AS made FROM chest_items GROUP BY user_id')).map((row) => [row.user, row]));
const owners = new Map((await query('SELECT id, chest_gold, chest_space FROM users')).map((row) => [row.id, row]));
console.log('-- Ile kont trzyma teraz w Skrzyni Konta');
for (const [name, fits] of PLAIN) {
  const here = active.filter((list) => fits(list.length));
  if (here.length < LEAST) continue;
  const share = (test) => pct(here.filter((list) => test(list[0].user_id)).length, here.length);
  const kind = (id, least) => share((user) => chestKinds.some((row) => row.user === user && row.kind === id && row.count >= least));
  console.log(`   ${name} (${here.length} kont): przedmioty ${share((user) => (chestItems.get(user)?.count ?? 0) > 0)}, w tym z warsztatu ${share((user) => (chestItems.get(user)?.made ?? 0) > 0)}; złoto ${share((user) => (owners.get(user)?.chest_gold ?? 0) > 0)}, materiały ${kind('material', 1)}, części ${kind('part', 1)}, zasoby obozu ${kind('resource', 1)}, zwoje ${kind('scroll', 1)}, karty ${share((user) => chestKinds.some((row) => row.user === user && ['card', 'effect-card'].includes(row.kind)))}; zioła ${kind('herb', 1)}, mikstury ${kind('potion', 1)}, minerały ${kind('mineral', 1)}, Spiżarnia ${kind('pantry', 1)}`);
}
const bought = [...owners.values()].filter((one) => one.chest_space > 0);
const bySteps = new Map();
for (const one of bought) bySteps.set(one.chest_space, (bySteps.get(one.chest_space) ?? 0) + 1);
console.log(`-- Rozszerzenie Skrzyni Konta kupiło ${bought.length < 3 ? '<3' : bought.length} kont: ${[...bySteps].sort((a, b) => a[0] - b[0]).map(([step, count]) => `${step}: ${count < 3 ? '<3' : count}`).join(', ')}`);
