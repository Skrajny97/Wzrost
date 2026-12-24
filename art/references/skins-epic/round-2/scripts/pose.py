# patterns for the archer in the stance of the game's portraits: the accepted falcon mask, eyes and light on the man who stands calm
import sys; sys.path.insert(0,'/tmp/claude-0/s/948221237035/scratchpad/skins/art2')
from PIL import Image
import finish as f
hx=f.hx
def mask_left(p,x,y):
    """The falcon mask for a face turned to the left; (x, y): the left upper corner of the brow."""
    rows=['. 8a6526 b98a3a e8c060 ffe9a0 ffe9a0 e8c060 b98a3a 8a6526 .',
          '8a6526 e8c060 ffe9a0 fff6cf ffe9a0 ffe9a0 ffe9a0 e8c060 b98a3a 6b4a1c',
          'b98a3a ffe9a0 fff6cf ffe9a0 e8c060 ffe9a0 e8c060 e8c060 b98a3a 6b4a1c',
          'e8c060 3a2410 3a2410 e8c060 ffe9a0 3a2410 3a2410 3a2410 b98a3a 6b4a1c',
          'e8c060 ffc928 3a2410 ffe9a0 ffe9a0 3a2410 fffbe0 ffc928 3a2410 6b4a1c',
          'ffe9a0 e8c060 ffe9a0 fff6cf e8c060 b98a3a ffc928 8a4a10 b98a3a 6b4a1c',
          'ffe9a0 fff6cf ffe9a0 e8c060 b98a3a 8a6526 b98a3a b98a3a 8a6526 .',
          'e8c060 ffe9a0 e8c060 6b4a1c 97653f eab087 eab087 cb8e71 . .',
          'b98a3a e8c060 0a0605 8a4a3a 8a4a3a eab087 eab087 cb8e71 . .',
          '0a0605 8a6526 0a0605 eab087 eab087 eab087 cb8e71 . . .']
    for j,line in enumerate(rows):
        for k,c in enumerate(line.split()):
            if c!='.': p[x+k,y+j]=hx(c)
    for j,xx in ((3,-1),(4,-1),(5,-1),(6,-1),(7,-1),(8,-1)): p[x+xx,y+j]=hx('0a0605')
def mask_right(p,x,y):
    """The same mask for a face turned to the right; (x, y): the left upper corner."""
    side=Image.new('RGBA',(14,12),(0,0,0,0)); mask_left(side.load(),2,0); side=side.transpose(Image.FLIP_LEFT_RIGHT); q=side.load()
    for j in range(12):
        for k in range(14):
            if q[k,j][3]: p[x-2+k,y+j]=q[k,j]
def ray(p,pts):
    """Light along a drawn arrow: a white heart, emerald at its edges."""
    for x,y in pts:
        for a,b in ((1,0),(-1,0),(0,1),(0,-1)):
            c=p[x+a,y+b]
            if (x+a,y+b) not in pts: p[x+a,y+b]=hx('6bdaa5') if c[1]>c[0]+20 or not c[3] or sum(c[:3])<60 else c
    for x,y in pts: p[x,y]=hx('effff8')
def arrow(p,a,b,head=True):
    """An arrow of emerald light from a to b."""
    n=max(abs(b[0]-a[0]),abs(b[1]-a[1]))
    pts=[(round(a[0]+(b[0]-a[0])*k/n),round(a[1]+(b[1]-a[1])*k/n)) for k in range(n+1)]
    for x,y in pts:
        for d,c in ((-1,'37a879'),(1,'6bdaa5')): p[x+d,y]=hx(c)
    for x,y in pts: p[x,y]=hx('edfdf5')
    if head:
        x,y=pts[-1]
        for j,w in enumerate((3,3,2,2,1,0)):
            for d in range(-w,w+1): p[x+d,y+j]=hx('edfdf5' if abs(d)<w-1 else '6bdaa5')
def save(im,name):
    im.save(f'{f.S}invwt/art/references/skins/{name}.png'); g=Image.new('RGBA',im.size,(26,33,20,255)); g.alpha_composite(im); return g.convert('RGB').resize((96*7,128*7),0)
if __name__=='__main__':
    one=f.lucznik_cloak(); p=one.load(); mask_left(p,45,18); body=one.copy()
    arrow(p,(70,50),(63,102))
    fist=body.crop((61,65,72,76)); one.alpha_composite(fist,(61,65))
    two=f.lucznik_a(); q=two.load()
    for y in range(0,72):       # without the wheel of feathers
        for x in range(96):
            c=q[x,y]
            if c[3] and ((x<38 and y<61 and not (14<=x<=33 and 40<=y<=60 and c[0]>c[2])) or (x>69 and y<74 and not (c[0]>c[2]+10 and y>62)) or (52<=x<=69 and y<24 and c[1]>c[0]+10)): q[x,y]=(0,0,0,0)
    mask_left(q,41,23)
    W=Image.new('RGB',(96*14+8,128*7),(90,90,90)); W.paste(save(one,'epic-man-archer-stand-1'),(0,0)); W.paste(save(two,'epic-man-archer-stand-2'),(96*7+8,0)); W.save('/tmp/claude-0/s/948221237035/scratchpad/skins/art2/view-pattern.png'); print(W.size)
