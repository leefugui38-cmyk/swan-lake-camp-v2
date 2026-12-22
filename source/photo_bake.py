"""Build the east-southeast cloud behind the karst peaks in Blender and read it back for WebGL."""
import bpy,numpy as np,openvdb as vdb,sys
from pathlib import Path
root=Path(__file__).resolve().parent
f=root/'clouds'/'peaks.vdb'
a=np.fromfile(sys.argv[-1],dtype=np.uint8).reshape(112,256,112)
v=a.astype('f')/255.
g=vdb.FloatGrid();g.name='density';g.gridClass=vdb.GridClass.FOG_VOLUME;g.transform=vdb.createLinearTransform(24.)
g.transform.postTranslate((10666-1332,-2440-3060,430.))
g.copyFromArray(np.ascontiguousarray(v.T));g.pruneInactive();g.saveFloatAsHalf=True
def trans(d,axis):
 return np.exp(-.114*(np.cumsum(d,axis=axis)-d*.56))
vis=np.stack([trans(v[:,:,::-1],2)[:,:,::-1],trans(v[::-1],0)[::-1],trans(v,2)],axis=-1)
vis[v==0]=0
l=vdb.Vec3SGrid();l.name='color';l.transform=g.transform;l.saveFloatAsHalf=True
l.copyFromArray(np.ascontiguousarray(vis.transpose(2,1,0,3)))
vdb.write(str(f),grids=[g,l])
print(f,g.activeVoxelCount(),g.evalActiveVoxelDim(),g.transform.indexToWorld((56,128,56)))
z=np.zeros(v.T.shape,dtype='f')
vdb.read(str(f),'density').copyToArray(z)
assert np.max(np.abs(z.T-v))<.002
d=z.T
rg=np.stack([d,d*vis[:,:,:,1]],axis=-1)
np.rint(rg*255.).astype('uint8').tofile(root/'clouds'/'peaks.bin')

