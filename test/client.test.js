// The page has no build step, so a typo in a file name or an import would only
// show up in the browser. These checks catch it earlier: every client module
// must parse, and every relative import must name an existing file and export.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative } from 'node:path';
import { test } from 'node:test';

const CLIENT = new URL('../src/client/', import.meta.url).pathname;

function modules(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return modules(path);
    return entry.name.endsWith('.js') ? [path] : [];
  });
}

const files = modules(CLIENT);

test('every client module parses', () => {
  for (const file of files) {
    const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
    assert.equal(result.status, 0, `${relative(CLIENT, file)}: ${result.stderr}`);
  }
});

// A function declared twice in one function's body is no error in
// JavaScript: the later one silently replaces the earlier, so every call of
// the first goes to the second (skill-fx.js had two starfall(): the Lodowa
// nawałnica's stars of ice called the fourth forms' star rain and threw,
// 26.11.2026). Checked with TypeScript's parser, scope by scope.
test('no client module declares a function twice in one scope', () => {
  const ts = createRequire(import.meta.url)('typescript');
  const twice = [];
  for (const file of files) {
    const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
    const visit = (node) => {
      if (node.statements) {
        const seen = new Map();
        for (const statement of node.statements) {
          if (!ts.isFunctionDeclaration(statement) || !statement.name) continue;
          const line = source.getLineAndCharacterOfPosition(statement.getStart()).line + 1;
          const name = statement.name.text;
          if (seen.has(name)) twice.push(`${relative(CLIENT, file)}: ${name}() at lines ${seen.get(name)} and ${line}`);
          else seen.set(name, line);
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  assert.deepEqual(twice, []);
});

test('relative imports name existing files and exports', () => {
  const importPattern = /import\s*\{([^}]*)\}\s*from\s*'(\.{1,2}\/[^']+)'/g;
  for (const file of files) {
    const source = readFileSync(file, 'utf8');
    for (const [, names, target] of source.matchAll(importPattern)) {
      const path = join(dirname(file), target);
      assert.ok(existsSync(path), `${relative(CLIENT, file)} imports a missing file ${target}`);
      const exported = readFileSync(path, 'utf8');
      for (const name of names.split(',').map((part) => part.trim().split(/\s+as\s+/)[0]).filter(Boolean)) {
        const escaped = name.replace(/\$/g, '\\$');
        const pattern = new RegExp(
          `export\\s+(?:async\\s+)?(?:function|const|let|class)\\s+${escaped}(?![\\w$])|export\\s*\\{[^}]*(?:^|[\\s,])${escaped}(?:[\\s,]|$)[^}]*\\}`,
          'm',
        );
        assert.match(exported, pattern, `${relative(CLIENT, file)} imports "${name}", which ${target} does not export`);
      }
    }
  }
});

// The phone's setting for less motion used to stop the narrator's camera and
// parchment on the author's phone; the game's own switch decides (motion.js).
test("animations follow the game's switch, not the phone's setting", () => {
  for (const file of [...files, join(CLIENT, 'styles.css')]) {
    assert.doesNotMatch(readFileSync(file, 'utf8'), /prefers-reduced-motion/, `${relative(CLIENT, file)} follows the phone's setting`);
  }
});

test('index.html loads the entry module and the screens it needs exist', () => {
  const html = readFileSync(join(CLIENT, 'index.html'), 'utf8');
  assert.match(html, /<script type="module" src="\/app\.js"><\/script>/);
  for (const id of ['view-loading', 'view-auth', 'view-create', 'view-game', 'topbar', 'screen', 'nav-main', 'nav-character', 'sheet', 'toast']) {
    assert.match(html, new RegExp(`id="${id}"`), `index.html has no #${id}`);
  }
});

test('every inner region has its picture', async () => {
  const { areaArtIds } = await import('../src/client/area-art.js');
  const { SPRITES } = await import('../src/client/art.js');
  const regions = JSON.parse(readFileSync(new URL('../data/regions.json', import.meta.url), 'utf8'));
  // A land still being made (`soon`) is not in the game yet, and its places
  // get their pictures with its creatures.
  const areas = regions.filter((region) => !region.soon).flatMap((region) => region.areas.map((area) => area.id));
  // Its drawn scene (art.js), or a vector one for a place still without it.
  assert.deepEqual(areas.filter((id) => !SPRITES.areas.ids.includes(id) && !areaArtIds.includes(id)), []);
});

test('a camp building whose entrance faces away from its path is mirrored towards it', async () => {
  const art = await import('../src/client/camp-art.js');
  // The author: "Tartak trzeba obrócić o 90 stopni by był zwrócony w stronę
  // ścieżki, tak samo wszystkie inne budowle, wejścia w strone ścieżek".
  const turned = (id, level) => art.plotMarkup(id, { level }).includes('transform="matrix(-1 0 0 1 100 0)"');
  for (const level of [1, 5, 9]) assert.ok(turned('sawmill', level), `the Tartak at level ${level}`);
  assert.ok(turned('loot-shed', 5) && turned('quarters', 1) && turned('scrap-bench', 5) && turned('craft-table', 5));
  assert.ok(art.mirrored('quarters', 2) && !art.mirrored('quarters', 3));
  assert.ok(!turned('anvil', 9) && !turned('quarry', 5) && !turned('mine', 5) && !turned('campfire', 5) && !turned('scrap-bench', 9));
  // A plot nobody has built on yet shows the same turn in grey.
  assert.ok(turned('sawmill', 0));
});

// Nothing of the Warownia goes into the game without its art (CLAUDE.md):
// while one of its buildings lacks the picture of one of its looks (three,
// or as many as its `looks` name), FORTRESS is on in no deployment.
test("the Warownia's buildings wait for their pictures: FORTRESS stays off until they have them", async () => {
  const { SPRITES } = await import('../src/client/art.js');
  const all = JSON.parse(readFileSync(new URL('../data/buildings.json', import.meta.url), 'utf8'));
  const looks = (building) => Math.max(...(building.looks ?? [1, 2, 3]));
  const pictured = (building) => Array.from({ length: looks(building) }, (_, index) => `${building.id}-${index + 1}`).every((id) => SPRITES.camp.ids.includes(id));
  const waiting = all.filter((building) => building.fortress && !pictured(building)).map((building) => building.id);
  const config = readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8');
  if (waiting.length > 0) assert.ok(!/"FORTRESS"\s*:\s*"on"/.test(config), `FORTRESS on without the pictures of ${waiting.join(', ')}`);
});

test('every building has its picture and a plot on the camp board, apart from the others', async () => {
  const art = await import('../src/client/camp-art.js');
  const every = JSON.parse(readFileSync(new URL('../data/buildings.json', import.meta.url), 'utf8'));
  // The camp's and the Osada's buildings have their drawings too, for a
  // picture not loaded; the Warownia's have their pictures (the test above).
  const all = every.filter((building) => !building.fortress);
  const buildings = all.map((building) => building.id);
  assert.deepEqual(buildings.filter((id) => !art.campArtIds.includes(id)), []);
  // The board without the Osada has the camp's own buildings; the taller one
  // with it the Osada's too (the Kwatery), and the Warownia's board all of
  // them with the Warownia's seven. Both of these have one more shape, with a
  // band for the Chata and its larger plot.
  for (const tall of [false, true, 'fortress', 'home', 'fortress-home']) {
    const plots = art.campPlots(tall);
    const [walls, house] = [String(tall).startsWith('fortress'), String(tall).endsWith('home')];
    const on = every.filter((building) => (tall || !building.settlement) && (walls || !building.fortress)).map((building) => building.id);
    if (house) on.push('house');
    assert.deepEqual([on.filter((id) => !plots[id]), Object.keys(plots).filter((id) => !on.includes(id))], [[], []]);
    // Plots stay on the board and their pictures do not overlap.
    const boxes = on.map((id) => {
      const { x, y, scale = 1 } = plots[id];
      const [width, height] = [art.PLOT_WIDTH * scale, art.PLOT_HEIGHT * scale];
      return { id, left: x - width / 2, right: x + width / 2, top: y - height / 2, bottom: y + height / 2 };
    });
    for (const box of boxes) {
      assert.ok(box.left >= 0 && box.right <= art.BOARD_WIDTH && box.top >= 0 && box.bottom <= art.boardHeight(tall), `${box.id} leaves the board`);
    }
    for (const [i, a] of boxes.entries()) {
      for (const b of boxes.slice(i + 1)) {
        const apart = a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;
        assert.ok(apart, `${a.id} overlaps ${b.id}${tall ? ` on the board ${tall === true ? 'with the Osada' : tall}` : ''}`);
      }
    }
    // The Skrzynia Konta and the Kamień węgielny have places of their own there.
    const free = [art.chestSpot(tall), tall && art.cornerstoneSpot(tall)].filter(Boolean);
    for (const spot of free) assert.ok(boxes.every((box) => spot.x <= box.left || spot.x >= box.right || spot.y <= box.top || spot.y >= box.bottom), `${tall}: ${JSON.stringify(spot)}`);
    assert.equal(new Set(free.map(({ x, y }) => `${x},${y}`)).size, free.length);
    // What one comes to tap stands over what works by itself (the author, 29.12.2026),
    // the campfire in the middle aside, but on the lowest board, all of it in sight.
    if (!tall) continue;
    const TAPPED = ['house', 'quarters', 'training-yard', 'system-altar', 'greenhouse', 'armory', 'watchtower', 'craft-table', 'anvil', 'scrap-bench'];
    const rows = (ids) => ids.filter((id) => plots[id]).map((id) => plots[id].y);
    const [tapped, alone] = [rows(TAPPED), rows(on.filter((id) => id !== 'campfire' && !TAPPED.includes(id)))];
    // The Kowadło stands by the Chata's side, half a row over the next one.
    assert.ok(art.chestSpot(tall).y < 160 && Math.max(...rows(TAPPED.slice(0, 7))) < Math.min(...alone.filter((y) => y > 440)), `${tall}`);
    assert.ok(tapped.reduce((sum, y) => sum + y, 0) / tapped.length < alone.reduce((sum, y) => sum + y, 0) / alone.length, `${tall}`);
  }
  // The Chata's band makes room for it and for what stood in its place, and each
  // ground is as much taller.
  const { SPRITES, boardGround } = await import('../src/client/art.js');
  for (const [tall, kind] of [[true, 'board-tall'], ['fortress', 'board-fortress']]) {
    const home = art.withHome(tall);
    const band = art.boardHeight(home) - art.boardHeight(tall);
    assert.ok(band > art.PLOT_HEIGHT);
    for (const winter of [false, true]) {
      const ground = boardGround(3, home, winter);
      assert.match(ground, winter ? /-home-winter\// : /-home\//);
      const shape = ({ width, height }) => height / width;
      const stretched = (sprite, height) => height / art.BOARD_WIDTH / shape(sprite);
      const [old, grown] = [SPRITES[kind], SPRITES[ground.split('/')[2]]];
      assert.ok(Math.abs(stretched(old, art.boardHeight(tall)) - stretched(grown, art.boardHeight(home))) < 0.002);
    }
  }
  // The Chata has its own drawing at each of its levels, larger each time.
  const top = JSON.parse(readFileSync(new URL('../data/house.json', import.meta.url), 'utf8')).building.maxLevel;
  const levels = Array.from({ length: top }, (_, index) => index + 1);
  assert.deepEqual(levels.map((level) => art.buildingLook('house', level)), levels);
  const drawn = levels.map((level) => art.plotMarkup('house', { level }).match(/href="([^"]+)" x="[\d.]+" y="[\d.]+" width="([\d.]+)"/).slice(1));
  assert.deepEqual(drawn.map(([src]) => src), levels.map((level) => `/art/camp/house-${level}.png`));
  assert.ok(drawn.every(([, width], at) => at === 0 || Number(width) > Number(drawn[at - 1][1])));
  // The look grows with the level: levels 1–3, 4–7 and 8–10.
  assert.deepEqual([1, 3, 4, 7, 8, 10].map(art.buildingTier), [1, 1, 2, 2, 3, 3]);
});

test('every sprite on the list has its file at its size, and every class has its bust', async () => {
  const { SPRITES } = await import('../src/client/art.js');
  const { classArtIds } = await import('../src/client/class-art.js');
  const data = (name) => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8'));
  const looks = data('appearances').map((look) => look.id);
  const outside = data('house').slots.find((slot) => !slot.room).looks.slice(1).map((look) => look.id);
  const outfits = data('cosmetics').items.filter((item) => item.kind === 'outfit').map((item) => ({ id: item.look }));
  const companionLooks = [
    ...data('classes').flatMap((cls) => looks.map((look) => `${cls.id}-${look}`)),
    ...data('evolutions').evolutions.flatMap((form) => looks.map((look) => `${form.classId}-${look}-${form.id}`)),
  ];
  const known = {
    // The people of the events fight as monsters do, and so do the World
    // Bosses (data/world-bosses.json).
    monsters: [...data('monsters'), ...data('events').foes, ...data('world-bosses').bosses].map((monster) => monster.id),
    items: data('item-bases').map((base) => base.id),
    // The classes' portraits and their evolutions' (data/evolutions.json),
    // and the outfits' of the Sklep Systemu (skórki, their `look`).
    portraits: [...data('classes'), ...data('evolutions').evolutions, ...outfits].flatMap((owner) => looks.map((look) => `${owner.id}-${look}`)),
    // The character walking on the Walka scene, one sheet for each portrait.
    walkers: [...data('classes'), ...data('evolutions').evolutions, ...outfits].flatMap((owner) => looks.map((look) => `${owner.id}-${look}`)),
    // The introduction's one narrator (narrator.js).
    narrator: ['narrator'],
    // The universal material in each rarity (#295), the parts and the
    // treasure chest of the report.
    materials: [
      ...data('materials').materials.flatMap((material) => data('rarities').map((rarity) => `${material.id}-${rarity.id}`)),
      ...data('materials').parts.map((part) => part.id),
      'chest',
    ],
    // The classes' skills and their evolutions' (data/evolutions.json).
    skills: [...data('skills'), ...data('evolutions').skills].map((skill) => skill.id),
    // The figures the evolutions' summoning skills put in fights.
    // The Arkanista's Żywiołak has two more, of ice and of lightning (arena.js).
    summons: [...data('evolutions').skills.filter((skill) => skill.kind === 'summon').map((skill) => skill.id), 'elemental-summon-frost', 'elemental-summon-lightning'],
    // The Osada's places and torch, its residents' busts and its board; the
    // Duch budowniczego at the Kamień węgielny has a bust like theirs.
    settlement: [...data('settlement').places.map((place) => place.id), ...(data('settlement').torches?.length ? ['torch', 'torch-off'] : [])],
    // With the Bractwa module's masters (#366).
    residents: [
      ...data('settlement').residents.map((resident) => resident.id),
      ...(data('camp').cornerstone?.spirit ? [data('camp').cornerstone.spirit.art] : []),
      ...(data('settlement').brotherhoodsModule?.masters ?? []).map((master) => master.id),
    ],
    // The Łowisko of the Teren Bractw (#366).
    brotherhoods: data('settlement').brotherhoodsModule ? ['hunting-ground'] : [],
    // The Teren Bractw's open huts (brotherhood-place.json): each room at each
    // level, each hut's roof at its three stages, everybody who lives there, the
    // oak, its roots, the earth and the ground's bands.
    'brotherhoods-huts': [
      ...data('brotherhood-place').rooms.flatMap((room) => [1, 2, 3].map((level) => `room-${room.id}-${level}`)),
      ...data('brotherhood-place').huts.flatMap((hut) => [1, 2, 3].map((stage) => `roof-${hut.id}-${stage}`)),
      ...data('brotherhood-place').people.map((person) => `folk-${person.id}`),
      ...data('brotherhood-place').people.filter((person) => !person.master).map((person) => `head-${person.id}`),
      ...['house', 'you', 'wagon'].map((aim) => `sign-${aim}`), ...['food', 'tools', 'medicine'].map((store) => `store-${store}`), 'wagon', 'mare', 'well', 'signpost', 'folk-boy', 'folk-pedlar', 'guest-goat', 'guest-mouse',
      // Under the oak the table of a feast; and the hourglass.
      'feast-table', 'time-glade', ...data('brotherhood-place').feasts.map((feast) => `feast-${feast.id}`), ...data('brotherhood-place').huts.flatMap((hut) => hut.ways.map((way) => `way-${way.id}`)),
      'oak', 'oak-roots', 'earth', 'ground-wide-top', 'ground-wide-plain',
      // The same under snow (3383).
      ...['wide-top', 'wide-plain'].map((band) => `ground-${band}-snow`), ...data('brotherhood-place').huts.flatMap((hut) => [1, 2, 3].map((stage) => `roof-${hut.id}-${stage}-snow`)),
    ],
    // The brotherhoods' oak, in the Osada or on the glade: its tree at dusk, its
    // acorn, their seals and every privilege of either.
    oak: ['oak-acorn', 'oak-dusk', ...data('settlement').brotherhoods.map((one) => `seal-${one.id}`), ...[...data('brotherhood-place').oak.leaves, ...Object.values(data('settlement').oak.instead)].map((leaf) => `perk-${leaf.id}`)],
    // The masters' tales drawn (#504): each brotherhood's seal and each
    // chapter's illustration.
    'brotherhoods-tale': (data('settlement').brotherhoodsModule?.masters ?? [])
      .flatMap((master) => [`seal-${master.brotherhood}`, ...master.chapters.map((chapter) => `chapter-${master.id}-${chapter.id}`)]),
    // The Salon Gier's games on the screen: the wheel and the drum, the
    // ticket and the pointer.
    salon: [data('settlement').casino.show.wheel.art, data('settlement').casino.show.lottery.drum],
    'salon-small': [data('settlement').casino.show.lottery.ticket, data('settlement').casino.show.wheel.pointer],
    bandit: [data('settlement').casino.show.bandit.crest, data('settlement').casino.show.bandit.lever, data('settlement').casino.show.bandit.tray],
    // The companions' busts, one for each class and look, and for each form
    // of its class they evolve into (#371, <class>-<look>-<form>).
    companions: companionLooks,
    'companion-portraits': companionLooks,
    // The companions walking beside the character on the Walka scene (648).
    'companion-walkers': companionLooks,
    // The companions riding their own horse on the Walka scene (1559–1569).
    'companion-riders': companionLooks,
    // The Osada's board, and the same under snow for Szczodre Gody (1063 v2).
    'settlement-board': ['settlement', 'settlement-winter'],
    // The Osada's places with snow on their roofs (1063 v2).
    'settlement-winter': data('settlement').places.map((place) => place.id),
    // The notes on the Tablica zleceń (order-notes.js): everybody who asks for
    // an order (data/settlement.json, orders.people), the masters' busts and
    // the wax seals by their Bractwo, and the acorn.
    orders: ['acorn', ...data('settlement').brotherhoods.flatMap(({ id }) => [`master-${id}`, `seal-${id}`, ...data('settlement').orders.people[id].others.map((person) => `folk-${person.id}`)])],
    // The inner regions' circles and the lands' cards on the Walka screen.
    areas: data('regions').flatMap((region) => region.areas.map((area) => area.id)),
    lands: data('regions').map((region) => region.id),
    // The camp board's ground at the camp's three looks.
    board: ['camp-1', 'camp-2', 'camp-3'],
    'board-tall': ['camp-1', 'camp-2', 'camp-3'],
    // The Warownia's board, with stone walls (606 A).
    'board-fortress': ['fortress'],
    // The same boards under snow, for the winter camp (1044.3).
    'board-winter': ['camp-1', 'camp-2', 'camp-3'],
    'board-tall-winter': ['camp-1', 'camp-2', 'camp-3'],
    'board-fortress-winter': ['fortress'],
    'board-home': ['camp-1', 'camp-2', 'camp-3'],
    'board-home-winter': ['camp-1', 'camp-2', 'camp-3'],
    'board-fortress-home': ['fortress'],
    'board-fortress-home-winter': ['fortress'],
    // The same boards in the look of the camp of the future (#292).
    'board-future': ['camp-1', 'camp-2', 'camp-3'],
    'board-tall-future': ['camp-1', 'camp-2', 'camp-3'],
    'board-fortress-future': ['fortress'],
    // And with the Chata's strip („Stary obóz przyszłości”).
    'board-home-future': ['camp-1', 'camp-2', 'camp-3'],
    'board-fortress-home-future': ['fortress'],
    // The camp's buildings at their three looks, a fourth for those that go
    // on to level 20 in the Warownia (beyond, 618), the Chata at each of its
    // levels in each of its looks, the Kamień węgielny Warowni and the Zbieracz Systemu's icon
    // (data/camp.json).
    camp: [
      ...data('buildings').flatMap((building) => [1, 2, 3, ...(building.beyond ? [4] : [])].map((tier) => `${building.id}-${tier}`)),
      ...Array.from({ length: data('house').building.maxLevel }, (_, index) => index + 1).flatMap((level) => [`house-${level}`, ...outside.map((look) => `house-${level}-${look}`)]),
      ...(data('camp').cornerstone ? ['cornerstone-1'] : []),
      data('camp').collector.art,
    ],
    // The same buildings in the look of the camp of the future (#292).
    'camp-future': [
      ...Array.from({ length: data('house').building.maxLevel }, (_, index) => index + 1).flatMap((level) => [`house-${level}`, ...outside.map((look) => `house-${level}-${look}`)]),
      ...data('buildings').flatMap((building) => [1, 2, 3, ...(building.beyond ? [4] : [])].map((tier) => `${building.id}-${tier}`)),
      ...(data('camp').cornerstone ? ['cornerstone-1'] : []),
    ],
    // Zielarstwo's herbs, Alchemia's potions, the professions' squares, the
    // places they work in, the Ewolucja's spring and the Wieże.
    herbs: data('professions').herbs.map((herb) => herb.id),
    // The herbs as they grow in the Szklarnia, and what comes up first of any of them.
    beds: ['sprout', 'seedling', ...data('professions').herbs.map((herb) => herb.id)],
    potions: data('professions').potions.map((potion) => potion.id),
    professions: data('professions').professions.map((profession) => profession.id),
    // The five classes' icons (#468), as in the Rzemiosło's class tiles.
    // And all of them together, the first choice of the Ranking (3801).
    classes: [...data('classes').map((cls) => cls.id), 'every'],
    // The kinds of the reports on the Dziennik's pockets (3806).
    journal: ['all', 'hunts', 'portals', 'towers', 'labyrinth', 'work'],
    // The parts of the Sklep Systemu, by the kind of their goods (3809).
    shop: [...new Set(data('cosmetics').items.map((item) => item.kind)), 'space'],
    // The sizes of Artefakty on the Skrytka's pockets (screens/core.js).
    'core-sizes': ['all', 'large', 'medium', 'small'],
    // Górnictwo's gems and ores.
    minerals: data('professions').minerals.map((mineral) => mineral.id),
    keys: [...data('edge').keys.list.map((key) => key.id), 'pocket'],
    // Rybołówstwo's fish.
    fish: data('professions').fish.map((fish) => fish.id),
    // Rolnictwo's crops.
    crops: data('professions').crops.map((crop) => crop.id),
    // Gotowanie's dishes.
    dishes: data('professions').dishes.map((dish) => dish.id),
    places: [
      ...['gathering', 'brewing', 'workshop', 'mining', 'jewelcrafting', 'fishing', 'farming', 'cooking'].map((work) => data('professions')[work].place.id),
      data('evolutions').place,
      ...data('towers').towers.map((tower) => tower.place),
      ...data('portals').portals.map((portal) => portal.art),
      data('guilds').place,
      ...data('settlement').places.flatMap((place) => place.backdrop ?? []),
      ...(data('settlement').wanted?.backdrop ? [data('settlement').wanted.backdrop] : []),
    ],
    // The Siedziba Gildii's buildings (616 A, 623) and its Kącina (1201 A).
    guild: [...data('guilds').seat.buildings.map((building) => building.id), data('guilds').shrine.id],
    // The Kącina's gods (1201 A).
    'guild/gods': data('guilds').shrine.gods.map((god) => god.id),
    // Podbój's map (1423 A).
    conquest: [data('guilds').conquest.art],
    // The Gildia's board (1348 A): its court and its places but the Kącina,
    // whose picture is the Siedziba's.
    'guild-board': [data('guilds').board.art, ...data('guilds').board.places.map((place) => place.art).filter((art) => art !== data('guilds').shrine.id)],
    // The Laboratorium's technologies (1387.2), by their icons.
    laboratory: data('guilds').laboratory.technologies.map((technology) => technology.art),
    events: data('events').list.map((event) => event.art),
    'event-scenes': data('events').list.map((event) => event.scene),
    // The camp's resources in place of their line icons.
    resources: data('resources').map((resource) => resource.id),
    // Gold, Punkty Czasu, the Encyclopedia's corner and the Kowadło's two
    // scrolls (the Warsztat's Zwój ochronny and Zwój utrwalenia).
    // The Kowadło's scrolls and the Zwój Niepamięci (989).
    // The Kulka Systemu over the Walka scene (data/orbs.json), the Róg
    // zbiórki and the Bestia's "Cios" and "Podcięcie" (1199 A, 1203), the
    // Znak Gildii (1202 A), the badges of the Bohaterowie tygodnia (1198 A),
    // the banner over a land (1200 A), the help of Pomoc przy budowach i
    // pracy (1196) and the Rdzeń in its slot of the equipment (1646).
    icons: [
      'gold',
      'time-points',
      'encyclopedia',
      data('professions').workshop.scroll.id,
      data('professions').workshop.steadyScroll.id,
      'oblivion-scroll',
      // The chests in the niches of the Brama Wypraw and in its gateway
      // (guild-gate.js).
      'gate-chest',
      'gate-nemesis-chest',
      // The Odłamki Szczeliny and the Honor of Najazdy (invasions.js).
      'rift-shard',
      'rift-honor',
      // The seal of the harsh wanted poster (wanted.js).
      'poster-seal',
      // The Chata on „Odwiedź” (screens/house.js).
      'house',
      // The horseshoes of the Koło Fortuny (wheel.js).
      'lucky-horseshoe',
      'fir-branch',
      data('orbs').art,
      'rally-horn',
      // The Opiekun Grodu in the Kronika (guild-keeper.js).
      'keeper-bowl',
      'beast-strike',
      'beast-undercut',
      'guild-mark',
      ...data('guilds').heroes.kinds.map((kind) => `hero-${kind.id}`),
      'land-banner',
      'guild-help',
      'core-slot',
    ],
    // The menu's tabs (1648 D).
    nav: ['character', 'combat', 'professions', 'settlement', 'community', 'camp', 'back', 'stats', 'skills', 'evolution'],
    // The Stajnia's mounts and the looks a mount can wear (each with its
    // trot, and the Sklep Systemu's mount looks), and the character riding
    // them, one for each walk.
    mounts: [
      ...new Set([
        ...[...data('settlement').stable.mounts, ...data('settlement').stable.kinds].map((mount) => mount.id),
        ...Object.keys(data('animations').walk.mounts),
        ...data('cosmetics').items.filter((item) => item.kind === 'mountSkin').map((item) => item.art),
      ]),
    ],
    // The Sklep Systemu's frames and backgrounds, and what shines in the
    // Ramka Szczeliny (cosmetics.js frameLayer).
    cosmetics: data('cosmetics').items.filter((item) => item.kind !== 'mountSkin').flatMap((item) => (item.effect?.kind === 'rift' ? [item.art, `${item.art}-light`] : item.art)),
    // The shards of the Aura Szczeliny (cosmetics.js riftRing).
    auras: ['rift-shards'],
    // The winter camp's decorations from the calendar of Szczodre Gody (1044).
    winter: Object.values(data('winter').decorations).map((decoration) => decoration.art),
    // The camp's decorations sold for Punkty Systemu (#292).
    'camp-decor': Object.values(data('winter').decorations).filter((decoration) => decoration.price).map((decoration) => decoration.art),
    // Every decoration again in the look of the camp of the future (#292).
    'camp-decor-future': Object.values(data('winter').decorations).map((decoration) => decoration.art),
    // Andrzejki's omens with the candle of its achievement, and its two
    // evenings' pictures (1082 C), the cups' also without each cup chosen.
    omens: [...data('winter').andrzejki.omens.map((omen) => omen.id), 'candle'],
    andrzejki: [...data('winter').andrzejki.days.map((evening) => evening.kind), ...Array.from({ length: data('winter').andrzejki.cups }, (_, index) => `cups-open-${index + 1}`)],
    riders: [...data('classes'), ...data('evolutions').evolutions, ...outfits].flatMap((owner) => looks.map((look) => `${owner.id}-${look}`)),
    // The fights' boards of the places (790 B) and of the lands (802).
    boards: [...data('settlement').places.flatMap((place) => place.fightBoard ?? []), ...data('regions').flatMap((region) => region.fightBoard ?? [])],
    // The Walka's squares (combat-modes.js, 1778 A): the Eksploracja and
    // the four parts that open with an unlock; the Salon Gier's games and
    // the Karty's pages (casino.js, cards.js, #354), the Społeczność's
    // parts (screens/community.js, #372), the Profesje's professions with
    // the Awatar's (screens/professions.js, #375) and the Arena's parts
    // (pvp-arena.js, #386).
    squares: [
      // The families of creatures in the Sala Bestiariusza (bestiary-hall.js).
      ...data('buildings').find((building) => building.id === 'trophy-hall').families.map((family) => `family-${family.id}`),
      ...['explore', 'portals', 'towers', 'world-boss', 'cultivation'].filter((id) => id === 'explore' || data('unlocks').some((unlock) => unlock.id === id)).map((id) => `combat-${id}`),
      ...(data('invasions').shop ? ['combat-invasions'] : []),
      ...(data('edge').seenFrom ? ['combat-edge'] : []),
      ...data('achievements').groups.map((group) => `achievements-${group.id}`),
      ...['lottery', 'wheel', 'cards', 'bandit'].map((id) => `casino-${id}`),
      ...['play', 'packs', 'deck'].map((id) => `cards-${id}`),
      ...data('community').sections.map((section) => `community-${section.id}`),
      ...[...data('professions').professions.map((profession) => profession.id), 'avatar'].map((id) => `professions-${id}`),
      ...['fights', 'teams', 'cards', 'table'].map((id) => `arena-${id}`),
      // The Tablica zleceń's two (screens/settlement.js, BOARD_TABS).
      ...['orders', 'wanted'].map((id) => `board-${id}`),
      // The two Wieże (tower-board.js).
      ...data('towers').towers.map((tower) => `towers-${tower.id}`),
      // The parts of the Karczma, the Chata zielarki and the Garbarnia (part-row.js).
      ...['mug', 'companions', 'food'].map((id) => `tavern-${id}`),
      ...['buy', 'sell'].map((id) => `herbalist-${id}`),
      ...['buy', 'sell', 'stitch'].map((id) => `tannery-${id}`),
      // The Targowisko's four (market-screens.js, 3173).
      ...['buy', 'sell', 'mine', 'merchants'].map((id) => `market-${id}`),
      // The guild's Sala Narad's (guild-hall.js).
      ...['members', 'forum', 'chronicle', 'stall'].map((id) => `guild-${id}`),
      // The parts of the Rzemiosło and of the Jubilerstwo that have no other
      // picture (screens/professions.js, inParts).
      ...['scrolls', 'parts', 'storage'].map((id) => `workshop-${id}`),
      ...['setting', 'transmute'].map((id) => `lapidary-${id}`),
      // The Ranking's four parts and the Namiot Wojenny's three, drawn for them (3801, 3802).
      ...['characters', 'towers', 'guilds', 'houses'].map((id) => `ranking-${id}`),
      ...['siege', 'lands', 'conquest'].map((id) => `tent-${id}`),
      // The Plac Wymiany's two (3805).
      ...['exchange', 'chest'].map((id) => `market-${id}`),
      // The two parts of the Dziennik and of "Co nowego?" (3806, 3807).
      ...['reports', 'system'].map((id) => `journal-${id}`),
      ...['big', 'all'].map((id) => `news-${id}`),
      // The new mounts' picture among the bigger changes (0.8.106).
      'stable-horse',
      // The two on top of the Sklep Systemu (3809).
      ...['limited', 'lowered'].map((id) => `shop-${id}`),
      // The two of the guild's Tablica (guild-notice-board.js).
      ...data('guilds').board.places.find((place) => place.id === 'notice').parts.map((id) => `guild-${id}`),
      // The Świat's two squares with the Bractwa module (#366, 1797).
      ...(data('settlement').brotherhoodsModule?.glade ? ['world-settlement', 'world-brotherhoods'] : []),
      // The Pustelnik's two spaces and their services (hermit.js, #548).
      ...['growth', 'time', 'scroll', 'evolution', 'time-points', 'chamber', 'quality', 'level'].map((id) => `hermit-${id}`),
    ],
    hermit: ['chamber-room', 'quality-room'],
    // The Szczelina of Najazdy (invasions.js).
    invasions: ['rift'],
    // The Brama Wypraw's scene, lit and at dusk (guild-gate.js).
    gate: ['scene', 'dusk'],
    // The same of the Leże Bestii (GUILD_DEN).
    den: ['scene', 'dusk'],
    // The notes of the guild's Tablica (guild-trial-notes.js, NOTICE_TILES): the wax
    // seal of each god of the Kącina, what some of the trials are done with, and a
    // chest once it was opened.
    'guild-notice': [...data('guilds').shrine.gods.map((god) => `seal-${god.id}`), 'trial-arena', 'trial-order', 'trial-anvil', 'chest-open'],
    // The lands of the Mapa za Bramą seen from above (GUILD_MAP).
    maps: data('regions').map((region) => region.id),
    // Its places, and each has its picture (below).
    'map-places': data('guilds').map.kinds.map((kind) => kind.id),
    // What lives in the pictures of the epic skins (epic-fx.js; EPIC_SKINS).
    ...Object.fromEntries(['portraits', 'walkers', 'riders'].map((kind) => [`epic/${kind}`, data('cosmetics').items.filter((item) => item.living).flatMap((item) => looks.map((look) => `${item.look}-${look}`))])),
  };
  // The riders drawn in the large box (walk.rider.large in
  // data/animations.json: a cloak or a bow reaching out) are of its size.
  const largeRiders = data('animations').walk.rider.large ?? { ids: [] };
  for (const [kind, { size, width = size, height = size, fit = false, ids }] of Object.entries(SPRITES)) {
    assert.deepEqual(ids.filter((id) => !known[kind].includes(id)), [], `${kind}: no such id in data/`);
    for (const id of ids) {
      const file = join(CLIENT, 'art', kind, `${id}.png`);
      assert.ok(existsSync(file), `${file} is missing`);
      const png = readFileSync(file);
      const other = kind === 'riders' ? largeRiders : SPRITES[kind].wide;
      const box = other?.ids.includes(id) ? other : { width, height };
      // A picture cut to its outline (fit) is at most that size.
      if (fit) assert.ok(png.readUInt32BE(16) <= width && png.readUInt32BE(20) <= height, file);
      else assert.equal(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, `${box.width}x${box.height}`, file);
    }
  }
  // Every event stands on a picture there is: one of its own, a land's or a
  // place's (eventScene in art.js), or the land explored.
  const scenes = ['land', ...SPRITES['event-scenes'].ids, ...SPRITES.lands.ids, ...SPRITES.areas.ids];
  assert.deepEqual(data('events').list.filter((event) => !scenes.includes(event.scene)).map((event) => event.id), [], 'events: no such scene');
  // And the other way: every good of the professions has its picture. One
  // without it would show a line icon in the game, and nothing else says so
  // (3046 B, 22.12.2026).
  for (const kind of ['herbs', 'potions', 'minerals', 'fish', 'crops', 'dishes']) assert.deepEqual(known[kind].filter((id) => !SPRITES[kind].ids.includes(id)), [], `${kind}: in data/, with no picture`);
  assert.deepEqual(known['map-places'], SPRITES['map-places'].ids);
  // So has everybody who asks for an order, and a note keeps them a place of
  // their own size.
  assert.deepEqual([...known.orders].sort(), [...SPRITES.orders.ids].sort());
  for (const [id, size] of Object.entries(SPRITES.orders.folk)) {
    const png = readFileSync(join(CLIENT, 'art/orders', `folk-${id}.png`));
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], size, `orders: ${id}`);
  }
  assert.deepEqual(data('classes').map((cls) => cls.id).filter((id) => !classArtIds.includes(id)), []);
  // Every class has its portraits with all the skin tones.
  assert.deepEqual(
    SPRITES.portraits.toned,
    data('classes').flatMap((cls) => looks.map((look) => `${cls.id}-${look}`)).filter((id) => SPRITES.portraits.ids.includes(id)),
  );
  // So has every evolution's portrait and every outfit's, and every walking
  // figure has its file for each tone too; but for an epic skin whose tones are
  // still to come (`unfinished`), which is not in the game then
  // (validate-data.mjs).
  const untoned = data('cosmetics').items.filter((item) => item.unfinished?.includes('tones')).map((item) => item.look);
  const inTones = (id) => !untoned.some((look) => id.startsWith(`${look}-`));
  assert.deepEqual(
    [...SPRITES.portraits.tonedEvolutions].sort(),
    [...data('evolutions').evolutions, ...outfits].flatMap((evolution) => looks.map((look) => `${evolution.id}-${look}`)).filter((id) => SPRITES.portraits.ids.includes(id) && inTones(id)).sort(),
  );
  const tones = data('skins').skins.filter((tone) => tone.ramp).map((tone) => tone.id);
  for (const [kind, ids] of [['portraits', [...SPRITES.portraits.toned, ...SPRITES.portraits.tonedEvolutions]], ['walkers', SPRITES.walkers.ids.filter(inTones)], ['riders', SPRITES.riders.ids.filter(inTones)]]) {
    for (const id of ids) for (const tone of tones) assert.ok(existsSync(join(CLIENT, 'art', kind, `${id}-${tone}.png`)), `${kind}: ${id}-${tone}.png is missing`);
  }
  // A bust centres on a face inside the portrait.
  for (const [id, face] of Object.entries(SPRITES.portraits.faces)) {
    assert.ok(SPRITES.portraits.ids.includes(id), `faces: no portrait ${id}`);
    assert.ok(face > 24 && face < SPRITES.portraits.width - 24, `faces: ${id} at ${face}`);
  }
  // A round icon (the Labirynt's fighters, a five on the guild's map)
  // centres on the face's middle, which every portrait and every companion's
  // bust and whole figure has, in the upper half of the picture, away from
  // its sides.
  for (const kind of ['portraits', 'companions', 'companion-portraits']) {
    const { width, height, ids, faceCentres } = SPRITES[kind];
    assert.deepEqual(Object.keys(faceCentres).sort(), [...ids].sort(), `${kind}: faceCentres`);
    for (const [id, [x, y]] of Object.entries(faceCentres)) assert.ok(x > 24 && x < width - 24 && y > 8 && y < height / 2, `faceCentres: ${kind} ${id} at ${x}, ${y}`);
  }
  // Every portrait has its shoulder where a pet of the Sklep Systemu perches,
  // left of the face, in the upper half of the portrait.
  assert.deepEqual(Object.keys(SPRITES.portraits.perches).sort(), [...SPRITES.portraits.ids].sort());
  for (const [id, [x, y]] of Object.entries(SPRITES.portraits.perches)) {
    assert.ok(x > 16 && x < (SPRITES.portraits.faces[id] ?? SPRITES.portraits.width / 2) && y > 16 && y < SPRITES.portraits.height / 2, `perches: ${id} at ${x}, ${y}`);
  }
  // A pet's own place on a portrait (petSpots) is for a pet of the Sklep
  // Systemu on a portrait the game has, its 32-pixel frame within the
  // portrait but for its empty edge (3 pixels across, 6 at the top).
  const pets = data('cosmetics').items.filter((item) => item.kind === 'pet');
  for (const [petId, spots] of Object.entries(SPRITES.portraits.petSpots)) {
    const pet = pets.find((item) => item.id === petId);
    assert.ok(pet, `petSpots: no pet ${petId}`);
    const size = pet.pet.portrait.size;
    for (const [id, [x, y]] of Object.entries(spots)) {
      assert.ok(SPRITES.portraits.ids.includes(id), `petSpots: no portrait ${id}`);
      assert.ok(x >= -3 && x <= SPRITES.portraits.width - size + 3 && y >= -6 && y <= SPRITES.portraits.height - size, `petSpots: ${petId} on ${id} at ${x}, ${y}`);
    }
  }
});

