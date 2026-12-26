# eight.py <walk prefix> <name>: out/<name>-8-klatek.png (all frames enlarged six times) and out/<name>-chod-gra.png (the sheet for the game, 1024 x 128)
import sys
from PIL import Image
from view import on
from walker import sheet
pre,name=sys.argv[1:3]; F=[Image.open(f'{pre}-{k}.png').convert('RGBA') for k in range(1,9)]; z=6; g=6
W=Image.new('RGB',(4*(100*z+g),2*126*z+g),(90,90,90))
for k,f in enumerate(F): W.paste(on(f.crop((0,0,100,126))).resize((100*z,126*z),0),((k%4)*(100*z+g),(k//4)*(126*z+g)))
W.save(f'out/{name}-8-klatek.png',optimize=True); sheet(F,f'out/{name}-chod-gra.png'); print(W.size)
