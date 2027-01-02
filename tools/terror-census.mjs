// How long the Postrachy Krainy live, by the bands of levels (the author with a
// player's message, 30.12.2026: „Na niektórych levelach Postrach Krainy
// niezbalansowany kompletnie”): for this period's boss and the last one's the
// players counted when it came, those who struck it, their attacks, how much one
// attack takes beside what the boss's HP counts for it (`damage` of
// data/world-bosses.json) and when it fell. The repository and its logs are public:
// bands and levels with at least 3 characters only, no name, no id. Run by
// .github/workflows/evening-census.yml, `what` "terror".

const HOUR = 3600000;
const DAY = 24 * HOUR;
const LEAST = 3;
const option = (name, fallback) => (process.argv.includes(`--${name}`) ? process.argv[process.argv.indexOf(`--${name}`) + 1] : fallback);

function stop(error) {
  const places = String(error?.stack ?? '').match(/(?:tools|src)\/[\w./-]+\.m?js:\d+/g) ?? [];
  console.log(`stopped: ${error?.name ?? 'error'} at ${places.slice(0, 5).join(', ') || 'an unknown place'}`);
  process.exit(1);
}
process.on('uncaughtException', stop);
process.on('unhandledRejection', stop);


async function openDatabase() {
  const file = option('file', null);
  if (file) {
    const { DatabaseSync } = await import('node:sqlite');
    const local = new DatabaseSync(file, { readOnly: true });
    return async (sql, params) => local.prepare(sql).all(...params);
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
  return async (sql, params) => (await ask(`/d1/database/${base}/query`, { method: 'POST', body: JSON.stringify({ sql, params }) }))?.result?.[0]?.results ?? [];
}

const query = await openDatabase();
const select = async (sql, params = []) => {
  if (!/^\s*SELECT\b/i.test(sql) || sql.includes(';')) throw new Error('only SELECT');
  return query(sql, params);
};

const now = Number(option('now', Date.now()));
const { readFileSync } = await import('node:fs');
const rules = JSON.parse(readFileSync(new URL('../data/world-bosses.json', import.meta.url), 'utf8'));
const lands = JSON.parse(readFileSync(new URL('../data/regions.json', import.meta.url), 'utf8'));
const land = Object.fromEntries((Array.isArray(lands) ? lands : lands.regions).map((one) => [one.id, one]));
const told = (level) => {
  const points = rules.damage;
  if (level <= points[0][0]) return points[0][1];
  const next = points.findIndex(([at]) => at >= level);
  if (next < 0) return (points.at(-1)[1] * level) / points.at(-1)[0];
  const [[a, x], [b, y]] = [points[next - 1], points[next]];
  return x + ((y - x) * (level - a)) / (b - a);
};
const hours = (ms) => (ms < HOUR ? `${Math.round(ms / 60000)} min` : `${(ms / HOUR).toFixed(1)} h`);
const at = (list, part) => [...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(part * list.length))];
const bosses = await select('SELECT id, week, region, players, level, max_hp, hp, created_at, fallen_at FROM world_bosses');
const struck = await select(
  `SELECT f.boss_id AS boss, f.damage AS damage, f.hits AS hits, f.created_at AS at, MAX(c.level, c.class_level) AS level
   FROM world_boss_fighters f JOIN characters c ON c.id = f.character_id WHERE f.hits > 0`,
);
for (const week of [...new Set(bosses.map((one) => one.week))].sort()) {
  const start = Math.min(...bosses.filter((one) => one.week === week).map((one) => one.created_at));
  console.log(`== boss od ${week}`);
  for (const boss of bosses.filter((one) => one.week === week).sort((a, b) => land[a.region].minLevel - land[b.region].minLevel)) {
    const { minLevel, maxLevel } = land[boss.region];
    const own = struck.filter((one) => one.boss === boss.id);
    if (own.length < LEAST || boss.players < LEAST) { console.log(`${minLevel}-${maxLevel}: graczy mniej niż ${LEAST}`); continue; }
    const hits = own.reduce((sum, one) => sum + one.hits, 0);
    const damage = own.reduce((sum, one) => sum + one.damage, 0);
    const counted = own.reduce((sum, one) => sum + told(Math.min(maxLevel, Math.max(minLevel, one.level))) * one.hits, 0);
    const ranks = own.map((one) => one.damage / one.hits / told(Math.min(maxLevel, Math.max(minLevel, one.level))));
    const best = [...own].sort((a, b) => b.damage - a.damage).slice(0, 3).reduce((sum, one) => sum + one.damage, 0);
    console.log(
      `${minLevel}-${maxLevel}: graczy ${boss.players}, biło ${own.length}, ataków ${hits}; atak średnio ${(damage / counted).toFixed(2)}× liczonego (mediana ${at(ranks, 0.5).toFixed(2)}, najsilniejsza ćwiartka od ${at(ranks, 0.75).toFixed(2)}); trzej najlepsi zabrali ${Math.round((100 * best) / Math.max(1, boss.max_hp))}% HP; HP na prawdziwe średnie ataki ${(boss.max_hp / (damage / hits)).toFixed(0)}; ${boss.fallen_at ? `padł po ${hours(boss.fallen_at - start)}` : `żyje, zostało ${Math.round((100 * boss.hp) / boss.max_hp)}% po ${hours(now - start)}`}`,
    );
  }
}
// What one attack really takes, by levels: what the table of the HP would have to say.
console.log('== prawdziwy atak przy poziomach (co najmniej 3 postacie), oba bossy razem');
const steps = [];
for (let from = 15; from <= 500; from += 12) {
  const own = struck.filter((one) => one.level >= from && one.level < from + 12 && one.hits > 0);
  if (own.length < LEAST) continue;
  const each = own.map((one) => one.damage / one.hits);
  const mean = each.reduce((sum, one) => sum + one, 0) / each.length;
  const middle = own.reduce((sum, one) => sum + one.level, 0) / own.length;
  steps.push(`${from}-${from + 11}: n=${own.length} śr. ${Math.round(mean)} med. ${Math.round(at(each, 0.5))} tabela ${Math.round(told(middle))} razy ${(mean / told(middle)).toFixed(2)}`);
}
console.log(steps.join('\n'));
// How much of what they may, the players of a band do: attacks a day of those who struck.
const last = [...new Set(bosses.map((one) => one.week))].sort()[0];
const old = bosses.filter((one) => one.week === last);
const all = old.reduce((sum, one) => sum + one.players, 0);
const some = struck.filter((one) => old.some((boss) => boss.id === one.boss));
console.log(`== poprzedni boss: graczy policzonych ${all}, biło ${some.length} (${Math.round((100 * some.length) / Math.max(1, all))}%), ataków na bijącego ${(some.reduce((sum, one) => sum + one.hits, 0) / Math.max(1, some.length)).toFixed(1)}`);

