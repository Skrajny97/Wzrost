# glass_b.py: day and night: he holds open two tall pointed wings of a window: the sun over warm hills on one side, the moon over a river on the other
import glob
from glass6 import *
C.update({'dawn':('9a2a14','ee6a24','ffa850','ffe6b0'),'field':('7a5a08','d8a81c','ffe060','fffad0'),'night':('0a1040','1c2c98','4458e0','a8b8ff'),'dusk':('220c50','4c2098','8450e0','d0b0ff'),'moon':('8ab8e8','c4e4ff','eef8ff','ffffff'),'pine':('04302e','0c6a5e','2cb498','b8ffe8'),'dayhill':('5a0a2a','a8204c','e8506c','ffb8b0')})
P=[]
rim=curve([(43,44),(41,28),(34,16),(24,6),(14,17),(8.4,32),(7,60),(6.4,90),(6,117)]); foot=curve([(6,117),(16,120),(30,119),(48,121)])
ap=min(range(len(rim)),key=lambda i:rim[i][1]); left=rim[ap:]; right=rim[:ap+1]
def strip(a,b,m):
    """The part of the wing between two lines from its outer edge to the middle."""
    L=[q for q in left if a[0][1]<=q[1]<=b[0][1]]; return m(L+b+a[::-1])
def wing(m,cols,l1,l2,l3,l4):
    out=[(cols[0],m(rim[:ap+1]+[q for q in left if q[1]<=l1[0][1]]+l1+[(48,l1[-1][1]),(48,44)]))]
    return out+[(cols[1],strip(l1,l2,m)),(cols[2],strip(l2,l3,m)),(cols[3],strip(l3,l4,m)),(cols[4],m([q for q in left if q[1]>=l4[0][1]]+foot+l4[::-1]))]
D=wing(list,('dawn','cloud','field','dayhill','meadow'),curve([(7.6,44),(20,40),(34,45),(48,42)]),curve([(7,64),(22,61),(36,65),(48,62)]),curve([(6.6,80),(17,73),(28,80),(38,72),(48,78)]),curve([(6.4,94),(20,90),(34,95),(48,91)]))
N=wing(mir,('night','night','dusk','hill','pine'),curve([(7.6,47),(20,51),(34,46),(48,50)]),curve([(7,66),(22,69),(36,64),(48,67)]),curve([(6.6,76),(16,82),(27,73),(38,81),(48,77)]),curve([(6.4,92),(20,95),(34,91),(48,94)]))
disc=lambda x,y,r:[(x+r*math.cos(a*math.pi/24),y+r*math.sin(a*math.pi/24)) for a in range(49)]
P+=D[:3]+[('white',disc(22,62,9.6))]+D[3:]+N[:2]+[('moon',disc(75,33,7.4))]+N[2:]
P+=[('river',curve([(72,93),(65,100),(76,108),(63,120)])+curve([(86,118.4),(87,108),(77,101),(78,93.6)]))]
P+=[('gold',curve([(39,36),(42,64),(38,92),(34,119)])+[(48,121.6),(48,64)]),('gold',mir(curve([(39,36),(42,64),(38,92),(34,119)])+[(48,121.6),(48,64)]))]
P+=[('white',[(48,36),(38.6,35),(38,46),(41.4,64),(48,64)]),('white',mir([(48,36),(38.6,35),(38,46),(41.4,64),(48,64)]))]
sl=curve([(39,35),(30,36),(21,42),(14,47)])+[(16.4,54)]+curve([(16.4,54),(24,52),(32,50),(39.4,48)]); P+=[('ruby',sl),('violet',mir(sl))]
G=[('orange',[(10,121),(34,121),(28,125.4),(4,125.4)]),('gold',[(36,122),(60,122),(63,126),(33,126)]),('cobalt',[(62,121),(86,121),(92,125.4),(66,125.4)])]
im=draw(P,(48,52),40,lead=1.15,ground=G,lift=.0); p=im.load()
d=Image.open(glob.glob('drafts/epic6-glass-a-*-1.png')[0]).convert('RGBA'); q=d.load()
for y in range(17,36):
    for x in range(43,58):
        c=q[x,y]
        if c[3] and not (c[0]>200 and 120<c[1]<190 and c[2]<90) and not (y>30 and (c[2]>c[0]+20 or c[1]>c[0]+10)): p[x-2,y+1]=(*(int(v*.4) for v in c[:3]),255) if y<24 and c[0]<200 and c[0]>c[2]*1.7 else c
fist=['.kkkk.','kabbck','kbabck','kabbck','kbccck','.kkkk.']
for X,f in ((10,0),(80,1)):
    for j,row in enumerate(fist):
        for i,ch in enumerate(row[::-1] if f else row):
            if ch!='.': p[X+i,47+j]=(*rgb({'k':'2a140c','a':'f4c4a0','b':'e8aa80','c':'b8744e'}[ch]),255)
im.save('glass-pattern-b.png'); print(im.getbbox())
