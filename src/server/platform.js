// The iPhone app (ios/; DECISIONS.md, „Aplikacja na iPhone’a”): which
// requests come from it, and what the game leaves out there. The app puts
// X-Insight-App on each of its requests (ios/Insight/GameServer.swift). A
// header can be forged, so it only ever shows less: nothing is given for it.
//
// Apple's rules for its store: Punkty Systemu are sold in the app only
// through Apple (3.1.1), no code brings anything there (3.1.1), and the app
// speaks of no other phone, shop or way of paying (2.3.10). So for the app
// the payments of the web and of Google Play and the gift codes do not
// exist (payments.js, gift-codes.js), and the „Co nowego?” and the FAQ come
// without the lines that speak of them (news.js, faq.js). The same account
// has all of it in a browser, as before.
//
// Kept apart for each request, as its language is (i18n.js); outside a
// request (the cron) it is no app.

import { AsyncLocalStorage } from 'node:async_hooks';

const storage = new AsyncLocalStorage();
const IOS = /^ios\/\d{1,6}$/;

export const iosApp = () => storage.getStore() === true;
export const runOnPlatform = (request, task) => storage.run(IOS.test(request.headers.get('X-Insight-App') ?? ''), task);

// The words of other shops, phones and ways of paying, and of the codes, in
// the game's texts in both languages.
export const ELSEWHERE = /Google Play|Google Pay\b|Usług\p{L}* Google|Skle\p{L}* Play|Play Store|Play Console|Stripe|BLIK|Apple Pay|Android|Chrome|Samsung Internet|kod\p{L}* podarunkow|gift code/iu;

const said = (parts, join) => {
  const kept = parts.filter((part) => !ELSEWHERE.test(part));
  return kept.some((part) => part.trim() !== '') ? kept.join(join) : null;
};
const sentences = (line) => said(line.split(/(?<=[.!?”"])\s+(?=[\p{Lu}„"])/u), ' ');

// A text of several lines as the app shows it: of a line with such words only
// the sentences without them, and null when nothing is left. `whole`: such
// a line goes whole, where its sentences belong together (an entry of „Co
// nowego?”, a point of news each).
export function forIos(text, { whole = false } = {}) {
  if (!ELSEWHERE.test(text)) return text;
  const lines = text.split('\n').map((line) => (ELSEWHERE.test(line) ? (whole ? null : sentences(line)) : line));
  return said(lines.filter((line) => line !== null), '\n');
}

// An entry's title: „Wersja 0.6.58: Insight w Sklepie Play” is „Wersja
// 0.6.58” in the app.
export const titleForIos = (title) => forIos(title) ?? forIos(title.split(':')[0]);

// The System's word on a name it changed (refused-names.js), written once
// for the character with the rules it broke: in the app they are the game's.
export const noticeForIos = (notice) => (iosApp() && notice ? notice.replace('zasady Google Play', 'zasady gry').replace('the Google Play rules', 'the game’s rules') : notice);
