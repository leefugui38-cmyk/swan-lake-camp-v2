import * as T from './assets/three.js';

function material(color,roughness,metalness=0){return new T.MeshStandardMaterial({color,roughness,metalness});}
const oak=material(0xc39a71,.71),frame=material(0x4c4e45,.53,.50),steel=material(0x778078,.36,.77),lid=material(0x42483f,.40,.62),handle=material(0x322c25,.80),enamel=material(0xe2d6ba,.29,.19);
let model;
function add(parent,geo,mat,x,y,z){
 const mesh=new T.Mesh(geo,mat);mesh.position.set(x,y,z);mesh.castShadow=mesh.receiveShadow=true;parent.add(mesh);return mesh;
}
function curve(parent,points,r,m){
 const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
 return add(parent,new T.TubeGeometry(path,20,r,8,false),m,0,0,0);
}
function lathe(parent,profile,mat,x,y,z){
 return add(parent,new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),48),mat,x,y,z);
}
function oakGrain(){
 const w=256,h=128,data=new Uint8Array(w*h*4);
 let seed=234;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  const a=x/w*Math.PI*2,b=y/h*Math.PI*2;
  const ring=b*10+.64*Math.sin(a)+.33*Math.sin(2*a+b);
  const grain=209+Math.sin(ring)*13-19*Math.pow(.5+.5*Math.cos(ring*3),9)+(seed/4294967296-.5)*11;
  data.set([grain,grain*.96,grain*.91,255],(x+w*y)*4);
 }
 const map=new T.DataTexture(data,w,h);map.colorSpace=T.SRGBColorSpace;map.wrapS=map.wrapT=T.RepeatWrapping;map.generateMipmaps=true;map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter;map.needsUpdate=true;return map;
}
export function fieldTable(parent){
 if(model){const copy=model.clone();parent.add(copy);return copy;}
 model=new T.Group();oak.map=oakGrain();
 for(let j=0;j<7;j++){
  const width=1.14,len=.081,shape=new T.Shape();
  shape.moveTo(-width/2,-len/2);shape.lineTo(width/2,-len/2);shape.lineTo(width/2,len/2);shape.lineTo(-width/2,len/2);shape.closePath();
  const geo=new T.ExtrudeGeometry(shape,{depth:.019,bevelThickness:.003,bevelSize:.003,bevelSegments:2,steps:1});geo.rotateX(-Math.PI/2);
  const uv=geo.attributes.uv,pos=geo.attributes.position;
  for(let i=0;i<uv.count;i++)uv.setXY(i,pos.getX(i)*.8+j*.19,pos.getZ(i)*1.5+j*.27+pos.getY(i)*2);
  add(model,geo,oak,0,.50,(j-3)*.092);
 }
 for(const z of [-.22,.22])for(const s of [-1,1]){
  curve(model,[[s*.47,.02,z],[s*.095,.29,z],[s*-.31,.49,z]],.011,frame);
 }
 const pot=new T.Group();pot.position.set(-.27,.525,.03);model.add(pot);
 lathe(pot,[[.01,.003],[.094,.003],[.119,.016],[.132,.055],[.129,.104],[.11,.130],[.080,.144],[.068,.144]],steel,0,0,0);
 lathe(pot,[[.085,.143],[.089,.149],[.071,.158],[.012,.166],[.001,.166]],lid,0,0,0);
 add(pot,new T.SphereGeometry(.018,14,8),handle,0,.181,0);
 const spout=add(pot,new T.CylinderGeometry(.023,.040,.116,20,1,true),steel,-.134,.102,.025);spout.rotation.z=.89;
 curve(pot,[[-.096,.127,0],[-.093,.231,0],[0,.264,0],[.093,.231,0],[.096,.127,0]],.008,frame);
 curve(pot,[[-.060,.250,0],[0,.264,0],[.060,.250,0]],.012,handle);
 lathe(model,[[.001,.002],[.044,.002],[.054,.102],[.052,.108],[.048,.108],[.041,.014],[.001,.014]],enamel,.01,.525,.14);
 curve(model,[[.058,.609,.14],[.092,.608,.14],[.094,.566,.14],[.059,.552,.14]],.006,enamel);
 const first=model.clone();parent.add(first);return first;
}
