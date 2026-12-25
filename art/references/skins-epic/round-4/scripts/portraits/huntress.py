# huntress.py a|b: „Łowczyni Smoków” by hand on the accepted hunter (smoczy-B2): her face, hair, cuirass and waist; the outfit stays to the pixel
import sys,math,random
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/art4','/tmp/claude-0/s/948221237035/scratchpad/skins/art2','/tmp/claude-0/s/948221237035/scratchpad/skins/art3']
from PIL import Image
import finish as f
from finish import hx, put
from finish3 import inside, tidy
S='/tmp/claude-0/s/948221237035/scratchpad/skins/'; f.O=S+'ocena4/'; CL=(0,0,0,0)
HAIR=['0c0605','1f120e','37221a','563528','7a4c36']; GLOW=['5e2214','a83a18','e8641c','ff9a34','ffd266']
def lin(pts,y):
    """x on a line through (y, x) points."""
    for (y0,x0),(y1,x1) in zip(pts,pts[1:]):
        if y0<=y<=y1: return x0+(x1-x0)*(y-y0)/(y1-y0)
    return pts[0][1] if y<pts[0][0] else pts[-1][1]
def fall(p,out,inn,y0,tips,wave,seed):
    """A fall of hair between two lines: strands of four tones, each with its own end that smoulders."""
    n=len(tips)
    for y in range(y0,max(tips)+1):
        a,b=lin(out,y),lin(inn,y); lo,hi=min(a,b),max(a,b)
        for x in range(math.ceil(lo-.5),math.floor(hi-.5)+1):
            u=(x+.5-lo)/max(1,hi-lo); s=u*n+.45*math.sin(y*wave+seed); i=min(n-1,max(0,int(s))); end=tips[i]
            if y>end: continue
            edge=x+.5-lo<1 or hi-x-.5<1; t=[2,3,1,4,2,3][(i+seed)%6]-(1 if (y+seed)%7==0 else 0)-(2 if edge else 0)
            left=end-y; g=4-left if left<5 else None
            p[x,y]=hx(GLOW[max(0,min(4,g-(1 if edge else 0)))] if g is not None and g>=0 else HAIR[max(0,min(4,t))])
def crown(p,poly,part,cut):
    """The top of the head: strands run from the parting down both sides."""
    for y in range(8,34):
        for x in range(38,64):
            if not inside(poly,x+.5,y+.5) or cut(x,y): continue
            rim=any(not inside(poly,x+a+.5,y+b+.5) for a,b in ((1,0),(-1,0),(0,-1))); dx,dy=x+.5-part[0],y+.5-part[1]; ang=math.degrees(math.atan2(dy,dx)); r=math.hypot(dx,dy)
            t=[1,3,2,4,2,3,1,3][int((ang+200)/17)%8]; t+=1 if 3<r<6.5 and dx<2 else 0; t-=1 if r>9 else 0
            p[x,y]=hx(HAIR[1] if rim else HAIR[max(2 if r>7 else 1,min(4,t))])
L,M,N,O,P='eab087','cb8e71','b27460','97653f','6d4939'; K='1a0806'
FACE={17:(47,f'{N} {M} {M} {M} {N}'),
      18:(46,f'{N} {L} {L} {L} {L} {L} {M}'),
      19:(46,f'{M} {L} {L} {L} {L} {L} {L} {N}'),
      20:(46,f'{M} 7a4630 7a4630 {L} {L} 7a4630 7a4630 {N}'),
      21:(46,f'{L} {M} {L} {L} {L} {M} {L} {N}'),
      22:(46,f'{K} {K} {K} {M} {L} {K} {K} {K}'),
      23:(46,f'fff6cc ff6a08 {O} {L} {M} fff6cc ff6a08 {O}'),
      24:(46,f'f29a55 {M} {L} {L} {N} f29a55 {M} {N}'),
      25:(46,f'{L} {L} {L} {L} {N} {L} {L} {N}'),
      26:(46,f'{M} {L} {M} {O} {M} {L} {M} {O}'),
      27:(46,f'{N} {L} {L} {L} {L} {L} {N} {P}'),
      28:(47,f'{M} a83232 c84a3e a83232 {M} {O}'),
      29:(47,f'{N} {M} d0705c {M} {N} {P}'),
      30:(48,f'{N} {L} {M} {O}'),
      31:(47,f'2c1410 {P} {O} {P} 2c1410')}
def base():
    im=Image.open(S+'ocena4/smoczy-B2-gra.png').convert('RGBA'); p=im.load()
    for y in range(12,32):            # the hunter's head goes
        for x in range(43,60):
            if y<28 or 44<=x<=56:
                if not (x>=58 and y>=27): p[x,y]=CL if y<28 else hx('060201')
    return im,p
