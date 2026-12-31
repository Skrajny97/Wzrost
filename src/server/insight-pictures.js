// The author's own pictures in „Autorski Wgląd” (insight.js; DECISIONS.md, „Obrazki z
// telefonu w Autorskim Wglądzie”; the author, 31.12.2026: „dodaj także opcję dodawania
// obrazków z telefonu dla mnie do Autorskiego Wglądu w głosowania i w ogóle, żeby ludzie
// wiedzieli później nad jakimi skórkami głosują”): in his votes, by the choices and over
// them (insight-votes.js), and under his posts (insight-talks.js).
//
// A picture is sent first, by itself, and then named by what shows it, as
// "phone/<id>-<width>x<height>": the page knows its size before it comes, and its address
// is one nobody can guess, given only to those who read the talks. It never changes, so a
// phone keeps it. The numbers are in data/insight-talks.json. How one comes in and goes out
// is in insight-uploads.js: the talks and the votes, which that needs, need this.

import { ApiError } from './http.js';

const PICTURE = /^phone\/([0-9a-f]{32})-([1-9]\d{0,3})x([1-9]\d{0,3})$/;

export const fromPhone = (value) => typeof value === 'string' && PICTURE.test(value);
export const noPicture = () => new ApiError(400, 'invalid_art', 'Nie ma takiego obrazka.');

// Refused unless every picture named is here.
export async function allHere(db, pictures) {
  const ids = [...new Set(pictures.map((one) => PICTURE.exec(one)?.[1] ?? ''))];
  if (ids.length === 0) return;
  const here = await db.prepare('SELECT COUNT(*) AS count FROM insight_pictures WHERE id IN (SELECT value FROM json_each(?))').bind(JSON.stringify(ids)).first('count');
  if (here !== ids.length) throw noPicture();
}

// The pictures under a post `m`, in their order, as JSON.
export const UNDER_POST = '(SELECT json_group_array(p.picture) FROM (SELECT picture FROM insight_post_pictures WHERE post_id = m.id ORDER BY place) p)';

// Puts the pictures under the post whose number `post` gives, in SQL, where `when` holds.
export const putUnder = (db, pictures, { post, when, binds = [] }) =>
  db.prepare(`INSERT INTO insight_post_pictures (post_id, place, picture) SELECT ${post}, key, value FROM json_each(?) WHERE ${when}`).bind(JSON.stringify(pictures), ...binds);
