"""Assemble feathered, reference-guided repairs over the aligned 360 survey.

Source rectangles use the 4096-pixel survey coordinate system. Wrap around
the longitude seam before compositing so the east and west edges stay periodic.
"""
from pathlib import Path
import numpy as np
from PIL import Image

root = Path(__file__).resolve().parents[1]
assets = root / "dist/assets"
sources = root / "tools/landscape-inputs"
scale = 1.5
width, height = 6144, 3072
pano = np.array(Image.open(assets/"distant-landscape.webp").convert("RGB").resize(
    (width,height),Image.Resampling.LANCZOS))
for name,x,y,w,h,edge in [
    ("karst-shore",3070,725,1300,395,75),
    ("low-shore",30,650,1110,450,115),
]:
    ox,oy,nx,ny = [round(k*scale) for k in (x,y,w,h)]
    patch = np.asarray(Image.open(sources/(name+".webp")).resize((nx,ny),Image.Resampling.LANCZOS))
    xx=np.arange(nx)[None,:]; yy=np.arange(ny)[:,None]
    u=np.clip(np.minimum(xx,nx-1-xx)/(edge*scale),0,1)
    v=np.clip(np.minimum(yy/(110*scale),(ny-1-yy)/(30*scale)),0,1)
    weight=(u*u*(3-2*u)*v*v*(3-2*v))[...,None]
    col=(ox+np.arange(nx))%width
    dest=pano[oy:oy+ny,col,:]
    pano[oy:oy+ny,col,:]=np.rint(dest*(1-weight)+patch*weight).astype('uint8')
Image.fromarray(pano).save(assets/"lake-horizon-restored.webp",quality=94,method=5)
