// What a day brings the players of each level in wood, stone, ore and gold: from the Obóz's four
// buildings that produce, from clearing the four Portale that give the same, and from explorations;
// and how much more or less that is than with the numbers up to 2.01.2027, in the game and with other
// numbers of both (the author, 2.01.2027: „Budynki zasobotwórcze, wszystkie, generują chyba za mało
// zasobów, z kolei Portale dają ich za dużo”).
// The repository and its logs are public: medians of groups of at least five characters only, no
// name, no id. Run by .github/workflows/evening-census.yml, `what` "resources".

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
const quantile = (list, q) => (list.length ? [...list].sort((a, b) => a - b)[Math.round(q * (list.length - 1))] : 0);
const BANDS = [[3, 14], [15, 24], [25, 49], [50, 74], [75, 99], [100, 124], [125, 149], [150, 174], [175, 199], [200, 224], [225, 249], [250, 299], [300, 399], [400, 999]];
const LEAST = process.argv.includes('--file') ? 1 : 5;
const DAY = 86400000;
const KINDS = [
  { id: 'wood', name: 'drewno', building: 'sawmill', portal: 'wood' },
  { id: 'stone', name: 'kamień', building: 'quarry', portal: 'stone' },
  { id: 'iron-ore', name: 'ruda', building: 'mine', portal: 'ore' },
  { id: 'gold', name: 'złoto', building: 'midas-lake', portal: 'gold' },
];
// The numbers up to 2.01.2027 (`before` in tools/resources-table.json) and those to try: what each level of a
// building makes an hour, a number and so much more for each level of the character (`each`), for the Staw
// Midasa a list (`gold`, or the game's own) and a share of an hour's exploring for each of its levels
// (`goldShare`, at most `goldLevels` of them), and how much of the whole loot a Portal gives (`portal`).
const { default: { before: BEFORE, ...TRIALS } } = await import('./resources-table.json', { with: { type: 'json' } });
const buildings = Object.fromEntries(KINDS.map(({ id, building }) => [id, content.buildings.find((one) => one.id === building)]));
const portals = Object.fromEntries(KINDS.map(({ id, portal }) => [id, content.portals.portals.find((one) => one.id === portal)]));

