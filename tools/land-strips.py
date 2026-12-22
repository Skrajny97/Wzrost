# The lands behind the walkers on the Walka scene (src/client/scenes.js;
# data/animations.json, walk.lands): each strip in src/client/art/scenes/
# lands/ is the land's own picture (src/client/art/lands/) and its mirror
# side by side, so it goes round without a seam and needs no drawing of its
# own. A new land gets its strip here; tools/validate-data.mjs fails for a
# land without one.
# Usage: python3 -I tools/land-strips.py <repo> [--write]
#   without --write says which strips are missing or not their land's.
import json
import os
import sys
from PIL import Image, ImageChops, ImageOps

repo = sys.argv[1]
write = '--write' in sys.argv[2:]
regions = json.load(open(f'{repo}/data/regions.json', encoding='utf-8'))
regions = regions['regions'] if isinstance(regions, dict) else regions
wrong = 0
for region in regions:
    if region.get('soon'):
        continue
    land = Image.open(f"{repo}/src/client/art/lands/{region['id']}.png").convert('RGB')
    strip = Image.new('RGB', (land.width * 2, land.height))
    strip.paste(land, (0, 0))
    strip.paste(ImageOps.mirror(land), (land.width, 0))
    path = f"{repo}/src/client/art/scenes/lands/{region['id']}.png"
    kept = Image.open(path).convert('RGB') if os.path.exists(path) else None
    if kept is not None and kept.size == strip.size and ImageChops.difference(kept, strip).getbbox() is None:
        continue
    wrong += 1
    print(f"{region['id']}: {'inny niż obraz krainy' if kept else 'brak pasa'}{', zapisany' if write else ''}")
    if write:
        strip.save(path, optimize=True)
if wrong and not write:
    sys.exit(1)
if not wrong:
    print('Pasy wszystkich krain są zgodne z ich obrazami.')
