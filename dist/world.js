import {buildLookout} from './lookout.js';
import {reliefAt} from './meadows.js';
import {addShoreVegetation} from './shore-vegetation.js';
import {fieldTable} from './camp-table.js';
import {addCampGroundcover} from './camp-groundcover.js';
import {addContactShade} from './contact-shade.js';
import * as T from './assets/three.js';

import {finishRoad} from './road-v2.js';
import {loadTerrainV2} from './terrain-v2.js';
import {addStaticSplats} from './static-splats-v2.js';
import {addShoreSplats} from './splats-v2.js';
import {traveller,tent,chair,lamp} from './camp-assets-v2.js';
import {createEnvironment} from './environment-v2.js';

const RAD=Math.PI/180, up=new T.Vector3(0,1,0), A='./assets/';
export const sites=[
 {id:'west',name:'西岸沙坑',en:'WEST BUNKERS',x:26.7,n:27.0,bearing:103,tag:'草甸营位',info:'沿白砂草坪，面向天鹅湖与喀斯特峰林。'},
 {id:'north',name:'北岸草地',en:'NORTH MEADOW',x:110,n:108,bearing:126,tag:'林缘营位',info:'从林荫步道出发，穿过岸边的开阔草地。'},
 {id:'east',name:'东南石岸',en:'STONE SHORE',x:281.5,n:-120.6,bearing:312,tag:'湖岸营位',info:'在天然岸石旁扎营，越过湖面回望双峰。'}
];
export const kit=['帐篷','折叠椅','营灯'];
const vec=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
function mat(c,rough=.87){return new T.MeshStandardMaterial({color:c,roughness:rough});}
const sw={amber:mat(0xc66b2d), cream:mat(0xe7d8b1), dark:mat(0x263a35),metal:mat(0x515953,.46), wood:mat(0x916441), cord:mat(0xc8bb91), green:mat(0x52705e),black:mat(0x282c28)};
function shape(g,geo,m,x,y,z){const o=new T.Mesh(geo,m);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;g.add(o);return o;}
function box(g,m,x,y,z,w,h,d){return shape(g,new T.BoxGeometry(w,h,d),m,x,y,z);}
function ball(g,m,x,y,z,w,h,d){let o=shape(g,new T.SphereGeometry(1,16,12),m,x,y,z);o.scale.set(w,h,d);return o;}
function rod(g,m,a,b,r,r2=r){let A=vec(...a),B=vec(...b),v=B.clone().sub(A),o=shape(g,new T.CylinderGeometry(r2,r,v.length(),9),m,...A.clone().add(B).multiplyScalar(.5).toArray());o.quaternion.setFromUnitVectors(up,v.normalize());return o;}
const inside=(x,n,p)=>{let b=false;for(let i=0,j=p.length-1;i<p.length;j=i++){let [u,v]=p[i],[q,r]=p[j];if((v>n)!=(r>n)&&x<(q-u)*(n-v)/(r-v)+u)b=!b;}return b;};
export async function initWorld(canvas,onFrame){
 let renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));
 renderer.outputColorSpace=T.SRGBColorSpace;renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
 let scene=new T.Scene(),camera=new T.PerspectiveCamera(45,1,.09,2400);scene.background=new T.Color(0xbcd2df);
 const loader=new T.TextureLoader();async function tex(n){let t=await loader.loadAsync(A+n);t.colorSpace=T.SRGBColorSpace;t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());return t;}
 const [park,buffer,hbuf,grass]=await Promise.all([fetch(A+'park.json').then(r=>r.json()),fetch(A+'park.bin').then(r=>r.arrayBuffer()),fetch(A+'height.bin').then(r=>r.arrayBuffer()),tex('grass.webp')]);
 const field=await loadTerrainV2(park,hbuf),height=field.height;
 for(const c of park.crowns)c[2]+=reliefAt(c[0],c[1]);
 const lookout=buildLookout(scene,field);
 const [environment,splats,staticSplats]=await Promise.all([createEnvironment(scene,field,park),addShoreSplats(T,scene,height,park.crowns),addStaticSplats(T,scene,field)]);
 const hemi=new T.HemisphereLight(0xc7d9f4,0x787b69,.88);scene.add(hemi);const sun=new T.DirectionalLight(0xeed0ad,1.12);scene.add(sun,sun.target);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.camera.left=sun.shadow.camera.bottom=-19;sun.shadow.camera.right=sun.shadow.camera.top=19;sun.shadow.camera.far=115;sun.shadow.bias=-.00025;sun.shadow.normalBias=.012;
 scene.fog=new T.FogExp2(0x848f99,.0021);
 const ground=field.createGround(grass);scene.add(ground);ground.layers.enable(2);
 const [stone,asphalt,facade]=await Promise.all([tex('bank-limestone.webp'),tex('asphalt-grain.webp'),tex('west-pavilion-survey.webp')]);
 facade.wrapS=T.MirroredRepeatWrapping;
 let roadHeight=(x,n,floor)=>floor;
 stone.wrapS=stone.wrapT=T.RepeatWrapping;
 const rockShape=new Float32Array(await (await fetch(A+'limestone-shape.bin')).arrayBuffer());
 const palette={sand:0xe5d8b8,rock:0x9d9984,reed:0x98924e,road:0x666863,iron:0x555c55,roof:0xd8d8cd,wall:0xf1ece0,glass:0x66847b,wood:0x9c7554,cloth:0xece5cf,fence:0x687d50,bark:0x685545};
 for(const g of park.groups){
  if(['sand','reed'].includes(g.tag))continue;
  let geom=new T.BufferGeometry();geom.setAttribute('position',new T.BufferAttribute(new Float32Array(buffer,g.offset,g.vertices*3),3));
  geom.setIndex(new T.BufferAttribute(new Uint32Array(buffer,g.offset+g.vertices*12,g.indices),1));geom.computeVertexNormals();
  if(g.tag==='bark'){const pos=geom.attributes.position;for(let i=0;i<pos.count;i++)pos.setY(i,pos.getY(i)+reliefAt(pos.getX(i),-pos.getZ(i)));}
  let m=mat(palette[g.tag]);m.side=T.DoubleSide;if(g.tag==='glass'){m.roughness=.18;m.metalness=.25;}
  if(g.tag==='rock'){
   geom.setAttribute('position',new T.BufferAttribute(rockShape,3));geom.computeVertexNormals();
   m.color.set(0xefede8);
   m.onBeforeCompile=shader=>{
    shader.uniforms.rockFace={value:stone};
    shader.vertexShader='varying vec3 vStone,vStoneNormal;\n'+shader.vertexShader.replace('#include <begin_vertex>',
     '#include <begin_vertex>\nvStone=position;vStoneNormal=normal;');
    shader.fragmentShader='uniform sampler2D rockFace;varying vec3 vStone,vStoneNormal;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
     vec3 w=pow(abs(normalize(vStoneNormal)),vec3(3.));w/=max(dot(w,vec3(1.)),.001);
     vec3 grain=texture2D(rockFace,vStone.zy*vec2(.78,1.15)).rgb*w.x
      +texture2D(rockFace,vStone.xz*vec2(.64,.88)).rgb*w.y
      +texture2D(rockFace,vStone.xy*vec2(.71,1.15)).rgb*w.z;
     diffuseColor.rgb*=grain*mix(.72,1.12,smoothstep(.05,.46,vStone.y));`);
   };
   m.customProgramCacheKey=()=> 'smooth-shore-limestone';
  }else if(g.tag==='iron'){
   // This survey lamp stands between the southeast viewing position and its chase camera.
   // Remove only that pole and its two fittings at this location.
   const index=geom.index.array,position=geom.attributes.position,filtered=[];
   for(let j=0;j<index.length;j+=3){
    const i=index[j];if(Math.hypot(position.getX(i)-281,position.getZ(i)-119)>1.4)filtered.push(index[j],index[j+1],index[j+2]);
   }
   geom.setIndex(filtered);
  }
  if(g.tag==='road')roadHeight=finishRoad(geom,m,asphalt);
  if(g.tag==='wall'){
   const position=geom.attributes.position,index=geom.index.array,uv=new Float32Array(position.count*2);
   const ab=vec(),ac=vec(),a=vec(),b=vec(),c=vec();
   let start=0,last=-1;
   for(let i=0;i<index.length;i+=3){
    a.fromBufferAttribute(position,index[i]);b.fromBufferAttribute(position,index[i+1]);c.fromBufferAttribute(position,index[i+2]);
    ab.subVectors(b,a);ac.subVectors(c,a);
    const facadeFace=ab.cross(ac).x>45 && a.x<25 && a.z< -16 && a.z> -68;
    const slot=facadeFace?1:0;
    if(last>=0&&last!==slot){geom.addGroup(start,i-start,last);start=i;}
    last=slot;
    if(facadeFace){
     const angled=Math.abs(a.x-b.x)+Math.abs(a.x-c.x)>.3;
     for(const id of [index[i],index[i+1],index[i+2]]){
      uv[2*id]=(-position.getZ(id)-(angled?52.59:17.30))/(angled?8.0:9.35);
      uv[2*id+1]=(position.getY(id)-(angled?1.32:2.16))/3.38;
     }
    }
   }
   geom.addGroup(start,index.length-start,last);geom.setAttribute('uv',new T.BufferAttribute(uv,2));
   m=[m,new T.MeshStandardMaterial({map:facade,color:0xe2e6de,roughness:.84,side:T.DoubleSide})];
  }
  let o=new T.Mesh(geom,m);o.castShadow=!['road','sand','reed'].includes(g.tag);o.receiveShadow=true;scene.add(o);o.layers.enable(2);
 }
 await addShoreVegetation(scene,park,field,tex);
 const grassCover=addCampGroundcover(T,scene,field,sites,park);
 let gameObjects=new T.Group();scene.add(gameObjects);const avatar=traveller();scene.add(avatar.root);
 function place(o,x,n,rot=0){o.position.set(x,height(x,n)+.04,-n);o.rotation.y=rot;return o;}
 const tents=[],campLights=[];
 const reflection=await tex('twilight-light.webp');reflection.mapping=T.EquirectangularReflectionMapping;
 scene.environment=reflection;scene.environmentIntensity=.65;
 const lanternLight=new T.PointLight(0xffb978,3.2,6,2),tentLight=new T.PointLight(0xffbc72,4.8,5,2);
 scene.add(lanternLight,tentLight);

 sites.forEach((s,i)=>{let o=tent(gameObjects,i===0?sw.amber:sw.cream);place(o,s.x+6,s.n-4,-2.10+i*.9);tents.push(o);
  let ch=chair(gameObjects);place(ch,s.x+3.55,s.n-4.8,-1.55);
  const table=place(fieldTable(gameObjects),s.x+3.15,s.n-3.75,.38);
  const l=lamp(gameObjects);
  l.position.set(.34,.535,-.09).applyAxisAngle(up,table.rotation.y).add(table.position);
  campLights.push({lantern:l,tent:o});
  for(const [prop,width,depth] of [[o,3.45,3.35],[ch,.83,.76],[table,1.12,.7]]){
   addContactShade(scene,prop,width,depth,height);
  }
 });
 let yaw=0,pitch=.11,zoom=5.8,moveTime=0,face=0,current=0,joy={x:0,y:0},keys=new Set(),drag=null,paused=false,marker=vec(),w=1,h=1;
 const placed=sites.map(()=>[null,null,null]);
 function restore(i,ids){ids.forEach(k=>deploy(i,k));}
 function deploy(i,k){if(placed[i][k])return;let s=sites[i],offset=[[-.6,-5.6],[1.35,-4.2],[1.85,-4.5]][k],o=[tent,chair,lamp][k](gameObjects,k===0?sw.green:undefined);placed[i][k]=place(o,s.x+offset[0],s.n+offset[1],-.54);}
 let followHeight;
 function jump(i){followHeight=undefined;current=i;let s=sites[i];place(avatar.root,s.x,s.n);yaw=s.bearing*RAD;face=-yaw;avatar.root.rotation.y=face;pitch=.115;zoom=5.7;}
 function can(x,n){
  if(lookout.blocks(x,n))return false;
  if(!field.walkable(x,n)||field.shoreDistance(x,n)<.55||inside(x,n,park.lake))return false;
  if((x>10&&x<20&&n>15&&n<55)||(x>62&&x<80&&n>85&&n<94))return false;
  for(let i=0;i<sites.length;i++){let s=sites[i];if(Math.hypot(x-s.x-6,n-s.n+4)<1.45)return false;if(placed[i][0]&&Math.hypot(x-s.x+.6,n-s.n+5.6)<1.25)return false;}
  return true;
 }
 function resize(){const r=canvas.getBoundingClientRect();w=r.width;h=r.height;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}
 new ResizeObserver(resize).observe(canvas);resize();jump(0);
 const stop=()=>{keys.clear();joy.x=joy.y=0;drag=null;};window.addEventListener('blur',stop);
 window.addEventListener('keydown',e=>{if(paused||e.target.matches('input,textarea'))return;if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyW','KeyA','KeyS','KeyD','ShiftLeft','ShiftRight'].includes(e.code)){e.preventDefault();keys.add(e.code);}});
 window.addEventListener('keyup',e=>keys.delete(e.code));
 const mouseHelp=document.querySelector('#mouseHelp');
 let freeLook=false;
 function setFreeLook(active){
  freeLook=active;
  mouseHelp.textContent=active?'Esc 释放鼠标':'点击画面环顾';
  canvas.classList.toggle('drag',active);
 }
 function releaseView(){
  if(document.pointerLockElement===canvas)document.exitPointerLock();
  setFreeLook(false);drag=null;
 }
 function orbit(dx,dy){
  yaw=T.MathUtils.euclideanModulo(yaw+dx*.0034,Math.PI*2);
  pitch=T.MathUtils.clamp(pitch+dy*.0031,-.46,1.30);
 }
 document.addEventListener('pointerlockchange',()=>{setFreeLook(document.pointerLockElement===canvas);drag=null;});
 window.addEventListener('blur',releaseView);
 window.addEventListener('keydown',e=>{if(e.code==='Escape')releaseView();});
 canvas.addEventListener('pointerdown',e=>{
  if(paused||e.button!==0)return;
  if(e.pointerType==='mouse'){
   if(document.pointerLockElement===canvas)return;
   if(freeLook){releaseView();return;}
   setFreeLook(true);
   // Embedded browsers may decline pointer lock. Local pointer movement still controls the view.
   try{canvas.requestPointerLock?.()?.catch(()=>{});}catch{}
  }else{
   drag={x:e.clientX,y:e.clientY,id:e.pointerId};
   canvas.setPointerCapture(e.pointerId);
  }
 });
 document.addEventListener('mousemove',e=>{
  if(!paused&&freeLook&&(document.pointerLockElement===canvas||e.target===canvas))orbit(e.movementX,e.movementY);
 });
 canvas.addEventListener('pointermove',e=>{
  if(!drag||drag.id!==e.pointerId||paused)return;
  orbit(e.clientX-drag.x,e.clientY-drag.y);
  drag.x=e.clientX;drag.y=e.clientY;
 });
 const end=e=>{if(drag?.id===e.pointerId)drag=null;};
 canvas.addEventListener('pointerup',end);canvas.addEventListener('pointercancel',end);
 canvas.addEventListener('wheel',e=>{e.preventDefault();zoom=T.MathUtils.clamp(zoom+e.deltaY*.008,2.7,11);},{passive:false});
 let last=performance.now(),t0=0;const target=vec(),campos=vec();
 function update(now){
  const dt=Math.min((now-last)/1000,.10);last=now;t0+=dt;
  let dx=(keys.has('KeyD')||keys.has('ArrowRight')?1:0)-(keys.has('KeyA')||keys.has('ArrowLeft')?1:0)+joy.x;
  let dz=(keys.has('KeyW')||keys.has('ArrowUp')?1:0)-(keys.has('KeyS')||keys.has('ArrowDown')?1:0)-joy.y;
  let amt=paused?0:Math.min(1,Math.hypot(dx,dz)),p=avatar.root.position;
  if(amt){let len=Math.hypot(dx,dz);dx/=len;dz/=len;let vx=dx*Math.cos(yaw)+dz*Math.sin(yaw),vz=dx*Math.sin(yaw)-dz*Math.cos(yaw);let sp=(keys.has('ShiftLeft')||keys.has('ShiftRight')?6.5:3.5)*dt*amt;
   if(can(p.x+vx*sp,-p.z))p.x+=vx*sp;if(can(p.x,-p.z-vz*sp))p.z+=vz*sp;
   let wanted=-Math.atan2(vx,-vz);face+=Math.atan2(Math.sin(wanted-face),Math.cos(wanted-face))*Math.min(1,dt*13);avatar.root.rotation.y=face;moveTime+=sp*3.8;
  }
  p.y=lookout.floor(p.x,-p.z,roadHeight(p.x,-p.z,height(p.x,-p.z)))+.035;avatar.animate(moveTime,amt);
  let best=Infinity;sites.forEach((s,i)=>{let d=Math.hypot(p.x-s.x,-p.z-s.n);if(d<best){current=i;best=d;}});
  const lit=campLights[current],portable=placed[current][2]??lit.lantern;
  lanternLight.position.copy(portable.position);lanternLight.position.y+=.27;
  tentLight.position.set(.31,1.19,-.075).applyMatrix4(lit.tent.matrixWorld);
  const reach=zoom*Math.cos(pitch);
  const behindX=p.x-Math.sin(yaw)*reach,behindZ=p.z+Math.cos(yaw)*reach;
  // Filter the chase pivot only. Character feet and collision remain on the sampled terrain.
  followHeight=followHeight===undefined?p.y:T.MathUtils.lerp(followHeight,p.y,1-Math.exp(-dt*9));
  const eyeHeight=followHeight+1.37;
  const desiredY=eyeHeight+zoom*Math.sin(pitch);

  const shoulder=.24+.53*(1-T.MathUtils.smoothstep(zoom,2.7,5.7));
  const sideX=Math.cos(yaw)*shoulder,sideZ=Math.sin(yaw)*shoulder;
  const cx=behindX+sideX,cz=behindZ+sideZ;
  campos.set(cx,Math.max(height(cx,-cz)+.32,desiredY),cz);
  target.set(p.x+sideX,eyeHeight+Math.min(1.45,campos.y-desiredY),p.z+sideZ);
  lookout.clipCamera(target,campos);
  camera.position.copy(campos);camera.lookAt(target);camera.updateMatrixWorld();
  sun.position.set(p.x-28,p.y+18,p.z-20);sun.target.position.copy(p);environment.update(t0,renderer,camera);splats.update(camera);staticSplats.update(camera);grassCover.update(p,t0);
  let s=sites[current];marker.set(s.x+6,height(s.x+6,s.n-4)+2.46,-s.n+4);
  let local=camera.worldToLocal(marker.clone());marker.project(camera);
  onFrame({i:current,d:best,x:p.x,n:-p.z,yaw:(yaw/RAD%360+360)%360,mark:{x:(marker.x*.5+.5)*w,y:(.5-marker.y*.5)*h,visible:local.z<0&&best<32&&Math.abs(marker.x)<.91&&Math.abs(marker.y)<.82}});
  if(qa) qa.frame({x:p.x,n:-p.z,yaw,clearance:field.shoreDistance(p.x,-p.z),inLake:inside(p.x,-p.z,park.lake),dt});
  renderer.render(scene,camera);requestAnimationFrame(update);
 }
 const qa=new URLSearchParams(location.search).has('survey-test') ? (window.surveyTest={
  frame(){},heading(rad){yaw=rad;},state(){let p=avatar.root.position;return {x:p.x,n:-p.z,height:p.y,inLookout:lookout.inside(p.x,-p.z),yaw,pitch,freeLook,cameraElevation:Math.asin(camera.getWorldDirection(vec()).y),groundClearance:camera.position.y-height(camera.position.x,-camera.position.z)};}
 }) : null;
 requestAnimationFrame(update);
 return {jump,restore,deploy,setJoy(x,y){joy={x,y}},pause(b){paused=b;stop();if(b)releaseView();},recenter(){yaw=sites[current].bearing*RAD;pitch=.115;zoom=5.7;},lake:park.lake,remove(i,k){if(placed[i][k]){gameObjects.remove(placed[i][k]);placed[i][k]=null;}}};
}
