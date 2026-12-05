"""Build a coloured metric Gaussian surfel layer from the aligned Swan Lake survey.

Input is the previous reconstruction's combined.json and pano/{c<ID>.jpg,p<ID>.jpg,
r<ID>.npy} (depth-estimated, not sensor-measured). ONNX Runtime runs SegFormer B0
ADE20K locally. Pass --model to a local copy of onnx/model.onnx from
Xenova/segformer-b0-finetuned-ade-512-512, revision d3e5499fa8701ff0453ca940a8dfeae39b2f1504.
The model is a build dependency, never shipped to the browser.
Dependencies: numpy, scipy, opencv-python, onnxruntime.
"""
import argparse
import json
from pathlib import Path

import cv2
import numpy as np
import onnxruntime as ort
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation

ROOT = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument("--survey", type=Path, default=Path("/tmp/swan360"))
parser.add_argument("--model", type=Path, required=True)
parser.add_argument("--output",type=Path,default=ROOT/"dist/assets")
parser.add_argument("--cache",type=Path,default=Path("/tmp/swan-v2-splat/labels"))
args = parser.parse_args()
args.cache.mkdir(parents=True, exist_ok=True)
args.output.mkdir(parents=True, exist_ok=True)
park = json.loads((ROOT / "dist/assets/park.json").read_text())
records = json.loads((args.survey / "combined.json").read_text())
station_xy = {r["id"]: np.float32([r["x"],r["y"]]) for r in records}
settings = ort.SessionOptions()
settings.intra_op_num_threads = 4
settings.inter_op_num_threads = 1
network = ort.InferenceSession(str(args.model), sess_options=settings, providers=["CPUExecutionProvider"])
rng=np.random.default_rng(2207)
cv2.setNumThreads(1)
shore=np.asarray(park["lake"],"f")
# Positives represent dry land, negatives open water.
density=3
origin=np.array([-45.,-195.])
water=np.zeros((1060,1200),np.uint8)
cv2.fillPoly(water,[np.rint((shore-origin)*density).astype("i")],1)
sdf=(cv2.distanceTransform(1-water,cv2.DIST_L2,5)-cv2.distanceTransform(water,cv2.DIST_L2,5))/density


def unit(a):
    return a/np.maximum(1e-9,np.linalg.norm(a,axis=-1,keepdims=True))


def camera_basis(yaw, pitch):
    a,p=np.radians([yaw,pitch])
    return np.array([[np.cos(a),np.sin(a)*np.cos(p),-np.sin(a)*np.sin(p)],
                     [-np.sin(a),np.cos(a)*np.cos(p),-np.cos(a)*np.sin(p)],
                     [0,np.sin(p),np.cos(p)]])


def rays(w,h,f):
    v,u=np.mgrid[:h,:w]
    return unit(np.stack([(u+.5-w/2)/f,np.ones_like(v),(h/2-v-.5)/f],axis=-1))


def pano_sample(img, directions):
    u=(.5+np.arctan2(directions[...,0],directions[...,1])/(2*np.pi))*img.shape[1]-.5
    v=(.5-np.arcsin(np.clip(directions[...,2],-1,1))/np.pi)*img.shape[0]-.5
    return cv2.remap(img,u.astype("f"),v.astype("f"),cv2.INTER_LINEAR,borderMode=cv2.BORDER_WRAP)


def bank_distance(xy):
    ij=np.rint((xy-origin)*density).astype(int)
    return sdf[np.clip(ij[...,1],0,sdf.shape[0]-1),np.clip(ij[...,0],0,sdf.shape[1]-1)]


def get_mask(rgb, key):
    cached=args.cache/(key+".png")
    if cached.exists():
        lab=cv2.imread(str(cached),cv2.IMREAD_GRAYSCALE)
        if lab.shape==rgb.shape[:2]:return lab
    # ADE labels tree, grass, plant, water, person, rock = 4,9,17,21,12,34.
    small=cv2.resize(rgb,(512,512),interpolation=cv2.INTER_AREA).astype("f")/255.
    norm=(small-np.float32([.485,.456,.406]))/np.float32([.229,.224,.225])
    logits=network.run(None,{network.get_inputs()[0].name:norm.transpose(2,0,1)[None]})[0][0]
    labels=np.argmax(logits,axis=0).astype("u1")
    mask=np.zeros_like(labels)
    mask[np.isin(labels,[4,72])]=1
    mask[labels==17]=2
    mask[labels==34]=3
    # Interior-only semantic samples suppress the sky/water halo and thin people.
    for typ in [1,2,3]:
        region=mask==typ
        safe=cv2.erode(region.astype("u1"),np.ones((3,3),"u1"),iterations=1)>0
        mask[region&~safe]=0
    mask=cv2.resize(mask,(rgb.shape[1],rgb.shape[0]),interpolation=cv2.INTER_NEAREST)
    cv2.imwrite(str(cached),mask)
    return mask


