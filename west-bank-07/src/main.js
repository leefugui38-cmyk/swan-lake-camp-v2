import * as T from 'three'
import {windVolume} from './weather.js'
import {refineCard} from './foliage.js'
import {refineGround} from './ground.js'
import {lakeShader} from './water.glsl.js'
import {atmosphere,loadAtmosphere} from './atmosphere.js'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {campground} from './game.js'
import site from './scene.json'
import {grove} from './grove.js'
import {plants,meadow} from './plants.js'
import {createSwans} from './swans.js'
import {dayCycle,solar} from './solar.js'
let updateTrees,updatePlants,updateGrass,flock,sunTime,hemi
const leafLights=[],bulbs=new Set(),sunRef=new T.Vector3()
const $=id=>document.getElementById(id), canvas=$('world'), rad=Math.PI/180, {path,blocks,trees,rocks,axes:[xs,ys]}=site
const clamp=T.MathUtils.clamp, mix=T.MathUtils.lerp,near=(a,b,c,d)=>Math.hypot(a-c,b-d)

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
function floor(x,n,rd){
 // All 1,908 road segments lie outside the camp patch. This avoids a full
 // road lookup for every shoe lug when the actors are around the table.
 if((x-46)**2+(n-25)**2<=25)return hAt(x,n)
 if(rd===undefined)rd=closest(x,n)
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
let parts=0
function progress(){
 $('bar').style.width=(++parts/12*100)+'%'
}
async function read(id){
 const tag=$('data-'+id)
 let data
 if(tag){
  const s=atob(tag.textContent),a=new Uint8Array(s.length)
  for(let i=0;i<a.length;i++)a[i]=s.charCodeAt(i)
  tag.remove();data=new Blob([a]).stream()
 }else{
  const res=await fetch('/data/'+id+'.bin')
  if(!res.ok)throw Error('读取场景失败 '+id)
  data=res.body
 }
 const b=await new Response(data.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
 progress();return b
}
async function image(id,color=true){
 const tag=$('data-'+id), ext={sprigs:'png',sky:'jpg',ripples:'webp'}[id]
 const m=await new T.TextureLoader().loadAsync(tag?'data:image/'+(ext==='jpg'?'jpeg':ext)+';base64,'+tag.textContent:'/data/'+id+'.'+ext)
 tag?.remove();progress()
 m.wrapS=T.RepeatWrapping
 if(color)m.colorSpace=T.SRGBColorSpace;else m.wrapT=T.RepeatWrapping
 return m
}

const horizonDef=site.horizon.slice(1).map(([a,s],i)=>{let [b,t]=site.horizon[i];return 'shift+='+ (s-t).toFixed(7)+'*clamp((uv.x-'+((b+180)/360).toFixed(8)+')/'+((a-b)/360).toFixed(8)+',0.,1.);'}).join('\n')
const envFn=atmosphere(horizonDef,mobile).replace('vec3 horizon(', 'vec3 rawLakeHorizon(')+"\nvec3 horizon(vec3 p,vec3 ray,float lod){\n vec3 src=rawLakeHorizon(p,ray,lod);\n float luma=dot(src,vec3(.2126,.7152,.0722));\n float lift=clamp(ray.y*2.,0.,1.);\n vec3 haze=mix(vec3(.009,.018,.037),vec3(.323,.407,.465),uDay);\n vec3 cloud=vec3(.79,.92,1.035)*luma*(.48-.08*lift)+haze*(.41-.18*lift);\n float veil=clamp(wx.x*(.74+.25*wx.y),0.,1.);\n return mix(src,cloud,veil);\n}\n"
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
 mirror=new T.WebGLRenderTarget(mobile?376:720,mobile?256:430,{depthBuffer:true})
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

let newView=true,play
function scale(){
 let w=innerWidth,h=innerHeight
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.8,Math.sqrt((mobile?795000:1536000)/(w*h))))
 renderer.setSize(w,h,false);cam.aspect=w/h;cam.fov=clamp(2*Math.atan(.79/Math.max(1,cam.aspect))/rad,55,77)
 cam.updateProjectionMatrix();newView=true
}
function loop(now){
 requestAnimationFrame(loop)
 let elapsed=(now-last)/1000,dt=Math.min(.10,elapsed)
 if(document.hidden){last=now;return}
 if(dt<.001)return
 last=now;clock.value+=dt;frames++
 flock.update(dt,sunTime.step(Math.min(elapsed,1),user))
 weather.step(Math.min(.25,elapsed),sunTime,solar.uSun.value,user)
 if(solar.uSun.value.y>0)shadow.intensity=solar.uRise.value*(1.03+1.63*Math.sqrt(solar.uSun.value.y))*(1-.81*air.sunCloud.value)
 moving=play.step(dt)
 updatePlants(newView);updateGrass();updateTrees(newView)
 recast(newView)
 if((moving&&frames%(mobile?3:2)===0)||frames%12===0)renderer.shadowMap.needsUpdate=true
 lakeWx.pre(dt)
 drawMirror(newView);lakeWx.draw();renderer.render(scene,cam);lakeWx.post()
 play.after()
 newView=false
}

