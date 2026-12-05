"""Fit surface Gaussians to person-masked, pose-aligned survey colours and estimated depth.

Run with /tmp/swan360/run tools/build_static_splats.py. Build requires NumPy, SciPy,
OpenCV and ONNX Runtime. Inputs are a registered RGB-D station catalogue, the local
SegFormer B0 ADE20K ONNX model and the V2 park surface assets. Cached semantic masks
are for inference only; no frame imagery or labels are required by the web client.
"""
import argparse
import json
from pathlib import Path
import cv2
import numpy as np
import onnxruntime as ort
from scipy.ndimage import map_coordinates
from scipy.spatial import cKDTree

ROOT = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--survey',type=Path,default=Path('/tmp/swan360'))
parser.add_argument('--model',type=Path,default=Path('/tmp/swan-v2-splat/semantic.onnx'))
parser.add_argument('--cache',type=Path,default=Path('/tmp/swan-v2-static'))
parser.add_argument('--assets',type=Path,default=ROOT/'dist/assets')
parser.add_argument('--prepare',action='store_true',help='Cache view data only')
args = parser.parse_args()
args.cache.mkdir(parents=True,exist_ok=True)
records = json.loads((args.survey/'combined.json').read_text())
extra=json.loads((args.survey/'morephotos.json').read_text())
gps={int(t[4:8]):[(float(t.split()[1])-110.363)*100700,(float(t.split()[2])-25.275)*110850] for t in (args.survey/'meta.txt').read_text().splitlines()}
for r in extra:
    x,y=gps[r['id']]
    records.append(dict(r,x=x,y=y,photo_only=True))

cv2.setNumThreads(1)
rng = np.random.default_rng(617346)
W,H = 560,448
opts = ort.SessionOptions()
opts.intra_op_num_threads=4
opts.inter_op_num_threads=1
network = ort.InferenceSession(str(args.model),sess_options=opts,providers=['CPUExecutionProvider'])


def unit(a):
    return a/np.maximum(1e-9,np.linalg.norm(a,axis=-1,keepdims=True))


def basis(yaw,pitch):
    a,p=np.radians([yaw,pitch])
    return np.float32([[np.cos(a),np.sin(a)*np.cos(p),-np.sin(a)*np.sin(p)],
                       [-np.sin(a),np.cos(a)*np.cos(p),-np.cos(a)*np.sin(p)],
                       [0,np.sin(p),np.cos(p)]])


def masks(image):
    small=cv2.resize(image,(512,512),interpolation=cv2.INTER_AREA).astype('f')/255.
    inputs=(small-np.float32([.485,.456,.406]))/np.float32([.229,.224,.225])
    logits=network.run(None,{network.get_inputs()[0].name:inputs.transpose(2,0,1)[None]})[0][0]
    raw=logits.argmax(0).astype('u1')
    # Exclude people, bicycles, vehicles and their neighbourhood from all class/colour fits.
    person=cv2.dilate(np.uint8(raw==12),cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(11,11)))>0
    moving=cv2.dilate(np.uint8(np.isin(raw,[20,76,80,83,102,116,127])),np.ones((5,5),'u1'))>0
    safe=np.zeros(raw.shape,'u1')
    for k,ids in enumerate(([9,29],[6,11,52,91],[0,1,8,14,25,42,86]),1):
        safe[cv2.erode(np.isin(raw,ids).astype('u1'),np.ones((3,3),'u1'))>0]=k
    safe[person|moving]=0
    return cv2.resize(safe,(image.shape[1],image.shape[0]),interpolation=cv2.INTER_NEAREST),int(person.sum())


def views(rec):
    for yaw in (() if rec.get('photo_only') else (0,90,180,270)):
        yield f"{rec['id']}-{yaw}", basis(yaw,-18),W,H,217.,False
    if not rec.get('videoonly'):
        yield f"{rec['id']}-photo",np.float32(rec['P']),704,528,704*rec['f'],True


