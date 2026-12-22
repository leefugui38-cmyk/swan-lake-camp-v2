import {thinBlade,bladeUV,leafSurface} from './foliage.js'
import {solar} from './solar.js'
import * as T from 'three'
// Rebuild linked Blender meshes as GPU instance batches. Near leaves grow from the exported twig tips.
export function plants(root,user,clock,mobile){
 const groups=new Map(),tiers=[]
 root.updateMatrixWorld(true)
 const materialCache=new Map()
 const radii={BranchWood:44,LeafDetail:24,ReedBlade:56,GrassTip:11,Plume:37}
 root.traverse(o=>{
  if(!o.isMesh||!radii[o.material.name])return
  let g=groups.get(o.geometry)
  if(!g){g=[];groups.set(o.geometry,g)}
  g.push(o)
 })
 for(let [geo,objects] of groups){
  let key=objects[0].material.name,far=radii[key],wood=key==='BranchWood',reeds=key==='ReedBlade'||key==='Plume'
  if(key==='LeafDetail')bladeUV(geo,T)
  let mat=materialCache.get(key)
  if(!mat){
   let color={ReedBlade:0xfff4d5,Plume:0xfff2d2,LeafDetail:0xdceaaa,GrassTip:0xd2e3a1,BranchWood:0xbfb6ac}[key]
   mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,color})
   mat.name=key;mat.shadowSide=T.DoubleSide
   mat.onBeforeCompile=sh=>{
    sh.uniforms.wind=clock;sh.uniforms.day=solar.uDay
    sh.vertexShader='uniform float wind; varying vec3 localPlant;\n'+sh.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    localPlant=position;
    vec4 worldStem=instanceMatrix*vec4(position,1.);
    float gust=.56*sin(worldStem.x*1.23+worldStem.z*.22+wind*1.63)+.31*sin(worldStem.z*.83-wind*.72);
    transformed.x+=${wood?'0.':reeds?'.055*gust*pow(max(0.,position.y),1.7)':key==='LeafDetail'?'.014*gust':'.067*gust*position.y'};
    `)
    if(!wood){
     thinBlade(sh,key,mobile)
     if(key==='LeafDetail')leafSurface(sh,mobile)
     // Wind changes a blade's orientation as well as its position. Bend
     // broad leaves about their veins, and reed blades gradually from root to tip.
     sh.vertexShader=sh.vertexShader.replace('#include <beginnormal_vertex>',`
      #include <beginnormal_vertex>
      vec3 anchor=instanceMatrix[3].xyz;
      float swing=sin(dot(position,vec3(1.64,.75,1.18))+wind*1.56+anchor.x+.63*anchor.z)
                  *${reeds?'.083*smoothstep(.12,1.32,position.y)':key==='GrassTip'?'.041':'.063'};
      objectNormal.xy+=swing*vec2(objectNormal.y,-objectNormal.x);
     `)
    }
    sh.fragmentShader='uniform float day;varying vec3 localPlant;\n'+sh.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    ${wood?`float ridge=sin(188.*localPlant.x+1.6*sin(localPlant.y*3.)+sin(localPlant.z*48.));
    diffuseColor.rgb*=vec3(.95,.99,1.08)*(.89+.15*ridge+.17*sin(localPlant.z*151.+localPlant.y*3.)+.09*sin(localPlant.y*37.+localPlant.x*79.));`:
    'diffuseColor.rgb*='+ (key==='LeafDetail'?'1.31':key==='GrassTip'?'1.27':'1.07')+';'}
    `).replace('#include <opaque_fragment>',`
     outgoingLight+=diffuseColor.rgb*(.018+.982*day)*${wood?'.065':key==='LeafDetail'?'.245':key==='Plume'?'.21':'.147'};
     #include <opaque_fragment>`)
   }
   mat.customProgramCacheKey=()=>key+'site';materialCache.set(key,mat)
  }
  const matrix=objects.map(v=>v.matrixWorld.clone())
  objects.forEach(o=>o.removeFromParent())
  let mesh=new T.InstancedMesh(geo,mat,objects.length)
  mesh.frustumCulled=false;mesh.castShadow=wood||reeds;mesh.receiveShadow=true;mesh.name=key
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);root.add(mesh)
  let proxy=null
  if(wood||key==='ReedBlade'){
   // Keep the structural silhouette beyond the detailed tier. Trunks and main limbs use the actual Blender coordinates.
   let sparse=geo.clone(),idx=sparse.index.array,f=[]
   if(wood){
    for(let i=0;i<idx.length;i+=3){
     let j=i/3
     // 13-sided centre, 7 root flares then 6-sided fork and 4-sided secondary branches.
     if(j<156||((j-296)%224<24&&j>=296))f.push(idx[i],idx[i+1],idx[i+2])
    }
   }else{
    for(let i=0;i<Math.min(idx.length,900);i++)f.push(idx[i])
   }
   sparse.setIndex(f);proxy=new T.InstancedMesh(sparse,mat,objects.length)
   proxy.castShadow=false;proxy.receiveShadow=false;proxy.frustumCulled=false;root.add(proxy)
  }
  tiers.push({mesh,proxy,matrix,far:far*(mobile?.69:1)})
 }
 let a=-999,b=-999
 return force=>{
  if(!force&&Math.hypot(user.x-a,user.n-b)<1.1)return
  a=user.x;b=user.n
  for(const{mesh,proxy,matrix,far}of tiers){
   let j=0,k=0
   for(let m of matrix){
    let d=(m.elements[12]-a)**2+(m.elements[14]+b)**2
    if(d<far*far)mesh.setMatrixAt(j++,m)
    else if(proxy)proxy.setMatrixAt(k++,m)
   }
   mesh.count=j;mesh.visible=j>0;mesh.instanceMatrix.needsUpdate=true
   if(proxy){proxy.count=k;proxy.visible=k>0;proxy.instanceMatrix.needsUpdate=true}
  }
 }
}
// Fine grass follows the same height field as the walk surface. Place in small stationary tiles.
export function meadow(root,site,raw,ground,user,clock,mobile){
 let group=new T.Group();root.add(group)
 let sdf=new Int16Array(raw,241*201*2)
 const material=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true})
 material.onBeforeCompile=s=>{
  thinBlade(s,'Meadow',mobile)
  s.uniforms.breeze=clock;s.uniforms.day=solar.uDay
  s.vertexShader='uniform float breeze;\n'+s.vertexShader.replace('#include <begin_vertex>',`
  #include <begin_vertex>
  vec2 delta=position.xz-cameraPosition.xz;
  float fade=smoothstep(3.2,6.4,length(delta));
  if(color.r>.07){
   transformed.x+=.004*sin(position.x*1.4+breeze*2.+position.z*.67);
   transformed.y-=fade*.085;
  }`)
  s.fragmentShader='uniform float day;\n'+s.fragmentShader.replace('#include <opaque_fragment>','outgoingLight+=diffuseColor.rgb*(.018+.982*day)*.164;\n#include <opaque_fragment>')
 }
 let gx,gy
 return ()=>{
  let u=Math.floor(user.x/3),v=Math.floor(user.n/3)
  if(gx===u&&gy===v)return
  gx=u;gy=v
  for(let child of group.children.slice()){
   if(Math.abs(child.userData.u-u)>2||Math.abs(child.userData.v-v)>2){group.remove(child);child.geometry.dispose()}
  }
  for(let i=u-2;i<=u+2;i++)for(let j=v-2;j<=v+2;j++){
   if(i<6||j<3||i>21||j>19||group.children.some(o=>o.userData.u===i&&o.userData.v===j))continue
   let seed=((i*7543+j*5311)*1087)>>>0
   const random=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296}
   let pts=[],colors=[]
   for(let k=0;k<(mobile?420:849);k++){
    let x=3*(i+random()),n=3*(j+random())
    let distance=Math.abs(x-site.road[Math.round((n-9)*4)])
    if(x<19.62||distance<1.78||sdf[Math.round((n-9)*4)*241+Math.round((x-6)*4)]> -45)continue
    let y=ground(x,n)-.007
    if(y<.05)continue
    let l=.023+random()*.031,fac=.7+random()*.55
    for(let t=0;t<2;t++){
     let a=random()*6.28,h=Math.cos(a),z=Math.sin(a),d=.0039+random()*.003
     pts.push(x-h*d,y,-n-z*d,x+h*d,y,-n+z*d,x+z*l*.46,y+l,-n-h*l*.46)
     colors.push(.043,.093,.013,.037,.075,.007,.123*fac,.258*fac,.034*fac)
    }
   }
   let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pts,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.computeVertexNormals()
   let m=new T.Mesh(g,material);m.userData={u:i,v:j};m.receiveShadow=true;group.add(m)
  }
 }
}
