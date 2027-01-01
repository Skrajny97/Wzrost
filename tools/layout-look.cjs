// The closer look of `tools/layout-check.cjs --sweep`, run in the page beside the
// check's own: words cut by a box or out of their frame, what is written in a
// field wider than the field, pictures at another shape than their own, a window
// past the screen or longer than it shows, what stays in its place past the
// screen's edges or under a phone's notch and home bar, and controls no finger
// reaches. `frame`: the open window's selector, or null for the whole page;
// `insets` and `reach`: as in tools/layout-sizes.cjs. Gives back findings of the
// check's own kind: { kind, where, text }, "cut" for what ends in "…".
async function lookCloser({ frame, reach, insets }) {
  const found = [];
  const label = (el) => {
    const id = el.id ? `#${el.id}` : '';
    const names = typeof el.className === 'string' && el.className.trim() ? `.${el.className.trim().split(/\s+/).slice(0, 2).join('.')}` : '';
    return `${el.tagName.toLowerCase()}${id}${names}`;
  };
  const add = (kind, el, text) => found.push({ kind, where: label(el), text });
  const kept = (make) => {
    const known = new Map();
    return (el) => {
      if (!known.has(el)) known.set(el, make(el));
      return known.get(el);
    };
  };
  const css = kept((el) => getComputedStyle(el));
  const box = kept((el) => el.getBoundingClientRect());
  const sheet = frame ? document.querySelector(frame) : null;
  // The Labirynt lies over the whole page (labyrinth.js).
  const top = sheet ?? document.querySelector('.lab-board') ?? document.body;
  const [vw, vh] = [document.documentElement.clientWidth, window.innerHeight];
  const inside = { top: 0, bottom: 0, left: 0, right: 0, ...insets };
  const place = (rect) => `${[rect.left, rect.top, rect.right, rect.bottom].map(Math.round).join(' ')} na ekranie ${vw}×${vh}`;
  const shown = (el) => box(el).width > 0 && box(el).height > 0 && !el.closest('[hidden], .sr-only, .visually-hidden') && el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  // What only decorates is no word of the game's; the orders' notes are read
  // out by the button over them (order-notes.js).
  const told = (el) => shown(el) && !el.closest('[aria-hidden="true"]:not(.order-face, .order-pay)');
  const words = (el) => `„${(el.textContent || el.getAttribute?.('aria-label') || el.name || '').trim().replace(/\s+/g, ' ').slice(0, 46)}”`;
  const scrolls = (style) => ['auto', 'scroll'].includes(style.overflowX) || ['auto', 'scroll'].includes(style.overflowY);

  // The box that cuts what lies in `el`: the narrowest of those round it which
  // neither show what runs past them nor scroll to it.
  function clipOf(el) {
    const clip = { left: -Infinity, top: -Infinity, right: Infinity, bottom: Infinity, by: null, meant: false };
    const open = { X: false, Y: false };
    for (let up = el; up; up = up.parentElement) {
      const style = css(up);
      const rect = box(up);
      // Meant to be cut: with "…", or fading out under a mask.
      if ((style.textOverflow === 'ellipsis' && style.overflowX !== 'visible') || (style.webkitLineClamp && style.webkitLineClamp !== 'none') || (style.maskImage && style.maskImage !== 'none' && style.overflowY !== 'visible')) clip.meant = true;
      for (const [axis, from, to] of [['X', 'left', 'right'], ['Y', 'top', 'bottom']]) {
        const overflow = style[`overflow${axis}`];
        if (open[axis] || overflow === 'visible' || style.display === 'inline') continue;
        if (overflow === 'auto' || overflow === 'scroll') {
          open[axis] = true;
          continue;
        }
        if (rect[from] > clip[from]) [clip[from], clip.by] = [rect[from], up];
        if (rect[to] < clip[to]) [clip[to], clip.by] = [rect[to], up];
      }
      if (up === top || style.position === 'fixed') break;
    }
    return clip;
  }
  const alpha = (colour) => {
    const parts = /rgba?\(([^)]+)\)/.exec(colour)?.[1].split(/[\s,/]+/).filter(Boolean) ?? [];
    return parts.length > 3 ? Number(parts[3]) : parts.length;
  };
  // A box one sees: with a line round it or a ground of its own.
  const framed = kept((el) => {
    const style = css(el);
    if (style.display === 'inline' || style.display === 'contents') return false;
    const lines = ['Left', 'Right', 'Top', 'Bottom'].filter((side) => parseFloat(style[`border${side}Width`]) > 0 && style[`border${side}Style`] !== 'none' && alpha(style[`border${side}Color`]) > 0.1);
    return lines.length >= 3 || alpha(style.backgroundColor) > 0.1;
  });

  const texts = document.createTreeWalker(top, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let node = texts.nextNode(); node; node = texts.nextNode()) {
    const el = node.parentElement;
    if (!node.textContent.trim() || !(el instanceof HTMLElement) || el.matches('option, script, style, textarea') || !told(el)) continue;
    // A fight's stage is shaken and drawn nearer by its camera (arena-fx.js).
    if (el.closest('.arena-stage')) continue;
    range.selectNodeContents(node);
    const lines = [...range.getClientRects()].filter((line) => line.width > 1 && line.height > 1);
    if (lines.length === 0) continue;
    const said = `„${node.textContent.trim().replace(/\s+/g, ' ').slice(0, 46)}”`;
    const clip = clipOf(el);
    // A name may end in "…"; a number without its end says something else (but
    // the top bar's, which takes its shorter form within a second).
    if (/^[+−-]?\d[\d\s.,/]*$/.test(node.textContent.trim()) && !el.closest('#topbar')) clip.meant = false;
    for (const line of lines) {
      const across = Math.max(0, clip.left - line.left) + Math.max(0, line.right - clip.right);
      const down = Math.max(0, clip.top - line.top) + Math.max(0, line.bottom - clip.bottom);
      const gone = across >= line.width - 1 || down >= line.height - 1;
      // A box of a pixel or two hides its words on purpose, for a reader aloud.
      if (gone && (clip.meant || !clip.by || box(clip.by).width <= 2 || box(clip.by).height <= 2 || down < line.height - 1)) continue;
      if (gone) add('hidden', el, `${said} za brzegiem ${label(clip.by)}`);
      else if (across > 2.5) add(clip.meant ? 'cut' : 'clipped', el, `${said} o ${Math.round(across)} px przez ${label(clip.by)}`);
      else if (down > line.height * 0.3) add(clip.meant ? 'cut' : 'clipped', el, `${said} o ${Math.round(down)} z ${Math.round(line.height)} px wysokości przez ${label(clip.by)}`);
      else continue;
      break;
    }
    // Out of the nearest frame round it; a label hung on a picture is not in one, and a
    // frame that cuts its words with "…" is listed above, as a cut.
    for (let up = el; up && up !== top && !scrolls(css(up)); up = up.parentElement) {
      if (framed(up)) {
        if (css(up).textOverflow === 'ellipsis' && css(up).overflowX !== 'visible') break;
        const rect = box(up);
        const past = Math.max(
          ...lines.map((line) => {
            const across = Math.max(line.right - rect.right, rect.left - line.left);
            const down = Math.max(line.bottom - rect.bottom, rect.top - line.top);
            return across > 2 ? across : down > Math.max(3, line.height * 0.25) ? down : 0;
          }),
        );
        if (past > 0) add('frame', el, `${said} wychodzi o ${Math.round(past)} px poza ${label(up)}`);
        break;
      }
      const style = css(up);
      if (['absolute', 'fixed'].includes(style.position) || style.transform !== 'none' || style.overflowX !== 'visible') break;
    }
  }

  const pen = document.createElement('canvas').getContext('2d');
  for (const el of top.querySelectorAll('input:not([type="range"], [type="checkbox"], [type="radio"], [type="file"], [type="hidden"], [type="password"]), select')) {
    const written = el.matches('select') ? el.selectedOptions[0]?.textContent.trim() : el.value || el.placeholder;
    if (!written || !shown(el)) continue;
    const style = css(el);
    pen.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    pen.letterSpacing = style.letterSpacing === 'normal' ? '0px' : style.letterSpacing;
    // (Of a field as wide as its words, clientWidth is that of the words.)
    const sides = ['paddingLeft', 'paddingRight', 'borderLeftWidth', 'borderRightWidth'].reduce((sum, side) => sum + parseFloat(style[side]), 0);
    const room = el.offsetWidth - sides;
    const wide = pen.measureText(written).width;
    // (A field's own hint may end in "…".)
    if (wide > room + 1.5) add(!el.value && style.textOverflow === 'ellipsis' ? 'cut' : 'field', el, `„${written.slice(0, 46)}”: ${Math.round(wide)} px w polu na ${Math.round(room)}`);
  }

  for (const el of top.querySelectorAll('img')) {
    const style = css(el);
    if (!el.complete || !el.naturalWidth || style.objectFit !== 'fill' || !shown(el)) continue;
    const width = el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const height = el.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    const right = (height * el.naturalWidth) / el.naturalHeight;
    // (Its own size is told in whole pixels, few of them for a picture drawn
    // small for a screen of many.)
    if (Math.min(width, height) >= 12 && Math.abs(width - right) > Math.max(1.5, right * 0.045, width / el.naturalWidth)) add('squashed', el, `${Math.round(width)}×${Math.round(height)} z ${el.naturalWidth}×${el.naturalHeight}: ${el.src.split('/').pop()}`);
  }

  if (sheet) {
    const rect = box(sheet);
    if (rect.top < -1 || rect.bottom > vh + 1 || rect.left < -1 || rect.right > vw + 1) add('window', sheet, place(rect));
    // (What runs past a window that shows it all is lost only past the screen.)
    const lost = css(sheet).overflowY === 'visible' ? rect.top + sheet.scrollHeight - vh : sheet.scrollHeight - sheet.clientHeight;
    if (lost > 2 && !scrolls(css(sheet))) add('window', sheet, `${sheet.scrollHeight} px w ${sheet.clientHeight} px, bez przewijania`);
  }
  // The tabs on the edges stick out on purpose, and the round chat button may
  // still be gliding to its place.
  for (const el of document.querySelectorAll('body *')) {
    if (!(el instanceof HTMLElement) || css(el).position !== 'fixed' || css(el).pointerEvents === 'none' || el.matches('canvas, dialog, .chat-bubble, .guide-shade') || el.closest('.edge-tabs') || !shown(el)) continue;
    const rect = box(el);
    if (rect.left < -2 || rect.right > vw + 2 || rect.top < -2 || rect.bottom > vh + 2) add('offscreen', el, place(rect));
    else if (insets && el.matches('button, a, .toast') && (rect.left < inside.left - 2 || rect.right > vw - inside.right + 2 || rect.top < inside.top - 2 || rect.bottom > vh - inside.bottom + 2)) add('notch', el, place(rect));
  }

  // The main button of a column that scrolls by itself on a computer, under its
  // edge as the screen opens: nothing says that there is more below (the
  // Wieże's "Wejdź"; the author, 28.12.2026: „nic nie da się kliknąć”).
  if (document.documentElement.dataset.layout === 'desktop') {
    for (const el of top.querySelectorAll('main .button--system')) {
      if (!told(el)) continue;
      let list = el.parentElement;
      while (list && !(['auto', 'scroll'].includes(css(list).overflowY) && list.scrollHeight > list.clientHeight + 2)) list = list.parentElement;
      if (!list || list.contains(top) || list.scrollTop > 0) continue;
      if (box(el).top > Math.min(vh, box(list).bottom) - 10) add('below', el, `${words(el)}: ${place(box(el))}`);
    }
  }

  if (reach) {
    const root = document.documentElement;
    const before = { behavior: root.style.scrollBehavior, x: window.scrollX, y: window.scrollY, sheet: sheet?.scrollTop ?? 0 };
    root.style.scrollBehavior = 'auto';
    const controls = [...top.querySelectorAll('button, a[href], input:not([type="hidden"]), select, textarea, summary, [role="tab"], [role="button"]')].filter(
      (el) => told(el) && !el.disabled && css(el).pointerEvents !== 'none' && !el.matches('.top-button, .chat-bubble') && !el.closest('[inert], details:not([open]) > :not(summary)'),
    );
    // The round buttons float where the player puts them (the chat, the guild's help).
    const good = (el, hit) => hit && (el.contains(hit) || hit.closest('.chat-bubble, .guild-help-bubble') !== null || hit.closest('label')?.control === el || hit.closest('a, button, summary, label') === el || (el.matches('input') && el.parentElement.contains(hit)));
    // What a finger would hit on the control, in its middle and at its sides, or
    // at another height of it (`down`); of a link broken over two lines, on the
    // longer of its parts.
    const hits = (el, down = 0.5) => {
      const rect = [...el.getClientRects()].sort((a, b) => b.width - a.width)[0] ?? el.getBoundingClientRect();
      return [0.5, 0.2, 0.8]
        .map((share) => [rect.left + rect.width * share, rect.top + rect.height * down])
        .filter(([x, y]) => x >= 0 && y >= 0 && x < vw && y < vh)
        .map(([x, y]) => document.elementFromPoint(x, y));
    };
    // The nearest box round it that scrolls by itself, inside the window or page.
    const listOf = (el) => {
      for (let up = el.parentElement; up && up !== top && up !== document.body; up = up.parentElement) if (['auto', 'scroll'].includes(css(up).overflowY) && up.scrollHeight > up.clientHeight + 2) return up;
      return null;
    };
    // On a long screen of the same rows, every few of them.
    const every = Math.max(1, Math.ceil(controls.length / 130));
    for (const el of controls.filter((_, at) => at % every === 0)) {
      el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
      const rect = el.getBoundingClientRect();
      const middle = rect.top + rect.height / 2;
      if (insets && (middle > vh - inside.bottom || middle < inside.top)) add('notch', el, `${words(el)}: ${place(rect)}`);
      let hit = hits(el);
      // Under a bar in the middle of the screen, it may be free higher or lower:
      // in the list of its own that it lies in (the chat's column on a
      // computer), and then with the whole window or page.
      const whole = sheet && sheet.scrollHeight > sheet.clientHeight + 2 ? sheet : window;
      for (const mover of [listOf(el), whole]) {
        if (!mover) continue;
        const field = mover === window || mover === sheet ? { top: 0, height: vh } : mover.getBoundingClientRect();
        for (const share of [0.3, 0.15, 0.7]) {
          if (hit.some((one) => good(el, one))) break;
          const now = el.getBoundingClientRect();
          mover.scrollBy({ top: now.top + now.height / 2 - field.top - field.height * share, behavior: 'instant' });
          hit = [...hits(el), ...hit];
        }
      }
      // Things of one kind may lie in part one on another, as the Labirynt's rooms.
      const kin = hit[0]?.closest(`.${el.classList[0]}`);
      if (el.classList[0] && kin && kin.parentElement === el.parentElement) hit = [...hits(el, 0.25), ...hits(el, 0.75), ...hit];
      if (!hit.some((one) => good(el, one))) add('reach', el, hit[0] ? `${words(el)} pod ${label(hit[0])}` : `${words(el)}: ${place(rect)}`);
    }
    window.scrollTo(before.x, before.y);
    if (sheet) sheet.scrollTop = before.sheet;
    root.style.scrollBehavior = before.behavior;
  }

  // One of each kind of thing is enough.
  const seen = new Set();
  return found.filter(({ kind, where, text }) => {
    const key = `${kind} ${where} ${kind === 'cut' ? text : ''}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

module.exports = { lookCloser };
