"""Rebuild photo-derived bunker surfaces and dry-land navigation.

Dependencies: numpy, opencv-python, scipy, onnxruntime.
Example: python build_terrain_v2.py /tmp/recon02/decoded /tmp/swan360
The reconstruction folder supplies registered photo poses, EXIF positions, a
Depth Anything ONNX model, and the ring-video fused surface (ground.npz).
"""
import argparse
import json
import re
from pathlib import Path

import cv2
import numpy as np
import onnxruntime as ort
from scipy.ndimage import distance_transform_edt, gaussian_filter, map_coordinates
from scipy.optimize import least_squares

ROOT = Path(__file__).resolve().parents[1]
SAND_WINDOWS = {9789: (40, 335, 680, 475), 9799: (175, 320, 665, 476),
                9796: (165, 294, 530, 374), 9802: (0, 238, 720, 540),
                9801: (0, 310, 325, 540)}
CAMERA_HEIGHT = 1.6
CAMPS = [[49, 10], [114, 104], [270, -127]]


def grid(x, y, xmax, ymax, step):
    return dict(x=x, y=y, nx=round((xmax-x)/step)+1, ny=round((ymax-y)/step)+1, step=step)


def coordinates(g):
    n, x = np.indices((g['ny'], g['nx']), dtype=float)
    return g['x']+g['step']*x, g['y']+g['step']*n


def sample(data, g, x, y):
    return map_coordinates(data.astype(float), [(y-g['y'])/g['step'], (x-g['x'])/g['step']], order=1, mode='nearest')


def pixel_outline(points, g):
    return np.int32(np.rint((points - [g['x'], g['y']]) / g['step']))


def sdf(mask, step):
    inside = mask.astype(bool)
    return (distance_transform_edt(inside)-distance_transform_edt(~inside))*step


def extract(num, photos, pose, gps, network):
    image = cv2.resize(cv2.imread(str(photos/f'IMG_{num}.jpg')), (720, 540), interpolation=cv2.INTER_AREA)
    hue, sat, val = cv2.split(cv2.cvtColor(image, cv2.COLOR_BGR2HSV))
    region = np.zeros(sat.shape, dtype=bool)
    x0, y0, x1, y1 = SAND_WINDOWS[num]
    region[y0:y1, x0:x1] = True
    candidate = (sat < 76) & (val > 122) & region
    clean = cv2.morphologyEx(candidate.astype('uint8'), cv2.MORPH_OPEN, np.ones((5,5), 'uint8'))
    clean = cv2.morphologyEx(clean, cv2.MORPH_CLOSE, np.ones((11,11), 'uint8'))
    contour = max(cv2.findContours(clean, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)[0], key=cv2.contourArea)
    mask = np.zeros_like(clean)
    cv2.drawContours(mask, [contour], 0, 1, -1)
    row, col = np.indices(mask.shape)
    f = pose['f'] * 720
    ray = np.stack([(col+.5-360)/f, np.ones_like(col), (270-row-.5)/f], -1) @ np.array(pose['P']).T
    rgb = cv2.resize(image[:,:,::-1], (560,420), interpolation=cv2.INTER_AREA).astype('float32') / 255
    rgb = (rgb-np.float32([.485,.456,.406])) / np.float32([.229,.224,.225])
    disp = network.run(None, {'pixel_values':rgb.transpose(2,0,1)[None]})[0][0]
    disp = cv2.resize(disp, (720,540))
    dz = ray[:,:,2]
    distance = distance_transform_edt(mask==0)
    ring = (distance>3)&(distance<38)&(hue>24)&(hue<94)&(sat>60)&(dz<-.045)
    predictors = disp[ring][::3]
    targets = -dz[ring][::3] / CAMERA_HEIGHT
    affine = least_squares(lambda p:p[0]*predictors+p[1]-targets, np.polyfit(predictors,targets,1),
                           loss='soft_l1', f_scale=.01).x
    z = CAMERA_HEIGHT + dz/np.maximum(.01, affine[0]*disp+affine[1])
    core = (distance_transform_edt(mask)>10)&candidate
    q = np.quantile(z[core], [.2,.5,.8])
    pts = contour[:,0,:]
    rays = ray[pts[:,1],pts[:,0]]
    projected = gps + rays[:,:2] * CAMERA_HEIGHT / -rays[:,2:]
    return projected, q