def prepare():
    for rec in records:
        p=args.survey/'pano'
        rid=rec['id']
        pano=None
        for key,P,w,h,f,photo in views(rec):
            target=args.cache/(key+'.npz')
            if target.exists():continue
            row,col=np.mgrid[:h,:w]
            dr=unit(np.stack([(col+.5-w/2)/f,np.ones_like(row),(h/2-row-.5)/f],axis=-1)@P.T)
            u=.5+np.arctan2(dr[:,:,0],dr[:,:,1])/(2*np.pi)
            v=.5-np.arcsin(dr[:,:,2])/np.pi
            def sample(im):
                return cv2.remap(im,(u*im.shape[1]-.5).astype('f'),(v*im.shape[0]-.5).astype('f'),cv2.INTER_LINEAR,borderMode=cv2.BORDER_WRAP)
            depth=None if rec.get('photo_only') else sample(np.load(p/f'r{rid}.npy'))
            if photo: image=cv2.resize(cv2.imread(str(p/f'p{rid}.jpg')),(w,h),interpolation=cv2.INTER_AREA)
            else:
                if pano is None:pano=cv2.imread(str(p/f'c{rid}.jpg'))
                image=sample(pano)
            image=image[:,:,::-1].copy()
            labels,excluded=masks(image)
            if depth is None:
                # Independent still photographs have their own optical centre. Run depth on the
                # full image, calibrating the affine inverse-depth prediction on the local turf.
                if not hasattr(prepare,'depth_net'):
                    prepare.depth_net=ort.InferenceSession(str(args.survey/'depth.onnx'),sess_options=opts)
                pix=cv2.resize(image,(560,420),interpolation=cv2.INTER_AREA).astype('f')/255
                inp=(pix-np.float32([.485,.456,.406]))/np.float32([.229,.224,.225])
                pred=cv2.resize(prepare.depth_net.run(None,{'pixel_values':inp.transpose(2,0,1)[None]})[0][0],(w,h))
                optical=dr@P[:,1]
                turf=(np.isin(labels,[1,2]))&(dr[:,:,2]<-.12)&(dr[:,:,2]>-.85)
                if turf.sum()>100:
                    zz=-dr[:,:,2][turf]/(1.72*optical[turf])
                    feat=pred[turf];sel=np.ones(len(feat),bool)
                    for _ in range(3):
                        slope,intercept=np.polyfit(feat[sel],zz[sel],1)
                        delta=abs(feat*slope+intercept-zz)
                        sel=delta<max(.028,np.quantile(delta,.74))
                    depth=1/np.maximum(.001,(pred*slope+intercept)*optical)
                else:
                    depth=np.full(pred.shape,1000.)
                depth=np.clip(depth,0,1200.)

            np.savez(target,labels=labels,rgb=image,depth=np.float16(depth),excluded=excluded)
        print('masked',rid,flush=True)


if __name__=='__main__' and args.prepare:
    prepare()
    raise SystemExit

def read_field():
    park=json.loads((args.assets/'park.json').read_text())
    layout=json.loads((args.assets/'terrain-v2.json').read_text())
    g=park['terrain']; nav=layout['nav']; patch=layout['patch']
    base=np.fromfile(args.assets/'relief-v2.bin','<i2').reshape(g['ny'],g['nx'])*.01
    b=np.fromfile(args.assets/'bunkers-v2.bin','<i2').reshape(2,patch['ny'],patch['nx'])*.01
    raw=(args.assets/'shore-v2.bin').read_bytes()
    count=nav['nx']*nav['ny']
    dry=np.unpackbits(np.frombuffer(raw[2*count:],'u1'),bitorder='little')[:count].reshape(nav['ny'],nav['nx'])
    def lookup(a,grid,x,y):
        return map_coordinates(a,[(y-grid['y'])/grid['step'],(x-grid['x'])/grid['step']],order=1,mode='nearest')
    def height(x,y):
        h=lookup(base,g,x,y)
        hit=(x>=patch['x'])&(x<=patch['x']+(patch['nx']-1)*patch['step'])&(y>=patch['y'])&(y<=patch['y']+(patch['ny']-1)*patch['step'])
        h[hit]=lookup(b[0],patch,x[hit],y[hit])
        return h
    def ground_candidates():
        iy,ix=np.nonzero(dry)
        xy=np.column_stack([nav['x']+ix*nav['step'],nav['y']+iy*nav['step']])+rng.uniform(-.16,.16,(len(ix),2))
        x,y=xy.T
        is_sand=lookup(b[1],patch,x,y)>-.5
        xy=xy[~is_sand];x,y=xy.T
        h=height(x,y)
        dhx=(height(x+.12,y)-height(x-.12,y))/.24
        dhy=(height(x,y+.12)-height(x,y-.12))/.24
        return np.column_stack([x,y,h]),unit(np.column_stack([-dhx,-dhy,np.ones_like(x)]))
    return park,height,ground_candidates


