// The legal pages with what the iPhone app and „Autorski Wgląd” change on
// them, put among the site's files as the game is deployed
// (.github/workflows/deploy.yml), from legal/iphone and legal/insight. Until
// then today's pages stay as they are in src/client.
//
//   node tools/legal-pages.mjs [--env test]
//
// The switches are in wrangler.jsonc, for the game and the test version each:
// - IPHONE_TEXTS "<announced>/<in force>", e.g. "2027-01-06/2027-01-20": the
//   day of the deployment that announces the changes, and the day the changed
//   points of the Regulamin apply, at least 14 days later (its point 10).
//   Empty: nothing shows (3274 B). It is one of its own, apart from
//   APPLE_SIGN_IN, APNS and PAYMENTS_APP, because those go on earlier, for
//   the author's own trial of the app.
//   From the first day the Polityka, the help and the page on deleting an
//   account have their new words, and the Regulamin lists its new points
//   under its date; a deployment from the second day on puts them in place.
//   The list stays true meanwhile, so nothing hangs on that deployment.
// - PAYMENTS_APP: with it, or with the changes announced, the purchase terms
//   of the iPhone app are there (zakupy-iphone.html, purchases-iphone.html).
//   Selling to everyone, not only the author, needs the changes announced.
// - INSIGHT "on": the terms of „Autorski Wgląd” are there (autorski-wglad.html,
//   authors-insight.html), with their numbers from data/insight.json and
//   data/payments.json, and the Polityka and the page on deleting an account
//   name it. What they say of a month's item comes with the first one there is.

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = new URL('../', import.meta.url);
const NOTICE_DAYS = 14;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const ENGLISH = new Set(['terms', 'privacy', 'purchases', 'support', 'delete-account', 'authors-insight']);

