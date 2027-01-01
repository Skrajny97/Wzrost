# pose.py: the even step in numbers: hip, knee and ankle of the near leg in the eight pictures (the far leg is the near one four pictures later), the heel on the road's pace, the boot's turn
import math
RISE=(0,-1,-2,-1)*2
COS=lambda k,l=0:math.cos(math.pi*k/4-l)
HX,HY=60.0,69.6; THIGH,SHIN=24.2,23.6
# heel of the boot (its back lower corner) and how the boot is turned (degrees, toe up is negative); the standing foot goes back 11.75 px a picture, as the road does
HEEL=[(76.0,123.0),(64.0,123.0),(53.0,123.0),(41.0,123.0),(34.5,109.5),(42.5,106.5),(54.5,112.0),(66.5,117.5)]
TURN=[-7,0,0,0,50,52,24,-2]
ANK=(6.2,-9.5)                                    # the ankle from the heel, the foot flat
def ankle(k):
    k%=8; (x,y),a=HEEL[k],math.radians(TURN[k]); c,s=math.cos(a),math.sin(a); u,v=ANK; return x+u*c-v*s,y+u*s+v*c
def knee(h,a):
    """bends forward"""
    dx,dy=a[0]-h[0],a[1]-h[1]; d=min(math.hypot(dx,dy),THIGH+SHIN-.05); t=math.acos((THIGH**2+d*d-SHIN**2)/(2*THIGH*d)); b=math.atan2(dx,dy)+t
    return h[0]+THIGH*math.sin(b),h[1]+THIGH*math.cos(b)
def leg(k): h=(HX,HY+RISE[k%8]); a=ankle(k); return h,knee(h,a),a
if __name__=='__main__':
    for k in range(8): print(k+1,[tuple(round(v,1) for v in p) for p in leg(k)])
