// The Krainy pod sztandarem (1200 A; the server's guild-lands.js;
// DECISIONS.md, "Krainy pod sztandarem"): a card of the Wojna tab
// (guild-war.js) with the week live, each land anyone explored this week
// with the guild's minutes there and whether it leads or chases, by how
// much and whom, and the lands under the guild's banner this week with
// their bonus; and the banner on a land's card for every player (bannerChip
// and bannerLine, screens/combat.js), from the banners the character's
// answer brings (state.landBanners). The words come with the answer
// (data/guilds.json, lands), in the page's language.

import { landArt, landBannerArt } from './art.js';
import { fill, h } from './dom.js';
import { formatMinutes } from './format.js';
import { howButton } from './how.js';
import { t } from './i18n.js';
import { call, state } from './state.js';

const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (whole, name) => (Object.hasOwn(vars, name) ? String(vars[name]) : whole));

// The words of a land's state for the guild: "Prowadzisz o 1 h 20 min
// przed [KK]", "Gonisz [KK]: brakuje 25 min", a tie won or lost by the
// older guild, or a land only the guild explored.
function stateText(land, texts) {
  const vars = { gap: formatMinutes(land.gap), tag: land.rival?.tag ?? '' };
  if (land.state === 'alone') return texts.alone;
  if (land.state === 'lead') return filled(land.gap > 0 ? texts.ahead : texts.tieWin, vars);
  return filled(land.gap > 0 ? texts.chase : texts.tieLose, vars);
}

// The guild's part of the minutes it and its rival spent there, in percent.
function share(land) {
  if (land.state === 'alone') return 100;
  const rival = land.state === 'lead' ? land.own - land.gap : land.own + land.gap;
  return Math.round((land.own / Math.max(1, land.own + rival)) * 100);
}

// A land as a tile: its own picture with the guild's time there, its name over it, and under it what the guild has
// there (`lines`); `look`: 'banner' for one under the guild's banner, with the banner in
// its corner, 'lead' or 'chase' in the week that runs.
function landTile(land, look, ...lines) {
  const scene = h('span', { class: 'land-tile-scene', 'aria-hidden': 'true' }, look === 'banner' ? h('span', { class: 'land-tile-banner' }, landBannerArt(30)) : h('span', { class: 'land-tile-time', text: formatMinutes(land.own) }));
  const art = landArt(land.id);
  if (art) scene.style.setProperty('--land-art', `url("${art}")`);
  return h('li', { class: `land-tile land-tile--${look}` }, scene, h('span', { class: 'land-tile-text' }, h('strong', { class: 'land-tile-name', text: land.name }), lines));
}

export function guildLandsCard() {
  const card = h('section', { class: 'stack guild-lands' }, h('p', { class: 'muted', text: t('Wczytywanie…') }));

  function render(answer) {
    const { texts } = answer;
    if (!answer.guild) {
      fill(card, h('h2', { class: 'card-title' }, landBannerArt(22), texts.title), h('p', { class: 'muted', text: texts.lead }));
      return;
    }
    const part = (title, ...content) => h('section', { class: 'card lands-part' }, h('h2', { class: 'lands-part-title', text: title }), content);
    fill(
      card,
      part(
        texts.week,
        answer.lands.length === 0
          ? h('p', { class: 'muted', text: texts.empty })
          : h(
              'ul',
              { class: 'land-tiles' },
              answer.lands.map((land) =>
                landTile(
                  land,
                  land.state === 'chase' ? 'chase' : 'lead',
                  h('span', { class: 'land-tile-bar', role: 'img', 'aria-label': filled(texts.yours, { minutes: formatMinutes(land.own) }) }, h('i', { style: { width: `${share(land)}%` } })),
                  h('span', { class: 'land-tile-state', text: stateText(land, texts) }),
                ),
              ),
            ),
      ),
      part(
        texts.banners,
        answer.banners.length === 0
          ? h('p', { class: 'muted', text: texts.noBanners })
          : [h('p', { class: 'lands-bonus', text: filled(texts.bonus, { bonus: texts.bonusPercent }) }), h('ul', { class: 'land-tiles' }, answer.banners.map((land) => landTile(land, 'banner')))],
      ),
      howButton({ label: texts.title, rules: texts.how }),
    );
  }

  call('GET', '/api/guild/lands')
    .then(render)
    .catch((error) => fill(card, h('p', { class: 'muted', text: error.message ?? t('Nie udało się wczytać krain.') })));
  return card;
}

// The banner over a land this week (state.landBanners), or null.
const bannerOf = (landId) => state.landBanners?.[landId] ?? null;
const ownBanner = (banner) => Boolean(banner && state.character?.guildTag && banner.tag === state.character.guildTag);

// The same tag alone, under a land's square of the condensed screens
// (explore-compact.js), or null.
export function bannerTag(landId) {
  const banner = bannerOf(landId);
  return banner && h('span', { class: `ex-land-tag${ownBanner(banner) ? ' ex-land-tag--own' : ''}`, title: banner.name, text: `[${banner.tag}]` });
}

// The banner's tag on a land's card, for every player: the guild's in a
// small flag, lit when it is the character's own guild's.
export function bannerChip(landId) {
  const banner = bannerOf(landId);
  if (!banner) return null;
  const words = state.content?.guildLands;
  const tip = words ? filled(words.chip, { name: banner.name, tag: banner.tag }) : `[${banner.tag}]`;
  return h(
    'span',
    { class: `chip land-banner-chip${ownBanner(banner) ? ' land-banner-chip--own' : ''}`, title: tip, 'aria-label': tip },
    landBannerArt(14),
    h('span', { text: `[${banner.tag}]` }),
  );
}

// The line over a land's places: whose banner stands there, and for the
// character's own guild, the bonus it gives.
export function bannerLine(landId) {
  const banner = bannerOf(landId);
  const words = state.content?.guildLands;
  if (!banner || !words) return null;
  const own = ownBanner(banner);
  return h(
    'p',
    { class: `land-banner-line${own ? ' land-banner-line--own' : ''}` },
    landBannerArt(18),
    h('span', { text: own ? filled(words.ownBanner, { bonus: words.bonusPercent }) : filled(words.otherBanner, { name: banner.name, tag: banner.tag }) }),
  );
}
