# cuirass.py: the glass woman's breastplate after her accepted portrait 3526-B: flat panes of glass between dark lead lines, a collar, a bronze edge along the arm hole and at the belt.
# One drawing for the whole walk, moved with the body and hidden by the near shoulder and arm; a smaller one for the saddle.
import sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/even']
from PIL import Image
from bodies import rgb,HX,lum,sat,poly,N4,N8,CL
PAL=dict(k='080000',K='2d0602',l='4c0e0a',L='5b210c',M='733b15',R='812019',r='b0382b',s='db513b',O='e46b35',o='e1853b',a='f1a04b',A='f8be56',y='fdd46b',Y='ffea91',w='fcf4c2',W='fdefdf',b='7c6251',B='a67b60')
X0,Y0=59,42
WALK='''
. . . . . . . k k B B B B k . . . .
. . . . . . . k b a y Y y b k . . .
. . . . . . . k L L L L L L k . . .
. . . . . . . k a A y Y L y k . . .
. . . . . . k L A y Y w L Y A k . .
. . . . . . k a A Y w Y L w y a k .
. . . . . k L A y w W Y L Y Y A k .
. . . . k B L L A Y Y y L Y W y L k
. . . k B l O o L A Y y L Y y L o k
. . . k b r O o a L A y L A L o O k
. . k B l r O L L L L L L L L L O k
. . k b R r s l a A y Y Y y A a o k
. . k l r s O l A y Y W l Y y a o k
. . k R r s l o A Y w l A l A o k .
. . k r s s l a y Y l a A A l o k .
. . k l l l l a A l A y l A a l k .
. . k R r O l o l a y A l y a o k .
. . k r s O l l o A y a l A a o k .
. . . k r O l o a A A a l A a O k .
. . . k r O l o a y A o l a o k . .
. . . k R s l O o A a o l a o k . .
. . . k R s l O o a o O l o O k . .
. . . k b b b B B B B y B B b k . .
'''
RIDE='''
. . . B B B k . .
. . k y Y y b k .
. . k L L L L k .
. k a y Y L y k .
. k A Y w L Y a k
k B A W Y L w A k
k b L y Y L y a k
k r O L L L L L k
k r s O l y Y a k
k s O l A Y y o k
k s O l Y y l o k
k l l A y l a O k
. k o l l a o k .
'''
def rows(t): return [r.split() for r in t.strip('\n').split('\n')]
def cells(t,x0,y0): return {(x0+i,y0+j):ch for j,r in enumerate(rows(t)) for i,ch in enumerate(r) if ch!='.'}
# what stays in front of it: up to this column the near shoulder plate and the upper arm (by row, from the row of the collar down); in the fifth picture the arm also has a far side, left of which her flank shows
KEEP={0:{},1:{},
 2:{40:67,41:67,42:67,43:67,44:66,45:66,46:65,47:65,48:63,49:62,**{y:61 for y in range(50,70)}},
 3:{40:71,41:69,42:69,43:69,44:69,45:69,46:69,47:68,48:68,49:68,50:68,51:68,52:68,53:68,54:68,55:68,56:68,57:68,58:69,59:69,60:70,61:71,62:72,**{y:99 for y in range(63,70)}},
 4:{42:71,43:71,44:71,45:71,46:72,47:72,48:72,49:72,50:72,51:73,52:73,53:73,54:74,**{y:99 for y in range(55,70)}}}
FLANK={4:{50:61,51:63,52:63,53:64,54:64,55:65,56:66,57:66,58:67,59:68,60:68,61:69,62:69,63:69,64:73}}
RISES=(0,-1,-2,-1,0)
OLD=[(60.6,41),(66,41),(78,41),(80,46),(80,56),(75.4,57),(75.4,65),(60,65),(60,54)]      # where the first drawing's chest lay (picture 1)
def belt_free(k,x,y):
    """Where the belt is not behind the near arm."""
    if k==1: return x>=57
    if k==2: return x>{62:62,63:62,64:63,65:63,66:64,67:65}.get(y,99)
    if k==3: return x<{63:62,64:63,65:65,66:67,67:68,68:69}.get(y,0)
    return True
