// How December's monthly quests went, for January's (the author, 31.12.2026: „by styczen
// wymagal troche wiecej od ludzi niz grudzien wymagał, bo szybko sie robili te zadania”): of
// the characters who played in the last seven days and had the whole month for them, how many
// of the five are done, by the character's level, and of each kind of quest how many have it
// done and how far the others are; the same of this week's.
// The repository and its logs are public: only of eight characters or more, percents and
// counts rounded to two digits, no name, no id. Run by .github/workflows/evening-census.yml,
// `what` "quests".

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
const GROUP = 8;
const rows = await select("SELECT c.level AS level, c.class_level AS class_level, c.quests AS quests FROM characters c WHERE c.role = 'player' AND c.seen_at > ? AND c.quests IS NOT NULL", [now - 7 * DAY]);
if (rows.length < GROUP) throw new Error('too few');
const BANDS = [[1, 49], [50, 99], [100, 149], [150, 199], [200, 999]];
const at = (list, part) => [...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(part * list.length))];
const round = (value) => (value < 100 ? Math.round(value) : Number(value.toPrecision(2)));
const percent = (part, all) => `${Math.round((part / all) * 100)}%`;
const done = (quest) => quest.progress >= quest.count;
for (const periodId of ['monthly', 'weekly']) {
  const kept = rows.map((row) => ({ level: row.level, period: JSON.parse(row.quests)[periodId] })).filter(({ period }) => period?.quests?.length);
  const keys = [...new Set(kept.map(({ period }) => period.period))].sort();
  const key = keys.filter((one) => kept.filter(({ period }) => period.period === one).length >= GROUP).at(-1);
  const whole = kept.filter(({ period }) => period.period === key && !period.days);
  console.log(`\n${periodId === 'monthly' ? 'miesiąc' : 'tydzień'} od ${key}: postaci z całym okresem ${round(whole.length)}`);
  for (const [from, to] of BANDS) {
    const band = whole.filter(({ level }) => level >= from && level <= to);
    if (band.length < GROUP) continue;
    const counts = band.map(({ period }) => period.quests.filter(done).length);
    const most = Math.max(...band.map(({ period }) => period.quests.length));
    console.log(`  poziomy ${from}–${to}: ${round(band.length)} postaci; wszystkie zrobione ${percent(counts.filter((count, index) => count === band[index].period.quests.length).length, band.length)}, skrzynia otwarta ${percent(band.filter(({ period }) => period.chest).length, band.length)}; zrobionych średnio ${(counts.reduce((a, b) => a + b, 0) / band.length).toFixed(1)} z ${most}; przelosowanych ${percent(band.filter(({ period }) => period.rerolled || period.quests.some((quest) => quest.rerolled)).length, band.length)}`);
  }
  for (const [name, from, to] of [['wszystkie poziomy', 1, 999], ['od 100. poziomu', 100, 999], ['do 99. poziomu', 1, 99]]) {
    console.log(`  rodzaje, ${name}:`);
    const quests = whole.filter(({ level }) => level >= from && level <= to).flatMap(({ period }) => period.quests);
    for (const kind of [...new Set(quests.map((quest) => quest.kind))].sort()) {
      const of = quests.filter((quest) => quest.kind === kind);
      if (of.length < GROUP) continue;
      const rest = of.filter((quest) => !done(quest));
      const far = rest.map((quest) => quest.progress / quest.count);
      console.log(`    ${kind}: ${round(of.length)}, połowa prosi o ${round(at(of.map((quest) => quest.count), 0.5))}; zrobione ${percent(of.length - rest.length, of.length)}${rest.length >= GROUP ? `, a reszta (połowa i lepsza czwarta część) jest w ${Math.round(at(far, 0.5) * 100)}% i ${Math.round(at(far, 0.75) * 100)}%` : ''}`);
    }
  }
}
