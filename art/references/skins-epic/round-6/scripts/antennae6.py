# antennae6.py: thin moth antennae in the beige and the dark outline of the accepted man (3478-B), growing out of the diadem; nothing else changes
import sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/art6','/tmp/claude-0/s/948221237035/scratchpad/skins/art2']
from PIL import Image
from finish import hx, put
import heads6
CL=(0,0,0,0)
HAIR={'cma-kobieta-C':{12:(44,'. . 000105 05020a 050115 020109 05020a 05020a 05020a'),13:(44,'05020a 020109 231932 231932 1b1331 231932 231932 2d2343 1b1331 020109'),14:(42,'. 05020a 1b1331 1f1542 1b1331 05020a 2d2343 2d2343 231932 322652 231932 231932 1b1331 0a0614'),
        15:(41,'. 05020a 191228 322652 2d2343 020109 2d2343 1b1239 1b1239 2d2343 322652'),16:(40,'. 05020a 1b1331 2d2343 191228 0a0614 05020a 05020a 1b1331 2d2343 322652'),17:(40,'020109 1b1331 231932 191228 191228'),},
      'cma-kobieta-D':{12:(43,'1a0f0c 1a0f0c 1a0f0c 7c6251 7c6251 7c6251 6e503d 7c6251 7c6251 6e503d 1a0f0c'),13:(42,'1a0f0c 7c6251 7c6251 aa9066 e9d8ad baa276 cdb483 f1dea8 aa9066 cdb483'),14:(41,'1a0f0c 7c6251 7c6251'),15:(40,'1a0f0c 7c6251 aa9066'),16:(40,'1a0f0c 7c6251 cdb483')}}
LEFT=[(43,17),(43,16),(42,15),(42,14),(41,13),(41,12),(40,11),(40,10),(39,9),(38,8),(37,7),(36,6),(35,6),(34,5)]
RIGHT=[(49,17),(49,16),(49,15),(50,14),(50,13),(51,12),(51,11),(52,10),(53,9),(54,8),(55,8),(56,7),(57,7),(58,6),(59,6),(60,5)]
def tone(i,n): return 'baa276' if i<2 else 'd4ba94' if i<6 else 'e9d8ad' if i<8 else 'd4ba94' if i<n-5 else 'baa276' if i<n-3 else ['ab9875','826b54','6a553e'][i-n+3]
def make(n):
    im=heads6.make(n); p=im.load()
    for y in range(4,12):             # all that stands above the hair goes
        for x in range(33,64):
            if y<11 or n.endswith('C') or x>=50 or x<43: p[x,y]=CL
    for y in range(12,17):
        for x in range(36,44):
            if n.endswith('C') and x<=42 or x<=42: p[x,y]=CL
        for x in range(53,58):
            if y==12: p[x,y]=CL
    if n.endswith('D'):
        for x in range(46,51): p[x,11]=hx('1a0f0c')
    put(p,{y:v for y,v in HAIR[n].items()})
    for y,(x0,row) in HAIR[n].items():
        for i,c in enumerate(row.split()):
            if c=='.' and y<16: p[x0+i,y]=CL
    if n.endswith('C'):
        for x in range(46,54):
            if not p[x,11][3] and p[x,12][3] and max(p[x,12][:3])>16: p[x,11]=hx('05020a')
    A=set(LEFT)|set(RIGHT)
    for x,y in A:
        for a,b in ((1,0),(-1,0),(0,1),(0,-1)):
            q=(x+a,y+b)
            if q in A or q[1]>=17: continue
            if not p[q][3] or q[1]<11: p[q]=hx('3f2e1b' if q[1]<12 else '1d0f07')
            elif abs(a)==1 and n.endswith('D'): p[q]=hx('4a3624')
            elif abs(a)==1: p[q]=hx('0d0818')
    for L in (LEFT,RIGHT):
        for i,q in enumerate(L): p[q]=hx(tone(i,len(L)))
    return im
if __name__=='__main__':
    S=heads6.S
    for n in ('cma-kobieta-C','cma-kobieta-D'):
        im=make(n); b=im.getbbox(); assert b[0]>=1 and b[1]>=1 and b[2]<=95 and b[3]<=127 and not sum(im.getchannel('A').histogram()[1:255])
        old=heads6.make(n).load(); q=im.load(); D=[(x,y) for y in range(128) for x in range(96) if old[x,y]!=q[x,y] and (old[x,y][3] or q[x,y][3])]; print(n,b,'changed',len(D),(min(x for x,_ in D),min(y for _,y in D),max(x for x,_ in D),max(y for _,y in D)))
        im.save(S+f'ocena5/{n}-gra.png'); g=Image.new('RGBA',im.size,(26,33,20,255)); g.alpha_composite(im); g.convert('RGB').resize((576,768),0).save(S+f'ocena5/{n}-x6.png',optimize=True)
