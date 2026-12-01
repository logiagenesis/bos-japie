import os
import json, sys
import numpy as np
from PIL import Image, ImageFilter
ROOT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','site')+'/'
MEL={'GGM','GRM','MIL','OAT','RBM'}

def load(n):
    im=np.asarray(Image.open(f'{ROOT}img/products/fb{n}.jpg').convert('RGB')).astype(np.float32)
    m=np.asarray(Image.open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'mask',f'{n}.png')).convert('L')).astype(np.float32)/255
    # shrink mask slightly so edges blend
    return im,m

_INNER={}
def _inner(n,m):
    # eroded shirt mask (about 20px), computed on a quarter-size copy for speed and cached per photo
    if n not in _INNER:
        h,w=m.shape
        small=Image.fromarray((m*255).astype(np.uint8)).resize((w//4,h//4))
        small=small.filter(ImageFilter.MinFilter(17)).filter(ImageFilter.GaussianBlur(1.5))
        _INNER[n]=np.asarray(small.resize((w,h),Image.BILINEAR),np.float32)/255
    return _INNER[n]

def analyse(im,m):
    L=im@np.array([.299,.587,.114],np.float32)
    core=m>0.95
    base_L=np.median(L[core])
    ink=np.clip((base_L*0.62-L)/(base_L*0.30),0,1)
    fabric=core&(ink<0.02)
    base=np.median(im[fabric],axis=0)
    return L,base_L,ink,base

def fabric_colour(n):
    im,m=load(n); L,bl,ink,base=analyse(im,m); return base

def recolour(n,target,target_code,src_code=None):
    im,m=load(n); L,bl,ink,base=analyse(im,m)
    # ink only counts well inside the shirt: dark seams/edge shadows near the outline are fabric, not print
    inner=_inner(n,m)
    ink=ink*inner
    shade=L/bl                                   # 1.0 = average fabric
    shade=np.where(ink>0,1.0,shade)              # don't carry ink darkness into fabric shading
    sh_img=Image.fromarray(np.clip(shade*128,0,255).astype(np.uint8))
    smooth=np.asarray(sh_img.filter(ImageFilter.GaussianBlur(5)),np.float32)/128
    detail=0.9 if target_code in MEL else 0.12   # melange keeps fleck texture, solids get smoother
    s=smooth+(shade-smooth)*detail
    s=np.where(ink>0,smooth,s)
    if target_code in MEL and src_code not in MEL:   # add a soft heather grain when the source shirt is a solid colour
        rng=np.random.default_rng(7)
        g=rng.normal(0,1,s.shape).astype(np.float32)
        g=np.asarray(Image.fromarray(np.clip(g*40+128,0,255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.7)),np.float32)/40-3.2
        s=s*(1+0.07*g)
    t=np.array(target,np.float32)
    lt=t@np.array([.299,.587,.114],np.float32)
    # lighter targets show folds less strongly (as real light fabric does)
    k=1.0 if lt<140 else 0.8
    s=1+(s-1)*k
    s=np.clip(s,0.45,1.25)                       # stop edge shadows going near-black on light colours
    fab=np.clip(t[None,None,:]*s[...,None],0,255)
    gray=np.repeat(L[...,None],3,axis=2)
    inkc=np.minimum(gray,40+0*gray)               # print stays near-black
    inkc=gray*0.6+np.array([28,28,28])*0.4
    a=ink[...,None]
    shirt=fab*(1-a)+inkc*a
    mm=m[...,None]
    out=im*(1-mm)+shirt*mm
    return Image.fromarray(np.clip(out,0,255).astype(np.uint8))
