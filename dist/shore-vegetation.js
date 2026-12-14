import * as T from './assets/three.js';

// A bowed card has a softer side profile than a rigid cross. The diffuse light
// is already present in the cutouts, so intersecting cards share one exposure.
function branchCard(){
 const g=new T.PlaneGeometry(1,1,6,3),v=g.attributes.position;
 for(let i=0;i<v.count;i++){
  const x=v.getX(i),y=v.getY(i);
  v.setZ(i,.19*(1-4*x*x)+.07*y);
 }
 g.computeBoundingSphere();
 return g;
}

export async function addShoreVegetation(scene,park,field,loadTexture){
 const textures=await Promise.all(['camphor','broadleaf','thicket'].map(n=>loadTexture('shore-'+n+'.webp')));
 const cards=[[],[],[]], transform=new T.Object3D(), shade=new T.Color();
 let seed=38291;
 function random(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;}
 function plant(kind,x,y,n,width,height,tone,azimuth){
  for(let j=0;j<3;j++){
   transform.position.set(x,y,-n);
   transform.rotation.set(.08*(random()-.5),azimuth+j*Math.PI/3,.08*(random()-.5));
   transform.scale.set(width*(.90+.19*random()),height,1);
   transform.updateMatrix();
   shade.setRGB(tone*(.93+.07*random()),tone,tone*(.98+.08*random()));
   cards[kind].push([transform.matrix.clone(),shade.clone()]);
  }
 }
 for(const [x,n,y,sx,sn,sy] of park.crowns){
  const hedge=y-field.height(x,n)<1.4;
  plant(hedge?2:(random()<.58?0:1),x,y,n,(sx+sn)*1.58,sy*3.25,.64+.16*random(),random()*Math.PI);
 }
 // Plant small, interrupted reed and shrub beds on the north and stony east
 // margins. Leave the long open west lawn and the water approach visible.
 for(let i=0;i<park.lake.length;i++){
  const [x,n]=park.lake[i];
  if(!(x>228 || n>74 && x>93) || Math.sin(i*.17)+.58*Math.sin(i*.42)<-.12)continue;
  const prev=park.lake[(i+park.lake.length-1)%park.lake.length],next=park.lake[(i+1)%park.lake.length];
  let ax=next[1]-prev[1],an=prev[0]-next[0];const len=Math.hypot(ax,an);ax/=len;an/=len;
  if(field.shoreDistance(x+ax,n+an)<0){ax=-ax;an=-an;}
  const d=.40+random()*1.3,px=x+d*ax,pn=n+d*an,h=.25+.73*random();
  plant(2,px,field.height(px,pn)+h*.46,pn,h*(1.8+random()),h,.67+.16*random(),Math.atan2(ax,an));
 }
 // A broken second line of woods gives depth behind the surveyed outer trees.
 // It sits outside the playable circuit and follows the existing land elevation.
 for(let i=0;i<135;i++){
  const a=i/135*Math.PI*2;
  if(Math.cos(a*4+.3)+.43*Math.sin(a*9)<-.24)continue;
  for(let j=0;j<2+Math.floor(2.4*(1+Math.sin(a*6)));j++){
   const px=166+Math.cos(a)*(200+24*random())+11*(random()-.5);
   const pn=-16+Math.sin(a)*(157+23*random())+12*(random()-.5);
   const h=4.2+7.2*random(),w=h*(.8+.52*random());
   plant(random()<.63?0:1,px,field.height(px,pn)+h*.45,pn,w,h,.34+.21*random(),random()*Math.PI);
  }
 }
 const geometry=branchCard();
 cards.forEach((instances,i)=>{
  const material=new T.MeshBasicMaterial({map:textures[i],alphaTest:.47,alphaToCoverage:true,side:T.DoubleSide});
  material.onBeforeCompile=shader=>{
   shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
    float canopyShade=.69+.31*smoothstep(.02,.89,vMapUv.y+.08*sin(9.*vMapUv.x));
    diffuseColor.rgb*=vec3(.89,.96,.94)*canopyShade;`);
  };
  const mesh=new T.InstancedMesh(geometry,material,instances.length);
  instances.forEach(([m,c],k)=>{mesh.setMatrixAt(k,m);mesh.setColorAt(k,c);});
  mesh.name=['香樟树冠','阔叶树冠','岸边灌草'][i];
  scene.add(mesh);mesh.layers.enable(2);
 });
}
