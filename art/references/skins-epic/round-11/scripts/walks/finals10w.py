# finals10w.py <birdw|glassw> …: the two women in the game's format (portrait, walk, two riders) and their masks for the effects, named like the men's
import json,os,sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/walk']
import finals9 as f
from finals9 import box,shift,TURQ,green,vio,white,amber,blue,pane,lum,m,O,S,paint
from PIL import Image
m.LEGEND['hair']=(150,110,70); m.SAY['hair']='the long hair'
nm=lambda c:'%02x%02x%02x'%c[:3]; RISE=[0,-1,-2,-1]*2; CAP={'birdw':(-3,0),'glassw':(0,2)}
copper=lambda c:c[0]>c[1]*1.9 and c[0]>c[2]*2 and lum(c)>14; ink=lambda c:nm(c) in ('0a0e1b','141115','161723','1e2843','364464','3f547e','516f9e','6586b3','1b2456')
inky=lambda c:c[2]>=c[0] and c[2]-c[0]<76 and 7<lum(c)<112; own=lambda c:nm(c) in ('eab087','cb8e71','b27460','97653f','f3c5a0','6d4939','5a3a28'); breast=lambda c:amber(c) and not own(c)
gem=lambda c:pane(c) and not (c[0]<130 and lum(c)<44)
def walk(im,who,body,cloak):
    out={}; J=json.load(open(f'cloak-{who}.json'))
    for k in range(8):
        a=im.crop((128*k,0,128*k+128,128)); p=a.load(); seen={tuple(v) for v in J[k]['cloak']}; hair={tuple(v) for v in J[k]['hair']}; x,y=CAP[who]; o=paint(a,body(x,y+RISE[k])); o={v:n for v,n in o.items() if v not in seen and v not in hair}
        for v in seen:
            for n,test in cloak:
                if test(p[v]): o[v]=n; break
        for v in hair:
            if lum(p[v])>14: o[v]='hair'
        for v in J[k].get('chest',[]): o[tuple(v)]='chest'
        for (x_,y_),n in o.items(): out[128*k+x_,y_]=n
    return out
