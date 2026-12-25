# the pattern of the Dragon Slayer: the drawn body made small enough to stand whole, a wing cloak, a bow of two horns upright at his side, a burning arrow held to the ground
import sys, math
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/art2']
from PIL import Image, ImageDraw
import finish as f
hx=f.hx
def lerp(a,b,k): return tuple(a[i]+(b[i]-a[i])*k for i in range(len(a)))
def curve(pts,n=60):
    """A smooth line through the points (Catmull-Rom)."""
    q=[pts[0],*pts,pts[-1]]; out=[]
    for i in range(1,len(q)-2):
        p0,p1,p2,p3=q[i-1:i+3]
        for k in range(n):
            t=k/n; out.append(tuple(.5*(2*p1[j]+(p2[j]-p0[j])*t+(2*p0[j]-5*p1[j]+4*p2[j]-p3[j])*t*t+(3*p1[j]-p0[j]-3*p2[j]+p3[j])*t**3) for j in (0,1)))
    return out+[pts[-1]]
def stroke(d,pts,w0,w1,ramp):
    """A tapering limb: dark rim, body, light on its upper left."""
    L=curve(pts); n=len(L)
    for grow,col in ((1.1,ramp[0]),(0,ramp[1])):
        for k,(x,y) in enumerate(L):
            r=(w0+(w1-w0)*k/n)/2+grow
            d.ellipse([x-r,y-r,x+r,y+r],fill=col)
    for k,(x,y) in enumerate(L):
        r=(w0+(w1-w0)*k/n)/2
        if r>1: d.ellipse([x-r*.55-.6,y-r*.55-.3,x-r*.55+.9,y-r*.55+1.1],fill=ramp[2])
def wing(im,wrist,ends,inner,S=4):
    """A membrane hung on long finger bones from a clawed wrist; its hem is scalloped between the bones."""
    W,H=im.size; big=Image.new('RGBA',(W*S,H*S),(0,0,0,0)); d=ImageDraw.Draw(big); s=lambda p:(p[0]*S,p[1]*S)
    lines=[curve([wrist,lerp(wrist,e,.45)[:1]+(lerp(wrist,e,.45)[1],),e] if False else [wrist,(lerp(wrist,e,.42)[0]+bow,lerp(wrist,e,.42)[1]),e]) for e,bow in ends]
    tones=[(78,18,20,255),(104,26,25,255),(66,14,18,255),(92,22,23,255)]
    for k,(a,b) in enumerate(zip(lines,lines[1:])):
        ea,eb=a[-1],b[-1]; mid=((ea[0]+eb[0])/2,(ea[1]+eb[1])/2-9)
        hem=curve([ea,mid,eb])
        d.polygon([s(q) for q in a+hem+b[::-1]],fill=tones[k%4])
        for t in (.3,.55,.78):          # folds
            top=lerp(a[8],b[8],t); bot=hem[int(t*(len(hem)-1))]
            d.line([s(top),s(bot)],fill=tuple(int(c*.72) for c in tones[k%4][:3])+(255,),width=S+2)
    for L,(e,_) in zip(lines,ends):
        for k,(x,y) in enumerate(L):
            r=(3.1-2*k/len(L))/2*S; d.ellipse([x*S-r-S*.7,y*S-r-S*.7,x*S+r+S*.7,y*S+r+S*.7],fill=(34,8,12,255))
        for k,(x,y) in enumerate(L):
            r=(2.6-1.8*k/len(L))/2*S; d.ellipse([x*S-r,y*S-r,x*S+r,y*S+r],fill=(158,52,40,255))
    small=big.resize((W,H),Image.BOX); p=small.load()
    for y in range(H):
        for x in range(W): c=p[x,y]; p[x,y]=(*c[:3],255) if c[3]>127 else (0,0,0,0)
    im.alpha_composite(small)
def body(k,scale,at):
    im=f.named('epic3-archer-dragon',k); m=Image.new('L',im.size,0); d=ImageDraw.Draw(m)
    for poly in BODY[k]: d.polygon(poly,fill=255)
    keep=Image.new('RGBA',im.size,(0,0,0,0)); keep.paste(im,(0,0),m)
    w,h=round(96*scale),round(128*scale); s=keep.resize((w,h),Image.LANCZOS); p=s.load()
    for y in range(h):
        for x in range(w): c=p[x,y]; p[x,y]=(*c[:3],255) if c[3]>120 else (0,0,0,0)
    o=Image.new('RGBA',(96,128),(0,0,0,0)); o.paste(s,at); return o
