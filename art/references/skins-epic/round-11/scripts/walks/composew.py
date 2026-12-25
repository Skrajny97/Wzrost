# composew.py <birdw|glassw> …: the even walks of the two women: their own bodies from PixelLab on the men's tools, the hair one drawing that hangs down the back and swings like the cloak, the locks and the head the same in every picture
import json,sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/even']
from PIL import Image
import compose as c, cloaks, women, cuirass
SEEN={}
from bodies import rgb,HX,lum,sat,poly,N4,N8,CL,parts,seal
RISE=c.RISE
HANG=['..OOOO..','.OHMMMO.','OMHHHHMO','NHHHHHNO','NHHHHHNO','ONHNHNHO','ONHNHNO.','.ODDDO..']
SWING=['..OOO...','.OHHMOO.','OHHHHMMO','OHHHNNNO','OMHHHMMO','OMHHNNNO','.ONMHMO.','..OOOO..']
# ---- the bird woman's head, hair and locks from her start frame
def bird_parts():
    im,L=women.bird(); p=im.load(); hair={v:p[v] for v in L['back']|{q for q in L['backrim'] if q[0]<62 and not (q[0]>50 and q[1]>40)}}
    head={(x,y):p[x,y] for y in range(0,38) for x in range(128) if p[x,y][3] and (x,y) not in hair}; lock={v:p[v] for v in L['lock']|L['lockrim'] if v[1]>=33}; far={v:p[v] for v in L['far']|L['farrim']}
    for v in [v for v in head if v in lock or v in far]: head.pop(v)
    # what the shoulder and the arm hid of the hair: the same strands once more, a shade darker
    hair={v:q for v,q in hair.items() if v[0]<58 and not (v[0]>56 and v[1]>36) and not (v[1]>=68 and v[0]<=45)}
    for v,h in {(48,38):'9c3f21',(49,38):'8b3a20',(48,39):'9c3f21',(49,39):'a5492a',(50,38):'8b3a20',(48,40):'8b3a20',(49,40):'9c3f21'}.items(): hair[v]=rgb(h)      # a hole that would show the cloak
    RAMP=['380a05','491c0c','5c2717','61220e','701f0d','7c2d15','8b3a20','9c3f21','a5492a','ca683f','d96f43','ee9366']; red=lambda q:HX(q) in women.RED; full={v:q for v,q in {**hair,**head}.items() if red(q)}
    for y in range(37,77):
        r=[x for (x,Y) in full if Y==y and x<58]
        if not r: continue
        for x in range(max(r)-1,round(60-(y-37)*.13 if y<=58 else 57.3-(y-58)*.6)):
            if (x,y) in full and x<max(r): continue
            q=next((full[x-d,y+e] for d,e in ((8,0),(7,0),(9,0),(8,1),(6,0),(5,0)) if (x-d,y+e) in full and (x-d)<=max(r)),rgb('701f0d')); full[x,y]=rgb(RAMP[max(1,RAMP.index(HX(q))-2)])
    END={44:66,45:70,46:73,47:76,48:74,49:72,50:75,51:78,52:79,53:76,54:73,55:69,56:65,57:62}          # it ends in a few pointed strands
    for x,b in END.items():
        for y in range(60,82):
            if y>b: full.pop((x,y),None)
            elif (x,y) not in full and (x,y-1) in full and y>68: full[x,y]=full[x,y-1] if (x+y)%5 else rgb('701f0d')
    hair={v:q for v,q in hair.items() if v[1]<=END.get(v[0],99) or v[1]<60}
    back={v:q for v,q in full.items() if v not in head}; rim={v:q for v,q in hair.items() if v not in full}
    return head,lock,far,{**rim,**back}
BH,BL,BF,BB=bird_parts()
def hair(src,k,dx,dy,top,length,reach,dark):
    out=cloaks.lay({},{(x+dx,y):q for (x,y),q in src.items()},k,reach,top,length,1.2,dy,.03); f=dict(out)
    for (x,y),q in out.items():
        if lum(q)>16:
            for a,b in N4: f.setdefault((x+a,y+b),rgb(dark))
    return f