T={'k':'060201','d':'170607','r':'2e0a0c','s':'420e11','t':'5a1c18','u':'70241d','v':'8a3024','w':'a8442c','x':'c8603a','g':'352e29','h':'5b5048','b':'c8b091','a':'997f64','o':'e0561c','p':'ff9a34','q':'ffd266','n':'b27460','m':'cb8e71','e':'97653f','f':'6d4939'}
#          x=40
CUIRASS={32:'...kggkfenefkggk......',
         33:'..gkdggkenmnekggdk....',
         34:'..gkrdggfenefggdrkr...',
         35:'..kdrsdggkbkggdsrdk...',
         36:'..drsttsdgakdstttsrd..',
         37:'.dsttuuutdhkttuuuttsd.',
         38:'.rtuvvvuutdkuuvvvuuts.',
         39:'.suvwwvvuskruvwwvvuts.',
         40:'.suwxwvvutdsuwxwvvuts.',
         41:'.suvwwvuutdsuvwwvuuts.',
         42:'.rtuvvuutskrtuvvuuttr.',
         43:'.kstuuuttsosstuuutsrk.',
         44:'.kkrsttsrkpkrsttssrkk.',
         45:'..kkghhgkoqokghhggkk..'}
BUST={36:(43,56),37:(42,57),38:(41,57),39:(41,58),40:(41,58),41:(41,58),42:(41,57),43:(42,57),44:(43,56),45:(44,55)}
def cuirass(p):
    """Dragon scales over the breast, laid like shingles; a tooth of the dragon on a cord, a dark rim below."""
    TONE=['170607','2e0a0c','420e11','5a1c18','70241d','8a3024','a5402a']
    for y in (32,33,34,35):
        row=CUIRASS[y]
        for i,ch in enumerate(row):
            if ch!='.': p[40+i,y]=hx(T[ch])
    for y,(a,b) in BUST.items():
        for x in range(a,b+1):
            if x in (a,b): p[x,y]=hx('060201'); continue
            m=49.5; left=x<m; cx=45.2 if left else 53.4; dx=(x+.5-cx)/4.6; dy=(y+.5-39.6)/5.2; v=1-(dx*dx+dy*dy)                 # light of the form
            j=(y-36)//2; col=(x+(2 if j%2 else 0))%4; low=(y-36)%2
            t=2.1+2.6*v-.9*(dx+dy)*.7-(1.9 if low and col==0 else .7 if low else 0)+(.5 if not low and col in (1,2) else 0)
            if x in (49,50) and y>36: t=min(t,1.2-(0 if y%2 else .8))
            p[x,y]=hx(TONE[max(0,min(6,int(round(t))))])
    for x,c in zip(range(44,56),'k g h g g k k g g h g k'.split()): p[x,45]=hx(T[c])
    for (x,y),c in {(49,35):'c8b091',(49,36):'c8b091',(49,37):'997f64',(50,36):'060201',(48,36):'060201',(49,38):'6c5b53',(49,44):'e0561c',(50,44):'e0561c',(49,45):'ff9a34',(50,45):'ffd266'}.items(): p[x,y]=hx(c)
WAIST={46:(43,57),47:(43,57),48:(44,56),49:(44,56),50:(45,55),51:(45,55),52:(45,55),53:(45,55),54:(45,55),55:(44,56),56:(44,56),57:(43,57)}
def waist(p):
    """The same scales and embers, drawn in towards the middle; the wing shows behind her waist."""
    src={(x,y):p[x,y] for y in range(44,60) for x in range(38,64)}
    for y,(a,b) in WAIST.items():
        for x in range(41,61):
            if a<x<b: q=41+round((x-a)*(59-41)/(b-a)); p[x,y]=src[q,y]
            elif x in (a,b): p[x,y]=hx('060201')
            else: p[x,y]=hx('4a1012' if (x*2+y)%7<2 else '390c0f' if (x+y)%5 else '2e0a0c')
