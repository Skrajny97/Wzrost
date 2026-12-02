// Podbój, the Ziemie Niczyje of the new Gildia (1415–1428; CONQUEST,
// features.js; data/guilds.json `conquest`; src/client/guild-conquest.js):
// the page's answer for the mock-ups the author rates before anything of it
// is built (DECISIONS.md, „Nowa Gildia: Podbój”). Its shape is the one the
// page will get; the character, its guild and its members are real, the
// territories, the rival guilds and their defenders made up (the MOCK_
// tables below), and the loot is the author's (1424 A), worked out at the
// character's level with the engine's own numbers: gold and resources as
// explorations give them, herbs, fish, crops and gems as the professions at
// its level. Nothing is saved, and the page answers every button with the
// words that this is a mock-up. Off, the route answers "not found".

import { beastAttackDamage, cropsPerHour, expectedExploration, fishPerHour, herbsPerHour, knownMinerals, mineralsPerHour, strikeHpGrowth } from '../engine/index.js';
import { content } from './content.js';
import { conquestOn } from './features.js';
import { guildPlayer } from './guild-trials.js';
import { ApiError, json } from './http.js';

const HOUR = 3600000;
const rules = () => content().guilds.conquest;

// The guilds holding the rest of the map, made up.
const MOCK_GUILDS = {
  wk: { tag: 'WK', name: 'Wilcza Kompania' },
  zb: { tag: 'ZB', name: 'Żmijowe Bractwo' },
  kr: { tag: 'KR', name: 'Kruki Rokity' },
  sw: { tag: 'SW', name: 'Synowie Welesa' },
  br: { tag: 'BR', name: 'Bractwo Runów' },
};
// Their defenders' echoes: names of the old Slavic kind, no player's.
const MOCK_ECHOES = {
  wk: [
    { name: 'Wszemir', classId: 'warrior', appearance: 'male', level: 163 },
    { name: 'Lubomira', classId: 'archer', appearance: 'female', level: 158 },
    { name: 'Dobrogniew', classId: 'mage', appearance: 'male', level: 151 },
  ],
  zb: [
    { name: 'Ostoja', classId: 'shadow', appearance: 'male', level: 149 },
    { name: 'Wierzchosława', classId: 'cleric', appearance: 'female', level: 147 },
    { name: 'Czcibor', classId: 'warrior', appearance: 'male', level: 140 },
  ],
  kr: [
    { name: 'Dziwisz', classId: 'mage', appearance: 'male', level: 171 },
    { name: 'Jarosława', classId: 'shadow', appearance: 'female', level: 166 },
    { name: 'Unisław', classId: 'archer', appearance: 'male', level: 160 },
  ],
  sw: [
    { name: 'Sieciech', classId: 'cleric', appearance: 'male', level: 155 },
    { name: 'Bożena', classId: 'warrior', appearance: 'female', level: 152 },
    { name: 'Wojsław', classId: 'mage', appearance: 'male', level: 150 },
  ],
  br: [
    { name: 'Lutomir', classId: 'archer', appearance: 'male', level: 144 },
    { name: 'Zbysława', classId: 'mage', appearance: 'female', level: 142 },
    { name: 'Gościrad', classId: 'shadow', appearance: 'male', level: 139 },
  ],
};
// The map with two copies of each kind (14 guilds of 3 active members or
// more, 1427 C): who holds each copy ('own', a MOCK_GUILDS key, or null for
// the System), for how many hours, the echoes the character's guild has
// broken and how much of its bar it has knocked off a guardian. The guild
// holds a Kopalnia and Łany (2 of 3), attacks the Ołtarz's guardian and
// challenges the Wilcza Kompania's Kuźnia.
const MOCK_TERRITORIES = [
  { kind: 'mine', copy: 1, holder: 'own', hours: 7.35 },
  { kind: 'mine', copy: 2, holder: 'wk', hours: 2.1 },
  { kind: 'forest', copy: 1, holder: 'zb', hours: 11.4 },
  { kind: 'forest', copy: 2, holder: null, bar: 0.86 },
  { kind: 'quarry', copy: 1, holder: 'br', hours: 20.5 },
  { kind: 'quarry', copy: 2, holder: null },
  { kind: 'forge', copy: 1, holder: 'wk', hours: 5.2, broken: 1 },
  { kind: 'forge', copy: 2, holder: 'kr', hours: 0.45 },
  { kind: 'altar', copy: 1, holder: null, bar: 0.61 },
  { kind: 'altar', copy: 2, holder: 'sw', hours: 15.8 },
  { kind: 'treasury', copy: 1, holder: 'kr', hours: 3.6 },
  { kind: 'treasury', copy: 2, holder: null },
  { kind: 'lake', copy: 1, holder: null },
  { kind: 'lake', copy: 2, holder: 'zb', hours: 9.9 },
  { kind: 'fields', copy: 1, holder: 'own', hours: 13.1 },
  { kind: 'fields', copy: 2, holder: null },
  { kind: 'obelisk', copy: 1, holder: 'sw', hours: 22.3 },
  { kind: 'obelisk', copy: 2, holder: null },
];
const MOCK_QUALIFYING = 14;
const MOCK_ATTACKS_LEFT = 2;
// A hold that ended yesterday, its chest waiting.
const MOCK_CHEST = { kind: 'treasury', copy: 1, hours: 24, endedHoursAgo: 15 };

