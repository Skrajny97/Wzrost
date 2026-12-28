# The Osada's new board: what is where

For whoever builds it in the game. Drawn on 27.12.2026 in the hand of the accepted camp (camp5). Accepted by the author the same day (3747, 3748) with one note, „tylko przesaturowane są te kolory, zbyt jaskrawe”; the calmer colours below answer it.

## Files

- `board/`: the raw drawings and `board.json`, in the form of the camp's (`camp5/board`): the ground, the thirteen places under their ids of `data/settlement.json`, what stands beside them (`gate`, `well`, `signpost`, `garden`, `hay`, `cart`, `tree`), `torch` (burning) and `torch-off`. Beside each lies its twin under the snow, `<name>-snow.png`, in the same size and for the same place; a burning torch has none.
- `originals/`: the canvases as PixelLab painted them. The orders are `osada-ground-top`, `osada-buildings` and `osada-ground-low` in `art/prompts.json`, their plans in `art/inputs/osada/`. The chosen version is 1, but for the herbalist's hut, the gate, both torches, the hermit's stone and the top of the tavern's chimney, which are from version 2.
- In the game (DECISIONS.md, „Nowa plansza Osady”; the switch `OSADA_BOARD`): `src/client/place-board.js` draws the board from `src/client/osada-board-plan.js` and `src/client/art/osada-board/` (447 KB in all), and `src/client/screens/settlement.js` lays the names on it. `python3 -I tools/place-board-art.py osada` writes the plan and the pictures out of `board/`.

## board.json

- `width` 540, `height` 940, `narrow` 520: as the camp's board, so the same `fit`.
- `places`: the middle and the foot of each: `x = middle - floor(width / 2)`, `y = foot - height`. The name's plate lies under the middle, its top 2 rows under the foot.
- `dots`: where the gold dot of something waiting stands, in the drawing's own pixels.
- `props`: what stands on the ground, its middle and foot, and whether the picture is turned round. `torches`: the middle and the foot of each. `torch.flame`: the middle of the flame in the lit one.
- `tones` and `winter.tones`: the camp's own, one for the ground and one for all that stands on it.
- `calm` and `grey`: see „Colours”.

## Colours

The files in `src/client/art/osada-board/` are finished: nothing is toned as the game runs. What the game paints over them is the light of the day and the glow of the windows and fires (`src/client/board-light.js`), found in the drawings that `shines` and `fires` name. `tools/place-board-art.py` makes them from `board/` in this order:

1. The tone of `tones` or `winter.tones`, as `toned()` in `tools/scene_art.py` lays it. The ground needs no more: it keeps the camp's green. `dim` takes the glare off whatever is brighter than its `knee`, the snow above all (3773, 28.12.2026; the numbers below are from before it).
2. `calm`, on everything that stands on the ground, in summer and in winter. For each pixel, with channels from 0 to 1, `c` is the largest channel less the smallest and `Y` is 0.299 R + 0.587 G + 0.114 B. The new `c` is `below` x `c` up to `knee`, and `below` x `knee` + `above` x (`c` - `knee`) over it; each channel becomes `light` x `Y` + (channel - `Y`) x new `c` / `c`. Only the flame of the burning torch, its first 14 rows, stays as it was.
3. `grey`, for `<id>-grey.png` and `<id>-grey-snow.png`, a place not open yet: every channel is `light` x (0.3 R + 0.59 G + 0.11 B) + `add`, of 255, on the calmed picture.

With them the board's chroma `c` is 0.18 at the 90th percentile and 0.24 at the 98th (before 0.20 and 0.35, the accepted camp 0.17 and 0.29). The oak still reads as four colours and the Zaklinaczka's hut as purple.

## What moves today and must go on moving

- The torches: put out by day, burning from dusk to dawn, each flame and its glow at its own beat (`.board-torch-flame`, `.board-torch-glow`). They stand still with „Animacje” off.
- The interface in motion (0.8.90, 3635-3641, `ui-fx.js`; DECISIONS.md, „Animacje interfejsu i Osady”). Nearly all of it plays inside the places and in the bars, so a new board does not touch it: the notes of the Tablica, the acorn that flies to its leaf in the oak's window, the rumour and the affixes, the chests, the purse. Three things meet the board itself:
  - The screen clears up out of the dark when the Osada opens (`ui-screen-in`). The board must be painted by then, not come in after it. In the mock-up it is, in the first frame that shows it: `pictureFrom` keeps the loaded pictures between two looks.
  - On a computer the oak's line beside the board slides on from where the player saw it last, and an acorn flies into it (`oakLine`). It stays beside the new board as it is.
  - What a finger presses gives way under it. Today the place's picture shrinks a little; on the new board all the drawings share one canvas, so the name gives way instead and its edge turns gold.
- The light of the hour on the whole board (dawn, dusk, night), as a filter on the canvas, and New Year's fireworks over it (`boardFireworks`).

## To keep in mind

- A place not open yet has a grey picture of its own. Places that open later are absent: their trodden clearings stay empty, as in the picture with the first places.
- Names keep clear of the tabs on a phone's edges: 27 px on the left, 32 px on the right.
- Names, padlock lines, drawings, props, torches and tabs were measured with the game's letters in every stage in which the places open (levels 20, 25, 30, 35, 40, 45, 50, class 50, level 100), in Polish at 320, 340, 360, 375, 384, 393, 412, 430, 1366 and 1920 px, in English at 320, 360, 384, 412, 430 and 1366: none lies on another. Three spots have no room to spare, so measure again when a place moves or a name grows: the padlock line of the oak between the names of the Tablica and the Pracownia, that of the Salon beside the forge at 320 px, and the English name of the Pracownia with its padlock beside the forge's eaves at 320 px.
- On a phone wide enough for no whole step more (375, 390, 430 px at three pixels to one) the board stands in a frame, as the camp's.
- On a computer one pixel of the drawing takes one of the page's: at 1920 x 1080 the whole board is in sight, at 1366 x 768 the page scrolls, as with the camp. The title, the oak's line and the residents' standings stand beside it.
- `x`, `y`, `flip` and `torches` in `data/settlement.json` serve only today's board.
- `test/osada-board.test.js` holds the plan to the drawings; `test/pace-page.test.js`, `test/andrzejki-page.test.js` and `test/resident-relation-page.test.js` look at both boards.