def lock(p,pts,w0,w1,glow=9.0,bright=0,only=None):
    """One lock of hair along a curve, light on its upper side, narrowing to the tip; past `glow` it smoulders."""
    (ax,ay),(bx,by),(cx,cy),(dx,dy)=pts; Q=[]
    for i in range(161):
        t=i/160; m=1-t; Q.append((m**3*ax+3*m*m*t*bx+3*m*t*t*cx+t**3*dx,m**3*ay+3*m*m*t*by+3*m*t*t*cy+t**3*dy,t))
    xs=[q[0] for q in Q]; ys=[q[1] for q in Q]
    for y in range(int(min(ys)-w0),int(max(ys)+w0)+1):
        for x in range(int(min(xs)-w0),int(max(xs)+w0)+1):
            if not (0<x<95 and 0<y<127): continue
            i=min(range(161),key=lambda k:(Q[k][0]-x-.5)**2+(Q[k][1]-y-.5)**2); qx,qy,t=Q[i]; w=(w0+(w1-w0)*t**1.15)/2; d=math.hypot(qx-x-.5,qy-y-.5)
            if d>w: continue
            j=min(159,i); tx,ty=Q[j+1][0]-Q[j][0],Q[j+1][1]-Q[j][1]; side=(tx*(y+.5-qy)-ty*(x+.5-qx)); up=side*(1 if tx>0 else -1)   # below the curve: positive
            v=(d if up>0 else -d)/max(w,.6)
            if t>glow:
                g=(t-glow)/(1-glow); k=int(g*4.99); k=max(0,k-(1 if v>.45 else 0)); p[x,y]=hx(GLOW[k])
            else: p[x,y]=hx(HAIR[max(0,min(4,(3 if v<-.25 else 2 if v<.35 else 1)+bright-(1 if t<.06 else 0)))])
def outline(p,before):
    """The black line round the hair where there is nothing behind it; the glowing ends have none."""
    dark={hx(c) for c in HAIR}
    add=[(x,y) for y in range(1,127) for x in range(1,95) if not p[x,y][3] and any(p[x+a,y+b] in dark for a,b in ((1,0),(-1,0),(0,1),(0,-1)))]
    for q in add: p[q]=hx('060201')
HAIR[:]=['0c0605','1d1412','2f221e','46342c','6a5042']
FACE.update({17:(47,f'{N} {M} {M} {M} {N}'),18:(47,f'{M} {L} {L} {L} {L} {N}'),19:(46,f'{M} {L} {L} {L} {L} {L} {L} {N}'),20:(46,f'5e3626 5e3626 {L} {L} {L} {L} 5e3626 5e3626'),21:(46,f'{M} {L} 5e3626 {L} {M} 5e3626 {L} {N}')})
def top(p,rows):
    """A round top of the head."""
    for y,(a,b) in rows.items():
        for x in range(36,62):
            c=p[x,y]
            if c[3] and not a<=x<=b and '%02x%02x%02x'%c[:3] in HAIR: p[x,y]=CL
        if y==min(rows):
            for x in range(a,b+1): p[x,y]=hx(HAIR[2 if (x-a)%4 else 3])
def lowczyni_a():
    im,p=base(); waist(p); cuirass(p)
    # the hair behind her head, blown over the shoulder; its ends smoulder
    lock(p,[(50,15.6),(44.5,13.2),(41,15),(36.4,18.4)],4.6,1.2,.62)
    lock(p,[(47,18),(41,17.4),(37.6,23),(31.4,21.4)],5.6,1.2,.6)
    lock(p,[(46.6,22),(41,23),(37.4,29),(30.4,27.4)],5.6,1.2,.6)
    lock(p,[(46.6,26),(42,29.6),(39,35),(32.6,35)],5.2,1.2,.62)
    lock(p,[(46.4,28),(43.6,33),(42.4,38),(38.4,41.6)],4,1.2,.66)
    lock(p,[(55,19),(58.8,23),(58.4,29),(56.8,34)],4.6,1.6,9)
    put(p,FACE)
    lock(p,[(51.8,14.8),(55.4,14.6),(57.4,18.6),(55.8,27)],4,2)
    lock(p,[(51.8,14.8),(47.6,13.8),(44.6,17),(44.6,27)],4,2)
    lock(p,[(51.8,15.8),(54,16.6),(54.8,19),(54.8,28)],2.4,1.4,9,1)
    lock(p,[(51.8,15.6),(48,15.8),(45.4,18.4),(45.1,27)],2.4,1.3,9,1)
    top(p,{12:(46,54),13:(44,55),14:(42,57)}); outline(p,None); return im
