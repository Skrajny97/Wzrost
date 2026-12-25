# save7.py <name> <file>: a finished portrait into ocena6 at the game's size and six times larger, with its checks
import sys
from PIL import Image
S='/tmp/claude-0/s/948221237035/scratchpad/skins/'
def save(n,f):
    im=Image.open(f).convert('RGBA'); p=im.load(); b=im.getbbox(); half=sum(im.getchannel('A').histogram()[1:255])
    assert im.size==(96,128) and b[0]>=1 and b[1]>=1 and b[2]<=95 and b[3]<=127 and not half,(im.size,b,half)
    left={(x,y) for y in range(128) for x in range(96) if p[x,y][3]}; sizes=[]
    while left:
        st=[left.pop()]; k=1
        while st:
            x,y=st.pop()
            for i in (-1,0,1):
                for j in (-1,0,1):
                    v=(x+i,y+j)
                    if v in left: left.remove(v); st.append(v); k+=1
        sizes.append(k)
    im.save(S+f'ocena6/{n}-gra.png'); g=Image.new('RGBA',im.size,(26,33,20,255)); g.alpha_composite(im); six=g.convert('RGB').resize((576,768),0); six.save(S+f'ocena6/{n}-x6.png',optimize=True)
    q=six.load(); assert all(q[x*6+i,y*6+j]==q[x*6,y*6] for y in range(128) for x in range(96) for i,j in ((0,0),(5,5),(3,2)))
    print(n,'box',b,'parts',sorted(sizes,reverse=True)[:4],'colours',len({p[x,y] for y in range(128) for x in range(96) if p[x,y][3]}))
def diff(a,b):
    p,q=(Image.open(f).convert('RGBA').load() for f in (a,b)); D=[(x,y) for y in range(128) for x in range(96) if (p[x,y] if p[x,y][3] else 0)!=(q[x,y] if q[x,y][3] else 0)]
    return len(D),(min(x for x,_ in D),min(y for _,y in D),max(x for x,_ in D),max(y for _,y in D)) if D else None
if __name__=='__main__': save(sys.argv[1],sys.argv[2])
