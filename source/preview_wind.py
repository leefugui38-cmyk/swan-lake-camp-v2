import bpy, pathlib, sys
assert bpy.app.background
s=bpy.context.scene
s.render.engine="CYCLES";s.cycles.samples=int(sys.argv[-1]);s.cycles.use_denoising=True
s.render.resolution_percentage=int(sys.argv[-2])
print("packed check",len(s.objects),len(s.collection.children),len([im for im in bpy.data.images if im.packed_file]),[(im.name,im.filepath) for im in bpy.data.images if im.source=="FILE" and not im.packed_file])
path=pathlib.Path(__file__).resolve().parent.parent/'验收/风动云'
prefs=bpy.context.preferences.addons['cycles'].preferences
try:
 prefs.compute_device_type='METAL';prefs.get_devices()
 for d in prefs.devices:d.use=d.type=='METAL'
 if any(d.use for d in prefs.devices):s.cycles.device='CPU'
except Exception as e:print(e)
print('device',s.cycles.device)
for cam in sys.argv[sys.argv.index('--')+1:-2]:
 name,_,hour=cam.partition('@');s.frame_set(1+round(float(hour or 8.5)*240))
 print('offset',s.frame_current,bpy.data.objects['积云 · 风向平移'].location[:]);s.camera=bpy.data.objects[name];s.render.filepath=str(path/(cam+'.png'));bpy.ops.render.render(write_still=True)