BODY={1:[[(20,0),(43,0),(40,12),(44,20),(40,28),(36,36),(24,40),(16,39),(17,28),(20,18),(23,12)],[(40,0),(60,0),(60,12),(58,20),(66,18),(72,26),(72,40),(78,50),(80,70),(70,76),(72,84),(66,92),(72,98),(68,108),(68,118),(80,127),(54,127),(54,96),(46,96),(44,112),(44,120),(40,127),(30,127),(32,104),(30,88),(32,80),(24,72),(22,44),(28,38),(38,30)]],
      3:[[(23,30),(26,20),(31,10),(44,10),(44,28),(36,34),(26,36)],[(43,0),(62,0),(63,12),(61,20),(68,14),(75,24),(76,40),(78,50),(80,70),(72,76),(74,84),(70,92),(74,98),(70,108),(70,118),(80,127),(58,127),(56,96),(50,96),(46,112),(44,120),(42,127),(30,127),(32,104),(34,88),(33,80),(26,72),(24,44),(30,34),(42,26)]]}
def flame(p,tip,back,seed=3):
    """A burning arrow head: a white-yellow heart, orange round it, red tongues that blow back along the shaft."""
    import random; r=random.Random(seed); L=math.hypot(back[0]-tip[0],back[1]-tip[1]); u=((back[0]-tip[0])/L,(back[1]-tip[1])/L); n=(-u[1],u[0])
    for y in range(128):
        for x in range(96):
            a=(x-tip[0])*u[0]+(y-tip[1])*u[1]; b=(x-tip[0])*n[0]+(y-tip[1])*n[1]
            if a<-.5 or a>L: continue
            w=min(a*.62+.8,4.6)*(1-max(0,a-L*.45)/(L*.62)); w+=math.sin(a*1.1+seed)*.8 if a>L*.4 else 0
            if abs(b)<=w: p[x,y]=hx('fff3b0' if abs(b)<w*.36 and a<L*.5 else 'ffd23c' if abs(b)<w*.62 and a<L*.7 else 'ff8a1e' if abs(b)<w*.88 else 'd8401a')