async function init(){
 renderer=new T.WebGLRenderer({canvas,antialias:!mobile,powerPreference:'high-performance'})
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false
 scene=new T.Scene();cam=new T.PerspectiveCamera(56,1,.047,1900);scale();window.addEventListener('resize',scale)
 let [model,grid,env,normal,field,volume,canopy,sprigs,hostBytes,guestBytes]=await Promise.all([read('model'),read('grid'),image('sky'),image('ripples',false),read('field'),read('clouds'),read('canopy'),image('sprigs'),read('hero'),read('guest')])
 weather=windVolume(volume,renderer,lakeWx)
 air=loadAtmosphere(weather.fields,renderer,mobile);air.wx=lakeWx.uniform;lakeWx.init()
 sky=env;wet=normal;heights=new Int16Array(grid)
 $('status').textContent='正在铺设环湖公路与湖面'
 let [gl,host,visitor]=await Promise.all([model,hostBytes,guestBytes].map(b=>new GLTFLoader().parseAsync(b,'')))
 gl.scene.traverse(o=>{if(o.name.startsWith('14_'))o.visible=false});applyMaterials(gl.scene);partition(gl.scene);scene.add(gl.scene);flock=createSwans(gl.scene,site);updatePlants=plants(gl.scene,user,clock,mobile);updateTrees=grove(scene,user,canopy,sprigs,weather,mobile);updateGrass=meadow(scene,site,field,hAt,user,clock,mobile);surface();for(const o of wetMeshes){o.material=water.material;water.add(o)}lights()
 await lakeWx.ready;sunTime=dayCycle(scene,shadow,hemi,site,leafLights,bulbs,lakeWx.now);sunTime.step(0,user)
 const sand=new Int16Array(field,241*201*2)
 play=campground({host,visitor,scene,canvas,cam,user,floor,reason,closest,sand,solar,lakeWx,renderer,mobile})
 progress()
 recast(true);last=performance.now()-17
 loop(performance.now());progress()
 $('load').classList.add('ready');setTimeout(()=>$('load')?.remove(),750)
}