def connected_objects(mask, depth, wr, rgb, record, is_photo):
    chunks=[]
    for label in (1,2,3):
        far={1:30,2:19,3:16}[label]
        hit=(mask==label)&(depth>1.5)&(depth<far)&(wr[...,2]>-.72)&(wr[...,2]<.88)
        count,cc,stats,_=cv2.connectedComponentsWithStats(hit.astype("u1"),8)
        for cluster in range(1,count):
            if stats[cluster,cv2.CC_STAT_AREA]<60:continue
            y,x=np.where(cc==cluster)
            if len(x)>15000:
                sel=rng.choice(len(x),15000,replace=False);y,x=y[sel],x[sel]
            dd=depth[y,x];med=np.median(dd)
            same=np.abs(np.log(dd/med))<(.36 if label==1 else .28)
            dd=dd[same];x=x[same];y=y[same]
            if len(dd)<50:continue
            pos=wr[y,x]*dd[:,None]+np.array([record["x"],record["y"],1.85])
            colour=rgb[y,x]
            good=(pos[:,2]>-.42)&(pos[:,2]<({1:13.5,2:3.2,3:2.8}[label]))
            sd=bank_distance(pos[:,:2])
            if label==1:good&=(sd>2.5)&(sd<32)
            else:good&=(sd>-1.6)&(sd<7)
            if label!=3:
                # Leaf interiors, bark, and reed stems: reject cloud/water colour leaks.
                good&=(colour[:,1].astype(float)>colour[:,2]*1.07)&(colour.max(1)>28)
            if label==3:
                good&=(colour.max(1)-colour.min(1)<110)
            pos=pos[good];colour=colour[good]
            if len(pos)<40:continue
            # Limit reconstructed object extent; a distant shadow band must not form a nearby wall.
            spans=np.ptp(pos,axis=0)
            cap=10 if label==1 else 4
            if max(spans[:2])>cap or min(spans[:2])<.05:continue
            if label==1 and (spans[2]<1 or np.percentile(pos[:,2],10)>4.8):continue
            if label in (2,3) and (np.percentile(pos[:,2],20)>.85 or np.percentile(pos[:,2],80)<.09):continue
            # Per-object near-ground reconstruction bias is bounded using the base of this observation.
            base=np.percentile(pos[:,2],3)
            if label!=1:pos[:,2]-=np.clip(base,-.32,.66)
            pos[:,2]=np.maximum(.025,pos[:,2])
            chunks.append((pos,colour,label,record["id"],is_photo,med,wr[y[good],x[good]].astype("f"),dd[good].astype("f")))
    return chunks


def observations():
    chunks=[];cube=rays(448,368,188)
    for rec in records:
        n=rec["id"];p=args.survey/"pano"
        rgb=cv2.cvtColor(cv2.imread(str(p/f"c{n}.jpg")),cv2.COLOR_BGR2RGB)
        d=np.load(p/f"r{n}.npy")
        for yaw in [0,90,180,270]:
            wr=cube@camera_basis(yaw,-5).T
            face=pano_sample(rgb,wr)
            mask=get_mask(face,f"v-wide{n}-{yaw}")
            chunks+=connected_objects(mask,pano_sample(d,wr),wr,face,rec,False)
        if not rec.get("videoonly"):
            photo=cv2.cvtColor(cv2.imread(str(p/f"p{n}.jpg")),cv2.COLOR_BGR2RGB)
            photo=cv2.resize(photo,(704,528),interpolation=cv2.INTER_AREA)
            wr=rays(704,528,704*rec["f"])@np.array(rec["P"]).T
            chunks+=connected_objects(get_mask(photo,f"p{n}"),pano_sample(d,wr),wr,photo,rec,True)
        print(f"station {n}: {len(chunks)} candidate patches",flush=True)
    return chunks


