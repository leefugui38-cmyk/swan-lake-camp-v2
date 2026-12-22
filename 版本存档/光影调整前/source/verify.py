import bpy,json,numpy as np, math
from pathlib import Path
from mathutils.bvhtree import BVHTree
from mathutils import Vector
assert bpy.app.background
base=Path(__file__).resolve().parent;out=base.parent
data=json.loads((base/'scene.json').read_text())
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(out/'Web'/'WestBank.glb'))
obs=[o for o in bpy.context.scene.objects if o.type=='MESH']
p=np.array(data['path'])
def mesh(n):
 o=next(o for o in obs if n in o.name);print(o.name,len(o.data.vertices),o.location)
 return BVHTree.FromObject(o,bpy.context.evaluated_depsgraph_get())
g=mesh('Ground');a=mesh('03_Asphalt')
def hit(b,x,y):
 v,_,_,_=b.ray_cast((x,y,15),(0,0,-1),60)
 return v.z if v is not None else -90.
d=np.roll(p,-1,0)-p
t=np.linalg.norm(d[:,:2],axis=1)
stations=p+d*.5
worst=[];missing=[];obstruct=[];grade=100*d[:,2]/t
for i,((x,y,z),(dx,dy,_)) in enumerate(zip(stations,d)):
 for k in [-1.25,-.8,0,.8,1.25]:
  u=x+k*dy/t[i];v=y-k*dx/t[i];r=hit(a,u,v);q=hit(g,u,v)
  if r< -5:missing.append((i,k))
  else:worst.append((r-q,i,k,r,q))
 for u,v,r in data['trees']:
  if math.hypot(x-u,y-v)<r+1.095:obstruct.append((i,u,v))
 for l,b,h,f in data['blocks']:
  if l-1.08<x<h+1.08 and b-1.08<y<f+1.08:obstruct.append((i,l,b))
worst.sort();crash=[a for a in worst if a[0]<=0]
print('obstructions',obstruct[:8],'worst',worst[:7],'missing',missing[:6])
print('grade extrema',grade.max(),grade.min(),np.argmax(grade),np.argmin(grade))
report={'GLB_网格对象数':len(obs),'三角形数':sum(len(o.data.loop_triangles) for o in obs),'断面数':len(p),'环路水平长度_m':round(t.sum(),3),'环路空间长度_m':round(np.linalg.norm(d,axis=1).sum(),3),'桥面长度_m':round(t[1316:1344].sum(),3),'路面相对水面高度范围_m':[p[:,2].min()+.038,p[:,2].max()+.038],'纵坡范围_%':[round(grade.min(),2),round(grade.max(),2)],'路面竖直射线采样数':len(p)*5,'未击中沥青路面':len(missing),'地形高于路面':len(crash),'最小净空_m':round(worst[0][0],4),'中线左右1.08米内树干与建筑物入侵样本数':len(obstruct)}
print(report)
(out/'验收/网格检查.json').write_text(json.dumps(report,ensure_ascii=False,indent=2))

