# Destructive reduction in a disposable session; never save this over .blend.
def export_game(c,pid,actor):
 layer=bpy.context.view_layer
 rig=next(o for o in c.objects if o.type=='ARMATURE')
 rig.animation_data_clear();rig.location=(0,0,0);rig.rotation_euler=(0,0,0)
 for b in rig.pose.bones:b.matrix_basis=Matrix.Identity(4)
 bpy.ops.object.select_all(action='DESELECT')
 choices=[]
 for o in list(c.objects):
  if o.type!='MESH':continue
  k=o['region'];label=o.name
  if k.startswith('hand'):continue
  if any(h in label for h in ['明线针脚','眉丝','齿牙','压线','表盘刻度','面颊及耳后碎发','扭转散束','交错发脚','梳向与分缕','走线','链边密缝','帽口抽绳','鞋带孔','前裆门襟','针织领口','风帽下缘']):continue
  q=.135
  if k=='head':
   q=.15 if '头颅与面部' in label else .137 if ('帽' in label or '发' in label or '马尾' in label) else .219
  elif k.startswith('hand'):q=.145
  elif k.startswith('boot'):q=.188
  elif k=='pants':q=.18
  elif '冲锋衣' in label:q=.212
  elif '连肩衣袖' in label:q=.192
  elif k=='neck':q=.16
  if len(o.data.loop_triangles)<940:q=.32
  for mod in list(o.modifiers):o.modifiers.remove(mod)
  if len(o.data.loop_triangles)>66:
   dec=o.modifiers.new('保轮廓减面','DECIMATE');dec.ratio=q;dec.use_collapse_triangulate=True
  choices.append(o)
  o.select_set(True)
 layer.objects.active=choices[0]
 bpy.ops.object.convert(target='MESH')
 bpy.ops.object.join()
 target=layer.objects.active
 target.name=actor+'_Trail'
 target.data.name=actor+'_Shell'
 if target.data.validate(clean_customdata=True):print('CLEANED',actor)
 pts=np.empty(len(target.data.vertices)*3,dtype=np.float32)
 target.data.vertices.foreach_get('co',pts)
 x,z=pts[::3],pts[2::3]
 for side in [1,-1]:
  sole=(x*side>0)&(z<.01)
  z[sole]-=z[sole].min()*np.clip(1.3-z[sole]/.007,0,1)
 target.data.vertices.foreach_set('co',pts)
 target.data.update()
 bpy.ops.object.vertex_group_normalize_all(lock_active=False)
 assert not target.data.validate()
 print('WEIGHTS',actor,max(abs(sum(g.weight for g in v.groups)-1) for v in target.data.vertices),flush=True)
 target.parent=rig
 mod=target.modifiers.new('骨骼','ARMATURE');mod.object=rig
 rig.select_set(True);rig.name=actor+'_Rig';layer.objects.active=rig
 print('GAME',actor,len(target.data.loop_triangles),len(target.data.vertices),len(target.material_slots),flush=True)
 bpy.ops.export_scene.gltf(filepath=str(folder/(actor+'.glb')),export_format='GLB',use_selection=True,export_animations=False,export_yup=True,export_texcoords=True,export_vertex_color='MATERIAL',export_skins=True,export_materials='EXPORT',export_cameras=False,export_lights=False)
