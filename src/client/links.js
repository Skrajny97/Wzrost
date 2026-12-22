// Links in texts the author writes: the admin's chat messages
// (src/server/chat.js, ADMIN_LINK) and the "Co nowego?" entries (news.js).
// A label in square brackets with its address in round ones shows as the
// label, a bare address as itself, each opening in a new card; only http(s).
// An address of the game itself opens in place. The parts come back as text
// and links, for h()'s children.

import { h } from './dom.js';
import { siteOrigin } from './native-app.js';

// As the server reads them (ADMIN_LINK); the chat's counter counts a
// labelled one as its label (chat-length.js).
export const LINKED = /\[([^[\]]{1,80})\]\((https?:\/\/[^\s()]{1,500})\)|(https?:\/\/[^\s()]{1,500})/giu;

export function linkedText(text, className = 'chat-link') {
  const parts = [];
  let at = 0;
  const link = (url, words) =>
    url.origin === siteOrigin() && url.hash.startsWith('#/')
      ? h('a', { class: className, href: url.hash, text: words })
      : h('a', { class: className, href: url.href, target: '_blank', rel: 'noopener noreferrer', text: words });
  for (const found of text.matchAll(LINKED)) {
    const [whole, label, labelled, bare] = found;
    const address = labelled ?? bare;
    let safe = null;
    try {
      const url = new URL(address);
      if (url.protocol === 'https:' || url.protocol === 'http:') safe = url;
    } catch {
      safe = null;
    }
    if (found.index > at) parts.push(text.slice(at, found.index));
    parts.push(safe ? link(safe, label ?? bare) : whole);
    at = found.index + whole.length;
  }
  if (at < text.length) parts.push(text.slice(at));
  return parts;
}

// A question of the FAQ named in a chat message, "FAQ #12": the server makes
// it of the question's address (src/server/chat.js, FAQ_ADDRESS), so anyone
// can send it, and it leads to the question (screens/faq.js).
const FAQ_MARK = /\bFAQ #(\d{1,9})\b/g;
export const namesFaq = (text) => text.search(FAQ_MARK) >= 0;
export function faqMarks(text, className = 'chat-link') {
  const parts = [];
  let at = 0;
  for (const found of text.matchAll(FAQ_MARK)) {
    if (found.index > at) parts.push(text.slice(at, found.index));
    parts.push(h('a', { class: className, href: `#/faq/${found[1]}`, text: found[0] }));
    at = found.index + found[0].length;
  }
  if (at < text.length) parts.push(text.slice(at));
  return parts;
}

// A text of several lines the author wrote (an entry of "Co nowego?", an
// answer of the FAQ): a line beginning with "- " is a point of a list, any
// other line a paragraph of its own, with its addresses as links (the
// author, 14.11.2026: the testers' link went out of the frame).
export function writtenText(body) {
  const blocks = [];
  let list = null;
  for (const line of body.split('\n')) {
    const text = line.trim();
    if (!text) {
      list = null;
    } else if (text.startsWith('- ')) {
      if (!list) {
        list = h('ul', { class: 'news-points' });
        blocks.push(list);
      }
      list.append(h('li', {}, linkedText(text.slice(2), 'news-link')));
    } else {
      list = null;
      blocks.push(h('p', { class: 'news-text' }, linkedText(text, 'news-link')));
    }
  }
  return blocks;
}
