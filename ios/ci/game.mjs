// The game for the simulator's tests (.github/workflows/ios.yml), as
// `wrangler dev` runs it, but without watching the files for changes: on a
// Mac each of the ten thousand pictures is then an open file, and the server
// never gets ready.
//
//   node ios/ci/game.mjs <key> <certificate>

import { unstable_startWorker } from 'wrangler';

const [key, certificate] = process.argv.slice(2);
const game = await unstable_startWorker({
  config: 'wrangler.jsonc',
  dev: { watch: false, remote: false, inspector: false, logLevel: 'warn', server: { hostname: '127.0.0.1', port: 8787, secure: true, httpsKeyPath: key, httpsCertPath: certificate } },
});
await game.ready;
console.log('Gra gotowa.');
