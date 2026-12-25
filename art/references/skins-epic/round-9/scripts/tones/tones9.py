# tones9.py <look> …: the settings of the game's tone tools for the looks of round nine, then the tools themselves (portrait, walk, rider 1, and rider 2 under <look>-2), and a check that only skin changes
import json,subprocess,sys
from PIL import Image
import re
A='src/client/art/'; HX=lambda c:'%02x%02x%02x'%c[:3]; lum=lambda c:.3*c[0]+.59*c[1]+.11*c[2]
FULL={'eab087','cb8e71','b27460','97653f','6d4939','c08a69','a5704f','7a5038','543627','5a3a28'}
R=lambda x0,x1,y:{(x,y) for x in range(x0,x1+1)}
LOOK={
 'skin-bird-of-vyraj-male':dict(box=[(45,28,54,32),(14,57,24,64),(54,59,61,65)],colours={'e4ab85','eab087','c3916e','cb8e71','976a4e','b27460','97653f','6f482f'},s=set(),k=set(),l=set(),no=set(),walk=[[58,28,82,42],[36,62,94,84]],rider=[[44,33,53,39],[53,53,62,61]]),
 'skin-living-glass-male':dict(box=[(48,32,56,36),(19,49,26,56),(54,61,58,67),(57,60,62,68)],colours={'eab087','d7926c','ca8462','c17353','aa6344','8d4f39','cb8e71','b27460','97653f','6d4939','5a3a28'},s={(47,38),(48,38),(49,38),(52,39),(53,39)},k=set(),l=set(),no=set(),apart=44,walk=[[64,28,80,40],[36,62,94,86]],rider=[[44,33,54,40],[54,47,63,59]]),
}
def drops(f):
    im=Image.open(f).convert('RGBA'); return sorted({HX(c) for _,c in im.getcolors(100000) if c[3] and lum(c)>25 and HX(c) not in FULL})
def settings(n):
    m=LOOK[n]; src=open('masks_tones.py').read(); M={k:m[k] for k in ('box','s','k','l','no','colours','apart') if k in m}
    for i in (n,n+'-2'):
        line=f"LOOK[{i!r}]={M!r}\n"
        src=re.sub(rf"^LOOK\['{i}'\]=.*\n",'',src,flags=re.M).replace("for n,m in LOOK.items():",line+"for n,m in LOOK.items():",1)
    open('masks_tones.py','w').write(src)
    for f,ids,key in (('tools/walk-tones.json',[n],'walk'),('tools/rider-tones.json',[n,n+'-2'],'rider')):
        d=json.load(open(f))
        for i in ids: d[i]={'only':m[key],'drop':drops(A+('walkers/' if key=='walk' else 'riders/')+i+'.png'),'rims_below':.6,'span':[-.2,.6]}
        json.dump(d,open(f,'w'),indent=1)
def check(n):
    T=['pale','light','tan','brown','dark','golden','yellow','grey']
    for d,i in (('portraits',n),('walkers',n),('riders',n),('riders',n+'-2')):
        D=Image.open(f'{A}{d}/{i}.png').convert('RGBA'); p=D.load(); U=set(); a=0
        for t in T:
            g=Image.open(f'{A}{d}/{i}-{t}.png').convert('RGBA').load()
            for y in range(D.height):
                for x in range(D.width):
                    if p[x,y]!=g[x,y]: U.add((x,y)); a+=p[x,y][3]!=g[x,y][3]
        c={}; 
        for v in U: c[HX(p[v])]=c.get(HX(p[v]),0)+1
        skin=LOOK[n]['colours']|FULL if d=='portraits' else FULL
        left=[(x,y,HX(p[x,y])) for y in range(D.height) for x in range(D.width) if p[x,y][3] and HX(p[x,y]) in skin and (x,y) not in U]
        odd={h:k for h,k in c.items() if h not in skin and lum(tuple(int(h[j:j+2],16) for j in (0,2,4)))>25}
        print(f'{d:9} {i:28} changed {len(U):4} alpha {a} colours that are not skin {odd} skin colours left {len(left)} {left[:8]}')
if __name__=='__main__':
    for n in sys.argv[1:]: settings(n)
    r=subprocess.run(['python3','masks_tones.py'],capture_output=True,text=True); print(r.stdout[-400:],r.stderr[-600:])
    ids=','.join(i for n in sys.argv[1:] for i in (n,n+'-2'))
    for tool,i in (('portrait',ids),('walk',','.join(sys.argv[1:])),('rider',ids)):
        r=subprocess.run(['python3',f'tools/{tool}-tones.py','--ids',i],capture_output=True,text=True); print(r.stdout[-500:],r.stderr[-700:])
    for n in sys.argv[1:]: check(n)
