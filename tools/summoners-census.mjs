// Whether the forms with summons win more than the others in the Najazdy (the
// author, 27.12.2026: „Ludzie zgłaszają, że ze względu na przywołańców -
// summonerzy są najsilniejszymi klasami, do których nikt nie ma szczególnego
// podjazdu” and „w Najazdach ludzie mają problem kogokolwiek pokonać”), on the
// fights the live game has settled: who won them, by the form of the
// Najeźdźca and of the explorer, beside the chance the game reckoned with
// (invasionChance), by the Kara Najeźdźcy, the levels and the company; and
// from the kept fights what the summons took and dealt. Takes nothing but
// SELECT. (What today's rules make of today's characters: summoners-fights.mjs.)
// The repository and its logs are public, so it prints no name, no id and
// nothing of one player: only sums over at least LEAST fights of at least
// PEOPLE characters. An error is told by its place in the code alone.
// Run by .github/workflows/rift-census.yml (what: summoners); `--file
// <sqlite>` on a local database (a test of the tool itself).
//
//   node tools/summoners-census.mjs

import { invaderPenalty, invasionChance } from '../src/engine/invasions.js';
import { content as contentNow } from '../src/server/content.js';
import { readFeatures } from '../src/server/features.js';
import { unpack } from '../src/server/guild-siege.js';
import { varsOf } from './legal-pages.mjs';

const LEAST = 5;
const PEOPLE = 3;
const option = (name, fallback) => (process.argv.includes(`--${name}`) ? process.argv[process.argv.indexOf(`--${name}`) + 1] : fallback);

export function stop(error) {
  const places = String(error?.stack ?? '').match(/(?:tools|src)\/[\w./-]+\.m?js:\d+/g) ?? [];
  console.log(`stopped: ${error?.name ?? 'error'} at ${places.slice(0, 5).join(', ') || 'an unknown place'}`);
  process.exit(1);
}
process.on('uncaughtException', stop);
process.on('unhandledRejection', stop);

