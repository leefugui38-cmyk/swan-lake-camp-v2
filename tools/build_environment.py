"""Bake aligned, exposure-matched station panoramas and extract measured water detail."""
from pathlib import Path
import argparse,json,math
import cv2,numpy as np
from PIL import Image
parser=argparse.ArgumentParser()
parser.add_argument('--aligned',type=Path,default=Path('/tmp/swan360'))
parser.add_argument('--photos',type=Path,default=Path('/tmp/recon02/decoded'))
args=parser.parse_args()
base=args.aligned;dst=Path(__file__).resolve().parents[1]/'dist/assets';env=dst/'surround';env.mkdir(exist_ok=True)
stations=json.loads((base/'combined.json').read_text());extra=json.loads((base/'morephotos.json').read_text())
picked=[s for s in stations if not s.get('videoonly')]
for s in stations:
 if s.get('videoonly') and min(math.hypot(s['x']-q['x'],s['y']-q['y']) for q in picked)>27:picked.append(s)
# Blend the upper sky from still photographs taken on this same lake circuit.
# All rays retain their calibrated compass orientation.
skyw,skyh=1536,768
az=((np.arange(skyw)+.5)/skyw-.5)*2*np.pi
lat=(.5-(np.arange(skyh//2)+.5)/skyh)*np.pi
ray=np.stack([np.cos(lat[:,None])*np.sin(az),np.cos(lat[:,None])*np.cos(az),np.broadcast_to(np.sin(lat[:,None]),(len(lat),skyw))],-1).astype('f')
sky=np.zeros((len(lat),skyw,3),'f');weights=np.zeros((len(lat),skyw),'f')
for m in [a for a in stations if not a.get('videoonly')]+extra:
 photo=cv2.imread(str(base/'pano'/('p%d.jpg'%m['id'])))
 if photo is None:continue
 dr=ray@np.float32(m['P']);z=np.maximum(.001,dr[:,:,1]);u=.5+m['f']*dr[:,:,0]/z;v=.5-m['f']/.75*dr[:,:,2]/z
 edge=np.minimum.reduce([u,v,1-u,1-v]);q=np.clip(edge*5,0,1)**3*(dr[:,:,1]>.01)
 col=cv2.remap(photo,(u*photo.shape[1]).astype('f'),(v*photo.shape[0]).astype('f'),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
 sky+=q[:,:,None]*col;weights+=q
sky/=np.maximum(.001,weights[:,:,None])
skyWeight=np.clip(weights,0,1)*np.clip((lat[:,None]*180/np.pi-13)/8,0,1)
lst=[]
for r in picked:
 n=r['id'];w=4096 if not r.get('videoonly') else 2304;h=w//2
 raw=cv2.imread(str(base/'pano'/f'v{n}.jpg'));im=cv2.resize(raw,(w,h),interpolation=cv2.INTER_CUBIC)
 if not r.get('videoonly'):
  skywide=cv2.resize(sky,(w,h//2))
  strength=cv2.resize(skyWeight,(w,h//2))[:,:,None]
  im[:h//2]=skywide*strength+im[:h//2]*(1-strength)
 layers=[] if r.get('videoonly') else [a for a in extra if a['anchor']==n]+[r]
 lon=((np.arange(w)+.5)/w-.5)*np.pi*2
 for m in layers:
  photo=cv2.imread(str(base/'pano'/('p%d.jpg'%m['id'])))
  P=np.float32(m['P']);f=m['f'];ph,pw=photo.shape[:2]
  for j in range(0,h,96):
   lat=(.5-(np.arange(j,min(j+96,h))+.5)/h)*np.pi;c=np.cos(lat)[:,None]
   v=np.stack([c*np.sin(lon),c*np.cos(lon),np.broadcast_to(np.sin(lat)[:,None],(len(lat),w))],-1).astype('f')@P
   z=np.maximum(.001,v[:,:,1]);u=.5+f*v[:,:,0]/z;p=.5-f/.75*v[:,:,2]/z
   edge=np.minimum.reduce([u,p,1-u,1-p]);alpha=np.clip(edge*5.5,0,1)*(v[:,:,1]>.01);alpha=alpha*alpha*(3-2*alpha)
   sample=cv2.remap(photo,np.float32(u*pw),np.float32(p*ph),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
   im[j:j+len(lat)]=im[j:j+len(lat)]*(1-alpha[:,:,None])+sample*alpha[:,:,None]
 Image.fromarray(cv2.cvtColor(im,cv2.COLOR_BGR2RGB)).save(env/f'{n}.webp',quality=85,method=4)
 lst.append(dict(id=n,x=round(r['x'],2),n=round(r['y'],2),photo=bool(layers)))
# High-pass slopes of an actual lake ripple patch. Mirror both axes for a periodic normal texture.
im=cv2.imread(str(args.photos/'IMG_9816.jpg'));H,W=im.shape[:2]
a=cv2.resize(im[int(H*.59):int(H*.69),int(W*.13):int(W*.34)],(384,192));g=cv2.cvtColor(a,cv2.COLOR_BGR2GRAY).astype('f')/255.
g-=cv2.GaussianBlur(g,(0,0),5);g=np.block([[g,g[:,::-1]],[g[::-1],g[::-1,::-1]]]);dy,dx=np.gradient(g);z=np.ones_like(dx)
N=np.stack([-dx*4,-dy*3,z],-1);N/=np.linalg.norm(N,axis=-1,keepdims=True)
Image.fromarray(np.uint8((N*.5+.5)*255)).save(dst/'lake-normal.webp',lossless=True)
# Isolate the warm plumage and leaf blades from the photographed clump on the south-east shore.
pic=cv2.imread(str(args.photos/'IMG_9851.jpg'));pic=cv2.resize(pic,(850,638))
xy=np.int32([(101,627),(118,546),(126,505),(157,441),(170,388),(181,363),(200,335),(210,304),(205,267),(203,217),(232,235),(243,209),(263,250),(275,188),(293,197),(303,229),(310,190),(325,189),(335,240),(358,204),(370,205),(378,176),(391,181),(400,245),(396,299),(425,321),(444,368),(470,401),(479,468),(491,512),(472,556),(452,582),(417,596),(374,610),(326,629),(277,636),(188,637)])
mask=np.zeros((638,850),np.uint8);cv2.fillPoly(mask,[xy],cv2.GC_PR_FGD);core=np.int32([(176,577),(205,451),(245,339),(365,325),(410,408),(438,501),(397,560),(277,615)]);cv2.fillPoly(mask,[core],cv2.GC_FGD)
cv2.grabCut(pic,mask,None,np.zeros((1,65)),np.zeros((1,65)),4,cv2.GC_INIT_WITH_MASK)
alpha=np.uint8(((mask==1)|(mask==3))*255);hsv=cv2.cvtColor(pic,cv2.COLOR_BGR2HSV)
alpha[(np.indices(mask.shape)[0]<308)&((hsv[:,:,0]>47)|(hsv[:,:,1]<37))]=0
rgba=cv2.cvtColor(pic,cv2.COLOR_BGR2RGBA);rgba[:,:,3]=alpha
Image.fromarray(rgba[173:,97:505]).save(dst/'reeds-scan.webp',quality=91)
(env/'stations.json').write_text(json.dumps(lst,separators=(',',':')))
print('stations',len(lst),'files MiB',round(sum(p.stat().st_size for p in env.glob('*.webp'))/1048576,1))
