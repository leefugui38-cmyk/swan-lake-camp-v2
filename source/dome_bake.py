"""Blender: periodic upper troposphere. Coordinates are metres east/north/up.
No photo or baked colour is projected on the sphere. Bin is read from saved VDB."""
import bpy,openvdb as vdb,numpy as np,pathlib,sys
assert bpy.app.background
folder=pathlib.Path(__file__).resolve().parent/'clouds'
rng=np.random.default_rng(150817)
n,k,pitch,h=512,12,76,4170
y,x=np.mgrid[0:n,0:n].astype('f')/n
def noise(x,y,m):
 a=rng.standard_normal((m,m),dtype='f')
 u=x*m;v=y*m;i=np.floor(u).astype('i');j=np.floor(v).astype('i')
 u=u-i;v=v-j;u=u*u*(3-2*u);v=v*v*(3-2*v)
 return ((1-u)*((1-v)*a[j%m,i%m]+v*a[(j+1)%m,i%m])+u*((1-v)*a[j%m,(i+1)%m]+v*a[(j+1)%m,(i+1)%m])).astype('f')
def sat(a): return np.clip(a,0,1)
# broken patches (3-10km) with a common advective curl and fine granulation
u=x+.024*noise(x,y,6)+.005*noise(x,y,28)+.0015*noise(x,y,90)
v=y+.021*noise(x,y,8)+.004*noise(x,y,30)+.0016*noise(x,y,88)
moist=.74*noise(u,v,5)+.46*noise(u,v,12)+.31*noise(u,v,25)
cell=noise(u,v,46)*.44+noise(x,y,104)*.26+noise(x,y,212)*.16
body=moist+cell
body=(body-np.median(body))/body.std()
for az in [48,68,137,210,300]:
 d=4600/np.tan(np.radians(21));i=int(256+d*np.sin(np.radians(az))/76);j=int(256+d*np.cos(np.radians(az))/76)
 print(az,body[j-28:j+28,i-28:i+28].mean())
base=5.1+.74*noise(u,v,12)+.54*noise(x,y,4)+.28*noise(u,v,52)
width=.64+2.03*sat((body-.04)*.57)+.45*sat(.3+cell)
den=[]
for z in range(k):
 b=body-.16+.16*noise(u,v,105)+.11*noise(x,y,220)
 cap=sat(1-((z-base-.48*cell)/width)**2)
 den.append((.055+.4*sat(.42*b)+.15*sat(.15+cell))*sat(1.6*b)*cap**.82)
den=np.round(np.stack(den).astype('f')*255)/255
g=vdb.FloatGrid();g.gridClass=vdb.GridClass.FOG_VOLUME
g.name='density';g.transform=vdb.createLinearTransform(pitch)
g.transform.postTranslate(((-n/2+.5)*pitch,(-n/2+.5)*pitch,h+pitch*.5))
g.copyFromArray(np.ascontiguousarray(den.T));g.saveFloatAsHalf=True;g.pruneInactive()
def trans(sign):
 c=np.zeros_like(den)
 for dx,dz,w in [(1,0,2),(3,1,3),(6,2,4),(11,3,6),(18,6,8),(27,10,9)]:
  c[:-dz or None]+=np.roll(den[dz:],-sign*dx,axis=2)*w
 return np.exp(-.0035*pitch*c)
def sky(v):return np.exp(-.0035*pitch*(np.cumsum(v[::-1],axis=0)[::-1]-.5*v))
col=np.stack([trans(1),sky(den),trans(-1)],axis=-1);col[den<=0]=0
s=vdb.Vec3SGrid();s.name='color';s.transform=g.transform;s.saveFloatAsHalf=True
s.copyFromArray(np.ascontiguousarray(col.transpose(2,1,0,3)))
path=str(folder/'cirros.vdb');vdb.write(path,grids=[g,s])
b=np.zeros((n,n,k),dtype='f');vdb.read(path,'density').copyToArray(b)
a=np.ascontiguousarray(b.T);assert abs(a-den).max()<.001
np.rint(255*np.stack([a,a*sky(a)],axis=-1)).astype('uint8').tofile(folder/'cirros.bin')
print(g.activeVoxelCount(),g.evalActiveVoxelDim(),g.transform.indexToWorld((0,0,0)),(a.max(axis=0)>.04).mean(),a.max(),a.mean())
