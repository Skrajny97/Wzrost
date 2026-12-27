// How long the live game's answers take, in sums (the author, 24.12.2026:
// „serio się gra zacina”): where the database runs, how long a round trip to
// it takes from the Worker, and the Worker's time on the processor and by the
// clock, for each of the game's routes, and the ones that ended in an error.
// Counts and quantiles only: no name, no id, no network address, nothing of a
// player.
// Run by .github/workflows/gate-census.yml, and of server 1 (SERVER=1;
// tools/servers.mjs) by first-days.yml, or by hand with the variables.
//
//   node tools/latency-census.mjs


import { readFileSync } from 'node:fs';

// The Worker looked at, whose base has the same name: the game's, or another
// server's of the game.
const SERVER = process.env.SERVER || '0';
const NAME = SERVER === '0' ? 'wzrost' : `wzrost-s${SERVER}`;

const token = String(process.env.CLOUDFLARE_API_TOKEN ?? '').trim();
const account = String(process.env.CLOUDFLARE_ACCOUNT_ID ?? '').trim();
if (!token || !account) {
  console.log('no Cloudflare token or account');
  process.exit(1);
}
const cf = async (path, init = {}) => {
  const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  });
  return { status: response.status, answer: await response.json().catch(() => null) };
};
// The analytics of the same account, by its GraphQL.
const graph = async (fields) => {
  const response = await fetch('https://api.cloudflare.com/client/v4/graphql', {
    method: 'POST',
    body: JSON.stringify({ query: `{ viewer { accounts(filter: { accountTag: "${account}" }) { ${fields} } } }` }),
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  });
  return { status: response.status, answer: await response.json().catch(() => null) };
};
const found = await cf(`/d1/database?name=${NAME}`);
const base = (found.answer?.result ?? []).find((one) => one.name === NAME);
if (!base) {
  console.log(`database not found: ${found.status}`);
  // Another server may not be there yet.
  process.exit(SERVER !== '0' && found.status === 200 ? 0 : 1);
}
// The rows of a query: an error is told by its place and number alone.
const sql = async (place, text, params = []) => {
  const read = await cf(`/d1/database/${base.uuid}/query`, { method: 'POST', body: JSON.stringify({ sql: text, params }) });
  if (read.status !== 200) {
    console.log(`  błąd ${read.status} przy: ${place}`);
    return [];
  }
  return read.answer?.result?.[0]?.results ?? [];
};

