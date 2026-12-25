# riders_fix.py: the four riders on the large box finished by hand; the mage's head is the head of his walk, made smaller by whole rows and columns
import sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/art2','/tmp/claude-0/s/948221237035/scratchpad/skins/art3']
from PIL import Image
from finish import hx, put
from finish3 import inside
CL=(0,0,0,0)
B=lambda n:Image.open(f'baked/{n}-clean.png').convert('RGBA')
def head():
    """The head of the walk's start frame: crown, hair and face, without 7 rows and 5 columns that repeat their neighbours."""
    s=Image.open('start-mage.png').convert('RGBA').load(); mask=[(53,4),(80,4),(80,33),(76,38),(66,38),(63,34),(61,31),(57,27),(54,20)]
    rows=[y for y in range(7,38) if y not in (9,13,16,20,25,33,36)]; cols=[x for x in range(55,78) if x not in (57,60,64,66,72)]
    im=Image.new('RGBA',(len(cols),len(rows)),CL); p=im.load()
    for j,y in enumerate(rows):
        for i,x in enumerate(cols):
            c=s[x,y]
            if c[3] and inside(mask,x+.5,y+.5) and not (y>30 and c[2]>c[0]+14): p[i,j]=c
    return im,cols.index(76),rows.index(28)
GOLD={'ffe48e':'f9dc62','fff3b0':'fff3b0'}
def gold(p,box):
    for y in range(box[1],box[3]+1):
        for x in range(box[0],box[2]+1):
            if p[x,y][3] and '%02x%02x%02x'%p[x,y][:3]=='ffe48e': p[x,y]=hx('f9dc62')
def mage(n,nose,eye,wipe):
    im=B(n); p=im.load(); h,hx0,hy0=head()
    for (x0,y0,x1,y1) in wipe:
        for y in range(y0,y1+1):
            for x in range(x0,x1+1): p[x,y]=CL
    im.alpha_composite(h,(nose-hx0,eye-hy0)); return im
def mage1():
    im=mage('skin-epic-mage-male-1',48,32,[(32,14,51,27),(38,28,50,36),(42,37,50,38)]); p=im.load()
    low=im.crop((0,89,36,104)); c=low.load()          # the cloud ends above his foot, as a cloak on horseback does
    for y in range(80,104):
        for x in range(0,36):
            p[x,y]=c[x,y-80] if y-80<15 else CL
    robe=B('skin-epic-mage-male-1').load()
    for y in range(80,87):          # the robe's back edge stays as it was drawn
        for x in range(35,38): p[x,y]=robe[x,y]
    for x in range(10,36):          # and the cloud keeps its dark line underneath
        for y in range(79,100):
            if p[x,y][3] and (y==103 or not p[x,y+1][3]) and max(p[x,y][:3])>30: p[x,y]=hx('0b0a14')
    gold(p,(8,45,50,95)); return im
def mage2():
    im=mage('skin-epic-mage-male-2',49,31,[(35,14,52,26),(41,27,51,36)]); p=im.load(); gold(p,(8,45,50,95)); return im
def warrior1():
    im=B('skin-epic-warrior-male-1'); p=im.load()
    put(p,{30:(49,'708995 3a4650 5a646c'),31:(48,'cb8e71 b27460 f2fbfc 4fbdf0 b27460')}); return im
def warrior2():
    im=B('skin-epic-warrior-male-2'); p=im.load()
    put(p,{30:(49,'cb8e71 f2fbfc f2fbfc'),31:(48,'97653f cb8e71 f2fbfc 4fbdf0 b27460 cb8e71'),32:(50,'cb8e71 cb8e71 97653f')})
    for y in range(49,63):          # thin reins like every rider's
        for x in range(62,74):
            q=p[x,y]
            if q[3] and q[0]>q[2]+18 and p[x,y-1][3] and p[x,y-1][0]>p[x,y-1][2]+18: p[x,y]=CL
    return im
if __name__=='__main__':
    SK={'eab087':'ffe48e','cb8e71':'f0b838','b27460':'dca936','97653f':'c08a34'}
    for g in (warrior1,warrior2,mage1,mage2):
        im=g(); p=im.load(); who=g.__name__
        for y in range(40,96):          # gold in the lightning, no skin below the beard; skin only on the face and the hands
            for x in range(8,51 if who.startswith('mage') else 60):
                c='%02x%02x%02x'%p[x,y][:3]
                if p[x,y][3] and c in SK: p[x,y]=hx(SK[c] if who.startswith('mage') else '898a85')
        im.save(f'rider-{who}.png'); print(who,im.size,im.getbbox())
