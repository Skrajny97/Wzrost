// What the iPhone app changes on the legal pages (tools/legal-pages.mjs,
// legal/iphone): nothing before the announcement, then the new words, and
// the Regulamin's points at least 14 days after it. On today's real pages,
// so a sentence changed there and not in legal/iphone shows here.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { files, legalPages, settings, textDays } from '../tools/legal-pages.mjs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const plain = (html) => html.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]*>/g, '');
const DAYS = '2027-01-10/2027-01-25';
const on = (today, vars = { IPHONE_TEXTS: DAYS }) => legalPages({ vars, today, ...files });
const OWN = ['zakupy-iphone', 'purchases-iphone'];

test('before the announcement nothing shows, whatever else is on', () => {
  assert.equal(on('2027-02-01', {}).size, 0);
  assert.equal(on('2027-02-01', { IPHONE_TEXTS: '', APPLE_SIGN_IN: 'on', APNS: 'on' }).size, 0);
  assert.equal(on('2027-01-09').size, 0);
  // The author's own trial of buying: the terms he buys by, and nothing more.
  assert.deepEqual([...on('2027-02-01', { PAYMENTS_APP: 'app-store', PAYMENTS_APP_FOR: 'authors' }).keys()], OWN);
});

test('selling to everyone needs the changes announced, and the Regulamin its 14 days', () => {
  assert.throws(() => on('2027-01-09', { PAYMENTS_APP: 'app-store', PAYMENTS_APP_FOR: '', IPHONE_TEXTS: DAYS }), /nie są ogłoszone/);
  assert.ok(on('2027-01-10', { PAYMENTS_APP: 'app-store', PAYMENTS_APP_FOR: '', IPHONE_TEXTS: DAYS }).has('zakupy-iphone'));
  assert.deepEqual(textDays('2027-01-06/2027-01-20'), { announced: '2027-01-06', inForce: '2027-01-20' });
  for (const wrong of ['2027-01-06/2027-01-19', '2027-01-06', '6.01.2027/20.01.2027', '2027-02-30/2027-04-01', `${DAYS}/x`]) assert.throws(() => textDays(wrong), /IPHONE_TEXTS/, wrong);
});

test('the switches in wrangler.jsonc go together, in the game and on the test version', () => {
  const config = settings(read('wrangler.jsonc'));
  for (const vars of [config.vars, config.env.test.vars]) assert.doesNotThrow(() => legalPages({ vars, today: textDays(vars.IPHONE_TEXTS)?.announced ?? '2027-01-01', ...files }));
  assert.equal(typeof config.vars.IPHONE_TEXTS, 'string');
  // Before the list of the files, in both deployments.
  assert.equal(read('.github/workflows/deploy.yml').match(/node tools\/legal-pages\.mjs( --env test)?\n[\s\S]{0,900}?node tools\/client-manifest\.mjs/g).length, 2);
});

test('announced: every page has its new words, and the Regulamin keeps its points and lists the new ones', () => {
  const pages = on('2027-01-10');
  assert.deepEqual([...pages.keys()].sort(), [...OWN, 'delete-account', 'pomoc', 'privacy', 'prywatnosc', 'purchases', 'regulamin', 'support', 'terms', 'usun-konto', 'zakupy'].sort());
  for (const [name, html] of pages) {
    assert.ok(!/[{}]/.test(html), name);
    for (const tag of ['li', 'p', 'ul', 'ol', 'strong', 'a', 'h2']) assert.equal(html.match(new RegExp(`<${tag}[ >]`, 'g'))?.length, html.match(new RegExp(`</${tag}>`, 'g'))?.length, `${name}: <${tag}>`);
  }
  assert.match(pages.get('prywatnosc'), /Obowiązuje od 10 stycznia 2027 r\.</);
  assert.match(pages.get('privacy'), /In force from 10 January 2027\.</);
  for (const [name, words, heading, date] of [
    ['regulamin', 'Konto może założyć osoba, która ma co najmniej 16 lat', 'Zmiany od 25 stycznia 2027 r.', 'Obowiązuje od 15 grudnia 2026 r.'],
    ['terms', 'An account may be made by a person aged 16 or over', 'Changes from 25 January 2027', 'In force from 15 December 2026.'],
  ]) {
    const html = pages.get(name);
    assert.ok(html.includes(date) && html.includes(`<li>${words}.</li>`) && html.includes(`<h2>${heading}</h2>`), name);
    for (const { old, new: next } of files.changes.terms[name].points) assert.ok(html.includes(old) && html.includes(`</strong> ${next}</li>`));
  }
});

