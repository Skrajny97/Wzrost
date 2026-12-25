# glass_a.py: the man is the window: the pointed arch begins at his shoulders and closes over his head, his cloak is its lower part; the light is in his chest
import glob
from glass6 import *
L=1.15
out=curve([(48,3),(36,13),(26,27),(19,42),(13,66),(10,92),(9,118)]); up=[q for q in out if q[1]<=40]; low=[q for q in out if q[1]>=40]
arch=curve([(48,9.5),(41,15),(35.4,25),(33,37)]); mid=curve([(27,38),(24,62),(21,90),(20.6,119)]); inner=curve([(38,38),(36,64),(33,92),(31,120)]); P=[]
for m in (list,mir):
    P+=[('gold',m(arch+[(48,40)])),('cobalt',m(up+[(19.6,40),(33,40)]+arch[::-1]))]
    P+=[('cobalt',m(low+[(15,120.4),(20.6,119)]+mid[::-1])),('violet',m(mid+[(26,121),(31,120)]+inner[::-1]))]
    P+=[('green',m([q for q in low if q[1]>=92]+[(15,120.4),(20.6,119)]+[q for q in mid if q[1]>=95][::-1]))]
side=curve([(39,42),(41,62),(37,92),(31,119)])+[(41,121)]+curve([(41,121),(44,92),(45,64)])+[(46,42)]
P+=[('ruby',side),('ruby',mir(side)),('gold',curve([(45,63),(44,92),(41,121)])+[(48,122)]+curve([(55,121),(52,92),(51,63)]))]
top=[(43.4,37),(37,36.4),(35.6,44),(40.6,64),(42,65)]; P+=[('orange',top),('orange',mir(top)),('white',[(43.4,37),(52.6,37),(54.4,65),(41.6,65)])]
# one arm on the hip, the other round the staff
P+=[('ruby',curve([(38,36.4),(29,40),(22.6,49),(20,58)])+curve([(20,58),(24,64.6),(35,69)])+[(38,63)]+curve([(38,63),(31.6,58),(33,53),(39.4,47)])),
    ('ruby',curve([(58,36.4),(66,39),(71,46),(76,48)])+[(77.6,56)]+curve([(77.6,56),(71,60.6),(63.6,56),(56.8,47)]))]
G=[('ruby',[(14,121),(36,120.6),(31,125.4),(6,125.4)]),('gold',[(37,121),(59,121),(64,126),(32,126)]),('cobalt',[(60,120.6),(82,121),(90,125.4),(65,125.4)])]
im=draw(P,(48,50),34,lead=L,ground=G,lift=.04); p=im.load()
# the face and the open hand of PixelLab's own drawing, so that their size and place are plain
d=Image.open(glob.glob('drafts/epic6-glass-a-*-3.png')[0]).convert('RGBA'); q=d.load()
warm=lambda c:c[3] and c[0]>c[2]+14
for y in range(15,35):                # the head
    for x in range(43,58):
        c=q[x,y]
        if c[3] and not (c[0]>200 and 120<c[1]<190 and c[2]<90) and not (y>30 and c[2]>c[0]+20): p[x-2,y+2]=(*(int(v*.62) for v in c[:3]),255) if y<23 and c[0]<190 and not(c[0]>180) else c
for y in range(8,118):                # the staff with its lantern and the hand round it
    for x in range(75,88):
        c=q[x,y]
        if not c[3]: continue
        if y<30 or (47<=y<=56 and x<=84) or (78<=x<=82 and max(c[:3])<74): p[x,y]=c
for j,row in enumerate(['.kkkk.','kabbck','kabbck','kbccck','.kkkk.']):
    for i,ch in enumerate(row):
        if ch!='.': p[35+i,63+j]=(*rgb({'k':'2a140c','a':'f4c4a0','b':'e8aa80','c':'b8744e'}[ch]),255)
im.save('glass-pattern-a.png'); print(im.getbbox())
