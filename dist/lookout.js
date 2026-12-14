import * as T from './assets/three.js';
import {plots} from './meadows.js';

export function buildLookout(scene,terrain){
 const plot=plots.find(p=>p.built),{x,n,w,d}=plot,half=w/2,end=d/2;
 const floor=terrain.height(x,n)+.095,group=new T.Group();
 group.position.set(x,floor,-n);group.name=plot.name;scene.add(group);
 const timber=new T.MeshStandardMaterial({color:0x916b4e,roughness:.91});
 const trim=new T.MeshStandardMaterial({color:0x534e42,roughness:.84});
 const metal=new T.MeshStandardMaterial({color:0x41504c,metalness:.38,roughness:.64});
 const walls=[],solid=[];
 function box(material,cx,cy,cz,width,height,depth,blocks=false){
  const mesh=new T.Mesh(new T.BoxGeometry(width,height,depth),material);
  mesh.position.set(cx,cy,cz);mesh.castShadow=mesh.receiveShadow=true;mesh.layers.enable(2);group.add(mesh);
  if(blocks){walls.push([cx,cz,width/2,depth/2]);solid.push(mesh);}
  return mesh;
 }
 box(trim,0,-.12,0,w,.24,d);
 for(let i=0;i<24;i++)box(timber,-half+(i+.5)*w/24,.006,0,w/24-.012,.016,d);
 // Side windows sit above a low solid sill. The central south opening is the door.
 for(const side of [-1,1]){
  box(timber,side*half,.53,0,.16,1.06,d,true);
  for(const z of [-end,0,end])box(trim,side*half,1.6,z,.18,3.2,.18,true);
  box(trim,side*half,2.97,0,.18,.32,d,true);
  const panel=(w-2.4)/2;
  const centre=side*(half-panel/2);
  box(timber,centre,.55,end,panel,1.10,.18,true);
  box(timber,centre,2.69,end,panel,.57,.18);
  for(const offset of [-1,1])box(trim,centre+offset*(panel/2-.085),1.75,end,.17,1.37,.19);
  box(trim,centre,1.75,end,.065,1.37,.15);
  box(trim,centre,1.10,end,panel+.04,.095,.27);
  for(let j=1;j<6;j++)box(trim,centre,.16*j,end+.092,panel,.012,.012);
 }
 box(timber,0,1.5,-end,w,3,.18,true);
 for(let i=0;i<18;i++)box(trim,(i+.5)*w/18-half,1.48,-end+.11,.045,2.9,.04);
 const roof=box(metal,0,3.24,0,w+.9,.20,d+1);roof.rotation.x=-.055;solid.push(roof);
 for(const z of [-1.3,1.3])box(trim,0,3.03,z,w+.4,.18,.16);
 box(timber,0,.43,-end+.63,4.2,.14,.57,true);
 for(const dx of [-1.65,1.65])box(trim,dx,.21,-end+.63,.18,.42,.41);
 const lamp=box(new T.MeshStandardMaterial({color:0xffdda7,emissive:0xf9c789,emissiveIntensity:.7}),0,2.3,-end+.13,.5,.14,.09);
 lamp.castShadow=false;
 const glow=new T.PointLight(0xffda9a,9,6,2);glow.position.set(0,2.35,-end+.5);group.add(glow);
 for(let i=0;i<17;i++){
  const seam=box(metal,-half+i*w/16,3.348,0,.034,.036,d+.90);
  seam.rotation.x=roof.rotation.x;
 }
 const label=document.createElement('canvas');label.width=768;label.height=160;
 const ink=label.getContext('2d');ink.fillStyle='#37413a';ink.fillRect(0,0,768,160);
 ink.fillStyle='#f1e6cc';ink.font='600 84px sans-serif';ink.textAlign='center';ink.fillText(plot.name,384,108);
 const signMap=new T.CanvasTexture(label);signMap.colorSpace=T.SRGBColorSpace;
 const sign=new T.Mesh(new T.PlaneGeometry(2.35,.49),new T.MeshBasicMaterial({map:signMap}));
 sign.position.set(0,2.78,end+.105);group.add(sign);solid.push(sign);
 const ray=new T.Raycaster(),dir=new T.Vector3();
 return {
  inside(px,pn){return Math.abs(px-x)<half && Math.abs(pn-n)<end;},
  blocks(px,pn){return walls.some(([cx,cz,hw,hd])=>Math.abs(px-x-cx)<hw+.24&&Math.abs(n-pn-cz)<hd+.24);},
  floor(px,pn,h){return Math.abs(px-x)<=half&&Math.abs(pn-n)<=end?Math.max(floor+.014,h):h;},
  clipCamera(target,eye){
   if(Math.abs(target.x-x)>half+13||Math.abs(target.z+n)>end+13)return;
   dir.subVectors(eye,target);ray.far=dir.length();ray.set(target,dir.normalize());
   const hit=ray.intersectObjects(solid,false)[0];if(hit)eye.copy(target).addScaledVector(dir,Math.max(.13,hit.distance-.18));
  }
 };
}