// Whether the boss that stands now falls within its three days: everyone of its band who struck it
// or the last one, as hard as they did, three attacks a day, by how many of those attacks they use.
// After three days a boss that stands leaves half a chest, so a band over three days is too strong.
{
  const weeks = [...new Set(bosses.map((one) => one.week))].sort();
  const running = bosses.filter((one) => one.week === weeks.at(-1) && !one.fallen_at);
  const blows = await select(
    `SELECT f.character_id AS id, f.boss_id AS boss, f.damage * 1.0 / f.hits AS blow, f.hits AS hits, MAX(c.level, c.class_level) AS level
     FROM world_boss_fighters f JOIN characters c ON c.id = f.character_id WHERE f.hits > 0`,
  );
  console.log('== czy stojący boss padnie w trzy doby (kto bił jego albo poprzedniego, trzy ataki dziennie)');
  for (const boss of running.sort((a, b) => land[a.region].minLevel - land[b.region].minLevel)) {
    const { minLevel, maxLevel } = land[boss.region];
    const mine = new Map(blows.filter((one) => one.boss === boss.id).map((one) => [one.id, one]));
    const before = blows.filter((one) => one.boss !== boss.id && !mine.has(one.id) && one.level >= minLevel && one.level <= maxLevel);
    if (mine.size < LEAST || mine.size + before.length < LEAST) continue;
    const day = 3 * ([...mine.values()].reduce((sum, one) => sum + one.blow, 0) + before.reduce((sum, one) => sum + one.blow, 0));
    const days = boss.max_hp / day;
    const gone = (now - boss.created_at) / DAY;
    console.log(`${minLevel}-${maxLevel}: biło już ${mine.size}, z poprzedniego bossa jeszcze ${before.length}; zostało ${Math.round((100 * boss.hp) / boss.max_hp)}% po ${hours(now - boss.created_at)}; dni do upadku, gdy biją zawsze ${days.toFixed(1)}, gdy pięć razy na sześć ${(days * 1.2).toFixed(1)}, gdy dwa razy na trzy ${(days * 1.5).toFixed(1)}; HP na trzecią dobę przy pięciu na sześć ×${(2.6 / (days * 1.2)).toFixed(2)}${gone > 3 ? ' (po czasie)' : ''}`);
  }
}

