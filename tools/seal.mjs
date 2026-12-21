// @ts-check
// Sealed lines for the public logs of the census workflows (#539). The
// repository and its Actions logs are public, so a census prints only
// groups of at least 3 characters. A form with fewer (one Król Nawii on the
// Arena, the author, 21.12.2026: „Król Nawii jest dalej zdecydowanie za
// mocny, na Arenie wygrywa z o wiele silniejszymi przeciwnikami”) is a
// player's own: its numbers go out sealed, encrypted to the public key in
// tools/census-seal.pem (RSA-OAEP with SHA-256 around an AES-256-GCM key),
// so only the session that keeps the private key can read them. A new
// session makes its own pair and puts its public key in that file.

import { constants, createCipheriv, publicEncrypt, randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';

const KEY = new URL('./census-seal.pem', import.meta.url);

/**
 * The text as sealed lines: "ZAPIECZĘTOWANE <label> i/n: <part>", parts of
 * at most 2000 characters of one base64 string (the wrapped key, the IV, the
 * tag and the data, joined by dots). Without the key file: nothing.
 * @param {string} label
 * @param {string} text
 * @returns {string[]}
 */
export function sealed(label, text) {
  if (!existsSync(KEY)) return [];
  const key = randomBytes(32);
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  const wrapped = publicEncrypt({ key: readFileSync(KEY, 'utf8'), padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' }, key);
  const all = [wrapped, iv, cipher.getAuthTag(), data].map((part) => part.toString('base64')).join('.');
  const parts = all.match(/.{1,2000}/g) ?? [];
  return parts.map((part, index) => `ZAPIECZĘTOWANE ${label} ${index + 1}/${parts.length}: ${part}`);
}
