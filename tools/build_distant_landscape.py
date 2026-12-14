"""Bake one world-aligned distant landscape from clear views looking across the lake.

Run with Python, Pillow, OpenCV and NumPy. Sector centres are compass bearings in degrees.
Use shore views with an unobstructed skyline, then inspect all joins after a new survey.
"""
import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

assets = Path(__file__).resolve().parents[1] / "dist" / "assets"
survey = assets / "surround"
stations = {s["id"]: s for s in json.loads((survey / "stations.json").read_text())}
# The long western and eastern sweeps each stay within one exposure. The
# southern shot completes the arc where the western camera saw nearby trees.
sectors = [(-40, 9853), (110, 9788), (170, 9816)]
width, height = 4096, 2048
radius, centre_x, centre_n = 1100, 166, -16
yaw = ((np.arange(width) + .5) / width - .5) * 360
lat = (.5 - (np.arange(height) + .5) / height)[:, None] * np.pi
joins = np.array([53., 143., 196.])
out = np.zeros((height, width, 3), np.float32)
for i, (angle, station_id) in enumerate(sectors):
    left, right = joins[i-1], joins[i]
    if i == 0:
        left -= 360
    relative = angle + (yaw - angle + 180) % 360 - 180
    # Equal complementary smoothstep weights within each eight-degree seam.
    t = np.clip(np.minimum(relative-left+4, right-relative+4) / 8, 0, 1)
    weight = t*t*(3-2*t)
    mask = weight > 0
    bearing = np.deg2rad(yaw[mask])
    station = stations[station_id]
    with Image.open(survey / f"{station_id}.webp") as im:
        photo = np.asarray(im.convert("RGB"))
    # Lower hemisphere is never a source of foreground colour or lake texture.
    elev = np.maximum(lat, np.deg2rad(-7))
    x = radius*np.cos(elev)*np.sin(bearing) + centre_x-station["x"]
    n = radius*np.cos(elev)*np.cos(bearing) + centre_n-station["n"]
    y = radius*np.sin(elev)
    u = ((np.arctan2(x,n)/(2*np.pi)+.5)*photo.shape[1]-.5) % photo.shape[1]
    v = np.clip((.5-np.arctan2(y,np.hypot(x,n))/np.pi)*photo.shape[0]-.5,0,photo.shape[0]-1)
    col, row = u.astype(int), v.astype(int)
    u, v = (u-col)[...,None], (v-row)[...,None]
    c1, r1 = (col+1)%photo.shape[1], np.minimum(row+1, photo.shape[0]-1)
    sample = ((1-v)*((1-u)*photo[row,col]+u*photo[row,c1]) +
              v*((1-u)*photo[r1,col]+u*photo[r1,c1]))
    out[:,mask] += sample * weight[mask,None]
# Give the upper sky a single exposure and cloud field across all bearings.
# Only use this sky above the highest photographed skyline at that bearing.
with Image.open(survey / "9853.webp") as im:
    sky = np.asarray(im.convert("RGB").resize((width,height), Image.Resampling.LANCZOS))
elevation = np.rad2deg(lat)
sky_mix = np.clip((elevation-11)/12, 0, 1)
sky_mix = sky_mix*sky_mix*(3-2*sky_mix)
out += (sky-out)*sky_mix[...,None]
# A foreground floodlight in the western capture crosses the skyline. Its mesh
# supplies the correct parallax; fill its narrow photographic footprint offline.
pixels = np.uint8(np.clip(out,0,255))
mask = np.zeros((height,width), np.uint8)
cv2.line(mask, (2673,868), (2662,1055), 255, 6)
cv2.line(mask, (2667,870), (2685,874), 255, 7)
pixels = cv2.inpaint(pixels, mask, 4, cv2.INPAINT_TELEA)
layout = {"centre":[centre_x,2,-centre_n], "radius":radius}
(assets/"distant-landscape.json").write_text(json.dumps(layout)+"\n")
Image.fromarray(pixels).save(assets/"distant-landscape.webp",quality=91,method=5)