def candidates():
    park,height,ground=read_field()
    ground_xyz,ground_n=ground()
    xyz=[];norm=[];step=[];types=[]
    for group in park['groups']:
        tag=group['tag']
        if tag not in ('road','wall','roof','glass'):continue
        verts=np.fromfile(args.assets/'park.bin','<f4',offset=group['offset'],count=group['vertices']*3).reshape(-1,3)
        verts=verts[:,[0,2,1]];verts[:,1]*=-1
        faces=np.fromfile(args.assets/'park.bin','<u4',offset=group['offset']+group['vertices']*12,count=group['indices']).reshape(-1,3)
        kind=2 if tag=='road' else 3
        spacing=.31 if kind==2 else .125
        a,b,c=verts[faces].transpose(1,0,2)
        cross=np.cross(b-a,c-a)
        area=np.linalg.norm(cross,axis=1)*.5
        normals=unit(cross)
        keep=(area>.003)&((normals[:,2]>.45) if kind==2 else (normals[:,2]>-.55))
        if tag=='roof':
            # Faraway streetlight caps share the Blender roof material.
            keep&=np.mean(verts[faces,2],axis=1)<8
        tri=verts[faces[keep]]
        area=area[keep]; normals=normals[keep]
        ids=rng.choice(len(tri),max(1,int(area.sum()/spacing**2*2.0)),p=area/area.sum())
        bary=rng.random((len(ids),2))
        bary[bary.sum(1)>1]=1-bary[bary.sum(1)>1]
        pt=tri[ids,0]+(tri[ids,1]-tri[ids,0])*bary[:,0,None]+(tri[ids,2]-tri[ids,0])*bary[:,1,None]
        _,unique=np.unique(np.round(pt/(spacing*.86)).astype('i'),axis=0,return_index=True)
        xyz.append(pt[unique]);norm.append(normals[ids][unique])
        step.append(np.full(len(unique),spacing));types.append(np.full(len(unique),kind))
    road=np.concatenate([p for p,t in zip(xyz,types) if t[0]==2])
    near=cKDTree(road[:,:2]).query(ground_xyz[:,:2],k=1)[0]
    ground_xyz,ground_n=ground_xyz[near>.4],ground_n[near>.4]
    # The old artwork puts several stretches of asphalt out of register. Also test observed
    # road colour and depth at independent terrain locations, including junctions. Subsequent
    # two-camera checks and local connected-patch filtering decide which pieces exist.
    xyz.append(ground_xyz.copy());norm.append(ground_n.copy())
    step.append(np.full(len(ground_xyz),.50));types.append(np.full(len(ground_xyz),2))
    xyz.append(ground_xyz);norm.append(ground_n);step.append(np.full(len(ground_xyz),.50));types.append(np.ones(len(ground_xyz)))
    return [np.concatenate(v).astype('f') for v in (xyz,norm,step,types)],height


