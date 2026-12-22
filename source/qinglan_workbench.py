"""Create a separate editable look-development file without changing the source scene."""
from pathlib import Path
import bpy
D=bpy.data
folder=Path(D.filepath).parent
assert Path(D.filepath).name=='桂海晴岚_湖上暮云.blend'
s=bpy.context.scene
s.frame_set(4321)
s.cycles.preview_samples=6
s.cycles.use_preview_denoising=True
s.cycles.preview_denoising_start_sample=1
s.cycles.volume_preview_step_rate=3.1
s.render.preview_pixel_size='2'
s.render.use_border=False
s.camera.data.passepartout_alpha=1.
s.camera.data.show_passepartout=True
s.render.filepath='//晴岚暮云_当前帧.jpg'
s['时间轴说明']='4228 峰顶白云    4293 杏色初现    4321 金顶    4369 云底破碎    4413 云团散尽'
def view(cam,preview=False):
    cam.camera=s.camera
    cam.clip_end=30000.
    cam.clip_start=.09
    cam.region_3d.view_perspective='CAMERA'
    cam.region_3d.view_camera_zoom=17
    cam.region_3d.view_camera_offset=(0.,0.)
    cam.overlay.show_overlays=not preview
    cam.show_gizmo=not preview
    cam.show_region_toolbar=not preview
    cam.show_region_ui=False
    cam.shading.type='SOLID'
    cam.shading.color_type='MATERIAL'
    cam.shading.light='STUDIO'
for old,new in (('Layout','云层取景'),('Modeling','湖岸建模'),('Shading','云层材质'),('Rendering','渲染留样')):
    work=D.workspaces[old]
    for a in work.screens[0].areas:
        if a.type=='VIEW_3D':view(a.spaces.active,old=='Layout')
    work.name=new
pics=[]
for label,file in [('4321  峰后金顶','桂海晴岚_Cycles.jpg'),('4228  午后积云','桂海晴岚_Cycles_白云.jpg'),('4413  云团散尽','桂海晴岚_Cycles_暮色.jpg')]:
    im=D.images.load(str(folder/file))
    im.name=label+'  ·  Cycles'
    im.pack()
    im.use_fake_user=True
    pics.append(im)
for a in D.workspaces['渲染留样'].screens[0].areas:
    if a.type=='IMAGE_EDITOR':
        a.spaces.active.image=pics[0]
        a.spaces.active.show_region_ui=False
bank=D.objects['103° · 暮色积云']
bpy.context.view_layer.objects.active=bank
bank.select_set(True)
notes=D.texts.new('读我 · 桂海晴岚云层')
notes.write("""桂海晴岚｜天鹅湖西岸
在「云层取景」中透过西岸相机看云。切换渲染着色可查看实时 Cycles 预览。按 F12 重新渲染当前帧。
「渲染留样」内置了三张 Cycles 渲染帧。可在图像选择器里按 4228、4321、4413 检索。
「云层材质」用于查看和调整暮色积云材质。体积对象为 103° · 暮色积云。
时间轴用地方太阳时。4228 白云，4293 杏色，4321 金顶，4369 消散，4413 远云消失。
网页使用桂林当地日期和民用时间，采用从同一体积导出的实时数据。两端受光算法有差异。
""")
assert all(v.packed_file for v in D.volumes) and all(i.packed_file for i in pics)
file=folder/'桂海晴岚_云层工作台.blend'
assert not file.exists()
bpy.ops.wm.save_as_mainfile(filepath=str(file),compress=True,relative_remap=False)
print('READY',s.frame_current,s.camera.name,bank.name)

