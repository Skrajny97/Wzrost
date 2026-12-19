// The Karczma's candidates (#454; the author accepted 2274, 18.12.2026): a
// tap on one opens its whole card on a page of its own, as the Kwatery's
// page shows a hired companion: its gear over the big bust, the werbunek
// with the price, its stats, skills and traits. The list keeps one line
// each with the name, class, level and price.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (path) => readFileSync(new URL(`../src/client/${path}`, import.meta.url), 'utf8');

test('each candidate in the Karczma is one line leading to its own page', () => {
  const settlement = read('screens/settlement.js');
  assert.match(settlement, /const hash = `#\/kandydat\/\$\{encodeURIComponent\(candidate\.id\)\}`;/);
  assert.match(settlement, /class: 'tavern-candidate tavern-candidate-line', href: hash/);
  assert.match(settlement, /class: 'tavern-candidate-price'/);
  // No card under the line any more.
  assert.doesNotMatch(read('companions.js'), /export function companionCard/);
});

test('the app opens the candidate page under the Osada, and the page has what the Kwatery show', () => {
  assert.match(read('app.js'), /\{ pattern: \/\^#\\\/kandydat\\\/\(\?<id>\[\^\/\]\+\)\$\/, nav: 'main', tab: 'osada', part: \(\) => 'tavern', mount: mountCandidatePage \}/);
  const page = read('companion-page.js');
  assert.match(page, /export function mountCandidatePage\(container, \{ params \}\)/);
  for (const part of ['candidateGear(candidate)', 'skillsCard(candidate)', 'hireCard(candidate)', 'statsCard(candidate)']) assert.ok(page.includes(part), part);
  // A candidate gone from the Karczma (hired, or the week over) says so.
  assert.match(page, /t\('Tego kandydata nie ma już w Karczmie\.'\)/);
  assert.match(page, /href: TAVERN, text: t\('Do Karczmy'\)/);
});

test("in the simplified mode the candidate's Moc shows as its number, a hired one's as its Moc now (the code review, #370: it read „NaN”)", () => {
  const page = read('companion-page.js');
  // A candidate's `power` is a number (settlement.js), a hired one's { now, worn }.
  assert.match(page, /const powerNow = \(companion\) => \(typeof companion\.power === 'number' \? companion\.power : \(companion\.power\?\.now \?\? 0\)\);/);
  assert.match(page, /text: formatNumber\(powerNow\(companion\)\)/);
  assert.doesNotMatch(page, /formatNumber\(companion\.power\.now\)/);
});