def navigation(assets, park, route, g):
    x, n = coordinates(g)
    lake = np.asarray(park['lake'], np.float32)
    water = np.zeros(x.shape, 'uint8')
    cv2.fillPoly(water, [pixel_outline(lake, g)], 1)
    distance = -sdf(water, g['step'])
    boundary = np.zeros_like(water)
    cv2.fillPoly(boundary, [pixel_outline(route, g)], 1)
    road_edges = distance_transform_edt(boundary==0)*g['step']
    allowed = (road_edges <= 6.) & (distance >= 1.3)
    # Existing permanent structures are excluded inside the outer road shoulder.
    allowed &= ~(((x>10)&(x<20)&(n>15)&(n<55)) | ((x>62)&(x<80)&(n>85)&(n<94)))
    _, labels = cv2.connectedComponents(allowed.astype('uint8'), connectivity=4)
    pixel = lambda point: tuple(pixel_outline(np.array(point),g)[::-1])
    main = labels[pixel(CAMPS[0])]
    assert main and all(labels[pixel(p)]==main for p in CAMPS)
    allowed = labels==main
    min_shore = min(cv2.pointPolygonTest(lake, (float(px),float(py)), True)*-1
                    for px, py in zip(x[allowed&(distance<3)], n[allowed&(distance<3)]))
    assert min_shore > .65 and not np.any(water[allowed])
    # At every road marker there must be dry connected ground within road width.
    road_gap = distance_transform_edt(~allowed)*g['step']
    polygon = np.vstack([route, route[:1]])
    route_samples = np.concatenate([np.linspace(a,b,1+int(np.linalg.norm(b-a)*2)) for a,b in zip(polygon,polygon[1:])])
    gaps = [float(road_gap[pixel(p)]) for p in route_samples]
    assert max(gaps)<4.5
    with (assets/'shore-v2.bin').open('wb') as out:
        np.rint(distance*10).astype('<i2').tofile(out)
        np.packbits(allowed.ravel(),bitorder='little').tofile(out)
    return dict(connected_dry_cells=int(allowed.sum()), minimum_exact_water_clearance_m=round(min_shore,2),
                route_samples=len(gaps), maximum_distance_to_dry_route_m=round(max(gaps),2)), allowed, distance


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('photos', type=Path)
    parser.add_argument('reconstruction', type=Path)
    args = parser.parse_args()
    rec = args.reconstruction
    assets = ROOT/'dist/assets'
    park = json.loads((assets/'park.json').read_text())
    route = np.array(json.loads(re.search(r'const route\s*=\s*(\[\[.*?\]\]);', (ROOT/'dist/app.js').read_text()).group(1)))
    nav = grid(-4,-171,324,140,.5)
    patch = grid(17,11,68,65,.25)
    nav_report, allowed, shore = navigation(assets,park,route,nav)
    opts = ort.SessionOptions()
    opts.intra_op_num_threads = 4
    opts.inter_op_num_threads = 1
    network = ort.InferenceSession(str(rec/'depth.onnx'), sess_options=opts)
    poses = {r['id']:r for r in json.loads((rec/'morephotos.json').read_text())}
    poses.update({r['id']:r for r in json.loads((rec/'combined.json').read_text()) if not r.get('videoonly')})
    gps = {int(t[4:8]):np.array([(float(t.split()[1])-110.363)*100700,(float(t.split()[2])-25.275)*110850])
           for t in (rec/'meta.txt').read_text().splitlines()}
    observations = {i:extract(i,args.photos,poses[i],gps[i],network) for i in SAND_WINDOWS}
    x, y = coordinates(patch)
    g = park['terrain']
    gx, gy = coordinates(g)
    base = np.fromfile(assets/'height.bin','<i2').reshape(gx.shape)/100
    # Remove V1's two assumed oval depressions where the new photo estimate replaces them.
    correction = np.zeros_like(gx)
    for cx,cy,a,b,theta in [(42,23,9.1,6.3,.38),(48,50,9.2,5.2,-.46)]:
        dx,dy = gx-cx,gy-cy
        q = ((dx*np.cos(theta)+dy*np.sin(theta))/a)**2 + ((-dx*np.sin(theta)+dy*np.cos(theta))/b)**2
        correction += .5*np.maximum(0,1-q/1.48)
    # Conservative high-frequency relief from the ring-video fused surface, faded near roads and water.
    verts = np.load(rec/'ground.npz')['v']
    cols = len(np.unique(verts[:,0]))
    source = verts[:,2].reshape(-1,cols)
    source_grid = dict(x=float(verts[0,0]),y=float(verts[0,1]),step=float(verts[1,0]-verts[0,0]))
    relief = sample(source-gaussian_filter(source,4), source_grid,gx,gy)
    road = np.zeros(gx.shape,'uint8')
    cv2.polylines(road,[pixel_outline(route,g)],True,1,3)
    attenuation = np.clip((distance_transform_edt(road==0)*g['step']-3)/5,0,1)
    attenuation *= np.clip((sample(shore,nav,gx,gy)-1)/4,0,1)
    attenuation *= sample(allowed,nav,gx,gy)
    base = np.rint(100*(base + attenuation * .28 * np.clip(relief,-.4,.4)))/100
    np.rint(100*base).astype('<i2').tofile(assets/'relief-v2.bin')
    original = sample(base,g,x,y)
    edge = np.minimum.reduce([x-x.min(),x.max()-x,y-y.min(),y.max()-y])
    fade = np.clip(edge/2,0,1)
    height = original + sample(correction,g,x,y)*fade
    ds = []
    report = {}
    for name, views, depth_views in [('south',[9789,9799],[9789,9799]), ('north',[9796],[9796,9802,9801])]:
        # Complete outlines supply footprints. Recentre the repeated south views to suppress EXIF jitter.
        centres = [np.median(observations[i][0],axis=0) for i in views]
        centre = np.mean(centres,axis=0)
        distances = []
        for num, origin in zip(views,centres):
            outline = pixel_outline(observations[num][0]-origin+centre,patch)
            area = np.zeros(x.shape,'uint8')
            cv2.fillPoly(area,[outline],1)
            distances.append(sdf(area,patch['step']))
        d = gaussian_filter(np.mean(distances,axis=0),.65)
        # Cropped views have incomplete grass rims. Weight them below the complete north view.
        weights = [1,1] if name=='south' else [1,.15,.15]
        depth = float(np.average([max(.025,-observations[i][1][0]) for i in depth_views],weights=weights))
        depth = min(depth,.32)
        profile = np.clip(d/max(.25,np.quantile(d[d>0],.88)),0,1)
        height += .025*np.exp(-((d+.12)/.32)**2) - depth*(profile**.84)
        ds.append(d)
        px,py = pixel_outline(centre,nav)
        assert allowed[py,px]
        report[name] = dict(outline_photos=views,depth_photos=depth_views, centre_m=centre.round(2).tolist(),
                            area_m2=round(float(np.sum(d>0)*patch['step']**2),2), estimated_depth_m=round(depth,2))
    with (assets/'bunkers-v2.bin').open('wb') as out:
        np.rint(100*height).astype('<i2').tofile(out)
        np.rint(100*np.clip(np.maximum.reduce(ds),-5,5)).astype('<i2').tofile(out)
    # Native grain from a clean interior patch of IMG_9802. Mirroring gives continuous tile edges.
    photo = cv2.imread(str(args.photos/'IMG_9802.jpg'))
    h,w = photo.shape[:2]
    cut = photo[int(390*h/540):int(476*h/540), int(254*w/720):int(340*w/720)]
    cut = cv2.resize(cut,(256,256),interpolation=cv2.INTER_AREA)
    tile = np.concatenate([cut,cut[:,::-1]],axis=1)
    cv2.imwrite(str(assets/'bunker-sand-v2.webp'),np.concatenate([tile,tile[::-1]]),[cv2.IMWRITE_WEBP_QUALITY,91])
    (assets/'terrain-v2.json').write_text(json.dumps(dict(nav=nav,patch=patch)))
    checks = dict(bunkers=report, navigation=nav_report, camera_height_prior_m=CAMERA_HEIGHT,
                  photo_rim_relative_height_quantiles_m={i:v[1].round(3).tolist() for i,v in observations.items()})
    (ROOT/'tools/terrain-report.json').write_text(json.dumps(checks,indent=2))
    print(json.dumps(checks,indent=2))


if __name__ == '__main__':
    main()
