# bell7.py: the man of the first bell drawing alone, three pixels higher, his plates in midnight steel; the place behind him where PixelLab draws the bell anew
import glob
from inputs7 import *
hx=lambda c:'%02x%02x%02x'%c[:3] if c[3] else '......'
rgb=lambda h:(*(int(h[i:i+2],16) for i in (0,2,4)),255)
lum=lambda c:.3*c[0]+.59*c[1]+.11*c[2]
def src(): return Image.open(sorted(glob.glob('drafts/epic7-cleric-bell-2026*.png'))[3]).convert('RGBA')
LEFT=[(42,14),(45,13.6),(50,13.6)],[(39,26),(36,25.6),(34,27),(30,28.6),(27.6,31),(26,34),(24,38),(22,40.4),(22,42.4),(26,45),(25,46),(25,60.6),(27,62.2),(33,62.4),(35.6,64),(35.6,66),(34,70),(33,74),(32,79),(32,88),(30.8,90),(30.8,92),(32,93),(32,101),(31,103),(31,114),(30,116),(30,120.4),(28,121.6),(25,124.6),(25,128)]
def man_shape():
    half=[(50,13.6),(45,13.6),(43,14.6),(42,17),(42,30),(41,30),(41,28),(40,26),(36,25.6)]+LEFT[1][2:]+[(40,128),(40,118),(41,112),(43,106),(43.6,101),(42,98),(42,97.4),(50,97.4)]
    m={(x,y) for x,y in poly(half)}; r=poly([(100-x,y) for x,y in half]); return m|r
def build():
    q=src().load(); M=man_shape(); mace=poly([(46,60),(53,60),(53,112),(54,114),(57,117),(57.4,125),(56,128),(43,128),(41.6,125),(42,117),(45,114),(46,112)])
    M={v for v in M|mace if q[v][3]}
    M={(x,y) for x,y in M if not (96<=y<=101 and (43<=x<=46 or 52<=x<=56) and q[x,y][0]>q[x,y][2]+90 and q[x,y][1]>90)}
    return q,M
STEEL=[(16,'06070d'),(34,'10121d'),(52,'1a1e30'),(72,'27304a'),(95,'384460'),(120,'50607c'),(148,'7488a2'),(185,'a4b6c8'),(256,'dce8f0')]
def steel(c):
    l=lum(c); return rgb(next(h for t,h in STEEL if l<t))
def make():
    q,M=build(); im=Image.new('RGBA',(96,128),(0,0,0,0)); p=im.load()
    chest=poly([(41,34),(43,36),(56,36),(58,34),(60,46.6),(63,47),(62.4,54),(57,54),(50,54),(42,54),(37,54),(36.6,47),(39.6,46.6)])|poly([(39,30),(43,30),(43,36),(56,36),(56,30),(60,30),(59.6,38),(57,42),(42,42),(39,38)]); arms=poly([(29.6,52),(43.6,52),(44,58),(42,62.6),(30,62.6)])|poly([(69.4,52),(56,52),(56,58),(58,62.6),(69.4,62.6)])
    legs=poly([(30,92.4),(43,92.4),(43.6,102),(41,118),(41,128),(24,128),(30,116)])|poly([(69,92.4),(56,92.4),(55.4,102),(58,118),(58,128),(75,128),(69,116)]); hips=poly([(35.6,64),(63.6,64),(68,80.6),(57,80.6),(56,67),(43,67),(42.4,80.6),(32,80.6)])
    skin=lambda c:c[0]>200 and c[1]>130 and c[2]>110 or (c[0]>150 and c[2]>95 and c[0]-c[2]<110 and c[1]>95)
    small=poly([(34.4,36.6),(42.4,36.6),(43,46.4),(34.4,46.4)])|poly([(56,36.6),(64.6,36.6),(64.6,46.4),(56,46.4)]); hands=poly([(43,53),(57,53),(58,60),(55,66.4),(47,66.4),(43,62)])
    for v in M:
        c=q[v]; x,y=v
        if v not in small|hands and (v in chest|arms|legs|hips) and c[0]>c[2]+8 and lum(c)>12 and not (43<=x<=56 and y<35) and not (43<=x<=56 and 54<=y<=66 and skin(c)) and not (46<=x<=53 and y>66) and not (56<=x<=57 and 54<=y<=60 and skin(c)) and not (42<=x<=57 and y>=112): c=steel(c)
        p[x,y-3]=c
    for _ in range(3):           # what is left of the old bell on his outline
        drop=[v for v in [(x,y) for y in range(128) for x in range(96) if p[x,y][3]] if lum(p[v])>58 and any(not (0<=v[0]+i<96 and 0<=v[1]+j<128) or not p[v[0]+i,v[1]+j][3] for i,j in ((1,0),(-1,0),(0,1),(0,-1))) and v[1]<121 and p[v][0]>p[v][2]+40 and not (44<=v[0]<=55 and 13<=v[1]<=32)]
        for v in drop: p[v]=(0,0,0,0)
    edge=lambda x,y:any(not p[x+i,y+j][3] for i,j in ((1,0),(-1,0),(0,1),(0,-1)))
    for _ in range(3):
        drop=[(x,y) for y in range(12,96) for x in range(2,94) if p[x,y][3] and edge(x,y) and not (44<=x<=55 and y<=32) and ((lum(p[x,y])>110 and p[x,y][2]>p[x,y][0]+8) or (18<lum(p[x,y])<90 and p[x,y][1]>=p[x,y][0]-3 and p[x,y][1]>p[x,y][2]+8))]
        for v in drop: p[v]=(0,0,0,0)
    # one dark line round him, where the cut opened his outline
    ring=[(x,y) for y in range(1,125) for x in range(1,95) if not p[x,y][3] and any(p[x+i,y+j][3] and lum(p[x+i,y+j])>30 for i,j in ((1,0),(-1,0),(0,1),(0,-1)))]
    for v in ring: p[v]=rgb('0b0402')
    for x in range(96):          # soles
        if p[x,124][3] and lum(p[x,124])>6: p[x,125]=rgb('050101')
    return im
BELL=[(48.6,2),(56,2),(60.6,5),(61,9),(68,11),(75,17),(78.6,26),(79.6,40),(81.4,54),(85,66),(91,76),(94.6,84),(94.6,92),(90,97),(78,101),(64,103),(48.6,103.4)]
def bell_mask(im):
    p=im.load(); B=poly(BELL+[(97.2-x,y) for x,y in BELL][::-1]); return {v for v in B if not p[v][3]}
if __name__=='__main__':
    im=make(); im.save('bell-man.png'); print(im.getbbox()); v=save(im,bell_mask(im),'epic-bell7'); g=Image.new('RGBA',im.size,(120,96,50,255)); g.alpha_composite(im)
    W=Image.new('RGB',(2*(96*9+6),128*9),(90,90,90)); W.paste(g.convert('RGB').resize((864,1152),0),(0,0)); W.paste(v.resize((864,1152),0),(870,0)); W.save('v-bm.png')
