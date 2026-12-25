# women.py: the start frames of the two women taken apart: the body for PixelLab (no cloak, no long hair), the hair that hangs down the back as one drawing, the locks before the ear, the head
import sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/even']
from PIL import Image
from bodies import rgb,HX,lum,sat,poly,N4,N8,CL,parts,seal
RED={'491c0c','5c2717','61220e','701f0d','7c2d15','8b3a20','9c3f21','a5492a','ca683f','d96f43','ee9366'}; RIM={'0d0202','130201','150906','1f0603','070504'}
def bird():
    im=Image.open('bw-raw.png').convert('RGBA'); p=im.load(); lips={(x,y) for y in (35,36) for x in range(71,75)}
    red={(x,y) for y in range(128) for x in range(128) if p[x,y][3] and HX(p[x,y]) in RED and (x,y) not in lips}
    lock={v for v in red if v in poly([(62.6,30),(66,30),(70,36),(71,44),(70.6,56),(65.4,56),(66,46),(63.6,38)])}; far={v for v in red if v in poly([(72.6,36),(79,36),(79,49),(74,49)])}
    cap={v for v in red-lock-far if v[1]<=36 and v[0]>=54 or v in poly([(54,30),(66,30),(66,38),(58,38),(54,36)])}; back=red-lock-far-cap
    rim=lambda S:{(x+a,y+b) for x,y in S for a,b in N8 if p[x+a,y+b][3] and HX(p[x+a,y+b]) in RIM}-S
    return im,dict(lock=lock,far=far,cap=cap,back=back,lockrim=rim(lock),farrim=rim(far),backrim=rim(back))
def bird_body():
    im,L=bird(); p=im.load()
    for v in L['back']|{q for q in L['backrim'] if q[0]<62}: p[v]=CL
    # under the lock before the ear: neck, collar, the shade beside the shoulder and the edge of the breastplate
    for x,y in sorted(L['lock']|L['lockrim']):
        if y<33: continue
        p[x,y]=rgb('5c2717' if y<37 and x<68 else '491c0c' if y<38 else '0f1a10' if x<=65 else ('bb8765' if x<69 else 'ae8674') if y<42 else 'c2ad7f' if y==43 and x>66 else '144231' if y<46 else '0a2f33' if x<=66 else '1b4f41' if y<49 else '1b654b' if y<53 else '092627')
    for x,y in L['far']|L['farrim']: p[x,y]=CL if x>=74 and y<48 or x>=73 and y<44 else rgb('0a2f33')
    for x in range(60,64):
        for y in range(56,66):
            if HX(p[x,y]) in RED|RIM: p[x,y]=rgb('0a2f33')
    for g in parts(p)[1:]:
        for v in g: p[v]=CL
    return seal(im)
INK={'0a0e1b','141115','161723','1e2843','364464','3f547e','516f9e','6586b3','05050b','010106','1b2456'}
FALL=[(53,22),(64.6,22),(64.6,28),(63.4,36),(58,36.4),(55,40),(54,44),(53.6,50),(53.4,57),(52.4,58),(52,63.6),(54,64),(54.6,69.6),(44,69.6),(42,44),(50,34)]
def glass():
    im=Image.open('gw-gown.png').convert('RGBA'); p=im.load(); R=poly(FALL)
    hair={v for v in R if p[v][3] and HX(p[v]) in INK}; cap={v for v in hair if v[1]<=35 and v[0]>=54}; return im,dict(cap=cap,back=hair-cap)
def glass_body():
    im,L=glass(); p=im.load()
    for v in L['back']: p[v]=CL
    for x,y in poly([(44,36),(56,36),(53.6,46),(52.4,70),(44,70)]):         # the hair's own dark line
        if p[x,y][3] and lum(p[x,y])<9 and sum(p[x+a,y+b][3]>0 and lum(p[x+a,y+b])>20 for a,b in N8)==0: p[x,y]=CL
    for g in parts(p)[1:]:
        for v in g: p[v]=CL
    return seal(im)
if __name__=='__main__':
    b=bird_body(); b.save('wbody-bird.png'); print(b.getbbox())
    im,L=bird(); q=Image.new('RGBA',im.size,CL); t=q.load(); p=im.load()
    for k,c in (('back',None),('backrim',None),('cap','8b3a20'),('lock','d96f43'),('far','ca683f')):
        for v in L[k]: t[v]=p[v]
    q.save('whair-bird.png')
    g=glass_body(); g.save('wbody-glass.png'); print(g.getbbox()); im,L=glass(); q=Image.new('RGBA',im.size,CL)
    for k in ('back','cap'):
        for v in L[k]: q.putpixel(v,im.getpixel(v))
    q.save('whair-glass.png')
