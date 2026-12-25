# organ7.py: the man with the organ: the left tower whole again (a mirror of the right one), a short cane with an amber knob instead of the silver staff, and the masks of what PixelLab draws anew: his head and the lower end of the towers
import glob
from inputs7 import *
hx=lambda c:'%02x%02x%02x'%c[:3] if c[3] else '......'
rgb=lambda h:(*(int(h[i:i+2],16) for i in (0,2,4)),255)
lum=lambda c:.3*c[0]+.59*c[1]+.11*c[2]
def src(): return Image.open(sorted(glob.glob('drafts/epic7-cleric-organ3-2026*.png'))[3]).convert('RGBA')
L=[(11,76),(23.6,76),(25,80.6),(31,80.6),(31,98),(29.4,110),(28.6,113),(28.6,119.4),(11,119.4)]; R=[(73,76),(92,76),(92,119.4),(81,119.4),(81,113),(78.4,106),(76.4,96),(74.4,86)]
def build():
    o=src(); q=o.load(); im=o.copy(); p=im.load()
    for y in range(20,76):
        for k in range(2,20):
            if y<=55 or k<=13: p[12+k,y]=q[89-k,y]
    for y in range(62,71):
        for x in range(19,26): p[x,y]=q[x,y]
    # the knob: the amber stone of his chest in a golden ring
    for j,row in enumerate(['..kkk..','.kaaak.','kabcbak','kacccak','kabcbdk','.kaddk.','..kkk..']):
        for i,ch in enumerate(row):
            if ch!='.': p[19+i,55+j]=rgb({'k':'0d0200','a':'b78861','b':'f5d083','c':'fcc24a','d':'99704f'}[ch])
    # the cane under the hand: the old staff in dark wood
    cane=set()
    for y in range(70,126):
        for x in range(20,30):
            c=q[x,y]
            if c[3] and max(c[:3])-min(c[:3])<16 and lum(c)>40 and (x<=24+(y-70)*.09+1.6): cane.add((x,y)); p[x,y]=rgb('e5ba6e' if y in (72,73) else 'b78861' if lum(c)>200 else '895e3d' if lum(c)>110 else '5b3820')
    skin={(x,y) for y in range(71,76) for x in range(23,27) if q[x,y][3]}
    return im,cane
if __name__=='__main__':
    im,cane=build(); p=im.load(); im.save('organ-base.png')
    edge={(x+i,y+j) for x,y in cane for i,j in ((1,0),(-1,0),(0,1),(0,-1))}|cane
    low=(poly(L)|poly(R))-edge; low|={(x,y) for y in range(115,118) for x in range(49,57) if p[x,y][3] and p[x,y][0]>50}
    V=[save(im,low,'epic-organ7-low')]
    V.append(save(im,poly([(45.6,25),(58,25),(59,28),(59,38),(57,41.4),(54.6,43),(49,43),(47,41),(45,38),(45,28)]),'epic-organ7-head'))
    g=Image.new('RGBA',im.size,(58,66,50,255)); g.alpha_composite(im); V.insert(0,g.convert('RGB')); W=Image.new('RGB',(3*(96*7+6),128*7),(90,90,90))
    for k,g in enumerate(V): W.paste(g.resize((672,896),0),(k*678,0))
    W.save('v-om.png'); print(W.size,len(cane))
