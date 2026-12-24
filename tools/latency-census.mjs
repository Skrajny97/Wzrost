// How long the live game's answers take, in sums (the author, 24.12.2026:
// „serio się gra zacina”): where the database runs, how long a round trip to
// it takes from the Worker, and the Worker's time on the processor and by the
// clock. Counts and quantiles only: no address, no id, nothing of a player.
// Run by .github/workflows/gate-census.yml, or by hand with the variables.
//
//   node tools/latency-census.mjs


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
const found = await cf('/d1/database?name=wzrost');
const base = (found.answer?.result ?? []).find((one) => one.name === 'wzrost');
if (!base) {
  console.log(`database not found: ${found.status}`);
  process.exit(1);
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
for (const one of work?.workersInvocationsAdaptive ?? []) console.log(`serwer ${one.dimensions.date} (${one.dimensions.scriptName === 'wzrost' ? 'gra' : 'inny'}): żądań ${one.sum.requests}, błędów ${one.sum.errors}, zapytań na żądanie ${(one.sum.subrequests / Math.max(1, one.sum.requests)).toFixed(1)}; procesor P50 ${(one.quantiles.cpuTimeP50 / 1000).toFixed(0)} ms, P90 ${(one.quantiles.cpuTimeP90 / 1000).toFixed(0)}, P99 ${(one.quantiles.cpuTimeP99 / 1000).toFixed(0)}; zegar P50 ${(one.quantiles.wallTimeP50 / 1000).toFixed(0)} ms, P90 ${(one.quantiles.wallTimeP90 / 1000).toFixed(0)}, P99 ${(one.quantiles.wallTimeP99 / 1000).toFixed(0)}`);
// Where the database answers from, so that the server can run beside it.
const one = await cf(`/d1/database/${base.uuid}/query`, { method: 'POST', body: JSON.stringify({ sql: 'SELECT 1 AS one', params: [] }) });
const meta = one.answer?.result?.[0]?.meta ?? {};
console.log(`odpowiada z: region ${meta.served_by_region ?? '?'}, miejsce ${meta.served_by_colo ?? '?'}, główna ${meta.served_by_primary ?? '?'}; pola odpowiedzi: ${Object.keys(meta).join(', ')}`);
const known = await graph('__typename');
console.log(`analityka: ${known.status}`);
const fields = async (type) => {
  const response = await graph(`__typename } } __type(name: "${type}") { fields { name } } x: viewer { accounts(filter: { accountTag: "" }) { __typename`);
  return (response.answer?.data?.__type?.fields ?? []).map((field) => field.name);
};
console.log(`wymiary serwera: ${(await fields('AccountWorkersInvocationsAdaptiveDimensions')).join(', ') || 'brak'}`);
console.log(`wymiary bazy: ${(await fields('AccountD1AnalyticsAdaptiveGroupsDimensions')).join(', ') || 'brak'}`);
// Where the players' requests come in (Cloudflare's own names of its places),
// only those with many requests, in percent.
const places = await asked('miejsca', `workersInvocationsAdaptive(limit: 40, filter: { date_geq: "${day(0)}", scriptName: "wzrost" }, orderBy: [sum_requests_DESC]) { dimensions { coloCode } sum { requests } quantiles { wallTimeP50 wallTimeP90 cpuTimeP50 } }`);
const list = places?.workersInvocationsAdaptive ?? [];
const all = list.reduce((sum, each) => sum + each.sum.requests, 0);
for (const each of list) if (each.sum.requests >= 1000) console.log(`  ${each.dimensions.coloCode}: ${((each.sum.requests * 100) / all).toFixed(0)}% żądań, zegar P50 ${(each.quantiles.wallTimeP50 / 1000).toFixed(0)} ms, P90 ${(each.quantiles.wallTimeP90 / 1000).toFixed(0)}, procesor P50 ${(each.quantiles.cpuTimeP50 / 1000).toFixed(0)}`);