def bird_head(im,k,hx,dy):
    """PixelLab's head goes; what of the neck is left stays under the locks."""
    p=im.load()
    for y in range(0,38+dy):
        for x in range(30,100): p[x,y]=CL
    for y in range(36+dy,44+dy):
        for x in range(40,84):
            if p[x,y][3] and HX(p[x,y]) in women.RED|women.RIM: p[x,y]=CL
W={
 'birdw':dict(ground=122,HANG=HANG,SWING=SWING,head=(-3,0),head_by=bird_head,up=[(0,0)]*8,
  gone={0:[[(52,63),(55.6,63),(55.6,72),(51.6,76),(50.4,73),(51.4,68)],[(49.6,72),(50.9,72),(50.9,83),(49.6,83)]],3:[[(50,57),(54,57),(54.6,60),(55.6,64),(56,66.4),(50,66.4)]],4:[[(36,40),(54.6,40),(56,44),(56.4,50),(57,56),(57,63),(54.6,64.6),(54,67),(51,69),(49.4,72),(49,82),(36,82)]]},
  lift=(3,),drop=(4,),heel={3:(45,52,'262324')},dim={1:[[(55.6,73),(59,73),(59,82),(55.6,82)]],2:[[(70.6,66),(78,66),(78,82),(70.6,82)]],4:[[(70.6,69),(76,69),(76,79),(70.6,79)],[(47,65.6),(52.6,65.6),(51.4,82),(47,82)]],5:[[(66,71),(75.4,71),(75.4,82),(66,82)]],6:[[(71,66),(78,66),(78,82),(71,82)],[(61,69.6),(70,69.6),(70,73),(61,73)]]},
  slide={3:[(2,[(64.6,59.4),(71,59.4),(76.4,68),(77,71.4),(72,72),(66,67.6),(63.6,62.6)],(60,71))]},drawn={3:(77,75),2:(60,77)},
  legs={
   0:[('far',6,88,[(49,87.4),(60.6,87.4),(59.8,93),(59.4,98),(54,101.6),(47,106.6),(40,111),(37.4,112.6),(37,122.6),(28,122.6),(27.6,106),(38,97),(44,92.6),(49,91)],0),('near',2,84,[(63,84),(74.6,80),(77,87),(79.6,90),(81.6,94),(81.6,113),(84,115.6),(92,117),(92,125),(71.4,125),(71.4,110),(66.6,106),(66.6,96),(66,92)],0)],
   2:[('far',0,84,[(49,104),(56,99.6),(57.4,101),(57.4,110),(56.6,118),(49,113)],0),('near',-5,84,[(57.4,84.6),(68.4,84.6),(69,91),(70.4,93),(70.4,98),(68.6,101.6),(67.6,104),(66.4,109),(66,115),(69,117),(75.4,119),(75.4,125),(55,125),(56.6,117),(57.4,110),(57.4,101),(56.6,99),(58,92)],0)],
   3:[('near',-6,84,[(55.4,84.6),(67,84.6),(66.6,92),(66.6,99),(63,102),(57.4,111),(54.6,114.6),(56,117),(61,119),(61,125),(43,125),(43,114.4),(48,106),(48.6,98),(55,93)],0)],
   4:[('near',7,88,[(49.4,86.4),(62,86.4),(59.6,92),(59.4,97),(56,101),(51,102.6),(44,107.6),(39,111.6),(37.4,113),(37,122.4),(27,122.4),(27,106),(38,96),(44,92.6),(48.6,90.6)],0),('far',2,84,[(64,84),(75,80),(77,87),(79.4,89),(81.6,94),(81.6,112),(84,115),(92,116.6),(92,125),(71.4,125),(71.4,110),(66.6,106),(66.6,97),(66,92)],0)],
   5:[('far',-1,92,[(66.6,102),(70,100),(74.6,98),(74.6,113),(81.6,117),(81.6,125),(62,125),(63.6,104)],0)],
   6:[('far',-4,86,[(60,86),(66,90),(67.4,94),(64.6,97),(62,102),(59,107),(58.4,111.6),(62,112),(64.6,116),(72,119),(72,125),(53,125),(50,110),(55,103),(57,96),(59.6,92)],0)],
   7:[('far',-5,86,[(56,86),(66,86),(65.6,94),(67,98),(64.6,101),(59,108),(55,113),(54.6,117),(63,118),(63,125),(43,125),(43,114),(47,106),(48,98),(54,94)],0)]},
  round=((0,'far'),),dust={2:[(52,106)],4:[(36,111),(37,111)],7:[(80,89),(81,89),(80,91),(81,92),(80,92)]},
  near=[(46,77),(52,78),(66,77),(80,74),(87,70),(80,74),(66,77),(52,78)],far={0:(89,70),1:(82,73),7:(82,73)}),
}
PAIRS={'birdw':((1,7),(6,2),(3,5))}
def raw(who):
    """PixelLab's frames with the hands' stray reds in the skin's own shades, so that the old fists go as a whole."""
    for k in range(8):
        im=Image.open(f'e-{who}-{k+1}.png').convert('RGBA'); p=im.load()
        for y in range(62,86):
            for x in range(36,100):
                if p[x,y][3] and who=='birdw' and HX(p[x,y]) in women.RED: p[x,y]=rgb('cb8e71' if lum(p[x,y])>108 else '97653f' if lum(p[x,y])>60 else '6d4939')
        im.save(f'r-{who}-{k+1}.png')
