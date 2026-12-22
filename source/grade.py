# Curved road profile from photo/video-derived transects. Smooth tangents at loop closure.
sections=np.load(base/'road.npy')[:477,2:4,:]
profile=sections.mean(axis=1)
y0=profile[:,1];west=smooth(-4,9,y0)*(1-smooth(53,66,y0))*(np.arange(len(y0))<52)
profile[:,0]=lerp(profile[:,0],road(y0),west)
# Smooth but retain the underlying local rises. The profile is in metres.
profile[:,2]-=.041
profile[:,2]=lerp(profile[:,2],2.094,.87*gauss(profile[:,0],y0,21.6,32.5,2.4,2.5))
# Straight short deck spanning the edge of the southern cove
profile[329:337]=np.linspace(profile[329],profile[336],8)
spline=[]
for k in range(len(profile)):
 a,b,c,d=(profile[(k+t)%len(profile)]for t in [-1,0,1,2])
 for u in [0,.25,.5,.75]:spline.append(b+.5*u*((c-a)+u*((2*a-5*b+4*c-d)+u*(3*(b-c)+d-a))))
path=np.array(spline);tang=np.roll(path,-1,0)[:,:2]-np.roll(path,1,0)[:,:2]
tang/=np.linalg.norm(tang,axis=1)[:,None];right=tang[:,[1,0]]*[1,-1]
# The original stations are irregular. Integrate a periodic Gaussian in metres,
# weighting by the Voronoi length of each sample. This also smooths the loop seam.
ds_xy=np.linalg.norm(np.roll(path,-1,axis=0)[:,:2]-path[:,:2],axis=1)
stations=np.r_[0,np.cumsum(ds_xy[:-1])]
def filter_profile(values,sigma):
 result=np.empty_like(stations)
 arc=np.r_[stations-ds_xy.sum(),stations,stations+ds_xy.sum()]
 quadrature=np.tile(.5*(ds_xy+np.roll(ds_xy,1)),3)
 samples=np.tile(values,3)
 for k,station in enumerate(stations):
  lo,hi=np.searchsorted(arc,station+np.array([-4,4])*sigma)
  w=np.exp(-.5*((arc[lo:hi]-station)/sigma)**2)*quadrature[lo:hi]
  result[k]=np.dot(w,samples[lo:hi])/w.sum()
 return result
# Blend each approach into the level bridge after spline evaluation. No
# Catmull-Rom overshoot or artificial low approach control points.
bridge_start,bridge_end=329*4,336*4
dist_bridge=np.maximum(stations[bridge_start]-stations,stations-stations[bridge_end])
approach=smooth(0,10.5,dist_bridge)
path[:,2]=lerp(.61,filter_profile(path[:,2],1.45),approach)
# Section 2 is on the right, 3 on the left. Retain signed terrain bias but
# limit the cross slope of the wearing course. The bridge slab has no roll.
span=sections[:,0]-sections[:,1]
assert np.all(np.sum(span[:,:2]*right[::4],axis=1)>0)
cross=np.interp(stations,stations[::4],span[:,2]/np.linalg.norm(span[:,:2],axis=1),period=ds_xy.sum())
crossfall=np.round(.015*np.tanh(filter_profile(cross,3.)/.015)*approach,7)
meta['crossfall']=crossfall.tolist()
meta.update(roadWidth=2.64,curbInner=1.29,curbOuter=1.443)
# Lower dry shore and water to shared zero. Lake skin overhang is buried inside the berm.
bankGrid=np.fromfile(base/'shore-v2.bin','<i2',count=657*623).reshape(623,657)/10
bg=interp(bankGrid,(X+4)*2,(Y+171)*2)
bl=smooth(-15,0,Y)*(1-smooth(63,72,Y))*(1-smooth(69,77,X))
bg=lerp(bg,SH,bl)
Z=lerp(Z,np.where(bg>0,.19*bg,.34*np.maximum(bg,-6)),(1-smooth(1,4,bg))*(1-bl))
Z=np.where(bg<-.2,np.minimum(Z,.19*bg),Z)
SH=bg
# Level the northern service terrace and its walkway.
def terrace(x,y,rx,ry,z,edge):
 global Z
 d=np.maximum(abs(X-x)-rx,abs(Y-y)-ry)
 Z=lerp(z,Z,smooth(0,edge,d))
