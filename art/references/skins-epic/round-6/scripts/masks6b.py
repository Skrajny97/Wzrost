# masks6b.py: the second set of masks: both heads (wider), the glass armour and the lower cloak of the second hero, the skirt of the first
import glob,sys,shutil
from PIL import Image
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/art3']
from finish3 import inside
O='/tmp/claude-0/s/948221237035/scratchpad/invwt/art/inputs/skins/'
lum=lambda c:.3*c[0]+.59*c[1]+.11*c[2]; sat=lambda c:max(c[:3])-min(c[:3])
N4=((1,0),(-1,0),(0,1),(0,-1))
def poly(P): return {(x,y) for y in range(128) for x in range(96) if inside(P,x+.5,y+.5)}
def save(M,name):
    m=Image.new('L',(96,128),0); q=m.load()
    for v in M: q[v]=255
    m.save(O+name+'-mask.png'); print(name,m.getbbox(),len(M))
B=Image.open('base-b.png').convert('RGBA'); b=B.load(); A=Image.open(glob.glob('drafts/epic6-window-a-*-1853215798-0.png')[0]).convert('RGBA'); a=A.load()
if __name__=='__main__':
    B.save(O+'epic-glass-b2.png')
    save(poly([(47,11),(56.6,11),(60,14),(61,18),(61,28.6),(58.4,30.4),(56,32),(53,33),(49,32.6),(46.6,30.6),(45.6,27),(45,24),(44.4,21),(44.4,14)]),'epic-glass-a2-face')
    HB=poly([(43,9),(56,9),(58.6,12),(58.6,26.6),(55.4,30),(51,32),(45.6,31.6),(45,27),(41.6,23),(41,12)]); save(HB,'epic-glass-b2-face')
    # the lower cloak: inside one round line, below the two skies, outside the man
    man=poly([(35,60),(62,60),(65.6,83),(62.6,85),(64,93),(67.4,94),(67.6,121),(57,121),(55.4,92),(54,88),(52.6,80),(47.6,80),(47,91),(47.6,99),(47.6,116),(30,116),(38.6,104),(38.6,91.6),(36.6,86),(37.6,80),(35,80)])
    sky=Image.open(O+'epic-glass-b-sky-mask.png').load(); SK={(x,y) for y in range(128) for x in range(96) if sky[x,y]}
    disc={(x,y) for y in range(69,128) for x in range(96) if ((x+.5-48.3)/41.2)**2+((y+.5-63.5)/42.5)**2<=1 or (b[x,y][3] and y<106 and (x<38 or x>66))}
    cloak={v for v in disc if v not in man and v not in SK}
    red=lambda c:c[3] and c[0]-max(c[1],c[2])>26 and c[0]<150; sea=lambda c:c[3] and c[2]-c[0]>14 and not (c[2]>120 and c[1]<90 and c[0]<40)
    orange=lambda c:c[3] and c[0]>190 and c[1]>90 and c[2]<60
    keep={v for v in cloak if orange(b[v]) or (v[0]>80 and v[1]<79 and b[v][3] and b[v][2]>120 and b[v][1]<90)}
    low={v for v in cloak-keep if not (b[v][3] and lum(b[v])<30 and any((v[0]+i,v[1]+j) in SK|keep for i,j in N4))}
    save(low,'epic-glass-b2-low')
    # the armour: every plate with its rim and the thin lines inside it, and the belt
    def plate(v):
        c=b[v]; x,y=v
        if not c[3]: return False
        w=sat(c)<=26 and lum(c)>=70; g=c[0]>c[2]+22 and c[1]>c[2]+10 and c[0]-c[1]<66 and lum(c)>=58 and not (c[0]>235 and c[2]<100); k=c[2]>c[0]+6 and lum(c)>120 and sat(c)<60
        return w or g or k
    zone=poly([(37,26.4),(45,26.4),(46,32),(52,32.6),(56,27),(62,26.6),(68.6,34),(64,36.6),(60.6,37.6),(61.6,58),(62,62),(65.6,83.4),(61,82),(52.4,76),(47,79),(41,76),(37,81),(34.6,80),(37,62),(38,58),(37,37),(31.6,36),(32,33)])|poly([(18,34),(27.6,37),(27.6,43.6),(23,43.6),(17,37.6)])|poly([(79.6,33.6),(81,37.6),(75.4,44),(71,43.6),(71,37)])|poly([(37,83),(42.4,83),(42.6,91),(37.4,91)])|poly([(55.4,84.4),(63,84.4),(63.6,93),(55.4,93)])
    P={v for v in zone if plate(v) and v not in HB and v not in SK}; G=set(P)
    for _ in range(1): G|={(x+i,y+j) for x,y in G for i,j in N4 if (x+i,y+j) in zone and (x+i,y+j) not in HB|SK}
    G|={v for v in zone if sum(((v[0]+i,v[1]+j) in G) for i,j in N4)>=3 and v not in HB|SK}
    G|={(x,y) for y in range(56,62) for x in range(40,59)}
    skinny=lambda c:c[0]>c[2]+45 and c[0]-c[1]>40 and lum(c)>90
    G={v for v in G if not skinny(b[v]) and v not in low}
    save(G,'epic-glass-b2-armour')
    # the skirt of the first hero: everything violet, ruby and dark between the belt and the boots
    S=poly([(41,65.4),(60.6,65.4),(68.4,82.6),(74.6,99),(74,105),(66,106.6),(63,107.6),(57.4,107.6),(49,107.4),(43.4,106),(33.4,101.4),(34.4,92),(38.6,82),(40,72)])
    S-=poly([(55.2,63),(61,63),(68.8,78),(69.4,84.4),(61.4,82.6),(56.4,74)])|poly([(36,88.6),(37,82),(39.6,62),(44.8,62),(43.4,72),(41.4,80.6),(38.8,88.6)])
    S={v for v in S if a[v][3] and not (a[v][0]>150 and a[v][1]>110 and a[v][0]>a[v][2]+40)}
    save(S,'epic-glass-a2-skirt')
    A.save(O+'epic-glass-a2.png')
    W=Image.new('RGB',(5*(96*4+6),128*4),(90,90,90))
    for k,(s,n) in enumerate(((A,'epic-glass-a2-face'),(A,'epic-glass-a2-skirt'),(B,'epic-glass-b2-face'),(B,'epic-glass-b2-armour'),(B,'epic-glass-b2-low'))):
        g=Image.new('RGBA',s.size,(26,33,20,255)); g.alpha_composite(s); r=Image.new('RGBA',s.size,(255,0,255,255)); r.putalpha(Image.open(O+n+'-mask.png').point(lambda v:150 if v else 0)); g.alpha_composite(r); W.paste(g.convert('RGB').resize((384,512),0),(k*390,0))
    W.save('v-masks.png'); print(W.size)
