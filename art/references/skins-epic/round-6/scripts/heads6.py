# heads6.py: PixelLab's heads as chosen; the face itself is not touched: only loose pixels outside it go, and the women's hair and antennae get the figure's dark outline
import glob,sys
from PIL import Image
S='/tmp/claude-0/s/948221237035/scratchpad/skins/'; I='/tmp/claude-0/s/948221237035/scratchpad/invwt/art/inputs/skins/'; N4=((1,0),(-1,0),(0,1),(0,-1)); CL=(0,0,0,0); lum=lambda c:.3*c[0]+.59*c[1]+.11*c[2]
PICK={'smoczy-C':('epic6-hunter-head-a','2116165944','epic-hunter',[]),'smoczy-D':('epic6-hunter-head-b','1718892852','epic-hunter',[(42,25)]),
      'cma-kobieta-C':('epic6-moth-woman-head-a','1876617074','epic-moth-woman-a',[(40,16)]),'cma-kobieta-D':('epic6-moth-woman-head-b','347942227','epic-moth-woman-b',[(43,13)])}
def make(n):
    order,seed,base,gone=PICK[n]; im=Image.open(glob.glob(f'drafts/{order}-2026*-{seed}-0.png')[0]).convert('RGBA'); p=im.load(); m=Image.open(I+base+'-head-mask.png').convert('L').load()
    for q in gone:
        near=[p[q[0]+a,q[1]+b] for a,b in N4 if p[q[0]+a,q[1]+b][3]]; p[q]=CL if len(near)<2 else sorted(near,key=lum)[0]
    if n.startswith('cma'):
        add=[(x,y) for y in range(1,44) for x in range(1,95) if m[x,y] and not p[x,y][3] and any(p[x+a,y+b][3] and lum(p[x+a,y+b])>46 for a,b in N4)]
        for q in add: p[q]=(26,15,12,255) if q[1]>=12 else (58,38,24,255)
    return im
if __name__=='__main__':
    for n in PICK:
        im=make(n); b=im.getbbox(); assert b[0]>=1 and b[1]>=1 and b[2]<=95 and b[3]<=127 and not sum(im.getchannel('A').histogram()[1:255]),(n,b)
        im.save(S+f'ocena5/{n}-gra.png'); g=Image.new('RGBA',im.size,(26,33,20,255)); g.alpha_composite(im); g.convert('RGB').resize((576,768),0).save(S+f'ocena5/{n}-x6.png',optimize=True); print(n,b)
