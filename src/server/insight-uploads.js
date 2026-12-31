// The author's own pictures in „Autorski Wgląd” as they come from his phone and go out to
// the page (insight-pictures.js).

import { BUG_IMAGE, imageType } from './bugs.js';
import { ApiError, json, readForm } from './http.js';
import { requireInsight } from './insight.js';
import { noPicture } from './insight-pictures.js';
import { authorOnly, requireInsider } from './insight-talks.js';

const DAY = 24 * 3600000;
// The longest side of a picture as the page sends it, with room to spare.
const LONGEST = 4000;
const tooLarge = () => new ApiError(413, 'image_too_large', 'Ten obrazek jest za duży: może mieć najwyżej 1 MB.');
const notAnImage = () => new ApiError(400, 'invalid_image', 'Ten plik nie jest obrazkiem. Wybierz JPG, PNG albo WebP.');

// Sent and never shown, or no longer: nothing names it a day after it came.
const unused = (db, now) =>
  db
    .prepare(
      `DELETE FROM insight_pictures WHERE created_at < ?
         AND NOT EXISTS (SELECT 1 FROM insight_votes v WHERE instr(v.choices, insight_pictures.id) > 0 OR instr(v.scene, insight_pictures.id) > 0)
         AND NOT EXISTS (SELECT 1 FROM insight_post_pictures p JOIN chat_messages m ON m.id = p.post_id AND m.hidden_at IS NULL WHERE instr(p.picture, insight_pictures.id) > 0)`,
    )
    .bind(now - DAY);

// POST /api/insight/pictures, a form with `image`, `width` and `height`: one picture of the
// author's, at most 1 MB, which the page has made smaller. Comes back as it is to be named.
export async function sendPicture(context) {
  const who = await requireInsider(context);
  authorOnly(who);
  const form = await readForm(context.request, BUG_IMAGE.form, tooLarge());
  const file = form.get('image');
  if (file === null || typeof file === 'string' || file.size === 0) throw notAnImage();
  if (file.size > BUG_IMAGE.most) throw tooLarge();
  const data = await file.arrayBuffer();
  const type = imageType(new Uint8Array(data, 0, Math.min(12, data.byteLength)));
  const [width, height] = ['width', 'height'].map((side) => Number(form.get(side)));
  if (!type || ![width, height].every((side) => Number.isInteger(side) && side > 0 && side <= LONGEST)) throw notAnImage();
  const id = crypto.randomUUID().replaceAll('-', '');
  await who.db.batch([unused(who.db, who.now), who.db.prepare('INSERT INTO insight_pictures (id, type, data, created_at) VALUES (?, ?, ?, ?)').bind(id, type, data, who.now)]);
  return json({ picture: `phone/${id}-${width}x${height}` }, 201);
}

// GET /api/insight/picture?id=<id>: the picture itself, for an <img>. Opened on its own it
// is a picture and nothing more (the CSP).
export async function showPicture(context) {
  requireInsight();
  const id = new URL(context.request.url).searchParams.get('id') ?? '';
  const picture = /^[0-9a-f]{32}$/.test(id) ? await context.env.DB.prepare('SELECT type, data FROM insight_pictures WHERE id = ?').bind(id).first() : null;
  if (!picture) throw noPicture();
  // D1 gives a BLOB as an array of bytes.
  return new Response(new Uint8Array(picture.data), {
    headers: {
      'Content-Type': picture.type,
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    },
  });
}
