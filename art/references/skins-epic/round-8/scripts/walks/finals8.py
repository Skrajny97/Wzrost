# finals8.py: the moth woman's finals (portrait, walk, two riders) and their masks for the effects, after the legend of masks.py and masks4.py
import json,sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/walk','/tmp/claude-0/s/948221237035/scratchpad/skins/art3']
from PIL import Image
import masks as m, masks4 as m4, masks5 as m5
from masks import box,paint,shift
O=m.O; S='/tmp/claude-0/s/948221237035/scratchpad/skins/'; nm=lambda c:'%02x%02x%02x'%c[:3]
EYE=lambda c:nm(c) in ('ffc83c','fffbe0','ffb02e','8a4a10')
def walk(im):
    out=m4.walk_shadow(im); D=eval(open(S+'walk/place-shadow.txt').read())
    for k in range(8):
        f=im.crop((128*k,0,128*k+128,128)); x,y=D[k]
        for (a,b),n in paint(f,[('eyes',EYE,[shift(box(69,27,74,31),x,y)])]).items(): out[128*k+a,b]=n
    return out
def rider(im): return paint(im,[('eyes',EYE,[box(44,28,54,36)]),('skull',m4.moth,[box(14,72,36,92)]),('ring',m4.ring,[box(14,68,36,93)])])
def portrait(im):
    warm=lambda c:c[0]>c[2]+60 and c[0]>150; pale=lambda c:c[0]>225 and c[1]>200
    return paint(im,[('eyes',EYE,[box(42,19,53,26)]),('blades',lambda c:warm(c) or pale(c),[[(13,82),(24,70),(32,70),(33,78),(20,90),(13,90)],[(48,82),(61,70),(70,72),(70,80),(52,91),(48,90)]]),('skull',pale,[box(16,92,24,103),box(77,93,84,103)]),('ring',warm,[box(9,88,30,113),box(73,88,88,116)])])
if __name__=='__main__':
    sh=Image.open('moth-woman-sheet.png'); assert sh.mode=='P' and sh.size==(1024,128)
    for p in (S+'ruch/cma-kobieta-chod-gra.png',O+'zmierzchnica-female-walk.png'): sh.save(p,transparency=0,optimize=True)
    for n in (1,2):
        r=Image.open(f'rider-moth{n}.png').convert('RGBA'); assert r.size==(96,104) and not sum(r.getchannel('A').histogram()[1:255])
        for p in (S+f'ruch/cma-kobieta-jazda-{n}-gra.png',O+f'zmierzchnica-female-rider-{n}.png'): r.save(p,optimize=True)
        g=Image.new('RGBA',r.size,(26,33,20,255)); g.alpha_composite(r); g.convert('RGB').resize((576,624),0).save(S+f'ruch/cma-kobieta-jazda-{n}-x6.png',optimize=True)
    Image.open(S+'ocena6/cma-kobieta-E-gra.png').save(O+'zmierzchnica-female.png',optimize=True)
    info=json.load(open(O+'masks.json')); V=[]
    for n,g in {'zmierzchnica-female-walk':walk,'zmierzchnica-female-rider-1':rider,'zmierzchnica-female-rider-2':rider,'zmierzchnica-female':portrait}.items():
        im=Image.open(O+n+'.png').convert('RGBA'); o=g(im); m.solid(o,128 if im.width==1024 else 9999,((('ring',),4),(('skull',),4))); k=Image.new('RGBA',im.size,(0,0,0,0)); q=k.load(); p=im.load(); cols={}
        assert all(p[v][3] for v in o)
        for (x,y),t in o.items(): q[x,y]=(*m.LEGEND[t],255); c='#%02x%02x%02x'%p[x,y][:3]; cols.setdefault(t,{}); cols[t][c]=cols[t].get(c,0)+1
        k.save(O+n+'-mask.png',optimize=True); info['pictures'][n+'.png']={'mask':n+'-mask.png','size':list(im.size),'parts':{t:{'pixels':sum(v.values()),'colours':sorted(v,key=v.get,reverse=True)} for t,v in cols.items()}}; print(n,{t:sum(v.values()) for t,v in cols.items()}); V.append((im,k))
    json.dump(info,open(O+'masks.json','w'),indent=1)
    W=Image.new('RGB',(2100,2*4*128+20),(60,60,60)); x=0
    a,b=V[0]
    for i,(im,k) in enumerate(((a.crop((0,0,512,128)),b.crop((0,0,512,128))),)):
        for j,pic in enumerate((im,k)): g=Image.new('RGBA',pic.size,(26,33,20,255)); g.alpha_composite(pic); W.paste(g.convert('RGB').resize((2048,512),0) if j==0 else g.convert('RGB').resize((2048,512),0),(0,j*520))
    W.save('v8m.png')
