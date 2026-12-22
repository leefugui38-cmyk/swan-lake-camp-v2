"""Assemble capture-wind.cjs output via Blender 5.3 Video Sequence Editor."""
from pathlib import Path
import sys,bpy
assert bpy.app.background
directory=Path(sys.argv[-1])
bpy.ops.wm.read_factory_settings(use_empty=True)
s=bpy.context.scene
r=s.render
r.resolution_x=1440;r.resolution_y=810;r.resolution_percentage=100;r.fps=24
s.view_settings.view_transform='Standard'
files=sorted(directory.glob('????.jpg'))
assert len(files)==1440
strip=s.sequence_editor_create().strips.new_image('天鹅湖 · 网页实机',str(files[0]),1,1)
for f in files[1:]:strip.elements.append(f.name)
strip.frame_final_duration=len(files)
s.frame_start=1;s.frame_end=len(files);s.frame_set(1)
r.image_settings.media_type='VIDEO'
r.image_settings.file_format='FFMPEG'
r.ffmpeg.format='MPEG4';r.ffmpeg.codec='H264';r.ffmpeg.constant_rate_factor='HIGH'
r.filepath=str(Path(__file__).resolve().parent.parent/'实景天光'/'峰后流霞_网页实机.mp4')
bpy.ops.render.render(animation=True)
