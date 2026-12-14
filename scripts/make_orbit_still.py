# Renders assets/orbit-still.webp: a long exposure of the hero's figure-eight three-body orbit,
# used before the live version starts, without WebGL and with reduced motion.
# Run by hand: python3 scripts/make_orbit_still.py 1600 1040 /tmp/orbit.png, then convert to webp.
import numpy as np, sys
from PIL import Image
rng=np.random.default_rng(7)
W=H=int(sys.argv[2]) if len(sys.argv)>2 else 1040
N=9000; HALF=1.7; EPS2=0.012
X1=np.array([0.97000436,-0.24308753]); V3=np.array([-0.93240737,-0.86473146])
def bodies0():
    x=np.array([X1,-X1,[0,0]],float); v=np.array([-V3/2,-V3/2,V3],float); return x,v
T=6.32591398
bx,bv=bodies0()
def acc_b(bx):
    a=np.zeros_like(bx)
    for i in range(3):
        for j in range(3):
            if i!=j:
                d=bx[j]-bx[i]; r2=(d*d).sum(); a[i]+=d/r2**1.5
    return a
def spawn(n):
    p=np.zeros((n,2)); v=np.zeros((n,2))
    ring=rng.random(n)<0.45
    k=ring.sum()
    r=0.35+1.2*rng.random(k)**0.8; th=rng.random(k)*2*np.pi
    p[ring]=np.c_[r*np.cos(th),r*np.sin(th)]
    vc=np.sqrt(3/r)*(0.7+0.3*rng.random(k)); sgn=np.where(rng.random(k)<0.8,1,-1)
    v[ring]=np.c_[-np.sin(th),np.cos(th)]*(vc*sgn)[:,None]
    m=~ring; j=rng.integers(0,3,m.sum())
    p[m]=bx[j]+rng.normal(0,.08,(m.sum(),2)); v[m]=bv[j]+rng.normal(0,.35,(m.sum(),2))
    life=4+10*rng.random(n)
    return p,v,life
px,pv,life=spawn(N)
img=np.zeros((H,W,3))
def pal(x):
    stops=np.array([[.77,.93,.13],[.25,.94,1.],[.61,.42,1.],[1.,.31,.85]])
    x=np.clip(x,0,1)*3; i=np.minimum(x.astype(int),2); f=(x-i)[:,None]
    return stops[i]*(1-f)+stops[i+1]*f
ang=-0.35; c,s=np.cos(ang),np.sin(ang)
dt=0.0045; steps=int(sys.argv[1]) if len(sys.argv)>1 else 1400; t=0
for k in range(steps):
    # bodies leapfrog
    for _ in range(3):
        h=dt/3; a=acc_b(bx); bv+=a*h/2; bx+=bv*h; a=acc_b(bx); bv+=a*h/2
    t+=dt
    if t>=T: t-=T; bx,bv=bodies0()
    a=np.zeros_like(px); wsum=np.zeros(len(px)); csum=np.zeros((len(px),3))
    BC=np.array([[.77,.93,.13],[.25,.94,1.],[1.,.31,.85]])
    for bi,b in enumerate(bx):
        d=b-px; r2=(d*d).sum(1)+EPS2; a+=d/(r2**1.5)[:,None]
        w=1/(r2*r2+.002); wsum+=w; csum+=w[:,None]*BC[bi]
    pv+=a*dt; px+=pv*dt; life-=dt
    sp=np.sqrt((pv*pv).sum(1)); r=np.sqrt((px*px).sum(1))
    dead=(r>2.4)|(sp>9)|(life<0)
    if dead.any():
        n=dead.sum(); q,w,l=spawn(n); px[dead]=q; pv[dead]=w; life[dead]=l
    img*=0.996
    if k>steps-420:
        rx=c*px[:,0]-s*px[:,1]; ry=s*px[:,0]+c*px[:,1]
        ix=((rx/HALF*.5+.5)*W).astype(int); iy=((-ry/HALF*.5+.5)*H).astype(int)
        ok=(ix>=0)&(ix<W)&(iy>=0)&(iy<H)
        col=(csum/wsum[:,None])[ok]*(0.016+0.006*np.minimum(sp[ok],4))[:,None]
        np.add.at(img,(iy[ok],ix[ok]),col)
    if k%200==0: print(k, int(dead.sum()), flush=True)
out=1-np.exp(-img*2.2)
# soft radial fade
yy,xx=np.mgrid[0:H,0:W]; rr=np.hypot(xx-W/2,yy-H/2)/(W/2)
out*=np.clip((1.0-rr)/0.25,0,1)[...,None]
Image.fromarray((np.clip(out,0,1)**0.9*255).astype(np.uint8)).save(sys.argv[3] if len(sys.argv)>3 else '/home/claude/work/orbit.png')
