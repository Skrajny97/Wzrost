# the pattern of the Living Stained Glass: a great rose window behind head and shoulders, shoulder guards of coloured panes, panes lit from inside
import sys, math
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/art2','/tmp/claude-0/s/948221237035/scratchpad/skins/art3','/tmp/claude-0/s/948221237035/scratchpad/skins/art4']
from PIL import Image, ImageDraw
import finish as f
from finish3 import inside
hx=f.hx; S=8
GLASS={'ruby':('4a0a18','8c1626','d42a38','ff7a6a'),'blue':('0e1c58','1c3aa8','2f7ce8','8fd0ff'),'emerald':('0a3a24','127044','26b066','96f0b0'),'amber':('6a3a08','c07a14','f4b62e','ffeaa0'),'violet':('2a1050','5a2a9c','9a5ae0','d8b0ff')}
def petal(d,cx,cy,a,r0,r1,w,col):
    """One petal of the rose, pointing outwards: lead line, glass, light in the middle."""
    def shape(r0,r1,w,n=24):
        pts=[]
        for i in range(n+1):
            t=i/n; r=r0+(r1-r0)*t; h=w*math.sin(math.pi*min(1,t*1.02))**.75; pts.append((r,h))
        return [(cx+math.cos(a)*r-math.sin(a)*h,cy+math.sin(a)*r+math.cos(a)*h) for r,h in pts]+[(cx+math.cos(a)*r+math.sin(a)*h,cy+math.sin(a)*r-math.cos(a)*h) for r,h in pts[::-1]]
    s=lambda q:[(x*S,y*S) for x,y in q]; g=GLASS[col]
    d.polygon(s(shape(r0-.9,r1+.9,w+1)),fill=hx('d8b25a')); d.polygon(s(shape(r0,r1,w)),fill=hx(g[0])); d.polygon(s(shape(r0+.7,r1-.7,w-.7)),fill=hx(g[2])); d.polygon(s(shape(r0+2,r1-1.8,max(.6,w-1.7))),fill=hx(g[3]))
def rose(cx,cy,R,n=12,cols=('ruby','blue','amber','blue')):
    big=Image.new('RGBA',(96*S,128*S),(0,0,0,0)); d=ImageDraw.Draw(big); c=lambda r,k:d.ellipse([(cx-r)*S,(cy-r)*S,(cx+r)*S,(cy+r)*S],fill=hx(k))
    c(R,'2a1808'); c(R-.8,'f0d890'); c(R-2,'b88a34'); c(R-3,'241406'); c(R-3.6,'101a4c')
    for i in range(n):          # little round lights between the petals, at the rim
        a=2*math.pi*(i+.5)/n-math.pi/2; x,y=cx+math.cos(a)*(R-5.6),cy+math.sin(a)*(R-5.6)
        for r,k in ((1.9,'d8b25a'),(1.3,'2f7ce8'),(.6,'c8ecff')): d.ellipse([(x-r)*S,(y-r)*S,(x+r)*S,(y+r)*S],fill=hx(k))
    for i in range(n): petal(d,cx,cy,2*math.pi*i/n-math.pi/2,R*.3,R-4.4,R*.115+.25,cols[i%len(cols)])
    c(R*.3,'d8b25a'); c(R*.3-1,'f4b62e'); c(R*.14,'fff3c0')
    sm=big.resize((96,128),Image.BOX); p=sm.load()
    for y in range(128):
        for x in range(96): q=p[x,y]; p[x,y]=(*[min(255,int(v*255/max(q[3],1))) for v in q[:3]],255) if q[3]>127 else (0,0,0,0)
    return sm
def glow(p):
    """The panes are lit from inside: the lighter a pixel lies in its pane, the more light."""
    def kin(c):
        r,g,b=c[:3]
        if not c[3] or max(r,g,b)<70 or max(r,g,b)-min(r,g,b)<40: return None
        if r>g*1.9 and r>b*1.45: return 'ruby'
        if b>r*1.5 and b>=g: return 'blue'
        if g>r*1.5 and g>b*1.1: return 'emerald'
    todo=[]
    for y in range(54,114):
        for x in range(2,95):
            k=kin(p[x,y])
            if k: n=sum(kin(p[x+a,y+b])==k for a in (-1,0,1) for b in (-1,0,1) if a or b); todo.append((x,y,k,n,max(p[x,y][:3])))
    for x,y,k,n,m in todo: g=GLASS[k]; p[x,y]=hx(g[3] if n>=8 and m>130 else g[2] if n>=6 and m>95 else g[1] if n>=3 else g[0])
def guard(im,polys):
    """A shoulder guard of curved panes: lead between them, each a colour of its own."""
    p=im.load()
    for poly,col in polys:
        pts=[(x,y) for y in range(20,60) for x in range(20,86) if inside(poly,x+.5,y+.5)]
        for x,y in pts:
            rim=any((x+a,y+b) not in pts for a,b in ((1,0),(-1,0),(0,1),(0,-1))); up=(x,y-1) not in pts or (x,y-2) not in pts
            p[x,y]=hx('140c10') if rim else hx(GLASS[col][3] if up and (x+y)%3==0 else GLASS[col][2] if up or (x*3+y)%5<2 else GLASS[col][1])
def one():
    man=f.named('epic4-cleric-glass',2); p=man.load()
    keep=[(41,40),(41,29),(43,22),(43,17),(46,13),(54,13),(58,18),(59,30),(62,28),(62,40)]           # his head, hair and the high collar
    for y in range(0,36):
        for x in range(30,72):
            if p[x,y][3] and not inside(keep,x+.5,y+.5) and not (y>=29 and (x<41 or x>59)): p[x,y]=(0,0,0,0)
    glow(p)
    guard(man,[([(31,42),(31,37),(34,33),(37,31),(37,42)],'ruby'),([(37,42),(37,31),(40,30),(41,42)],'amber'),([(60,42),(60,31),(63,31),(65,42)],'amber'),([(65,42),(63,31),(67,32),(70,36),(70,42)],'blue'),([(70,42),(70,36),(73,40),(73,42)],'ruby')])
    o=rose(50,26,22.5); o.alpha_composite(man); q=o.load()
    return o
if __name__=='__main__':
    im=one(); im.save('glass-pattern.png'); g=Image.new('RGBA',im.size,(26,33,20,255)); g.alpha_composite(im); g.convert('RGB').resize((96*9,128*9),0).save('glass-pattern-x9.png'); print(im.getbbox())
