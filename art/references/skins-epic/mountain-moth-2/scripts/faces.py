# faces.py <name> <walk|ride> <second numbers of the span, by commas>: the face of every tone against the same tone's portrait: the middle and the light quarter of the skin, by its light (0-255)
import json,subprocess,sys,re
import numpy as np
from PIL import Image
name,kind=sys.argv[1:3]; A='src/client/art/'; op=lambda p:np.array(Image.open(p).convert('RGBA')).astype(int); Y=lambda a:.2126*a[...,0]+.7152*a[...,1]+.0722*a[...,2]
tones=['']+['-'+t['id'] for t in json.load(open('data/skins.json'))['skins'] if t.get('ramp')]
por=[op(f'{A}portraits/{name}{t}.png') for t in tones]; skin=np.zeros(por[0].shape[:2],bool)
for p in por[1:]: skin|=(p!=por[0]).any(2)
f,e=('walkers','-walk') if kind=='walk' else ('riders','-rider'); m=op(f'art/epic/{name}{e}.map.png')[...,0]==255
print('portrait skin',skin.sum(),'figure skin',m.sum())
def row(get,mask): return ' '.join('%3d/%3d'%(np.percentile(Y(p[mask]),50),np.percentile(Y(p[mask]),85)) for p in get)
print('%-14s'%'tone',' '.join('%7s'%(t[1:] or 'drawn') for t in tones)); print('%-14s'%'portrait',row(por,skin))
J=f'tools/{"walk" if kind=="walk" else "rider"}-tones.json'; keep=open(J,encoding='utf8').read()
for b in sys.argv[3].split(','):
    lo,hi=b.split(':'); s=re.sub(r'("'+name+r'": \{ "span": )\[[^\]]*\]',r'\1['+lo+', '+hi+']',keep); open(J,'w',encoding='utf8').write(s)
    subprocess.run(['python3',f'tools/{"walk" if kind=="walk" else "rider"}-tones.py','--ids',name],capture_output=True); print('%-14s'%f'{lo}..{hi}',row([op(f'{A}{f}/{name}{t}.png') for t in tones],m))
open(J,'w',encoding='utf8').write(keep); subprocess.run(['python3',f'tools/{"walk" if kind=="walk" else "rider"}-tones.py','--ids',name],capture_output=True)
