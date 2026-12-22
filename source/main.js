import * as T from 'three'
import {windVolume} from './weather.js'
import {refineCard} from './foliage.js'
import {refineGround} from './ground.js'
import {lakeShader} from './water.glsl.js'
import {atmosphere,loadAtmosphere} from './atmosphere.js'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {traveller} from './traveller.js'
import site from './scene.json'
import {grove} from './grove.js'
import {plants,meadow} from './plants.js'
import {createSwans} from './swans.js'
import {dayCycle,solar} from './solar.js'
let updateTrees,updatePlants,updateGrass,flock,sunTime,hemi
const leafLights=[],bulbs=new Set(),sunRef=new T.Vector3()
const $=id=>document.getElementById(id), canvas=$('world'), rad=Math.PI/180, {path,blocks,trees,rocks,axes:[xs,ys]}=site
const clamp=T.MathUtils.clamp, mix=T.MathUtils.lerp,near=(a,b,c,d)=>Math.hypot(a-c,b-d)
const shots=[
 ['西岸草坪','草坪望湖',28.7,34.2,111,-.075,9799,'从沙坑边朝东南望湖。近处为白砂和草甸，后方是峰林。'],
 ['西岸白屋','白屋外廊',29.6,23.1,309,-.057,9794,'架空平台、细柱长廊、分格窗和台阶。从公路内侧向西看，能看见两翼之间的入口。'],
 ['西岸沙坑','北侧沙坑',30.2,37.5,37,-.19,9796,'沿实景轮廓下挖的沙坑，保留坑缘向外隆起的草坡。'],
 ['西岸水边','芦苇浅岸',56.62,28.65,40,-.27,9805,'沿岸有成丛芦苇和没入水线的石块。'],
 ['北岸建筑','绿框白屋',61.328,97.432,129,-.036,9809,'以白墙、深绿窗框和灰色坡屋顶为参考。'],
 ['北岸水边','木平台',78.5,82.3,143,-.085,9810,'朝东南望湖，木平台沿水边展开。'],
 ['北岸草地','林荫弯道',106.8,116.3,127,-.065,9823,'沿路是树带，向湖的一侧开敞。'],
 ['东岸湖湾','东岸草坡',232,43,167,-.09,9842,'沿地形转向东南的湖湾。'],
 ['东南石岸','双峰倒影',284,-118,311,-.097,9853,'从石岸向西北回望山峰与水面。'],
 ['南岸桥头','石栏短桥',221,-143.5,273,-.128,9869,'两侧是低石栏，桥身的尺寸和下部支撑按照片估算。'],
 ['西南岸','回望白屋',119,-94,324,-.077,9877,'随缓坡弯向西岸的公路与草地。'],
 ['西岸天幕','湖畔营位',37.1,22.5,123,-.106,9788,'按草坡上的白色天幕还原露营氛围。桌椅为示意陈设。'],
 ['北岸路口','路边咖啡亭',58.5,93.7,346,-.05,9808,'公路外侧的小咖啡亭，位置和遮阳篷按画面比例估计。'],
 ['西岸林缘','坡上树影',27.1298,49.5624,338,.205,9807,'白屋北侧与弯道旁的阔冠树群，树干从实景坡面生长。'],
 ['南岸草地','北望主峰',115.25,-86.22,21.1,.072,9878,'北岸山脊来自本张单幅照片。远处浅墙棕顶的建筑与岸边树木分别建模。'],
 ['西岸水边','黑天鹅湾',57.25,26.8,90,-.29,9805,'沿西岸向东看水面。黑天鹅是场景中加入的动态动物。']
]
const pathLen=path.length, seg=[], cum=[0];let total=0
for(let i=0;i<pathLen;i++){let a=path[i],b=path[(i+1)%pathLen],d=near(a[0],a[1],b[0],b[1]);seg.push(d);total+=d;cum.push(total)}
function along(s){
 s=(s+total)%total;let i=ix(cum,s),a=path[i],b=path[(i+1)%pathLen],t=(s-cum[i])/seg[i];return [mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)+.038]
}
function ix(ar,x){let lo=0,hi=ar.length-1;while(hi-lo>1){let m=(hi+lo)>>1;if(ar[m]<=x)lo=m;else hi=m}return lo}
function closest(x,n){
 let d=1e8,index=0
 for(let i=0;i<pathLen;i++){let a=path[i],ds=(a[0]-x)**2+(a[1]-n)**2;if(ds<d){d=ds;index=i}}
 let s=cum[index],dist=Math.sqrt(d),height=path[index][2]
 for(let k=index-1;k<=index;k++){
  let i=(k+pathLen)%pathLen,a=path[i],b=path[(i+1)%pathLen],dx=b[0]-a[0],dy=b[1]-a[1]
  let r=clamp(((x-a[0])*dx+(n-a[1])*dy)/(dx*dx+dy*dy),0,1),ds=near(x,n,a[0]+dx*r,a[1]+dy*r)
  if(ds<=dist+1e-9){
   s=cum[i]+seg[i]*r;dist=ds
   let u=((x-a[0])*dy-(n-a[1])*dx)/seg[i]
   height=mix(a[2],b[2],r)+u*mix(site.crossfall[i],site.crossfall[(i+1)%pathLen],r)
  }
 }
 return {s,dist,height:height+.038}
}
let heights
function hAt(x,n){
 let i=ix(xs,x),j=ix(ys,n),a=(x-xs[i])/(xs[i+1]-xs[i]),b=(n-ys[j])/(ys[j+1]-ys[j]),w=xs.length,q=i+j*w
 return mix(mix(heights[q],heights[q+1],a),mix(heights[q+w],heights[q+w+1],a),b)*.001
}
const within=(x,n,l,r,b,t)=>x>=l&&x<=r&&n>=b&&n<=t
function floor(x,n,rd=closest(x,n)){
 if(within(x,n,67,84.5,79.4,86.1))return .885
 if(within(x,n,65.47,67,81,86.1))return .856
 let g=hAt(x,n)
 if(rd.dist<site.curbOuter)return rd.height+(rd.dist>site.curbInner?.045:0)
 if(within(x,n,64.4,79.6,93.9,98.1)||within(x,n,80,82.9,85.4,96.32)||within(x,n,62.46,65.58,85.4,96.32))return Math.max(.829,g)
 return g
}
// Point-in-polygon keeps both hairpins and the west lawn independent of shore width.
function lakeSide(x,n){
 let inside=false
 for(let i=0,j=pathLen-1;i<pathLen;j=i++){
  let a=path[i],b=path[j]
  if((a[1]>n)!==(b[1]>n)&&x<a[0]+(n-a[1])*(b[0]-a[0])/(b[1]-a[1]))inside=!inside
 }
 return inside
}
const [bridgeStart,bridgeEnd]=site.bridgeRange.map(i=>cum[i])
function reason(x,n,r=.23){
 let rd=closest(x,n),d=rd.dist
 if(d<=site.curbInner-r)return ''
 if(!lakeSide(x,n))return '已到环湖公路外缘'
 if(rd.s>bridgeStart-r&&rd.s<bridgeEnd+r&&d<2.15)return '已到桥栏'
 if(within(x,n,84.28,84.71,79.25,86.2)||within(x,n,67,67.21,79.25,81)||within(x,n,82.61,84.62,85.91,86.42))return '已到木台边缘'
 if(within(x,n,66.9,84.68,79.28,79.4+r))return '已到木台边缘'
 if(floor(x,n,rd)<.125)return '已到水边'
 if(d>site.curbOuter&&!within(x,n,65.47,84.5,79.4,86.1)
    &&Math.min(hAt(x-r,n),hAt(x+r,n),hAt(x,n-r),hAt(x,n+r))<=.015)return '已到水边'
 for(let [x1,n1,x2,n2] of blocks)if(within(x,n,x1-r,x2+r,n1-r,n2+r))return '请绕行'
 for(let [u,v,b] of trees)if((x-u)**2+(n-v)**2<(b+r)**2)return '请绕行'
 for(let [u,v,a,b] of rocks)if(((x-u)/(a+r))**2+((n-v)/(b+r))**2<1)return '岸石'
 return ''
}
const user={x:28.7,n:34.2,yaw:106,pitch:-.077,zoom:3.35,third:false,eye:1.61,vel:0}
let renderer,scene,cam,avatar,water,shadow,clock={value:0},last,err='',current=-1,distDone=0,auto=false,paused=false,atS=0,phase=0,ground=0,mirror,cameraMirror,vp,sky,wet,tex={},moving=false,dirty=true,frames=0
let lastX=0,lastN=0,lastYaw=0,lastPitch=0,loaded=false,stick=[0,0],keys=new Set(),lastMessage=0,timeout,drag=null,walkFade=0,playerShadow
const mobile=matchMedia('(pointer:coarse)').matches
function toast(msg,delay=2100){
 $('toast').textContent=msg;$('toast').style.opacity=1;clearTimeout(timeout);timeout=setTimeout(()=>$('toast').style.opacity=0,delay)
}
const raw=id=>$('data-'+id).textContent.trim()
async function read(id){
 let s=atob(raw(id)),arr=new Uint8Array(s.length);for(let i=0;i<arr.length;i++)arr[i]=s.charCodeAt(i)
 let stream=new Blob([arr]).stream().pipeThrough(new DecompressionStream('gzip'));return new Response(stream).arrayBuffer()
}
async function image(id,color=true){
 let m=await new T.TextureLoader().loadAsync('data:image/'+(id==='sprigs'?'png':id==='sky'?'jpeg':'webp')+';base64,'+raw(id));m.wrapS=T.RepeatWrapping
 if(color)m.colorSpace=T.SRGBColorSpace;else m.wrapT=T.RepeatWrapping
 return m
}
const horizonDef=site.horizon.slice(1).map(([a,s],i)=>{let [b,t]=site.horizon[i];return 'shift+='+ (s-t).toFixed(7)+'*clamp((uv.x-'+((b+180)/360).toFixed(8)+')/'+((a-b)/360).toFixed(8)+',0.,1.);'}).join('\n')
const envFn=atmosphere(horizonDef,mobile)
let air={},weather
const wvertex=`varying vec3 point;
void main(){
 point=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`