def fuse(chunks):
    # Cluster same-class objects at the park scale, then snap near-neighbour surface samples into metric voxels.
    kept=[];used=0
    for label in (1,2,3):
        patches=[c for c in chunks if c[2]==label]
        patches.sort(key=lambda c:np.sqrt(len(c[0]))*(1.3 if c[4] else 1)/np.sqrt(c[5]),reverse=True)
        clusters=[]
        for p in patches:
            pos,rgb,_,sid,photo,med,dirs,ranges=p;centre=np.median(pos,axis=0)
            radius=np.linalg.norm(np.ptp(pos,axis=0)[:2])*.5
            signed_id = -sid if photo else sid
            samples=(np.full(len(pos),signed_id,np.int32),dirs,ranges)
            assigned=False
            for cluster in clusters:
                delta=centre-cluster["centre"]
                if abs(delta[2])>max(.9,radius*.75):continue
                allowance=min(2.4 if label==1 else 1.25,max(.36,(radius+cluster["radius"])*.65))
                if np.linalg.norm(delta[:2])>allowance:continue
                # Modest translation within the source positioning uncertainty; preserve the highest quality reference.
                corrected=pos if sid in cluster["ids"] else pos-delta*.65
                cluster["p"].append(corrected);cluster["c"].append(rgb);cluster["ids"].add(sid);cluster["samples"].append(samples)
                assigned=True;used+=1;break
            if not assigned:clusters.append({"centre":centre,"radius":radius,"p":[pos],"c":[rgb],"ids":{sid},"samples":[samples]})
        for c in clusters:
            pos=np.concatenate(c["p"]);colour=np.concatenate(c["c"])
            # Do not show isolated little leafy fragments above eye level.
            if label==1 and np.percentile(pos[:,2],8)>2.9 and len(c["ids"])<2:continue
            # Retain the observed viewing directions. An oblique/back view of a single depth image
            # otherwise exposes stretched depth edges beyond the measured silhouette.
            directions=unit(np.array([station_xy[k]-c["centre"][:2] for k in c["ids"]]))
            view=directions.mean(0)
            kept.append((pos,colour,np.uint8(label),view,*[np.concatenate(a) for a in zip(*c["samples"])]))
    stats={"rawSamples":sum(len(c[0]) for c in chunks),"retainedSamples":sum(len(c[0]) for c in kept),"patches":len(chunks),"mergedPatches":used,
           "sources":len(set(c[3] for c in chunks)),"photoPatches":sum(bool(c[4]) for c in chunks)}
    return kept,stats


