# faces.py z out name…: heads of game portraits (or png files) side by side, each cut round its face
import sys,re
from PIL import Image,ImageDraw
G='/tmp/claude-0/s/948221237035/scratchpad/invwt/'
txt=open(G+'src/client/art.js',encoding='utf-8').read(); blk=txt[txt.index('faceCentres: {'):]; blk=blk[:blk.index('},')]
C={a or b:(int(x),int(y)) for a,b,x,y in re.findall(r"(?:'([\w-]+)'|(\b[a-z]\w*))\s*:\s*\[(\d+),\s*(\d+)\]",blk)}
z=int(sys.argv[1]); N=sys.argv[3:]; R=15; per=10; rows=-(-len(N)//per); W=Image.new('RGB',(per*(2*R*z+4),rows*(2*R*z+14)),(70,70,70)); d=ImageDraw.Draw(W)
for i,n in enumerate(N):
    if ':' in n: f,c=n.split(':'); cx,cy=[int(v) for v in c.split(',')]; lab=f.split('/')[-1][:20]
    else: f=G+f'src/client/art/portraits/{n}.png'; cx,cy=C.get(n,(50,24)); lab=n
    im=Image.open(f).convert('RGBA'); b=Image.new('RGBA',im.size,(26,33,20,255)); b.alpha_composite(im); X,Y=(i%per)*(2*R*z+4),(i//per)*(2*R*z+14)
    W.paste(b.convert('RGB').crop((cx-R,cy-R,cx+R,cy+R)).resize((2*R*z,2*R*z),0),(X,Y+12)); d.text((X+2,Y),lab,fill=(255,255,255))
W.save(sys.argv[2]); print(W.size)