// The chat's line to write in became a box that grows in 0.8.103, and its
// look went with it from the forms that kept a line: the comments under a
// bigger change and the names to invite (29.12.2026).
test('a line and a box to write in both have a look in the chat\'s forms', () => {
  const css = readFileSync(join(CLIENT, 'styles.css'), 'utf8');
  for (const field of ['input', 'textarea']) assert.match(css, new RegExp(`\\n\\.chat-form ${field} \\{[^}]*background: var\\(--bg-deep\\);`), field);
});

// Every block of the stylesheet closed where it ends: a rule cut short (as
// four of the Wieże's board were when the new Gildia's styles went in, in
// 0.6.10) takes every rule after it inside itself, and none of them works.
test('every block of styles.css is closed', () => {
  const css = readFileSync(join(CLIENT, 'styles.css'), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, ' '))
    .replace(/'[^'\n]*'|"[^"\n]*"/g, (text) => text.replace(/[{}]/g, ' '));
  const open = [];
  let line = 1;
  for (const char of css) {
    if (char === '\n') line += 1;
    else if (char === '{') open.push(line);
    else if (char === '}') assert.ok(open.pop() !== undefined, `line ${line}: a } with no {`);
  }
  assert.deepEqual(open, [], `blocks opened at lines ${open.join(', ')} are never closed`);
  // A rule's declarations end before the next rule starts: no selector
  // opens a block inside another style rule's declarations.
  const lines = css.split('\n');
  for (const [index, text] of lines.entries()) {
    if (!/^\S.*\{\s*$/.test(text) || text.startsWith('@')) continue;
    const next = lines.slice(index + 1).find((one) => one.trim() !== '');
    assert.ok(next === undefined || !/^\S.*\{\s*$/.test(next) || next.startsWith('@'), `line ${index + 1}: „${text.trim()}” has a rule right inside it`);
  }
});

// The Walka scene's riding (scenes.js ride): each mount's trot is a row of
// frames with the saddle's place in each, which the rider follows.
test("every mount's trot has its sheet and a saddle in each frame", () => {
  const walk = JSON.parse(readFileSync(new URL('../data/animations.json', import.meta.url), 'utf8')).walk;
  for (const [id, trot] of Object.entries(walk.mounts)) {
    const sized = (file) => {
      const path = join(CLIENT, file);
      assert.ok(existsSync(path), `${id}: no ${file}`);
      const png = readFileSync(path);
      return [png.readUInt32BE(16), png.readUInt32BE(20)];
    };
    if (trot.file) assert.deepEqual(sized(trot.file), [trot.width * trot.frames, trot.height], `${id}: the sheet is not ${trot.frames} frames of ${trot.width} × ${trot.height}`);
    // A long flight in layers (flight.js), each with its place in every frame.
    for (const { file, width, height, columns, frames, order, at } of trot.layers ?? []) {
      assert.deepEqual(sized(file), [width * columns, height * Math.ceil(frames / columns)], `${id}: ${file} is not ${frames} pictures of ${width} × ${height}`);
      assert.equal(at.length, trot.frames, `${id}: ${file} has no place in some frame`);
      if (order) assert.ok(order.length === trot.frames && order.every((which) => which < frames), `${id}: ${file} has no picture in some frame`);
    }
    assert.equal(trot.seats.length, trot.frames, `${id}: a saddle for each frame`);
    // One in the air has its shadow on the path, under all the rest and unlit.
    if (trot.flies) assert.ok(trot.layers[0].unlit, `${id}: no shadow under it`);
  }
});

// A phone shows a picture from its own store for a day before it asks for the
// new one (_headers), so a sheet drawn anew at the same address was cut by the
// new numbers: the horses of 0.8.64 stood in pieces at the first look after
// the release. A sheet's address has its frames and their size, in every
// place that shows one.
test("a sheet's address changes with its frames and their size", async () => {
  const { sheetUrl } = await import('../src/client/scenes.js');
  const horse = { frames: 24, width: 139, height: 119 };
  assert.equal(sheetUrl('art/scenes/mounts/horse.png', horse), '/art/scenes/mounts/horse.png?24x139x119');
  for (const changed of [{ frames: 8 }, { width: 126 }, { height: 108 }]) assert.notEqual(sheetUrl('a.png', { ...horse, ...changed }), sheetUrl('a.png', horse));
  const source = readFileSync(join(CLIENT, 'scenes.js'), 'utf8');
  assert.doesNotMatch(source, /`\/\$\{(sheet\.file|trot\.file|layer\.file|one)\}`/, 'a sheet shown at its bare address (sheetUrl)');
});

// Every rider is drawn at its own scale (walk.rider.scales, scenes.js ride),
// so that all riders are of one size (the author, 16.12.2026: „przeskaluj
// proporcje tak, by wszystkie postaci były tej samej wielkości”): a scale for
// every look that has a rider, a companion's too, and none for a look that
// has none, each the one tools/rider-size.py gives from the rows of the
// rider's eye and sole in tools/rider-size.json.
test('every rider look has its scale to one size for all riders', () => {
  const data = (name) => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8'));
  const appearances = data('appearances').map((look) => look.id);
  const outfits = data('cosmetics').items.filter((item) => item.kind === 'outfit').map((item) => ({ id: item.look }));
  // (Of an epic skin whose riders are still to come: `unfinished`.)
  const missing = new Set(data('cosmetics').items.flatMap((item) => (item.unfinished ?? []).flatMap((piece) => appearances.filter((look) => piece === `ride-${look}`).map((look) => `${item.look}-${look}`))));
  const companions = readdirSync(join(CLIENT, 'art/companion-riders'))
    .filter((file) => file.endsWith('.png'))
    .map((file) => `companion-${file.slice(0, -4)}`);
  const riders = [...[...data('classes'), ...data('evolutions').evolutions, ...outfits].flatMap((owner) => appearances.map((look) => `${owner.id}-${look}`)).filter((look) => !missing.has(look)), ...companions];
  const rider = data('animations').walk.rider;
  const sizes = JSON.parse(readFileSync(new URL('../tools/rider-size.json', import.meta.url), 'utf8'));
  const baked = sizes.baked ?? [];
  for (const look of riders) {
    assert.equal(typeof rider.scales[look], 'number', `${look}: no scale in walk.rider.scales`);
    // A rider drawn on the rider mannequin has its size in its picture
    // (tools/rider-bake.py): the large box, scale 1. A companion is always
    // on the large box, its picture in art/companion-riders.
    if (baked.includes(look)) {
      const companion = look.startsWith('companion-');
      assert.ok(!sizes.looks[look], `${look}: baked and measured in tools/rider-size.json`);
      assert.ok(companion || rider.large.ids.includes(look), `${look}: baked, not on the large box`);
      assert.equal(rider.scales[look], 1, `${look}: baked, scale ${rider.scales[look]}`);
      const png = readFileSync(join(CLIENT, companion ? 'art/companion-riders' : 'art/riders', `${companion ? look.slice('companion-'.length) : look}.png`));
      assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [rider.large.width, rider.large.height], `${look}: picture size`);
      continue;
    }
    assert.ok(sizes.looks[look], `${look}: no eye and sole in tools/rider-size.json`);
    const [eye, sole] = sizes.looks[look];
    const seat = (look.startsWith('companion-') || rider.large.ids.includes(look) ? rider.large : rider).seat[1];
    const scale = Math.sqrt((sizes.target.eyeToSole / (sole - eye)) * (sizes.target.eyeToSeat / (seat - eye)));
    assert.ok(Math.abs(rider.scales[look] - scale) <= 0.005 + 1e-9, `${look}: scale ${rider.scales[look]}, not ${scale.toFixed(2)} (tools/rider-size.py --write)`);
    assert.ok(rider.scales[look] >= 0.7 && rider.scales[look] <= 1.2, `${look}: scale ${rider.scales[look]}`);
  }
  assert.deepEqual(Object.keys(rider.scales).filter((look) => !riders.includes(look)), []);
  assert.deepEqual(Object.keys(sizes.looks).filter((look) => !riders.includes(look)), []);
  assert.deepEqual(baked.filter((look) => !riders.includes(look)), []);
});

