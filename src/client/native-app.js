// The game in its iPhone app (ios/): the app carries the page's own files and
// shows them at insight://app, so the page has no server at its own address.
// What it needs from outside goes through the app (ios/Insight/Bridge.swift):
// the server's API, the share sheet, the clipboard, the phone's taps
// (haptics) and its notifications. The app puts `insightNative` on the page
// before its first script: { platform: 'ios', build, version, site, push,
// signIn, store }.
// Everywhere else (a browser, the app from the Sklep Play) it is not there,
// and every function here does what the page always did.

const native = globalThis.insightNative ?? null;

export const inIosApp = () => native?.platform === 'ios';

// The app's answer to one of its messages (Bridge.swift, `type`). Rejects
// where the app refuses it.
const ask = (type, message = {}) => globalThis.webkit.messageHandlers.insight.postMessage({ type, ...message });

// For what is only a nicety: never an error, null without the app.
const tell = (type, message) => (inIosApp() ? ask(type, message).catch(() => null) : Promise.resolve(null));

// The styles of the app alone (styles.css, .ios-app), and whether the page is
// scrolled: only then does anything pass under the notch. With the keyboard
// up the phone moves the whole page higher (`raised`), its fixed parts too.
if (inIosApp() && globalThis.document) {
  const { classList, style } = document.documentElement;
  classList.add('ios-app');
  let raised = 0;
  const moved = () => {
    const now = Math.round(globalThis.visualViewport?.offsetTop ?? 0);
    if (now !== raised) style.setProperty('--ios-raised', `${(raised = now)}px`);
    classList.toggle('ios-app--scrolled', scrollY + now > 8);
  };
  addEventListener('scroll', moved, { passive: true });
  for (const event of ['scroll', 'resize']) globalThis.visualViewport?.addEventListener(event, moved);
}

const base64 = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

// A FormData with a file ("Zgłoś błąd" with a screenshot) as plain parts:
// a file's bytes do not reach the app any other way.
async function parts(form) {
  const list = [];
  for (const [name, value] of form.entries()) {
    list.push(typeof value === 'string' ? { name, value } : { name, filename: value.name, type: value.type, base64: await base64(value) });
  }
  return list;
}

// fetch() for the server's API. In the app the app itself sends the request
// and keeps the session's cookie, which the page never sees; without a
// connection it rejects, as fetch() does.
export async function apiFetch(path, options = {}) {
  if (!inIosApp()) return fetch(path, options);
  const { method = 'GET', headers = {}, body } = options;
  const answer = await ask('api', { method, path, headers, ...(body instanceof FormData ? { form: await parts(body) } : typeof body === 'string' && { body }) });
  return new Response([204, 205, 304].includes(answer.status) ? null : answer.body, { status: answer.status, headers: { 'Content-Type': answer.contentType || 'application/json' } });
}

// The game's address for links given to other people: the site's, also in
// the app, whose own address opens nowhere else.
export const siteOrigin = () => native?.site ?? location.origin;

// Words put on the clipboard. Rejects where the phone refuses it.
export const copyText = (text) => (inIosApp() ? ask('copy', { text }) : navigator.clipboard.writeText(text));

// The phone's sheet with the ways to send a link.
export const canShare = () => inIosApp() || typeof navigator.share === 'function';
export const shareLink = ({ title, text, url }) => (inIosApp() ? tell('share', { text, url }) : navigator.share({ title, text, url }).catch(() => {}));

// A short tap of the phone: 'light' for something picked up, 'success' for a
// hit or a reward, 'failure' for a miss. Android's browsers take the length
// of a buzz instead (`pattern`, in ms); Safari on an iPhone has neither.
export function haptic(kind, pattern) {
  if (inIosApp()) tell('haptic', { kind });
  else if (pattern !== undefined) navigator.vibrate?.(pattern);
}

// The page drew its first screen: the app takes its launch picture away.
export const screenShown = () => tell('shown');

// The language the page shows, for the app's own words ("Brak połączenia").
export const tellLanguage = (language) => tell('language', { language });

// Which of the game's servers the page plays on (server.js): the news of another
// one the app shows over the game, as the page tells only of its own. A build of
// the app from before two servers does not know the message, and nothing comes
// of it.
export const tellServer = (server) => tell('server', { server });

// Whether a newer version of the game waits to be loaded. The app compares
// its files with the server's (client-manifest.json), fetches those that
// changed and answers true once the whole new set is on the phone, so a
// reload of the page never mixes two versions.
export const newVersionReady = async () => (await tell('update')) === true;

// The phone's notifications, only in a build of the app that has them
// (`push`): 'on', 'off' or 'denied' (refused in the iPhone's settings).
export const nativePush = () => native?.push === true;
export const pushState = () => tell('push-state');
export const askForPush = () => tell('push-ask');
export const stopNativePush = () => tell('push-stop');
export const openPhoneSettings = () => tell('phone-settings');

// Signing in with Google or Apple in the phone's own way, only in a build of
// the app that has it (`signIn`): resolves to what the server trades for a
// session (native-sign-in.js), or to { result } when there is nothing.
export const offersNativeSignIn = () => native?.signIn === true;
export const nativeSignIn = (kind, message) => tell(`sign-in-${kind}`, message);

// Apple's shop, only in a build of the app that has it (`store`;
// apple-billing.js): the packs with Apple's prices, a purchase of one for an
// order's mark, those the server has not credited yet, one it has (Apple
// then stops bringing it up), and Apple's sheet to ask for the money back.
export const offersStore = () => native?.store === true;
export const storeOffers = async () => (await tell('store-offers')) ?? [];
export const storeBuy = async (product, order) => (await tell('store-buy', { product, order })) ?? { result: 'failed' };
export const storeUnfinished = async () => (await tell('store-unfinished')) ?? [];
export const storeFinish = (transaction) => tell('store-finish', { transaction });
export const storeRefund = (transaction) => tell('store-refund', { transaction });
