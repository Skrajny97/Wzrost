// Watches that the page's joined files came (tools/build-client.mjs; only the
// page that goes out has this script): right as a new version is put up, a
// place that serves the page may not have its script or its stylesheet yet.
// The page then loads again by itself, a little later each time, and after a
// few tries it leaves that to the player.
(() => {
  const KEY = 'insight-again';
  const TRIES = 5;
  const kept = {
    read() {
      try {
        return Number(sessionStorage.getItem(KEY)) || 0;
      } catch {
        return TRIES;
      }
    },
    write(count) {
      try {
        if (count) sessionStorage.setItem(KEY, String(count));
        else sessionStorage.removeItem(KEY);
      } catch {
        // Without the browser's store the page does not load again by itself.
      }
    },
  };
  addEventListener('load', () => {
    const style = document.querySelector('link[rel="stylesheet"]');
    // app.js says on the page that it runs.
    if (document.documentElement.hasAttribute('data-started') && style?.sheet) {
      kept.write(0);
      return;
    }
    const tries = kept.read();
    if (tries < TRIES) {
      kept.write(tries + 1);
      setTimeout(() => location.reload(), 1000 * (tries + 1));
      return;
    }
    const again = document.querySelector('#retry-button');
    if (!again) return;
    again.hidden = false;
    again.addEventListener('click', () => location.reload());
  });
})();