const info = await cf(`/d1/database/${base.uuid}`);
const about = info.answer?.result ?? {};
console.log(`baza: region ${about.running_in_region ?? '?'}, kopie do odczytu ${about.read_replication?.mode ?? '?'}, rozmiar ${about.file_size ? Math.round(about.file_size / 1048576) : '?'} MB, tabel ${about.num_tables ?? '?'}`);
// Where the live game's base and the test version's answer from (the airport's
// code of the place): the server is asked to stand beside them (placement in
// wrangler.jsonc).
const TITLES = { wzrost: 'gra', ...(SERVER !== '0' && { [NAME]: `serwer ${SERVER}` }), 'wzrost-test': 'wersja testowa' };
for (const [name, title] of Object.entries(TITLES)) {
  const uuid = name === base.name ? base.uuid : ((await cf(`/d1/database?name=${name}`)).answer?.result ?? []).find((one) => one.name === name)?.uuid;
  if (!uuid) continue;
  const places = new Set();
  const times = [];
  for (let asked = 0; asked < 3; asked += 1) {
    const meta = (await cf(`/d1/database/${uuid}/query`, { method: 'POST', body: JSON.stringify({ sql: 'SELECT 1' }) })).answer?.result?.[0]?.meta ?? {};
    places.add(`${/^[A-Z]{4}$/.test(meta.served_by_region ?? '') ? meta.served_by_region : '?'} ${/^[A-Z]{3}$/.test(meta.served_by_colo ?? '') ? meta.served_by_colo : '?'}`);
    times.push(Number(meta.duration ?? 0).toFixed(1));
  }
  console.log(`baza (${title}): odpowiada z ${[...places].join(', ')}; samo pytanie ${times.join(', ')} ms`);
}
const day = (back) => new Date(Date.now() - back * 86400000).toISOString().slice(0, 10);
const asked = async (place, query) => {
  const { status, answer } = await graph(query);
  if (status !== 200 || answer?.errors?.length) {
    console.log(`  ${place}: brak danych (${status}${answer?.errors?.[0]?.extensions?.code ? `, ${answer.errors[0].extensions.code}` : ''})`);
    return null;
  }
  return answer?.data?.viewer?.accounts?.[0] ?? null;
};
const base1 = await asked('baza', `d1AnalyticsAdaptiveGroups(limit: 10, filter: { date_geq: "${day(2)}", databaseId: "${base.uuid}" }, orderBy: [date_DESC]) { dimensions { date } sum { readQueries writeQueries rowsRead rowsWritten } quantiles { queryBatchTimeMsP50 queryBatchTimeMsP90 queryBatchTimeMsP99 } }`);
for (const one of base1?.d1AnalyticsAdaptiveGroups ?? []) console.log(`baza ${one.dimensions.date}: odczytów ${one.sum.readQueries}, zapisów ${one.sum.writeQueries}, wierszy czytanych ${one.sum.rowsRead}; czas paczki zapytań P50 ${one.quantiles.queryBatchTimeMsP50?.toFixed(1)} ms, P90 ${one.quantiles.queryBatchTimeMsP90?.toFixed(1)}, P99 ${one.quantiles.queryBatchTimeMsP99?.toFixed(1)}`);
const work = await asked('serwer', `workersInvocationsAdaptive(limit: 10, filter: { date_geq: "${day(2)}" }, orderBy: [sum_requests_DESC]) { dimensions { scriptName date } sum { requests subrequests errors } quantiles { cpuTimeP50 cpuTimeP90 cpuTimeP99 wallTimeP50 wallTimeP90 wallTimeP99 } }`);
for (const one of work?.workersInvocationsAdaptive ?? []) console.log(`serwer ${one.dimensions.date} (${TITLES[one.dimensions.scriptName] ?? 'inny'}): żądań ${one.sum.requests}, błędów ${one.sum.errors}, zapytań na żądanie ${(one.sum.subrequests / Math.max(1, one.sum.requests)).toFixed(1)}; procesor P50 ${(one.quantiles.cpuTimeP50 / 1000).toFixed(0)} ms, P90 ${(one.quantiles.cpuTimeP90 / 1000).toFixed(0)}, P99 ${(one.quantiles.cpuTimeP99 / 1000).toFixed(0)}; zegar P50 ${(one.quantiles.wallTimeP50 / 1000).toFixed(0)} ms, P90 ${(one.quantiles.wallTimeP90 / 1000).toFixed(0)}, P99 ${(one.quantiles.wallTimeP99 / 1000).toFixed(0)}`);
// The questions that read the most rows of the live game's base in the last
// day: rows read are paid for past the plan's 25 billion a month. Only the
// SQL as the game's source has it, with question marks for the values.
const heavy = await asked('pytania', `d1QueriesAdaptiveGroups(limit: 24, filter: { datetimeHour_geq: "${new Date(Date.now() - 24 * 3600000).toISOString().slice(0, 13)}:00:00Z", databaseId: "${base.uuid}" }, orderBy: [sum_rowsRead_DESC]) { dimensions { query } count sum { rowsRead rowsWritten queryDurationMs } }`);
const everyRow = (heavy?.d1QueriesAdaptiveGroups ?? []).reduce((sum, one) => sum + one.sum.rowsRead, 0);
for (const one of heavy?.d1QueriesAdaptiveGroups ?? []) {
  const sql = String(one.dimensions.query).replace(/\s+/g, ' ').replace(/'[^']{24,}'/g, "'…'");
  console.log(`czyta ${(one.sum.rowsRead / 1e6).toFixed(0)} mln wierszy (${((one.sum.rowsRead * 100) / Math.max(1, everyRow)).toFixed(0)}% z tych), razy ${one.count}, na raz ${Math.round(one.sum.rowsRead / Math.max(1, one.count))}, ${(one.sum.queryDurationMs / Math.max(1, one.count)).toFixed(1)} ms | ${sql.slice(0, 230)}`);
}
// The same of the last full hour alone: the questions asked the most often and
// those that kept the base busy the longest, the look after a deployment.
const lastHour = (back) => `${new Date(Date.now() - back * 3600000).toISOString().slice(0, 13)}:00:00Z`;
for (const [title, order] of [['najczęściej', 'count_DESC'], ['najdłużej', 'sum_queryDurationMs_DESC']]) {
  const often = await asked(title, `d1QueriesAdaptiveGroups(limit: 26, filter: { datetimeHour_geq: "${lastHour(1)}", datetimeHour_lt: "${lastHour(0)}", databaseId: "${base.uuid}" }, orderBy: [${order}]) { dimensions { query } count sum { rowsRead rowsWritten queryDurationMs } }`);
  for (const one of often?.d1QueriesAdaptiveGroups ?? []) {
    const sql = String(one.dimensions.query).replace(/\s+/g, ' ').replace(/'[^']{24,}'/g, "'…'");
    console.log(`${title}: razy ${one.count}, razem ${(one.sum.queryDurationMs / 1000).toFixed(1)} s, ${Math.round(one.sum.rowsRead / Math.max(1, one.count))} wierszy na raz | ${sql.slice(0, 170)}`);
  }
}
const rowsByHour = await asked('wiersze', `d1QueriesAdaptiveGroups(limit: 12, filter: { datetimeHour_geq: "${lastHour(8)}", databaseId: "${base.uuid}" }, orderBy: [datetimeHour_ASC]) { dimensions { datetimeHour } count sum { rowsRead rowsWritten queryDurationMs } }`);
for (const one of rowsByHour?.d1QueriesAdaptiveGroups ?? []) console.log(`baza o ${String(one.dimensions.datetimeHour).slice(11, 16)}: pytań ${one.count}, wierszy ${(one.sum.rowsRead / 1e6).toFixed(1)} mln, pracy ${(one.sum.queryDurationMs / 1000).toFixed(0)} s`);
// The game's server hour by hour, the last HOURS of them: the look before and
// after a deployment.
const HOURS = 8;
const hourly = await asked('godziny', `workersInvocationsAdaptive(limit: ${HOURS * 3}, filter: { scriptName: "${NAME}", datetime_geq: "${new Date(Math.floor(Date.now() / 3600000 - HOURS) * 3600000).toISOString()}" }, orderBy: [datetimeHour_ASC]) { dimensions { datetimeHour } sum { requests cpuTimeUs subrequests } quantiles { cpuTimeP50 cpuTimeP90 cpuTimeP99 wallTimeP50 wallTimeP90 wallTimeP99 } }`);
for (const one of hourly?.workersInvocationsAdaptive ?? []) {
  const { cpuTimeP50, cpuTimeP90, cpuTimeP99, wallTimeP50, wallTimeP90, wallTimeP99 } = one.quantiles;
  const ms = (...times) => times.map((time) => (time / 1000).toFixed(0)).join(' / ');
  console.log(`godzina ${String(one.dimensions.datetimeHour).slice(11, 16)}: żądań ${one.sum.requests}, zegar P50 / P90 / P99 ${ms(wallTimeP50, wallTimeP90, wallTimeP99)} ms, procesor ${ms(cpuTimeP50, cpuTimeP90, cpuTimeP99)} ms, średnio ${((one.sum.cpuTimeUs ?? 0) / 1000 / Math.max(1, one.sum.requests)).toFixed(0)} ms, pytań na żądanie ${((one.sum.subrequests ?? 0) / Math.max(1, one.sum.requests)).toFixed(1)}`);
}
// The month so far, for the account's bill: requests, the processor's time and
// the rows read and written.
const month = `${new Date().toISOString().slice(0, 8)}01`;
const spent = await asked('miesiąc', `workersInvocationsAdaptive(limit: 10, filter: { date_geq: "${month}" }) { sum { requests cpuTimeUs } } d1AnalyticsAdaptiveGroups(limit: 10, filter: { date_geq: "${month}" }) { sum { rowsRead rowsWritten } }`);
const total = (list, key) => (list ?? []).reduce((sum, each) => sum + (each.sum[key] ?? 0), 0);
if (spent) console.log(`ten miesiąc: żądań ${(total(spent.workersInvocationsAdaptive, 'requests') / 1e6).toFixed(1)} mln, procesor ${(total(spent.workersInvocationsAdaptive, 'cpuTimeUs') / 1e9).toFixed(1)} mln ms, wierszy czytanych ${(total(spent.d1AnalyticsAdaptiveGroups, 'rowsRead') / 1e9).toFixed(1)} mld, zapisanych ${(total(spent.d1AnalyticsAdaptiveGroups, 'rowsWritten') / 1e6).toFixed(1)} mln`);

