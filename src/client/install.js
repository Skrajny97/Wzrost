// The game as an app. Insight is in the Sklep Play (the author, 8.12.2026:
// „zmienić zainstaluj jako aplikację na właśnie "Pobierz ze Sklepu Play"”),
// so on Android and on a computer the button, "Pobierz ze Sklepu Play",
// opens the game's page there. An iPhone has no Sklep Play: there the button
// stays "Zainstaluj jako aplikację" and shows how to add the game to the
// home screen by hand, as Safari has no install dialog. Once the game runs
// as an app (the one from the Sklep Play or one added to the home screen),
// the button is gone.

import { h, icon } from './dom.js';
import { t } from './i18n.js';
import { inIosApp } from './native-app.js';
import { openSheet, toast } from './ui.js';

// The game's page in the Sklep Play (data/payments.json, play.package).
export const PLAY_STORE = 'https://play.google.com/store/apps/details?id=com.insightrpg.app';

// Chrome on Android would offer its own bar to install the browser version;
// the button points to the Sklep Play instead, so the bar is held back.
window.addEventListener('beforeinstallprompt', (event) => event.preventDefault());

window.addEventListener('appinstalled', () => {
  for (const element of document.querySelectorAll('.install-block, .install-button')) element.remove();
  toast(t('Zainstalowano. Grę otworzysz ikoną Insight na ekranie głównym.'));
});

// The app from the Sklep Play opens the game with its package as the
// referrer, besides running it in a window of its own. Only its own
// package: Chrome opened from a link in another app (Discord, Messenger)
// has that app's package there. The iPhone app says so itself.
export function runsAsApp() {
  return (
    inIosApp() ||
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    navigator.standalone === true ||
    document.referrer.startsWith('android-app://com.insightrpg.app')
  );
}

export const onIphone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const inAppBrowser = () => /FBAN|FBAV|FB_IAB|Instagram|Messenger|Line\/|TikTok|Snapchat/i.test(navigator.userAgent);

// The button, or null when the game already runs as an app.
export function installButton() {
  if (runsAsApp()) return null;
  if (onIphone()) {
    return h(
      'button',
      { type: 'button', class: 'button button--world install-button', onClick: showGuide },
      icon('install', { size: 22 }),
      t('Zainstaluj jako aplikację'),
    );
  }
  return h(
    'a',
    { class: 'button button--world install-button', href: PLAY_STORE, target: '_blank', rel: 'noopener' },
    icon('store-play', { size: 22 }),
    t('Pobierz ze Sklepu Play'),
  );
}

// The button with a line on what it gives, for the start screen.
export function installBlock() {
  const button = installButton();
  const hint = onIphone() ? t('Gra otworzy się z ikony na ekranie głównym, na pełnym ekranie.') : t('Aplikacja na Androida: to samo konto i ten sam postęp co w przeglądarce.');
  return button && h('div', { class: 'install-block' }, button, h('p', { class: 'install-hint', text: hint }));
}

// How to add the game to an iPhone's home screen. In the newer Safari
// "Udostępnij" sits in the page menu: the little lines by the address (a
// tester looked for "…" in vain).
function showGuide() {
  const steps = [
    'Otwórz grę w Safari i stuknij „Udostępnij”: kwadrat ze strzałką w górę. Jeśli go nie widać, najpierw stuknij kreseczki obok adresu strony (czasem są to trzy kropki „…”).',
    'Przewiń listę i wybierz „Do ekranu początkowego” albo „Dodaj do ekranu początkowego”.',
    'Stuknij „Dodaj”. Na ekranie pojawi się ikona Insight.',
  ];
  openSheet(
    h('h2', { class: 'sheet-title', text: t('Zainstaluj grę') }),
    h('p', { class: 'sheet-text', text: t('Gra otworzy się z ikony na ekranie głównym, na pełnym ekranie, bez paska przeglądarki.') }),
    inAppBrowser() &&
      h('p', { class: 'sheet-text install-warning', text: t('Gra jest otwarta w innej aplikacji. Najpierw wybierz w jej menu „Otwórz w przeglądarce”.') }),
    h(
      'ol',
      { class: 'install-steps' },
      steps.map((step) => h('li', { text: t(step) })),
    ),
    h('p', { class: 'sheet-text install-note', text: t('Jeśli gra jest już zainstalowana, otwórz ją ikoną Insight na ekranie głównym.') }),
  );
}