// The Renifer's reins, a layer over its trot (tools/reindeer-reins.py): the
// common ones on the sheet's own pixels, a rider's own on the screen's (the
// sheet times its scale), one for every rider that holds reins of its own.
test("a mount's reins layer has a picture for the common reins and for every rider holding its own", () => {
  const walk = JSON.parse(readFileSync(new URL('../data/animations.json', import.meta.url), 'utf8')).walk;
  const size = (file) => {
    const png = readFileSync(join(CLIENT, file));
    return [png.readUInt32BE(16), png.readUInt32BE(20)];
  };
  const withReins = Object.entries(walk.mounts).filter(([, trot]) => trot.reins);
  assert.ok(withReins.length > 0);
  for (const [id, trot] of withReins) {
    const scale = trot.scale ?? 1;
    assert.equal(trot.reins.bits.length, trot.frames, `${id}: a bit for each frame`);
    assert.deepEqual(size(trot.reins.file), [trot.width * trot.frames, trot.height], `${id}: ${trot.reins.file}`);
    for (const look of Object.keys(trot.reins.riders)) {
      const file = trot.reins.file.replace(/\.png$/, `-${look}.png`);
      assert.ok(existsSync(join(CLIENT, 'art', 'riders', `${look}.png`)), `${id}: no rider ${look}`);
      assert.ok(existsSync(join(CLIENT, file)), `${id}: no ${file}`);
      assert.deepEqual(size(file), [Math.round(trot.width * scale) * trot.frames, Math.round(trot.height * scale)], `${id}: ${file}`);
    }
  }
});

