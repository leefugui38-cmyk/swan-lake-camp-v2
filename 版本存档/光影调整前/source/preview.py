import bpy, pathlib, sys
assert bpy.app.background
s=bpy.context.scene
s.render.engine="CYCLES";s.cycles.samples=int(sys.argv[-1]);s.cycles.use_denoising=True
s.render.resolution_percentage=int(sys.argv[-2])
print("packed check",len(s.objects),len(s.collection.children),len([im for im in bpy.data.images if im.packed_file]),[(im.name,im.filepath) for im in bpy.data.images if im.source=="FILE" and not im.packed_file])
path=pathlib.Path(__file__).resolve().parent.parent/'验收'
for cam in sys.argv[sys.argv.index('--')+1:-2]:
 name,_,hour=cam.partition('@');s.frame_set(1+round(float(hour or 8.5)*240))
 s.camera=bpy.data.objects[name];s.render.filepath=str(path/(cam+'.png'));bpy.ops.render.render(write_still=True)

