# masks.py: for every final picture a mask of the same size: what may flow or glow, pixel by pixel (snow is as white as his beard, so colours alone do not tell)
import json,sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/art3']
from PIL import Image
from finish3 import inside
O='/tmp/claude-0/s/948221237035/scratchpad/skins/ruch/final/'
LEGEND={'water':(0,96,255),'foam':(0,232,255),'snow':(255,255,255),'eyes':(255,0,200),'crown':(255,216,0),'lightning':(255,120,0),'vein':(255,60,60),'staff':(160,255,0),'bolt':(0,200,80),'cloud':(140,90,230)}
SAY={'water':'the waterfall cape, flows down','foam':'its white edge and hem','snow':'snow on the mountain peaks and shoulder guards','eyes':'the irises and their light','crown':'the crown of lightning','lightning':'lightning in the cloud cloak and on the chest','vein':'the golden vein on the face and neck','staff':'the ball of light on the staff and its sparks','bolt':'the bolt on the open palm','cloud':'the storm cloud of the mantle and the cloak'}
lum=lambda c:.3*c[0]+.59*c[1]+.11*c[2]
gold=lambda c:c[3] and (c[0]-c[2]>=70 and c[1]>90 or min(c[:3])>170 and c[0]>c[2]+3 or c[:3]==(255,255,255))
light=lambda c:c[3] and min(c[:3])>=150
blue=lambda c:c[3] and c[2]-c[0]>=46 and max(c[:3])>=100 and '%02x%02x%02x'%c[:3] not in ('7896a8','658497','6e8ea0','1c4a7a','6fd0f8','2f7fd0','8fe4ff')
violet=lambda c:c[3] and c[2]-c[0]>=14 and c[2]-c[1]>=10 and 46<=max(c[:3])<=190
SKIN={'eab087','cb8e71','b27460','97653f','6d4939'}
notskin=lambda c:'%02x%02x%02x'%c[:3] not in SKIN
def box(x0,y0,x1,y1): return [(x0,y0),(x1,y0),(x1,y1),(x0,y1)]
def paint(im,rules):
    p=im.load(); W,H=im.size; out={}
    for name,test,polys in rules:
        for y in range(H):
            for x in range(W):
                if (x,y) in out or not p[x,y][3]: continue
                if any(inside(q,x+.5,y+.5) for q in polys) and test(p[x,y]): out[x,y]=name
    return out
def spread(im,out,name,seed,test,polys,steps=6):
    """Pixels of the same kind that touch what is already marked (foam at the water's edge)."""
    p=im.load(); W,H=im.size
    for _ in range(steps):
        new=[(x,y) for y in range(H) for x in range(W) if (x,y) not in out and p[x,y][3] and test(p[x,y]) and any(inside(q,x+.5,y+.5) for q in polys) and any(out.get((x+a,y+b)) in seed for a in (-1,0,1) for b in (-1,0,1))]
        if not new: break
        for q in new: out[q]=name
def shift(poly,dx,dy): return [(x+dx,y+dy) for x,y in poly]
def walk_warrior(im):
    out={}; G=[43,43,43,44,49,49,48,43]; HY=[1,0,-1,-1,2,0,-1,-1]; HX=[-1,0,0,0,-1,-1,0,0]
    for k in range(8):
        f=im.crop((128*k,0,128*k+128,128)); g=G[k]-43; y=HY[k]; x=HX[k]
        peak=shift([(49,26),(49,18),(54,12),(60,20),(59,24),(56,29)],x,y); guard=shift([(41,40),(50,30),(54,25),(58,28),(68,42),(68,49),(60,50),(41,47)],g,y)
        if g>=5: guard=shift([(47,40),(52,32),(56,27),(59.5,28),(70,40),(71,48),(60,49),(46,47)],0,y)      # his arm is forward: the guard goes under the hair, not over it
        back=peak
        o=paint(f,[('eyes',lambda c:'%02x%02x%02x'%c[:3] in ('6fd0f8','1c4a7a'),[shift(box(70,24,78,31),x,y)]),('snow',light,[back,guard]),('water',blue,[box(10,44,63,116)])])
        spread(f,o,'foam',('water','foam'),lambda c:light(c),[box(10,88,46 if k in (2,3,6,7) else 40,116)])
        for (a,b),n in o.items(): out[128*k+a,b]=n
    return out
