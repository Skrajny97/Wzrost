// The door to the game's other servers (DECISIONS.md, „Serwer 1: własna baza
// i własny Worker za drzwiami”). Server 1 is this same code in a Worker and a
// database of its own (tools/servers.mjs), with no address: a request for it
// comes to the game's Worker as /api/s1/…, and goes on as it came, with its
// body, its headers and what Cloudflare says of it, through the binding
// `env.S1`, which a release makes where SERVERS in wrangler.jsonc is not "".
//
// So far one question goes through, GET /api/s1/health, by which a release
// checks that server 1 runs (tools/smoke-test.mjs). Everything else is "not
// found", as it is where there is no other server.

import { isAuthor } from './author.js';
import { getSession } from './sessions.js';

const SERVER = /^\/api\/s([1-9])(?=\/)/;

// The number of the server the address names (/api/s1/…), or undefined: this
// look is all that a request of the game itself pays for the door.
export const serverNamed = (path) => SERVER.exec(path)?.[1];

// On that very server (its PACE): the request by the address every part of
// the game knows, /api/health for /api/s1/health, and `url` with it.
export function withoutServer(request, url) {
  url.pathname = url.pathname.replace(SERVER, '/api');
  return new Request(url, request);
}

// On any other: that server's answer, or null, where nobody gets to it, not
// this player, or not with this question.
export async function throughDoor(server, request, env, url) {
  const there = env[`S${server}`];
  if (!env.SERVERS || !there || request.method !== 'GET' || url.pathname !== `/api/s${server}/health`) return null;
  return (await opensFor(request, env)) ? there.fetch(request) : null;
}

// SERVERS: "on" for everybody, "authors" for the author signed in, and a word
// it does not know for nobody.
async function opensFor(request, env) {
  if (env.SERVERS === 'authors') return isAuthor(env, (await getSession(env.DB, request, Date.now()))?.user);
  return env.SERVERS === 'on';
}