const time = (day) => {
  const at = DAY.test(day ?? '') ? Date.parse(`${day}T00:00:00Z`) : NaN;
  if (Number.isNaN(at) || new Date(at).toISOString().slice(0, 10) !== day) throw new Error(`IPHONE_TEXTS: "${day ?? ''}" to nie data (RRRR-MM-DD).`);
  return at;
};
const written = (day, english) =>
  new Date(time(day)).toLocaleDateString(english ? 'en-GB' : 'pl-PL', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' }) + (english ? '' : ' r.');

// The two days, or null where nothing is announced.
export function textDays(value) {
  const text = String(value ?? '').trim();
  if (!text) return null;
  const [announced, inForce, ...rest] = text.split('/');
  if (rest.length > 0 || time(inForce) - time(announced) < NOTICE_DAYS * 86400000) throw new Error(`IPHONE_TEXTS: zmiany Regulaminu wchodzą co najmniej ${NOTICE_DAYS} dni po ogłoszeniu.`);
  return { announced, inForce };
}

// `old` for `next` on a page that has it once; anything else stops the
// deployment, as the page has changed since the change was written.
function put(html, old, next, page, list = 'legal/iphone/changes.json') {
  const parts = html.split(old);
  if (parts.length !== 2) throw new Error(`${page}.html: „${old.slice(0, 80)}” jest na stronie ${parts.length - 1} razy, a ma być raz. Popraw ${list}.`);
  return parts.join(next);
}

// Map of page → HTML of those that differ from src/client on the day `today`.
export function legalPages({ insight, ...asked }) {
  const pages = iphonePages(asked);
  return asked.vars.INSIGHT === 'on' ? withInsight(pages, asked.page, insight) : pages;
}

// The terms of „Autorski Wgląd” with the numbers it is sold by, and the other
// pages, as they are by now, with its name on them.
function withInsight(pages, page, { rules, limits, changes, own }) {
  for (const name of ['autorski-wglad', 'authors-insight']) {
    const english = ENGLISH.has(name);
    const price = (rules.price / 100).toFixed(2);
    const values = {
      date: written(rules.termsVersion, english),
      price: english ? price : price.replace('.', ','),
      days: rules.days,
      points: rules.pointsPerDay,
      total: rules.days * rules.pointsPerDay,
      withdrawal: rules.withdrawalDays,
      grace: rules.graceDays,
      limit: limits.monthlyLimit / 100,
      limitDays: limits.limitDays,
    };
    const html = own(name).replace(/\{thing:([^{}]*)\}/g, (_, text) => (rules.months.length > 0 ? text : ''));
    pages.set(name, html.replace(/\{(\w+)\}/g, (whole, key) => {
      if (!Object.hasOwn(values, key)) throw new Error(`legal/insight/${name}.html: nieznane ${whole}.`);
      return values[key];
    }));
  }
  for (const [name, list] of Object.entries(changes)) {
    if (name === '$comment') continue;
    pages.set(
      name,
      list.reduce((html, one) => put(html, one.old, one.new, name, 'legal/insight/changes.json'), pages.get(name) ?? page(name)),
    );
  }
  return pages;
}

function iphonePages({ vars, today, changes, page, own }) {
  const days = textDays(vars.IPHONE_TEXTS);
  const shown = days && time(today) >= time(days.announced) ? days : null;
  const selling = Boolean(vars.PAYMENTS_APP);
  if (selling && vars.PAYMENTS_APP_FOR !== 'authors' && !shown) throw new Error('PAYMENTS_APP sprzedaje wszystkim, a zmiany w regulaminach nie są ogłoszone (IPHONE_TEXTS).');
  const pages = new Map();
  if (selling || shown) for (const name of ['zakupy-iphone', 'purchases-iphone']) pages.set(name, own(name));
  if (!shown) return pages;
  const dated = (text, name) => text.replaceAll('{announced}', written(shown.announced, ENGLISH.has(name))).replaceAll('{inForce}', written(shown.inForce, ENGLISH.has(name)));
  for (const [name, list] of Object.entries(changes.pages)) {
    pages.set(
      name,
      list.reduce((html, one) => put(html, one.old, dated(one.new, name), name), page(name)),
    );
  }
  const inForce = time(today) >= time(shown.inForce);
  for (const [name, terms] of Object.entries(changes.terms)) {
    let html = page(name);
    // Checked on both days, so that a change to the page shows at once.
    let changed = put(put(html, terms.gone, '', name), terms.date.old, dated(terms.date.new, name), name);
    for (const { old, new: next } of terms.points) changed = put(changed, `<li>${old}</li>`, `<li>${next}</li>`, name);
    if (inForce) html = changed;
    else {
      const list = terms.points.map(({ point, new: next }) => `      <li><strong>${terms.point.replace('{point}', point)}</strong> ${next}</li>\n`).join('');
      html = put(html, terms.gone, `${terms.gone}\n    <h2>${dated(terms.heading, name)}</h2>\n    <p>${terms.lead}</p>\n    <ul>\n${list}    </ul>\n    <p>${terms.after}</p>\n`, name);
    }
    pages.set(name, html);
  }
  return pages;
}

// wrangler.jsonc without its comments and last commas.
export const settings = (text) => JSON.parse(text.replace(/("(?:\\.|[^"\\])*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (_, string) => string ?? '').replace(/("(?:\\.|[^"\\])*")|,(?=\s*[}\]])/g, (_, string) => string ?? ''));

// The switches of the game, or of an environment of wrangler.jsonc ("test").
export function varsOf(env = null) {
  const config = settings(readFileSync(new URL('wrangler.jsonc', ROOT), 'utf8'));
  return (env ? config.env[env] : config).vars;
}

export const files = {
  changes: JSON.parse(readFileSync(new URL('legal/iphone/changes.json', ROOT), 'utf8')),
  page: (name) => readFileSync(new URL(`src/client/${name}.html`, ROOT), 'utf8'),
  own: (name) => readFileSync(new URL(`legal/iphone/${name}.html`, ROOT), 'utf8'),
  insight: {
    rules: JSON.parse(readFileSync(new URL('data/insight.json', ROOT), 'utf8')),
    limits: JSON.parse(readFileSync(new URL('data/payments.json', ROOT), 'utf8')),
    changes: JSON.parse(readFileSync(new URL('legal/insight/changes.json', ROOT), 'utf8')),
    own: (name) => readFileSync(new URL(`legal/insight/${name}.html`, ROOT), 'utf8'),
  },
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const config = settings(readFileSync(new URL('wrangler.jsonc', ROOT), 'utf8'));
  const env = process.argv[2] === '--env' ? process.argv[3] : null;
  // The day in Poland, where the game's days change.
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Warsaw' });
  try {
    const pages = legalPages({ vars: (env ? config.env[env] : config).vars, today, ...files });
    for (const [name, html] of pages) writeFileSync(new URL(`src/client/${name}.html`, ROOT), html);
    console.log(pages.size > 0 ? `Strony prawne nowe albo zmienione: ${[...pages.keys()].join(', ')}.` : 'Strony prawne bez zmian.');
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