PLAIT=(['.343.','34321','2121k'],['.343.','12343','k1212'])      # one turn of the braid and the next
def braid(p,xs,y0,n,first=3):
    """A thick braid, turn by turn; the lower turns still have the ember in their seams."""
    y=y0
    for k in range(n):
        for j,row in enumerate(PLAIT[k%2]):
            x=round(lin(xs,y))-2
            for side in (-1,5): p[x+side,y]=hx('060201')
            for i,ch in enumerate(row): p[x+i,y]=hx('060201') if ch in '.k' else hx(HAIR[int(ch)])
            if j==2 and k>=first:
                g=min(3,k-first); p[x+(2 if k%2 else 1),y]=hx(['a83a18','c84a18','e8641c','ff9a34'][g]); p[x+(3 if k%2 else 2),y]=hx(['5e2214','a83a18','c84a18','e8641c'][g])
            y+=1
    return round(lin(xs,y)),y
def fire(p,poly,seed):
    """The horn of the bow burns from within: a pale heart, orange round it, a red edge, the rings of the horn still to be seen."""
    M={(x,y) for y in range(10,110) for x in range(3,66) if p[x,y][3] and inside(poly,x+.5,y+.5) and max(p[x,y][:3])-min(p[x,y][:3])<34 and max(p[x,y][:3])<130}
    near=lambda q:sum((q[0]+a,q[1]+b) in M for a in (-1,0,1) for b in (-1,0,1) if a or b)
    for _ in range(2): M|={(x,y) for y in range(10,110) for x in range(3,66) if (x,y) not in M and p[x,y][3] and near((x,y))>=5}
    D={q:1 for q in M if any((q[0]+a,q[1]+b) not in M for a,b in ((1,0),(-1,0),(0,1),(0,-1)))}; k=1
    while len(D)<len(M):
        k+=1; new={q for q in M if q not in D and any(D.get((q[0]+a,q[1]+b))==k-1 for a,b in ((1,0),(-1,0),(0,1),(0,-1)))}
        if not new: break
        D.update({q:k for q in new})
    for (x,y),d in D.items():
        ring=(x*.55+y+seed)%6<1.1; t=min(4,d)-(1 if ring and d>1 else 0); low=(x+1,y) not in M or (x,y+1) not in M
        p[x,y]=hx({0:'b8321a',1:'b8321a' if low else 'e8541a',2:'ff8a1e',3:'ffc038',4:'fff0a0'}[t])
    return M
def lowczyni_b():
    im,p=base(); waist(p); cuirass(p)
    M=fire(p,[(5,11),(12,11),(13.4,26),(14.4,40),(19,51),(29.4,59),(29,66.6),(20,66.6),(11,57),(7,44),(6,28)],1)
    M|=fire(p,[(29.5,72.5),(36,73),(38.6,88),(36,91),(31,84)],2); M|=fire(p,[(48,95),(53,96),(61,102),(61,107),(54,105),(48,100)],3)
    for q,c in {(27,64):'a8502a',(28,63):'c8703a',(29,62):'a8502a',(27,67):'8a4024',(28,69):'8a4024',(30,72):'a8502a',(31,72):'c8703a'}.items():
        if p[q][3]: p[q]=hx(c)
    poly=[(43.9,20),(44.8,16.4),(46.4,14),(48,12.9),(53,12.9),(55,14.2),(56.4,17),(56.8,21),(56.4,26),(55.4,30),(54.2,30),(54.2,21),(52.6,18),(48,18),(46.1,21),(45.6,31),(43.8,31),(43.6,25)]
    crown(p,poly,(52.4,14.4),lambda x,y:False)
    put(p,FACE)
    lock(p,[(53,16.4),(50,14.8),(46.6,15.8),(45.4,21.6)],2.8,1.4,9,1)
    lock(p,[(53,16.4),(54.6,17),(55.2,19.6),(55,25)],2,1.3,9,1)
    x,y=braid(p,[(28,44.4),(34,43.4),(40,44),(48,42.6)],28,7)
    put(p,{y:(x-2,'060201 c8a060 ffe08a c8a060 060201'),y+1:(x-2,'060201 8a6a34 c8a060 8a6a34 060201'),y+2:(x-2,'b8321a ff8a1e ffd23c ff8a1e b8321a'),y+3:(x-2,'e8541a ffc038 fff0a0 ffc038 e8541a'),
           y+4:(x-2,'b8321a ff8a1e fff0a0 ffc038 e8541a'),y+5:(x-1,'e8541a ffc038 ff8a1e'),y+6:(x-1,'b8321a ff8a1e'),y+7:(x,'b8321a')})
    outline(p,None); return im
def make(n):
    im=globals()[n](); print('crumbs',tidy(im,3)); return im
if __name__=='__main__':
    for n in sys.argv[1:]:
        im=make(n); im.save(f'h-{n}.png')
        if n.endswith('_a') or n.endswith('_b'): print(f.give(n.replace('_','-')[:-1]+n[-1].upper(),im),im.getbbox())
