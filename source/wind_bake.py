"""Run in Blender with -- <banks.raw>. Construct the two world-space media. Web export
reads *back from OpenVDB* so it has the same density distribution as the editable model."""
import bpy, openvdb as vdb, numpy as np, sys, pathlib
assert bpy.app.background
root=pathlib.Path(__file__).resolve().parent
folder=root/'clouds';folder.mkdir(exist_ok=True)
with open(sys.argv[-1],'rb') as src,open(root/'wind-volume.bin','wb') as web:
 for title,n,k,pitch,h in [('cumulus',512,52,16,768),('altus',384,14,40,2230)]:
  a=np.fromfile(src,dtype='uint8',count=k*n*n).reshape(k,n,n)
  g=vdb.FloatGrid();g.gridClass=vdb.GridClass.FOG_VOLUME
  g.name='density';g.transform=vdb.createLinearTransform(pitch)
  g.transform.postTranslate(((-n/2+.5)*pitch,(-n/2+.5)*pitch,h+pitch*.5))
  g.copyFromArray(np.ascontiguousarray(a.T,dtype='f')/255.);g.saveFloatAsHalf=True
  g.pruneInactive()
  # Pack directional visibility for native sun relighting. Integrate shallow light
  # through neighbouring lobes including higher voxels as it moves to the horizon.
  den=a.astype('f')/255
  def transmission(sign):
   top=np.zeros_like(den)
   for dx,dk,span in [(1,0,2),(3,1,3),(6,2,4),(11,3,6),(18,6,8),(27,10,9)]:
    if dk>=k:continue
    top[:k-dk]+=np.roll(den[dk:],-sign*dx,axis=2)*span
   return np.exp(-.009*pitch*top)
  tz=np.exp(-.009*pitch*(np.cumsum(den[::-1],axis=0)[::-1]-den*.7))
  col=np.stack([transmission(1),tz,transmission(-1)],axis=-1)
  col[den<=0]=0
  sky=vdb.Vec3SGrid();sky.name='color';sky.transform=g.transform;sky.saveFloatAsHalf=True
  sky.copyFromArray(np.ascontiguousarray(col.transpose(2,1,0,3)))
  path=str(folder/(title+'.vdb'));vdb.write(path,grids=[g,sky]);del sky,den,col,tz
  b=np.zeros((n,n,k),dtype='f');vdb.read(path,'density').copyToArray(b)
  v=np.ascontiguousarray(b.T)
  assert np.max(np.abs(v*255.-a))<.5
  print(title,g.activeVoxelCount(),g.evalActiveVoxelDim(),g.transform.indexToWorld((0,0,0)),float(np.mean(v.max(axis=0)>.08)))
  # Premultiplied skylight from above, for fast interpolation through empty space.
  tau=np.maximum(0.,np.cumsum(v[::-1],axis=0)[::-1]-v*.50)*pitch*(.012 if title=='cumulus' else .004)
  light=v*np.exp(-tau)
  rg=np.stack([v,light],axis=-1)
  np.rint(rg*255).astype('uint8').tofile(web)
  del g
 assert not src.read(1)
