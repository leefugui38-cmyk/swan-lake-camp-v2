"""Read back packed volumes, controls and sun-time keys, then render a second time of day."""
import bpy, os
from pathlib import Path
s=bpy.context.scene
bank=bpy.data.objects['103° · 暮色积云']
assert len(bpy.data.volumes)==3 and all(v.packed_file for v in bpy.data.volumes)
assert bank.data.grids.load()
assert 'density' in [g.name for g in bank.data.grids]
mat=bank.data.materials[0]
ext=next(n for n in mat.node_tree.nodes if n.label=='消光系数')
for f in (1,1320,3400,3780,4090,4228,4270,4321,4340,4369,4413,4620,5570,5760):
    s.frame_set(f)
    tau=ext.inputs[1].default_value
    print("CHECK",f,round(tau,7),[round(v,3) for v in bank.scale],flush=True)
    assert not any(curve.driver.is_valid==False for curve in bank.animation_data.drivers)
    if f>=4413 or f<2700: assert tau<.000001
    if 4228<=f<=4321: assert tau>.003
for frame,name in [(4228,'白云'),(4413,'暮色')]:
    s.frame_set(frame)
    s.render.resolution_x=1024;s.render.resolution_y=576
    s.cycles.samples=7
    s.render.filepath=str(Path(bpy.data.filepath).parent/('桂海晴岚_Cycles_'+name+'.jpg'))
    bpy.ops.render.render(write_still=True)

