# body.py: the body PixelLab walks: her first frame without the long hair, the coat and the hanging rope ends, the trousers as PixelLab drew them under the coat; then in working colours: her neck, breast and waist green (the near arm keeps its own),
# the pleats grey, two times lighter, so that the parts can be told apart in every frame
from behind import *
from where import D
NC=Image.open(D+'epic15-death-her-nocoat-2085622337-0.png').convert('RGBA'); NCM=nocoat()[1]
HANDP=poly([(81.6,64),(90,64),(90,84),(84,84),(82.4,81),(83,76),(82.6,72)])
HAND={v for v in HANDP if p[v][3] and (skin(p[v]) or red(p[v])>6 and lum(p[v])<60 or v[1]<73)}; HAND|={(x+a,y+b) for x,y in HAND for a,b in N8 if p[x+a,y+b][3] and lum(p[x+a,y+b])<20 and y>70}
ENDP=poly([(69.6,70.6),(75,70.6),(75,69),(78,69),(79,67),(82,67),(82,71.6),(83.4,71.6),(83.4,82.4),(78,84.6),(71,83.6)])
def body():
    o=nocoat()[0]; q=o.load(); n=NC.load()
    for y in range(128):
        for x in range(128):
            if NCM.getpixel((x,y)): q[x,y]=n[x,y] if n[x,y][3]>=128 else CL
    src=85; X0=69; X1=max(x for x in range(70,96) if p[x,src][3]); row={x:p[x,src] for x in range(X0,X1+1)}          # behind the rope ends the pleats below them are led up to the rope
    for y in range(70,src):
        xr=80.6+(X1-80.6)*(y-70)/(src-70); xl=X0+.0; w=xr-xl
        for x in range(X0,90):
            if (x,y) in HAND or x>xr+.5: continue
            u=X0+round((x-xl)*(X1-X0)/w); c=row.get(min(u,X1-1),K)
            if (x,y) in ENDP or not q[x,y][3] or x>76: q[x,y]=K if x>xr-.5 else c
    for y in range(58,78):                                    # crumbs of the coat and of the hair between the forearm and the hip
        for x in range(54,61):
            if (x,y) not in ARMV and q[x,y][3] and (x,y) not in ((60,y) if y>=70 else ()): q[x,y]=CL if y<70 or x<59 or bone(q[x,y]) else q[x,y]
    for v,c in {(v,p[v]) for v in ARMV}: q[v]=c
    for x,y in ARMV:                                          # the arm's own dark line where the hair was its ground
        for a,b in N4:
            u=(x+a,y+b)
            if u not in ARMV and not q[u][3] and lum(p[x,y])>30: q[u]=K
    return o
ARMV={v for v in ARMP if p[v][3] and (v[1]>=43) and not (v in HAIRP)}
ARMV={v for v in ARMV if v[1]<69 or skin(p[v]) or v[0]<60 and v[1]<77 or any(skin(p[v[0]+a,v[1]+b]) for a,b in N8) and lum(p[v])<60}
ARMV={v for v in ARMV if not (bone(p[v]) and (v[0]>=59 and v[1]>=69 or v[0]<54 and v[1]>=74))}
GREY={'32302f':'68686f','2c2927':'5e5e66','3d3d3e':'7c7c84','212123':'4c4c54','1b1a1c':'3e3e46','121215':'2c2c32','100e0c':'2c2c32','0e0705':'1c1c20','090909':'18181c','0c0c0f':'18181c','1d0f0f':'1c1c20','120000':'18181c'}
BOOT=poly([(42,110.6),(52,110.6),(53.4,114),(56,121),(56,124),(40,124)])|poly([(80.6,116),(89,115),(98,119),(98,124),(80.6,124)])
TRUNKP=poly([(67,38.4),(70,38),(74.4,39.6),(74.4,42),(77,46),(78,48),(78,55),(77,57),(76,59),(73,62.9),(73,63.9),(64.6,63.9),(64,60),(63,54),(62.6,50),(65,46.6),(66,44)])
green=lambda c:(round(lum(c)*.30),min(255,round(lum(c)*.95)),round(lum(c)*.40),255)
def coded():
    o=body(); q=o.load()
    for y in range(128):
        for x in range(128):
            c=q[x,y]
            if not c[3]: continue
            v=(x,y)
            if v in TRUNKP and v not in ARMV and lum(c)>36 and (skin(c) or y>=49 and c[0]>=c[2]-3): q[x,y]=green(c)
            elif y>=70 and v not in BOOT and v not in ARMV and v not in HAND and H6(c) in GREY: q[x,y]=HX(GREY[H6(c)])
    return o
