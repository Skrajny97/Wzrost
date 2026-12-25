# base8.py: the chosen drafts of round eight prepared for the last drawing: what is joined, cleaned and masked
import glob,sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/art3']
from PIL import Image
from finish3 import inside
O='/tmp/claude-0/s/948221237035/scratchpad/invwt/art/inputs/skins/'
rgb=lambda h:(*(int(h[i:i+2],16) for i in (0,2,4)),255)
lum=lambda c:.3*c[0]+.59*c[1]+.11*c[2]
sat=lambda c:max(c[:3])-min(c[:3])
g=lambda i,k:Image.open(sorted(glob.glob(f'drafts/{i}-2026*.png'))[k]).convert('RGBA')
def poly(P): return {(x,y) for y in range(128) for x in range(96) if inside(P,x+.5,y+.5)}
def save(im,M,name):
    m=Image.new('L',im.size,0); q=m.load()
    for v in M: q[v]=255
    im.save(O+name+'.png'); m.save(O+name+'-mask.png'); print(name,m.getbbox(),len(M))
    b=Image.new('RGBA',im.size,(58,66,50,255)); b.alpha_composite(im); r=Image.new('RGBA',im.size,(255,0,255,255)); r.putalpha(m.point(lambda v:130 if v else 0)); b.alpha_composite(r); return b.convert('RGB')
def wyraj():
    im=g('epic8-wyraj2',3); p=im.load()
    for x,y in poly([(28,28),(46,28),(46,46),(28,46)])|poly([(52,28),(78,28),(78,47),(52,47)]):      # grey on the feathers becomes gold
        c=p[x,y]
        if c[3] and sat(c)<34 and lum(c)>78: p[x,y]=rgb('f0d27a' if lum(c)>158 else 'c9a24e' if lum(c)>118 else '8a6a34')
    for y in range(40,48):                                                                              # the golden lines on his chest do not cross
        for x in range(45,50):
            c=p[x,y]
            if c[3] and c[0]>c[2]+50 and c[0]>120: p[x,y]=rgb('0f4a42' if (x+y)%2 else '0a2f33')
    for y in range(49,53):
        for x in range(45,50):
            c=p[x,y]
            if c[3] and c[0]>c[2]+50 and c[0]>120: p[x,y]=rgb('123a38')
    return im
SKIN=[(48,'5a3a28'),(74,'6d4939'),(98,'97653f'),(124,'b27460'),(158,'cb8e71'),(256,'eab087')]
def natural(im,areas):
    p=im.load(); n=0
    for P in areas:
        for x,y in poly(P):
            c=p[x,y]
            if c[3] and c[0]>c[2]+22 and c[0]>c[1]+12 and 30<lum(c)<215 and not (c[0]>170 and c[1]<70): l=min(255,lum(c)*1.18); p[x,y]=rgb(next(h for t,h in SKIN if l<t)); n+=1
    return n
def glass():
    a=g('epic8-glass2',1); b=g('epic8-glass2',2); im=a.copy(); p,q=im.load(),b.load()
    for P in ([(40,39.6),(49,39),(59,40),(60,46),(58.6,55),(56,61.4),(43,61.4),(41,52),(39.6,45)],[(42.6,67),(54,67),(54.6,97),(49,102.6),(42,99)],[(55,67),(66,67),(74,103),(74,105),(60,109),(58.6,100),(54.6,80)],[(58,33),(70,33),(75.4,45),(75.4,48),(60,46),(58.6,40)],[(31,33),(42,33),(42,45),(31.6,46.4)]):
        for v in poly(P):
            if q[v][3]: p[v]=q[v]
    print('skin',natural(im,[[(46,31),(58,31),(58,38),(46,38)],[(18,47),(26.6,47),(26.6,59),(18,59)],[(51,60),(62,60),(62,69),(51,69)]])); return im
def porcelain():
    im=g('epic8-porcelain2',0); p=im.load()
    for v,c in {(50,13):'fff3b0',(50,14):'fff3b0',(51,13):'ffe98e',(51,14):'ffe98e',(50,12):'fff3b0',(51,12):'ffe98e',(52,13):'ffe98e',(52,14):'ffe98e',(52,15):'ffe98e',(51,15):'fff3b0',(50,15):'fff3b0'}.items():
        if not p[v][3]: p[v]=rgb(c)
    return im