def bow(im,x0,top,bottom,grip):
    """A great bow of two dragon horns, upright: the limbs bend away from him, the string of ember light is on the outside."""
    S=6; W,H=im.size; big=Image.new('RGBA',(W*S,H*S),(0,0,0,0)); d=ImageDraw.Draw(big); ramp=[(8,8,12,255),(48,42,46,255),(150,136,126,255)]
    m=(top+bottom)/2; tip=x0+13
    for sgn,end in ((-1,top),(1,bottom)):
        h=abs(end-m); pts=[(x0+1,m),(x0-1.5,m+sgn*h*.28),(x0+.5,m+sgn*h*.58),(x0+5.5,m+sgn*h*.83),(tip,m+sgn*h)]
        stroke(d,[(a*S,b*S) for a,b in pts],6.2*S,1.6*S,ramp)
        L=curve(pts)
        for k in range(12,len(L)-30,17): x,y=L[k]; d.line([((x-2.6)*S,(y+sgn*.5)*S),((x+2.2)*S,(y-sgn*.7)*S)],fill=(22,18,24,255),width=S)
        for k in range(20,len(L)-60,34): x,y=L[k]; d.ellipse([(x-.6)*S,(y-.8)*S,(x+.8)*S,(y+.9)*S],fill=(255,122,30,255))
    small=big.resize((W,H),Image.BOX); p=small.load()
    for y in range(H):
        for x in range(W): c=p[x,y]; p[x,y]=(*[min(255,int(v*255/max(c[3],1))) for v in c[:3]],255) if c[3]>127 else (0,0,0,0)
    im.alpha_composite(small); p=im.load()
    for y in range(top,bottom+1): p[tip,y]=hx('ffd23c' if (y//5)%3 else 'fff3b0'); p[tip+1,y]=hx('e0561c')
    for y in range(round(m)-6,round(m)+7):       # the grip, bound with red leather
        for x in range(x0-2,x0+5): p[x,y]=hx('10080c' if x in (x0-2,x0+4) else '9a2a22' if (x+y)%3 else '5a1418')
def one(k=1,scale=.835,at=(10,12)):
    o=Image.new('RGBA',(96,128),(0,0,0,0))
    wing(o,(18,17),[((7,115),-7),((18,121),-2),((31,118),2),((44,114),10)],None)
    wing(o,(70,20),[((48,112),-6),((61,118),0),((74,121),3),((84,113),8)],None)
    b=body(k,scale,at); p=b.load()
    for y in range(74,98):          # the drawn arrow and the piece of string go
        for x in range(44,64):
            c=p[x,y]
            if c[3] and c[0]>c[2]+50 and c[0]>95 and (x-(47+(y-77)*.75))>=-1.5 and x<61 and y<90: p[x,y]=hx('1a1418')
            elif c[3] and c[0]>120 and x<52 and y>86: p[x,y]=hx('1a1418')
    for y in range(44,62):
        for x in range(63,76):
            c=p[x,y]
            if c[3] and c[0]>120: p[x,y]=hx('241c20')
    for y in range(112,128):
        for x in range(30,80): p[x,y]=(0,0,0,0)
    for y in range(80,94):          # the hot rest of the drawn flame
        for x in range(46,58):
            c=p[x,y]
            if c[3] and c[0]>c[2]+60 and c[0]>110: p[x,y]=hx('1a1418')
    o.alpha_composite(b); d=ImageDraw.Draw(o)
    for poly in ([(35,111),(43,111),(44,116),(43,122),(31,122),(31,119),(34,116)],[(55,111),(65,111),(68,116),(75,119),(75,122),(56,122),(55,117)]):
        d.polygon(poly,fill=hx('5a1418'),outline=hx('10080c'))
    d.line([(32,121),(43,121)],fill=hx('10080c')); d.line([(57,121),(74,121)],fill=hx('10080c')); d.line([(35,114),(42,114)],fill=hx('9a2a22')); d.line([(57,114),(66,116)],fill=hx('9a2a22'))
    # the skull's horns, longer and swept back
    S=6; big=Image.new('RGBA',(96*S,128*S),(0,0,0,0)); g=ImageDraw.Draw(big); ramp=[(8,8,12,255),(44,38,42,255),(128,116,110,255)]
    for pts,w in (([(29,27),(28,19),(31,11),(37,5)],4.6),([(36,27),(39,19),(44,13),(45,4)],4.6)): stroke(g,[(a*S,b*S) for a,b in pts],w*S,1.2*S,ramp)
    small=big.resize((96,128),Image.BOX); q=small.load()
    for y in range(128):
        for x in range(96): c=q[x,y]; q[x,y]=(*[min(255,int(v*255/max(c[3],1))) for v in c[:3]],255) if c[3]>127 and not (x>=46 and y>8) else (0,0,0,0)
    head=o.crop((0,0,96,128)); o.alpha_composite(small)
    h=head.load(); p=o.load()
    for y in range(24,48):          # the skull itself stays in front of the roots of its horns
        for x in range(24,44):
            c=h[x,y]
            if c[3] and c[0]>110 and c[1]>90: p[x,y]=c
    bow(o,77,12,121,None); p=o.load()
    for y in range(60,72):          # his hand closes round the grip
        for x in range(72,81):
            if (x-76)**2/14+(y-66)**2/28<1: p[x,y]=hx('0c0a0e' if (x-76)**2/14+(y-66)**2/28>.62 else '4a4246' if (y%3) else '1c181c')
    for k in range(61): t=k/60; x,y=42-19*t,50+58*t; p[round(x),round(y)]=hx('c8b090'); p[round(x)+1,round(y)]=hx('3a2620')
    for k in range(9):              # its flight feathers, of fire too
        for a in (-2,-1,1,2):
            x,y=43-3*k/9+a,47+9*k/9
            if abs(a)<=1+k/5: p[round(x),round(y)]=hx('ff8a1e' if abs(a)==1 else 'd8401a')
    for y in range(64,76):          # and his other hand holds the arrow
        for x in range(31,42):
            if (x-36)**2/18+(y-70)**2/26<1: p[x,y]=hx('0c0a0e' if (x-36)**2/18+(y-70)**2/26>.62 else '4a4246' if y%3 else '1c181c')
    flame(p,(19,119),(27,97)); return o
if __name__=='__main__':
    im=one(); im.save('dragon-pattern.png'); g=Image.new('RGBA',im.size,(26,33,20,255)); g.alpha_composite(im); g.convert('RGB').resize((96*9,128*9),0).save('view.png'); print(im.getbbox())
