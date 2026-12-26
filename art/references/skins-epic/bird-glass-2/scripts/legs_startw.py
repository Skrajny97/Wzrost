# legs_startw.py: the start frame for the bird woman's legs: only the near leg is dressed, everything else pink
from legs_start import *
def birdw():
    im=load('bf-a2.png'); p=im.load(); src=im.copy().load()
    for y in range(128):                          # no hair behind
        for x in range(0,53):
            if y<100: p[x,y]=CL
    for v in poly([(50,24),(58,24),(56,34),(50,34)]): p[v]=CL
    T=poly([(56.4,68),(69,68),(69.2,78),(68.4,89),(66,92),(61.4,96),(60,99),(57,99),(56.6,90)]); TN=('0b0d0f','16181b','1f2225','1f2225','0f4a42','175c4b','1c8c6c','2ba66b','74c178','2ba66b','176b57','0f3a33')
    solid(p,T,lambda x,y:H(TN[max(0,min(11,int(((x-56.6-max(0,y-84)*.10)/12.4+.02*math.sin(y*.5))*12)))]))
    LEG=T|{(x,y) for x,y in poly([(56,90),(68.6,89),(67.6,99),(64.6,101),(63.6,113),(65.6,116),(71.4,119),(71.4,124),(53.6,124),(53.6,117),(55,112),(55,97)]) if src[x,y][3]}
    for v in LEG-T: p[v]=src[v]
    for v in poly([(60.4,91),(67,89.6),(67,98),(64,100),(60,100)]):       # the knee plate over the thigh
        if src[v][3]: p[v]=src[v]
    return dress(im,LEG,44,'in/skin2-bird-female-legs.png')
if __name__=='__main__':
    a=birdw(); print(row([a],(30,0,94,126),'v1.png',1,10))
