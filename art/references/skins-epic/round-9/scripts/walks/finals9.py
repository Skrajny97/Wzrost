# finals9.py [men|women]: the finals of round nine in the game's format (portrait, walk, two riders) and their masks for the effects, after the legend of masks.py with a few new parts
import json,os,sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/walk','/tmp/claude-0/s/948221237035/scratchpad/skins/art3']
from PIL import Image
import masks as m, masks4, masks5
from masks import box,paint
S='/tmp/claude-0/s/948221237035/scratchpad/skins/'; O=m.O; nm=lambda c:'%02x%02x%02x'%c[:3]; lum=m.lum
m.LEGEND.update({'plume':(60,180,60),'plumeEye':(75,45,255),'crest':(0,160,120),'string':(100,255,255),'chest':(255,180,80),'panes':(255,90,150),'shards':(40,150,255),'crystal':(255,230,160)})
m.SAY.update({'plume':'the bright part of the peacock plumes of the cloak','plumeEye':'the violet eyes of the plumes','crest':'the feathers on the head','string':'the bowstring, a ray of light','chest':'the breastplate of amber panes, light burns behind it','panes':'the coloured panes of the robe','shards':'the glass shards of the cloak, brightest at the tips','crystal':'the amber crystal on the staff'})
TURQ=lambda c:nm(c) in ('57edcd','e1fdf8','4bddba','7ae1c3','ffffff','4bbf8a'); green=lambda c:c[1]>c[0]+10 and c[1]>c[2]+6 and lum(c)>58; vio=lambda c:c[2]>c[0]+38 and c[2]>c[1]+34 and c[0]<140
white=lambda c:min(c[:3])>236; amber=lambda c:c[0]>200 and c[1]>90 and c[2]<150 and c[0]>c[2]+80 or c[0]>235 and c[1]>200; blue=lambda c:c[2]>c[0]+40 and c[1]>c[0]+4 and lum(c)>78
pane=lambda c:lum(c)>38 and max(c[:3])-min(c[:3])>56 and not (c[2]>c[0]+40 and c[1]>c[0]+4) and nm(c) not in m.SKIN
def shift(P,x,y): return [(a+x,b+y) for a,b in P]
def sheet(f,rules,D):
    out={}
    for k in range(8):
        im=f.crop((128*k,0,128*k+128,128)); o=paint(im,rules(k,*D[k]))
        for (a,b),n in o.items(): out[128*k+a,b]=n
    return out
