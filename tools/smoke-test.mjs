// Run by the deploy workflow after `wrangler deploy`:
//   node tools/smoke-test.mjs <wrangler output file> <expected version> [environment of wrangler.jsonc]
// Finds the game URL in the wrangler output, waits until /api/health answers
// with the new version, checks that the game content is served, that the
// page's scripts are there whole (tools/build-client.mjs) and that the iPhone
// app gets what its switches say (smoke-phone.mjs), and puts the URL in the
// run summary. Cloudflare may take minutes to serve a new version
// (0.0.89 came up about half an hour after its upload, 2.11.2026), so the
// check waits up to ten minutes; a game that still answers well, only with
// the version before, gets a warning instead of a failure. The game's own domains, listed in the output as
// "(custom domain)", are checked too; a new one may need a few minutes for
// its certificate, so a domain that does not answer yet only warns.

import { appendFileSync, readFileSync } from 'node:fs';

import { counted } from '../src/engine/text.js';
import { varsOf } from './legal-pages.mjs';
import { phoneProblems } from './smoke-phone.mjs';

const [logFile, expectedVersion, environment] = process.argv.slice(2);
const ATTEMPTS = 60;
const DELAY_MS = 10000;
// The domains only warn, so they get the minute they always had.
const DOMAIN_ATTEMPTS = 12;
const DOMAIN_DELAY_MS = 5000;

function summary(markdown) {
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${markdown}\n`);
}

const log = readFileSync(logFile, 'utf8');
const url = log.match(/https:\/\/[a-z0-9.-]+\.workers\.dev/i)?.[0];
if (!url) {
  console.log('::error::Nie znaleziono adresu gry w wyniku wrangler deploy.');
  process.exit(1);
}
const domains = [...log.matchAll(/^\s*([a-z0-9.-]+\.[a-z]{2,}) \(custom domain\)\s*$/gim)].map((match) => `https://${match[1]}`);
summary(
  `## Gra jest wdrożona\n\nAdres: ${domains[0] ?? url}\n\n${domains.length ? `Zapasowy adres: ${url}\n\n` : ''}Wersja: \`${expectedVersion}\``,
);

// The game's own domains answer with the new version, or a warning says why not.
async function checkDomains() {
  for (const domain of domains) {
    let problem = '';
    for (let attempt = 1; attempt <= DOMAIN_ATTEMPTS; attempt++) {
      try {
        const response = await fetch(`${domain}/api/health`, { headers: { 'Cache-Control': 'no-cache' } });
        const data = await response.json().catch(() => null);
        if (response.ok && data?.version === expectedVersion) {
          console.log(`Domena działa: ${domain}.`);
          problem = '';
          break;
        }
        problem = `HTTP ${response.status}, wersja ${data?.version ?? 'nieznana'}`;
      } catch (error) {
        problem = error.cause?.code ?? error.message;
      }
      if (attempt < DOMAIN_ATTEMPTS) await new Promise((resolve) => setTimeout(resolve, DOMAIN_DELAY_MS));
    }
    if (problem) console.log(`::warning::Domena ${domain} jeszcze nie odpowiada (${problem}). Nowa domena może potrzebować kilku minut na certyfikat.`);
  }
}

// The bundled game data must reach the page: classes and regions.
async function checkContent() {
  const response = await fetch(`${url}/api/content`);
  const content = await response.json().catch(() => null);
  if (!response.ok || !content?.classes?.length || !content?.regions?.length) {
    console.log(`::error::/api/content nie zwraca treści gry (HTTP ${response.status}).`);
    process.exit(1);
  }
  console.log(`Treść gry: ${content.classes.length} klas, ${content.regions.length} regiony.`);
}

// The page and its joined script and stylesheet: without them nobody gets
// past "Nawiązywanie połączenia…". What is wrong with them, or null.
async function pageProblem() {
  const page = await (await fetch(`${url}/`, { headers: { 'Cache-Control': 'no-cache' } })).text();
  const asked = [
    [/<script type="module" src="([^"]+)"/, /javascript/, 1e6],
    [/<link rel="stylesheet" href="([^"]+)"/, /css/, 2e5],
  ];
  const right = [];
  for (const [tag, type, least] of asked) {
    const path = page.match(tag)?.[1];
    const file = path && (await fetch(new URL(path, url)));
    const size = file?.ok ? (await file.arrayBuffer()).byteLength : 0;
    if (!type.test(file?.headers.get('content-type') ?? '') || (path.startsWith('/joined/') && size < least)) return `${path ?? 'brak adresu'}, HTTP ${file?.status ?? '-'}, ${size} B`;
    right.push(`Plik strony: ${path} (${(size / 1048576).toFixed(1)} MB, ${file.headers.get('cache-control')}).`);
  }
  console.log(right.join('\n'));
  return null;
}

