// @ts-check
// The game's films (src/client/video) in the parts a phone asks for. Safari on
// an iPhone plays a film only from a server that gives it in parts: it asks for
// the first two bytes (`Range: bytes=0-1`) and then for the rest, and the server
// of the static files always gives the whole file (the film of the Wigilia,
// 24.12.2026; tools/film-check.mjs shows it on Apple's simulators). So these
// files alone come through the game's server (run_worker_first in
// wrangler.jsonc), a part of the file read as it comes, never kept whole.

/**
 * The part of a file of `size` bytes that a Range header asks for: null for
 * the whole one (no header, several parts, another unit), `none` where the
 * file has no such part.
 * @param {string | null} header
 * @param {number} size
 * @returns {{ start: number, end: number, none?: undefined } | { none: true } | null}
 */
export function partOf(header, size) {
  const [, from, to] = /^bytes=(\d*)-(\d*)$/.exec(header ?? '') ?? [];
  if (from === undefined || (from === '' && to === '')) return null;
  // "-500" asks for the last 500 bytes, "500-" for all from the 500th.
  const start = from === '' ? Math.max(0, size - Number(to)) : Number(from);
  const end = from === '' || to === '' ? size - 1 : Math.min(Number(to), size - 1);
  return start <= end ? { start, end } : { none: true };
}

/**
 * The bytes of a stream from `start` to `end`, both with, read as the phone
 * takes them; the rest is not waited for.
 * @param {ReadableStream<Uint8Array>} stream
 * @param {number} start
 * @param {number} end
 */
function cut(stream, start, end) {
  const reader = stream.getReader();
  let at = 0;
  const part = new ReadableStream({
    async pull(controller) {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) return controller.close();
        const began = at;
        at += value.byteLength;
        if (at <= start) continue;
        controller.enqueue(value.subarray(Math.max(0, start - began), Math.min(value.byteLength, end + 1 - began)));
        if (at > end) {
          controller.close();
          await reader.cancel();
        }
        return;
      }
    },
    cancel: (reason) => reader.cancel(reason),
  });
  // A Worker says the length of what it streams only through this one.
  const Fixed = /** @type {any} */ (globalThis).FixedLengthStream;
  if (!Fixed) return part;
  const { readable, writable } = new Fixed(end - start + 1);
  // A phone that has left in the middle: nothing to do.
  part.pipeTo(writable).catch(() => {});
  return readable;
}

// The films' sizes by their ETag: the store of the static files does not say
// how long a file is, so it is read through once by each copy of the server.
/** @type {Map<string, number>} */
const sizes = new Map();

/**
 * @param {Response} file
 * @param {() => Promise<Response>} again The same file once more.
 */
async function sizeOf(file, again) {
  const said = Number(file.headers.get('Content-Length'));
  if (said > 0) return said;
  const tag = file.headers.get('ETag') ?? '';
  const known = sizes.get(tag);
  if (known) return known;
  const reader = (await again()).body?.getReader();
  let size = 0;
  for (let piece = await reader?.read(); piece && !piece.done; piece = await reader?.read()) size += piece.value.byteLength;
  if (tag) sizes.set(tag, size);
  return size;
}

/**
 * @param {Request} request
 * @param {{ ASSETS: { fetch: (request: Request) => Promise<Response> } }} env
 */
export async function giveFilm(request, env) {
  const asking = new Headers(request.headers);
  asking.delete('Range');
  asking.delete('If-Range');
  const file = await env.ASSETS.fetch(new Request(request.url, { method: request.method, headers: asking }));
  if (file.status !== 200) return file;
  const headers = new Headers(file.headers);
  headers.set('Accept-Ranges', 'bytes');
  const range = request.headers.get('Range');
  // A part of a film begun before, only while it is the same film.
  const begun = request.headers.get('If-Range');
  if (!range || !file.body || (begun && begun !== file.headers.get('ETag'))) return new Response(file.body, { status: 200, headers });
  const size = await sizeOf(file, () => env.ASSETS.fetch(new Request(request.url)));
  const part = partOf(range, size);
  if (!part) return new Response(file.body, { status: 200, headers });
  headers.delete('Content-Length');
  if (part.none) {
    await file.body.cancel();
    headers.set('Content-Range', `bytes */${size}`);
    return new Response(null, { status: 416, headers });
  }
  headers.set('Content-Range', `bytes ${part.start}-${part.end}/${size}`);
  headers.set('Content-Length', String(part.end - part.start + 1));
  return new Response(cut(file.body, part.start, part.end), { status: 206, headers });
}
