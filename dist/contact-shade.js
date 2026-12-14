import * as T from './assets/three.js';
let shade;
function shadowMaterial(){
 if(shade)return shade;
 const side=96, data=new Uint8Array(side*side*4);
 for(let y=0;y<side;y++)for(let x=0;x<side;x++){
  const dx=Math.abs(2*(x+.5)/side-1),dy=Math.abs(2*(y+.5)/side-1);
  const radius=Math.pow(dx**4+dy**4,.25);
  const opacity=1-T.MathUtils.smoothstep(radius,.32,1);
  const i=(x+side*y)*4;data.set([31,33,38,Math.round(90*opacity)],i);
 }
 const map=new T.DataTexture(data,side,side);map.magFilter=map.minFilter=T.LinearFilter;map.needsUpdate=true;
 shade=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2});
 return shade;
}
export function addContactShade(scene,prop,width,depth,height){
 const geo=new T.PlaneGeometry(width*1.48,depth*1.48,10,10);
 geo.rotateX(-Math.PI/2);geo.rotateY(prop.rotation.y);
 const pos=geo.attributes.position;
 for(let i=0;i<pos.count;i++){
  const x=prop.position.x+pos.getX(i),z=prop.position.z+pos.getZ(i);
  pos.setXYZ(i,x,height(x,-z)+.016,z);
 }
 const mesh=new T.Mesh(geo,shadowMaterial());mesh.renderOrder=1.5;scene.add(mesh);
}
