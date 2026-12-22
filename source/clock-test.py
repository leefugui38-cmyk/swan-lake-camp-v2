import bpy,json,math
from pathlib import Path
from mathutils import Vector
assert bpy.app.background
base=Path(__file__).resolve().parent
S=bpy.context.scene
sun=S.objects["日光  /  东升西落"]
birds=[S.objects[f"BlackSwan{i:02}"] for i in range(1,7)]
def read(f):
 S.frame_set(f)
 return [(o.location.copy(),o.matrix_world.to_quaternion()) for o in birds]
report={'每秒帧数':S.render.fps,'首尾帧':[S.frame_start,S.frame_end],'默认帧':S.frame_current,'黑天鹅数':len(birds),'太阳位置':[]}
for h in (0,5.5,6,6.6,8.5,9,12,15,17.4,18,19,22,24):
 read(int(1+240*h));v=sun.matrix_world.to_quaternion()@Vector((0,0,1))
 a=math.pi*(h-6)/12;l=math.radians(25)
 err=(v-Vector((math.cos(a),-math.sin(l)*math.sin(a),math.cos(l)*math.sin(a)))).length
 assert err<.0001,(h,err)
 report['太阳位置'].append({'小时':h,'向东':round(v.x,5),'向北':round(v.y,5),'高度角':round(math.degrees(math.asin(v.z)),2),'日光能量':round(sun.data.energy,4)})
a=read(1);b=read(5761)
report['首尾位置差_m']=max((x[0]-y[0]).length for x,y in zip(a,b))
report['首尾旋转误差']=max(1-abs(x[1].dot(y[1])) for x,y in zip(a,b))
assert report['首尾位置差_m']<.0001
before=read(2041);after=read(2089)
report['2秒内移动_m']=[round((x[0]-y[0]).length,4) for x,y in zip(before,after)]
assert min(report['2秒内移动_m'])>0
report['未打包的外部图片']=[im.name for im in bpy.data.images if im.source=='FILE' and not im.packed_file]
print(report)
(base.parent/'验收/Blender时间与游动.json').write_text(json.dumps(report,ensure_ascii=False,indent=2))
