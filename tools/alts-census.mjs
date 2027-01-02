// How much a player's other characters give the strongest one, and by which way: who keeps how many of
// them in use, whose the strongest one's worn things and stocks were, what waits in the Skrzynia Konta
// and who put it there, and how much of the Portale and of the Professions' work is the others' (the
// author, 2.01.2027: „ograniczyć wpływ dodatkowych postaci, bo ludzie robią sobie je by wzmacniać główną
// postać”). The repository and its logs are public: numbers of groups of at least five accounts only, no
// name, no id. Run by .github/workflows/evening-census.yml, `what` "alts".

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

const people = (await query("SELECT id, user_id, role, level, class_level, class_id, seen_at, professions, portals, foreign_stacks, materials, parts, minerals, herbs, pantry, potions FROM characters WHERE role IN ('player', 'aside')")).map((row) => ({
  ...row,
  ...Object.fromEntries(['professions', 'portals', 'foreign_stacks', 'materials', 'parts', 'minerals', 'herbs', 'pantry', 'potions'].map((key) => [key, JSON.parse(row[key] || '{}')])),
}));
const accounts = new Map();
for (const one of people) (accounts.get(one.user_id) ?? accounts.set(one.user_id, []).get(one.user_id)).push(one);
for (const list of accounts.values()) list.sort((a, b) => b.level - a.level || b.class_level - a.class_level);
const alive = (one, days = 3) => one.seen_at >= now - days * DAY;
const active = [...accounts.values()].filter((list) => list.some((one) => alive(one)));
console.log(`== Konta, na których ktoś grał w ostatnich trzech dniach: ${active.length}; postaci na nich ${active.reduce((sum, list) => sum + list.length, 0)}, z nich grały ${active.reduce((sum, list) => sum + list.filter((one) => alive(one)).length, 0)}`);
console.log('-- Ile postaci konta grało w ciągu trzech dni, według poziomu najsilniejszej (konta)');
for (const [index, [from, to]] of BANDS.entries()) {
  const here = active.filter((list) => bandOf(list[0].level) === index);
  const by = (count) => {
    const found = here.filter((list) => list.filter((one) => alive(one)).length === count).length;
    return found > 0 && found < 3 && !LOCAL ? '<3' : found;
  };
  console.log(`   poziom ${from}–${to}: ${few(here, () => `${here.length} kont; jedna ${by(1)}, dwie ${by(2)}, trzy ${by(3)}, cztery ${by(4)}, pięć ${by(5)}`)}`);
}
const top = [...active].sort((a, b) => b[0].level - a[0].level).slice(0, 50);
console.log(`-- 50 najsilniejszych kont: co najmniej dwie grające postacie ma ${top.filter((list) => list.filter((one) => alive(one)).length >= 2).length}, co najmniej trzy ${top.filter((list) => list.filter((one) => alive(one)).length >= 3).length}, pięć ${top.filter((list) => list.filter((one) => alive(one)).length >= 5).length}`);
const many = active.filter((list) => list.filter((one) => alive(one)).length >= 2);
const second = many.map((list) => list.slice(1).filter((one) => alive(one)).map((one) => one.level / list[0].level)).flat();
console.log(`-- Poziom pozostałych grających postaci do poziomu najsilniejszej: ${few(second, () => `środek ${median(second).toFixed(2)}, ćwiartki ${quantile(second, 0.25).toFixed(2)}–${quantile(second, 0.75).toFixed(2)}; poniżej połowy ${pct(second.filter((one) => one < 0.5).length, second.length)}`)}`);
const classes = many.map((list) => new Set(list.filter((one) => alive(one)).map((one) => one.class_id)).size / list.filter((one) => alive(one)).length);
console.log(`-- Ile różnych klas na jedną grającą postać (1,00 = każda innej klasy): środek ${median(classes).toFixed(2)}; konta, na których klasa się powtarza ${pct(classes.filter((one) => one < 1).length, classes.length)}`);