terrace(72,90.6,9.9,4.9,.81,2.4);terrace(63,95,5.9,4,.82,2)
# Project every grid point onto its nearest SEGMENT, not the nearest
# station. The surface thus follows both the longitudinal and the transverse
# grade continuously. Blend back to the photo-derived lawn beyond the curb.
near=np.full_like(Z,99);target=Z.copy()
for i,(x,y,z) in enumerate(path):
 j=(i+1)%len(path)
 nx,ny,nz=path[j]
 dx,dy=nx-x,ny-y
 r=np.s_[ys.searchsorted(min(y,ny)-5.5):ys.searchsorted(max(y,ny)+5.5),
         xs.searchsorted(min(x,nx)-5.5):xs.searchsorted(max(x,nx)+5.5)]
 ax,ay=X[r]-x,Y[r]-y
 t=np.clip((ax*dx+ay*dy)/(dx*dx+dy*dy),0,1)
 d=np.hypot(ax-t*dx,ay-t*dy)
 u=np.clip((ax*dy-ay*dx)/ds_xy[i],-2.2,2.2)
 q=lerp(z,nz,t)+u*lerp(crossfall[i],crossfall[j],t)
 nearer=d<near[r]
 near[r][nearer]=d[nearer]
 target[r][nearer]=q[nearer]
# Keep a continuous support under the road even in the 1.65m outer grid.
# Protect the sand depressions and the shallow shore beyond the road bed.
weight=smooth(2.15,5.4,near)
weight=np.maximum(weight,smooth(2.15,3.0,near)*(1-smooth(.1,1.9,SH)))
weight=np.maximum(weight,smooth(-1.1,-.2,SD))
Z=lerp(target,Z,weight)
# Soften the rectangular foundation's cut into the sloping lawn north of
# the western gallery (IMG_9804). Work only on the quarter-metre grid and
# keep the deck, the interior of the ring and the road bed untouched.
lawn=np.s_[ys.searchsorted(30):ys.searchsorted(60),xs.searchsorted(10):xs.searchsorted(34)]
lx,ly=X[lawn],Y[lawn]
kernel=np.exp(-.5*(np.arange(-14,15)*.25/1.25)**2)
kernel/=kernel.sum()
def soften(line):
 return np.convolve(np.pad(line,14,mode='edge'),kernel,'valid')
slope=np.apply_along_axis(soften,0,np.apply_along_axis(soften,1,Z[lawn]))
fade=smooth(16.8,18.9,lx)*smooth(34,39,ly)*(1-smooth(53,57,ly))
fade*=smooth(1.65,2.7,near[lawn])*(1-smooth(-2,-1,lx-road(ly)))
Z[lawn]=lerp(Z[lawn],slope,fade)
# Match the 115mm rise of the lowest tread at the gallery foot.
landing=np.maximum(abs(X-19.15)-.6,abs(Y-32.5)-1.1)
Z=lerp(Z,2.10,(1-smooth(0,1.0,landing))*smooth(1.55,2.2,near))
# Deck crossing: cut a short inlet below the road, without extending it across the lake.
notch=np.maximum(abs(X-215.18)-2.75,abs(Y+141.45)-5.4)
Z=lerp(-.48,Z,smooth(0,1.8,notch))
# Bring water beneath the full wooden pier and extend the small pond visible beyond the south bridge.
apron=np.maximum(np.abs(X-76.1)-9, np.abs(Y-75.6)-4.65)
Z=lerp(-.65,Z,smooth(0,2.6,apron))
pond=((X-215.8)/10.1)**2+((Y+151.5)/4.75)**2
Z=lerp(-.68,Z,smooth(.48,1.2,pond))
SH=np.where((apron<3)|(pond<2)|(notch<1.6),Z*3.8,SH)
meta['axes']=[xs.tolist(),ys.tolist()]
meta['path']=np.round(path,6).tolist()
meta['bridgeRange']=[bridge_start,bridge_end]
(base/'terrain.bin').write_bytes(np.rint(Z*1000).astype('<i2').tobytes())
with (out/'验收/环湖道路中线.csv').open('w',encoding='utf-8-sig') as fp:
 writer=csv.writer(fp);writer.writerow(['序号','累计里程_m','东向X_m','北向Y_m','路面Z_m','纵坡_%','南岸桥面','横坡_右高为正_%'])
 length=0
 for i in range(len(path)+1):
  k=i%len(path);v=path[(k+1)%len(path)]-path[k]
  writer.writerow([i,round(float(length),3),*np.round(path[k]+[0,0,.038],4),round(100*v[2]/np.linalg.norm(v[:2]),2),int(bridge_start<=k<=bridge_end),round(float(100*crossfall[k]),4)])
  length+=np.linalg.norm(v)

