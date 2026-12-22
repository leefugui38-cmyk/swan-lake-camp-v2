"""Optional inspection panel for the local Blender UI. It stays in this process only."""
from pathlib import Path
import bpy, math
from mathutils import Vector
P=Path(__file__).resolve().parent.parent
views=['西岸 · 观天鹅','西岸 · 草坪望湖','东岸 · 向西观日落','北岸 · 山脊复核','南岸 · 北望主峰','西岸 · 轴测鸟瞰','白屋 · 向北','临水 · 向南','西岸 · 芦苇穗','西岸 · 枝叶','北岸 · 码头','北岸 · 咖啡亭与道路','南岸 · 低栏桥','环湖 · 鸟瞰']
views[:0]=['西岸 · 观云','东岸 · 金色云隙','芦苇岸 · 积云','湖心 · 蓝天','西岸 · 湖上晨光','东岸 · 湖上夕照','沙坑 · 砂面观察']
def west(space):
 space.overlay.show_overlays=False;space.clip_end=25000
 rv=space.region_3d;rv.view_perspective='PERSP'
 rv.view_location=(30,33,1.74);rv.view_distance=46;rv.view_rotation=Vector((-34,16,-21)).to_track_quat('-Z','Y')
def inspect(space,k):
 space.overlay.show_overlays=False
 if k<0:west(space);return
 cam=bpy.data.objects[views[k]]
 space.use_local_camera=True;space.camera=cam
 rv=space.region_3d;rv.view_perspective='CAMERA';rv.view_camera_zoom=10
class SWAN_OT_viewpoint(bpy.types.Operator):
 bl_idname="swan.viewpoint"
 bl_label="切换检查机位"
 bl_options={'INTERNAL'}
 number:bpy.props.IntProperty(default=0)
 def execute(self,context):
  inspect(context.space_data,self.number)
  if self.number>=0:context.scene.camera=bpy.data.objects[views[self.number]]
  if 0<=self.number<7:context.scene.frame_set(1+round((16.1,17.44,15.7,12,6.86,17.42,9)[self.number]*240))
  return {'FINISHED'}
class SWAN_OT_hour(bpy.types.Operator):
 bl_idname='swan.hour'
 bl_label='切换太阳时'
 bl_options={'INTERNAL'}
 minute:bpy.props.IntProperty(default=510)
 def execute(self,context):
  context.scene.frame_set(1+self.minute*4);return {'FINISHED'}
class SWAN_PT_inspect(bpy.types.Panel):
 bl_space_type='VIEW_3D'
 bl_region_type='UI'
 bl_category='天鹅湖'
 bl_label='天鹅湖  /  风动云 · 逆光'
 @classmethod
 def poll(cls,context):
  return '西岸 · 轴测鸟瞰' in context.scene.objects
 def draw(self,context):
  layout=self.layout
  mins=(context.scene.frame_current-1)//4%1440
  layout.label(text='太阳时   %02d:%02d     /    4 分钟一天'%(mins//60,mins%60),icon='LIGHT_SUN')
  row=layout.row(align=True)
  for label,minute in [('晨光',396),('正午',720),('夕照',1044),('夜色',1320)]:
   row.operator('swan.hour',text=label).minute=minute
  row=layout.row(align=True)
  row.operator('screen.animation_play',text='暂停' if context.screen.is_animation_playing else '播放',icon='PAUSE' if context.screen.is_animation_playing else 'PLAY')
  row.operator('swan.hour',text='早晨 08:30').minute=510
  layout.prop(context.scene,'frame_current',text='时间轴')
  wind=bpy.data.objects.get('风场 · 自动或手动')
  if wind:
   box=layout.box()
   box.prop(wind,'["手动风"]',text='手动设置云层风向')
   row=box.column()
   row.enabled=wind['手动风']
   row.prop(wind,'["来向角度"]',text='来向角度 °',slider=True)
   row.prop(wind,'["风速"]',text='风速 m/s',slider=True)
   box.label(text='北 0°  东 90°  南 180°  西 270°')
   box.operator('wm.url_open',text='网页 · 晚霞渐变',icon='URL').url='https://guilin-swan-lake-walk.corallark14.chatgpt.site/#golden'
  layout.operator('wm.url_open',text='打开网页漫步',icon='URL').url=(P/'Web/index.html').as_uri()
  layout.separator()
  col=layout.column(align=True)
  col.scale_y=1.3
  col.operator('swan.viewpoint',text='自由查看西岸',icon='VIEW_PERSPECTIVE').number=-1
  layout.separator()
  col=layout.column(align=True);col.scale_y=1.24
  for i,v in enumerate(views):
   col.operator('swan.viewpoint',text=v,icon='CAMERA_DATA').number=i
  layout.separator()
  layout.label(text='米制场景   /   西岸 60 × 50 m')
  layout.label(text='环湖约 844 m   ·   照片估算')
  layout.prop(context.space_data.overlay,'show_overlays',text='显示网格与物体轮廓')
  layout.prop(context.space_data.shading,'type',text='显示')
def init():
 if bpy.app.background or Path(bpy.data.filepath).resolve()!=(P/'天鹅湖_V1.2_风动云_逆光.blend').resolve():return
 for cl in [SWAN_OT_viewpoint,SWAN_OT_hour,SWAN_PT_inspect]:bpy.utils.register_class(cl)
 screen=bpy.context.screen
 areas=[a for a in screen.areas if a.type=='VIEW_3D']
 ar=max(areas,key=lambda a:a.width*a.height);sp=ar.spaces.active
 bpy.context.scene.render.preview_pixel_size='4'
 sp.shading.type='MATERIAL';sp.shading.use_scene_world=True;sp.shading.use_scene_lights=True
 sp.show_region_ui=True;west(sp);sp.shading.studiolight_background_blur=0.;sp.shading.studiolight_background_alpha=1.;sp.shading.type='RENDERED';inspect(sp,1)
 details={'文件':Path(bpy.data.filepath).name,'场景':bpy.context.scene.name,'对象数':len(bpy.context.scene.objects),'打开帧':bpy.context.scene.frame_current,'结束帧':bpy.context.scene.frame_end,'黑天鹅':sum(o.name.startswith('BlackSwan') for o in bpy.context.scene.objects),'机位':sum(k in bpy.context.scene.objects for k in views)}
 def sidebar():
  try:
   if ar.type!='VIEW_3D':return None
   reg=next(r for r in ar.regions if r.type=='UI')
   reg.active_panel_category='天鹅湖'
   ar.tag_redraw()
   details['侧栏']=reg.active_panel_category
   details['模式']=sp.shading.type;details['打开相机']=sp.camera.name
  except Exception as e:details['视图说明']=str(e)
  try:
   import json
   (P/'验收/风动云/本机视图.json').write_text(json.dumps(details,ensure_ascii=False,indent=2))
  except OSError:pass
  return None
 bpy.app.timers.register(sidebar,first_interval=1.45)
init()
