# syshead2.py: the head of the System's man once more: PixelLab's own (third drawing) on the first body, the visor with a brow ridge, a cheek guard with a lit front edge, one clean field of skin before it; and the mask for PixelLab
from sysdye import *
C={'K':'000106','a':'05070a','b':'0b1116','c':'121a20','d':'1b252c','e':'28343c','f':'374850','l':'e5ac93','m':'d4a18e','n':'b28272','o':'8b5945','p':'6a4335','1':'1a2329','2':'2f3942','3':'4a5660','4':'5d6f78','5':'7f8a92','6':'a7b4ba','x':'2e6f70','y':'40c0b7','z':'77f8df','w':'ecfffe','r':'10191e'}
R={17:(70,"cc344yK"),18:(70,"b34455zK"),19:(70,"b344455zK"),20:(70,"r3344555wK"),21:(70,"3334445xwK"),22:(69,"r3334444xzK"),23:(69,"r3334444xzK"),24:(69,"r3333444xyK"),25:(69,"r33455665K"),26:(69,"r3344KKzK5K"),27:(69,"r334KyzwK45K"),28:(69,"r3344KKK345K"),29:(69,"r33344322334K"),30:(69,"r233445r2233K"),31:(69,"r233445rllmnK"),32:(69,"r23344 5rlllK".replace(' ','')),33:(69,"r233445rmooK"),34:(69,"r233445rlllmK"),35:(69,"r233445rllmK"),36:(70,"r2345rlllmK"),37:(71,"r345rmllmK"),38:(72,"rr5rnmmnK"),39:(72,"rrrKKKKK")}
def head(dx=-2):
    im=load('sm-b1.png'); p=im.load(); q=load('sm-c2.png').load()
    for v in poly([(59.6,13),(83,13),(83,39),(72,40),(68,37),(63,34.6),(59.6,33)]): p[v]=CL
    for v in ((30,31),(31,31),(31,32),(32,32)): p[v]=CL
    M=poly([(59.6,13),(83,13),(83,39.6),(70,40),(67,37),(62,35),(59.6,33)])
    for x,y in M:
        if x-dx<128 and q[x-dx,y][3]: p[x,y]=q[x-dx,y]
    for y,(x0,r) in R.items():
        for x in range(76,83):
            if x>=x0+len(r) and y<39: p[x,y]=CL
        for i,c in enumerate(r): p[x0+i,y]=H(C[c])
    # curls: a few lights on the crown, a rim of the band
    for v,c in {(66,17):'e',(67,17):'f',(70,16):'e',(71,17):'d',(64,19):'e',(65,18):'f',(68,19):'e',(69,20):'d',(62,22):'e',(66,21):'f',(67,22):'e',(63,21):'d',(69,18):'f',(72,16):'e',(64,29):'e',(63,31):'d',(65,32):'d'}.items(): p[v]=H(C[c])
    for i,c in enumerate('23344555'): p[61+i,24]=H(C[c]); p[61+i,25]=H(C['12223334'[i]]); p[61+i,26]=H(C['a1112222'[i]])
    for g in groups(p)[1:]:
        for v in g: p[v]=CL
    return im,M
if __name__=='__main__':
    im,M=head(); save(im,M,'skin2-system-male-head'); print(len(M))
    from grid import grid
    print(grid([im,show('skin2-system-male-head')],(56,11,86,44),'a.png',26))
