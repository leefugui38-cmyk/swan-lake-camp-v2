"""Measure per-column borders in the original 8192×4096, top-down projection.
The serialized values are pixel-edge positions, before the scene's horizon offset.
No photograph is resampled or written.  Run with numpy and Pillow.
"""
from pathlib import Path
import numpy as np
from PIL import Image
import json

TOP = 1730
ROOT = Path(__file__).resolve().parent
# Anchors checked in the four quadrants in north-sky.jpg, x relative to
# quadrant, y relative to TOP. Guide the contour around overlapping crags.
sectors = [
[(0,218),(5,218),(27,201),(60,221),(86,225),(99,224),(119,212),(139,203),
 (174,181),(203,170),(226,192),(250,185),(271,176),(284,183),(300,187),
 (311,200),(325,240),(338,236),(347,218),(362,214),(382,230),(394,232),
 (407,216),(427,216),(450,246),(475,225),(506,243),(518,245),(534,242),
 (541,229),(562,241),(587,240),(598,237),(628,209),(671,194),(710,203),(775,237),(805,226),(830,226),(842,209),
 (856,185),(869,237),(880,241),(895,226),(904,212),(915,191),(927,181),
 (940,185),(954,177),(969,188),(981,220),(996,240),(1023,238),(1057,234),(1103,216),
 (1157,239),(1184,236),(1203,204),(1238,210),(1252,237),(1298,241),
 (1309,237),(1328,191),(1338,180),(1372,183),(1397,185),(1410,217),(1418,244),
 (1451,243),(1510,241),(1553,233),(1600,244),(1692,244),(1715,233),(1763,245),
 (1868,248),(1940,247),(2020,248),(2047,250)],
[(0,250),(127,250),(140,229),(174,208),(196,231),(223,212),(260,234),(291,244),
 (319,216),(340,232),(375,253),(397,224),(416,176),(434,103),(451,86),(467,80),
 (494,96),(515,84),(536,78),(550,88),(570,124),(579,128),(602,166),(609,197),
 (641,229),(661,260),(679,273),(691,266),(706,242),(719,236),(743,247),(759,244),
 (783,259),(823,235),(875,203),(886,207),(910,165),(922,161),(931,141),(952,135),
 (962,111),(974,118),(990,86),(1007,65),(1039,50),(1066,54),(1080,65),
 (1104,84),(1138,121),(1155,144),(1177,185),(1200,202),(1233,246),(1275,226),
 (1308,234),(1322,211),(1349,190),(1363,197),(1386,228),(1399,257),(1436,287),
 (1459,252),(1484,251),(1503,284),(1517,280),(1546,245),(1566,273),(1588,287),
 (1640,284),(1686,290),(1724,267),(1760,288),(1783,273),(1810,277),(1838,270),
 (1863,288),(1889,327),(2047,327)],
[(0,327),(7,318),(28,280),(64,252),(81,247),(104,254),(116,262),(132,288),
 (152,274),(179,248),(206,246),(229,238),(273,228),(309,222),(329,205),
 (346,198),(383,183),(422,166),(445,169),(488,145),(523,133),(555,122),
 (574,126),(591,136),(610,139),(644,155),(677,168),(708,190),(741,202),
 (773,211),(793,210),(825,239),(843,254),(872,262),(899,266),(912,264),(929,272),
 (954,266),(981,272),(997,271),(1018,279),(1049,276),(1072,272),(1103,283),
 (1127,300),(1144,303),(1151,296),(1195,311),(1218,318),(1226,327),(1315,327),
 (1322,317),(1359,305),(1362,286),(1376,280),(1399,288),(1432,275),(1473,272),
 (1490,268),(1508,275),(1526,246),(1551,247),(1586,290),(1615,251),(1620,256),
 (1623,286),(1656,310),(1752,309),(1794,289),(1809,279),(1830,279),(1850,284),
 (1887,278),(1908,246),(1918,251),(1933,259),(1950,276),(1986,285),(2019,274),
 (2025,242),(2032,234),(2047,240)],
[(0,240),(21,264),(32,253),(64,230),(84,212),(94,215),(131,251),(150,247),
 (174,236),(200,219),(217,224),(244,202),(264,191),(279,194),(296,190),(311,197),
 (337,222),(361,201),(375,195),(398,210),(425,235),(440,258),(455,239),(462,217),
 (473,201),(489,188),(505,171),(521,167),(538,178),(548,205),(560,210),
 (570,222),(603,212),(618,210),(623,173),(634,162),(657,162),(676,151),(699,158),
 (708,180),(716,203),(748,204),(780,197),(808,188),(840,177),(857,183),(875,215),
 (884,205),(893,210),(913,222),(943,215),(952,211),(995,241),(1026,215),(1064,191),
 (1105,206),(1124,196),(1139,199),(1163,174),(1175,177),(1204,195),(1237,183),
 (1264,150),(1279,143),(1308,176),(1323,147),(1340,129),(1357,94),(1386,77),
 (1408,86),(1427,116),(1445,120),(1461,112),(1470,90),(1480,87),(1496,95),
 (1525,127),(1566,154),(1587,141),(1611,110),(1621,107),(1636,132),(1660,165),
 (1695,148),(1721,150),(1748,143),(1770,151),(1804,166),(1820,180),(1855,195),
 (1877,212),(1897,200),(1920,200),(1937,183),(1950,178),(1966,184),(1977,197),
 (1994,204),(2005,200),(2022,215),(2035,211),(2047,218)]
]
xx=np.arange(8192)
assert all(a[0][0]==0 and a[-1][0]==2047 and all(u[0]<v[0] for u,v in zip(a,a[1:])) for a in sectors)
guide=np.concatenate([np.interp(np.arange(2048),*np.transpose(a)) for a in sectors])
img=Image.open(ROOT/'maps/north-sky.jpg')
assert img.size==(8192,4096)
src=np.asarray(img)[TOP:TOP+395].astype(np.float32)
signal=src@np.array([.19,.27,.54],np.float32)