test('the narrator knows when and where each of its lines shows', () => {
  const tutorial = JSON.parse(readFileSync(new URL('../data/tutorial.json', import.meta.url), 'utf8'));
  const beats = /const BEATS = \{([\s\S]*?)\n\};/.exec(readFileSync(join(CLIENT, 'narrator.js'), 'utf8'))[1];
  for (const line of tutorial.lines) {
    const beat = new RegExp(`(?:^|\\s)'?${line.id}'?: \\{([^}]*)\\}`).exec(beats);
    assert.ok(beat, `narrator.js has no beat for ${line.id}`);
    // A pointer or a tap needs its place.
    if (line.kind !== 'card') assert.match(beat[1], /place:/, `${line.id} has no place to point at`);
  }
});

// The parchment names the Osada's board as the game does (data/settlement.json):
// "Tablica zleceń", not "Tablica Zleceń" (664; the recording stays).
test('the narrator writes the Tablica zleceń as the Osada names it', () => {
  const tutorial = JSON.parse(readFileSync(new URL('../data/tutorial.json', import.meta.url), 'utf8'));
  const settlement = JSON.parse(readFileSync(new URL('../data/settlement.json', import.meta.url), 'utf8'));
  assert.equal(settlement.places.find((place) => place.id === 'board').name, 'Tablica zleceń');
  const said = tutorial.lines.flatMap((line) => [line, line.female, line.desktop, ...Object.values(line.classes ?? {})]).filter(Boolean);
  const texts = said.flatMap((one) => one.text ?? []);
  assert.ok(texts.some((text) => text.includes('Na Tablicy zleceń')));
  assert.ok(!texts.some((text) => /Tablic\p{L}* Zleceń/u.test(text)));
});

