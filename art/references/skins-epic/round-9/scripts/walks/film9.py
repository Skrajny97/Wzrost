# film9.py: the two new men walking and riding on the game's own road, 1360 x 1520, four seconds each
import film8 as f
from PIL import Image
N={'bird':'ptak-z-wyraju-mezczyzna','glass':'zywy-witraz-mezczyzna'}; V=[]
for who,name in N.items():
    G=[Image.open(f'g-{who}-{k}.png').convert('RGBA') for k in range(1,9)]
    for n in (1,2):
        F=f.frames(G,Image.open(f'rider-{who}{n}.png').convert('RGBA')); f.write(f'{f.S}skins/ruch/{name}-chod-i-jazda-{n}.mp4',F)
        if n==1: V+=[F[k] for k in (0,6,12)]
        V+=[F[k] for k in ((100,110) if n==1 else (104,))]
s=Image.new('RGB',(6*(f.W*2+6),2*(f.H*2+6)),(90,90,90))
for i,v in enumerate(V): s.paste(v.resize((f.W*2,f.H*2),0),((i%6)*(f.W*2+6),(i//6)*(f.H*2+6)))
s.save('v9film.png'); print(s.size)