def walk_mage(im):
    out={}; HY=[1,0,-1,-1,1,0,-1,-1]; HX=[0,0,0,0,-1,0,0,0]
    for k in range(8):
        f=im.crop((128*k,0,128*k+128,128)); x,y=HX[k],HY[k]
        o=paint(f,[('crown',gold,[shift(box(52,2,80,24),x,y)]),('eyes',lambda c:gold(c) and notskin(c),[shift(box(69,27,74,30),x,y)]),('vein',lambda c:gold(c) and notskin(c),[shift(box(62,27,76,40),x,y)]),
                   ('lightning',lambda c:gold(c) and notskin(c),[box(4,44,58,112),box(62,40,76,66)]),('cloud',violet,[shift([(38,30),(60,29),(68,34),(70,48),(60,52),(38,52)],0,y),shift(box(70,34,81,52),0,y),box(4,46,56,118)])])
        for (a,b),n in o.items(): out[128*k+a,b]=n
    return out
def rider_warrior(im):
    o=paint(im,[('eyes',lambda c:'%02x%02x%02x'%c[:3]=='4fbdf0',[box(48,30,53,33)]),('snow',light,[[(30,30),(33,25),(39,17),(44,24),(40,30),(33,32)],[(28,40),(32,32),(40,29),(46,34),(47,44),(38,43),(26,43)]]),('water',blue,[box(8,40,36,90)])])
    spread(im,o,'foam',('water','foam'),light,[box(8,62,32,90)]); return o
def rider_mage(im):
    return paint(im,[('crown',gold,[box(30,14,51,29)]),('eyes',lambda c:gold(c) and notskin(c),[box(43,31,47,33)]),('vein',lambda c:gold(c) and notskin(c),[box(37,29,48,41)]),('lightning',lambda c:gold(c) and notskin(c),[box(8,46,36,90),box(43,43,50,56)]),('cloud',violet,[box(20,32,50,50),box(8,46,36,90)])])
def man_warrior(im):
    o=paint(im,[('eyes',lambda c:'%02x%02x%02x'%c[:3] in ('a8f0ff','2f7fd0'),[box(56,27,67,32)]),('snow',lambda c:light(c) or '%02x%02x%02x'%c[:3] in ('9dbfcb','a9e5f7','cef7fd'),[[(47,21),(53,13),(57,17),(57,20)],[(56,19),(64,8),(73,21),(72,25),(67,22),(66,19)],[(69,27),(76,16),(81,27),(77,33),(69,31)],[(66,48),(72,31),(80,33),(91,38),(91,44),(74,48)]]),('water',blue,[box(5,52,50,104),box(46,84,76,112),box(82,42,92,96),box(70,54,82,60),box(76,66,92,96)])])
    spread(im,o,'foam',('water','foam'),light,[box(5,56,40,104),box(82,42,92,96),box(58,100,74,112)]); return o
def woman_warrior(im):
    o=paint(im,[('eyes',lambda c:'%02x%02x%02x'%c[:3] in ('8fe4ff','2f7fd0','d8f6ff'),[box(46,23,56,28)]),('snow',lambda c:light(c) or '%02x%02x%02x'%c[:3] in ('9dbfcb','a9e5f7','cef7fd'),[[(37,28),(40,20),(45,11),(47,13),(46,18),(42,28)],[(53,14),(58,5),(66,18),(65,22),(60,17),(57,14)],[(62,28),(65,20),(69,13),(74,22),(72,28),(64,29)],[(31,34),(37,27),(44,33),(43,39),(31,39)],[(60,41),(60,34),(64,27),(80,30),(83,35),(82,40),(70,42)]]),('water',blue,[box(22,46,46,106),box(44,84,64,108),box(58,40,92,116)])])
    spread(im,o,'foam',('water','foam'),light,[box(22,60,34,104),box(72,40,92,116)]); return o
