# riders10.py: the riders of the two women on the large box (96 x 104, saddle at 42, 67): the skin of the portraits, the eyes' light, short reins in front of the hands like on the accepted riders
import json,os,sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/art3','/tmp/claude-0/s/948221237035/scratchpad/skins/even']
from PIL import Image
from finish3 import tidy
import cuirass
from bodies import rgb,HX,lum,sat,poly,N4,N8,CL
W='../walk/'
SKIN={'e3aa8a':'eab087','bb7b65':'cb8e71','be846c':'cb8e71','a06e59':'97653f','986552':'97653f','855039':'6d4939','f1ac89':'eab087','c58063':'cb8e71','b0775b':'cb8e71','8d5a42':'97653f'}
def put(p,rows):
    for (x,y),row in rows.items():
        for i,h in enumerate(row.split()):
            if h!='.': p[x+i,y]=CL if h=='-' else rgb(h)
def skin(p,boxes):
    for x0,y0,x1,y1 in boxes:
        for y in range(y0,y1+1):
            for x in range(x0,x1+1):
                if p[x,y][3] and HX(p[x,y]) in SKIN: p[x,y]=rgb(SKIN[HX(p[x,y])])
def reins(p,x,y,P,own=()):
    """PixelLab's long reins go, two short ends stay."""
    for v in poly(P):
        c=p[v]
        if c[3] and v not in own and lum(c)<78 and c[0]>c[2]+14 and HX(c) not in ('6d4939',): p[v]=CL
    for i,(a,b) in enumerate(((0,0),(1,0),(2,0),(3,1),(4,1),(-1,2),(0,2),(1,3),(2,3),(3,4),(4,4),(5,4))):
        if not p[x+a,y+b][3]: p[x+a,y+b]=rgb(('3b2a1e','2a1d14')[i%2])
def birdw(n):
    im=Image.open(f'{W}baked10/skin-epic-bird-female-{n}.png').convert('RGBA'); p=im.load()
    if n==1:
        skin(p,[(43,33,50,41),(52,50,57,58)]); put(p,{(45,31):'258151 57edcd e1fdf8 57edcd'}); reins(p,58,56,[(57.4,50),(70,50),(70,66),(55.4,66),(55.4,58.6),(57.4,57)])
        for v in ((56,57),(57,57),(56,58)):
            if HX(p[v])=='412412': p[v]=CL
        for x in range(53,56): p[x,58]=rgb('0d0602')
    else:
        skin(p,[(45,35,52,42),(55,52,62,59)]); put(p,{(47,31):'57edcd e1fdf8 e1fdf8',(48,32):'57edcd e1fdf8 57edcd'}); reins(p,63,57,[(62.6,50),(74,50),(74,66),(55.4,66),(55.4,59.4),(62.6,59.4)])
        p[61,55]=rgb('97653f'); p[56,58]=rgb('0d0602')
        for v in ((56,60),(56,61),(57,62)): p[v]=CL
    return im
def glassw(n):
    im=Image.open(f'{W}baked10g/skin-epic-glass-female-{n}.png').convert('RGBA'); p=im.load()
    SKIN.update({'f1ae8c':'eab087','ca8365':'cb8e71','8f4f3b':'97653f','8f6951':'97653f','c0806a':'cb8e71','b66e51':'b27460','9c5d48':'97653f','986b56':'97653f','855c45':'6d4939'})
    skin(p,[(41,34,48,43),(51,53,57,59)]); own=set(); reins(p,59 if n==1 else 58,57,[(57.4,50),(72,50),(72,63),(51.4,63),(51.4,60),(56.4,59.4)])
    if n==1 and not p[57,59][3]: p[57,59]=rgb('2a1d14')      # the lower rein starts at the hand
    for x,y in [(x,y) for y in range(70,82) for x in range(46,68)]:      # dots beside the knee and under the thigh
        if p[x,y][3] and sum(p[x+a,y+b][3]>0 for a,b in N8)<=2: p[x,y]=CL
    for x in range(61,66):
        for y in range(72,78):
            if p[x,y][3] and lum(p[x,y])<24 and not any(p[x+a,y+b][3] and lum(p[x+a,y+b])>=24 for a,b in N8): p[x,y]=CL
    if n==2:
        for v in ((52,60),(55,60)): p[v]=CL
    for v in ((53,74),(53,76)): p[v]=CL
    up=3 if n==1 else 2; g=Image.new('RGBA',im.size,CL); g.paste(im,(0,-up))      # as high in the saddle as her man
    json.dump(sorted(cuirass.ride(g,n)),open(f'chest-glassw-{n}.json','w')); return g
if __name__=='__main__':
    for who in sys.argv[1:]:
        for n in (1,2):
            im=globals()[who](n); print(who,n,'crumbs',tidy(im,3),im.getbbox()); im.save(f'{W}rider-{who}{n}.png')
