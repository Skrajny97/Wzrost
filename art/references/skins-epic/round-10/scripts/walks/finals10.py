# finals10.py <who> …: the fixed walks, the accepted riders and their masks in the game's format; the masks of the cloaks come from the layers themselves
import json,os,shutil,sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/walk']
import finals9 as f
from finals9 import box,shift,TURQ,green,vio,white,amber,blue,pane,lum,m,O,S,CREST,paint
D=lambda who:[[c['bird'][0],c['bird'][1]+r] if who=='bird' else [c['glass'][0],c['glass'][1]+r] for r in [0,-1,-2,-1]*2]; c={'bird':(-4,0),'glass':(-1,1)}
CLOAK=lambda who:[{tuple(v) for v in L} for L in json.load(open(f'cloak-{who}.json'))]
def walk(im,who,rules):
    out={}; seen=CLOAK(who)
    for k in range(8):
        a=im.crop((128*k,0,128*k+128,128)); p=a.load(); o=paint(a,rules['body'](*D(who)[k])); o={v:n for v,n in o.items() if v not in seen[k]}
        for v in seen[k]:
            for n,test in rules['cloak']:
                if test(p[v]): o[v]=n; break
        for (x,y),n in o.items(): out[128*k+x,y]=n
    return out
bird=lambda im:walk(im,'bird',{'body':lambda x,y:[('eyes',TURQ,[shift(box(67,26,74,31),x,y)]),('crest',lambda c:green(c) or c[0]>180,[shift(CREST,x,y)])],'cloak':[('plumeEye',vio),('plume',green)]})
glass=lambda im:walk(im,'glass',{'body':lambda x,y:[('eyes',white,[shift(box(68,26,74,30),x,y)]),('crown',lambda c:lum(c)>52,[shift(box(53,2,78,22.6),x,y)]),('chest',amber,[shift(box(60,40,80,70),x,y)]),('panes',pane,[[(33,84),(50,82),(60,70),(66,66),(80,76),(81.6,99),(76,101),(66,101.6),(58,108.6),(52,108.4),(45,105),(38,101),(33,99)]])],'cloak':[('shards',blue)]})
MEN={'bird':('ptak-z-wyraju-male','ocena7/lucznik-A',f.bird_portrait,bird,f.bird_rider,'ptak-z-wyraju-mezczyzna'),'glass':('zywy-witraz-male','ocena7/kleryk-A',f.glass_portrait,glass,f.glass_rider,'zywy-witraz-mezczyzna')}
if __name__=='__main__':
    from PIL import Image
    info=json.load(open(O+'masks.json')); info['legend']={k:{'mask':'#%02x%02x%02x'%v,'what':m.SAY[k]} for k,v in m.LEGEND.items()}; away=S+'ruch/odrzucone/'; os.makedirs(away,exist_ok=True); V=[]
    for who in sys.argv[1:]:
        n,pic,fp,fw,fr,film=MEN[who]
        for x in (f'{n}-rider-1.png',f'{n}-rider-1-mask.png'):           # rejected
            if os.path.exists(O+x): shutil.move(O+x,away+x)
        info['pictures'].pop(n+'-rider-1.png',None)
        for name,src,g in ((n,S+pic+'-gra.png',fp),(n+'-walk',f'{who}-sheet.png',fw),(n+'-rider-2',S+f'walk/rider-{who}2.png',fr)):
            im=Image.open(src); assert im.size==((1024,128) if name.endswith('walk') else (96,104) if '-rider' in name else (96,128)),(name,im.size)
            if name.endswith('-walk'): im.save(O+name+'.png',transparency=0,optimize=True)
            else: im.convert('RGBA').save(O+name+'.png',optimize=True)
            im=Image.open(O+name+'.png').convert('RGBA'); assert not sum(im.getchannel('A').histogram()[1:255]),name
            o=g(im); m.solid(o,128 if im.width==1024 else 9999,((('plume','plumeEye'),20),(('crest',),6),(('panes',),4),(('shards',),6),(('crown',),5),(('chest',),4))); k=Image.new('RGBA',im.size,(0,0,0,0)); q=k.load(); p=im.load(); cols={}
            assert all(p[v][3] for v in o)
            for (x,y),t in o.items(): q[x,y]=(*m.LEGEND[t],255); h='#%02x%02x%02x'%p[x,y][:3]; cols.setdefault(t,{}); cols[t][h]=cols[t].get(h,0)+1
            k.save(O+name+'-mask.png',optimize=True); info['pictures'][name+'.png']={'mask':name+'-mask.png','size':list(im.size),'parts':{t:{'pixels':sum(v.values()),'colours':sorted(v,key=v.get,reverse=True)} for t,v in cols.items()}}; print(name,{t:sum(v.values()) for t,v in cols.items()}); V.append((name,im,k))
    json.dump(info,open(O+'masks.json','w'),indent=1)
    W=[(im,k) for name,im,k in V if name.endswith('-walk')]; A=Image.new('RGB',(1024*2,len(W)*2*262),(26,33,20))
    for i,(im,k) in enumerate(W):
        for j,pic in enumerate((im,k)): g=Image.new('RGBA',im.size,(26,33,20,255)); g.alpha_composite(pic); A.paste(g.convert('RGB').resize((2048,256),0),(0,(i*2+j)*262))
    A.save('v10m.png'); print(A.size)
