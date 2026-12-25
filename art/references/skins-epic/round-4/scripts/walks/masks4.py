# masks4.py: the masks of round four's finals (women's walks and riders, Zmierzchnica), after the same legend as masks.py
import json,sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/walk','/tmp/claude-0/s/948221237035/scratchpad/skins/art3']
from PIL import Image
import masks as m
from masks import box
from masks import shift,paint,spread,light,blue,gold,notskin,violet
O=m.O; nm=lambda c:'%02x%02x%02x'%c[:3]
m.LEGEND.update({'skull':(255,250,170),'ring':(210,150,40),'blades':(255,170,0)}); m.SAY.update({'skull':'the golden skull on the moth wing','ring':'the golden ring round it','blades':'the daggers of light'})
EYE=lambda c:nm(c) in ('2f9fe8','0e3a66','f2fbfc','4fbdf0','8fe4ff','2f7fd0')
SILVER=lambda c:c[2]-c[0]<16 and c[2]-c[1]<11
def walk_warrior_woman(im):
    RIM=json.loads(open('/tmp/claude-0/s/948221237035/scratchpad/skins/walk/rim.json').read()); out={}; HY=[1,0,-1,-1,1,-1,-1,-1]
    for k in range(8):
        f=im.crop((128*k,0,128*k+128,128)); g=RIM[k]-45; y=HY[k]
        peak=shift([(48,27),(48,19),(54,11),(60,20),(59,27),(55,29)],0,y); guard=shift([(42,43),(49,32),(54,26),(58,29),(66,38),(67,45),(62,49),(43,48)],g if g<3 else 2,y)
        if g>=3: guard=shift([(45,43),(50,33),(55,26),(59,28),(68,38),(69,45),(64,49),(45,48)],0,y)
        o=paint(f,[('eyes',lambda c:nm(c) in ('2f9fe8','0e3a66'),[box(62,20,80,34)]),('snow',light,[peak,guard]),('water',blue,[box(4,45,60,118)])]); spread(f,o,'foam',('water','foam'),light,[box(4,84,50,118)])
        for (a,b),n in o.items(): out[128*k+a,b]=n
    return out
def walk_mage_woman(im):
    out={}; D=eval(open('/tmp/claude-0/s/948221237035/scratchpad/skins/walk/place-mage-woman.txt').read()); cloud=lambda c:violet(c) and c[2]-c[0]>=20 and not SILVER(c)
    for k in range(8):
        f=im.crop((128*k,0,128*k+128,128)); x,y=D[k]
        o=paint(f,[('crown',gold,[shift(box(52,2,80,24),x,y)]),('eyes',lambda c:nm(c) in ('ffffff','fff3b0','ffd23c'),[shift(box(69,27,74,30),x,y)]),('vein',lambda c:gold(c) and notskin(c) and nm(c) not in ('c83a46','d8505a','b02c3a','dee0e2','f5f7fa'),[shift(box(65,28,71,37),x,y)]),
                   ('lightning',lambda c:gold(c) and notskin(c),[box(4,44,58,104),box(62,40,76,66)]),('cloud',cloud,[shift(box(38,28,68,52),0,y),shift(box(68,34,82,52),0,y),box(4,46,56,118)])])
        for (a,b),n in o.items(): out[128*k+a,b]=n
    return out
def rider_warrior_woman(im):
    o=paint(im,[('eyes',lambda c:nm(c)=='2f9fe8',[box(42,30,50,36)]),('snow',light,[[(29,38),(33,28),(37,27),(38,34),(31,39)],[(31,39),(36,33),(42,36),(45,40),(45,45),(30,46)]]),('water',blue,[box(14,44,38,96)])]); spread(im,o,'foam',('water','foam'),light,[box(14,66,38,96)]); return o
def rider_mage_woman(im):
    cloud=lambda c:violet(c) and c[2]-c[0]>=20 and not SILVER(c)
    return paint(im,[('crown',gold,[box(30,14,51,29)]),('eyes',lambda c:nm(c) in ('ffffff','fff3b0','ffd23c'),[box(41,30,47,34)]),('vein',lambda c:gold(c) and notskin(c) and nm(c) not in ('dee0e2','f5f7fa'),[box(39,30,44,40)]),('lightning',lambda c:gold(c) and notskin(c),[box(8,48,36,90),box(43,43,50,56)]),('cloud',cloud,[box(26,32,50,50),box(8,46,36,90)])])