def write_detail(samples, count):
    # Independent measured radiance patches per Gaussian provide fine leaf, stem and stone texture.
    # They only contribute at close view distances and from the front of the measured surfaces.
    width=2048; tile=8; columns=width//tile
    image=np.zeros(((count+columns-1)//columns*tile,width,3),np.uint8)
    rows,cols=np.mgrid[:tile,:tile].astype("f")
    dx=(cols+.5-tile/2)/(tile/2)
    dy=(tile/2-rows-.5)/(tile/2)
    source,wr,distance,scale=[np.concatenate(a) for a in zip(*samples)]
    by_id={r["id"]:r for r in records}
    for signed in np.unique(source):
        station=int(abs(signed));record=by_id[station]
        path=args.survey/"pano"/f"{'c' if signed>0 else 'p'}{station}.jpg"
        original=cv2.imread(str(path))
        h,w=original.shape[:2]
        indices=np.nonzero(source==signed)[0]
        for start in range(0,len(indices),256):
            ids=indices[start:start+256]
            rays=wr[ids]
            right=unit(np.column_stack([rays[:,1],-rays[:,0],np.zeros(len(ids))]))
            up=unit(np.cross(right,rays))
            local=(right[:,None,None,:]*dx[None,:,:,None]+up[:,None,None,:]*dy[None,:,:,None])
            sampled=unit(rays[:,None,None,:]+local*(2.8*scale[ids]/distance[ids])[:,None,None,None])
            if signed>0:
                u=(.5+np.arctan2(sampled[...,0],sampled[...,1])/(2*np.pi))*w-.5
                v=(.5-np.arcsin(np.clip(sampled[...,2],-1,1))/np.pi)*h-.5
            else:
                camera=sampled@np.array(record["P"])
                focal=w*record["f"]
                u=w/2-.5+focal*camera[...,0]/np.maximum(.01,camera[...,1])
                v=h/2-.5-focal*camera[...,2]/np.maximum(.01,camera[...,1])
            pixels=cv2.remap(original,u.astype("f").reshape(-1,tile),v.astype("f").reshape(-1,tile),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE).reshape(-1,tile,tile,3)
            yy=(ids//columns*tile)[:,None,None]+rows.astype(int)
            xx=(ids%columns*tile)[:,None,None]+cols.astype(int)
            image[yy,xx]=pixels
    success=cv2.imwrite(str(args.output/"shore-gaussian-detail.webp"),image,[cv2.IMWRITE_WEBP_QUALITY,85])
    if not success:raise IOError("Cannot save detail atlas")

def encode(kept,stats):
    all_data=[];samples=[]
    for label,size in [(1,.082),(2,.049),(3,.060)]:
        group=[g for g in kept if g[2]==label]
        if not group:continue
        coords=np.concatenate([g[0] for g in group])
        colors=np.concatenate([g[1] for g in group])
        key=np.floor(coords/size).astype("i")
        _,inv,cnt=np.unique(key,axis=0,return_inverse=True,return_counts=True);inv=inv.ravel()
        mean=lambda data:np.stack([np.bincount(inv,weights=data[:,j])/cnt for j in range(3)],-1)
        pts=mean(coords);rgb=mean(colors)
        # Preserve a representative measured leaf/branch colour even when mixed sky gaps or
        # twigs occupy one voxel. A pure voxel average suppresses fine foliage contrast.
        residual=np.sum((coords-pts[inv])**2,axis=1)
        order=np.lexsort((residual,inv))
        chosen=order[np.r_[True,np.diff(inv[order])!=0]]
        rgb=.27*rgb+.73*colors[chosen]
        viewdir=np.concatenate([np.broadcast_to(g[3],(len(g[0]),2)) for g in group])
        viewdir=np.stack([np.bincount(inv,weights=viewdir[:,j])/cnt for j in range(2)],-1)
        tree=cKDTree(pts);d,neighbors=tree.query(pts,k=min(12,len(pts)))
        local=pts[neighbors]-pts[neighbors].mean(1,keepdims=True)
        cov=np.einsum("nki,nkj->nij",local,local)/len(neighbors[0])
        eig,U=np.linalg.eigh(cov)
        # Projection uses full 3D covariance; disk orientation follows local RGBD surface tangents.
        U[:,:,0]*=np.sign(np.linalg.det(U))[:,None]
        U=U[:,[0,2,1],:];U[:,2,:]*=-1
        quat=Rotation.from_matrix(U).as_quat()
        typical=np.clip(np.median(d[:,1:5],axis=1),size*.70,size*1.6)
        sig=np.stack([np.clip(np.sqrt(np.maximum(0,eig[:,0]))*.72,size*.19,size*.55),typical*.62,typical*.80],axis=-1)
        # Shade with captured colour. Camera-independent opacity is encoded in scene units, with feathered edges.
        alpha=np.full(len(pts),.81 if label!=1 else .76)
        source,wr,distance=[np.concatenate([g[i] for g in group])[chosen] for i in (4,5,6)]
        samples.append((source,wr,distance,sig[:,2]))
        geom=np.zeros((len(pts),20),np.uint8)
        geom[:,:6]=np.rint(pts*100).astype('<i2').view('u1').reshape(-1,6)
        geom[:,6:9]=np.uint8(np.clip(np.rint(rgb),0,255))
        geom[:,9]=np.uint8(alpha*255);geom[:,10:13]=np.uint8(np.clip(np.rint(sig*500),1,255))
        geom[:,13:17]=np.rint(np.clip(quat,-1,1)*127).astype("i1").view("u1")
        geom[:,17]=label
        geom[:,18]=np.rint((np.arctan2(viewdir[:,1],viewdir[:,0])/(2*np.pi)+.5)*255).astype("u1")
        geom[:,19]=np.rint(np.clip(np.linalg.norm(viewdir,axis=1),0,1)*255).astype("u1")
        stats[{1:"canopy",2:"plant",3:"rock"}[label]]=len(pts)
        all_data.append(geom)
    data=np.vstack(all_data);data.tofile(args.output/"shore-gaussians.bin")
    write_detail(samples,len(data))
    stats["gaussians"]=len(data);stats["bytes"]=data.nbytes
    return stats

if __name__=="__main__":
    kept,stats=fuse(observations())
    print(json.dumps(encode(kept,stats),indent=2),flush=True)