const wetMeshes=[]
function surface(){
 let dome=new T.Mesh(new T.SphereGeometry(1300,48,32),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{...solar,...air,pano:{value:sky}},vertexShader:wvertex,fragmentShader:envFn+`
 varying vec3 point;
 void main(){
 vec3 viewRay=normalize(point-cameraPosition);
 // Measure the angular pixel before divergent tracing. This also sees the
 // reduced pixel density of the reflection target and follows FOV changes.
 cloudPixel=max(length(dFdx(viewRay)),length(dFdy(viewRay)));
 gl_FragColor=vec4(horizon(cameraPosition,viewRay,0.),1.);
 #include <colorspace_fragment>
 }`}))
 dome.position.set(166,2,16);dome.renderOrder=200;scene.add(dome)
 mirror=new T.WebGLRenderTarget(mobile?416:1024,mobile?376:640,{depthBuffer:true})
 cameraMirror=new T.PerspectiveCamera();vp=new T.Matrix4()
 water.material=new T.ShaderMaterial({side:T.DoubleSide,uniforms:{...solar,...air,pano:{value:sky},reflectMap:{value:mirror.texture},ripple:{value:wet},mvp:{value:vp},time:clock,valid:{value:0}},vertexShader:wvertex,fragmentShader:envFn+lakeShader})
}
function drawMirror(force=false){
 if(!force&&!moving&&!drag&&frames%(mobile?3:2)!==0&&Math.abs(lastYaw-user.yaw)+Math.abs(lastPitch-user.pitch)<.003)return
 const forward=cam.getWorldDirection(new T.Vector3())
 if(forward.y>.72){water.material.uniforms.valid.value=0;return}

 lastX=user.x;lastN=user.n;lastYaw=user.yaw;lastPitch=user.pitch
 const c=cameraMirror;c.copy(cam);c.zoom=.81;c.updateProjectionMatrix();c.position.y*=-1;c.up.set(0,-1,0);forward.y*=-1;c.lookAt(c.position.clone().add(forward));c.updateMatrixWorld()
 vp.multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse)
 water.visible=false;renderer.setRenderTarget(mirror);renderer.clippingPlanes=[new T.Plane(new T.Vector3(0,1,0),-.014)]
 renderer.render(scene,c);renderer.setRenderTarget(null);renderer.clippingPlanes=[];water.visible=true;water.material.uniforms.valid.value=1
}
// Keep shared geometry and cull individual terrain tiles.
function partition(root){
 let parts=[]
 root.traverse(o=>{
  if(!o.isMesh||o.material.name!=='Turf'||!o.geometry.index)return
  const g=o.geometry,indices=g.index.array,p=g.attributes.position,regions=new Map()
  for(let i=0;i<indices.length;i+=3){
   let v=indices[i],x=p.getX(v),z=p.getZ(v),near=x<79&&x>-18&&z<20&&z>-70
   let size=near?20:69,k=(near?'a':'b')+Math.floor(x/size)+' '+Math.floor(z/size)
   if(!regions.has(k))regions.set(k,[])
   regions.get(k).push(indices[i],indices[i+1],indices[i+2])
  }
  for(let v of regions.values()){
   let geo=new T.BufferGeometry()
   for(let key in g.attributes)geo.setAttribute(key,g.attributes[key])
   geo.setIndex(v)
   let bb=new T.Box3(),tmp=new T.Vector3()
   for(let i of v)bb.expandByPoint(tmp.fromBufferAttribute(p,i))
   geo.boundingBox=bb;geo.boundingSphere=bb.getBoundingSphere(new T.Sphere())
   let tile=new T.Mesh(geo,o.material);tile.receiveShadow=true;tile.name='Terrain';parts.push([tile,o])
  }
 })
 for(let [tile,o] of parts){root.add(tile);o.visible=false}
}
function lights(){
 scene.fog=new T.FogExp2(0xb3c5c8,.0021)
 hemi=new T.HemisphereLight(0xe3eeff,0xc4ba96,1.91);scene.add(hemi)
 shadow=new T.DirectionalLight(0xffefcf,2.12);shadow.castShadow=true;shadow.shadow.mapSize.set(mobile?1024:2048,mobile?1024:2048)
 Object.assign(shadow.shadow.camera,{left:-32,right:32,top:32,bottom:-32,near:1,far:150})
 shadow.shadow.normalBias=.016;shadow.shadow.bias=-.00014;shadow.shadow.radius=2
 scene.add(shadow,shadow.target)
}
function recast(force){
 const c=shadow.target.position
 if(force||Math.hypot(user.x-c.x,user.n+c.z)>10||sunRef.distanceToSquared(sunTime.direction)>(sunTime.realtime?(mobile?.00000053:.00000012):mobile?.00017:.000029)){
 sunRef.copy(sunTime.direction)
 c.set(user.x,0,-user.n);shadow.position.copy(c).addScaledVector(sunRef,79);shadow.target.updateMatrixWorld()
 renderer.shadowMap.needsUpdate=true
 }
}
function ambient(){
 let g=document.createElement('canvas');g.width=2304;g.height=2016;let c=g.getContext('2d')
 c.scale(6,6);c.translate(40,176);c.fillStyle='#fff';c.fillRect(-40,-176,384,336)
 function blot(x,y,w,h,p){
  c.save();c.translate(x,y);c.scale(w,h);let gr=c.createRadialGradient(0,0,0,0,0,1);gr.addColorStop(0,'rgba(0,0,0,'+p+')');gr.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=gr;c.fillRect(-1,-1,2,2);c.restore()
 }
 for(let [x,y,r] of trees){blot(x,y,r*5+.41,r*5+.41,.66);if(r>.1)blot(x,y,2.7,2.7,.22)}
 for(let [x,y,z,k,h] of site.treeForms){blot(x+h*.35,y+h*.13,h*.55,h*.44,k===3?.11:.24);blot(x,y,.72,.72,.4)}
 for(let [x,y,z,h] of site.reedClumps){blot(x,y,.82,.82,.64);blot(x+.28,y+.1,h*.71,h*.6,.26)}
 for(let [x,y,r,w] of rocks)blot(x,y,r*1.5,w*1.55,.72)
 for(let [x,y,w,h] of blocks)blot((x+w)/2,(y+h)/2,w-x+.37,h-y+.37,.47)
 blot(42.6,18.65,3.1,2.5,.6);blot(49.8,5.3,3,2.4,.54)
 c.shadowBlur=21;c.shadowColor='#000';c.fillStyle='#39332b';c.fillRect(9.4,17.5,9.1,30)
 tex.ao=new T.CanvasTexture(g);tex.ao.flipY=false
}
function applyMaterials(root){
 ambient()
 root.traverse(o=>{if(o.isMesh&&o.material.map)tex[o.material.name]=o.material.map})
 root.traverse(o=>{
  if(!o.isMesh)return
  let m=o.material,name=m.name
  if(name==='Glow')bulbs.add(m)
  if(name==='Lake'){if(!water)water=o;else wetMeshes.push(o);return}
  if(m.map){m.map.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());m.map.wrapS=m.map.wrapT=T.RepeatWrapping}
  o.castShadow=!o.name.startsWith('09_')&&!['Turf','Sand','Wet','Asphalt','Stripe'].includes(name);o.receiveShadow=true
  if(['Turf','Sand','Wet'].includes(name))refineGround(m,tex,solar,mobile)
  if(['CrownA','CrownB','Leaves','Sedge','Thicket','Shrub'].includes(name)){
   let sway=name==='Sedge'?.047:.021
   const mm=new T.MeshBasicMaterial({map:m.map,color:name==='Sedge'?0xe2dabb:name==='Shrub'?0x9a4566:name==='Thicket'?0x91ac74:name==='Leaves'?0xc6d3ae:0xe3ead4,alphaTest:name==='Leaves'?.42:.46,side:T.DoubleSide})
   mm.onBeforeCompile=sh=>{sh.uniforms.elapsed=clock
    sh.vertexShader='uniform float elapsed; varying vec3 branchPt;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nbranchPt=position;transformed.x+='+sway+'*(1.-uv.y)*sin(elapsed*1.22+position.z*.93+position.x);')
    if(name==='Leaves')sh.fragmentShader='varying vec3 branchPt;\n'+sh.fragmentShader.replace('#include <map_fragment>',`
    #include <map_fragment>
    float light=.61+.35*smoothstep(1.95,7.6,branchPt.y)+.19*sin(branchPt.x*3.4+2.34*branchPt.y+branchPt.z*2.5)+.124*cos(branchPt.x*5.4-branchPt.z*3.);
    float tint=sin(branchPt.x*.52+branchPt.z*.83);
    diffuseColor.rgb*=vec3(1.09+.14*tint,.993+.052*tint,.91-.19*tint)*light*(1.31-.79*vMapUv.y);
    `)};mm.customProgramCacheKey=()=>name+'sway'
   refineCard(mm,name,solar,mobile);o.material=mm;leafLights.push([mm,mm.color.clone()])
  }
  if(name==='Hedge'){
   m.color.setRGB(.041,.105,.037);m.side=T.DoubleSide
   m.onBeforeCompile=sh=>{
    sh.vertexShader='varying vec3 fenceP;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nfenceP=position;')
    sh.fragmentShader='varying vec3 fenceP;\n'+sh.fragmentShader.replace('#include <color_fragment>',`
     #include <color_fragment>
     float across=fenceP.x-fenceP.z;
     vec2 coord=vec2(across,fenceP.y);
     vec2 grid=fract(coord*vec2(.6667,12.));
     float thread=.79+.13*sin(across*159.)*sin(fenceP.y*230.)+.093*cos(fenceP.y*145.);
     float grain=fract(sin(dot(floor(coord*99.),vec2(15.431,68.711)))*6533.321);
     diffuseColor.rgb*=thread+.23*grain+.058*cos(57.*across+sin(fenceP.y));
     diffuseColor.rgb*=mix(.37,1.,smoothstep(.0,.033,grid.x));
     diffuseColor.rgb*=mix(.57,1.3,smoothstep(1.2,3.7,fenceP.y));
    `)
   }
  }
  if(name==='Asphalt'){
   m.color.setRGB(.61,.59,.56);m.bumpMap=m.map;m.bumpScale=.003
   m.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\ndiffuseColor.rgb=mix(diffuseColor.rgb,vec3(.105,.104,.10),.45)*(.96+.07*sin(vMapUv.x*4.2));')}
  }
  if(name==='Glass'){
   let mm=new T.ShaderMaterial({side:T.DoubleSide,uniforms:{...solar,...air,pano:{value:sky}},vertexShader:'varying vec3 surfN;'+wvertex.replace('point=(modelMatrix','surfN=normalize(mat3(modelMatrix)*normal);point=(modelMatrix'),fragmentShader:envFn+`
   varying vec3 point;varying vec3 surfN;
   void main(){vec3 e=normalize(point-cameraPosition);vec3 r=reflect(e,normalize(surfN));float fr=pow(1.-abs(dot(e,surfN)),3.);
   float slats=.49+.17*sin(6.7*(point.x+point.z))+.034*sin(79.*(point.x+point.z))+.31*smoothstep(1.5,5.,point.y);
   vec3 glow=vec3(.18,.087,.026)*uLamp*slats;
   vec3 col=mix(glow+vec3(.012,.029,.024)*uDay,horizon(point,r,1.2),(.33+.28*fr)*smoothstep(-.19,.15,r.y));
   gl_FragColor=vec4(col,1.);
   #include <colorspace_fragment>
   }`});o.material=mm
  }
  if(name==='Stone'){
   m.color.setRGB(.74,.68,.57);m.bumpMap=m.map;m.bumpScale=.14
   m.onBeforeCompile=sh=>{sh.vertexShader='varying float wetness;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nwetness=smoothstep(.02,.27,position.y);');sh.fragmentShader='varying float wetness;\n'+sh.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\ndiffuseColor.rgb*=.32+.82*wetness;')}
  }
 })
}