def measure(guide):
 # Estimate boundaries at which the sky's uniform blue drops to a lower tone.
 # Contrast is measured over nested footprints, favoring silhouettes over
 # interior fine texture. A short variance in expected y allows treetop detail.
 offsets=np.arange(-22,23)
 y=np.rint(guide).astype(int)[:,None]+offsets
 def s(v):
  return signal[y+v,xx[:,None]]
 edge=.44*(s(-1)-s(0))+.29*(s(-2)-s(1))+.17*(s(-4)-s(3))+.1*(s(-8)-s(7))
 tree=(xx<2418)&(xx>94)
 higher=(xx<3950)&(xx>3485)
 canopy=tree|higher
 w=np.where(canopy,.11,.06)
 grade=np.minimum(np.maximum(edge,-8),65.)-w[:,None]*(y-guide[:,None])**2
 # Pale sky leaks through the sparse foliage above the western foothills.
 # There is no useful terrain in the highest thin branches. Seek solid
 # canopy behind them, retaining a clear silhouette for the 1-D profile.
 canopy=((xx>95)&(xx<1440))|((xx>2170)&(xx<2418))|((xx>3485)&(xx<3680))
 sky=np.clip((signal-164)/31,0,1)
 sums=np.vstack([np.zeros(len(xx)),np.cumsum(sky,axis=0)])
 def gaps(a,b):
  return (sums[y+b,xx[:,None]]-sums[y+a,xx[:,None]])/(b-a)
 grade-=canopy[:,None]*(45*gaps(1,9)+34*gaps(9,35))
 # Viterbi trace of the full equirectangular horizon.
 prev=np.empty_like(grade,dtype=np.int16)
 dp=grade[0]
 # Penalize slope in image coordinates, not relative to anchor slopes.
 cost={}
 def penalty(delta,tree):
  k=(delta,tree)
  if k not in cost:
   jump=np.abs(offsets[:,None]-offsets[None,:]-delta)
   cost[k]=jump*(3 if tree else 1.75)+(.53 if tree else .14)*jump**2
  return cost[k]
 delta=np.rint(guide).astype(int)
 for i in range(1,len(xx)):
  energy=dp[:,None]-penalty(delta[i]-delta[i-1],canopy[i])
  prev[i]=np.argmax(energy,axis=0)
  dp=grade[i]+energy.max(axis=0)
 idx=np.empty(len(xx),np.int16); idx[-1]=dp.argmax()
 for i in reversed(range(1,len(xx))):idx[i-1]=prev[i,idx[i]]
 stored=y[xx,idx].astype(float)
 # Fit the local edge maximum below pixel resolution.
 mag=edge[xx,idx]
 lo=edge[xx,np.maximum(0,idx-1)]
 hi=edge[xx,np.minimum(len(offsets)-1,idx+1)]
 stored+=np.clip(.5*(hi-lo)/np.maximum(1,2*mag-lo-hi),-.5,.5)
 # Sunlit face of a narrow east pinnacle has higher luminance than sky.
 stored[5715:5717]=[255.,269.]
 # Two valleys have no mountains above the horizon. End below source y=2048.
 stored[guide>320]=guide[guide>320]
 # Separate treetops and crags preserve the original roughness. Limit
 # smoothing toward sky so that the old sky remains outside the mask.
 kernel=np.exp(-.5*(np.arange(-3,4)/.85)**2)
 smooth=np.convolve(np.pad(stored,3,mode='wrap'),kernel/kernel.sum(),'valid')
 contour=np.maximum(stored-.5,smooth)
 # Keep isolated sparse twigs on the land side of transparency holes.
 for i in range(2):
  low=np.roll(contour,1)-4.
  high=np.roll(contour,-1)-4.
  contour=np.where(tree,np.maximum.reduce([low,high,contour]),contour)
 return contour
Y=measure(guide)
if __name__=='__main__':
 result=(Y+TOP).round(1).tolist()
 assert len(result)==8192 and 1778<min(result)<1783 and max(result)<2060
 assert abs(result[0]-result[-1])<1.5
 # East and west skyline samples at two pixels in should hit solid slopes.
 solid=((xx>=2420)&(xx<3470))|((xx>4080)&(xx<5280))|(xx>6360)
 assert np.percentile(signal[np.rint(Y[solid]).astype(int)+2,xx[solid]],99.8)<180
 (ROOT/'skyline.json').write_text(json.dumps(result,separators=(',',':'))+'\n')
 print('Skyline samples',len(Y),min(result),max(result))