// The first band by itself, the players' first boss: its active characters by levels, how many of
// them struck this boss, how hard, and how many attacks a counted player really brings.
{
  const weeks = [...new Set(bosses.map((one) => one.week))].sort();
  const low = Object.values(land).sort((a, b) => a.minLevel - b.minLevel)[0];
  const here = await select(
    `SELECT c.id AS id, MAX(c.level, c.class_level) AS level FROM characters c JOIN users u ON u.id = c.user_id WHERE c.role = 'player' AND u.seen_at >= ? AND c.level >= 15 AND MAX(c.level, c.class_level) <= ?`,
    [now - rules.activeDays * DAY, low.maxLevel],
  );
  const rows = await select('SELECT character_id AS id, boss_id AS boss, damage, hits FROM world_boss_fighters WHERE hits > 0');
  const few = (count) => (count > 0 && count < LEAST ? `<${LEAST}` : String(count));
  console.log(`== pierwszy przedział (do ${low.maxLevel}. poziomu): czynnych ${few(here.length)}`);
  for (const [from, to] of [[15, 17], [18, 20], [21, 23], [24, 25]]) {
    const own = here.filter((one) => one.level >= from && one.level <= to);
    const ids = new Set(own.map((one) => one.id));
    const hit = rows.filter((row) => ids.has(row.id));
    const each = hit.map((row) => row.damage / row.hits);
    console.log(`${from}-${to}: czynnych ${few(own.length)}, ataków zapisanych osób ${few(hit.length)}${hit.length < LEAST ? '' : `, cios średni ${Math.round(each.reduce((sum, one) => sum + one, 0) / each.length)}, środkowy ${Math.round(at(each, 0.5))}, górna ćwiartka od ${Math.round(at(each, 0.75))}; tabela ${Math.round(told((from + to) / 2))}`}`);
  }
  for (const week of weeks) {
    const boss = bosses.find((one) => one.week === week && one.region === low.id);
    if (!boss || boss.players < LEAST) continue;
    const own = rows.filter((row) => row.boss === boss.id);
    if (own.length < LEAST) continue;
    const sorted = own.map((row) => row.damage).sort((a, b) => b - a);
    const total = sorted.reduce((sum, one) => sum + one, 0);
    console.log(`boss od ${week}: HP ${boss.max_hp}, zadane ${total} przez ${few(own.length)}; ataków na policzonego gracza ${(own.reduce((sum, row) => sum + row.hits, 0) / boss.players).toFixed(1)}; bez trzech najlepszych ${Math.round((100 * sorted.slice(3).reduce((sum, one) => sum + one, 0)) / Math.max(1, total))}% obrażeń; środkowy gracz zadał ${Math.round(at(sorted, 0.5))}`);
  }
}

// A proposed table (tools/terror-table.json) on those who are in the game now: how many times
// more HP a band's boss gets, and how long it stands when everyone who struck one of the last
// two bosses strikes three times a day as hard as then, or uses five of six of the attacks.
const proposed = await import('node:fs').then(({ existsSync, readFileSync: read }) => {
  const file = new URL('terror-table.json', import.meta.url);
  return existsSync(file) ? JSON.parse(read(file, 'utf8')) : null;
});
if (proposed) {
  const by = (points, level) => {
    const next = points.findIndex(([one]) => one >= level);
    if (next < 0) return (points.at(-1)[1] * level) / points.at(-1)[0];
    if (next === 0 || points[next][0] === level) return points[next][1];
    const [[low, from], [high, to]] = [points[next - 1], points[next]];
    return from + ((to - from) * (level - low)) / (high - low);
  };
  const active = await select(`SELECT MAX(c.level, c.class_level) AS level FROM characters c JOIN users u ON u.id = c.user_id WHERE c.role = 'player' AND u.seen_at >= ? AND c.level >= 15`, [now - rules.activeDays * 24 * HOUR]);
  const hit = await select(
    `SELECT f.character_id AS id, SUM(f.damage) * 1.0 / SUM(f.hits) AS blow, MAX(MAX(c.level, c.class_level)) AS level FROM world_boss_fighters f JOIN characters c ON c.id = f.character_id WHERE f.hits > 0 GROUP BY f.character_id`,
  );
  console.log('== proponowana tabela na dzisiejszych graczach');
  for (const { minLevel, maxLevel } of Object.values(land).sort((a, b) => a.minLevel - b.minLevel)) {
    const inside = ({ level }) => level >= minLevel && level <= maxLevel;
    const [here, strikers] = [active.filter(inside), hit.filter(inside)];
    if (here.length < LEAST || strikers.length < LEAST) continue;
    const hp = (points) => rules.hp.attacksPerPlayer * here.reduce((sum, { level }) => sum + by(points, level), 0);
    const [was, will] = [hp(rules.damage), hp(proposed)];
    const daily = 3 * strikers.reduce((sum, { blow }) => sum + blow, 0);
    console.log(`${minLevel}-${maxLevel}: czynnych ${here.length}, bijących ${strikers.length}; HP ×${(will / was).toFixed(2)}; dni do upadku, gdy wszyscy biją zawsze: teraz ${(was / daily).toFixed(1)}, po zmianie ${(will / daily).toFixed(1)}; gdy przepada co szósty atak: ${((will / daily) * 1.2).toFixed(1)}`);
  }
}
