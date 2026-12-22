import bpy,os
from math import sin,cos,tan,radians
from mathutils import Vector
from pathlib import Path
D=bpy.data;src=Path(__file__).resolve().parent
s=bpy.context.scene
out=src.parent/'湖岸风影';out.mkdir(exist_ok=True)
assert bpy.app.background and Path(D.filepath).stem=='桂海晴岚_全天云境'
bpy.context.preferences.filepaths.save_version=0
for file in ['shore_cloud.py','shore_trees.py']:
 exec(compile((src/file).read_text(),str(src/file),'exec'),{'__file__':str(src/file)})
def camera(name,p,az,el,lens):
 c=D.cameras.new(name);c.lens=lens;c.sensor_fit='HORIZONTAL';c.clip_end=45000
 obj=D.objects.new(name,c);D.collections['29 湖岸 · 阔冠与疏枝'].objects.link(obj)
 obj.location=p
 obj.rotation_euler=Vector((sin(radians(az)),cos(radians(az)),tan(radians(el)))).to_track_quat('-Z','Y').to_euler()
 return obj
treeCam=camera('湖岸 · 林缘望北',(27.13,49.56,3.01),338,12,23.5)
leafCam=camera('湖岸 · 叶背透光',(26.65,54.2,2.75),309,34,47)
bend=camera('湖岸 · 北岸疏冠',(104.8,118.3,2.4),133,10,22)
west=camera('湖岸 · 侧光云底',(232,43,2.02),246,19,22)
views={'grove':(treeCam,3633),'twig':(leafCam,2617),'bend':(bend,3633),'low':(s.camera,3633),'drift':(s.camera,3893),'west':(west,4137)}
s.cycles.samples=int(os.getenv('SAMPLES','5'))
s.render.resolution_x=int(os.getenv('SIZE','960'));s.render.resolution_y=round(s.render.resolution_x*9/16)
s.render.resolution_percentage=100
s.cycles.volume_step_rate=float(os.getenv('STEP','1.45'))
s.render.image_settings.file_format='JPEG';s.render.image_settings.quality=96
if not os.getenv('TEST'):
 bpy.ops.file.pack_all()
 assert len(D.volumes)==4 and all(v.packed_file for v in D.volumes)
 s.camera=treeCam;s.frame_set(3633)
 s.render.filepath='//湖岸风影_当前帧.jpg'
 bpy.ops.wm.save_as_mainfile(filepath=str(out/'桂海晴岚_湖岸风影.blend'),compress=True,relative_remap=False)
pics=[]
for name in os.getenv('SHOTS','grove twig').split():
 s.camera,frame=views[name];s.frame_set(frame)
 s.render.filepath=str((Path(os.getenv('W'))/'shore' if os.getenv('TEST') else out)/(name+'.jpg'))
 if not os.getenv('SKIP'):bpy.ops.render.render(write_still=True)
 if not os.getenv('TEST'):
  im=D.images.load(s.render.filepath,check_existing=False)
  im.name='湖岸风影 · '+dict(grove='西岸林缘',twig='叶脉透光',bend='北岸疏冠',low='低云与透光',drift='聚散与风切变',west='暖色云缘')[name]
  im.pack();im.use_fake_user=True;pics.append(im)
if pics:
 s.frame_set(3633);s.camera=treeCam
 for ws in ('云层取景','湖岸建模','云层材质'):
  for a in D.workspaces[ws].screens[0].areas:
   if a.type=='VIEW_3D':a.spaces.active.camera=treeCam
 for a in D.workspaces['渲染留样'].screens[0].areas:
  if a.type=='IMAGE_EDITOR':a.spaces.active.image=pics[0]
 s.render.filepath='//湖岸风影_当前帧.jpg'
 s['版本']='桂海晴岚 · 湖岸风影'
 s['云层']='低云密度重构，四组内嵌 OpenVDB。体积插值、湿度、散射和卷边均可编辑。'
 note=D.texts.new('读我 · 湖岸风影')
 note.write("""桂海晴岚 · 湖岸风影
在「渲染留样」的图像选择器中搜索「湖岸风影」，切换本次拍摄的样张。旧工程的样张也已保留。
在「湖岸建模」中展开第 29 号集合。主干、末端枝梢和叶片使用链接网格，独立编辑前可先复制网格数据。
湖岸 186 棵树与后排 208 棵林带沿用原场景的位置与估算尺寸。取景参考 9807、9823、9831 和 9869 号照片。
切换相机可查看西岸林缘、北岸疏冠和叶背透光。枝叶的颜色和主脉属性在网格的「叶色」与「叶脉」中。
在「低云 · 凝结水滴」材质中查看局部水汽与柔光轮廓。风向在「风场 · 自动或手动」中设置。
时间轴延续按地方太阳时每分钟 4 帧。网页端由桂林民用时间和日期计算太阳位置。网页的风动叶片由着色器驱动。
""")
 for f in ['shore_trees.py','shore_cloud.py','shore_vapor.py','shore_scene.py']:
  D.texts.load(str(src/f),internal=True).use_module=False
 for o in bpy.context.selected_objects:o.select_set(False)
 first=next(o for o in D.collections['29 湖岸 · 阔冠与疏枝'].objects if o.name.startswith('0') and '复叶' in o.name)
 first.select_set(True);bpy.context.view_layer.objects.active=first
 assert all(i.packed_file for i in pics)
 bpy.ops.wm.save_as_mainfile(filepath=str(out/'桂海晴岚_湖岸风影.blend'),compress=True,relative_remap=False)
 print('PACKED',len(pics),s['岸树叶片'],flush=True)