// The server's time by address, the last SPAN hours: only the words of the
// game's own routes are printed, everything else in an address is a „:x”. What
// another server is asked goes through the game's own first (src/server/
// door.js), and there its address keeps the number (/api/s1/…).
const SPAN = 6;
const words = new Set((readFileSync(new URL('../src/server/index.js', import.meta.url), 'utf8').match(/'\/api\/[^']*'/g) ?? []).flatMap((route) => route.slice(1, -1).split('/')).filter((word) => /^[a-z0-9-]+$/.test(word)));
if (SERVER === '0') words.add('s1');
const placeOf = (trigger) => {
  const [method, address = ''] = String(trigger).split(' ');
  if (!/^[A-Z]+$/.test(method) || !address.startsWith('/')) return 'inne';
  return `${method} /${address.replace(`/api/s${SERVER}/`, '/api/').split('?')[0].split('/').filter(Boolean).map((word) => (words.has(word) ? word : ':x')).join('/')}`;
};
// What the Worker's logs hold of SPAN hours, by address: `measured`, each
// [name, operator, key], over the entries `filters` leave; the name of the
// first is what they go by, the biggest first. Counts and sums of one route's
// addresses are added, of the times the slowest stays.
async function byAddress(id, measured, filters = []) {
  const read = await cf('/workers/observability/telemetry/query', {
    method: 'POST',
    body: JSON.stringify({
      queryId: id,
      timeframe: { from: Date.now() - SPAN * 3600000, to: Date.now() },
      view: 'calculations',
      limit: 100,
      parameters: {
        datasets: ['cloudflare-workers'],
        filters: [{ key: '$workers.scriptName', operation: 'eq', type: 'string', value: NAME }, ...filters],
        calculations: measured.map(([alias, operator, key]) => ({ operator, alias, ...(key && { key, keyType: 'number' }) })),
        groupBys: [{ type: 'string', value: '$metadata.trigger' }],
        orderBy: { value: measured[0][0], order: 'desc' },
        limit: 100,
      },
    }),
  });
  const wrong = (read.answer?.errors ?? []).map((each) => `${each.code} ${String(each.message).replace(/[0-9a-f]{16,}/g, '…').slice(0, 160)}`).join('; ');
  const added = new Set(measured.filter(([, operator]) => ['count', 'sum'].includes(operator)).map(([alias]) => alias));
  const places = new Map();
  for (const calculation of read.answer?.result?.calculations ?? []) {
    const name = calculation.alias ?? calculation.calculation;
    for (const each of calculation.aggregates ?? []) {
      const place = placeOf(each.groups?.[0]?.value);
      const row = places.get(place) ?? {};
      const value = Number(each.value) || 0;
      row[name] = added.has(name) ? (row[name] ?? 0) + value : Math.max(row[name] ?? 0, value);
      places.set(place, row);
    }
  }
  return { status: `${read.status}${wrong && ` ${wrong}`}`, rows: [...places].sort((a, b) => (b[1][measured[0][0]] ?? 0) - (a[1][measured[0][0]] ?? 0)) };
}
const times = await byAddress('times-by-address', [
  ['suma', 'sum', '$workers.cpuTimeMs'],
  ['razy', 'count'],
  ['p50', 'median', '$workers.cpuTimeMs'],
  ['p90', 'p90', '$workers.cpuTimeMs'],
  ['p99', 'p99', '$workers.cpuTimeMs'],
  ['zegar50', 'median', '$workers.wallTimeMs'],
  ['zegar90', 'p90', '$workers.wallTimeMs'],
]);
console.log(`adresy: ${times.status}`);
const spentAll = times.rows.reduce((sum, [, row]) => sum + (row.suma ?? 0), 0);
for (const [place, row] of times.rows.filter(([, each]) => (each.razy ?? 0) >= 20).slice(0, 60)) {
  const ms = (key) => (row[key] ?? 0).toFixed(0);
  console.log(`${(((row.suma ?? 0) * 100) / Math.max(1, spentAll)).toFixed(1)}% procesora | ${Math.round(row.razy)} razy | procesor ${ms('p50')}/${ms('p90')}/${ms('p99')} ms | zegar ${ms('zegar50')}/${ms('zegar90')} ms | ${place}`);
}

// The answers with an error of the server (500 and more), and the errors it
// wrote in its log, by address too: how many, never a word of them, as the log
// may name a player.
for (const [title, filter] of [
  ['odpowiedzi 5xx', { key: '$metadata.statusCode', operation: 'gte', type: 'number', value: 500 }],
  ['błędy w logu', { key: '$metadata.level', operation: 'eq', type: 'string', value: 'error' }],
]) {
  const { status, rows } = await byAddress(`errors-${filter.key.split('.').at(-1)}`, [['razy', 'count']], [filter]);
  // No sum of what the key may not read: it would say there were none.
  if (!status.startsWith('200')) {
    console.log(`${title}: nie do odczytania (${status}), liczby błędów z całego dnia są wyżej`);
    continue;
  }
  console.log(`${title} w ${SPAN} godzin: razem ${rows.reduce((sum, [, row]) => sum + (row.razy ?? 0), 0)}`);
  for (const [place, row] of rows.slice(0, 20)) console.log(`${title} | ${Math.round(row.razy)} razy | ${place}`);
}

// The same by address as Cloudflare's edge sees it, where the key may ask:
// how long an answer takes there (the wait for the server with it).
const zones = await fetch('https://api.cloudflare.com/client/v4/zones?name=insightrpg.com', { headers: { Authorization: `Bearer ${token}` } });
const zone = (await zones.json().catch(() => null))?.result?.[0]?.id;
console.log(`strefa: ${zones.status}${zone ? '' : ', brak'}`);
if (zone) {
  const hours = (back) => new Date(Date.now() - back * 3600000).toISOString();
  const response = await fetch('https://api.cloudflare.com/client/v4/graphql', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: `{ viewer { zones(filter: { zoneTag: "${zone}" }) { httpRequestsAdaptiveGroups(limit: 400, filter: { datetime_geq: "${hours(SPAN)}", datetime_lt: "${hours(0)}", clientRequestPath_like: "/api/${SERVER === '0' ? '' : `s${SERVER}/`}%" }, orderBy: [count_DESC]) { count dimensions { clientRequestPath clientRequestHTTPMethodName } quantiles { edgeTimeToFirstByteMsP50 edgeTimeToFirstByteMsP95 edgeTimeToFirstByteMsP99 } } } } }` }),
  });
  const answer = await response.json().catch(() => null);
  const groups = answer?.data?.viewer?.zones?.[0]?.httpRequestsAdaptiveGroups ?? [];
  console.log(`brzeg: ${response.status}, adresów ${groups.length}${answer?.errors?.length ? `, ${answer.errors.map((each) => String(each.message).replace(/[0-9a-f]{16,}/g, '…').slice(0, 160)).join('; ')}` : ''}`);
  for (const group of groups) {
    if (group.count < 50) continue;
    const { edgeTimeToFirstByteMsP50: p50, edgeTimeToFirstByteMsP95: p95, edgeTimeToFirstByteMsP99: p99 } = group.quantiles;
    console.log(`${group.count} razy | ${Math.round(p50)}/${Math.round(p95)}/${Math.round(p99)} ms | ${placeOf(`${group.dimensions.clientRequestHTTPMethodName} ${group.dimensions.clientRequestPath}`)}`);
  }
}
