# pack.py: the finished oak in the houses' format (palette, clear ground), the boards with all the houses and the folder for the repository
import glob,os,shutil
from PIL import Image
from board import board
S='/tmp/claude-0/s/948221237035/scratchpad/oak/'; O=S+'out/'; os.makedirs(O+'drafts',exist_ok=True); os.makedirs(O+'scripts',exist_ok=True)
def save(im,f):
    """Exact colours in a palette, 0 the clear ground, as the other pictures of the Osada."""
    im=im.convert('RGBA'); L=sorted({c for c in im.get_flattened_data() if c[3]}); assert len(L)<256 and all(c[3]==255 for c in L); at={c:i+1 for i,c in enumerate(L)}; P=Image.new('P',im.size,0); P.putpalette([0,0,0]+[v for c in L for v in c[:3]]); P.putdata([at.get(c,0) if c[3] else 0 for c in im.get_flattened_data()]); P.save(f,transparency=0,optimize=True)
    b=Image.open(f).convert('RGBA'); assert all((p==q) or (not p[3] and not q[3]) for p,q in zip(b.get_flattened_data(),im.get_flattened_data())); return len(L),os.path.getsize(f)
if __name__=='__main__':
    for a,b in (('oak-summer.png','oak.png'),('oak-winter.png','oak-winter.png')): im=Image.open(a); print(b,im.size,*save(im,O+b))
    for w,n in ((False,'board-summer'),(True,'board-winter')): g=board(w,'day',Image.open(O+('oak-winter.png' if w else 'oak.png')),(50,17)); g.resize((1152,2304),0).save(O+n+'-x3.png',optimize=True); g.save(O+n+'.png',optimize=True); print(n,os.path.getsize(O+n+'-x3.png')//1024,'kB')
    for k,(p,m) in enumerate((('oak-1','round-1'),('oak-2','round-2'))):
        for i in range(4): shutil.copy(glob.glob(f'drafts/{p}-2026*-{i}.png')[0],O+f'drafts/{m}-version-{i+1}.png')
    for i,f in enumerate(['558206697','65449340','908095861','942014495']): shutil.copy(glob.glob(f'drafts/osada-oak-snow-*-{f}-0.png')[0],O+f'drafts/snow-version-{i+1}.png')
    for f in ('guide.py','guide2.py','join.py','snow.py','snow2.py','winter.py','board.py','look.py','pack.py'): shutil.copy(f,O+'scripts/'+f)
