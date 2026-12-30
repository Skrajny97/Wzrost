// Undercuts (Podcięcia) of the Leże on real attacks: how many wait unused today, and what a rule
// in which they add up for one strike would do to a guild's damage. Counts only, no names.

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
const { undercut } = JSON.parse(readFileSync(new URL('../data/guilds.json', import.meta.url), 'utf8'));
const bosses = await select('SELECT g.id AS id, g.max_hp AS maxHp, g.hp AS hp, g.created_at AS at, g.fallen_at AS fell, g.members AS members, e.guild_id AS guild FROM guild_expedition_guardians g JOIN guild_expeditions e ON e.id = g.expedition_id WHERE g.created_at >= ?', [now - 12 * 24 * HOUR]);
const hits = await select('SELECT guardian_id AS boss, character_id AS who, damage, created_at AS at FROM guild_expedition_hits WHERE created_at >= ?', [now - 12 * 24 * HOUR]);
const cuts = await select("SELECT id, target, character_id AS who, user_id AS account, uses_left AS kept, created_at AS at FROM guild_undercuts WHERE target LIKE 'guardian:%'");
const owners = Object.fromEntries((await select('SELECT id, user_id AS account FROM characters')).map((one) => [one.id, one.account]));
// Each boss again, attack by attack: which were undercuts, which strikes took one, what each would have done alone.
const fights = [];
for (const boss of bosses) {
  const own = hits.filter((one) => one.boss === boss.id).sort((a, b) => a.at - b.at);
  const waiting = cuts.filter((one) => one.target === `guardian:${boss.id}`).sort((a, b) => a.id - b.id).map((one) => ({ ...one, left: undercut.uses }));
  if (own.length === 0) continue;
  const line = own.map((hit) => {
    const mine = waiting.find((one) => one.at === hit.at && one.who === hit.who);
    if (mine) return { who: hit.who, account: owners[hit.who], cut: true, raw: hit.damage / undercut.power, done: hit.damage };
    const used = waiting.find((one) => one.at < hit.at && one.left > 0 && one.account !== owners[hit.who]);
    if (used) used.left -= 1;
    return { who: hit.who, account: owners[hit.who], cut: false, bonus: Boolean(used), raw: hit.damage / (used ? undercut.bonus : 1), done: hit.damage };
  });
  fights.push({ boss, line, cuts: waiting.length, unused: waiting.reduce((sum, one) => sum + one.left, 0) });
}
const total = (list, of) => list.reduce((sum, one) => sum + of(one), 0);
const all = fights.flatMap((one) => one.line);
console.log(`== Leże: bossów z atakami ${fights.length}, ataków ${all.length}, podcięć ${all.filter((one) => one.cut).length} (${Math.round((100 * all.filter((one) => one.cut).length) / all.length)}% ataków), ciosów z premią ${all.filter((one) => one.bonus).length}, premii niewykorzystanych ${total(fights, (one) => one.unused)} z ${total(fights, (one) => one.cuts) * undercut.uses}`);
const many = fights.filter((one) => one.cuts > 0);
const per = many.map((one) => one.cuts).sort((a, b) => a - b);
console.log(`bossów z podcięciami ${many.length}; podcięć na takiego bossa: połowa do ${per[Math.floor(per.length / 2)]}, trzy czwarte do ${per[Math.floor(per.length * 0.75)]}, najwięcej ${per.at(-1)}`);
const plain = total(all, (one) => one.raw);
console.log(`dziś: obrażenia razem ${(total(all, (one) => one.done) / plain).toFixed(2)}× samych ciosów`);
// The strongest member's part of its guild's damage, and how much harder it hits than the middle one.
const lead = many.map(({ line }) => { const by = {}; for (const one of line) (by[one.who] ??= []).push(one.raw); const means = Object.values(by).map((list) => list.reduce((a, b) => a + b, 0) / list.length).sort((a, b) => b - a); return { top: means[0], mid: means[Math.floor(means.length / 2)], n: means.length }; }).filter((one) => one.n >= 5);
const ratio = lead.map((one) => one.top / one.mid).sort((a, b) => a - b);
console.log(`najsilniejszy członek bije mocniej od środkowego: połowa gildii ${ratio[Math.floor(ratio.length / 2)]?.toFixed(1)}×, od ${ratio[0]?.toFixed(1)} do ${ratio.at(-1)?.toFixed(1)}×`);
// The new rule on the same attacks: each undercut adds `add` to one strike, up to `most`; used by
// the next strike of another player (next), or kept for the strongest strikes of the fight (best).
const replay = ({ line }, add, most, best) => {
  let sum = 0;
  if (!best) {
    let pool = [];
    for (const one of line) {
      if (one.cut) { sum += one.raw * undercut.power; pool.push(one.account); continue; }
      const mine = pool.filter((account) => account !== one.account);
      sum += one.raw * (1 + Math.min(most, mine.length * add));
      pool = pool.filter((account) => account === one.account);
    }
    return sum;
  }
  const strikes = line.filter((one) => !one.cut).map((one) => one.raw).sort((a, b) => b - a);
  let left = line.filter((one) => one.cut).length;
  sum = total(line.filter((one) => one.cut), (one) => one.raw * undercut.power);
  for (const raw of strikes) { const take = Math.min(left, Math.floor(most / add + 1e-9)); left -= take; sum += raw * (1 + take * add); }
  return sum;
};
// And when everyone but the strongest undercuts, and the strongest takes all of it.
const everyone = ({ line }, add, most) => {
  const by = {};
  for (const one of line) (by[one.who] ??= []).push(one.raw);
  const people = Object.values(by).map((list) => ({ n: list.length, mean: list.reduce((a, b) => a + b, 0) / list.length })).sort((a, b) => b.mean - a.mean);
  let top = 0;
  let value = 0;
  // The first `k` strike, the rest undercut: the best k.
  for (let k = 1; k <= people.length; k++) {
    const strikes = people.slice(0, k).flatMap(({ n, mean }) => Array.from({ length: n }, () => mean));
    let left = total(people.slice(k), ({ n }) => n);
    let sum = total(people.slice(k), ({ n, mean }) => n * mean * undercut.power);
    for (const raw of strikes) { const take = Math.min(left, Math.floor(most / add + 1e-9)); left -= take; sum += raw * (1 + take * add); }
    if (sum > value) [value, top] = [sum, k];
  }
  return value;
};
const now3 = ({ line }) => {
  const by = {};
  for (const one of line) (by[one.who] ??= []).push(one.raw);
  const people = Object.values(by).map((list) => ({ n: list.length, mean: list.reduce((a, b) => a + b, 0) / list.length })).sort((a, b) => b.mean - a.mean);
  let value = 0;
  for (let k = 1; k <= people.length; k++) {
    const strikes = people.slice(0, k).flatMap(({ n, mean }) => Array.from({ length: n }, () => mean));
    let left = total(people.slice(k), ({ n }) => n) * undercut.uses;
    let sum = total(people.slice(k), ({ n, mean }) => n * mean * undercut.power);
    for (const raw of strikes) { sum += raw * (left > 0 ? undercut.bonus : 1); left -= 1; }
    value = Math.max(value, sum);
  }
  return value;
};
const share = (list, of) => (total(list, of) / total(list, (one) => total(one.line, (hit) => hit.raw))).toFixed(2);
console.log(`dzisiejsza zasada zagrana najlepiej: ${share(many, now3)}× samych ciosów`);
for (const add of [0.1, 0.15, 0.2, 0.25, 0.3, 0.4, 0.5, 0.6]) {
  for (const most of [1, 1.5, 2, 3, 99]) {
    console.log(`+${Math.round(add * 100)}% za podcięcie, najwyżej +${most === 99 ? 'bez granicy' : `${most * 100}%`}: następny ${share(many, (one) => replay(one, add, most, false))}×, najsilniejsi ${share(many, (one) => replay(one, add, most, true))}×, zagrane najlepiej ${share(many, (one) => everyone(one, add, most))}×`);
  }
}