def same(who,B):
    for a,b in PAIRS[who]:
        q,p=B[a].copy().load(),B[b].load()
        for y in range(128):
            for x in range(128):
                if y<=69 or a==6 and y<=83 or a==1 and (x>=77 and y<=81 or x<=57 and y<=84) or a==3 and x>=70 and y<=73: p[x,y]=q[x,y]
def calm(b,P,col):
    """Dots and pinholes in one dark patch."""
    p=b.load(); S=poly(P)
    for _ in range(2):
        for x,y in S:
            n=[p[x+i,y+j] for i,j in N8]
            if not p[x,y][3] and sum(q[3]>0 for q in n)>=6: p[x,y]=rgb(col)
            elif p[x,y][3] and lum(p[x,y])<20 and sum(q[3]>0 and lum(q)>=20 for q in n)>=5: p[x,y]=rgb(col)
def birdw():
    who='birdw'; C=W[who]; raw(who); B=[c.frame(who,k,C,src=f'r-{who}-{k+1}.png')[0] for k in range(8)]; same(who,B); G=[]
    for v in ((85,72),(84,72),(85,73)): B[0].putpixel(v,CL)
    B[0].putpixel((84,69),rgb('150906'))
    q,p=B[3].load(),B[4].load()
    for y in range(42,59):
        for x in range(69,80):
            if not p[x,y][3] and q[x,y-1][3]: p[x,y]=q[x,y-1]
    calm(B[2],[(49,102),(57,102),(57,117),(49,117)],'201f20'); calm(B[2],[(66,90),(74,90),(74,99),(66,99)],'0f1a10')
    for k,b in enumerate(B):
        seal(b); c.trim(b); c.spikes(b); c.tidy(b); b.save(f'n-{who}-{k+1}.png'); p=b.load(); body={(x,y):p[x,y] for y in range(128) for x in range(128) if p[x,y][3]}; hx,dy=C['head'][0],RISE[k]
        F,L=cloaks.bird(k,dy=dy); H=hair(BB,k,hx,dy,38,40,5,'130201'); far={v for v in poly([(20,84),(52,84),(50,100),(46,124),(20,124)] if k==0 else [(20,84),(54,84),(56,104),(54,124),(20,124)])} if k<2 else set()
        out={v:q for v,q in {**L,**F,**H}.items() if 0<=v[0]<128 and 0<=v[1]<122}
        for v,q in body.items():
            if not (v in F and v in far): out[v]=q
        for part in (BF,BL,BH):
            for (x,y),q in part.items(): out[x+hx,y+dy]=q
        g=Image.new('RGBA',(128,128),CL); t=g.load()
        for v,q in out.items(): t[v]=q
        c.tidy(g); G.append(g); LAY[who,k]=dict(cloak={v for v in F if out.get(v)==F[v] and v not in body and v not in H},hair={v for v in H if v not in body})
    return G