birdw=lambda im:walk(im,'birdw',lambda x,y:[('hair',copper,[shift([(52,22),(72,22),(72,58),(60,58),(52,40)],x,y),shift(box(72,34,80,50),x,y)]),('eyes',TURQ,[shift(box(68,26,74,31),x,y)]),('crest',lambda c:green(c) or c[0]>180,[shift([(44,8),(78,8),(80,24),(64,24),(58,23),(44,23)],x,y)])],[('plumeEye',vio),('plume',green)])
glassw=lambda im:walk(im,'glassw',lambda x,y:[('hair',ink,[shift([(52,22),(64,22),(64,33),(52,33)],x,y)]),('eyes',white,[shift(box(67,26,73,29),x,y)]),('crown',lambda c:lum(c)>52,[shift(box(50,2,82,23),x,y)]),('chest',amber,[shift(box(56,63,75,67),x,y)]),('panes',gem,[shift([(28,84),(48,80),(52,68),(76,68),(84,84),(88,112),(56,113),(28,102)],0,y-2)])],[('shards',blue)])
def birdw_rider(im): return paint(im,[('hair',copper,[box(12,22,52,66)]),('eyes',TURQ,[box(43,29,52,33)]),('plumeEye',vio,[box(12,74,50,92)]),('plume',green,[[(8,92),(28,46),(35,46),(35,70),(50,72),(50,90),(30,96),(8,96)]]),('crest',lambda c:green(c) or c[0]>180,[[(26,12),(54,12),(54,28),(48,26),(40,24),(26,24)]])])
def glassw_rider(im,r): return {**paint(im,[('hair',inky,[[(22,26),(42,26),(42,36),(36,41),(33,54),(22,54)]]),('eyes',white,[box(44,28,52,33)]),('crown',lambda c:lum(c)>52,[box(32,8,56,27)]),('chest',breast,[box(44,58,49,61)]),('shards',blue,[box(10,54,40,96)]),('panes',gem,[[(26,57),(64,57),(64,69.6),(52.6,70.6),(52.6,90),(26,90)]])]),**{tuple(v):'chest' for v in json.load(open(f'chest-glassw-{r}.json'))}}
def birdw_portrait(im): return paint(im,[('hair',copper,[[(38,14),(86,14),(86,76),(60,76),(54,42),(38,46)]]),('eyes',TURQ,[box(43,26,54,29)]),('string',lambda c:nm(c)=='57edcd',[box(24,14,34,108)]),('plumeEye',vio,[box(14,86,40,108),box(66,90,86,112)]),('plume',green,[[(14,92),(26,64),(38,60),(38,92),(30,114),(14,114)],[(66,62),(78,66),(88,112),(80,120),(66,112)]]),('crest',lambda c:green(c) or c[0]>180,[[(40,24),(41,12),(50,6),(70,6),(72,16),(62,24),(54,24)]])])
def glassw_portrait(im): return paint(im,[('hair',inky,[[(19,24),(47,24),(46,37),(40,42),(33,47),(28,62),(23,62),(19,44)],[(54,24),(64,24),(64,42),(55,42)]]),('eyes',white,[box(44,27,55,29)]),('crown',lambda c:lum(c)>52,[box(36,4,64,24)]),('chest',breast,[box(38,38,60,66)]),('crystal',lambda c:lum(c)>60 and c[0]>c[2]+40,[box(10,9,22,31)]),('shards',blue,[[(14,68),(34,50),(38,60),(34,108),(14,108)],[(58,48),(72,48),(88,92),(84,108),(70,104),(60,70)]]),('panes',gem,[box(24,64,86,121),box(18,46,36,58),box(58,36,76,62)])])
WHO={'birdw':('ptak-z-wyraju-female','ocena8/lucznik-kobieta-B',birdw_portrait,birdw,birdw_rider,'ptak-z-wyraju-kobieta'),'glassw':('zywy-witraz-female','ocena8/kleryk-kobieta-B',glassw_portrait,glassw,glassw_rider,'zywy-witraz-kobieta')}
if __name__=='__main__':
    info=json.load(open(O+'masks.json')); info['legend']={k:{'mask':'#%02x%02x%02x'%v,'what':m.SAY[k]} for k,v in m.LEGEND.items()}; V=[]
    for who in sys.argv[1:]:
        n,pic,fp,fw,fr,film=WHO[who]; J=[(n,S+pic+'-gra.png',fp),(n+'-walk',f'{who}-sheet.png',fw)]+[(f'{n}-rider-{r}',S+f'walk/rider-{who}{r}.png',(lambda im,r=r:fr(im,r)) if who=='glassw' else fr) for r in (1,2) if os.path.exists(S+f'walk/rider-{who}{r}.png')]
        for name,src,g in J:
            im=Image.open(src); assert im.size==((1024,128) if name.endswith('walk') else (96,104) if '-rider' in name else (96,128)),(name,im.size)
            if name.endswith('-walk'): im.save(O+name+'.png',transparency=0,optimize=True)
            else: im.convert('RGBA').save(O+name+'.png',optimize=True)
            im=Image.open(O+name+'.png').convert('RGBA'); assert not sum(im.getchannel('A').histogram()[1:255]),name
            o=g(im); m.solid(o,128 if im.width==1024 else 9999,((('plume','plumeEye'),14),(('crest',),6),(('hair',),8),(('panes',),5),(('shards',),6),(('crown',),5),(('chest',),2 if who=='glassw' else 4))); k=Image.new('RGBA',im.size,(0,0,0,0)); q=k.load(); p=im.load(); cols={}
            assert all(p[v][3] for v in o)
            for (x,y),t in o.items(): q[x,y]=(*m.LEGEND[t],255); h='#%02x%02x%02x'%p[x,y][:3]; cols.setdefault(t,{}); cols[t][h]=cols[t].get(h,0)+1
            k.save(O+name+'-mask.png',optimize=True); info['pictures'][name+'.png']={'mask':name+'-mask.png','size':list(im.size),'parts':{t:{'pixels':sum(v.values()),'colours':sorted(v,key=v.get,reverse=True)} for t,v in cols.items()}}; print(name,{t:sum(v.values()) for t,v in cols.items()}); V.append((name,im,k))
            if '-rider-' in name:
                b=Image.new('RGBA',im.size,(26,33,20,255)); b.alpha_composite(im); b.convert('RGB').resize((576,624),0).save(S+f'ruch/{film}-jazda-{name[-1]}-x6.png',optimize=True)
    json.dump(info,open(O+'masks.json','w'),indent=1)
    A=Image.new('RGB',(2048,sum(262*2 if im.width==1024 else 0 for _,im,_ in V)+2*400),(26,33,20)); y=0; x=0
    for name,im,k in V:
        if im.width==1024:
            for pic in (im,k): g=Image.new('RGBA',im.size,(26,33,20,255)); g.alpha_composite(pic); A.paste(g.convert('RGB').resize((2048,256),0),(0,y)); y+=262
    row=[(im,k) for name,im,k in V if im.width!=1024]
    for i,(im,k) in enumerate(row):
        for j,pic in enumerate((im,k)): g=Image.new('RGBA',im.size,(26,33,20,255)); g.alpha_composite(pic); A.paste(g.convert('RGB').resize((im.width*3,im.height*3),0),(i*294,y+j*400))
    A.save('v10w.png'); print(A.size)