// Right as a version is put up, a place that serves the page may not have
// its files yet (the test version, 25.12.2026: a 404 for some seconds), which
// start.js on the page waits out; so does this check, for a minute.
async function checkPage() {
  let problem = null;
  for (let attempt = 1; attempt <= DOMAIN_ATTEMPTS; attempt++) {
    problem = await pageProblem().catch((error) => error.cause?.code ?? error.message);
    if (!problem) return;
    console.log(`Pliki strony, próba ${attempt}/${DOMAIN_ATTEMPTS}: ${problem}`);
    if (attempt < DOMAIN_ATTEMPTS) await new Promise((resolve) => setTimeout(resolve, DOMAIN_DELAY_MS));
  }
  console.log(`::error::Strona nie dostaje swoich plików (${problem}). Poprzednia wersja wraca w panelu Cloudflare: Workers & Pages, Deployments, Rollback.`);
  process.exit(1);
}

// The iPhone app's switches, as they came up; the version before may still
// answer now and then.
async function checkPhone() {
  let problems = [];
  for (let attempt = 1; attempt <= DOMAIN_ATTEMPTS; attempt++) {
    problems = await phoneProblems(url, varsOf(environment));
    if (problems.length === 0) break;
    if (attempt < DOMAIN_ATTEMPTS) await new Promise((resolve) => setTimeout(resolve, DOMAIN_DELAY_MS));
  }
  for (const problem of problems) console.log(`::error::Aplikacja na iPhone’a: ${problem}. Sprawdź przełączniki w wrangler.jsonc i sekrety Apple.`);
  if (problems.length > 0) process.exit(1);
  console.log('Aplikacja na iPhone’a: serwer mówi to, co przełączniki.');
}

// What Cloudflare says of whoever asks: the address and the country (ip, loc).
async function traced() {
  const lines = await fetch(`${url}/cdn-cgi/trace`).then((response) => response.text(), () => '');
  return Object.fromEntries(lines.split('\n').map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1).trim()]));
}

// The server beside its database (placement in wrangler.jsonc): ten questions
// one after another come back in a moment, and the players' own network is
// still known, by which the limits go. Told, not a reason to stop: the game
// works without either, only slower, or with its limits shared.
async function checkPlace() {
  const { ip: mine } = await traced();
  const response = await fetch(`${url}/api/health`, { headers: { 'X-Ask': '10', ...(mine && { 'X-Address': mine }) } });
  const { wait, address } = await response.json();
  const place = response.headers.get('cf-placement') ?? 'bez wskazania';
  console.log(`Serwer: ${place}, dziesięć pytań do bazy po kolei: ${wait} ms, sieć pytającego ${address === true ? 'znana' : address === false ? 'NIE ta' : 'nie sprawdzona'}.`);
  if (wait > 150) console.log(`::warning::Baza odpowiada wolno (${wait} ms na dziesięć pytań). Czy „placement” w wrangler.jsonc wskazuje miejsce bazy? Pokaże je tools/latency-census.mjs.`);
  if (address === false) console.log('::error::Serwer nie widzi sieci graczy, tylko cudzą: limity kont i haseł z jednej sieci liczą wszystkich razem (src/server/throttle.js).');
}

