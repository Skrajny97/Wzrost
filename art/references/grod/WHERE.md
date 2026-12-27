# The guild's court (gród), its new board: what is where

For whoever builds it in the game. Drawn on 27.12.2026 in the hand of the accepted camp and Osada, in the Osada's calmer colours. Accepted by the author the same day (3750), with the winter and with the order of the page at 1366 px.

It is today's court (1368) in the new hand: the castle on its rock between the river and the forest, two courtyards with the ledge and its stairs between them, the oaks and birches, the well, the fire, and the same eight places under the same names. Only the winter is new: today's court has none.

## Files

- `board/`: the raw drawings and `board.json`, in the form of the Osada's (`art/references/osada/board`): the ground, the eight places under their ids of `data/guilds.json` (`board.places`), and what stands beside them, `well` and `fire`. Beside each lies its twin under the snow, `<name>-snow.png`, in the same size and for the same place. `stone-mask.png`: which pixels of the ground are stone (see „Colours”).
- `originals/`: the canvases as PixelLab painted them: `ground-top`, `ground-low`, `places-1`, `places-2` and `mend` (the joints of the cliffs at both edges). The orders are `grod-ground-top`, `grod-ground-low`, `grod-places` and `grod-mend` in `art/prompts.json`, their plans in `art/inputs/grod/`. From `places-2` come the Sala Narad, the Plac Wymiany, the Leże Bestii, the Namiot Wojenny and the fire, from `places-1` the rest. The castle's walls and towers are those of today's accepted picture, `src/client/art/guild-board/guild-court.png`, moved apart pixel for pixel, and the stag on the tent is the one of today's tent.
- In the game (DECISIONS.md, „Nowa plansza grodu gildii”; the switch `COURT_BOARD`): `src/client/place-board.js`, the Osada's painter, draws the board from `src/client/guild-court-plan.js` and `src/client/art/guild-court/` (276 KB in all), `src/client/guild-board.js` lays the names on it, and `src/client/guild-siege.js` fights the siege on the same castle. `python3 -I tools/place-board-art.py grod` writes the plan and the pictures out of `board/`.

## board.json

- `width` 540, `height` 940, `narrow` 520: as the camp's and the Osada's boards, so the same `fit`.
- `places`: the middle and the foot of each: `x = middle - floor(width / 2)`, `y = foot - height`. The name's plate lies under the middle, its top 2 rows under the foot.
- `dots`: where the gold dot of something waiting stands, in the drawing's own pixels.
- `props`: the middle and the foot of the well and the fire, which are drawn apart from the ground.
- `tones`, `winter.tones`, `calm`: the Osada's. `stone`: the tone of walls and rocks, see „Colours”.
- `siege`: the sections of the Oblężenie on this castle, see there.

## Colours

The files in `src/client/art/guild-court/` are finished: nothing is toned as the game runs. `tools/place-board-art.py` makes them from `board/` by these rules.

1. The ground: every pixel is toned once, as `toned()` in `tools/scene_art.py` does it, with `stone.tone` (under the snow `stone.winter`) where `stone-mask.png` is 255, and with `tones.ground` (`winter.tones.ground`) where it is 0. The mask has no greys and serves both seasons. Without it the grey walls turn blue under the ground's tone. `calm` never touches the ground.
2. The places, the well and the fire: `tones.building` (`winter.tones.building`), then `calm`, as in the Osada (`art/references/osada/WHERE.md`, „Colours”, 2).

## What moves today and must go on moving

- None of the accepted animations 3635-3641 (0.8.90) plays on the court itself. What the interface does everywhere holds here too: the screen clears up out of the dark (`ui-screen-in`), so the board must be painted in the first frame that shows it, and what a finger presses gives way under it. All the drawings share one canvas, so on the new board the name gives way and its edge turns gold.
- The light of the hour on the whole board (dawn, dusk, night), as a filter on the canvas, with today's values.
- The gold dots, and the weekly Sława above the board, are as they were.
- On the Oblężenie's field: the ring under attack breathes (`siege-pulse`), and the effects of `guild-fx.js` that touch the field (an order given, the turn's news; accepted 1456-1467) play on the sections' tags. It finds a tag by its number, so the sections keep their order in `SIEGE_SECTIONS`.

## The Oblężenie on this castle

The siege's field (`field` in `guild-siege.js`) stands on this castle where the board does. `siege` in `board.json` holds the seven sections for it, in the form and the order of the old ones (`SIEGE_SECTIONS` in `guild-board-art.js`), in this board's pixels.

- The field shows rows 0 to 832 (`siege.field`): 540 / 832 in place of 320 / 424, in `.siege-field` and in the desktop `max-width`. On a phone it is a sixth taller than today.
- The marks are drawn in the units of the old picture, 320 wide, so their strokes, dashes and corners keep the old numbers.
- On it stand the ground and the Sala Narad alone, as today.
- Dimmed under the marks, from the finished copies: the ground `saturate(0.75) brightness(0.8)` and the Sala Narad `saturate(0.75) brightness(0.85)`. Under the snow `saturate(0.8) brightness(0.55)` and `saturate(0.8) brightness(0.72)`, and there the closed sections need a lighter line, `--mark: #e4e6d6`.
- Tried with the game's own styles at 258 (the order sheet), 288, 328, 382 and 480 px, in Polish and in English, also with every section open at once, 30 orders and 100% on each: no tag past the edge, none on another. Tried on a page of its own, then in the siege itself.
- The author has accepted the court (3750) and the siege on it (3755), both on 27.12.2026.

## To keep in mind

- The court has no looks by the guild's level and no padlocks: the server always sends all eight places.
- Names keep clear of the tabs on a phone's edges: 27 px on the left, 32 px on the right.
- Names, drawings, trees, walls and tabs were measured with the game's letters at 320, 340, 360, 375, 384, 393, 412, 430, 1366 and 1920 px, in Polish and in English: none lies on another. Three spots have no room to spare, so measure again when a place moves or a name grows: „Notice Board” beside the telescope of the Laboratorium at 320 px (it all but touches it), „Laboratorium” beside the east wall at 320 px (2 px of the drawing), and the name of the Brama Wypraw beside the right tab at 360 px (3 px).
- On a computer the board takes 540 px and the rest of the page stands beside it. At 1366 px only 190 px are left there, so below 340 px „Powrót” stands over the crest and the name, and the places stand one under another (`@container court-side`).
- The narrator points at the board (`data-guide="guild-tabs"`) and at the places (`guild-place-<id>`); both marks are on the new board. Its words name no spot on the picture, so they still hold.
- Of the old pictures only the gate on the map behind it lives on (`guild-map.js`, `guild-gate` at 64 x 48). The clips of the siege's tutorial (`src/client/video/siege-tutorial`) show the new castle: when it changes, record them again with `tools/siege-clips.cjs`.
- `tools/validate-data.mjs` (`checkGuildBoard`) and `test/client.test.js` look for the old pictures by the `art` of `data/guilds.json`, so these stay as long as the names do.
- `test/guild-court.test.js` holds the plan to the drawings and to the sections of the siege.