# ---- the glass woman: three layers, each from PixelLab's frames: the boots of every picture, the gown of one step used in both, the body above the belt as with the men
G_UP=[(0,1),(0,0),(0,0),(0,1),(1,0),(0,0),(0,0),(0,0)]
BOOT={0:{'near':(3,[(70,112.4),(82,112.4),(90,117.6),(90,125),(70,125)]),'far':(7,[(25,104),(34,103.4),(40,106.6),(41,109),(38.4,111),(38,122),(25,122)])},
 1:{'near':(-1,[(61,112),(74,112),(82,117.6),(82,125),(61,125)]),'far':(4,[(35,105),(41,105),(47,109),(48.6,111),(48,122),(36,122)])},
 2:{'far':(1,[(49,111.6),(56,112.6),(57.4,114),(57.4,121),(51,120)]),'near':(-6,[(57.4,113.8),(60,113.4),(68,112.8),(76,118),(76,125),(56,125)])},
 3:{'near':(-6,[(44,110.4),(55,110.4),(56.6,114),(63.4,118),(63.4,125),(43,125)]),'far':(2,[(64,112.4),(72,112),(75,115),(82,119.6),(81,122.8),(71,122.6),(63.6,114)])},
 4:{'far':(1,[(72,112.4),(81,112.4),(92,117.6),(92,125),(71.6,125)]),'near':(8,[(25,103),(33,103),(39,106.6),(40,109),(37,111),(37,123),(25,123)])},
 5:{'far':(-2,[(61.4,112.4),(74,112.4),(82,117.6),(82,125),(61,125)]),'near':(5,[(33,104.6),(40,104.6),(45,109),(46.6,111),(46,122),(34,122)])},
 6:{'near':(1,[(50,110.6),(54,112),(55.6,114),(55.6,121),(51,119)]),'far':(-5,[(55.6,113.4),(58,112.6),(67,112.4),(75,118),(75,125),(54.6,125)])},
 7:{'far':(-6,[(44,108.8),(54.6,109.6),(56,114),(65,118),(65,125),(43,125)]),'near':(3,[(62,111.6),(71,111.6),(75,115),(83,119.6),(82,122.8),(71,122.6),(62.6,113)])}}