// Server 1 behind its door (src/server/door.js), only where anybody gets to it
// (SERVERS "on"): its version, how far its own database is, what of a request
// still comes to it (the address, by which the limits go, and on the test
// version the country, which the payments need), and whether it and the game
// hear each other, without which it sells nothing. Last, and told, never a
// reason to stop: the game itself is up.
async function checkServer() {
  if (varsOf(environment).SERVERS !== 'on') return;
  const { ip, loc } = await traced();
  const headers = { 'Cache-Control': 'no-cache', 'X-Ask': '10', ...(ip && { 'X-Address': ip }), ...(loc && { 'X-Country': loc }) };
  const known = (same) => (same === undefined ? 'nie sprawdzone' : same ? 'tak' : 'NIE');
  let problem = '';
  for (let attempt = 1; attempt <= DOMAIN_ATTEMPTS; attempt++) {
    try {
      const response = await fetch(`${url}/api/s1/health`, { headers });
      const data = await response.json().catch(() => null);
      if (response.ok && data?.version === expectedVersion) {
        // The whole of the game goes through the door, not only this question.
        const { classes, regions } = await (await fetch(`${url}/api/s1/content`)).json();
        const seen = counted('{classes|klasa|klasy|klas}, {regions|region|regiony|regionów}', { classes: classes.length, regions: regions.length });
        console.log(`Serwer 1 działa: wersja ${data.version}, ${seen}, dziesięć pytań do jego bazy po kolei: ${data.wait} ms. Zna sieć pytającego: ${known(data.address)}, kraj: ${known(data.country)}. Liczy pieniądze razem z grą: ${known(data.together)}.`);
        return;
      }
      problem = `HTTP ${response.status}, wersja ${data?.version ?? 'nieznana'}`;
    } catch (error) {
      problem = error.cause?.code ?? error.message;
    }
    if (attempt < DOMAIN_ATTEMPTS) await new Promise((resolve) => setTimeout(resolve, DOMAIN_DELAY_MS));
  }
  console.log(`::warning title=Serwer 1::Serwer 1 nie odpowiada nową wersją (${problem}). Gra działa bez zmian; co się stało, mówi krok „Serwer 1”.`);
}

let gotResponse = false;
let stillOld = false;
let lastProblem = '';
for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
  try {
    const response = await fetch(`${url}/api/health`, { headers: { 'Cache-Control': 'no-cache' } });
    gotResponse = true;
    const data = await response.json().catch(() => null);
    if (response.ok && data?.ok === true && data.version === expectedVersion) {
      console.log(`Gra działa: ${url} (wersja ${data.version}, czas serwera ${new Date(data.time).toISOString()}).`);
      summary(`Logowanie Google: ${data.google ? 'włączone' : 'wyłączone (brak sekretów GOOGLE_CLIENT_ID i GOOGLE_CLIENT_SECRET)'}.`);
      if (process.env.EXPECT_GOOGLE === 'true' && !data.google) {
        console.log('::warning::Klucze Google były w sekretach, ale gra ich nie widzi.');
      }
      await checkContent();
      await checkPage();
      await checkPlace();
      await checkPhone();
      await checkDomains();
      await checkServer();
      process.exit(0);
    }
    lastProblem = `HTTP ${response.status}, wersja ${data?.version ?? 'nieznana'}`;
    stillOld = response.ok && data?.ok === true && typeof data.version === 'string';
  } catch (error) {
    lastProblem = error.cause?.code ?? error.message;
    stillOld = false;
  }
  console.log(`Próba ${attempt}/${ATTEMPTS}: ${lastProblem}`);
  if (attempt < ATTEMPTS) await new Promise((resolve) => setTimeout(resolve, DELAY_MS));
}

// The upload went through and the game answers, with the version before:
// Cloudflare has not switched to the new one yet.
if (stillOld) {
  console.log(`::warning::Gra pod ${url} działa, ale Cloudflare jeszcze nie przełączył wersji (${lastProblem}). Nowa wersja powinna wejść sama w ciągu kilkudziesięciu minut.`);
  process.exit(0);
}
if (gotResponse) {
  console.log(`::error::Gra pod ${url} nie odpowiada poprawnie (${lastProblem}).`);
  process.exit(1);
}
// A brand-new workers.dev subdomain can take a few minutes to appear in DNS.
console.log(`::warning::Adres ${url} jeszcze nie odpowiada (${lastProblem}). Nowa subdomena może potrzebować kilku minut.`);