test("the narrator's quests sit in the top bar, where his line points", () => {
  const layout = readFileSync(join(CLIENT, 'layout.js'), 'utf8');
  assert.match(layout, /'data-guide': 'quests'/);
  // Between the levels and the gold, with the Sklep Systemu's stall beside
  // him, which opens the shop's page.
  assert.match(layout, /h\('div', \{ class: 'topbar-badges' \}, level, classLevel\),\s*h\('div', \{ class: 'topbar-middle' \}, quests, shop\),/);
  // Its words in the page's language (t(), src/client/i18n.js).
  assert.match(layout, /h\('a', \{ class: 'system-shop', href: '#\/sklep', 'aria-label': t\('Sklep Systemu'\) \}/);
  assert.doesNotMatch(layout, /dojdzie w jednej z kolejnych aktualizacji/);
  assert.match(readFileSync(join(CLIENT, 'app.js'), 'utf8'), /pattern: \/\^#\\\/sklep\b[^\n]*mount: mountShop/);
  const quests = readFileSync(join(CLIENT, 'quests.js'), 'utf8');
  for (const path of ['/api/quests/claim', '/api/quests/claim-all', '/api/quests/chest']) assert.ok(quests.includes(`'${path}'`), path);
});

// On a computer the camp is a tab of the menu under Walka, with no tent in
// the top bar (508 A): the narrator's lead to the camp lights that tab
// there and the tent on a phone, and the keys 1–6 follow the menu.
test('on a computer the camp is a tab of the menu, where the narrator leads', () => {
  const layout = readFileSync(join(CLIENT, 'layout.js'), 'utf8');
  assert.match(layout, /const CAMP_TAB = \{ id: 'oboz', label: 'Obóz', icon: 'tent', href: '#\/oboz' \};/);
  assert.match(layout, /const DESKTOP_TABS = \[\.\.\.MAIN_TABS\.slice\(0, 2\), CAMP_TAB, \.\.\.MAIN_TABS\.slice\(2\)\];/);
  assert.match(readFileSync(join(CLIENT, 'styles.css'), 'utf8'), /:root\[data-layout='desktop'\] \.camp-button \{\s*display: none;/);
  const beats = /const BEATS = \{([\s\S]*?)\n\};/.exec(readFileSync(join(CLIENT, 'narrator.js'), 'utf8'))[1];
  assert.match(beats, /'lead-camp': \{\s*place: '\.camp-button, #nav-main > \.nav-item\[href="#\/oboz"\]'/);
  const keys = readFileSync(join(CLIENT, 'keys.js'), 'utf8');
  assert.match(keys, /const TABS = \['postac', 'walka', 'oboz', 'profesje', 'osada', 'spolecznosc'\];/);
  assert.ok(keys.includes('#nav-main > a.nav-item[data-tab="${TABS[index]}"]'), 'the key picks the tab by its id');
});

// The Gildia's tabs change the address without a route (replaceState), so
// its page tells the narrator itself, and a route narrates at the address
// its screen has once drawn: the line about the Wyprawa Gildii (646) comes on
// the first look at that tab, also when the page opens on it (664).
test("the narrator hears of the Gildia's tabs, also of the one the page opens on", () => {
  const guild = readFileSync(join(CLIENT, 'screens', 'guild.js'), 'utf8');
  const show = /function show\(id\) \{([\s\S]*?)\n {2}\}/.exec(guild)[1];
  assert.match(show, /history\.replaceState\([\s\S]*narrate\(location\.hash\);/);
  const app = readFileSync(join(CLIENT, 'app.js'), 'utf8');
  const route = /\nfunction route\(\) \{([\s\S]*?)\n\}/.exec(app)[1];
  assert.match(route, /candidate\.mount\([\s\S]*narrate\(location\.hash \|\| hash\);/);
  assert.doesNotMatch(route, /narrate\(hash\);/);
  // "Testuj samouczki" starts the places' lines again: the Gildia's all
  // together, and each of the others on its own (6.11.2026).
  for (const [title, path] of [
    ['Gildia', 'guild-tour'],
    ['Warownia', 'fortress-tour'],
    ['Kamień węgielny', 'cornerstone-tour'],
    ['Przymierze', 'party-tour'],
    ['Trudna wyprawa', 'hard-hunt-tour'],
    ['Skrzynia Konta', 'account-chest-tour'],
    ['Najazdy', 'invasions-tour'],
    ['Porażka', 'faint-tour'],
  ]) {
    assert.match(app, new RegExp(`row\\(t\\('${title}'\\),`));
    assert.ok(app.includes(`'/api/test/${path}'`), path);
  }
});

// The places of the narrator's lines of 6.11.2026 are marked where he looks
// for them (narrator-places.test.js tells the lines on a page of its own).
test("the places of the narrator's lines of 6.11.2026 are marked on their screens", () => {
  const source = (...path) => readFileSync(join(CLIENT, ...path), 'utf8');
  const beats = /const BEATS = \{([\s\S]*?)\n\};/.exec(source('narrator.js'))[1];
  for (const [file, guide] of [
    [['screens', 'guild.js'], 'guild-tabs'],
    [['guild-seat.js'], 'guild-seat-building'],
    [['guild-beast.js'], 'guild-beast'],
    // The Brama's week of bosses (GUILD_GATE, 22.12.2026).
    [['guild-gate.js'], 'guild-gate-week'],
    [['guild-map.js'], 'guild-map-week'],
    [['guild-teams.js'], 'guild-teams-week'],
    // Orders one after another in the Profesje (3144 A, 22.12.2026).
    [['screens', 'professions.js'], 'professions-queue'],
    [['guild-trials.js'], 'guild-trials-board'],
    // The guild's Tablica in squares and notes (NOTICE_TILES, 28.12.2026).
    [['guild-trial-notes.js'], 'guild-trials-week'],
    [['guild-requests.js'], 'guild-requests'],
    [['guild-exchange.js'], 'guild-exchange'],
    [['screens', 'camp.js'], 'plot-cornerstone'],
    [['screens', 'chest.js'], 'account-chest'],
    // The Szczelina's picture on the Najazdy's page (3456, 24.12.2026).
    [['invasions.js'], 'rift-scene'],
    [['screens', 'combat.js'], 'hard-hunt'],
    [['screens', 'report.js'], 'report-summary'],
  ]) {
    assert.ok([`'data-guide': '${guide}'`, `'data-guide', '${guide}'`].some((mark) => source(...file).includes(mark)), `${file.join('/')}: ${guide}`);
    assert.ok(beats.includes(`mark('${guide}')`), guide);
  }
  // The Społeczność's squares (#372), the Przymierze's among them, and the
  // Sklep Systemu's stall in the top bar.
  assert.ok(source('screens', 'community.js').includes("'data-guide': 'community-doors'"));
  assert.ok(source('screens', 'community.js').includes("guide: 'community-door'"));
  assert.ok(JSON.parse(readFileSync(new URL('../data/community.json', import.meta.url), 'utf8')).sections.some((section) => section.id === 'party'));
  assert.ok(beats.includes("mark('community-doors')"));
  assert.ok(beats.includes("mark('community-door-party')"));
  assert.match(source('layout.js'), /h\('a', \{ class: 'system-shop'/);
  assert.ok(beats.includes("'.topbar .system-shop'"));
  // The fold the narrator opens for the Trudna wyprawa says whether it is open.
  assert.match(source('screens', 'combat.js'), /class: 'hunt-options-toggle',\s*'aria-expanded'/);
  // A report fetched after its screen was drawn is shown to the narrator.
  const load = /async function load\(\) \{([\s\S]*?)\n {2}\}/.exec(source('screens', 'report.js'))[1];
  assert.match(load, /reportCache\.set\(params\.id, report\);[\s\S]*if \(!gone\) narrate\(location\.hash\);/);
});

// Each "Testuj samouczki" row that starts a chapter anew forgets the
// chapter's lines passed on this page (narrator.js, forgetPart): the chapter
// comes on the next look at its place, not only once the page is opened
// again (the review of 664; narrator.test.js).
test('each "Testuj samouczki" row forgets its chapter\'s lines passed on the page', () => {
  const app = readFileSync(join(CLIENT, 'app.js'), 'utf8');
  const { chapters } = JSON.parse(readFileSync(new URL('../data/tutorial.json', import.meta.url), 'utf8'));
  for (const chapter of Object.keys(chapters)) {
    assert.ok(app.includes(`await call('POST', '/api/test/${chapter}-tour');\n    forgetPart('${chapter}');`), chapter);
  }
});

// A change of the character reaches the narrator a moment later, at the
// page's address then: a chapter that the claim of a report brings begins
// after the report, not over it (664; narrator.test.js).
test("the narrator hears of the character's change once the page is where it goes", () => {
  const app = readFileSync(join(CLIENT, 'app.js'), 'utf8');
  const change = /\nonCharacterChange\(\(character, \{ stores \}\) => \{([\s\S]*?)\n\}\);/.exec(app)[1];
  assert.match(change, /narrateSoon\(\);/);
  assert.doesNotMatch(change, /narrate\(\);/);
});

// The narrator's line about the settings points at the gear by a class of
// its own: on the author's account its label tells the bug reports waiting,
// and a selector by the label found nothing there, so the line was passed
// over unseen (664).
test('the narrator finds the settings gear whatever its label says', () => {
  const layout = readFileSync(join(CLIENT, 'layout.js'), 'utf8');
  // Its words in the page's language (t(), src/client/i18n.js).
  assert.match(layout, /const settings = h\('button', \{ type: 'button', class: 'icon-button settings-button', 'aria-label': t\('Ustawienia'\)/);
  assert.match(layout, /topbar\.settings\.setAttribute\('aria-label', reports > 0 \? t\('Ustawienia, nowe zgłoszenia błędów: \{count\}', \{ count: reports \}\) : t\('Ustawienia'\)\);/);
  const beats = /const BEATS = \{([\s\S]*?)\n\};/.exec(readFileSync(join(CLIENT, 'narrator.js'), 'utf8'))[1];
  assert.match(beats, /\n {2}settings: \{ place: '\.topbar \.settings-button',/);
  assert.doesNotMatch(beats, /aria-label="Ustawienia"/);
});

test('the page can be added to the home screen as an app', () => {
  const html = readFileSync(join(CLIENT, 'index.html'), 'utf8');
  assert.match(html, /<link rel="manifest" href="\/manifest\.webmanifest">/);
  const manifest = JSON.parse(readFileSync(join(CLIENT, 'manifest.webmanifest'), 'utf8'));
  assert.equal(manifest.name, 'Insight');
  assert.equal(manifest.display, 'standalone');
  // An icon added from the browser opens with a mark the app from the Sklep
  // Play never has, so its purchase is not hidden as in that app (#477).
  assert.equal(manifest.start_url, '/?installed=browser');
  assert.equal(manifest.id, '/');
  // Chrome needs a 192 and a 512 px icon; each file has the size it claims.
  const pngSize = (file) => {
    const png = readFileSync(join(CLIENT, file));
    return `${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`;
  };
  for (const icon of manifest.icons) assert.equal(pngSize(icon.src.slice(1)), icon.sizes, icon.src);
  assert.deepEqual(manifest.icons.map((icon) => icon.sizes).sort(), ['192x192', '512x512', '512x512']);
  assert.ok(manifest.icons.some((icon) => icon.purpose === 'maskable'));
  assert.equal(pngSize('apple-touch-icon.png'), '180x180');
});

test('a service worker makes the game installable and shows a page offline', () => {
  const app = readFileSync(join(CLIENT, 'app.js'), 'utf8');
  assert.match(app, /navigator\.serviceWorker\.register\('\/sw\.js'\)/);
  const worker = readFileSync(join(CLIENT, 'sw.js'), 'utf8');
  // Chrome opens its install dialog only for a worker with a real fetch handler.
  assert.match(worker, /addEventListener\('fetch'/);
  assert.match(worker, /respondWith/);
  // The offline page is asked for as /offline: the static files redirect /offline.html there.
  assert.match(worker, /const OFFLINE_PAGE = '\/offline';/);
  const files = JSON.parse(/const OFFLINE_FILES = (\[[^\]]*\])/.exec(worker)[1].replace(/OFFLINE_PAGE/, "'/offline.html'").replaceAll("'", '"'));
  for (const file of files) assert.ok(existsSync(join(CLIENT, file)), `${file} is missing`);
  // The game's stylesheet never passes through the worker, so an old copy
  // of it cannot stand in for the current one; the offline page has its own.
  assert.ok(!files.includes('/styles.css'));
  const offline = readFileSync(join(CLIENT, 'offline.html'), 'utf8');
  assert.match(offline, /href="\/offline\.css"/);
  assert.doesNotMatch(offline, /styles\.css/);
  assert.match(offline, /href="\/" data-en="Try again">Spróbuj ponownie</);
});

// Google Play (0.2.3): the new account's form asks for "Mam co najmniej 16
// lat" and points to the terms and the privacy policy, in the language shown;
// the login screen and the Ustawienia link to them too.
test('the new account form asks for 16 or over and links the terms and the privacy policy', () => {
  const html = readFileSync(join(CLIENT, 'index.html'), 'utf8');
  const form = /<form id="register-form"[\s\S]*?<\/form>/.exec(html)[0];
  assert.match(form, /<input id="register-adult" name="adult" type="checkbox" required>/);
  assert.match(form, /<span data-i18n>Mam co najmniej 16 lat<\/span>/);
  assert.match(form, /href="\/regulamin" data-href-en="\/terms"/);
  assert.match(form, /href="\/prywatnosc" data-href-en="\/privacy"/);
  assert.match(html, /<p class="version auth-legal">/);
  const app = readFileSync(join(CLIENT, 'app.js'), 'utf8');
  assert.match(app, /adult: data\.adult === 'on'/);
  assert.match(app, /legalLinks\(\)/);
  for (const page of ['regulamin', 'terms', 'prywatnosc', 'privacy', 'usun-konto', 'delete-account', 'zakupy', 'purchases', 'pomoc', 'support']) assert.ok(existsSync(join(CLIENT, `${page}.html`)), page);
});

// The English of what shows outside the game (0.2.2): the offline page, the
// link insightrpg.com/en with its preview, and the app's description.
test('the offline page, the English link and the installed app speak English too', () => {
  const english = JSON.parse(readFileSync(new URL('../data/en/strings.json', import.meta.url), 'utf8'));
  const i18n = readFileSync(join(CLIENT, 'i18n.js'), 'utf8');
  const key = (name) => new RegExp(`const ${name} = '([^']+)'`).exec(i18n)[1];
  // The offline page: every text has its English, and its script reads the
  // language where the game keeps it.
  const offline = readFileSync(join(CLIENT, 'offline.html'), 'utf8');
  assert.match(offline, /<script src="\/offline\.js" defer><\/script>/);
  const texts = [...offline.matchAll(/<(p|a) class="(?:system-text|button[^"]*)"[^>]*>/g)];
  assert.equal(texts.length, 3);
  for (const [tag] of texts) assert.match(tag, /data-en="[^"]+"/, tag);
  const offlineScript = readFileSync(join(CLIENT, 'offline.js'), 'utf8');
  assert.ok(offlineScript.includes(`'${key('LANGUAGE_KEY')}'`) && offlineScript.includes(`'${key('ENGLISH_KEY')}'`));
  // insightrpg.com/en: an English preview, then the game in English.
  const tagline = english['Wejrzyj do miejsca pełnego wyzwań dla śmiałków'];
  const page = readFileSync(join(CLIENT, 'en.html'), 'utf8');
  assert.ok(page.includes(`<meta property="og:description" content="${tagline}">`));
  assert.ok(page.includes(`<meta name="description" content="${tagline}">`));
  assert.match(page, /<meta property="og:url" content="https:\/\/insightrpg\.com\/en">/);
  assert.match(page, /<html lang="en">/);
  assert.doesNotMatch(page, /[ąćęłńóśźż]/i);
  const go = readFileSync(join(CLIENT, 'en.js'), 'utf8');
  assert.ok(go.includes(`localStorage.setItem('${key('LANGUAGE_KEY')}', 'en')`));
  assert.match(go, /location\.replace\('\/'\)/);
  // The installed app's description, the same app in either language.
  const polish = JSON.parse(readFileSync(join(CLIENT, 'manifest.webmanifest'), 'utf8'));
  const englishManifest = JSON.parse(readFileSync(join(CLIENT, 'manifest-en.webmanifest'), 'utf8'));
  assert.deepEqual({ ...englishManifest, description: polish.description, lang: polish.lang }, polish);
  assert.equal(englishManifest.description, tagline);
  assert.equal(englishManifest.lang, 'en');
  assert.match(i18n, /manifest-en\.webmanifest/);
});

// The server's answers as a phone may get them: turned down, lost, or late.
test('the page asks for the character again when an action finds it out of date', async () => {
  const { call, state } = await import('../src/client/state.js');
  const saved = globalThis.fetch;
  const asked = [];
  const answers = [];
  globalThis.fetch = (path, options) => {
    asked.push(`${options.method} ${path}`);
    return answers.shift()();
  };
  const answer = (status, body) => () => Promise.resolve(new Response(JSON.stringify(body), { status }));
  const settled = () => new Promise((resolve) => setTimeout(resolve, 0));
  const home = { name: 'Ala', activity: null, serverTime: 1 };
  const away = { name: 'Ala', activity: { areaId: 'windfalls-edge' }, serverTime: 2 };
  try {
    state.character = home;
    // "Wyrusz" again after the first answer was lost: the server says the
    // character is away, and the page catches up.
    answers.push(answer(409, { error: { code: 'busy', message: 'Postać jest na wyprawie. Poczekaj na jej koniec.' } }), answer(200, { character: away }));
    await assert.rejects(call('POST', '/api/hunts', { areaId: 'windfalls-edge', minutes: 30 }), { code: 'busy' });
    await settled();
    assert.deepEqual(asked, ['POST /api/hunts', 'GET /api/character']);
    assert.deepEqual(state.character, away);

    // A lost answer does the same.
    state.character = home;
    asked.length = 0;
    answers.push(() => Promise.reject(new TypeError('Failed to fetch')), answer(200, { character: away }));
    await assert.rejects(call('POST', '/api/hunts', {}), { code: 'network' });
    await settled();
    assert.deepEqual(asked, ['POST /api/hunts', 'GET /api/character']);
    assert.deepEqual(state.character, away);

    // A read sent before an action's answer, back after it, leaves it shown.
    state.character = home;
    let late;
    answers.push(() => new Promise((resolve) => (late = resolve)), answer(200, { character: away }));
    const read = call('GET', '/api/character');
    await call('POST', '/api/hunts', {});
    late(new Response(JSON.stringify({ character: home }), { status: 200 }));
    await read;
    assert.deepEqual(state.character, away);

    // A read turned down, or a page without a character, asks for nothing more.
    asked.length = 0;
    answers.push(answer(409, { error: { code: 'conflict', message: '…' } }));
    await assert.rejects(call('GET', '/api/quests'));
    state.character = null;
    answers.push(answer(409, { error: { code: 'name_taken', message: '…' } }));
    await assert.rejects(call('POST', '/api/character', {}));
    await settled();
    assert.deepEqual(asked, ['GET /api/quests', 'POST /api/character']);
  } finally {
    globalThis.fetch = saved;
    state.character = null;
  }
});

// "Zgłoś błąd" with a screenshot (screenshot.js): a FormData goes as it is,
// and the browser writes its Content-Type with the parts' boundary; any
// other body goes as JSON, as before.
test('a form with a file goes as it is, without a Content-Type of its own', async () => {
  const { request } = await import('../src/client/api.js');
  const saved = globalThis.fetch;
  const sent = [];
  globalThis.fetch = (path, options) => {
    sent.push(options);
    return Promise.resolve(new Response('{"ok":true}', { status: 201 }));
  };
  try {
    const form = new FormData();
    form.append('text', 'Ekran przestał reagować.');
    form.append('image', new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: 'image/jpeg' }), 'zrzut-ekranu.jpg');
    assert.deepEqual(await request('POST', '/api/bug-reports', form), { ok: true });
    await request('POST', '/api/bug-reports', { text: 'Ekran przestał reagować.' });
    assert.equal(sent[0].body, form);
    assert.equal(sent[0].headers['Content-Type'], undefined);
    assert.equal(sent[1].headers['Content-Type'], 'application/json');
    assert.equal(sent[1].body, '{"text":"Ekran przestał reagować."}');
  } finally {
    globalThis.fetch = saved;
  }
});

// The Targowisko's filters (the author: "filtracja potrzebna w targowisku zeby
// szukac itemy po kategoriach"): only the categories with goods, in the
// order of the data, each with how many, and "Wszystko" once the chosen one
// is empty.
test("the Targowisko's filters show the categories with goods, in order, with how many", async () => {
  const { ALL, categoriesOf, goodsCategory, inCategory, shownCategory } = await import('../src/client/categories.js');
  const slots = JSON.parse(readFileSync(new URL('../data/slots.json', import.meta.url), 'utf8'));
  const slotName = (id) => slots.find((slot) => slot.id === id).name;
  const order = [...slots.map(({ id, name }) => ({ id, name })), { id: 'herb', name: 'Zioła' }, { id: 'material', name: 'Materiały' }];
  const goods = [
    { kind: 'item', item: { slot: 'weapon', name: 'Miecz' } },
    { kind: 'herb', key: 'comfrey' },
    { kind: 'item', item: { slot: 'head', name: 'Kaptur' } },
    { kind: 'item', item: { slot: 'weapon', name: 'Topór' } },
  ];
  const categories = categoriesOf(goods, goodsCategory, order);
  assert.deepEqual(
    categories.map(({ id, name, count }) => [id, name, count]),
    [
      ['head', slotName('head'), 1],
      ['weapon', slotName('weapon'), 2],
      ['herb', 'Zioła', 1],
    ],
  );
  // One category in the order of the list, or all of them.
  assert.deepEqual(inCategory(goods, goodsCategory, 'weapon').map((one) => one.item.name), ['Miecz', 'Topór']);
  assert.equal(inCategory(goods, goodsCategory, ALL), goods);
  // The choice stays while its category has goods, and gives way after.
  assert.equal(shownCategory('weapon', categories), 'weapon');
  assert.equal(shownCategory(ALL, categories), ALL);
  assert.equal(shownCategory('material', categories), ALL);
  assert.equal(shownCategory('weapon', categoriesOf(goods.slice(1, 3), goodsCategory, order)), ALL);
  assert.deepEqual(categoriesOf([], goodsCategory, order), []);
});

// Just enough of the page's DOM for what dom.js builds (h, icon): elements
// with a tag, a class, attributes, text and children, found again by a test.
function fakeDocument() {
  class FakeNode {
    constructor(tag) {
      this.tagName = tag.toUpperCase();
      this.childNodes = [];
      this.attributes = {};
      this.dataset = {};
      this.className = '';
      this.style = { setProperty() {} };
      this.listeners = {};
    }
    append(...nodes) {
      this.childNodes.push(...nodes);
    }
    replaceChildren(...nodes) {
      this.childNodes = nodes;
    }
    setAttribute(name, value) {
      this.attributes[name] = String(value);
    }
    addEventListener(type, listener) {
      (this.listeners[type] ??= []).push(listener);
    }
    get textContent() {
      return this.childNodes.map((node) => (typeof node === 'string' ? node : node.textContent)).join('');
    }
    set textContent(text) {
      this.childNodes = [String(text)];
    }
    // The elements below this one that `match`, in order.
    find(match) {
      return this.childNodes.flatMap((node) => (typeof node === 'string' ? [] : [...(match(node) ? [node] : []), ...node.find(match)]));
    }
  }
  const saved = { Node: globalThis.Node, document: globalThis.document };
  globalThis.Node = FakeNode;
  globalThis.document = { createElement: (tag) => new FakeNode(tag), createElementNS: (namespace, tag) => new FakeNode(tag) };
  return () => {
    for (const [name, value] of Object.entries(saved)) {
      if (value === undefined) delete globalThis[name];
      else globalThis[name] = value;
    }
  };
}

// The Duch budowniczego's bust comes later, once the author approves it
// (residents/builder-spirit.png): until it is on the art list, his part of
// the Kamień węgielny's window stands without it, with all the rest.
test("the Duch budowniczego's part of the stone's window works without his bust", async () => {
  const { SPRITES, residentBust } = await import('../src/client/art.js');
  const { saleRange, spiritGold, spiritPart, surplusOf } = await import('../src/client/builder-spirit.js');
  const camp = JSON.parse(readFileSync(new URL('../data/camp.json', import.meta.url), 'utf8'));
  const data = camp.cornerstone.spirit;
  const spirit = {
    art: data.art,
    name: data.name,
    line: data.line,
    lot: data.lot,
    texts: data.texts,
    goods: [
      { id: 'wood', name: 'Drewno', have: 5000, gold: data.gold.wood, least: Math.ceil(data.lot / data.gold.wood), need: 3200 },
      { id: 'stone', name: 'Kamień', have: 3, gold: data.gold.stone, least: Math.ceil(data.lot / data.gold.stone), need: 0 },
      { id: 'iron-ore', name: 'Ruda żelaza', have: 0, gold: data.gold['iron-ore'], least: Math.ceil(data.lot / data.gold['iron-ore']), need: 0 },
    ],
  };
  const restore = fakeDocument();
  try {
    const listed = SPRITES.residents.ids.includes(spirit.art);
    if (!listed) assert.equal(residentBust(spirit.art), null);
    const sold = [];
    const part = spiritPart(spirit, (good) => sold.push(good.id));
    const text = part.textContent;
    // His bust only once it is on the list, never an empty frame.
    assert.equal(part.find((node) => node.className === 'settlement-resident-bust').length, listed ? 1 : 0);
    assert.ok(text.includes(spirit.name) && text.includes(spirit.line), text);
    const rows = part.find((node) => node.tagName === 'LI');
    assert.equal(rows.length, 3);
    // The price of each, what the builds still need only where they need
    // some, and why too few pieces cannot be sold.
    assert.match(rows[0].textContent, new RegExp(`${data.gold.wood} zł za ${data.lot} szt\\.`));
    assert.match(rows[0].textContent, /potrzeba jeszcze 3\s?200 szt\./);
    assert.doesNotMatch(rows[1].textContent, /potrzeba/);
    assert.match(rows[1].textContent, new RegExp(`Za mniej niż ${spirit.goods[1].least} szt\\.`));
    assert.doesNotMatch(rows[2].textContent, /Za mniej/);
    const buttons = rows.map((row) => row.find((node) => node.tagName === 'BUTTON')[0]);
    assert.deepEqual(buttons.map((button) => button.textContent), ['Sprzedaj', 'Sprzedaj', 'Sprzedaj']);
    assert.deepEqual(buttons.map((button) => 'disabled' in button.attributes), [false, true, true]);
    buttons[0].listeners.click[0]();
    assert.deepEqual(sold, ['wood']);
  } finally {
    restore();
  }
  // The sale's numbers as the server counts them: from the fewest pieces
  // that bring a coin to all, rounded down, and the surplus over the need.
  const [wood, stone] = spirit.goods;
  assert.deepEqual(saleRange(wood), { least: wood.least, most: 5000 });
  assert.equal(saleRange(stone), null);
  assert.equal(spiritGold(wood, data.lot, wood.least), 1);
  assert.equal(spiritGold(wood, data.lot, wood.least - 1), 0);
  assert.equal(spiritGold(wood, data.lot, 1800), Math.floor((1800 * data.gold.wood) / data.lot));
  assert.equal(surplusOf(wood), 1800);
  assert.equal(surplusOf({ ...wood, need: 0 }), null);
  assert.equal(surplusOf({ ...wood, need: 4995 }), null);
});

test('the Labirynt and the Rdzeń have a picture of every room, Artefakt, the Odłamki, the Rdzeń and both backgrounds', () => {
  const labyrinth = JSON.parse(readFileSync(new URL('../data/labyrinth.json', import.meta.url), 'utf8'));
  const size = (file) => {
    assert.ok(existsSync(file), `${file} is missing`);
    const png = readFileSync(file);
    return `${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`;
  };
  const icons = [...labyrinth.rooms.map((room) => `room-${room.id}`), ...labyrinth.core.elements.map((element) => `artifact-${element.id}`), 'shards'];
  for (const name of icons) assert.equal(size(join(CLIENT, 'art', 'labyrinth', `${name}.png`)), '32x32', name);
  assert.equal(size(join(CLIENT, 'art', 'labyrinth', 'core.png')), '96x96');
  for (const name of ['labyrinth', 'labyrinth-hell']) assert.equal(size(join(CLIENT, 'art', 'places', `${name}.png`)), '192x96', name);
});

// A rival's hero whose skill is spent reads the same at the Arena's Karty
// (data/settlement.json) and at a live table (card-duel.js), in Polish and
// in English: the hero is "bohater", so "użyty" (the code review: the live
// table said "(użyta)" and "(used)").
test("a rival's hero used up reads the same at the Arena's Karty and at a live table", () => {
  const data = (path) => JSON.parse(readFileSync(new URL(`../data/${path}`, import.meta.url), 'utf8'));
  const polish = data('settlement.json').arena.cards.texts.rivalHeroUsed;
  const english = data('en/settlement.json').arena.cards.texts.rivalHeroUsed;
  const duel = readFileSync(join(CLIENT, 'card-duel.js'), 'utf8');
  const said = [...duel.matchAll(/t\('(Bohater rywala: \{skill\} \([^)]*\))'/g)].map((found) => found[1]);
  assert.deepEqual(said, [polish]);
  assert.equal(data('en/strings.json')[polish], english);
});

// No underlined links inside the game (the author, 23.12.2026: „wszędzie z
// takich hiperlinków trzeba zrezygnować i dać ładne przyciski”): a small
// button (.quiet-button), a row with a chevron (wayRow in ui.js) or a name on
// its plate (.name-button, .chat-name). Underlined stay the addresses that
// the author and the players write, and one phrase he asked to underline.
// The narrator speaks on every page, the first of them too, and half of the pages' tests load
// his code: it needs none of the game's screens (on 29.12.2026 one import brought all of them).
test('the narrator reaches none of the screens by his imports', () => {
  const seen = new Set([join(CLIENT, 'narrator.js')]);
  for (const file of seen) {
    for (const [, from] of readFileSync(file, 'utf8').matchAll(/^(?:import|export)\s[^;]*?from '(\.[^']+)'/gm)) seen.add(join(dirname(file), from));
  }
  assert.ok(seen.size > 20, `${seen.size}`);
  assert.deepEqual([...seen].map((file) => relative(CLIENT, file)).filter((file) => file.startsWith('screens/') || file === 'layout.js'), []);
});

test('nothing in the game looks like an underlined link but the written addresses', () => {
  const styles = readFileSync(join(CLIENT, 'styles.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = [...styles.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => [selector.trim().replace(/\s+/g, ' '), body]);
  const underlined = rules.filter(([, body]) => /text-decoration(-line)?:[^;]*underline|border-bottom:[^;]*(dashed|dotted) currentColor/.test(body)).map(([selector]) => selector);
  assert.deepEqual(underlined, ['.chat-link, .news-link', '.text-stress']);
  // A link with no class of its own is a legal page's, in a sentence.
  const bare = files.filter((file) => /h\('a', \{ href: ['`]/.test(readFileSync(file, 'utf8'))).map((file) => relative(CLIENT, file));
  assert.deepEqual(bare.sort(), ['screens/insight-pass.js', 'screens/shop-points-app.js', 'screens/shop-points.js']);
});