// Rozrzut: the same, guild by guild, played as well as it can be, beside today's rule.
const spread = (of) => { const list = many.map((one) => of(one) / total(one.line, (hit) => hit.raw)).sort((a, b) => a - b); const at = (part) => list[Math.min(list.length - 1, Math.floor(part * list.length))].toFixed(2); return `połowa ${at(0.5)}, dziewięć na dziesięć do ${at(0.9)}, najwięcej ${list.at(-1).toFixed(2)}`; };
console.log(`== Rozrzut między bossami, zagrane najlepiej; dziś: ${spread(now3)}`);
for (const [add, most] of [[0.5, 2], [0.6, 1.8], [0.6, 2.4], [0.7, 2.1], [0.75, 1.5], [0.75, 2.25], [0.8, 1.6], [0.8, 2.4], [1, 2]]) console.log(`+${Math.round(add * 100)}%, najwyżej ${most === 99 ? 'bez granicy' : `+${most * 100}%`}: ${spread((one) => everyone(one, add, most))}; prawdziwe ataki, najsilniejsi: ${spread((one) => replay(one, add, most, true))}, razem ${share(many, (one) => replay(one, add, most, true))}, następny ${share(many, (one) => replay(one, add, most, false))}, zagrane najlepiej razem ${share(many, (one) => everyone(one, add, most))}`);
console.log(`dziś na prawdziwych atakach: ${spread((one) => total(one.line, (hit) => hit.done))}`);
// The Podbój: how many of its attacks are undercuts, and how many bonuses are never used.
const wars = await select("SELECT id, target, uses_left AS kept FROM guild_undercuts WHERE target LIKE 'conquest:%'");
const fightsThere = await select('SELECT COUNT(*) AS n FROM conquest_attacks WHERE at >= ?', [now - 7 * 24 * HOUR]);
console.log(`== Podbój: ataków w 7 dni ${fightsThere[0].n}, podcięć w bazie ${wars.length}, premii niewykorzystanych ${total(wars, (one) => one.kept)} z ${wars.length * undercut.uses}`);
