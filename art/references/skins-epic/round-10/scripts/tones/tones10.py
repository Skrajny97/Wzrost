# tones10.py <look>=<final name>,<rider> …: the tones of a look with one accepted rider: portrait, walk, rider (the settings, the game's own tools, the check)
import glob,json,os,re,shutil,subprocess,sys
from PIL import Image
import tones9 as t
from tones9 import A,FULL,HX,LOOK,drops,lum
F='/tmp/claude-0/s/948221237035/scratchpad/skins/ruch/final/'
def settings(n):
    m=LOOK[n]; src=open('masks_tones.py').read(); M={k:m[k] for k in ('box','s','k','l','no','colours','apart') if k in m}
    for i in (n,n+'-2'): src=re.sub(rf"^LOOK\['{i}'\]=.*\n",'',src,flags=re.M)
    open('masks_tones.py','w').write(src.replace("for n,m in LOOK.items():",f"LOOK[{n!r}]={M!r}\nfor n,m in LOOK.items():",1))
    for f,key in (('tools/walk-tones.json','walk'),('tools/rider-tones.json','rider')):
        d=json.load(open(f)); d.pop(n+'-2',None); d[n]={'only':m[key],'drop':drops(A+('walkers/' if key=='walk' else 'riders/')+n+'.png'),'rims_below':.6,'span':[-.2,.6]}; json.dump(d,open(f,'w'),indent=1)
def check(n):
    T=['pale','light','tan','brown','dark','golden','yellow','grey']
    for d in ('portraits','walkers','riders'):
        D=Image.open(f'{A}{d}/{n}.png').convert('RGBA'); p=D.load(); U=set(); a=0
        for x_ in T:
            g=Image.open(f'{A}{d}/{n}-{x_}.png').convert('RGBA').load()
            for y in range(D.height):
                for x in range(D.width):
                    if p[x,y]!=g[x,y]: U.add((x,y)); a+=p[x,y][3]!=g[x,y][3]
        skin=LOOK[n]['colours']|FULL if d=='portraits' else FULL; c={}
        for v in U: c[HX(p[v])]=c.get(HX(p[v]),0)+1
        left=[(x,y,HX(p[x,y])) for y in range(D.height) for x in range(D.width) if p[x,y][3] and HX(p[x,y]) in skin and (x,y) not in U]
        print(f'{d:9} {n} changed {len(U)} alpha {a} colours that are not skin',{h:k for h,k in c.items() if h not in skin and lum(tuple(int(h[j:j+2],16) for j in (0,2,4)))>25},'skin colours left',len(left),left[:6])
        if d=='walkers': print('   per frame',[sum(1 for x,y in U if x//128==k) for k in range(8)])
if __name__=='__main__':
    L=[]
    for arg in sys.argv[1:]:
        n,r=arg.split('='); f,k=r.split(','); L.append(n); shutil.copy(F+f+'-walk.png',A+f'walkers/{n}.png'); shutil.copy(F+f'{f}-rider-{k}.png',A+f'riders/{n}.png')
        for d in ('portraits','riders'):
            for x in glob.glob(f'{A}{d}/{n}-2*.png'): os.remove(x)
        settings(n)
    r=subprocess.run(['python3','masks_tones.py'],capture_output=True,text=True); print(r.stdout[-300:],r.stderr[-600:]); ids=','.join(L)
    for tool in ('portrait','walk','rider'):
        r=subprocess.run(['python3',f'tools/{tool}-tones.py','--ids',ids],capture_output=True,text=True); print(tool,r.stdout[-300:],r.stderr[-700:])
    for n in L: check(n)
