"""Rebuild the low-cloud VDB and its WebGL representation with Blender."""
import bpy,openvdb as vdb,numpy as np,pathlib
assert bpy.app.background
root=pathlib.Path(__file__).resolve().parent
n,k=512,52
pitch=16
path=str(root/'clouds/cumulus-reed.vdb')
a=np.zeros((n,n,k),dtype='f')
vdb.read(str(root/'clouds/cumulus.vdb'),'density').copyToArray(a)
d=np.ascontiguousarray(a.T)
# Relax voxel corners while preserving dense interiors and isolated scud.
def blur(q,j):
 u=np.roll(q,1,j);v=np.roll(q,-1,j)
 if j==0:u[0]=0;v[-1]=0
 return .24*(u+v)+.52*q
for axis in [0,1,2,1,2]:
 d=blur(d,axis)
rng=np.random.default_rng(802391)
Y,X=np.mgrid[:n,:n].astype('f')
def smooth(x):return x*x*(3.-2.*x)
def plane(m):
 r=rng.standard_normal((m,m),dtype='f')
 x=X*m/n;y=Y*m/n
 i=x.astype('i');j=y.astype('i');f=smooth(x-i);g=smooth(y-j)
 q=(1-f)*((1-g)*r[j,i]+g*r[(j+1)%m,i])+f*((1-g)*r[j,(i+1)%m]+g*r[(j+1)%m,(i+1)%m])
 return q.astype('f')
uplift=.89*plane(17)+.45*plane(37)+.24*plane(75)+.1*plane(154)
drift=plane(11)*.42
den=np.zeros_like(d)
i=Y.astype('i');j=X.astype('i')
for z in range(k):
 # Lower humidity surface undulates but does not displace the whole cap.
 h=np.clip(z-uplift*(.75*np.exp(-((z-7)/9.)**2)+.23)-drift,0,k-1.001)
 b=h.astype('i')
 q=d[b,i,j]+(h-b)*(d[b+1,i,j]-d[b,i,j])
 q*=smooth(np.clip(z/4,0,1))*smooth(np.clip((k-1-z)/4,0,1))
 den[z]=np.clip((q-.009)*1.079,0,1)
den=np.rint(den*255)/255
g=vdb.FloatGrid();g.name='density';g.gridClass=vdb.GridClass.FOG_VOLUME
g.transform=vdb.createLinearTransform(16)
g.transform.postTranslate((-4088,-4088,776))
g.copyFromArray(np.ascontiguousarray(den.T));g.pruneInactive();g.saveFloatAsHalf=True
def trace(s):
 a=np.zeros_like(den)
 for x,z,l in [(1,0,2),(3,1,3),(6,2,4),(11,3,6),(18,6,8),(27,10,9)]:
  a[:k-z]+=np.roll(den[z:],s*x,axis=2)*l
 return np.exp(-a*.009*pitch)
def vertical(q,c):return np.exp(-c*pitch*np.maximum(0.,np.cumsum(q[::-1],0)[::-1]-.5*q))
col=np.stack([trace(-1),vertical(den,.009),trace(1)],-1)
col[den<=0]=0
sky=vdb.Vec3SGrid();sky.name='color';sky.transform=g.transform;sky.saveFloatAsHalf=True
sky.copyFromArray(np.ascontiguousarray(col.transpose(2,1,0,3)))
vdb.write(path,grids=[g,sky])
a.fill(0);vdb.read(path,'density').copyToArray(a)
q=np.ascontiguousarray(a.T);assert abs(q-den).max()<.001
with open(root/'canopy-volume.bin','wb') as out:
 np.rint(255*np.stack([q,q*vertical(q,.012)],-1)).astype('uint8').tofile(out)
 out.write((root/'wind-volume.bin').read_bytes()[q.size*2:])
print('VDB',g.activeVoxelCount(),g.evalActiveVoxelDim(),q.mean(),float(q.max()),flush=True)
del g,sky
