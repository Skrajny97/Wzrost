// What the kinds of the Brama's bosses do to every form and to the guilds
// (the author, 23.12.2026: „Zrób zatem tak żeby połowa bossów nie była
// duchami i demonami” and „trzeba robić szeroko i patrzeć z różnych
// perspektyw”), on the live game's characters, before the change and after:
//   - the forms: some characters of each stage as every form of it in its own
//     gear, one attack on each creature that may be a boss, against the mean
//     of the stage's forms on the same creature; over a year of weeks, and in
//     the worst and the best week in twenty;
//   - the guilds: each real member's own attack on each creature, the bar the
//     game would take from them, and how many of them have to attack for it
//     to fall.
// tools/boss-weeks.json has the creatures, each in one of its places, and
// twelve guilds' years of bosses by the rule before the change and after it.
// Only reads. The repository and its logs are public: only forms, counts and
// middles over at least 3 characters or 3 guilds. An error says only where.
// FAKE=1: model players in place of the live ones, to try the code.
// Run by .github/workflows/boss-kinds.yml.

import { readFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';

import * as engine from '../src/engine/index.js';
import { evolvedSkills } from './evolution-sim.mjs';
import { givenPoints } from './given-points.mjs';
import { loadData } from './validate-data.mjs';

const content = engine.buildContent(loadData());
const { creatures, before, after } = JSON.parse(readFileSync(new URL('boss-weeks.json', import.meta.url), 'utf8'));
const FAKE = process.env.FAKE === '1';
const SAMPLE = 12;
const LEAST = 3;
const DAY = 24 * 3600000;

function stop(error) {
  const places = String(error?.stack ?? '').match(/(?:tools|src)\/[\w./-]+\.m?js:\d+/g) ?? [];
  console.log(`stopped: ${error?.name ?? 'error'} at ${places.slice(0, 5).join(', ') || 'an unknown place'}`);
  process.exit(1);
}
process.on('uncaughtException', stop);
process.on('unhandledRejection', stop);

const attack = ({ character, equipped }, at, seed) => {
  const [monsterId, areaId] = creatures[at];
  return engine.guildBeastFight({ character, equipped, name: 'x', beast: { monsterId, areaId, level: character.level, hp: 1e12, maxHp: 1e12 }, seed: `${seed}:${at}` }, content).damage / engine.gateTypical(character.level, content);
};
const stageOf = (id) => {
  let stage = 0;
  for (let form = id ? content.evolutionsById[id] : null; form; form = form.from ? content.evolutionsById[form.from] : null) stage += 1;
  return stage;
};
// The statistics by their part in a build, and a character as a form of any
// class with all it has (as tools/forms-after.mjs makes them).
const orderOf = (key) => {
  const auto = engine.autoPointsOf(key, content);
  const taken = Object.keys(auto).filter((stat) => stat !== 'vitality').sort((a, b) => auto[b] - auto[a] || content.statIds.indexOf(a) - content.statIds.indexOf(b));
  return [...taken, ...content.statIds.filter((stat) => stat !== 'vitality' && !taken.includes(stat))];
};
function asForm({ character: own, equipped }, formId, classLevel) {
  const form = content.evolutionsById[formId];
  const key = engine.gearKey(form.classId, form.id, content);
  const [from, to] = [orderOf(engine.gearKey(own.classId, own.evolution, content)), orderOf(key)];
  const stat = Object.fromEntries(from.map((id, index) => [id, to[index]]));
  const character = { ...own, classId: form.classId, evolution: form.id, classLevel, position: content.classesById[form.classId].position, skills: evolvedSkills(form, classLevel, content), points: {} };
  character.points = engine.autoDistribute(character, content);
  return {
    character,
    equipped: equipped.map((item) => {
      const made = engine.regearItem(item, key, content) ?? item;
      return { ...made, affixes: (made.affixes ?? []).map((affix) => (stat[affix.stat] ? { ...affix, stat: stat[affix.stat] } : affix)) };
    }),
  };
}

if (!isMainThread) {
  parentPort.on('message', (job) => {
    if (!job) return process.exit(0);
    try {
      const one = job.form ? asForm(job.fighter, job.form, job.classLevel) : job.fighter;
      parentPort.postMessage({ key: job.key, out: creatures.map((_, at) => attack(one, at, job.seed)) });
    } catch (error) {
      parentPort.postMessage({ key: job.key, failed: (String(error?.stack ?? '').match(/(?:tools|src)\/[\w./-]+\.m?js:\d+/g) ?? []).slice(0, 4).join(', ') });
    }
  });
} else await main();

async function run(jobs) {
  const out = [];
  let failed = null;
  let next = 0;
  await Promise.all(Array.from({ length: Math.max(1, Math.min(Number(process.env.THREADS ?? availableParallelism()), jobs.length)) }, () => new Promise((done, broken) => {
    const worker = new Worker(fileURLToPath(import.meta.url));
    const give = () => worker.postMessage(next < jobs.length ? { ...jobs[next], key: next++ } : null);
    worker.on('message', ({ key, out: result, failed: places }) => {
      if (places !== undefined) failed ??= places;
      else out[key] = result;
      give();
    });
    worker.on('error', broken);
    worker.on('exit', done);
    give();
  })));
  if (failed !== null) console.log(`  (błąd w: ${failed})`);
  return out;
}

async function main() {
  const mean = (values) => values.reduce((sum, one) => sum + one, 0) / values.length;
  const quantile = (values, share) => [...values].sort((a, b) => a - b)[Math.floor((values.length - 1) * share)];
  const pct = (value) => `${Math.round(100 * value)}%`;
  const parse = (text, fallback) => {
    try {
      return JSON.parse(String(text ?? '')) ?? fallback;
    } catch {
      return fallback;
    }
  };
  let people = [];
  if (FAKE) {
    const { playerOf } = await import('./difficulty-sim.mjs');
    let id = 0;
    for (const level of [60, 80, 110, 150, 210, 260, 300, 330, 390, 420]) for (const cls of content.classes) {
      const one = playerOf('realistic', cls.id, level, content, id % 5);
      people.push({ id: ++id, guild: 1 + (id % 5), character: one.character, equipped: one.equipped });
    }
  } else {
    const token = String(process.env.CLOUDFLARE_API_TOKEN ?? '').trim();
    const account = String(process.env.CLOUDFLARE_ACCOUNT_ID ?? '').trim();
    if (!token || !account) throw new Error('no access');
    const ask = async (address, init = {}) => {
      for (let attempt = 1; ; attempt++) {
        const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}${address}`, { ...init, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } });
        const answer = await response.json().catch(() => null);
        await new Promise((done) => setTimeout(done, response.status === 429 && attempt < 8 ? 15000 : 400));
        if (response.status === 200) return answer;
        if (response.status !== 429 || attempt >= 8) return null;
      }
    };
    const base = ((await ask('/d1/database?name=wzrost'))?.result ?? []).find((one) => one.name === 'wzrost')?.uuid;
    if (!base) throw new Error('no database');
    const select = async (place, sql, params = []) => {
      const answer = await ask(`/d1/database/${base}/query`, { method: 'POST', body: JSON.stringify({ sql, params }) });
      if (!answer) console.log(`  (bez odpowiedzi: ${place})`);
      return answer?.result?.[0]?.results ?? [];
    };
    const rows = await select(
      'postacie',
      `SELECT c.id, c.class_id, c.level, c.xp, c.class_level, c.class_xp, c.points, c.bonus_points, c.position, c.skills, c.evolution, c.professions, c.core, c.seen_at, m.guild_id
       FROM characters c LEFT JOIN guild_members m ON m.character_id = c.id WHERE (c.role = 'player' OR (c.role = 'aside' AND m.guild_id IS NOT NULL)) AND c.seen_at > ?`,
      [Date.now() - 14 * DAY],
    );
    const byId = new Map();
    for (const row of rows) {
      const stored = parse(row.core, {});
      const absorbed = (Array.isArray(stored.absorbed) ? stored.absorbed : []).filter((artifact) => engine.knownArtifact(artifact, content));
      byId.set(row.id, {
        id: row.id,
        guild: row.seen_at > Date.now() - 3 * DAY ? row.guild_id : null,
        character: {
          classId: row.class_id, level: row.level, xp: row.xp, classLevel: row.class_level, classXp: row.class_xp, points: givenPoints(parse(row.points, {})), bonusPoints: row.bonus_points ?? 0,
          position: row.position, skills: parse(row.skills, {}), evolution: content.evolutionsById[row.evolution] ? row.evolution : null, professions: parse(row.professions, {}),
          ...(absorbed.length > 0 && { core: { absorbed, gem: typeof stored.gem === 'string' ? stored.gem : null } }),
        },
        equipped: [],
      });
    }
    const ids = [...byId.keys()];
    for (let start = 0; start < ids.length; start += 50) {
      const batch = ids.slice(start, start + 50);
      for (const item of await select('rzeczy', `SELECT character_id AS c, slot, data FROM items WHERE slot IS NOT NULL AND character_id IN (${batch.map(() => '?').join(', ')})`, batch)) {
        const data = parse(item.data, null);
        if (data) byId.get(item.c)?.equipped.push({ id: `${start}`, equippedSlot: item.slot, ...data });
      }
    }
    people = [...byId.values()];
  }
  console.log(`=== Rodzaje bossów: ${people.length} postaci z ostatnich 14 dni, stan na ${new Date().toISOString().slice(0, 16)}Z ===`);
  const family = creatures.map(([id]) => content.monstersById[id].family);
  const share = (weeks, of) => pct(weeks.flat().filter((at) => of.includes(family[at])).length / weeks.flat().length);
  for (const [name, weeks] of [['przed', before], ['po', after]]) console.log(`  ${name}: duchy i demony ${share(weeks, ['spirit'])}, zwierzęta ${share(weeks, ['beast'])}, węże i wodne ${share(weeks, ['snake'])}, z kamienia ${share(weeks, ['stone'])}, owady i pająki ${share(weeks, ['insect', 'spider'])}, ptaki ${share(weeks, ['bird'])}`);

  // --- The forms ---
  const LIFTED = { 4: 350, 5: 450 };
  const spread = (list, count) => (list.length <= count ? list : Array.from({ length: count }, (_, at) => list[Math.floor(((at + 0.5) * list.length) / count)]));
  const over = {};
  for (let stage = 1; stage <= 5; stage++) {
    const forms = content.evolutions.filter((form) => stageOf(form.id) === stage).map((form) => form.id);
    const own = people.filter((one) => (stage > 3 ? stageOf(one.character.evolution) >= 3 : stageOf(one.character.evolution) === stage)).sort((a, b) => a.character.classLevel - b.character.classLevel);
    const some = spread(own, SAMPLE);
    if (some.length < LEAST) {
      console.log(`\n--- ${stage}. forma: za mało postaci`);
      continue;
    }
    const jobs = forms.flatMap((form) => some.map((fighter, index) => ({ form, index, fighter, classLevel: Math.max(LIFTED[stage] ?? 0, fighter.character.classLevel), seed: `forms:${index}` })));
    const out = await run(jobs);
    // Each form against the mean of the stage's forms on the same creature
    // and character; the middle over the characters.
    const relative = Object.fromEntries(forms.map((form) => [form, creatures.map((_, at) => {
      const each = some.map((_one, index) => {
        const all = jobs.flatMap((job, key) => (job.index === index && out[key] ? [[job.form, out[key][at]]] : []));
        return all.find(([id]) => id === form)[1] / mean(all.map(([, damage]) => damage));
      });
      return mean(each);
    })]));
    Object.assign(over, relative);
    console.log(`\n--- ${stage}. forma (${some.length} postaci, każda jako każda forma): ile razy średnia form przez rok, a w nawiasie w co dwudziestym najgorszym i najlepszym tygodniu; przed → po`);
    const line = (form, weeks) => {
      const each = weeks.map((week) => mean(week.map((at) => relative[form][at])));
      return { year: mean(each), text: `${mean(each).toFixed(2)} (${quantile(each, 0.05).toFixed(2)}–${quantile(each, 0.95).toFixed(2)})` };
    };
    const lines = forms.map((form) => ({ name: content.evolutionsById[form].name, was: line(form, before), is: line(form, after) })).sort((a, b) => b.is.year - a.is.year);
    for (const { name, was, is } of lines) console.log(`  ${name.padEnd(20)} ${was.text} → ${is.text}   ${is.year >= was.year ? '+' : ''}${Math.round(100 * (is.year / was.year - 1))}%`);
    const gap = (key) => (lines.reduce((most, one) => Math.max(most, one[key].year), 0) / lines.reduce((least, one) => Math.min(least, one[key].year), Infinity)).toFixed(1);
    const off = (key) => Math.sqrt(mean(lines.map((one) => (one[key].year - 1) ** 2))).toFixed(2);
    console.log(`  najsilniejsza do najsłabszej: ${gap('was')} → ${gap('is')}; przeciętne odchylenie od równości: ${off('was')} → ${off('is')}`);
  }

  // --- The guilds ---
  const guilds = [...Map.groupBy(people.filter((one) => one.guild), (one) => one.guild).values()].filter((list) => list.length >= 2);
  const crew = guilds.flat();
  const hits = await run(crew.map((fighter, index) => ({ fighter, seed: `guild:${index}` })));
  const strengths = new Map(crew.map((one, index) => [one, hits[index]]));
  const growth = engine.strikeHpGrowth(content);
  const { days, week: last } = content.guilds.gate;
  const monday = engine.questPeriod('weekly', Date.UTC(2026, 11, 30, 12), content).startsAt;
  console.log('\n--- Gildie: prawdziwi członkowie z ostatnich 3 dni, ich własny atak na każdego bossa');
  for (const [name, least, most] of [['2–9 członków', 2, 9], ['10 i więcej', 10, 99], ['wszystkie', 2, 99]]) {
    const some = guilds.filter((list) => list.length >= least && list.length <= most);
    if (some.length < LEAST) {
      console.log(`  ${name}: mniej niż 3 gildie`);
      continue;
    }
    const measured = (weeks) => some.map((list, number) => {
      const rng = engine.createRng(`guild:${number}`);
      const row = { bar: [], need: [], top: [], swollen: [], nemesis: [], falls: [] };
      const past = new Map(list.map((one) => [one, []]));
      for (const week of weeks.slice((number % 12) * 52, (number % 12) * 52 + 12)) {
        week.forEach((at, day) => {
          const strength = list.map((one) => strengths.get(one)[at]);
          const counted = strength.map((one, index) => engine.gateStrength(one, past.get(list[index]).slice(-3), content));
          const alone = strength.map((one) => engine.gateStrength(one, [], content));
          const sum = (values) => values.reduce((total, one) => total + one, 0);
          list.forEach((one, index) => past.get(one).push(strength[index]));
          const bar = (days[day] ?? last).attacks * growth * sum(counted);
          row.bar.push(sum(counted));
          row.swollen.push(sum(counted) / sum(alone));
          const blows = strength.map((one, index) => 2.9 * 1.25 * one * (engine.classOfDay(list[index].character.classId, monday + day * DAY + DAY / 2, content) ? content.guilds.classDay.power ** 1.1 : 1));
          row.top.push(Math.max(...strength) / sum(strength));
          for (let attempt = 0; attempt < 8; attempt++) {
            const order = blows.map((blow) => [rng.next(), blow]).sort((a, b) => a[0] - b[0]);
            let left = bar;
            let came = 0;
            for (const [, blow] of order) {
              if (left <= 0) break;
              left -= blow;
              came += 1;
            }
            const need = left > 0 ? 1.2 : came / list.length;
            (day < days.length ? row.need : row.nemesis).push(need);
            if (day < days.length) row.falls.push(need <= 0.75 + 1e-9 ? 1 : 0);
          }
        });
      }
      return row;
    });
    const [was, is] = [measured(before), measured(after)];
    const middle = (rows, value) => quantile(rows.map(value), 0.5);
    console.log(`  ${name} (${some.length} gildii), mediana gildii, przed → po:`);
    console.log(`    HP bossa: ×${middle(is.map((row, index) => mean(row.bar) / mean(was[index].bar)), (one) => one).toFixed(2)} (o tyle samo rosną ciosy)`);
    for (const [title, value, show] of [
      ['ilu policzonych musi uderzyć, boss dnia', (row) => mean(row.need), pct],
      ['… Nemezis', (row) => mean(row.nemesis), pct],
      ['boss dnia pada, gdy uderzy trzech na czterech', (row) => mean(row.falls), pct],
      ['część siły gildii, którą ma najsilniejszy członek', (row) => mean(row.top), pct],
      ['pasek dłuższy od pamięci o poprzednich bossach', (row) => mean(row.swollen) - 1, pct],
    ]) console.log(`    ${title}: ${show(middle(was, value))} → ${show(middle(is, value))}`);
  }
}