// What the strongest character wears: found or made by itself, from another character of its own through
// the Skrzynia Konta, or from another player (the Targowisko and the Wymiana).
const worn = await query("SELECT character_id AS who, slot, json_extract(data, '$.chest') AS chest, json_extract(data, '$.traded') AS traded, json_extract(data, '$.rarity') AS rarity, json_extract(data, '$.level') AS level, json_extract(data, '$.upgrade') AS upgrade FROM items WHERE slot IS NOT NULL");
const wornBy = new Map();
for (const item of worn) (wornBy.get(item.who) ?? wornBy.set(item.who, []).get(item.who)).push(item);
const RARITY = engine.RARITIES ?? content.rarities?.map((one) => one.id) ?? [];
console.log('-- Co nosi najsilniejsza postać (udział sztuk): od siebie, od innej swojej postaci ze Skrzyni Konta, od innych graczy');
const PLAIN = [['gra tylko nią', (count) => count === 1], ['dwie', (count) => count === 2], ['trzy i więcej', (count) => count >= 3]];
for (const [index, [from, to]] of BANDS.entries()) {
  for (const [name, fits] of PLAIN) {
    const here = active.filter((list) => bandOf(list[0].level) === index && fits(list.filter((one) => alive(one)).length));
    const items = here.flatMap((list) => wornBy.get(list[0].id) ?? []);
    const chest = items.filter((item) => item.chest).length;
    const traded = items.filter((item) => item.traded && !item.chest).length;
    const upgrade = here.map((list) => mean((wornBy.get(list[0].id) ?? []).map((item) => item.upgrade ?? 0)));
    const level = here.map((list) => mean((wornBy.get(list[0].id) ?? []).map((item) => item.level ?? 0)) / Math.max(1, list[0].class_level));
    const rarity = here.map((list) => mean((wornBy.get(list[0].id) ?? []).map((item) => RARITY.findIndex((one) => (one.id ?? one) === item.rarity))));
    console.log(`   poziom ${from}–${to}, ${name}: ${few(here, () => `${here.length} kont; od siebie ${pct(items.length - chest - traded, items.length)}, Skrzynia Konta ${pct(chest, items.length)}, inni gracze ${pct(traded, items.length)}; ulepszenie środek +${median(upgrade).toFixed(1)}, poziom rzeczy do poziomu klasy ${median(level).toFixed(2)}, rzadkość ${median(rarity).toFixed(1)}`)}`);
  }
}
// How strong the strongest character is beside others of its level: the strength the base keeps as it sets
// out (rifts.strength, its gear, skills and points together, no companions), against what its class level
// gives on average (a straight line through the logarithms of everybody's strongest one).
const strengths = new Map((await query('SELECT character_id AS who, strength FROM rifts WHERE strength > 0')).map((row) => [row.who, row.strength]));
const strong = active.filter((list) => strengths.has(list[0].id) && list[0].class_level >= 50).map((list) => ({ level: list[0].class_level, force: Math.log(strengths.get(list[0].id)), count: list.filter((one) => alive(one)).length, age: (now - Math.min(...list.map((one) => one.seen_at))) }));
if (strong.length >= 10) {
  // Among the nearest levels (a moving median), so no curve has to be guessed.
  const rest = strong.map((one) => {
    const near = strong.filter((other) => other !== one && Math.abs(Math.log(other.level / one.level)) < 0.12);
    return { ...one, over: near.length >= 5 ? one.force - median(near.map((other) => other.force)) : null };
  }).filter((one) => one.over !== null);
  const say = (list) => `${list.length} kont; siła do środka sąsiednich poziomów: środek ${(100 * (Math.exp(median(list.map((one) => one.over))) - 1)).toFixed(0)}%, ćwiartki ${(100 * (Math.exp(quantile(list.map((one) => one.over), 0.25)) - 1)).toFixed(0)}–${(100 * (Math.exp(quantile(list.map((one) => one.over), 0.75)) - 1)).toFixed(0)}%`;
  console.log('-- Siła najsilniejszej postaci wobec innych na tym samym poziomie klasy (od 50.)');
  for (const [name, fits] of PLAIN) for (const [from, to] of [[50, 149], [150, 999]]) {
    const here = rest.filter((one) => one.level >= from && one.level <= to && fits(one.count));
    console.log(`   klasa ${from}–${to}, ${name}: ${few(here, say)}`);
  }
}
// And how fast the level comes: the character's age in days against its level.
const born = new Map((await query("SELECT id, created_at FROM characters WHERE role IN ('player', 'aside')")).map((row) => [row.id, row.created_at]));
console.log('-- Poziom najsilniejszej postaci na dzień jej życia');
for (const [name, fits] of PLAIN) {
  const here = active.filter((list) => list[0].level >= 50 && fits(list.filter((one) => alive(one)).length)).map((list) => list[0].level / Math.max(1, (now - born.get(list[0].id)) / DAY));
  console.log(`   ${name}: ${few(here, () => `${here.length} kont; środek ${median(here).toFixed(1)}, ćwiartki ${quantile(here, 0.25).toFixed(1)}–${quantile(here, 0.75).toFixed(1)}`)}`);
}
// The stocks the strongest character holds: how much of them came from others (foreign_stacks), with and
// without other characters in use.
console.log('-- Zapasy najsilniejszej postaci: jaka część przyszła od kogoś innego (Skrzynia Konta, Targowisko, Wymiana)');
const KINDS = { material: 'materials', part: 'parts', mineral: 'minerals', herb: 'herbs', pantry: 'pantry', potion: 'potions' };
for (const [name, fits] of PLAIN) {
  const here = active.filter((list) => list[0].level >= 100 && fits(list.filter((one) => alive(one)).length));
  const said = Object.entries(KINDS).map(([kind, column]) => {
    const shares = here.map((list) => {
      const held = Object.entries(list[0][column] ?? {}).reduce((sum, [, count]) => sum + (Number(count) || 0), 0);
      const others = Object.entries(list[0].foreign_stacks).filter(([key]) => key.startsWith(`${kind}:`)).reduce((sum, [, count]) => sum + (Number(count) || 0), 0);
      return held > 20 ? Math.min(1, others / held) : null;
    }).filter((one) => one !== null);
    return `${kind} ${few(shares, () => `${Math.round(100 * mean(shares))}%`)}`;
  });
  console.log(`   poziom 100+, ${name}: ${here.length < LEAST ? `<${LEAST}` : `${here.length} kont; ${said.join(', ')}`}`);
}
// What waits in the Skrzynia Konta, and whether the strongest character or a weaker one put it there.
const goods = await query('SELECT user_id, character_id, kind, SUM(count) AS count FROM chest_goods GROUP BY user_id, character_id, kind');
console.log('-- Co leży w Skrzyni Konta (konta z co najmniej dwiema grającymi): ile kont i kto włożył większość');
for (const kind of ['material', 'part', 'mineral', 'herb', 'pantry', 'potion', 'scroll', 'resource', 'card', 'effect-card']) {
  const shares = many.map((list) => {
    const mine = goods.filter((row) => row.user_id === list[0].user_id && row.kind === kind);
    const all = mine.reduce((sum, row) => sum + row.count, 0);
    return all >= 10 ? mine.filter((row) => row.character_id !== list[0].id).reduce((sum, row) => sum + row.count, 0) / all : null;
  }).filter((one) => one !== null);
  console.log(`   ${kind}: ${few(shares, () => `${shares.length} kont; od słabszych postaci średnio ${Math.round(100 * mean(shares))}%, w całości od słabszych ${pct(shares.filter((one) => one > 0.99).length, shares.length)}`)}`);
}
// The daily things each character has for itself: the Portale's sweeps, and the Professions.
const days = [engine.polishDay ? engine.polishDay(now) : new Date(now).toISOString().slice(0, 10), new Date(now - DAY).toISOString().slice(0, 10)];
const sweeps = (one) => (days.includes(one.portals.day) ? Object.values(one.portals.swept ?? {}).reduce((sum, count) => sum + count, 0) : 0);
const swept = many.filter((list) => list[0].level >= 100).map((list) => ({ own: sweeps(list[0]), others: list.slice(1).reduce((sum, one) => sum + sweeps(one), 0) })).filter((one) => one.own + one.others > 0);
console.log(`-- Czyszczenia Portali ostatniego dnia na kontach z co najmniej dwiema grającymi, poziom 100+: ${few(swept, () => `${swept.length} kont; słabsze postacie robią ${pct(swept.reduce((sum, one) => sum + one.others, 0), swept.reduce((sum, one) => sum + one.own + one.others, 0))} wszystkich`)}`);
const reports = await query(`SELECT character_id AS who, kind, COUNT(*) AS count FROM reports WHERE created_at >= ${now - 3 * DAY} GROUP BY character_id, kind`);
const kinds = [...new Set(reports.map((row) => row.kind))].sort();
console.log('-- Raporty z trzech dni na tych kontach: jaką część zrobiły słabsze postacie');
for (const kind of kinds) {
  const of = (ids) => reports.filter((row) => row.kind === kind && ids.has(row.who)).reduce((sum, row) => sum + row.count, 0);
  const main = of(new Set(many.map((list) => list[0].id)));
  const rest = of(new Set(many.flatMap((list) => list.slice(1).map((one) => one.id))));
  if (main + rest >= 50) console.log(`   ${kind}: ${main + rest} raportów, słabsze postacie ${pct(rest, main + rest)}`);
}
// The guilds: how many of their members are a second or a further character of somebody there.
const members = await query("SELECT m.guild_id AS guild, c.user_id AS user, c.id FROM guild_members m JOIN characters c ON c.id = m.character_id");
const guilds = new Map();
for (const row of members) (guilds.get(row.guild) ?? guilds.set(row.guild, []).get(row.guild)).push(row.user);
const big = [...guilds.values()].filter((list) => list.length >= 10);
console.log(`-- Gildie od 10 członków: ${few(big, () => `${big.length}; kolejne postacie tych samych kont to średnio ${Math.round(100 * mean(big.map((list) => 1 - new Set(list).size / list.length)))}% członków, najwyżej ${Math.round(100 * Math.max(...big.map((list) => 1 - new Set(list).size / list.length)))}%`)}`);
// The Wymiana between accounts: how many of them give something for nothing.
const trades = await query("SELECT from_offer AS a, to_offer AS b, state FROM trades WHERE state NOT IN ('open', 'cancelled', 'declined') LIMIT 5000");
const empty = (text) => { try { const offer = JSON.parse(text || '{}'); return !Object.values(offer).some((value) => (Array.isArray(value) ? value.length > 0 : value && typeof value === 'object' ? Object.keys(value).length > 0 : Number(value) > 0)); } catch { return true; } };
console.log(`-- Wymiany między graczami w bazie: ${few(trades, () => `${trades.length}, ${[...new Set(trades.map((one) => one.state))].join('/')}; za nic po jednej stronie ${pct(trades.filter((one) => empty(one.a) !== empty(one.b)).length, trades.length)}`)}`);