// An hour of a building of `one`, and the loot of a sweep of its Portal: with the numbers of a trial, or the game's own.
const hourOf = (trial, id, level, one) => {
  if (level < 1) return 0;
  if (!trial) return engine.effectAt(buildings[id].effect, level, one.level, content);
  if (id !== 'gold') return level * (trial.each[id][0] + trial.each[id][1] * one.level);
  return (trial.gold ?? buildings.gold.effect.levels)[level - 1] + Math.min(level, trial.goldLevels) * trial.goldShare * engine.exploringGold(one.level, content);
};
const lootOf = (trial, id, best, one) => (best > 0 ? engine.portalAmount(trial ? { ...portals[id], share: trial.portal[id] } : portals[id], best, false, content, one.class_level) : 0);
const query = await openDatabase();
const now = Date.now();
const polish = (at) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw' }).format(new Date(at));
const days = [polish(now), polish(now - DAY)];
const parse = (text) => { try { return JSON.parse(text ?? '{}') ?? {}; } catch { return {}; } };
const people = (await query(`SELECT id, level, class_level, gold, resources, portals, collector_at FROM characters WHERE role = 'player' AND level >= 3 AND seen_at >= ${now - 3 * DAY}`)).map((row) => ({ ...row, resources: parse(row.resources), portals: parse(row.portals) }));
const byId = new Map(people.map((one) => [one.id, one]));
for (const row of await query(`SELECT character_id, building_id, level, ends_at FROM buildings WHERE building_id IN (${KINDS.map(({ building }) => `'${building}'`).join(', ')})`)) {
  const one = byId.get(row.character_id);
  if (one) (one.camp ??= {})[row.building_id] = row.ends_at <= now ? row.level : row.level - 1;
}
for (const row of await query(`SELECT character_id, SUM(json_extract(summary, '$.resources.wood')) AS wood, SUM(json_extract(summary, '$.resources.stone')) AS stone, SUM(json_extract(summary, '$.resources."iron-ore"')) AS ore, SUM(json_extract(summary, '$.gold')) AS gold FROM reports WHERE kind = 'hunt' AND created_at >= ${now - DAY} GROUP BY character_id`)) {
  const one = byId.get(row.character_id);
  if (one) one.hunts = { wood: row.wood ?? 0, stone: row.stone ?? 0, 'iron-ore': row.ore ?? 0, gold: row.gold ?? 0 };
}
// Three visits a day empty the store of who has no Zbieracz Systemu, so a small one stands full a while.
const hoursOf = (one, level, building) => (one.collector_at ? 24 : Math.min(24, 3 * building.effect.storageHours * level));
for (const one of people) {
  one.day = Object.fromEntries(KINDS.map(({ id, building, portal }) => {
    const level = one.camp?.[building] ?? 0;
    const best = one.portals.best?.[portal] ?? 0;
    const swept = days.includes(one.portals.day) ? (one.portals.swept?.[portal] ?? 0) : 0;
    const hours = level > 0 ? hoursOf(one, level, buildings[id]) : 0;
    return [id, { level, best, swept, hours, made: hourOf(null, id, level, one) * hours, swept_loot: swept * lootOf(null, id, best, one), hunts: one.hunts?.[id] ?? 0 }];
  }));
}
console.log(`== Surowce na dobę: ${people.length} postaci w grze w ostatnich 3 dniach, Zbieracza ma ${people.filter((one) => one.collector_at).length} ==`);
const round = (value) => Math.round(value);
for (const [from, to] of BANDS) {
  const own = people.filter((one) => one.level >= from && one.level <= to);
  if (own.length < LEAST) continue;
  const middle = (pick, q = 0.5) => round(quantile(own.map(pick), q));
  console.log(`-- poziom ${from}–${to}: ${own.length} postaci; czyści Portale ${round((100 * own.filter((one) => KINDS.some(({ id }) => one.day[id].swept > 0)).length) / own.length)}%, Zbieracz ${round((100 * own.filter((one) => one.collector_at).length) / own.length)}%`);
  for (const { id, name } of KINDS) {
    const stock = id === 'gold' ? middle((one) => one.gold) : middle((one) => one.resources[id] ?? 0);
    console.log(`   ${name}: budynek ćwierć/środek/trzy czwarte ${middle((one) => one.day[id].level, 0.25)}/${middle((one) => one.day[id].level)}/${middle((one) => one.day[id].level, 0.75)}, daje ${middle((one) => one.day[id].made)}; Portal stopień ${middle((one) => one.day[id].best)}, czyszczeń średnio ${(own.reduce((sum, one) => sum + one.day[id].swept, 0) / own.length).toFixed(1)}, daje ${middle((one) => one.day[id].swept_loot)}; wyprawy ${middle((one) => one.day[id].hunts)}; w zapasie ${stock}`);
  }
  for (const [label, trial] of [['według danych gry', null], ...Object.entries(TRIALS).map(([name, one]) => [`po zmianie ${name}`, one])]) {
    const told = KINDS.map(({ id, name }) => {
      const change = own.map((one) => {
        const { level, best, swept, hours, hunts } = one.day[id];
        const [made, loot] = [hourOf(trial, id, level, one) * hours, swept * lootOf(trial, id, best, one)];
        const was = hourOf(BEFORE, id, level, one) * hours + swept * lootOf(BEFORE, id, best, one);
        return { more: made + loot - was, total: was + hunts, made, loot };
      });
      const worse = change.filter(({ more }) => more < 0).length;
      return `${name} budynek ${round(quantile(change.map((one) => one.made), 0.5))}, Portal ${round(quantile(change.map((one) => one.loot), 0.5))}, razem środek ${round(quantile(change.map(({ more }) => more), 0.5))} (${round(100 * quantile(change.filter(({ total }) => total > 0).map(({ more, total }) => more / total), 0.5))}%), najgorsza dziesiąta ${round(quantile(change.map(({ more }) => more), 0.1))}, traci ${round((100 * worse) / own.length)}%`;
    });
    console.log(`   ${label}: ${told.join('; ')}`);
  }
}
