"""Run in an isolated Blender background process. Never overwrite an input .blend."""
import sys, os, gzip, bpy
from pathlib import Path
import numpy as np
from mathutils import Matrix
if not bpy.app.background:
 raise RuntimeError('Use npm run export from the west-bank-07 directory')
home=Path(__file__).resolve().parent
sys.path.insert(0,str(home))
folder=home.parent/'out'/'models'
folder.mkdir(parents=True,exist_ok=True)
stage=bpy.context.scene
stage.frame_set(1)
rigs=sorted((o for o in stage.objects if o.type=='ARMATURE'),key=lambda o:o.name)
if len(rigs)!=2 or any(len(o.data.bones)!=23 for o in rigs):
 raise RuntimeError('Expected both West Bank armatures, with 23 bones each')
male,female=[o.users_collection[0] for o in rigs]
if '--dress-clay' in sys.argv:
 import headskin,outfit
 for g,c in enumerate([male,female]):
  for o in c.objects:
   if o.type!='MESH': continue
   for u in list(o.data.uv_layers):o.data.uv_layers.remove(u)
   (headskin if o['region']=='head' else outfit).finish(o,bool(g))
 bpy.context.view_layer.update()
 stage.frame_set(36)
 bpy.ops.file.pack_all()
 bpy.context.preferences.filepaths.save_version=0
 bpy.ops.wm.save_as_mainfile(filepath=str(folder/'characters.blend'),compress=True,copy=True)
 stage.frame_set(1)
exec(compile((home/'strip.py').read_text(encoding='utf-8'),str(home/'strip.py'),'exec'))
for c,pid,actor,key in [(male,'01','Camper','hero'),(female,'02','Ahe','guest')]:
 export_game(c,pid,actor)
 (folder/(key+'.bin')).write_bytes(gzip.compress((folder/(actor+'.glb')).read_bytes(),compresslevel=6,mtime=0))
