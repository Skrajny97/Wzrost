# mend3.py: the breast with a larger branching lightning (both designs) and a true bell sleeve for A: hints and masks
from PIL import Image
from mend_lib import poly,load,save
from hint import H,CL,seg
from tint import cloth
def breast(base,n,dx,dy):
    im=load(base); p=im.load(); D=lambda P:[(x+dx,y+dy) for x,y in P]
    for x,y in poly(D([(64.6,48.6),(73.6,48.6),(73.6,62.6),(64.6,62.6)])):      # the old small sign goes
        c=p[x,y]
        if c[3] and c[0]>c[2]+14: p[x,y]=H('1a2852')
    main=[(72,49),(71,51),(69,53),(70,55),(68,57),(68,59),(66,62)]
    for x,y in seg(D(main)): p[x,y]=H('ffe9a0')
    for S in ([(70,52),(67,50)],[(70,55),(72,57),(72,60)],[(69,56),(66,55)],[(68,59),(70,61)]):
        for x,y in seg(D(S)): p[x,y]=H('e8b43c')
    save(im,poly(D([(64.4,47.6),(73.4,47.6),(73.4,62.8),(64.4,62.8)])),n)
if __name__=='__main__':
    breast('tint-A.png','a-breast',0,0); breast('tint-B.png','b-breast',5,1)
    im=load('tint-A.png'); p=im.load(); src=im.copy().load()
    hand={v:src[v] for v in poly([(58,74),(67,74),(67,84),(58,84)]) if src[v][3] and src[v][0]>src[v][2]+20}
    for v in poly([(52,72),(66,72),(67,84),(62,92),(52,96)]):                     # room for the longer sleeve
        if src[v][3]: p[v]=H('0d1430')
    S=poly([(53,60),(65,60),(66,73.6),(62,77.6),(58.6,84),(56.6,92),(53.4,90),(52,78)])
    for x,y in S: t=((x-52)%4.2)/4.2; p[x,y]=H('0a0f26' if t<.3 else '1d305e' if t<.7 else '2f4a83')
    for x,y in poly([(65.6,75),(67.6,79),(64,87),(58.4,91.6),(58,86)]): p[x,y]=H('1a0f30')
    for a,b in zip([(66,73),(62,77),(58,84),(56,91)],[(62,77),(58,84),(56,91),(56,92)]):
        for x,y in seg([a,b]): p[x,y]=H('dfe2ec'); p[x-1,y]=H('9da1b6')
    for (x,y),c in hand.items(): p[x+2,y+3]=c
    save(im,poly([(51.8,58),(66,58),(68.4,74),(69,82),(66,90),(60,96),(52,96)]),'a-sleeve')
    from row import row
    print(row(['epic-wrath-a-breast.png','epic-wrath-b-breast.png','epic-wrath-a-sleeve.png'],(40,44,92,100),'v1.png',3,11))