def dragon():
    im=g('epic8-dragon3',1); p=im.load()
    for y in range(17,35):                    # the wing tip behind his right shoulder
        for x in range(33,42):
            if p[x,y][3] and not (y>=33 and x>=39): p[x,y]=(0,0,0,0)
    edge=lambda y:69+(y-35)*.62               # the cloak falls from the shoulder in one slope
    for y in range(17,62):
        for x in range(60,96):
            if p[x,y][3] and (y<32 and x>=61 or x>edge(y)): p[x,y]=(0,0,0,0)
    for y in range(20,64):
        for x in range(60,95):
            if p[x,y][3] and lum(p[x,y])>14 and (not p[x+1,y][3] or not p[x,y-1][3]) and x>edge(y)-3: p[x,y]=rgb('0a0204')
    for y in range(58,120):                   # brown leather becomes black
        for x in range(30,72):
            c=p[x,y]
            if c[3] and c[0]>c[2]+14 and c[0]<c[1]*1.75 and 22<lum(c)<84 and not (y<92 and (x<36 or x>66)): l=int(lum(c)*.82); p[x,y]=(l+6,l+2,l,255)
    for y in range(50,64):
        for x in range(19,38):
            c=p[x,y]
            if c[3] and c[0]>c[2]+14 and c[0]<c[1]*1.75 and 22<lum(c)<84: l=int(lum(c)*.82); p[x,y]=(l+6,l+2,l,255)
    return im
if __name__=='__main__':
    V=[]; w=wyraj(); V.append(save(w,poly([(44,16),(56,16),(58,20),(58,28),(56,32),(52,35),(45,35),(42,31),(41.4,25),(42,19)]),'epic-wyraj8'))
    gl=glass(); V.append(save(gl,poly([(46,22),(58.6,22),(59.4,30),(58.6,37),(55,39),(49,39),(45.6,36.6),(44.6,28)]),'epic-glass8'))
    po=porcelain(); V.append(save(po,poly([(43.6,25),(56.6,25),(57.6,30),(56.6,37),(53,39.4),(46.4,39),(43.6,35),(42.6,29)]),'epic-porc8-head'))
    A=poly([(39,39),(44,38),(50,40),(55,38),(58,41),(59.6,50),(58,58),(52,62.4),(42,62.4),(38.6,54)])|poly([(55,37),(59,30),(63,29),(68,33),(72,43),(72,47),(63,47),(57,44)])|poly([(29,47),(32,38),(37,33),(42,35),(41,40),(39,48),(33,49)])|poly([(58,46),(72,46),(75,56),(73,60),(62,65),(56,71),(49,68),(49,63),(56,58)])|poly([(22,49),(38,47),(39,59),(23,59)])|poly([(53,63),(62,63),(67.6,80),(67,86.6),(60,83),(55,75)])|poly([(38,62),(42.6,63),(41,72),(35,85),(32.6,85),(34,74)])
    p=po.load(); A={v for v in A if p[v][3] and not (p[v][2]>p[v][0]+40)}
    V.append(save(po,A,'epic-porc8-armour'))
    dr=dragon(); V.append(save(dr,poly([(40.6,5),(69,5),(69,20),(63,25),(60,32),(56,36),(50,37.4),(45,36),(41,33),(38.6,24),(40.6,14)]),'epic-drag8-head'))
    T=poly([(43,37),(50,38),(57,35),(63,32),(69,35),(71,44),(74,54),(74,62),(66,65),(60,60),(41,60),(40,52),(37,50),(33,53),(33,46),(36,37),(39,35)]); q=dr.load(); T={v for v in T if q[v][3] and not (q[v][0]>q[v][2]+26 and q[v][1]<40 and q[v][0]<120 and (v[0]>66 or v[0]<41))}
    V.append(save(dr,T,'epic-drag8-armour'))
    W=Image.new('RGB',(6*(96*4+6),128*4),(90,90,90))
    for k,v in enumerate(V): W.paste(v.resize((384,512),0),(k*390,0))
    W.save('v-m.png'); print(W.size); dr.save('drag-base.png')
