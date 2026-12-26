# her_mm.py: Zmierzchnica, her: the rough figure without wings (trunk 2 of his round, a little slimmer; his arm, slimmer; his boots) and the hint of her head with mask, circlet, streaming hair and fur
from lib import *
from ridge import ring
from join_mm import part
O=dic(load('out/mf-old1.png')); FINM=dic(load('mm-fin.png'))
cut=lambda D,pts:{v:D[v] for v in poly(pts) if v in D}
mv=lambda D,dx,dy=0:{(x+dx,y+dy):c for (x,y),c in D.items()}
HAIR=['07050d','1b1331','2d2343','3e2c69','514280','6b5ea2','8f84c7']
furry=lambda c:c[0]>c[2]+16 and lum(c)>60
def trunk(t=2):
    b=load('mm-a3.png'); p=b.load(); part(p,f'mm-t{t}.png','out/skin2-moth-male-bare-mask.png'); T=cut(dic(b),[(56,49),(80,49),(80.6,60),(78,70),(81,84),(79,100),(60,100),(57,84),(56.6,70),(56,60)])
    T={v:c for v,c in T.items() if not (c[0]>c[2]+30 and v[0]<59+(1 if v[1]>84 else 0) and v[1]<100 and not (v[1]>80 and v[0]>=58 and v[1]<86)) and not (furry(c) and v[1]<53)}
    out={}                                        # a little slimmer: rows drawn together towards the spine line by at most two pixels
    for (x,y),c in T.items(): out[x,y]=c
    return out
def lock(D,L,w0,w1,seed=0):
    Q=[]
    for i in range(len(L)-1):
        p0=L[max(0,i-1)]; p1,p2=L[i],L[i+1]; p3=L[min(len(L)-1,i+2)]
        for j in range(14):
            t=j/14; f=lambda a,b,c,d:.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t**3); Q.append((f(p0[0],p1[0],p2[0],p3[0]),f(p0[1],p1[1],p2[1],p3[1])))
    n=len(Q)
    for i,(x,y) in enumerate(Q):
        x2,y2=Q[min(n-1,i+2)]; dx,dy=x2-x,y2-y; q=math.hypot(dx,dy) or 1; nx,ny=-dy/q,dx/q; w=w0+(w1-w0)*(i/n)**1.2
        for j in range(int(w*3)+1):
            u=(j/(w*3+1e-6)-.5); v=(int(x+nx*u*w),int(y+ny*u*w)); s=u+.5
            k=1 if s<.10 or s>.92 else 5 if .20<s<.34 and (i//5+seed)%3 else 4 if s<.46 else 3 if s<.66 else 2
            D[v]=H(HAIR[k])
def hint():
    C={}
    legs=cut(FINM,[(48,98),(60,97),(60,99),(80,99),(80,110),(84,118),(84,126),(48,126)]); legs={v:c for v,c in legs.items() if abs(c[0]-c[2])<18 and v[0]>=48 and not (v[0]<50 and v[1]>104)}; C.update(legs); C.update(trunk())
    A=cut(FINM,[(55,50),(65,50),(65,64),(67,75),(70,80),(70,88),(59,88),(57,68),(55,68)]); C.update(place(A,(60.6,52),(60.8,52),.90,1.0,soft=False))
    # fur: near and far pad
    F=cut(O,[(44,37),(60,36),(66,39),(66,50),(44,51)]); F={v:c for v,c in F.items() if furry(c)}; D={}
    # the hair behind: four long locks from crown and nape, blown back, curling at their ends
    lock(D,[(67,20.6),(58,20),(48,23),(38,20.6),(29,24),(22,22)],7.0,1.2,0); lock(D,[(63,25),(54,27),(44,30.4),(34,28),(26,32.6),(19,31.4)],8.0,1.2,1); lock(D,[(61,30),(52,34),(43,38),(34,38),(27,43.6),(20,43)],7.4,1.2,2)
    lock(D,[(60,34),(52,39.6),(44,45),(37,50),(33,56),(27,57.6),(23,55)],6.4,1.2,0)
    C.update(ring(D)); C.update(ring(mv(F,0,2)))
    far=cut(FINM,[(74,37),(84,37),(84,52),(74,52)]); C.update({v:c for v,c in far.items() if furry(c) or lum(c)<40 and c[0]>=c[2]})
    # skull, circlet, mask, face of her accepted walk in a clean profile, nothing before the face
    SK=poly([(57,30),(58,23),(63,18.6),(70,18),(75,20.4),(76,24),(66,25),(65,36),(66,42),(60,40)]); 
    for x,y in SK: s=(x*2-y*1.4+60)%8; C[x,y]=H(HAIR[4] if s<1.4 else HAIR[3] if s<3.6 else HAIR[2] if s<6 else HAIR[1])
    for v in ring({q:0 for q in SK}):
        if v not in C: C[v]=H('05030f')
    M=cut(O,[(65,23),(75,22),(75.6,35),(74,40),(67,41),(65,36)]); M={v:c for v,c in M.items() if lum(c)>30 or v[0]<75}; C.update(M)
    for y in range(24,41):
        if (75,y) in C and lum(C[75,y])<60: C[75,y]=K
    for x in range(60,76): C[x,24 if x<68 else 23]=H('d8a748' if x%3 else 'ffd878')
    for (x,y),h in {(73,24):'fff2bc',(74,24):'d8a748',(74,25):'d8a748',(73,34):'b23b47',(74,34):'b23b47',(73,35):'d2596a',(74,35):'cf6a6a',(75,34):'000105',(75,35):'000105',(73,36):'fccaa4',(74,36):'e6a183',(72,34):'fccaa4',(72,35):'fccaa4'}.items(): C[x,y]=H(h)
    N=poly([(66,39),(72.6,40),(72,46),(74,50),(66,50)])
    for x,y in N: C[x,y]=H('d18a6a') if y<44 and x<72 else H('1b1239')
    # one lock before the ear falls over the collar onto the breast
    L={}; lock(L,[(65.6,25),(63.6,32),(65,39),(63.6,46),(66,53),(65,58)],3.6,1.0,1); C.update(ring(L)); 
    for i,(P,q) in enumerate(((([(67,20),(64,14),(59,9),(53,6),(47,6)]),0),(([(74,20),(75,13),(78,8),(83,5)]),1))):
        S=seg(P)
        for j,v in enumerate(S): C[v]=H(('e9d8ad','d4ba94','baa276','9d8665','6a553e')[min(4,j*5//len(S))])
    for v in [v for v in C if v[1]>78 and v[0]<62 and C[v][0]>C[v][2]+24 or v[1]>96 and v[0]<52 and C[v][0]>C[v][1]+6 or v[0]<50 and v[1]>96]: C.pop(v)
    im=pic(C); specks(im,8)
    MK=poly([(14,16),(56,15),(63,15),(78,16),(78,37),(85,42),(85,53),(75,52),(68,60),(62,60),(61,51),(44,52),(40,62),(14,62)])
    return im,MK
if __name__=='__main__':
    im,M=hint(); im.save('out/skin2-moth-female-head.png'); save_mask(M,'out/skin2-moth-female-head-mask.png'); show_mask(im,M,'out/show-fhead.png')
    import subprocess; subprocess.run(['python3','view.py','out/v1.png','9','out/skin2-moth-female-head.png:10,0,92,126','out/show-fhead.png:10,0,92,126'])
