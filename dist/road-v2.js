import * as T from './assets/three.js';

// Each cross-section in the Blender export has six points from outer curb to outer curb.
export function finishRoad(geometry,material,asphalt){
 const vertices=geometry.attributes.position,uv=[],curb=[],index=geometry.index.array;
 const cells=new Map(),cell=(x,n)=>Math.floor(x/8)+','+Math.floor(n/8);
 for(let i=0;i<vertices.count;i++){
  uv.push(vertices.getX(i)*.55,vertices.getZ(i)*.55);
  const crossSection=i%6;
  curb.push(crossSection===2||crossSection===3?0:1);
 }
 geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 geometry.setAttribute('curbWeight',new T.Float32BufferAttribute(curb,1));
 asphalt.wrapS=asphalt.wrapT=T.RepeatWrapping;
 material.map=asphalt;material.color.set(0xffffff);
 material.onBeforeCompile=shader=>{
  shader.vertexShader='attribute float curbWeight; varying float vCurb;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvCurb=curbWeight;');
  shader.fragmentShader='varying float vCurb;\n'+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
   diffuseColor.rgb=mix(diffuseColor.rgb*.84,vec3(.34,.32,.28)*(.7+sampledDiffuseColor.r),smoothstep(.26,.78,vCurb));`);
 };
 for(let i=0;i<index.length;i+=3){
  const tri=[index[i],index[i+1],index[i+2]].map(j=>[vertices.getX(j),-vertices.getZ(j),vertices.getY(j)]);
  const xs=tri.map(v=>Math.floor(v[0]/8)),ns=tri.map(v=>Math.floor(v[1]/8));
  for(let x=Math.min(...xs);x<=Math.max(...xs);x++)for(let n=Math.min(...ns);n<=Math.max(...ns);n++){
   const k=x+','+n;
   if(!cells.has(k))cells.set(k,[]);
   cells.get(k).push(tri);
  }
 }
 return function roadHeight(x,n,floor){
  const triangles=cells.get(cell(x,n));
  if(!triangles)return floor;
  for(const [a,b,c] of triangles){
   const ux=b[0]-a[0],uy=b[1]-a[1],vx=c[0]-a[0],vy=c[1]-a[1];
   const det=ux*vy-uy*vx;if(Math.abs(det)<1e-8)continue;
   const s=((x-a[0])*vy-(n-a[1])*vx)/det,t=(ux*(n-a[1])-uy*(x-a[0]))/det;
   if(s>=0&&t>=0&&s+t<=1)return Math.max(floor,a[2]+s*(b[2]-a[2])+t*(c[2]-a[2]));
  }
  return floor;
 };
}