D=lambda who:eval(open(f'place-{who}.txt').read())
CREST=[(33,30),(44,10),(58,8),(72,10),(79,20),(78,23.4),(65,23.4),(64,28),(57,28.6),(53,31),(49.4,37),(46.6,43),(44,49),(32,49)]
def bird_walk(f): return sheet(f,lambda k,x,y:[('eyes',TURQ,[shift(box(67,26,74,31),x,y)]),('crest',lambda c:green(c) or c[0]>180,[shift(CREST,x,y)]),('plumeEye',vio,[box(4,82,46,112)]),('plume',green,[[(4,84),(40,58),(46,58),(45,88),(40,112),(20,118),(4,108)]])],D('bird'))
def glass_walk(f): return sheet(f,lambda k,x,y:[('eyes',white,[shift(box(68,26,74,30),x,y)]),('crown',lambda c:lum(c)>52,[shift(box(53,2,78,22.6),x,y)]),('chest',amber,[shift(box(60,40,80,70),x,y)]),('shards',blue,[[(2,40),(56,40),(54,84),(46,104),(47,120),(2,120)]]),('panes',pane,[[(38,82),(62,68),(84,80),(84,110),(56,110),(38,104)]])],D('glassb'))
def bird_rider(im): return paint(im,[('eyes',TURQ,[box(45,29,51,33)]),('plumeEye',vio,[box(12,74,34,88)]),('plume',green,[[(8,72),(26,48),(36,48),(35,88),(20,93),(8,90)]]),('crest',lambda c:green(c) or c[0]>180,[[(18,34),(24,20),(34,15),(50,16),(52,25),(43,26),(42,31),(34,31),(30,38),(26,44),(18,44)]])])
def glass_rider(im): return paint(im,[('eyes',white,[box(45,30,51,32)]),('crown',lambda c:lum(c)>52,[box(34,10,56,27)]),('chest',amber,[box(44,39,54,58)]),('shards',blue,[box(18,45,42,92)]),('panes',pane,[box(37,58,64,79)])])
def bird_portrait(im): return paint(im,[('eyes',TURQ,[box(44,22,56,26)]),('string',lambda c:nm(c)=='57edcd',[box(24,14,33,108)]),('plumeEye',vio,[box(16,92,38,106),box(70,96,86,110)]),('plume',green,[[(16,92),(28,66),(36,66),(34,90),(28,112),(16,112)],[(70,62),(80,70),(88,112),(80,120),(72,112)]]),('crest',lambda c:green(c) or c[0]>180,[[(42,20),(46,6),(66,5),(86,30),(86,42),(76,42),(68,26),(57,20),(56,19),(50,21),(44,19)]])])
def glass_portrait(im): return paint(im,[('eyes',white,[box(47,27,57,29)]),('crown',lambda c:lum(c)>52,[box(39,5,64,23)]),('chest',amber,[box(39,39,60,62)]),('crystal',lambda c:lum(c)>60 and c[0]>c[2]+40,[box(14,9,25,31)]),('shards',blue,[[(20,60),(42,56),(42,68),(33,110),(20,108)],[(62,54),(76,56),(88,92),(84,112),(70,112),(62,70)],[(44,96),(60,96),(60,116),(46,116)]]),('panes',pane,[box(36,67,72,108),box(26,44,40,60),box(58,44,76,66)])])
MEN={'ptak-z-wyraju-male':('lucznik-A','bird',bird_portrait,bird_walk,bird_rider),'zywy-witraz-male':('kleryk-A','glass',glass_portrait,glass_walk,glass_rider)}
def save(which,folder,film):
    info=json.load(open(O+'masks.json')); info['legend']={k:{'mask':'#%02x%02x%02x'%v,'what':m.SAY[k]} for k,v in m.LEGEND.items()}; V=[]
    for n,(pic,who,fp,fw,fr) in which.items():
        J={n:(S+f'{folder}/{pic}-gra.png',fp),n+'-walk':(f'{who}-sheet.png',fw)}
        for r in (1,2):
            if os.path.exists(f'rider-{who}{r}.png'): J[f'{n}-rider-{r}']=(f'rider-{who}{r}.png',fr)
        for name,(src,g) in J.items():
            im=Image.open(src); assert im.size==({'k':(1024,128)}.get(name[-1]) or ((96,104) if '-rider-' in name else (96,128))),(name,im.size)
            if name.endswith('-walk'): im.save(O+name+'.png',transparency=0,optimize=True)
            else: im.convert('RGBA').save(O+name+'.png',optimize=True)
            im=Image.open(O+name+'.png').convert('RGBA'); assert not sum(im.getchannel('A').histogram()[1:255]),name
            o=g(im); m.solid(o,128 if im.width==1024 else 9999,((('plume','plumeEye'),20),(('crest',),6),(('panes',),4),(('shards',),6),(('crown',),5),(('chest',),4))); k=Image.new('RGBA',im.size,(0,0,0,0)); q=k.load(); p=im.load(); cols={}
            assert all(p[v][3] for v in o)
            for (x,y),t in o.items(): q[x,y]=(*m.LEGEND[t],255); c='#%02x%02x%02x'%p[x,y][:3]; cols.setdefault(t,{}); cols[t][c]=cols[t].get(c,0)+1
            k.save(O+name+'-mask.png',optimize=True); info['pictures'][name+'.png']={'mask':name+'-mask.png','size':list(im.size),'parts':{t:{'pixels':sum(v.values()),'colours':sorted(v,key=v.get,reverse=True)} for t,v in cols.items()}}; print(name,{t:sum(v.values()) for t,v in cols.items()}); V.append((name,im,k))
            if '-rider-' in name:
                b=Image.new('RGBA',im.size,(26,33,20,255)); b.alpha_composite(im); b.convert('RGB').resize((576,624),0).save(S+f'ruch/{film[n]}-jazda-{name[-1]}-x6.png',optimize=True)
    json.dump(info,open(O+'masks.json','w'),indent=1); return V
if __name__=='__main__':
    V=save(MEN,'ocena7',{'ptak-z-wyraju-male':'ptak-z-wyraju-mezczyzna','zywy-witraz-male':'zywy-witraz-mezczyzna'}); z=4
    T=[]
    for name,im,k in V:
        c=(0,0,256,128) if im.width==1024 else (0,0,*im.size); 
        for pic in (im,k): g=Image.new('RGBA',im.size,(26,33,20,255)); g.alpha_composite(pic); T.append(g.convert('RGB').crop(c).resize(((c[2])*3,c[3]*3),0))
    W=Image.new('RGB',(max(sum(t.width+6 for t in T[i::2][:4]) for i in (0,)) ,4*390),(90,90,90)); 
    for half in (0,1):
        x=0
        for t in T[half*8:half*8+8:2]: W.paste(t,(x,half*780)); x+=t.width+6
        x=0
        for t in T[half*8+1:half*8+8:2]: W.paste(t,(x,half*780+390)); x+=t.width+6
    W.save('v9m.png'); print(W.size)