// The inner region a character of `level` explores: the one whose levels
// hold it, past the last its last one (as tools/loot-flow.mjs).
function areaOf(level) {
  const { areas } = content();
  return areas.find((area) => area.minLevel <= level && level <= area.maxLevel) ?? areas.reduce((last, area) => (area.maxLevel > last.maxLevel ? area : last));
}

// An entry of a package: what it is, its id, its name and how many an hour.
const entry = (kind, id, name, count) => ({ kind, id, name, count });

// The rarest of a profession's goods known at `level`, then the others
// together, an hour of the profession at `level` times `share`.
function professionGoods(kind, list, perHour, level, share, others) {
  const known = list.filter((one) => one.level <= level);
  const rarest = known.slice(-3).reverse();
  const rest = known.slice(0, -3).reduce((sum, one) => sum + perHour(one, level, content()), 0) * share;
  return [...rarest.map((one) => entry(kind, one.id, one.name, perHour(one, level, content()) * share)), ...(rest > 0 ? [entry(kind, known[0].id, others, rest)] : [])];
}

// The loot of each kind for a member of `level` (class level `classLevel`):
// what an hour of holding brings and the bonus after bonusHours in a row
// (data/guilds.json conquest.package, 1424 A).
export function conquestLoot(level, classLevel) {
  const game = content();
  const loot = rules().package;
  const share = loot.minutes / 60;
  const run = expectedExploration(areaOf(level), level, 240, game, classLevel);
  const gold = (run.gold / 4) * share;
  const resources = (run.resources / 4) * share;
  const craft = Math.min(level, ...['herbalism', 'fishing', 'farming', 'mining'].map((id) => game.professionsById[id]?.maxLevel ?? level));
  const resource = (id) => game.resources.find((one) => one.id === id)?.name ?? id;
  const top = game.rarities.findIndex((rarity) => rarity.id === loot.topRarity);
  const rank = (id) => game.rarities.findIndex((rarity) => rarity.id === id);
  const gems = knownMinerals(craft, game).filter((mineral) => mineral.kind !== 'gem' || rank(mineral.rarity) <= top);
  const partsTotal = Object.values(loot.parts.weights).reduce((sum, weight) => sum + weight, 0);
  const region = game.regionsById[areaOf(level).regionId];
  const landMaterial = region?.areas
    .flatMap((area) => area.encounters.flatMap((encounter) => encounter.monsters))
    .map((id) => game.materialsByMonster[id])
    .find((material) => material && material.rarity === 'common');
  const scroll = (id) => (id === game.workshop.steadyScroll.id ? game.workshop.steadyScroll : game.workshop.scroll);
  const step = loot.bonus.rare.filter((one) => one.fromLevel <= level).at(-1) ?? loot.bonus.rare[0];
  const rareTotal = Object.values(step.rarities).reduce((sum, weight) => sum + weight, 0);
  const rare = Object.entries(step.rarities).map(([rarity, weight]) => ({ rarity, share: weight / rareTotal }));
  const best = (kind, list) => {
    const one = list.filter((good) => good.level <= craft).at(-1);
    return { items: [entry(kind, one.id, one.name, loot.bonus.best)] };
  };
  const words = rules().texts;
  return {
    mine: {
      hourly: gems.map((mineral) => entry('mineral', mineral.id, mineral.name, mineralsPerHour(mineral, craft, game) * share)),
      bonus: { rare },
    },
    forest: {
      hourly: [entry('resource', 'wood', resource('wood'), resources), ...professionGoods('herb', game.herbs, herbsPerHour, craft, share, words.otherHerbs)],
      bonus: best('herb', game.herbs),
    },
    quarry: { hourly: [entry('resource', 'stone', resource('stone'), resources / 2), entry('resource', 'iron-ore', resource('iron-ore'), resources / 2)], bonus: { hours: loot.bonus.hours } },
    forge: {
      hourly: Object.entries(loot.parts.weights).map(([id, weight]) => entry('part', id, game.partsById[id]?.name ?? id, (loot.parts.count * weight) / partsTotal)),
      bonus: { rare },
    },
    altar: { hourly: [entry('material', landMaterial?.id ?? null, words.landMaterials, loot.materials)], bonus: { rare } },
    treasury: { hourly: [entry('gold', 'gold', words.gold, gold)], bonus: { hours: loot.bonus.hours } },
    lake: { hourly: professionGoods('fish', game.fish, fishPerHour, craft, share, words.otherFish), bonus: best('fish', game.fish) },
    fields: { hourly: professionGoods('crop', game.crops, cropsPerHour, craft, share, words.otherCrops), bonus: best('crop', game.crops) },
    obelisk: {
      hourly: [entry('scroll', loot.scroll.id, scroll(loot.scroll.id).name, loot.scroll.perHour)],
      bonus: { items: [entry('scroll', loot.bonus.item, scroll(loot.bonus.item).name, 1)] },
    },
  };
}