def wear(U,k,base=None):
    """The breastplate on one of the five upper bodies: the old chest goes, the drawing comes, plate and arm stay in front. Gives back the cells that show."""
    p=U.load(); dy=RISES[k]; C={(x,y+dy):ch for (x,y),ch in cells(WALK,X0,Y0).items()}; keep,flank=KEEP[k],FLANK.get(k,{}); front=lambda x,y: x<=keep.get(y,0) and x>flank.get(y,-1)
    edge={}; back={}
    for (x,y),ch in C.items(): edge[y]=max(edge.get(y,0),x); back[y]=min(back.get(y,99),x)
    for x,y in poly([(a,b+dy) for a,b in OLD]):
        c=p[x,y]
        if (x,y) in C or front(x,y) or not c[3] or y not in edge: continue
        if x>edge[y] and (c[0]>c[2]+40 and c[1]>=44 or lum(c)<24 and y>=47+dy): p[x,y]=CL     # the old chest in front of the new edge; the far shoulder stays
        elif x<back[y] and y>=53+dy and c[0]>c[2]+40 and (c[1]>=44 or c[0]>90): p[x,y]=rgb('38111e')       # and behind it: the dark bodice
    if k==4:                                        # the back of the bodice was a red strip in this one picture only; the elbow ends above the edge
        for x,y in poly([(58,50),(62,50),(62,58),(64,59),(58,59)]):
            if p[x,y][3] and (x,y) not in C and p[x,y][0]>110: p[x,y]=rgb('4c1223')
        for x in (59,60): p[x,58]=rgb('38111e')
        for v,h in {(70,63):'2d0602',(71,63):'481313'}.items(): p[v]=rgb(h)
    if k:                                           # the belt of the first picture under the edge of the plate in all of them: it lay a pixel higher or further forward in the others
        q=base.load()
        for y in range(64,70):
            for x in range(55,62 if y==64 else 75):
                if q[x,y][3] and not (y>64 and k==4 and x>73 and y<66) and belt_free(k,x,y+dy): p[x,y+dy]=q[x,y]
    seen={}
    for v,ch in C.items():
        if not front(*v): p[v]=rgb(PAL[ch]); seen[v]=ch
    return seen
def ride(im,n):
    """The small breastplate on rider 1 or 2 (96 x 104; rider 2 sits one pixel further), its lower edge behind the forearm, above the belt."""
    p=im.load(); dx=n-1; C=cells(RIDE,41+dx,40); edge={}
    for (x,y),ch in C.items(): edge[y]=max(edge.get(y,0),x)
    for y,e in edge.items():
        for x in range(e+1,53):
            if p[x,y][3] and y<52 and x<51+dx: p[x,y]=CL                 # the old chest in front of the new edge
    for v,ch in C.items(): p[v]=rgb(PAL[ch])
    for i,ch in enumerate('b B B B b'.split()): p[43+dx+i,57]=rgb(PAL[ch])
    return {v for v,ch in C.items() if ch in 'RrsOoaAyYwW' and v[1]>=43}
if __name__=='__main__':
    # the drawing alone and on the first picture
    z=16; C=cells(WALK,X0,Y0); W=Image.new('RGB',(24*z*2,28*z),(58,66,50)); g=Image.open('g-glassw-1.png').convert('RGBA'); p=g.load()
    a=Image.new('RGBA',(128,128),(58,66,50,255)); q=a.load()
    for v,ch in C.items(): q[v]=rgb(PAL[ch]); p[v]=rgb(PAL[ch])
    b=Image.new('RGBA',(128,128),(58,66,50,255)); b.alpha_composite(g)
    for i,im in enumerate((a,b)): W.paste(im.convert('RGB').crop((55,39,79,67)).resize((24*z,28*z),0),(i*24*z,0))
    W.save('v1.png'); print(W.size)
    S=Image.new('RGB',(4*300,480),(26,33,20))
    for i,im in enumerate((Image.open('g-glassw-1.png').convert('RGBA'),g)):
        t=Image.new('RGBA',(128,128),(26,33,20,255)); t.alpha_composite(im); S.paste(t.convert('RGB').crop((20,2,95,122)).resize((300,480),0),(i*300,0))
    S.save('v2.png')
