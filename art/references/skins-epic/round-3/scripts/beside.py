# beside.py <name …> [| other files]: finished portraits ×6 with their faces ×14, and other portraits at ×3 below
import sys
from PIL import Image
S='/tmp/claude-0/s/948221237035/scratchpad/'; P=S+'invwt/src/client/art/portraits/'
a=sys.argv[1:]; k=a.index('|') if '|' in a else len(a); L,M=a[:k],a[k+1:]
def g(p,z):
    i=Image.open(p).convert('RGBA'); b=Image.new('RGBA',i.size,(26,33,20,255)); b.alpha_composite(i); return b.convert('RGB').resize((i.width*z,i.height*z),0)
W=Image.new('RGB',(max(len(L)*(576+6),len(M)*(294)),768+(388 if M else 0)+134),(90,90,90))
for j,n in enumerate(L): p=S+f'skins/ocena3/{n}-gra.png'; W.paste(g(p,6),(j*582,0)); W.paste(g(p,1),(j*582+10,772))
for j,n in enumerate(M): W.paste(g(n if n.endswith('.png') else P+n+'.png',3),(j*294,768+134))
W.save(S+'skins/art3/view.png'); print(W.size)
