# grid.py <picture> x0 y0 x1 y1 [dx dy]: a part of a picture as letters (nearest colour of the rider's palette), for typing at the pixel
import sys
from lib import *
PAL=dict(K='030304',a='eab087',b='cb8e71',c='b27460',e='aa6344',d='6d4939',k='5a3a28',W='f0ebe5',L='e5e2db',w='dad7cf',g='c2beb1',h='a1a097',G='8f8b81',m='67615c',z='0b0b0d',y='151518',x='1b1a1c',n='212123',o='2a2a2c',p='3d3d3e',q='4c4c52',r='581a1a',R='872525',E='d8323a',F='ff6a52',u='b92b3a',v='701a25',t='3a1016',V='050102',P='f2dcdb',Q='e9b2b4')
def near(c):
    return min(PAL,key=lambda n:sum((A-B)**2 for A,B in zip(c[:3],H(PAL[n])[:3])))
def text(D,x0,y0,x1,y1):
    print('     '+''.join(str((x//10)%10) if x%5==0 else ' ' for x in range(x0,x1))); print('     '+''.join(str(x%10) for x in range(x0,x1)))
    for y in range(y0,y1): print('%3d  %s'%(y,''.join(near(D[x,y]) if (x,y) in D else '.' for x in range(x0,x1))))
if __name__=='__main__':
    a=list(map(int,sys.argv[2:])); D=dic(sys.argv[1]); dx,dy=a[4:6] if len(a)>4 else (0,0); text(move(D,dx,dy),*a[:4])
