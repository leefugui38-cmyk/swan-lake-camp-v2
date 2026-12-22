"""Re-render the existing 68° view from the packed lake project, without modifying its scene."""
import bpy
from pathlib import Path
s=bpy.context.scene
assert bpy.app.background
s.camera=next(o for o in s.objects if o.type=='CAMERA' and '全天云境 068°' in o.name)
s.frame_set(3633)
s.render.engine='CYCLES'
pref=bpy.context.preferences.addons['cycles'].preferences
if any(t[0]=='METAL' for t in pref.get_device_types(bpy.context)):
 pref.compute_device_type='METAL';pref.refresh_devices()
 for dev in pref.devices:dev.use=dev.type=='METAL'
 if any(dev.use for dev in pref.devices):s.cycles.device='GPU'
s.cycles.volume_step_rate=1.0
s.cycles.use_denoising=True
s.cycles.samples=24
s.cycles.use_adaptive_sampling=False
s.render.resolution_x=1920;s.render.resolution_y=1080;s.render.resolution_percentage=100
s.render.image_settings.file_format='PNG'
s.render.image_settings.color_depth='16'
s.render.filepath=str(Path(__file__).resolve().parent.parent/'云光精修'/'桂海晴岚_低云_Cycles.png')
print('REFERENCE',s.camera.name,s.cycles.device,s.render.filepath,flush=True)
bpy.ops.render.render(write_still=True)
