"""Extract limestone detail and smooth the Blender shoreline mesh in world coordinates."""
import argparse, json
from pathlib import Path
import numpy as np
from scipy.sparse import coo_matrix, diags
from PIL import Image

def build(source, assets):
    im=Image.open(source)
    sx,sy=im.width/650,im.height/488
    crop=im.crop(tuple(round(q*s) for q,s in zip((258,427,407,466),(sx,sy,sx,sy))))
    a=np.asarray(crop).astype(float)
    # Remove illumination baked into the vertical face before runtime lighting.
    brightness=a.mean(axis=2,keepdims=True)
    a=np.clip(139+(brightness-np.median(brightness))*.83+(a-brightness)*.64,50,226).astype('uint8')
    a=np.concatenate([a,a[:,::-1]],axis=1)
    Image.fromarray(np.concatenate([a,a[::-1]],axis=0)).resize((768,384)).save(assets/'bank-limestone.webp',quality=93)
    layout=json.loads((assets/'park.json').read_text())
    g=next(g for g in layout['groups'] if g['tag']=='rock')
    data=(assets/'park.bin').read_bytes()
    v=np.frombuffer(data,'<f4',g['vertices']*3,g['offset']).reshape(-1,3)
    f=np.frombuffer(data,'<u4',g['indices'],g['offset']+v.nbytes).reshape(-1,3)
    m=coo_matrix((np.ones(f.size),(f.flatten(),np.roll(f,1,axis=1).flatten())),shape=(len(v),len(v))).tocsr()
    m=m+m.T
    A=diags(1/np.maximum(1,np.asarray(m.sum(1)).ravel()))@m
    smooth=v.copy()
    for strength in [.58,.52,.48,-.20]:smooth+=strength*(A@smooth-smooth)
    smooth.astype('<f4').tofile(assets/'limestone-shape.bin')
if __name__=='__main__':
    arg=argparse.ArgumentParser();arg.add_argument('photo',type=Path);args=arg.parse_args()
    build(args.photo,Path(__file__).resolve().parents[1]/'dist/assets')