function gradeLine(s){
 const c=$('curve').getContext('2d'),h=along(s)[2],grade=(along(s+1)[2]-along(s-1)[2])*50
 c.clearRect(0,0,530,92)
 let x=5+s/total*520,y=84-h*25
 c.beginPath();for(let i=0;i<=260;i++)c.lineTo(5+2*i,84-25*along(i*total/260)[2])
 c.strokeStyle='#e3f3d7';c.lineWidth=3;c.stroke()
 c.lineTo(525,86);c.lineTo(5,86);c.closePath()
 let gradient=c.createLinearGradient(0,15,0,86);gradient.addColorStop(0,'#d2ecaf6b');gradient.addColorStop(1,'#d2ecaf0c')
 c.fillStyle=gradient;c.fill()
 c.beginPath();c.moveTo(x,86);c.lineTo(x,y);c.strokeStyle='#ffdc98';c.stroke()
 c.beginPath();c.arc(x,y,6,0,Math.PI*2);c.fillStyle='#ffdc98';c.fill()
 $('readout').textContent='湖面以上 '+h.toFixed(2)+' m　'+(Math.abs(grade)<.15?'平缓':grade>0?'上坡 '+grade.toFixed(1)+'%':'下坡 '+(-grade).toFixed(1)+'%')
}
const pad2=i=>String(i).padStart(2,'0')
const button=(id,fn)=>$(id).addEventListener('click',e=>{e.currentTarget.blur();fn()})
let timer=0,prevAngle=Infinity,comp=$('ticks').getContext('2d'),newView=true,freeUntil=0
function dial(){
 let a=user.yaw
 if(Math.abs(a-prevAngle)<.1)return
 prevAngle=a;comp.clearRect(0,0,452,60);comp.textAlign='center';comp.font='500 21px system-ui';comp.shadowColor='#102021b0';comp.shadowBlur=5
 for(let i=Math.floor(a/5)-12;i<=Math.floor(a/5)+12;i++){
  let x=226+(i*5-a)*4,k=((i%72)+72)%72
  comp.fillStyle='rgba(255,255,255,'+clamp((226-Math.abs(x-226))/48,0,1)+')'
  comp.fillRect(x,7,2,k%3?6:12)
  if(k%3===0)comp.fillText(k%9===0?['北','东北','东','东南','南','西南','西','西北'][k/9]:k*5+'',x,47)
 }
}
function caption(force=false){
 let idx=0,dist=1e7
 shots.forEach((s,i)=>{let d=near(user.x,user.n,s[2],s[3]);if(d<dist){dist=d;idx=i}})
 if(force||auto||dist<12||near(user.x,user.n,shots[current][2],shots[current][3])>dist+3)current=idx
 const here=closest(user.x,user.n),onRoad=here.dist<1.47,showRoad=onRoad&&(dist>9||auto)
 let label=showRoad?(here.s>bridgeStart&&here.s<bridgeEnd?'石栏短桥':user.x>260?'东岸公路':user.n< -50?'南岸公路':user.n>80?'北岸公路':'湖畔公路'):shots[current][1]
 $('sector').textContent=showRoad?(paused?'已暂停　':auto?'漫游中　':'环湖　')+Math.round(auto?distDone:here.s)+' / '+Math.round(total)+' m':pad2(current+1)+'　/　'+shots[current][0]
 $('where').textContent=label
 if(auto)gradeLine(here.s)
}
function toggleTour(on){
 auto=on;paused=false;document.body.classList.toggle('touring',on);$('tour').classList.toggle('on',on)
 $('tour').querySelector('span').textContent=on?'结束漫游':'环路漫游'
}
function moveTo(x,n,a,p){
 Object.assign(user,{x,n,yaw:a,pitch:p,vel:0})
 ground=floor(x,n);newView=true;freeUntil=0;keys.clear();caption(true)
}
function jump(n){
 guide=null
 clearTimeout(timeout);$('toast').style.opacity=0;$('toast').textContent=''
 toggleTour(false);current=(n+shots.length)%shots.length
 let [, ,x,y,a,p]=shots[current]
 if(reason(x,y)){roadView(closest(x,y).s);return}
 moveTo(x,y,a,p)
}
function roadView(s){
 let [x,y,h]=along(s),[a,b,z]=along(s+3.3)
 moveTo(x,y,Math.atan2(a-x,b-y)/rad,-.102+Math.atan2(z-h,3.3))
}
function tour(){
 guide=null
 if(auto){toggleTour(false);caption();return}
 atS=closest(user.x,user.n).s;distDone=0;toggleTour(true);roadView(atS)
 toast(mobile?'拖动画面环顾，移动摇杆接管':'沿公路顺时针行走　·　空格暂停　·　WASD 接管',3300)
}
function map(){
 let c=$('chart').getContext('2d'),X=x=>(x-157)*2.86+480,Y=n=>440-(n+13)*2.86
 let poly=(arr,fill,stroke,w)=>{
  c.beginPath();arr.forEach(([x,n])=>c.lineTo(X(x),Y(n)));c.closePath()
  if(fill){c.fillStyle=fill;c.fill()}if(stroke){c.lineWidth=w;c.strokeStyle=stroke;c.stroke()}
 }
 c.fillStyle='#e3ebd9';c.fillRect(0,0,960,880)
 c.fillStyle='#bfd4b3';for(let [x,y,r] of trees){c.beginPath();c.arc(X(x),Y(y),3+r*12,0,7);c.fill()}
 poly(path,'#d4e7b8',null,0)
 poly(site.lake,'#93c6c4','#80b3b1',2)

 poly(path,null,'#fff',14);poly(path,null,'#526f5f',6)
 c.fillStyle='#426866';c.textAlign='center';c.font='500 33px system-ui';c.fillText('天 鹅 湖',465,461);c.font='24px system-ui';c.fillText('N',902,58);c.fillText('↑',902,94)
 c.fillRect(55,817,143,4);c.fillText('50 m',126,804)
 let pts=[]
 $('stationList').replaceChildren()
 shots.forEach((s,i)=>{
  let x=X(s[2]),y=Y(s[3]),[u,v]=[[28,3],[-27,9],[7,-36],[21,0],[-13,-17],[8,4],[0,0],[0,0],[0,0],[0,0],[0,0],[5,33],[-57,4],[-19,-25],[4,-34],[51,43]][i]
  c.beginPath();c.moveTo(x,y);c.lineTo(x+u,y+v);c.lineWidth=2;c.strokeStyle='#30544f';c.stroke()
  x+=u;y+=v;pts.push([x,y])
  c.beginPath();c.arc(x,y,22,0,7);c.fillStyle=i===current?'#c67431':'#234b45';c.fill();c.strokeStyle='#fff';c.stroke()
  c.fillStyle='#fff';c.font='bold 22px system-ui';c.fillText(i+1,x,y+8)
  let b=document.createElement('button');b.textContent=pad2(i+1)+'　'+s[1];b.onclick=()=>{$('map').close();jump(i)}
  if(i===current)b.className='active';$('stationList').appendChild(b)
 })
 c.save();c.translate(X(user.x),Y(user.n));c.rotate(user.yaw*rad);c.beginPath();c.moveTo(0,-19);c.lineTo(12,13);c.lineTo(0,8);c.lineTo(-12,13);c.closePath();c.fillStyle='#e77d35';c.fill();c.lineWidth=3;c.strokeStyle='#fff';c.stroke();c.restore()
 $('chart').onclick=e=>{
  let r=$('chart').getBoundingClientRect(),x=(e.clientX-r.left)*960/r.width,y=(e.clientY-r.top)*880/r.height
  let j=pts.findIndex(([a,b])=>near(x,y,a,b)<24)
  if(j>=0){$('map').close();jump(j);return}
  let p=closest(157+(x-480)/2.86,-13-(y-440)/2.86)
  if(p.dist<9){$('map').close();toggleTour(false);roadView(p.s)}
 }
 $('metric').textContent='浅绿为湖岸　·　点选站点或公路前往　·　环湖约 '+Math.round(total)+' 米　·　当前高于湖面约 '+ground.toFixed(1)+' 米'
 $('map').showModal()
}
function photo(){
 const s=shots[current];$('picTitle').textContent=s[1]+'　/　现场参考'
 $('original').src='data:image/jpeg;base64,'+raw(s[6]);$('picInfo').textContent='IMG_'+s[6]+'　'+s[7]+'  机位与视角有估算偏差。';$('ref').showModal()
}
function third(){
 user.third=!user.third;newView=true
 $('third').classList.toggle('on',user.third);$('third').querySelector('span').textContent=user.third?'第一人称':'第三人称'
}
function hide(){sunTime.show(false);$('hud').classList.toggle('off')}
async function fs(){
 try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{toast('此浏览器暂不支持全屏')}
}
const modal=()=>document.querySelector('dialog[open]')
let guide=null
// Two optional low-light viewpoints. Both are on existing walkable stations.
// Effective date and location match the Guilin clock, not the viewer's timezone.
function viewLight(which){
 if(['trees','leaves','willow'].includes(which)){
  const canopy=which==='leaves'
  sunTime.show(false);jump(which==='trees'?6:5);if(user.third)third()
  const look=canopy?[45.8,76.15,79,.428]:which==='willow'?[53.3,88.1,136,.334]:[107,116.4,148,.25]
  if(!reason(look[0],look[1]))moveTo(...look)
  sunTime.set((canopy?941:which==='willow'?977:945)/60)
  guide={which,id:current,hour:sunTime.hour};newView=true;return
 }
 if(['sky','sky48','sky137'].includes(which)){
  sunTime.show(false);jump(15);if(user.third)third()
  sunTime.set(15+8/60);user.yaw=which==='sky'?68:Number(which.slice(3));user.pitch=.36652
  guide={which,id:15,hour:sunTime.hour};newView=true;return
 }
 if(which==='cirrus'){
  sunTime.show(false);jump(0);if(user.third)third()
  sunTime.set(15+53/60);user.yaw=82;user.pitch=.325
  guide={which,id:0,hour:sunTime.hour};newView=true;return
 }
 if(which==='peaks'){
  sunTime.show(false);jump(15);if(user.third)third()
  sunTime.mountainGlow();sunTime.step(0,user)
  user.yaw=103.45;user.pitch=.062
  guide={which,id:15,hour:sunTime.hour}
  const mood=$('cloudMood');if(mood)mood.value='auto'
  toast('西岸望东　·　峰后流霞　·　60 秒',2500)
  newView=true;return
 }
 if(which==='clouds'){
  sunTime.show(false);jump(15);if(user.third)third()
  sunTime.set(16);user.yaw=105;user.pitch=.246
  guide={which,id:15,hour:sunTime.hour};newView=true;return
 }
 const east=which==='sunrise',id=east?15:7
 sunTime.show(false);jump(id);if(user.third)third()
 sunTime.scenic(east);sunTime.step(0,user)
 const s=solar.uSun.value,az=(360+Math.atan2(s.x,-s.z)/rad)%360
 const portrait=innerHeight>innerWidth
 // Keep both the solar disc and the foreground swan in the narrow phone frame.
 const halfFrame=Math.atan(Math.tan(cam.fov*Math.PI/360)*cam.aspect)*180/Math.PI
 const offset=T.MathUtils.clamp((az-90)*(portrait?.5:.45),-halfFrame*.78,halfFrame*.78)
 user.yaw=east?az-offset:az+Math.min(halfFrame*.38,portrait?5:12)
 user.pitch=east?(portrait?-.16:-.116):.056
 if(which==='golden'||which==='afternoon'){
  const noon=which==='afternoon'
  if(noon)sunTime.afternoon()
  else sunTime.golden()
  // Commit the animation clock immediately after using sunset to frame the camera.
  sunTime.step(0,user)
  user.pitch=portrait?.122:.149
  user.yaw=az+(portrait?2:9)
  toast(noon?'午后光影　·　从正午到夜幕　·　120 秒':'晚霞渐变　·　72 秒演示',2500)
 }
 guide={which,id,hour:sunTime.hour}
 newView=true
}
function bind(){
 for(const b of document.querySelectorAll('[data-viewlight]'))b.onclick=()=>viewLight(b.dataset.viewlight)
 button('prev',()=>jump(current-1));button('next',()=>jump(current+1));button('mapBtn',map);button('helpBtn',()=>$('help').showModal());button('refBtn',photo)
 button('tour',tour);button('third',third);button('hide',hide);button('restore',hide);button('fs',fs)
 button('start',()=>{$('map').close();toggleTour(false);tour()})
 const watchBirds=()=>{sunTime.show(false);jump(15);if(user.third)third()}
 button('birdsBtn',watchBirds)
 button('reset',()=>{$('help').close();jump(0)})
 for(const d of document.querySelectorAll('dialog')){
  d.querySelector('.close').onclick=()=>d.close()
  d.addEventListener('click',e=>{if(e.target===d&&e.clientX!==0){let b=d.getBoundingClientRect();if(!within(e.clientX,e.clientY,b.left,b.right,b.top,b.bottom))d.close()}})
 }
 const actions={KeyT:()=>sunTime.show(),KeyB:watchBirds,KeyM:map,KeyH:hide,KeyG:tour,KeyV:third,KeyF:fs,KeyP:photo,Space:()=>{if(auto){paused=!paused;caption();toast(paused?'已暂停　·　空格继续':'继续环湖漫游')}}}
 window.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.altKey||e.metaKey||e.target.tagName==='SELECT'||e.target.tagName==='INPUT'&&e.code.startsWith('Arrow'))return
  let k=e.code
  if(modal()){if((k==='KeyM'&&$('map').open)||(k==='KeyP'&&$('ref').open))modal().close();return}
  if(e.target.tagName==='BUTTON'&&(k==='Space'||k==='Enter'))return
  if(actions[k]){e.preventDefault();if(!e.repeat)actions[k]();return}
  if(k.startsWith('Arrow'))e.preventDefault();keys.add(k)
 })
 window.addEventListener('keyup',e=>keys.delete(e.code))
 const resetStick=()=>{stick=[0,0];$('nub').style.transform='none'}
 window.addEventListener('blur',()=>{keys.clear();drag=null;resetStick()})
 canvas.onpointerdown=e=>{drag=[e.pointerId,e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId)}
 canvas.onpointermove=e=>{
  if(!drag||drag[0]!==e.pointerId)return
  user.yaw-=(e.clientX-drag[1])*85/innerHeight;user.pitch=clamp(user.pitch+(e.clientY-drag[2])*1.22/innerHeight,-1.29,1.21)
  drag=[e.pointerId,e.clientX,e.clientY];freeUntil=performance.now()+2000
 }
 canvas.onlostpointercapture=()=>drag=null
 canvas.onwheel=e=>{e.preventDefault();if(user.third){user.zoom=clamp(user.zoom+e.deltaY*.006,1.6,6);newView=true}},{passive:false}
 const pad=$('pad')
 function steer(e){
  let r=pad.getBoundingClientRect(),x=e.clientX-r.x-r.width/2,y=e.clientY-r.y-r.height/2
  let ratio=Math.max(33,Math.hypot(x,y));stick=[x/ratio,-y/ratio]
  $('nub').style.transform='translate('+stick[0]*33+'px,'+(-stick[1]*33)+'px)'
 }
 pad.onpointerdown=e=>{pad.setPointerCapture(e.pointerId);steer(e)}
 pad.onpointermove=e=>{if(pad.hasPointerCapture(e.pointerId))steer(e)}
 pad.onlostpointercapture=resetStick
}