moth=lambda c:nm(c) in ('fff3b0','fde987','e9c35b'); ring=lambda c:nm(c) in ('efc975','d3af6b','b08a48','9a7434'); burn=lambda c:nm(c) in ('ffae1e','fff6cc','e08414','9a540c')
def walk_shadow(im):
    out={}
    for k in range(8):
        f=im.crop((128*k,0,128*k+128,128)); p=f.load(); o=paint(f,[('eyes',burn,[box(58,18,80,38)])])
        core=[(x,y) for y in range(76,114) for x in range(2,46) if p[x,y][3] and nm(p[x,y]) in ('fff3b0','fde987')]; cx=sum(x for x,_ in core)/len(core); cy=sum(y for _,y in core)/len(core)
        for y in range(76,116):
            for x in range(2,50):
                c=p[x,y]; d=((x-cx)**2+(y-cy)**2)**.5
                if not c[3]: continue
                if d<5.2 and c[0]>150 and c[0]>c[2]+30: o[x,y]='skull'
                elif 4.6<=d<11 and c[0]>132 and c[0]>c[2]+38: o[x,y]='ring'
        for (a,b),n in o.items(): out[128*k+a,b]=n
    return out
def rider_shadow(im): return paint(im,[('eyes',burn,[box(42,26,62,40)]),('skull',moth,[box(18,74,38,92)]),('ring',ring,[box(18,74,38,92)])])
def man_shadow(im):
    warm=lambda c:c[0]>c[2]+60 and c[0]>150; pale=lambda c:c[0]>225 and c[1]>200
    return paint(im,[('eyes',lambda c:c[0]>c[2]+70 and c[0]>190,[box(42,19,52,25)]),('blades',lambda c:warm(c) or pale(c),[[(13,82),(24,70),(32,70),(33,78),(20,90),(13,90)],[(48,82),(61,70),(70,72),(70,80),(52,91),(48,90)]]),('skull',pale,[box(16,92,24,103),box(77,93,84,103)]),('ring',warm,[box(9,88,30,113),box(73,88,88,116)])])
JOBS={'duch-gor-female-walk':walk_warrior_woman,'duch-gor-female-rider':rider_warrior_woman,'gniew-niebios-female-walk':walk_mage_woman,'gniew-niebios-female-rider':rider_mage_woman,'zmierzchnica-male-walk':walk_shadow,'zmierzchnica-male-rider-1':rider_shadow,'zmierzchnica-male-rider-2':rider_shadow,'zmierzchnica-male':man_shadow}
if __name__=='__main__':
    info=json.load(open(O+'masks.json')); info['legend']={k:{'mask':'#%02x%02x%02x'%v,'what':m.SAY[k]} for k,v in m.LEGEND.items()}
    for n,g in JOBS.items():
        im=Image.open(O+n+'.png').convert('RGBA'); o=g(im); m.solid(o,128 if im.width==1024 else 9999,((('water','foam'),30),(('cloud',),24),(('ring',),4),(('skull',),4))); k=Image.new('RGBA',im.size,(0,0,0,0)); q=k.load(); p=im.load(); cols={}
        for (x,y),t in o.items(): q[x,y]=(*m.LEGEND[t],255); c='#%02x%02x%02x'%p[x,y][:3]; cols.setdefault(t,{}); cols[t][c]=cols[t].get(c,0)+1
        k.save(O+n+'-mask.png',optimize=True); info['pictures'][n+'.png']={'mask':n+'-mask.png','size':list(im.size),'parts':{t:{'pixels':sum(v.values()),'colours':sorted(v,key=v.get,reverse=True)} for t,v in cols.items()}}; print(n,{t:sum(v.values()) for t,v in cols.items()})
    json.dump(info,open(O+'masks.json','w'),indent=1)