// GET /api/guild/conquest: the map with its territories, the character's
// guild's part in it and the loot at the character's level, made up for
// the mock-ups where CONQUEST is on.
export async function getConquest(context) {
  if (!conquestOn()) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
  const { player, guild, db } = await guildPlayer(context);
  const now = context.now;
  const game = content();
  const { row } = player;
  const conquest = rules();
  const kinds = new Map(conquest.kinds.map((kind) => [kind.id, kind]));
  const members = guild
    ? (
        await db
          .prepare('SELECT c.id, c.name, c.class_id, c.appearance, c.skin, c.evolution, c.level FROM guild_members m JOIN characters c ON c.id = m.character_id WHERE m.guild_id = ? ORDER BY c.level DESC, c.id')
          .bind(guild.id)
          .all()
      ).results
    : [];
  // The guild's defenders: its three strongest (1426 A: those who dealt the
  // guardian the most, topped up with the strongest active members).
  const own = members.slice(0, conquest.defenders).map((member) => ({ name: member.name, classId: member.class_id, appearance: member.appearance, skin: member.skin, evolution: member.evolution, level: member.level, own: member.id === row.id }));
  const average = members.length > 0 ? Math.round(members.reduce((sum, member) => sum + member.level, 0) / members.length) : row.level;
  const guardianHp = (kind) => Math.round(Math.max(1, members.length) * kind.attacks * beastAttackDamage(average, game) * strikeHpGrowth(game));
  const territories = MOCK_TERRITORIES.map((mock) => {
    const kind = kinds.get(mock.kind);
    const holder = mock.holder === 'own' ? (guild ? { tag: guild.tag, name: guild.name, own: true } : null) : mock.holder ? { ...MOCK_GUILDS[mock.holder], own: false } : null;
    if (!holder) {
      const maxHp = guardianHp(kind);
      return { kind: mock.kind, copy: mock.copy, holder: null, guardian: { monsterId: kind.monster, name: game.monstersById[kind.monster]?.name ?? kind.monster, level: average, maxHp, hp: Math.round(maxHp * (mock.bar ?? 1)) } };
    }
    const since = now - Math.round(mock.hours * HOUR);
    const defenders = holder.own ? own : MOCK_ECHOES[mock.holder].map((echo, index) => ({ ...echo, broken: index < (mock.broken ?? 0) }));
    return {
      kind: mock.kind,
      copy: mock.copy,
      holder,
      since,
      endsAt: since + conquest.holdHours * HOUR,
      shieldUntil: since + conquest.protectionHours * HOUR,
      bonusAt: since + conquest.bonusHours * HOUR,
      defenders,
    };
  });
  const loot = conquestLoot(row.level, row.class_level);
  const treasury = loot[MOCK_CHEST.kind];
  return json({
    conquest: {
      level: row.level,
      guild: guild && { tag: guild.tag, name: guild.name },
      qualifying: MOCK_QUALIFYING,
      copies: Math.ceil(MOCK_QUALIFYING / conquest.guildsPerCopy),
      attacks: { left: MOCK_ATTACKS_LEFT, perDay: conquest.attacksPerDay },
      held: guild ? territories.filter((one) => one.holder?.own).length : 0,
      territories,
      loot,
      chests: guild
        ? [
            {
              kind: MOCK_CHEST.kind,
              copy: MOCK_CHEST.copy,
              hours: MOCK_CHEST.hours,
              endedAt: now - MOCK_CHEST.endedHoursAgo * HOUR,
              contents: treasury.hourly.map((one) => ({ ...one, count: one.count * (MOCK_CHEST.hours + (treasury.bonus.hours ?? 0)) })),
            },
          ]
        : [],
    },
  });
}