NOT_GOWN={0:[(38,60),(50.9,60),(50.9,83.4),(38,83.4)],1:[(44,60),(55.8,60),(55.8,73),(57,75),(57,82),(52,83.4),(44,83.4)],7:[(44,60),(55,60),(55,73),(56.4,75),(56.4,82),(52,83.4),(44,83.4)]}
ARM={0:[(40,58),(51.4,58),(51,75),(41,75)],1:[(45,58),(56,58),(56,73.4),(46,73.4)],2:[(52,56),(60.4,56),(62.8,68),(65,74),(57,74),(54.4,69)],3:[(64,59),(74,59),(80,70),(79.4,73),(74,74),(69,71),(64,67)],4:[(74,55),(93,55),(93,75),(74,75)]}
FISTS={0:[[(38,73.6),(51,73.6),(51,84),(38,84)],[(85.4,64.6),(94,64.6),(94,78),(83.6,78),(83.6,72)]],1:[[(44,73),(57.4,73),(57.4,84),(44,84)],[(79,67.6),(88,67.6),(88,78),(77,78),(78.4,72)]],2:[],3:[[(74.4,70),(85,69),(85,82),(72.4,82),(73.2,74)]],4:[[(86.4,64.6),(94,64.6),(94,77),(84,77),(85.4,71)]]}
ARMS_GONE={3:[(54,55),(58.4,55),(58.6,63.4),(57,65),(57,68),(54,68)],4:[(40,44),(57,40),(58.4,46),(58.6,56),(58,60),(57.4,64),(55,66.6),(53,69),(51.6,72),(51.4,84),(40,84)]}
G_NEAR=[(46,78),(52,78),(67,78),(82,75),(88,71),(82,75),(67,78),(52,78)]; G_FAR={0:(89,70),1:(83,73),7:(83,73)}
def glass_parts():
    im,L=women.glass(); p=im.load(); back={v:p[v] for v in L['back']}; head={(x,y):p[x,y] for y in range(37) for x in range(128) if p[x,y][3] and (x,y) not in back and (y<=34 or y<=36 and x>=65 and not (y==36 and x<67))}
    for y in range(35,69):                      # the hair under the shoulder plate and the arm
        r=[x for x,Y in back if Y==y]
        if not r: continue
        for x in range(max(r)+1,round(60-(y-36)*.2)): back[x,y]=rgb('1e2843' if (x*3-y)%13==0 else '161723' if (x+y//3)%4==0 else '141115')
    end={44:0,45:52,46:59,47:63,48:66,49:69,50:71,51:73,52:71,53:72,54:69,55:66,56:62,57:58}
    for x,b in end.items():
        for y in range(56,76):
            if y>b: back.pop((x,y),None)
            elif (x,y) not in back and (x,y-1) in back: back[x,y]=rgb('1e2843' if x in (49,52) else '141115')
    return head,back
def glassw():
    who='glassw'; R=[Image.open(f'e-{who}-{k+1}.png').convert('RGBA') for k in range(8)]; feet=[]; rest=[]
    for k,im in enumerate(R):
        p=im.load(); F={}
        for n,(d,P) in BOOT[k].items():
            for v in poly(P):
                if p[v][3] and sat(p[v])<44 and lum(p[v])>34 and p[v][0]-p[v][2]<44 and sum(p[v[0]+a,v[1]+b][3]==0 for a,b in N8)>=4: p[v]=CL
            F[n]=(d,{v:p[v] for v in poly(P) if p[v][3] and not (p[v][2]>p[v][1]+26 and p[v][2]>=p[v][0]-14 and lum(p[v])>18)})
        for n in F:
            for v in F[n][1]: p[v]=CL
        ux,uy=G_UP[k]; rest.append({(x+ux,y+uy):p[x,y] for y in range(116) for x in range(128) if p[x,y][3] and 0<=x+ux<128}); feet.append(F)
    cut=lambda k:69+RISE[k]; inn=lambda P:poly(P)
    front=inn([(77.4,50),(100,50),(100,80),(80,80),(77.4,74)])
    def gown(k): N=(inn(NOT_GOWN[k]) if k in NOT_GOWN else set())|front; return {v:q for v,q in rest[k].items() if v[1]>cut(k) and v not in N}
    g0,g1,g3,g5,g4=gown(0),gown(1),gown(7),gown(5),gown(3)
    for P,a,b in ((NOT_GOWN[1],g1,g5),(NOT_GOWN[7],g3,g4)):
        for v in inn(P):
            if v in b: a.setdefault(v,b[v])
    # while one leg passes the other the gown hangs straighter: the one of the picture before with its train drawn in by three pixels
    g2={}
    for y in sorted({y for x,y in g1}):
        r=sorted(x for x,Y in g1 if Y==y); L1=r[0]; t=3*max(0,min(1,(y-84)/19)); X0=66; f=round(2*max(0,min(1,(y-78)/24)))
        for x in sorted(r,reverse=True):         # the front goes back by two pixels at the hem
            if x>=X0: g2[x-f,y-1]=g1[x,y]
        if L1>=X0: continue
        for x2 in range(round(L1+t),X0-f):
            x=round(X0-(X0-f-x2)*(X0-L1)/max(1,X0-f-L1-t))
            if (x,y) in g1: g2[x2,y-1]=g1[x,y]
    h={}                                        # the hem of the last picture two pixels back, so that it swings on one even curve
    for (x,y),q in sorted(g3.items(),reverse=True): h[x-round(2*max(0,min(1,(y-76)/20))),y]=q
    g3=h; G=[g0,g1,g2,g3]; U={}
    for k in range(5):
        A=inn(ARM[k]); u={v:q for v,q in rest[k].items() if v[1]<=cut(k) or v in A}
        for P in FISTS[k]:
            for v in inn(P): u.pop(v,None)
        if k in ARMS_GONE:
            for v in inn(ARMS_GONE[k]): u.pop(v,None)
        U[k]=Image.new('RGBA',(128,128),CL); t=U[k].load()
        for v,q in u.items(): t[v]=q
    c.who_is='glass'; c.slide(U[2],2,[(52,34),(66.6,34),(67.4,41),(66,47.6),(63,49.6),(54,49.6),(52,46)]); c.slide(U[2],5,ARM[2],(56,74)); c.slide(U[2],-1,[(67,40),(82,40),(82,62),(67,62)]); c.slide(U[3],1,[(54,35),(68.6,35),(69.6,42),(68,49.6),(56,49.6),(54.6,46)]); c.slide(U[3],3,[(66,60),(73,60),(79,70),(79,73),(74,73),(69,70.4),(65,66)],(60,72))
    first=U[0].copy()
    for k in range(5): SEEN[k]=cuirass.wear(U[k],k,first)                  # the breastplate of glass panes from her portrait: one drawing for all pictures
    head,back=glass_parts(); out=[]; USE=[0,1,2,3,4,3,2,1]
    for k in range(8):
        dy=2+RISE[k]; u=U[USE[k]].load(); body={}
        def lay(S):
            for v,q in S.items(): body[v]=q
        for n in ('far','near'):
            if n not in feet[k]: continue
            d,S=feet[k][n]; deep=max(y for x,y in S if sum(Y==y for X,Y in S)>=10 or y<119); lo=122-deep if deep>=121 else 0; top=min(y for x,y in S); S={v:(rgb('38111e') if lum(q)>40 and q[1]>q[0]*.45 else q) for v,q in S.items()}; B={(x+d,y+lo):q for (x,y),q in S.items() if y+lo<=122}; rows=[y for y in range(top,top+6) if sum(Y==y for X,Y in S)>=5] or [top]; y0=rows[0]+1
            for i in range(1,9):
                for (x,y),q in S.items():
                    if y==y0: B.setdefault((x+d,y0+lo-i),q)
            lay(B)
        lay(G[k%4]); coat=set(G[k%4]); up={(x,y):u[x,y] for y in range(128) for x in range(128) if u[x,y][3] and y>37+RISE[k]}; lay(up); coat|=set(up)
        g=Image.new('RGBA',(128,128),CL); t=g.load()
        for v,q in body.items():
            if 0<=v[0]<128 and 0<=v[1]<128: t[v]=q
        for x,y in poly([(30,84),(86,84),(86,114),(30,114)]):          # single dark dots in the folds
            if t[x,y][3] and lum(t[x,y])<26:
                n=[t[x+a,y+b] for a,b in N8]; v=[q for q in n if q[3] and q[2]>q[1]+30 and lum(q)>=26]
                if len(v)>=6: t[x,y]=max(set(v),key=v.count)
        seal(g); c.trim(g); c.spikes(g); c.tidy(g); g.save(f'n-{who}-{k+1}.png'); body={(x,y):t[x,y] for y in range(128) for x in range(128) if t[x,y][3]}
        F,L=cloaks.glass(k,dy=1+RISE[k]); H=hair(back,k,0,dy,38,34,4,'05050b'); far=set(poly([(20,84),(54,84),(56,104),(54,124),(20,124)]))-coat if k<2 else set()
        o={v:q for v,q in {**L,**F,**H}.items() if 0<=v[0]<128 and 0<=v[1]<122}
        for v,q in body.items():
            if not (v in F and v in far): o[v]=q
        for (hx_,hy_),rows,pal in [(G_FAR.get(k),SWING,c.FARS),(G_NEAR[k],HANG if G_NEAR[k][0]<70 else SWING,c.SKIN)]if G_FAR.get(k) else [(G_NEAR[k],HANG if G_NEAR[k][0]<70 else SWING,c.SKIN)]:
            for j,row in enumerate(rows):
                for i,ch in enumerate(row):
                    if ch!='.': o[hx_-4+i,hy_-4+j]=rgb(pal[ch])
        for (x,y),q in head.items(): o[x,y+dy]=q
        g=Image.new('RGBA',(128,128),CL); t=g.load()
        for v,q in o.items(): t[v]=q
        c.tidy(g); out.append(g); LAY[who,k]=dict(cloak={v for v in F if o.get(v)==F[v] and v not in body and v not in H},hair={v for v in H if v not in body})
        plate={v:rgb(cuirass.PAL[ch]) for v,ch in SEEN[USE[k]].items()}; bad=[v for v,q in plate.items() if t[v]!=q]
        if bad: print('plate changed',k+1,len(bad),bad[:12])
        LAY[who,k]['chest']={v for v,ch in SEEN[USE[k]].items() if t[v]==plate[v] and ch in 'RrsOoaAyYwW' and v[1]>=45+RISE[k]}
    return out
SHADES={'eab087','cb8e71','b27460','97653f','6d4939','c08a69','a5704f','7a5038','543627','5a3a28'}
FLESH={'birdw':({'bb8765':'cb8e71','ae8674':'b27460','8e6142':'97653f','9d8665':'97653f','a06e59':'97653f'},(63,33,76,43)),'glassw':({'e9b69c':'eab087','e3a47f':'eab087','cfa48d':'cb8e71','bc846c':'b27460','8f674f':'97653f','8e6045':'97653f'},(65,32,76,40))}
def flesh(who,k,g):
    """Face and neck in the skin colours that all the game's walks share, so that its tones know them."""
    m,(x0,y0,x1,y1)=FLESH[who]; p=g.load()
    for y in range(y0+RISE[k],y1+1+RISE[k]):
        for x in range(x0,x1+1):
            h=HX(p[x,y])
            if p[x,y][3] and (h in m or who=='birdw' and h=='8e7454' and x<=67 and y>=36+RISE[k]): p[x,y]=rgb(m.get(h,'97653f'))
    # cloth that happens to have one of the skin's own shades goes one step aside, or the tones would colour it too
    near,far=((W[who]['near'],W[who]['far']) if who in W else (G_NEAR,G_FAR)); own={(X-4+i,Y-4+j) for X,Y in [near[k]]+([far[k]] if k in far else []) for i in range(8) for j in range(8)}; face={(x,y) for x in range(x0,x1+1) for y in range(y0+RISE[k]-1,y1+2+RISE[k])}
    for y in range(128):
        for x in range(128):
            if p[x,y][3] and HX(p[x,y]) in SHADES and (x,y) not in own and (x,y) not in face: q=p[x,y]; p[x,y]=(q[0]-1,q[1],q[2],255)
LAY={}
if __name__=='__main__':
    for who in sys.argv[1:]:
        G=globals()[who]()
        for k,g in enumerate(G): flesh(who,k,g)
        print(who,[g.getbbox() for g in G])
        for k,g in enumerate(G): g.save(f'g-{who}-{k+1}.png')
        print('colours',c.wc.sheet(G,f'{who}-sheet.png')); json.dump([{n:sorted(v for v in S if G[k].load()[v][3]) for n,S in LAY[who,k].items()} for k in range(8)],open(f'cloak-{who}.json','w'))