def project(pos,cam,P,w,h,f):
    v=(pos-cam)@P
    den=np.maximum(.02,v[:,1])
    return w*.5-.5+f*v[:,0]/den,h*.5-.5-f*v[:,2]/den


def tangent_axes(norm):
    ref=np.tile(np.float32([0,0,1]),(len(norm),1))
    ref[abs(norm[:,2])>.85]=[0,1,0]
    u=unit(np.cross(ref,norm))
    return u,unit(np.cross(norm,u))


def collect(pos,norm,spacing,kind,height):
    items=[];view_data=[];dilated=0
    for sid,rec in enumerate(records):
        cam=np.float32([rec['x'],rec['y'],height(np.array([rec['x']]),np.array([rec['y']]))[0]+1.72])
        offs=pos-cam
        ranges=np.linalg.norm(offs,axis=1)
        incidence=-np.sum(offs/np.maximum(.005,ranges[:,None])*norm,axis=1)
        # A minimum incidence avoids large elongated ground projections on the horizon.
        near=np.where((incidence>.025)&(ranges>1.2)&(ranges<np.where(kind==3,57.,38.)))[0]
        if not len(near):continue
        for key,P,w,h,f,photo in views(rec):
            frame=np.load(args.cache/(key+'.npz'))
            labels=frame['labels'];rgb=frame['rgb'];depth=frame['depth'].astype('f')
            dilated+=int(frame['excluded'])
            view_id=len(view_data)
            view_data.append((key,P,w,h,f,cam,photo))
            dx,dy=project(pos[near],cam,P,w,h,f)
            front=(offs[near]@P[:,1]>0)
            hit=front&(dx>=3)&(dx<w-3)&(dy>=3)&(dy<h-3)
            ids=near[hit];u=np.rint(dx[hit]).astype(int);v=np.rint(dy[hit]).astype(int)
            if not len(ids):continue
            # A conservative mesh-seed z-buffer rejects hidden facade/back-of-road samples.
            zs=np.full(((h+4)//5,(w+4)//5),5000.,'f')
            np.minimum.at(zs,(v//5,u//5),ranges[ids])
            nearest=cv2.erode(zs,np.ones((3,3),'u1'))[v//5,u//5]
            observed=depth[v,u]
            ok=(labels[v,u]==kind[ids])&(observed>1.1)&(observed<1000)
            ground=ok&(kind[ids]!=3)&(ranges[ids]<18)&(observed<38)
            gain=np.clip(np.median(ranges[ids][ground]/observed[ground]),.72,1.38) if ground.sum()>20 else 1.
            observed*=gain
            residual=(observed-ranges[ids])
            disagreement=np.abs(np.log(np.maximum(.1,observed)/ranges[ids]))
            ok&=disagreement<np.where(kind[ids]==3,.49,.60)
            ok&=ranges[ids]-nearest<np.where(kind[ids]==3,np.maximum(.48,ranges[ids]*.037),3.3)
            ids=ids[ok];u=u[ok];v=v[ok];diff=disagreement[ok]
            if not len(ids):continue
            # Photographic RGB already includes illumination; retain the exposure of the park.
            col=rgb[v,u]
            weight=(1.5 if photo else 1.)*np.exp(-2.4*diff)*np.sqrt(np.maximum(.04,incidence[ids]))/(1+(ranges[ids]/15)**1.6)
            normal_residual=-residual[ok]*incidence[ids]
            items.append((ids,np.full(len(ids),sid),np.full(len(ids),view_id),weight,col,normal_residual,diff))
    return [np.concatenate(q) for q in zip(*items)],view_data,dilated


def fit(observations,pos,norm):
    count=len(pos)
    ids,station,view,weight,col,dz,error=observations
    # Same pose can have overlapping cutouts and a still photo. Count only the best one per physical station.
    index=np.lexsort((-weight,station,ids))
    pair=ids[index].astype('i8')*(len(records)+1)+station[index]
    sel=index[np.r_[True,pair[1:]!=pair[:-1]]]
    ids,station,view,weight,col,dz,error=[a[sel] for a in observations]
    # Collapse near-coincident still and video optical centres into one physical vantage.
    # Each accepted Gaussian must have at least one pair separated by two metres.
    nobs=np.bincount(ids,minlength=count)
    locations=np.array([[r['x'],r['y']] for r in records])
    baseline=np.zeros(count)
    for dim in (0,1):
        mn=np.full(count,1e5);mx=np.full(count,-1e5)
        np.minimum.at(mn,ids,locations[station,dim]);np.maximum.at(mx,ids,locations[station,dim])
        baseline=np.maximum(baseline,mx-mn)
    nobs[baseline<2.]=np.minimum(nobs[baseline<2.],1)
    robust=weight.copy()
    for _ in range(4):
        density=np.maximum(1e-8,np.bincount(ids,weights=robust,minlength=count))
        colour=np.stack([np.bincount(ids,weights=robust*col[:,c],minlength=count)/density for c in range(3)],axis=1)
        residual=np.sqrt(np.mean((col-colour[ids])**2,axis=1))
        robust=weight/np.maximum(1,residual/17.)
    residual_fit=np.bincount(ids,weights=robust*residual,minlength=count)/np.maximum(1e-8,np.bincount(ids,weights=robust,minlength=count))
    consistency=np.bincount(ids,weights=robust*error,minlength=count)/np.maximum(1e-8,np.bincount(ids,weights=robust,minlength=count))
    # Posterior normal displacement from RGB-D consistency with a strong zero-offset surface prior.
    offset=np.bincount(ids,weights=robust*np.clip(dz,-.4,.4),minlength=count)/(2.5+np.bincount(ids,weights=robust,minlength=count))
    # Prefer a common source across neighbouring coplanar patches for consistent local detail.
    coords=np.column_stack([np.floor(pos/3.0),np.rint(norm*2)]).astype('i')
    _,groups=np.unique(coords,axis=0,return_inverse=True)
    pair=groups[ids].astype('i8')*(view.max()+1)+view
    _,inv=np.unique(pair,return_inverse=True)
    vote=np.bincount(inv,weights=robust)[inv]
    maxvote=np.zeros(groups.max()+1)
    np.maximum.at(maxvote,groups[ids],vote)
    source_score=robust*(.62+vote/np.maximum(.000001,maxvote[groups[ids]]))
    index=np.lexsort((-source_score,ids))
    best=index[np.r_[True,ids[index[1:]]!=ids[index[:-1]]]]
    winner=np.zeros(count,'i');winner[ids[best]]=view[best]
    return colour,nobs,residual_fit,consistency,offset,winner,station,ids


def detail_atlas(positions,normals,steps,colour,winner,view_data):
    # Estimate the in-plane structure tensor and a local view-corrected radiance tile on each surface.
    side=12;cols=256
    atlas=np.zeros((int(np.ceil(len(positions)/cols))*side,cols*side,3),'u1')
    delta=(np.arange(side)+.5)/side*2-1
    dy,dx=np.meshgrid(delta,delta,indexing='ij')
    tang,bitang=tangent_axes(normals)
    angles=np.zeros(len(positions),'f');anis=np.ones(len(positions),'f')
    for viewno in np.unique(winner):
        key,P,w,h,f,cam,_=view_data[viewno]
        src=np.load(args.cache/(key+'.npz'));frame=src['rgb'];mask=src['labels']
        photo=key.endswith('-photo')
        original=cv2.imread(str(args.survey/'pano'/f"{'p' if photo else 'c'}{key.split('-')[0]}.jpg"))[:,:,::-1]
        oh,ow=original.shape[:2]
        for chunk in np.array_split(np.where(winner==viewno)[0],max(1,int(np.ceil(np.sum(winner==viewno)/1000)))):
            # Edges of eroded semantic masks remain excluded in all tile samples.
            def footprint(t1,t2,s1,s2):
                d=t1[:,None,None,:]*dx[None,:,:,None]*s1[:,None,None,None]+t2[:,None,None,:]*dy[None,:,:,None]*s2[:,None,None,None]
                ep=positions[chunk,None,None,:]+d
                u,v=project(ep.reshape(-1,3),cam,P,w,h,f)
                xx=np.clip(np.rint(u).astype(int),0,w-1)
                yy=np.clip(np.rint(v).astype(int),0,h-1)
                ok=(u>0)&(u<w-1)&(v>0)&(v<h-1)&(mask[yy,xx]==kinds_final[chunk].repeat(side*side))
                if photo:
                    tx=(u+.5)*ow/w-.5;ty=(v+.5)*oh/h-.5
                else:
                    dr=unit(ep.reshape(-1,3)-cam)
                    tx=(.5+np.arctan2(dr[:,0],dr[:,1])/(2*np.pi))*ow-.5
                    ty=(.5-np.arcsin(dr[:,2])/np.pi)*oh-.5
                # Sample full-resolution source radiance; the low-resolution copy handles semantics only.
                rgb=original[np.clip(np.rint(ty).astype(int),0,oh-1),np.rint(tx).astype(int)%ow].reshape(len(chunk),side,side,3).astype(float)
                return rgb,ok.reshape(len(chunk),side,side)
            step=steps[chunk]
            raw,ok=footprint(tang[chunk],bitang[chunk],step,step)
            tone=raw@np.array([.213,.715,.072])
            gx=(tone[:,:,2:]-tone[:,:,:-2])*.5;gy=(tone[:,2:]-tone[:,:-2])*.5
            gx=gx[:,1:-1];gy=gy[:,:,1:-1]
            safe=ok[:,1:-1,1:-1]&ok[:,:-2,1:-1]&ok[:,2:,1:-1]&ok[:,1:-1,:-2]&ok[:,1:-1,2:]
            xx=(gx*gx*safe).sum((1,2));yy=(gy*gy*safe).sum((1,2));xy=(gx*gy*safe).sum((1,2))
            angle=.5*np.arctan2(2*xy,xx-yy)+np.pi*.5
            strength=np.sqrt((xx-yy)**2+4*xy**2)/(xx+yy+320.)
            ratio=1+.48*strength
            angles[chunk]=angle;anis[chunk]=ratio
            t1=tang[chunk]*np.cos(angle[:,None])+bitang[chunk]*np.sin(angle[:,None])
            t2=unit(np.cross(normals[chunk],t1))
            raw,ok=footprint(t1,t2,step*1.38*ratio,step*1.38/ratio)
            mean=(raw*ok[:,:,:,None]).sum((1,2))/np.maximum(1,ok.sum((1,2)))[:,None]
            corrected=colour[chunk,None,None,:]+np.clip(raw-mean[:,None,None,:],-52,52)*ok[:,:,:,None]
            rows=(chunk//cols*side)[:,None,None]+np.arange(side)[None,:,None]
            columns=(chunk%cols*side)[:,None,None]+np.arange(side)[None,None,:]
            atlas[rows,columns]=np.round(corrected).clip(0,255).astype('u1')
    cv2.imwrite(str(args.assets/'static-detail-v2.webp'),atlas[:,:,::-1],[cv2.IMWRITE_WEBP_QUALITY,92])
    t1=tang*np.cos(angles[:,None])+bitang*np.sin(angles[:,None])
    return t1,anis,dict(tile=side,cols=cols,width=atlas.shape[1],height=atlas.shape[0])


def run():
    global kinds_final
    prepare()
    (pos,norm,spacing,kind),height=candidates()
    obs,views_meta,dilated=collect(pos,norm,spacing,kind,height)
    colour,nobs,photo_err,depth_err,offset,winner,stations,ob_ids=fit(obs,pos,norm)
    keep=(nobs>=2)&(photo_err<np.where(kind==3,45,36))&(depth_err<np.where(kind==3,.43,.49))
    # Remove isolated claimed road fragments that do not form a surface patch.
    road_ids=np.flatnonzero(keep & (kind==2))
    if len(road_ids):
        neighbours=cKDTree(pos[road_ids,:2]).query_ball_point(pos[road_ids,:2],1.2,return_length=True)
        keep[road_ids[neighbours<5]]=False
    pos,norm,spacing,kinds_final,colour,winner=[a[keep] for a in (pos,norm,spacing,kind,colour,winner)]
    # Keep the inferred skin immediately above opaque backing surfaces so two layers cannot z-fight.
    gap=.024+np.clip(offset[keep]*.36,-.014,.043)
    pos=pos+norm*gap[:,None]
    tilexy=np.floor(pos[:,:2]/20).astype('i')
    # A stable random order per tile gives near-uniform progressive LOD prefixes.
    order=np.lexsort((rng.random(len(pos)),tilexy[:,1],tilexy[:,0]))
    pos,norm,spacing,kinds_final,colour,winner,tilexy=[a[order] for a in (pos,norm,spacing,kinds_final,colour,winner,tilexy)]
    t1,ratio,atlas=detail_atlas(pos,norm,spacing,colour,winner,views_meta)
    confidence=np.clip(nobs[keep][order]/4,0,1)*(1-np.clip(photo_err[keep][order]/80,0,.55))
    body=np.empty((len(pos),22),'u1')
    body[:,:6]=np.rint((pos-np.array([-64.,-192.,-4.]))*100).astype('<u2').view('u1').reshape(-1,6)
    body[:,6:9]=np.int8(np.rint(norm*127)).view('u1')
    body[:,9:12]=np.int8(np.rint(t1*127)).view('u1')
    body[:,12:16]=np.rint(np.column_stack([spacing*1.38*ratio,spacing*1.38/ratio])*1000).astype('<u2').view('u1').reshape(-1,4)
    body[:,16:19]=np.rint(colour).clip(0,255).astype('u1')
    body[:,19]=np.rint((.52+.33*confidence)*255).astype('u1')
    body[:,20]=kinds_final.astype('u1')
    body[:,21]=np.minimum(255,nobs[keep][order]).astype('u1')
    body.tofile(args.assets/'static-splats-v2.bin')
    tiles=[]
    cuts=np.r_[0,np.nonzero(np.any(np.diff(tilexy,axis=0),axis=1))[0]+1,len(pos)]
    for i,j in zip(cuts[:-1],cuts[1:]):
        pts=pos[i:j]
        tiles.append([int(i),int(j-i),*np.round((pts.min(0)+pts.max(0))*.5,2).tolist(),round(float(np.linalg.norm(np.ptp(pts,axis=0))*.5+1),2)])
    np.testing.assert_equal(np.sum([t[1] for t in tiles]),len(pos))
    stats=dict(candidates=len(keep),gaussians=len(pos),grass=int((kinds_final==1).sum()),road=int((kinds_final==2).sum()),
               building=int((kinds_final==3).sum()),maskedSources=len(views_meta),stations=len(records),
               contributingStations=len(np.unique(stations[keep[ob_ids]])),personDilatedMaskCells128=int(dilated),
               pointViewObservations=len(obs[0]),minimumIndependentStations=int(nobs[keep].min()),
               medianIndependentStations=float(np.median(nobs[keep])),medianAbsoluteRgbResidual=round(float(np.median(photo_err[keep])),2),
               positionFromSurfacePriorMeanCm=round(float(np.mean(gap)*100),2),geometryMode='depth-regularised observed skin on registered terrain and mesh priors')
    print(json.dumps(stats,indent=2),flush=True)
    (args.assets/'static-splats-v2.json').write_text(json.dumps(dict(count=len(pos),stride=22,origin=[-64,-192,-4],tiles=tiles,atlas=atlas,stats=stats),separators=(',',':')))
    (ROOT/'tools/static-splats-report.json').write_text(json.dumps(stats,indent=2))


if __name__=='__main__':
    run()
