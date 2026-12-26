# hints_dm.py: hints and masks for the parts of Duch Gór, him, on version 2 of the strict profile (dm-d2): the ridge complete, without the hair before it; the trunk without the near arm
from lib import *
from ridge import ring,noise,SNOW,SNOW2,ICE,ICE2,ROCK,DEEP,FIR
import shade
B=load('dm-d2.png'); D2=dic(B); C1=dic(load('dm-c1.png'))
cut=lambda D,pts:{v:D[v] for v in poly(pts) if v in D}
mv=lambda D,dx,dy=0:{(x+dx,y+dy):c for (x,y),c in D.items()}
blue=lambda c:c[2]-c[0]>62
HEAD=[(64.6,24),(66.6,20.6),(76,20.4),(80.6,26),(81,38),(84.6,46),(84.6,60),(82,64),(70,64),(68.6,52),(69,45),(65,39),(64.6,33)]      # skull, face, beard: they stay
def ridge_hint():
    im=B.copy(); p=im.load(); head=poly(HEAD)
    for v in poly([(24,4),(66,4),(66,20),(64.6,24),(64.6,33),(66,39),(62,41),(52,38),(48,47),(40,51),(30,50)]): 
        if v not in head: p[v]=CL
    C={}
    pk=cut(D2,[(55.6,6),(65,21),(65,23.6),(56,24),(47,24),(45,21)]); C2=cut(D2,[(41.6,17),(44.6,17),(46,22),(46,28),(42,31),(36,31),(37,26)])
    rock=lambda v:v in D2
    # the great peak a quarter larger; its foot of slate and grey rock with snow in the gullies goes down behind the head
    M=place(pk,(55.5,8),(53,3),1.26,1.30,soft=False); foot=poly([(39,24),(45,17),(61,17),(67,25),(68,44),(38,46)])
    for x,y in foot:
        m=53+(y-20)*.22+1.4*math.sin(y*.7); lit=x<m; g=(x*2+y*1.0 if lit else x*2-y*1.0)
        k=(g+2*noise(x//2,y//3,4))%10
        if lit: C[x,y]=SNOW2 if k<1.4 and y<34 else ROCK[0] if k<3.4 else ROCK[1] if k<7 else H('658497') if k<8.6 else DEEP[0]
        else: C[x,y]=ICE2 if k<1.1 and y<32 else DEEP[0] if k<4 else DEEP[1] if k<8.4 else DEEP[2]
    C.update(M)
    S=place(C2,(43,17.6),(38,14),1.26,1.30,soft=False)
    low=poly([(29.6,38),(32,28),(36,20),(43,22),(48,30),(49,44),(30,46)])
    for x,y in low:
        m=39+(y-18)*.2; k=((x*2+y if x<m else x*2-y)+2*noise(x//2,y//3,8))%9; C[x,y]=(SNOW2 if k<1.3 and y<34 else ROCK[1] if k<5 else ROCK[2] if k<7.4 else DEEP[0]) if x<m else (DEEP[0] if k<4 else DEEP[1])
    C.update(ring({v:C[v] for v in low})); C.update(S)
    C.update({v:c for v,c in ring({v:0 for v in foot}).items() if v not in foot and v not in C})
    # three firs, each with a silhouette of its own, standing apart on the snow
    def tree(x,top,foot,w):
        T={}
        for y in range(top,foot+1):
            t=(y-top)/(foot-top); tier=((y-top)%5)/5; r=(.12+.88*t)*w*(.50+.62*tier)
            for i in range(-round(r),round(r)+1): T[x+i,y]=H('5d694b') if i>=1 and tier>.55 and noise(x+i,y,7)>.45 else FIR[0] if i>0 and tier<.7 else FIR[1] if i>=0 else FIR[2] if i>-r*.75 else FIR[3]
        T[x,foot+1]=T[x,foot+2]=H('4a3527'); return ring(T)
    snow=poly([(31,46),(36,44.6),(44,45),(50,43),(54,44),(54,48),(46,50),(40,52.6),(33,52)])
    for x,y in snow: C[x,y]=SNOW if noise(x,y,2)>.25 else SNOW2
    for v,c in ring({v:0 for v in snow}).items():
        if v not in snow and v[0]<40: C[v]=K
    for t in ((39,22,43,5.4),(32,28,45,4.4),(46.0,31,46,4.0)): C.update(tree(int(t[0]),*t[1:]))
    base=cut(D2,[(38,47),(44,49),(50,45),(53,40),(56,37.4),(61,37.4),(66,42),(69.6,49),(69.6,53),(64,54.6),(58,53),(50,51.4),(44,52),(40,60),(37,60),(37,52)])
    for x,y,n in ((34,54,3),(36,54,5)):
        for i in range(n): C[x,y+i]=H(('e3fafd','cef7fd','a9e5f7','7cc8e4','4c94bb')[min(4,i*5//n)])
    for v,c in C.items():
        if v not in head and v not in poly([(70,0),(128,0),(128,128),(70,128)]) and 0<=v[0]<128 and v[1]<52 or v[0]<41 and v[1]<60 and v not in head: p[v]=c
    for v,c in base.items(): p[v]=c
    for v in poly([(61,12),(70,12),(70,20.6),(66,21),(64,25),(61,24)]):        # the stray fir over his head
        c=p[v]
        if c[3] and (c[1]>=c[0] and c[1]>c[2]-4 and lum(c)<125) and v[0]>=62 and v[1]<24: p[v]=CL
    M=poly([(61,11),(70,11),(70,20),(66.6,20.6),(61,24)])|poly([(25,2),(66,2),(66.6,20),(64.6,24),(64.6,33),(65,39),(69,45),(70,53),(64,55),(58,54),(50,53),(46,54),(43,60),(28,60),(25,50)])-head
    return im,M
def bare_hint():
    im=B.copy(); p=im.load(); S=shade.STEEL; D={}; head=poly(HEAD); beard={v for v in poly([(66,40),(84.6,40),(84.6,58),(82,64),(70,64),(67,52)]) if v in D2 and lum(D2[v])>88 and not blue(D2[v]) and (v[1]<54 or v[0]<81)}
    for v in poly([(59,53),(88,50),(88,66),(85,70),(85,95),(79,98),(63,98),(58,80),(57,64)]):
        if v in D2 and v not in beard and not (v[0]<63 and blue(D2[v])): p[v]=CL
    for x,y in poly([(56,56),(63,54),(64,100),(58,104)]):
        if not p[x,y][3]: p[x,y]=H('234a70') if (x*2-y//3)%9>2 else H('296997')          # the fall goes on behind him
    ol=['0d1510','1d2a1e','273527','313c2b','445640','5d694b','6b7758']
    TH=poly([(61,82),(79,82),(79.6,90),(78.6,98),(64,98.6),(61,92)])
    for x,y in TH: s=(x-61-(y-82)*.10)/17; f=.5+.5*math.sin(x*1.1-y*.35); D[x,y]=shade.tone(ol,(.25+.75*max(0,1-abs(s-.52)*1.7))*(.78+.22*f))
    shade.plate(D,[(61,69),(82,69),(81.4,74),(61,74)],S,.4,.4)
    # breast, belly, belt, buckle
    shade.plate(D,[(62,63.4),(82.6,63.6),(82,67.6),(63,67.6)],S,.30,.7); shade.plate(D,[(62.4,67),(82,67),(81.6,71.4),(62.4,71.4)],S,.30,.7)
    shade.plate(D,[(59.6,52),(70,49),(80,50),(86,54),(87,58),(85,62.4),(80,65),(68,65.4),(61,63.4)],S,.30,1.0)
    for v in seg([(62,60),(68,62),(76,62),(84,60)]):
        if v in D: D[v]=H('7896a8')
    for x,y in poly([(66,59),(72,60),(71,62.6),(66,62)]): D[x,y]=H('416239') if (x+y)%3 else H('5d694b')
    for x in range(61,82):
        for y,c in ((70,'0b0503'),(71,'7c6251'),(72,'594030'),(73,'4a3527'),(74,'342c23'),(75,'060201')): D[x,y]=H(c if (x%6 or y!=72) else '91acba')
    BK=[(80.4,68.6),(84,69.6),(85,72.6),(84,75.8),(80.4,76.8),(77.4,75),(76.8,72.6),(77.6,70)]; shade.plate(D,BK,S,.35,1.15); D[80,71]=D[81,71]=D[80,72]=H('e3fafd'); D[81,73]=D[82,73]=H('445b6f')
    # the near hip plate with a bright rim, the pointed front plate of version 2
    HP=[(60.4,75.6),(73,75.6),(75.6,80),(75,86),(71,92),(66,94.6),(61.6,91),(59.8,84)]; q=shade.plate(D,HP,S,.36,.95)
    for x,y in q:
        if (x+1,y) in q and (x+2,y) not in q and y>76 or (x,y+1) in q and (x,y+2) not in q: D[x,y]=H('cfe3ea') if x>64 else H('7896a8')
    for x,y in poly([(61,76.6),(70,76.6),(66,80),(62,81)]): D[x,y]=H('416239') if (x*2+y)%5 else H('5d694b')
    fr=cut(D2,[(77,76),(85,76),(85,95.6),(80,95.6),(77,88)]); D.update(fr)
    for v,c in D.items():
        if v not in beard: p[v]=c
    M={(x+a,y+b) for x,y in D for a in (-1,0,1) for b in (-1,0,1)}|poly([(59,53),(88,50),(88,66),(85,70),(85,95),(79,98),(63,98),(59,80),(58,64)])
    M={v for v in M if v not in beard and v[1]>=52 and not (v in D2 and v[1]>97 and v[0]>70) and v[0]>=58}
    rim={v for v in poly([(56,50),(69.6,50),(69.6,54),(64,55),(56,54)])}; M-=rim
    return im,M
if __name__=='__main__':
    import subprocess
    for n,f in (('ridge',ridge_hint),('bare',bare_hint)):
        im,M=f(); im.save(f'out/skin2-mountain-male-{n}.png'); save_mask(M,f'out/skin2-mountain-male-{n}-mask.png'); show_mask(im,M,f'out/show-d{n}.png')
    subprocess.run(['python3','view.py','out/v1.png','8','out/skin2-mountain-male-ridge.png:10,0,94,126','out/skin2-mountain-male-bare.png:10,0,94,126','dm-d2.png:10,0,94,126']); subprocess.run(['python3','view.py','out/v2.png','5','out/show-dridge.png','out/show-dbare.png'])