test('in force: the new points in place of the old, and no word of the change', () => {
  const pages = on('2027-01-25');
  for (const [name, date] of [
    ['regulamin', 'Obowiązuje od 25 stycznia 2027 r.'],
    ['terms', 'In force from 25 January 2027.'],
  ]) {
    const html = pages.get(name);
    assert.deepEqual(html.match(/<p class="doc-date">.*<\/p>/g), [`<p class="doc-date">${date}</p>`]);
    assert.ok(!html.includes(files.changes.terms[name].lead));
    for (const { old, new: next } of files.changes.terms[name].points) assert.ok(html.includes(`<li>${next}</li>`) && !html.includes(`<li>${old}</li>`));
  }
  assert.equal(pages.get('prywatnosc'), on('2027-01-10').get('prywatnosc'));
});

test('a sentence changed on the page and not here stops the deployment, on either day', () => {
  const { old } = files.changes.terms.regulamin.points[2];
  for (const today of ['2027-01-10', '2027-01-25']) assert.throws(() => legalPages({ vars: { IPHONE_TEXTS: DAYS }, today, ...files, page: (name) => files.page(name).replace(old, 'Inaczej.') }), /regulamin\.html.*0 razy/s);
});

test('the iPhone’s purchase terms: of its version, in both languages, with no other store or way of paying', () => {
  const { appTermsVersion, packs, monthlyLimit } = JSON.parse(read('data/payments.json'));
  for (const [name, other, lang, word] of [
    [OWN[0], OWN[1], 'pl', 'Poproś o zwrot'],
    [OWN[1], OWN[0], 'en', 'Ask for a refund'],
  ]) {
    const html = files.own(name);
    const text = plain(html);
    const date = new Date(`${appTermsVersion}T00:00:00Z`).toLocaleDateString(lang === 'pl' ? 'pl-PL' : 'en-GB', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' });
    assert.ok(text.includes(date), date);
    assert.ok(html.includes(`<html lang="${lang}">`) && html.includes(`href="/${other}"`) && html.includes('noindex'));
    assert.ok(!/Google|Stripe|Android|Play Store|Sklep\w* Play|przeglądar|browser|BLIK/i.test(text), name);
    assert.ok(!/href="\/(zakupy|purchases|)"/.test(html), name);
    assert.ok(text.includes(word) && text.includes('Apple Distribution International Ltd.'));
    for (const pack of packs) assert.ok(text.includes(String(pack.points)) && text.includes((pack.price / 100).toFixed(2).replace('.', lang === 'pl' ? ',' : '.')));
    assert.ok(text.includes(String(monthlyLimit / 100)));
  }
  // The button's English name is the game's own.
  assert.equal(JSON.parse(read('data/en/strings.json'))['Poproś o zwrot'], 'Ask for a refund');
  assert.match(read('src/client/screens/shop-points-app.js'), /href: '\/zakupy-iphone', 'data-href-en': '\/purchases-iphone'/);
  // Linked besides only from today's purchase terms and the help.
  const pages = on('2027-01-10');
  assert.deepEqual([...pages].filter(([name, html]) => !OWN.includes(name) && /-iphone"/.test(html)).map(([name]) => name).sort(), ['pomoc', 'purchases', 'support', 'zakupy']);
});

test('the Polityka says what the game does: no words of the chat to Apple', () => {
  const pages = on('2027-01-10');
  assert.match(pages.get('prywatnosc'), /która postać ją napisała, bez treści wiadomości/);
  assert.match(pages.get('privacy'), /only which character wrote it, without the message/);
  assert.match(read('src/server/apns.js'), /body: bare \?\? body/);
  assert.match(read('src/server/apns.js'), /MAX_DEVICES = 10;/);
  assert.match(read('src/server/apns.js'), /KEPT_SECONDS = 6 \* 3600;/);
});