// The live game's database, or the local file of `--file`; SELECT alone.
export async function openDatabase() {
  const only = (query) => async (sql, params = []) => {
    if (!/^\s*SELECT\b/i.test(sql) || sql.includes(';')) throw new Error('only SELECT');
    return query(sql, params);
  };
  const file = option('file', null);
  if (file) {
    const { DatabaseSync } = await import('node:sqlite');
    const local = new DatabaseSync(file, { readOnly: true });
    return only((sql, params) => local.prepare(sql).all(...params));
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
  return only(async (sql, params) => (await ask(`/d1/database/${base}/query`, { method: 'POST', body: JSON.stringify({ sql, params }) }))?.result?.[0]?.results ?? []);
}

readFeatures(varsOf());
export const content = contentNow();

// ---- The forms ----

// Which forms fight with summons: one of their skills calls them or their
// trait raises the fallen; `mana`: the HP of theirs comes out of the
// summoner's mana (`hpFrom`), which the Kara Najeźdźcy does not lower.
const summonsOf = (form) => form.skills.some((id) => content.skillsById[id]?.kind === 'summon') || Boolean(form.trait?.params?.raise);
const manaOf = (form) => form.skills.some((id) => content.skillsById[id]?.kind === 'summon' && content.skillsById[id].params.hpFrom === 'mana');
export const SUMMONERS = new Set(content.evolutions.filter(summonsOf).map((form) => form.id));
export const OF_MANA = new Set(content.evolutions.filter(manaOf).map((form) => form.id));
export const stageOf = (form) => (form ? (content.evolutionsById[form]?.stage ?? 0) : 0);
const classNames = Object.fromEntries(content.classes.map((one) => [one.id, one.name]));
export const nameOf = ({ cls, form }) => (form ? (content.evolutionsById[form]?.name ?? form) : `${classNames[cls] ?? cls} bez ewolucji`);
// The three kinds compared.
export const kindOf = ({ form }) => (!form ? 'bez ewolucji' : SUMMONERS.has(form) ? 'z przywołańcami' : 'bez przywołańców');
export const KINDS = ['z przywołańcami', 'bez przywołańców', 'bez ewolucji'];

// ---- Sums ----

export const mean = (list) => list.reduce((sum, one) => sum + one, 0) / list.length;
export const pct = (value) => `${(100 * value).toFixed(0)}%`;
const OTHER = { invader: 'target', target: 'invader' };
// How often `side` won, with its error: of fights drawn at random (one more
// won and one more lost, so a few alike do not look sure), or of characters,
// who fight several each, whichever is greater. null for too few.
export function share(rows, side) {
  const n = rows.length;
  const people = new Set(rows.map((row) => row[side].id));
  if (n < LEAST || people.size < PEOPLE) return null;
  const won = rows.map((row) => row.won?.[side] ?? Number(row.winner === side));
  const p = mean(won);
  const by = new Map();
  rows.forEach((row, index) => by.set(row[side].id, (by.get(row[side].id) ?? 0) + won[index] - p));
  const near = (p * n + 1) / (n + 2);
  const error = Math.max(Math.sqrt((near * (1 - near)) / n), Math.sqrt([...by.values()].reduce((sum, off) => sum + off * off, 0)) / n);
  const known = rows.filter((row) => row.chance !== null);
  const chance = known.length === n ? mean(known.map((row) => (side === 'invader' ? row.chance : 1 - row.chance))) : null;
  return { n, people: people.size, p, error, chance };
}
// "57% ± 6 (gra liczy 48%), 64 walki, 21 postaci"
export function told(rows, side) {
  const found = share(rows, side);
  if (!found) return rows.length === 0 ? 'brak' : 'za mało';
  return `${pct(found.p)} ± ${(100 * found.error).toFixed(0)}${found.chance === null ? '' : ` (gra liczy ${pct(found.chance)})`}, ${found.n} walk, ${found.people} postaci`;
}

// ---- What the summons did, from a kept fight ----

// Each unit's part in a fight: what it dealt by itself and by its summons,
// what it took, what its summons took for it (the whole blows, and the HP
// they lost), the HP of the summons it called.
export function partsOf(fight) {
  const parts = new Map([...fight.allies, ...fight.enemies].map((unit) => [unit.id, { unit, own: 0, summons: 0, taken: 0, blows: 0, lost: 0, called: 0, calledHp: 0, standing: [] }]));
  const skills = new Map([...parts.keys()].map((id) => [id, new Set()]));
  const events = fight.events ?? [];
  for (const event of events) if (event.kind === 'summon' && event.state === 'up' && event.skill) skills.get(event.actor)?.add(event.skill);
  for (const event of events) {
    const of = parts.get(event.target ?? event.targets?.[0]);
    const by = parts.get(event.actor);
    if (event.kind === 'summon') {
      if (event.state === 'up' && of) {
        const count = event.count ?? 1;
        of.called += count;
        of.calledHp += count * event.summonHp;
        for (let one = 0; one < count; one += 1) of.standing.push({ skill: event.skill, hp: event.summonHp });
      } else if (event.state === 'hit' && of) {
        of.blows += event.damage;
        const hit = of.standing.find((one) => one.skill === event.summonSkill && one.hp > 0 && one.hp >= event.summonHp);
        if (hit) {
          of.lost += hit.hp - event.summonHp;
          hit.hp = event.summonHp;
        }
        if (by) by[event.skill && skills.get(event.actor).has(event.skill) ? 'summons' : 'own'] += event.damage;
      }
      continue;
    }
    if (!(event.damage > 0) || !of) continue;
    of.taken += event.damage;
    if (by && by !== of) by[event.skill && skills.get(event.actor).has(event.skill) ? 'summons' : 'own'] += event.damage;
  }
  return parts;
}

// ---- A logistic fit, by Newton's steps ----

export function fit(rows, columns, ridge = 1e-6) {
  const n = columns.length;
  let weights = Array(n).fill(0);
  let inverse = null;
  for (let step = 0; step < 30; step += 1) {
    const slope = weights.map((value) => -ridge * value);
    const curve = Array.from({ length: n }, (_, at) => Array.from({ length: n }, (__, to) => (at === to ? ridge : 0)));
    for (const row of rows) {
      const x = columns.map((column) => column(row));
      const p = 1 / (1 + Math.exp(-x.reduce((sum, value, at) => sum + value * weights[at], 0)));
      for (let at = 0; at < n; at += 1) {
        slope[at] += (row.y - p) * x[at];
        for (let to = 0; to < n; to += 1) curve[at][to] += p * (1 - p) * x[at] * x[to];
      }
    }
    const wide = curve.map((one, at) => [...one, ...Array.from({ length: n }, (_, to) => (at === to ? 1 : 0))]);
    for (let at = 0; at < n; at += 1) {
      const by = wide[at][at] || 1e-12;
      wide[at] = wide[at].map((value) => value / by);
      for (let to = 0; to < n; to += 1) {
        if (to === at) continue;
        const take = wide[to][at];
        wide[to] = wide[to].map((value, k) => value - take * wide[at][k]);
      }
    }
    inverse = wide.map((one) => one.slice(n));
    weights = weights.map((value, at) => value + inverse[at].reduce((sum, one, to) => sum + one * slope[to], 0));
  }
  return weights.map((value, at) => ({ value, error: Math.sqrt(Math.max(0, inverse[at][at])) }));
}

// ---- The census ----

// The rules' periods, by the first minute of each version in the game: the
// ratio is reckoned as the Najeźdźca sets out, the fight fought as the
// exploration ends.
const AT = Object.fromEntries(Object.entries({ even: '2026-12-25T17:37:30Z', one: '2026-12-26T17:43:20Z', back: '2026-12-26T18:49:05Z', grown: '2026-12-27T09:10:00Z', mended: '2026-12-27T10:55:00Z' }).map(([name, at]) => [name, Date.parse(at)]));
const PERIODS = ['do 0.8.79', '0.8.80–0.8.90', '0.8.88', '0.8.91 (albo wysłane przed 0.8.92)', 'od 0.8.92'];
const periodOf = ({ created, settled }) => (created < AT.even ? 0 : created >= AT.mended ? 4 : settled >= AT.grown ? 3 : settled >= AT.one && settled < AT.back ? 2 : 1);
const PENALTIES = [['bez kary', 0, 0.005], ['do 25%', 0.005, 0.255], ['26–50%', 0.255, 0.505], ['51–75%', 0.505, 0.755], ['76–90%', 0.755, 1]];
const LEVELS = [['25–99', 0, 99], ['100–199', 100, 199], ['od 200', 200, 9999]];

async function read(select) {
  const rows = [];
  // Without the echoes, whose rows are made as their fights are settled.
  for (let last = 0; ; ) {
    const some = await select(
      `SELECT i.id, i.target_id AS target, i.invader_id AS invader, i.created_at AS created, i.settled_at AS settled, i.revenge, i.ratio, i.winner, i.fight,
         json_extract(i.invader, '$.level') AS level, json_extract(i.invader, '$.fighter.character.classId') AS cls, json_extract(i.invader, '$.fighter.character.evolution') AS form
       FROM invasions i WHERE i.winner IN ('target', 'invader') AND i.settled_at > i.created_at AND i.fight IS NOT NULL AND i.id > ? ORDER BY i.id LIMIT 50`,
      [last],
    );
    for (const one of some) {
      const fight = await unpack(one.fight);
      const [first, ...mates] = fight.allies;
      const parts = partsOf(fight);
      const period = periodOf(one);
      const known = period > 0;
      rows.push({
        winner: one.winner,
        period,
        ratio: known ? one.ratio : null,
        penalty: known ? invaderPenalty(one.ratio, content) : null,
        chance: known ? invasionChance(one.ratio, content) : null,
        // (A Najeźdźca gone from the game counts as one and the same.)
        invader: { id: one.invader ?? 0, cls: one.cls, form: one.form ?? null, level: one.level },
        target: { id: one.target, cls: first.classId, form: first.evolution ?? null, level: first.level },
        size: fight.allies.length,
        calling: mates.filter((mate) => SUMMONERS.has(mate.companion ? mate.companionForm : mate.evolution)).length,
        echoes: mates.filter((mate) => !mate.companion).length,
        foe: parts.get('e0'),
        first: parts.get(first.id),
        // The HP its potions gave the explorer in this fight, in its maximum.
        ...Object.fromEntries(['heal', 'revive'].map((effect) => [effect, (fight.events ?? []).filter((event) => event.kind === 'potion' && event.effect === effect && event.target === first.id).reduce((sum, event) => sum + event.amount, 0) / first.maxHp])),
      });
    }
    if (some.length < 50) return rows;
    last = some.at(-1).id;
  }
}

async function census() {
  const select = await openDatabase();
  const every = await read(select);
  const now = every.filter((row) => row.period > 0);
  const latest = every.filter((row) => row.period === 4);
  console.log(`== Najazdy rozstrzygnięte, z zapisaną walką: ${every.length} (stan na ${new Date(Date.now() + 3600000).toISOString().slice(0, 16).replace('T', ' ')})`);
  for (const [index, name] of PERIODS.entries()) console.log(`  ${name}: Najeźdźca wygrywa ${told(every.filter((row) => row.period === index), 'invader')}`);

  console.log('== Ile wygrywa Najeźdźca, według tego, ile razy jest silniejszy od obrony (od 0.8.80)');
  for (const [name, from, to] of [['poniżej 0,8', 0, 0.8], ['0,8–0,94, bez kary', 0.8, 0.945], ['0,94–1,25', 0.945, 1.25], ['1,25–2', 1.25, 2], ['2–4', 2, 4], ['od 4', 4, 99]]) {
    console.log(`  ${name}: ${told(now.filter((row) => row.ratio >= from && row.ratio < to), 'invader')}; od 0.8.92: ${told(latest.filter((row) => row.ratio >= from && row.ratio < to), 'invader')}`);
  }
  for (const [title, rows] of [['od 0.8.80', now], ['od 0.8.91', now.filter((row) => row.period > 2)], ['od 0.8.92', latest]]) {
    console.log(`== Ile wygrywa Najeźdźca, według poziomu i liczby broniących się, ${title}`);
    for (const [name, from, to] of LEVELS) {
      const some = rows.filter((row) => row.target.level >= from && row.target.level <= to);
      console.log(`  obrońca na poziomie ${name}: ${told(some, 'invader')}; sam: ${told(some.filter((row) => row.size === 1), 'invader')}; dwoje: ${told(some.filter((row) => row.size === 2), 'invader')}; troje i więcej: ${told(some.filter((row) => row.size > 2), 'invader')}`);
    }
  }

  for (const [title, rows] of [['od 0.8.80', now], ['0.8.80–0.8.90', now.filter((row) => row.period === 1)], ['od 0.8.91', now.filter((row) => row.period > 2)], ['od 0.8.92', latest]]) {
    console.log(`== Formy z przywołańcami i bez, ${title}`);
    for (const kind of KINDS) {
      console.log(`  ${kind}: jako Najeźdźca wygrywa ${told(rows.filter((row) => kindOf(row.invader) === kind), 'invader')}`);
      console.log(`  ${' '.repeat(kind.length)}  jako obrońca wygrywa ${told(rows.filter((row) => kindOf(row.target) === kind), 'target')}`);
    }
    for (const stage of [1, 2, 3, 4, 5]) {
      const line = (side) => KINDS.slice(0, 2).map((kind) => `${kind} ${told(rows.filter((row) => stageOf(row[side].form) === stage && kindOf(row[side]) === kind), side)}`).join('; ');
      const some = rows.filter((row) => stageOf(row.invader.form) === stage || stageOf(row.target.form) === stage);
      if (some.length >= LEAST) console.log(`  ${stage}. ewolucja: Najeźdźca: ${line('invader')} | obrońca: ${line('target')}`);
    }
    // Both sides at once.
    console.log(`  Najeźdźca × obrońca (wygrane Najeźdźcy): ${KINDS.flatMap((one) => KINDS.map((two) => [`${one} na ${two}`, rows.filter((row) => kindOf(row.invader) === one && kindOf(row.target) === two)])).filter(([, some]) => some.length >= LEAST).map(([name, some]) => `${name} ${told(some, 'invader')}`).join('; ')}`);
  }

  console.log('== Forma po formie, od 0.8.80 (co najmniej 5 walk i 3 postaci; w nawiasie po gwiazdce: od 0.8.91)');
  for (const side of ['invader', 'target']) {
    const names = [...new Set(now.map((row) => `${row[side].cls}|${row[side].form ?? ''}`))];
    const lines = names
      .map((key) => {
        const own = now.filter((row) => `${row[side].cls}|${row[side].form ?? ''}` === key);
        return { own, found: share(own, side), after: share(own.filter((row) => row.period > 2), side) };
      })
      .filter(({ found }) => found)
      .sort((a, b) => b.found.p - b.found.chance - (a.found.p - a.found.chance));
    console.log(`  ${side === 'invader' ? 'jako Najeźdźca' : 'jako obrońca'}:`);
    for (const { own, found, after } of lines) {
      const penalty = side === 'invader' ? `, kara średnio ${pct(mean(own.map((row) => row.penalty)))}` : `, broni się średnio ${mean(own.map((row) => row.size)).toFixed(1)}`;
      console.log(`    ${SUMMONERS.has(own[0][side].form) ? '●' : ' '} ${nameOf(own[0][side])}: ${told(own, side)}, ${found.p >= found.chance ? '+' : ''}${(100 * (found.p - found.chance)).toFixed(0)} pkt${penalty}${after ? ` (* ${pct(after.p)} z ${after.n})` : ''}`);
    }
  }

  console.log('== Kara Najeźdźcy i przywołańce Najeźdźcy (wygrane Najeźdźcy, od 0.8.80)');
  for (const [name, from, to] of PENALTIES) {
    const some = now.filter((row) => row.penalty >= from && row.penalty < to);
    console.log(`  ${name}: ${KINDS.map((kind) => `${kind} ${told(some.filter((row) => kindOf(row.invader) === kind), 'invader')}`).join('; ')}; przywołańce z many ${told(some.filter((row) => OF_MANA.has(row.invader.form)), 'invader')}`);
  }
  console.log('== Przywołańce wśród towarzyszy i ech obrońcy (wygrane obrony, od 0.8.80)');
  for (const size of [2, 3]) {
    const some = now.filter((row) => (size === 3 ? row.size > 2 : row.size === size));
    console.log(`  broni się ${size === 3 ? 'troje i więcej' : 'dwoje'}: ${[0, 1, 2].map((count) => `${count === 0 ? 'nikt z nich nie przywołuje' : count === 1 ? 'jeden przywołuje' : 'dwoje przywołuje'} ${told(some.filter((row) => Math.min(2, row.calling) === count), 'target')}`).join('; ')}`);
  }

  console.log('== Mikstury obrońcy w ostatniej walce (siła obrony ich nie liczy, a Najeźdźca ich nie ma; od 0.8.80)');
  for (const [name, from, to] of [['25–59', 0, 59], ['60–99', 60, 99], ...LEVELS.slice(1)]) {
    const some = now.filter((row) => row.target.level >= from && row.target.level <= to);
    if (!share(some, 'target')) {
      console.log(`  obrońca na poziomie ${name}: za mało`);
      continue;
    }
    const drank = some.filter((row) => row.heal > 0 || row.revive > 0);
    const part = (key) => {
      const own = some.filter((row) => row[key] > 0);
      return own.length < LEAST ? 'prawie nigdy' : `w ${pct(own.length / some.length)} walk, po ${pct(mean(own.map((row) => row[key])))} maks. HP`;
    };
    console.log(`  obrońca na poziomie ${name}: leczenie ${part('heal')}; podniesienie ${part('revive')}; razem na walkę ${pct(mean(some.map((row) => row.heal + row.revive)))} maks. HP; obrona, gdy wypił: ${told(drank, 'target')}, gdy nie: ${told(some.filter((row) => !drank.includes(row)), 'target')}`);
  }

  // What the summons took and dealt, sums over the fights of a kind.
  console.log('== Co robią przywołańce (z zapisanych walk, od 0.8.80; ciosy, które poszły w przywołańce, z wszystkich wymierzonych w tę postać; obrażenia zadane przez przywołańce z wszystkich jej obrażeń)');
  const sum = (list, key) => list.reduce((total, one) => total + one[key], 0);
  const part = (rows, side, of) => {
    if (!share(rows, side)) return null;
    const list = rows.map(of);
    const [blows, taken, summons, own] = ['blows', 'taken', 'summons', 'own'].map((key) => sum(list, key));
    return `w przywołańce ${pct(blows / Math.max(1, blows + taken))} ciosów, od nich ${pct(summons / Math.max(1, summons + own))} obrażeń, przywołań na walkę ${(sum(list, 'called') / list.length).toFixed(1)}, HP jednego ${pct(mean(list.filter((one) => one.called > 0).map((one) => one.calledHp / one.called / one.unit.maxHp)))} maks. HP postaci`;
  };
  for (const form of [...SUMMONERS]) {
    const attack = now.filter((row) => row.invader.form === form);
    const defence = now.filter((row) => row.target.form === form);
    const lines = [['Najeźdźca', part(attack, 'invader', (row) => row.foe), attack.length], ['obrońca', part(defence, 'target', (row) => row.first), defence.length]].filter(([, text]) => text);
    if (lines.length > 0) console.log(`  ${nameOf({ form })}: ${lines.map(([name, text, n]) => `${name} (${n}): ${text}`).join(' | ')}`);
  }
  for (const [name, from, to] of PENALTIES) {
    const some = now.filter((row) => row.penalty >= from && row.penalty < to);
    const [mana, other] = [some.filter((row) => OF_MANA.has(row.invader.form)), some.filter((row) => SUMMONERS.has(row.invader.form) && !OF_MANA.has(row.invader.form))];
    console.log(`  Najeźdźca, kara ${name}: przywołańce z many: ${part(mana, 'invader', (row) => row.foe) ?? 'za mało'} | z HP: ${part(other, 'invader', (row) => row.foe) ?? 'za mało'}`);
  }

  // What the Najeźdźca's win hangs on, all of it at once.
  const { even } = content.invasions.strength;
  const { edge } = content.invasions.penalty;
  const columns = [
    ['stała', () => 1],
    ['siła po karze (ln)', (row) => Math.log(Math.min(row.ratio, edge) / even)],
    ['Najeźdźca z przywołańcami', (row) => Number(kindOf(row.invader) === KINDS[0])],
    ['Najeźdźca bez ewolucji', (row) => Number(kindOf(row.invader) === KINDS[2])],
    ['obrońca z przywołańcami', (row) => Number(kindOf(row.target) === KINDS[0])],
    ['obrońca bez ewolucji', (row) => Number(kindOf(row.target) === KINDS[2])],
    ['towarzysz z przywołańcami (za każdego)', (row) => row.calling],
    ['broni się dwoje', (row) => Number(row.size === 2)],
    ['broni się troje', (row) => Number(row.size > 2)],
    ['obrońca od 200. poziomu', (row) => Number(row.target.level >= 200)],
    ['kara Najeźdźcy (od 0 do 1)', (row) => row.penalty],
    ['kara × przywołańce z many', (row) => (OF_MANA.has(row.invader.form) ? row.penalty : 0)],
  ];
  console.log(`== Od czego zależy wygrana Najeźdźcy, wszystko naraz (logity z błędem; 0,4 to około 10 punktów procentowych; ${now.length} walk od 0.8.80)`);
  if (now.length >= 100) {
    const weights = fit(now.map((row) => ({ ...row, y: Number(row.winner === 'invader') })), columns.map(([, of]) => of), 0.02);
    for (const [index, [name]] of columns.entries()) console.log(`  ${name}: ${weights[index].value.toFixed(2)} ± ${weights[index].error.toFixed(2)}`);
  }

  // Whether many never win.
  console.log('== Ilu Najeźdźców w ogóle wygrywa (od 0.8.80)');
  const by = new Map();
  for (const row of now) by.set(row.invader.id, [...(by.get(row.invader.id) ?? []), row]);
  by.delete(0);
  for (const [name, kinds] of [['wszyscy', KINDS], ...KINDS.map((kind) => [kind, [kind]])]) {
    const all = [...by.values()].filter((rows) => kinds.includes(kindOf(rows.at(-1).invader)));
    const many = all.filter((rows) => rows.length >= 3).map((rows) => rows.filter((row) => row.winner === 'invader').length / rows.length);
    if (many.length < LEAST) {
      console.log(`  ${name}: za mało`);
      continue;
    }
    const count = (test) => {
      const n = many.filter(test).length;
      return n > 0 && n < PEOPLE ? `<${PEOPLE}` : `${n}`;
    };
    console.log(`  ${name}: ${all.length} postaci, z co najmniej trzema Najazdami ${many.length}; z nich ani razu nie wygrało ${count((one) => one === 0)}, najwyżej co trzeci raz ${count((one) => one > 0 && one <= 1 / 3)}, do dwóch na trzy ${count((one) => one > 1 / 3 && one <= 2 / 3)}, częściej ${count((one) => one > 2 / 3 && one < 1)}, zawsze ${count((one) => one === 1)}`);
  }

  // The duels and the battles of the Arena since the rules of 0.8.91: a
  // summoner against another evolved form as if both were of one level (the
  // rivals are drawn by their rating, so the plain shares lean to a half).
  for (const [name, table] of [['Arena', 'arena_fights'], ['Arena drużynowa', 'team_arena_fights']]) {
    const fights = (
      await select(
        `SELECT f.attacker_id, f.defender_id, f.result, a.class_id AS a_class, a.evolution AS a_form, a.level AS a_level, d.class_id AS d_class, d.evolution AS d_form, d.level AS d_level
         FROM ${table} f JOIN characters a ON a.id = f.attacker_id JOIN characters d ON d.id = f.defender_id WHERE f.created_at >= ?`,
        [AT.grown],
      )
    ).map((row) => ({ y: { win: 1, draw: 0.5, loss: 0 }[row.result], attacker: { id: row.attacker_id, cls: row.a_class, form: row.a_form ?? null, level: row.a_level }, defender: { id: row.defender_id, cls: row.d_class, form: row.d_form ?? null, level: row.d_level } }));
    console.log(`== ${name}, prawdziwe walki od 0.8.91: ${fights.length}`);
    const both = fights.flatMap((row) => [{ me: row.attacker, rival: row.defender, won: { me: row.y }, chance: null }, { me: row.defender, rival: row.attacker, won: { me: 1 - row.y }, chance: null }]);
    for (const kind of KINDS) console.log(`  ${kind}: ${told(both.filter((row) => kindOf(row.me) === kind), 'me')}; z rywalem o poziom najwyżej o 10% inny: ${told(both.filter((row) => kindOf(row.me) === kind && Math.abs(Math.log(row.me.level / row.rival.level)) <= Math.log(1.1)), 'me')}`);
    if (fights.length < 100) continue;
    const edge = (kind) => (row) => Number(kindOf(row.attacker) === kind) - Number(kindOf(row.defender) === kind);
    const weights = fit(fights, [() => 1, (row) => Math.log(row.attacker.level / row.defender.level), edge(KINDS[0]), edge(KINDS[2])], 0.02);
    const even = (index) => `${pct(1 / (1 + Math.exp(-weights[index].value)))} (od ${pct(1 / (1 + Math.exp(-weights[index].value + weights[index].error)))} do ${pct(1 / (1 + Math.exp(-weights[index].value - weights[index].error)))})`;
    console.log(`  przy równym poziomie z formą bez przywołańców wygrywa: forma z przywołańcami ${even(2)}, postać bez ewolucji ${even(3)}`);
  }
}

if (process.argv[1]?.endsWith('summoners-census.mjs')) await census();
