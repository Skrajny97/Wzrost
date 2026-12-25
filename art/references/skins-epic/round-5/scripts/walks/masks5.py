# masks5.py: the masks of the hunter's finals, after the same legend as masks.py and masks4.py
import json,sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/walk','/tmp/claude-0/s/948221237035/scratchpad/skins/art3']
from PIL import Image
import masks as m, masks4 as m4
from masks import box,shift,paint
O=m.O; nm=lambda c:'%02x%02x%02x'%c[:3]
m.LEGEND.update({'embers':(200,0,0),'skullEye':(120,255,220),'flame':(255,220,100)}); m.SAY.update({'embers':'the ember on the edges and in the seams of the scales','skullEye':"the glowing eye of the dragon's skull on the shoulder",'flame':'the burning arrow, point and feathers (portrait only)'})
EMBER={'d35a30','e2692d','c85028','b14229','c9391c','973a30'}; HOT={'ff8a1e','ffd266','a8341a'}; EYE={'fff6cc','ff6a08'}
def walk(im):
    from fix5 import SKULL
    out={}
    for k in range(8):
        f=im.crop((128*k,0,128*k+128,128)); dx,dy=SKULL[k]
        o=paint(f,[('eyes',lambda c:nm(c) in EYE,[box(66,20,78,34)]),('skullEye',lambda c:nm(c) in HOT,[shift(box(52,35,58,42),dx,dy)]),('embers',lambda c:nm(c) in EMBER,[box(40,36,96,92)])])
        for (a,b),n in o.items(): out[128*k+a,b]=n
    return out
def rider(im): return paint(im,[('eyes',lambda c:nm(c) in EYE,[box(43,28,50,36)]),('skullEye',lambda c:nm(c) in HOT,[box(34,36,40,43)]),('embers',lambda c:nm(c) in EMBER,[box(38,38,58,77)])])
def portrait(im):
    hot=lambda c:c[0]>150 and c[0]>c[2]*1.9 and c[0]>c[1]*1.25 and nm(c) not in ('eab087','cb8e71','b27460','c8b091') or nm(c) in ('fff3b0','ffd23c','ffd266','fff6cc','ffe08a')
    return paint(im,[('eyes',lambda c:nm(c) in EYE,[box(44,20,56,26)]),('skullEye',lambda c:nm(c) in HOT,[box(64,32,71,38)]),('flame',hot,[box(72,95,86,121),box(61,45,70,59)]),('embers',hot,[box(40,40,62,84),box(68,50,76,66),box(36,102,46,110)])])
JOBS={'lowca-smokow-male-walk':walk,'lowca-smokow-male-rider-1':rider,'lowca-smokow-male-rider-2':rider,'lowca-smokow-male':portrait}
if __name__=='__main__':
    info=json.load(open(O+'masks.json')); info['legend']={k:{'mask':'#%02x%02x%02x'%v,'what':m.SAY[k]} for k,v in m.LEGEND.items()}
    assert len(set(m.LEGEND.values()))==len(m.LEGEND)
    for n,g in JOBS.items():
        im=Image.open(O+n+'.png').convert('RGBA'); o=g(im); k=Image.new('RGBA',im.size,(0,0,0,0)); q=k.load(); p=im.load(); cols={}
        for (x,y),t in o.items(): q[x,y]=(*m.LEGEND[t],255); c='#%02x%02x%02x'%p[x,y][:3]; cols.setdefault(t,{}); cols[t][c]=cols[t].get(c,0)+1
        k.save(O+n+'-mask.png',optimize=True); info['pictures'][n+'.png']={'mask':n+'-mask.png','size':list(im.size),'parts':{t:{'pixels':sum(v.values()),'colours':sorted(v,key=v.get,reverse=True)} for t,v in cols.items()}}; print(n,{t:sum(v.values()) for t,v in cols.items()})
    json.dump(info,open(O+'masks.json','w'),indent=1)