function walk(dt,now){
 let x0=user.x,n0=user.n
 const key=k=>+keys.has(k)
 let f=key('KeyW')+key('ArrowUp')-key('KeyS')-key('ArrowDown')+stick[1],r=key('KeyD')-key('KeyA')+stick[0],fast=key('ShiftLeft')||key('ShiftRight')
 let turn=key('ArrowRight')-key('ArrowLeft')
 if(turn){user.yaw+=turn*dt*84;freeUntil=now+1750}
 if(f||r){
  guide=null
  if(auto)toggleTour(false)
  let a=user.yaw*rad,v=dt*(fast?4.15:1.61)/Math.max(1,Math.hypot(f,r)),dx=v*(f*Math.sin(a)+r*Math.cos(a)),dn=v*(f*Math.cos(a)-r*Math.sin(a))
  let count=Math.max(1,Math.ceil(v/.061))
  for(let i=0;i<count;i++){
   let x=user.x+dx/count,n=user.n+dn/count,why=reason(x,n)
   if(!why){user.x=x;user.n=n}
   else{
    if(!reason(x,user.n))user.x=x
    if(!reason(user.x,n))user.n=n
    if(now-lastMessage>2050&&why!=='请绕行'){lastMessage=now;toast(why,1400)}
   }
  }
 }else if(auto&&!paused){
  let step=Math.min(total-distDone,(fast?8:2.7)*dt)
  distDone+=step;atS=(atS+step)%total
  const [x,n,h]=along(atS),[u,b,z]=along(atS+4)
  user.x=x;user.n=n
  if(now>freeUntil&&!drag){
   let delta=Math.atan2(u-x,b-n)-user.yaw*rad
   user.yaw+=Math.atan2(Math.sin(delta),Math.cos(delta))/rad*(1-Math.exp(-dt*5))
   user.pitch=mix(user.pitch,-.106+Math.atan2(z-h,4),1-Math.exp(-dt*3))
  }
  if(distDone>=total-.001){toggleTour(false);toast('完成一圈　·　约 '+Math.round(total)+' 米',3800)}
 }
 let ds=near(user.x,user.n,x0,n0);phase+=ds*4.4;user.vel=mix(user.vel,Math.min(1,ds/(dt*1.5)),1-Math.exp(-dt*16))
 moving=ds>0;ground=mix(ground,floor(user.x,user.n),1-Math.exp(-dt*24))
}
function pose(){
 const framed=guide?.which==='peaks'&&sunTime.peaks
 const lens=framed?clamp(2*Math.atan(.396/cam.aspect)/rad,22,53):clamp(2*Math.atan(.79/Math.max(1,cam.aspect))/rad,55,77)
 if(cam.fov!==lens){cam.fov=lens;cam.updateProjectionMatrix();newView=true}
 let a=user.yaw*rad,ax=Math.sin(a),az=-Math.cos(a),p=user.pitch
 let x=user.x,z=-user.n,y=ground+user.eye
 avatar.root.visible=user.third;playerShadow.visible=user.third
 if(user.third){
  avatar.root.position.set(x,ground,z);avatar.root.rotation.y=-a;avatar.animate(phase,user.vel)
  playerShadow.position.set(x,ground+.022,z)
  let len=user.zoom
  for(let k=.22;k<=user.zoom;k+=.12){
   let u=x-k*ax,b=-z+k*az
   if((!lakeSide(u,b)&&closest(u,b).dist>site.curbInner)||blocks.some(([l,d,r,t])=>within(u,b,l-.2,r+.2,d-.2,t+.2))||trees.some(([cx,cy,r])=>near(u,b,cx,cy)<r+.12)){len=Math.max(.1,k-.19);break}
  }
  if(len<.7){avatar.root.visible=playerShadow.visible=false}
  else{
   p=clamp(p-.115,-1.19,.49);x-=len*ax*Math.cos(p);z-=len*az*Math.cos(p)
   y=Math.max(ground+1.24-len*Math.sin(p),floor(x,-z)+.49)
  }
 }else y+=.013*Math.sin(phase*2)*user.vel
 cam.position.set(x,y,z);cam.rotation.set(p,-a,0,'YXZ');cam.updateMatrixWorld()
}
function scale(){
 let w=innerWidth,h=innerHeight
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.8,Math.sqrt((mobile?1070000:2048000)/(w*h))))
 renderer.setSize(w,h,false);cam.aspect=w/h;cam.fov=clamp(2*Math.atan(.79/Math.max(1,cam.aspect))/rad,55,77)
 cam.updateProjectionMatrix();newView=true
}
function loop(now){
 requestAnimationFrame(loop)
 let elapsed=(now-last)/1000,dt=Math.min(.10,elapsed)
 if(document.hidden||modal()){last=now;return}
 if(dt<.001)return
 if(!newView&&!auto&&!drag&&!keys.size&&!moving&&!stick.some(Boolean)&&user.vel<.02&&dt<.039)return
 last=now;clock.value+=dt;frames++;walk(dt,now);pose();updatePlants(newView);updateGrass()
 flock.update(dt,sunTime.step(Math.min(elapsed,1),user))
 weather.step(Math.min(.25,elapsed),sunTime,solar.uSun.value,user)
 updateTrees(newView)
 if(solar.uSun.value.y>0)shadow.intensity=solar.uRise.value*(1.03+1.63*Math.sqrt(solar.uSun.value.y))*(1-.81*air.sunCloud.value)
 const animatedLight=sunTime.glow&&sunTime.playing
 recast(animatedLight||newView)
 drawMirror(animatedLight||newView);renderer.render(scene,cam);dial()
 if(newView||now-timer>300){caption();timer=now}
 newView=false
}
async function init(){
 renderer=new T.WebGLRenderer({canvas,antialias:!mobile,powerPreference:'high-performance'})
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false
 scene=new T.Scene();cam=new T.PerspectiveCamera(56,1,.047,1900);scale();window.addEventListener('resize',scale)
 let [model,grid,env,normal,field,volume,canopy,sprigs]=await Promise.all([read('model'),read('grid'),image('sky'),image('ripples',false),read('field'),read('clouds'),read('canopy'),image('sprigs')])
 weather=windVolume(volume,renderer)
 air=loadAtmosphere(weather.fields,renderer,mobile)
 sky=env;wet=normal;heights=new Int16Array(grid)
 $('status').textContent='正在铺设环湖公路与湖面'
 let gl=await new GLTFLoader().parseAsync(model,'')
 applyMaterials(gl.scene);partition(gl.scene);scene.add(gl.scene);flock=createSwans(gl.scene,site);updatePlants=plants(gl.scene,user,clock,mobile);updateTrees=grove(scene,user,canopy,sprigs,weather,mobile);updateGrass=meadow(scene,site,field,hAt,user,clock,mobile);surface();for(const o of wetMeshes){o.material=water.material;water.add(o)}lights()
 sunTime=dayCycle(scene,shadow,hemi,site,leafLights,bulbs,()=>newView=true);sunTime.step(0,user)
 avatar=traveller();scene.add(avatar.root)
 playerShadow=new T.Mesh(new T.PlaneGeometry(.92,.67),new T.ShaderMaterial({transparent:true,depthWrite:false,vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec2 v;void main(){gl_FragColor=vec4(.05,.04,.02,.58*(1.-smoothstep(.0,.5,length(v-.5))));}'}))
 playerShadow.rotation.x=-Math.PI/2;scene.add(playerShadow)
 bind()
 function enter(){
  const mark=location.hash.slice(1)
  if(['sunrise','sunset','clouds','golden','afternoon','peaks','cirrus','trees','leaves','willow','sky','sky48','sky137'].includes(mark)){viewLight(mark);return}
  if(site.sunpath.guilin&&!sunTime.realtime)sunTime.toggle(false,true)
  const id=Number(mark)
  jump(Number.isInteger(id)&&id>0&&id<=shots.length?id-1:0)
 }
 enter();window.addEventListener('hashchange',enter);recast(true);last=performance.now()-17
 loop(performance.now())
 window.westTest={jump,shots,sunTime,weather,flock,lakeSide,user,along,reason,closest,floor,roadView,total,get tour(){return auto},get count(){return frames},get step(){return distDone},get calls(){return renderer.info.render.calls},get tris(){return renderer.info.render.triangles}}
 $('load').remove()
}
init().catch(e=>{console.error(e);$('status').textContent='加载未完成，请使用支持 WebGL 2 的新版浏览器。'+e.message})

