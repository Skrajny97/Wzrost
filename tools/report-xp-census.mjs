// Why an exploration brought less XP than the game had told (a player of level 293, 2.01.2027: 61% of
// it, on a trip that ended with an echo): that report beside the same character's others in the same
// place, and the trips with an echo beside those without one, for everybody. The repository and its
// logs are public: shares of the character's own usual XP, never a name, an id or the sums
// themselves. Run by .github/workflows/evening-census.yml, `what` "report-xp".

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

const query = await openDatabase();
const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] ?? 0;
const quantile = (list, q) => [...list].sort((a, b) => a - b)[Math.round(q * (list.length - 1))] ?? 0;
const SHAPE = `json_extract(r.summary, '$.xp') AS xp, json_extract(r.summary, '$.minutes') AS minutes, json_extract(r.summary, '$.result') AS result, json_extract(r.summary, '$.areaName') AS area`;
const wanted = Number(process.argv[process.argv.indexOf('--xp') + 1] || 0) || 16387302;
const [found] = await query(`SELECT r.id, r.character_id AS who, r.activity_key AS trip, ${SHAPE} FROM reports r WHERE r.kind = 'hunt' AND json_extract(r.summary, '$.xp') = ${wanted}`);
console.log(`== Raport ze zgłoszenia: ${found ? 'jest' : 'już go nie ma'} ==`);
if (found) {
  const own = await query(`SELECT r.id, r.activity_key AS trip, r.data, ${SHAPE}, r.created_at AS at FROM reports r WHERE r.kind = 'hunt' AND r.character_id = ${found.who} ORDER BY r.id DESC LIMIT 14`);
  const echoes = new Set((await query(`SELECT seed FROM invasions WHERE target_id = ${found.who} AND echo IS NOT NULL`)).map(({ seed }) => seed));
  const raided = new Set((await query(`SELECT seed FROM invasions WHERE target_id = ${found.who} AND echo IS NULL`)).map(({ seed }) => seed));
  const usual = median(own.filter((one) => one.id !== found.id && one.result === 'success' && one.minutes >= 60).map((one) => one.xp / one.minutes));
  // Only the System's own fixed words: no name of a player or a guild.
  const plain = (line) => (/XP|doświadcz/i.test(line) ? line.replace(/[+−-]?\d[\d\s]{5,}/g, '…').replace(/„[^”]*”/g, '„…”').slice(0, 110) : null);
  for (const one of own) {
    const data = JSON.parse(one.data);
    const fights = data.fights ?? [];
    const kinds = { zwykły: 0, twardy: 0, elita: 0, czempion: 0, inny: 0 };
    for (const fight of fights) kinds[fight.invader || fight.echo ? 'inny' : fight.champion ? 'czempion' : fight.elite ? 'elita' : fight.tough ? 'twardy' : 'zwykły'] += 1;
    const sum = fights.reduce((total, fight) => total + (fight.xp ?? 0), 0);
    const seed = String(one.trip);
    console.log(`${one.id === found.id ? '>>' : '  '} ${one.area === found.area ? 'to samo miejsce' : 'inne miejsce'}, ${one.minutes} min, ${one.result}: XP na minutę ${(one.xp / one.minutes / usual).toFixed(2)} zwykłego; walk ${fights.length} (${Object.entries(kinds).filter(([, count]) => count > 0).map(([kind, count]) => `${kind} ${count}`).join(', ')}), wygranych ${fights.filter((fight) => fight.won).length}, XP z walk do XP raportu ${(sum / one.xp).toFixed(2)}${[...echoes].some((echo) => seed.includes(echo) || echo.includes(seed)) ? ', ECHO' : ''}${[...raided].some((echo) => seed.includes(echo) || echo.includes(seed)) ? ', Najeźdźca' : ''}`);
    const lines = (data.system ?? []).map((line) => plain(typeof line === 'string' ? line : (line?.text ?? ''))).filter(Boolean);
    console.log(`      ${lines.join(' | ').slice(0, 700)}`);
  }
}
// Whether the game could have added to that character's meal as it set out: the dish's stock now, the
// meal at work and the altar's blessing of the day, and the meal's share of each of its last trips.
if (found) {
  const { readFileSync } = await import('node:fs');
  const dishes = JSON.parse(readFileSync(new URL('../data/professions.json', import.meta.url), 'utf8')).cooking.dishes;
  const [row] = await query(`SELECT pantry, meal, fortress, settlement FROM characters WHERE id = ${found.who}`);
  const pantry = JSON.parse(row?.pantry ?? '{}');
  const meal = JSON.parse(row?.meal ?? 'null');
  const name = (id) => dishes.find((dish) => dish.id === id)?.name ?? 'inna';
  const stock = dishes.filter((dish) => pantry[dish.id] > 0).map((dish) => `${dish.name}: ${pantry[dish.id] >= 6 ? 'co najmniej 6' : pantry[dish.id]}`);
  console.log(`== Ta postać teraz: posiłek ${meal?.dish ? `${name(meal.dish)}, porcji ${meal.portions ?? 1}, jeszcze ${Math.round(meal.left)} min` : 'żaden'}; potrawy w Spiżarni: ${stock.join(', ') || 'żadnych'}`);
  const blessing = JSON.parse(row?.fortress ?? '{}').blessing ?? null;
  console.log(`   Ołtarz: ${blessing ? `dzień ${blessing.day ?? '?'}, rodzaj ${blessing.kind ?? '?'}, walk zostało ${blessing.fights ?? blessing.left ?? '?'}` : 'bez błogosławieństwa'}`);
  const [trip] = await query(`SELECT minutes, started_at, json_extract(options, '$.meal') AS meal, json_extract(options, '$.blessing') AS blessing FROM activities WHERE character_id = ${found.who} AND kind = 'hunt' ORDER BY started_at DESC LIMIT 1`);
  const bonus = trip?.meal ? JSON.parse(trip.meal) : null;
  console.log(`   Na wyprawie teraz: ${trip ? `${trip.minutes} min, posiłek ${bonus ? `${name(bonus.dish)} przez ${bonus.minutes} min` : 'żaden'}, błogosławieństwo ${trip.blessing ? 'jest' : 'nie ma'}` : 'nie'}`);
}
// Everybody: XP a minute of the trips with an echo beside the same character's others in the same place.
const since = Date.now() - 3 * 86400000;
const rows = await query(`SELECT r.character_id AS who, r.activity_key AS trip, ${SHAPE}, (SELECT COUNT(*) FROM invasions i WHERE i.target_id = r.character_id AND i.echo IS NOT NULL AND instr(r.activity_key, i.seed) > 0) AS echo, (SELECT COUNT(*) FROM invasions i WHERE i.target_id = r.character_id AND i.echo IS NULL AND i.winner IS NOT NULL AND instr(r.activity_key, i.seed) > 0) AS raid FROM reports r WHERE r.kind = 'hunt' AND r.created_at >= ${since}`);
const groups = new Map();
for (const row of rows.filter((one) => one.result === 'success' && one.minutes >= 60)) {
  const key = `${row.who}|${row.area}|${row.minutes}`;
  (groups.get(key) ?? groups.set(key, []).get(key)).push(row);
}
const shares = { echo: [], raid: [], plain: [] };
for (const list of groups.values()) {
  const calm = list.filter((one) => !one.echo && !one.raid);
  if (calm.length < 2) continue;
  for (const one of list) {
    const others = calm.filter((other) => other !== one).map((other) => other.xp / other.minutes);
    if (others.length > 0) shares[one.echo ? 'echo' : one.raid ? 'raid' : 'plain'].push(one.xp / one.minutes / median(others));
  }
}
console.log(`== Wszyscy, ${rows.length} wypraw z trzech dni: XP na minutę do zwykłego tej samej postaci w tym samym miejscu i czasie`);
for (const [name, list] of Object.entries(shares)) console.log(`  ${{ echo: 'z echem', raid: 'z Najeźdźcą', plain: 'bez nikogo' }[name]}: ${list.length < 3 ? '<3' : `${list.length} wypraw, środek ${median(list).toFixed(2)}, ćwiartki ${quantile(list, 0.25).toFixed(2)}–${quantile(list, 0.75).toFixed(2)}, dziesiąte ${quantile(list, 0.1).toFixed(2)}–${quantile(list, 0.9).toFixed(2)}`}`);