const lakeWx=(()=>{
 const uniform={value:new T.Vector4(0,0,0,0)},w=uniform.value
 const file=location.protocol==='file:'
 const localForecast='https://api.open-meteo.com/v1/forecast?latitude=25.3&longitude=110.4&current=temperature_2m,wind_speed_10m,wind_gusts_10m,precipitation,weather_code,wind_direction_10m,cloud_cover&wind_speed_unit=ms&timezone=Asia%2FShanghai'
 let epoch=null,anchor=0,busy=false,wind=null,sky=null,cloud=null,cover=0,drops=0,line,mod,base={}
 const now=()=>file||epoch===null?Date.now():epoch+(performance.now()-anchor)
 const compass=['北','东北','东','东南','南','西南','西','西北']
 const name=c=>c===0?'晴':c===1?'少云':c===2?'多云':c===3?'阴':c<=48?'雾':c<=59?'毛毛雨':c<70?'雨':c<80?'雪':c<85?'阵雨':c<90?'阵雪':'雷暴'
 let unlock
 const ready=file?Promise.resolve():new Promise(ok=>{unlock=ok})
 function report(current){
  const c=current||{},t=c.temperature_2m,v=c.wind_speed_10m,g=c.wind_gusts_10m,r=c.precipitation,code=c.weather_code,b=c.wind_direction_10m,cc=c.cloud_cover
  if(![t,v,g,r,code,b,cc].every(Number.isFinite)||!/^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(c.time)||Math.abs(now()-Date.parse(c.time.slice(0,16)+'+08:00'))>=3600000){
   wind=cloud=null;cover=drops=0
   $('wxShort').textContent='暂无天气'
   $('wxDetails').textContent='风云暂用场景默认值'
   $('wxDetails').removeAttribute('title')
   $('wxSource').textContent='未取得近期天气，将自动重试'
   return
  }
  const wet=r>0||code>=51, fog=code===45||code===48
  cloud=Math.max(0,Math.min(1,Math.max(cc/100,wet?.91:fog?.82:0)))
  cover=Math.max(wet?.92:0,fog?.95:0,Math.max(0,(cloud-.33)/.67)**1.4*.74)
  drops=wet?Math.min(1,.23+.45*Math.sqrt(Math.max(0,r))):0
  wind=[b*Math.PI/180,v]
  $('wxShort').textContent=''+name(code)+'　'+t+'°C'
  $('wxDetails').textContent=compass[Math.round(b/45)%8]+'风 '+v+' m/s　降水 '+r+' mm'
  $('wxDetails').title='风向 '+b+'°　阵风 '+g+' m/s　总云量 '+cc+'%'
  $('wxSource').textContent=c.time.slice(5,16).replace('T',' ')+' 模型估算'
 }
 let timer
 async function sync(){
  if(busy)return
  busy=true
  clearTimeout(timer)
  const ctl=new AbortController(),timeout=setTimeout(()=>ctl.abort(),8500)
  let delay=file?600000:60000
  try{
   const began=performance.now()
   const res=await fetch(file?localForecast:'/api/guilin',{cache:'no-store',signal:ctl.signal,credentials:file?'omit':'same-origin',referrerPolicy:'no-referrer'})
   if(!res.ok)throw Error()
   const data=await res.json()
   if(!file){
    if(!Number.isSafeInteger(data.epoch)||data.epoch<1e12||data.epoch>4e12)throw Error()
    epoch=data.epoch
    anchor=(began+performance.now())*.5
    unlock()
   }
   $('clockMode').textContent=file?'设备校时':'实时'
   report(data.current)
   if(data.current==null)delay=60000
  }catch{
   report(null)
   if(file)$('clockMode').textContent='设备校时'
   else if(epoch!==null)$('clockMode').textContent='暂离线'
   else{
    $('clockMode').textContent='设备校时';unlock()
   }
   delay=15000
  }finally{
   clearTimeout(timeout);busy=false;timer=setTimeout(sync,delay)
  }
 }
 sync()
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()})
 window.addEventListener('pageshow',e=>{if(e.persisted)sync()})
 window.addEventListener('online',sync)
 function init(){
  const head=$('wxSummary'),toggle=on=>head.setAttribute('aria-expanded',String(on))
  toggle(!mobile&&innerWidth>800&&innerHeight>525)
  head.onclick=()=>toggle(head.getAttribute('aria-expanded')!=='true')
  window.addEventListener('resize',()=>{if(innerWidth<=800||innerHeight<=525)toggle(false)})
  if(file)$('clockMode').textContent='设备校时'
    const n=mobile?1700:5200,g=new T.BufferGeometry(),a=new Float32Array(6*n)
  for(let i=0;i<n;i++){const x=Math.random(),z=Math.random();a.set([x,0,z,x,1,z],i*6)}
  g.setAttribute('position',new T.BufferAttribute(a,3))
  mod=new T.ShaderMaterial({transparent:true,depthTest:true,depthWrite:false,uniforms:{wx:uniform,uDay:solar.uDay,uDrift:{value:new T.Vector3()}},
  vertexShader:`
  uniform vec4 wx;
  uniform vec3 uDrift;
  varying float opacity;
  void main(){
   float seed=fract(position.x*73.15+position.z*14.33);
   vec3 cell=vec3(28.,13.,28.);
   vec3 base=vec3(position.x,seed,position.z)*cell+uDrift;
   vec3 pos=mod(base-cameraPosition+.5*cell,cell)-.5*cell;
   float depth=length(pos);
   vec3 tip=vec3(wx.z*.38,-8.3,wx.w*.38)*position.y*(.010+.012*seed);
   vec4 v=viewMatrix*vec4(cameraPosition+pos+tip,1.);
   gl_Position=projectionMatrix*v;
   opacity=(.17+.26*seed)*(.45+.55*position.y)*smoothstep(.65,2.5,depth)*(1.-smoothstep(8.,14.,depth))*sqrt(wx.y);
  }`,
  fragmentShader:`
  uniform float uDay;
  varying float opacity;
  void main(){
    gl_FragColor=vec4(mix(vec3(.108,.17,.24),vec3(.68,.79,.85),uDay),opacity);
    #include <colorspace_fragment>
  }`})
  line=new T.LineSegments(g,mod);line.visible=false;line.frustumCulled=false;line.renderOrder=998;scene.add(line)
  base.shadow=0;base.color=new T.Color();base.mist=new T.Color()
  sky=cloud
 }
 function pre(dt){
  const k=1-Math.exp(-dt*2)
  w.x+=(cover-w.x)*k;w.y+=(drops-w.y)*k
  sky=cloud===null?null:sky===null?cloud:sky+(cloud-sky)*k
  const [a,v]=wind||[0,1]
  w.z+=(-Math.sin(a)*v-w.z)*k;w.w+=(Math.cos(a)*v-w.w)*k
  const d=mod.uniforms.uDrift.value
  d.x=(d.x+w.z*.38*dt)%28;d.z=(d.z+w.w*.38*dt)%28;d.y=(d.y-8.3*dt)%13
  base.shadow=shadow.intensity;base.hemi=hemi.intensity;base.fog=scene.fog.density;base.color.copy(scene.fog.color)
  shadow.intensity*=1-w.x*.974;hemi.intensity*=1-w.x*.29
  const day=solar.uDay.value
  scene.fog.color.lerp(base.mist.setRGB(.008+.268*day,.014+.314*day,.033+.343*day),w.x*.92)
  scene.fog.density+=.0021*w.x+.00125*w.y
 }
 function draw(){
  line.visible=w.y>.02
  line.geometry.setDrawRange(0,2*Math.round((mobile?1700:5200)*w.y))
 }
 function post(){
  line.visible=false;shadow.intensity=base.shadow;hemi.intensity=base.hemi
  scene.fog.density=base.fog;scene.fog.color.copy(base.color)
 }

 return {now,ready,uniform,init,pre,draw,post,get wind(){return wind},get cloud(){return sky}}
})()

init().catch(e=>{console.error(e);$('status').textContent='加载未完成，请使用支持 WebGL 2 的新版浏览器。'+e.message})