def man_mage(im):
    return paint(im,[('crown',gold,[box(36,0,68,23)]),('staff',gold,[box(5,5,32,34)]),('bolt',gold,[box(70,16,92,46)]),('eyes',lambda c:gold(c) and notskin(c),[box(48,26,57,29)]),('vein',lambda c:gold(c) and notskin(c),[box(44,22,58,40)]),('lightning',lambda c:gold(c) and notskin(c),[box(8,52,34,112),box(68,58,90,106),box(38,38,58,60)]),('cloud',violet,[box(28,26,49,45),box(49,28,74,46),box(24,40,32,48),box(6,56,24,112),box(74,54,92,114),box(70,86,92,116),box(46,98,62,120),box(27,84,33,120)])])
def woman_mage(im):
    return paint(im,[('crown',gold,[box(39,4,67,25)]),('staff',gold,[box(10,10,35,37)]),('bolt',gold,[box(73,35,92,51)]),('eyes',lambda c:gold(c) and notskin(c),[box(49,28,58,31)]),('vein',lambda c:gold(c) and notskin(c),[box(48,25,60,40)]),('lightning',lambda c:gold(c) and notskin(c),[box(8,60,31,112),box(31,68,40,84),box(66,78,92,112)]),('cloud',violet,[[(30,29),(42,28),(50,40),(50,46),(30,46)],[(59,33),(68,33),(70,46),(58,46)],box(2,60,29,122),[(26,94),(36,106),(52,118),(52,122),(2,122)],[(68,70),(74,70),(94,92),(96,122),(68,122),(74,112),(78,104),(72,88)]])])
JOBS={'duch-gor-male-walk':walk_warrior,'duch-gor-male-rider':rider_warrior,'duch-gor-male':man_warrior,'duch-gor-female':woman_warrior,'gniew-niebios-male-walk':walk_mage,'gniew-niebios-male-rider':rider_mage,'gniew-niebios-male':man_mage,'gniew-niebios-female':woman_mage}
def solid(out,W,least):
    """Only what hangs together: little spots of the same colour on the armour are not water, nor cloud."""
    for group,need in least:
        left={q for q,n in out.items() if n in group}
        while left:
            todo=[left.pop()]; part=list(todo)
            while todo:
                x,y=todo.pop()
                for a in (-1,0,1):
                    for b in (-1,0,1):
                        q=(x+a,y+b)
                        if q in left and q[0]//W==x//W: left.discard(q); todo.append(q); part.append(q)
            if len(part)<need:
                for q in part: del out[q]
if __name__=='__main__':
    info={'legend':{k:{'mask':'#%02x%02x%02x'%v,'what':SAY[k]} for k,v in LEGEND.items()},'pictures':{}}
    for n,g in JOBS.items():
        im=Image.open(O+n+'.png').convert('RGBA'); o=g(im); solid(o,128 if im.width==1024 else 9999,((('water','foam'),36),(('cloud',),24))); m=Image.new('RGBA',im.size,(0,0,0,0)); q=m.load(); p=im.load(); cols={}
        for (x,y),k in o.items(): q[x,y]=(*LEGEND[k],255); cols.setdefault(k,{}); c='#%02x%02x%02x'%p[x,y][:3]; cols[k][c]=cols[k].get(c,0)+1
        m.save(O+n+'-mask.png',optimize=True); info['pictures'][n+'.png']={'mask':n+'-mask.png','size':list(im.size),'parts':{k:{'pixels':sum(v.values()),'colours':sorted(v,key=v.get,reverse=True)} for k,v in cols.items()}}
        print(n,{k:sum(v.values()) for k,v in cols.items()})
    json.dump(info,open(O+'masks.json','w'),indent=1)
