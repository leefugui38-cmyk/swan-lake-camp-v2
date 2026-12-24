import * as T from 'three'
import {solar} from './solar.js'
import {thinBlade} from './foliage.js'

// Both tiers share the branch sockets exported from Blender, in metres.
// The crossed projections use the orthographic cameras from shore_trees.py.
function geometry(pack,far=false){
 const g=new T.BufferGeometry()
 for(const [name,src,n,q] of [['position',pack.p,3,4000],['normal',pack.n,3,127],['uv',pack.uv,2,512],['color',pack.c,3,255]]){
  g.setAttribute(name,new T.BufferAttribute(Float32Array.from(src,x=>name==='color'?(x/q)**2:x/q),n))
 }
 g.setIndex(far?pack.lite:pack.f)
 return g
}
function projection(kind){
 const g=new T.BufferGeometry(),p=[],uv=[],idx=[],colors=[],normal=[]
 for(let l=0;l<2;l++){
  const a=2*kind+l,c=Math.cos(l?.81:-.76),s=-Math.sin(l?.81:-.76)
  for(const [u,v]of [[0,0],[1,0],[1,1],[0,1]]){
   p.push(.47+1.24*(u-.5),1.24*(v-.5)*c,1.24*(v-.5)*s)
   uv.push((a%4+u)/4,(Math.floor(a/4)+v)/4)
   const n=new T.Vector3(.24+.74*u,(v-.5)*c*2.5,.86+(v-.5)*s*1.6).normalize()
   normal.push(n.x,n.y,n.z)
   colors.push(.84+.27*u,.84+.27*u,.83+.26*u)
  }
  const i=l*4;idx.push(i,i+1,i+2,i,i+2,i+3)
 }
 for(let [name,a,n] of [['position',p,3],['normal',normal,3],['color',colors,3],['uv',uv,2]])g.setAttribute(name,new T.Float32BufferAttribute(a,n))
 g.setIndex(idx)
 return g
}
function surfaces(kind,atlas,weather,mobile){
 const wood=kind==='bark',spray=kind==='spray'
 const m=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true,shadowSide:T.DoubleSide,
  ...(spray?{alphaTest:.32,map:atlas}:{})})
 m.name=kind
 m.customProgramCacheKey=()=>kind+'-guilin-10'
 m.onBeforeCompile=s=>{
  Object.assign(s.uniforms,{flowShore:weather.boughs,shoreLight:solar.uDay,leafRay:solar.uSun,treeEddy:weather.fields.eddy,treeWarm:solar.uTint})
  s.vertexShader='uniform vec4 flowShore; varying vec3 part; varying vec2 midrib;\n'+s.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   part=position;
   midrib=uv;
  `).replace('#include <project_vertex>',`
   vec4 world=instanceMatrix*vec4(transformed,1.);
   float time=flowShore.z;
   float pulse=sin(dot(world.xz,vec2(.43,.57))-time*1.36+world.y*.4);
   float branch=sin(dot(world.xz,vec2(-1.61,.85))+time*2.49);
   float gust=(.64*pulse+.26*branch+.1*sin(time*4.+world.y));
   ${wood?'float bend=smoothstep(1.26,4.36,position.z)*.037;':`
     float bend=.034+.061*smoothstep(.0,.96,position.x);
     float toss=sin(time*5.3+dot(world.xyz,vec3(4.5,-2.6,3.5)));
     world.y+=flowShore.w*bend*(.25*toss+.18*gust);
     ${spray?'':'world.y+=flowShore.w*max(uv.y,0.)*.009*sin(time*8.1+toss+dot(world.xz,vec2(7.2,5.2)));'}
   `}
   world.xz+=flowShore.xy*(gust+.29)*bend;
   vec4 mvPosition=modelViewMatrix*world;
   gl_Position=projectionMatrix*mvPosition;
  `)
  if(!wood){
   thinBlade(s,'LeafDetail',mobile)
   s.vertexShader=s.vertexShader.replace('#include <beginnormal_vertex>',`
    #include <beginnormal_vertex>
    float rock=flowShore.w*.119*sin(dot(instanceMatrix[3].xz,vec2(1.127,1.583))+flowShore.z*3.6+position.x*4.2);
    objectNormal.yz+=rock*vec2(-objectNormal.z,objectNormal.y);`)
  }
  s.fragmentShader='uniform float shoreLight; uniform vec3 leafRay,treeWarm; uniform highp sampler3D treeEddy; varying vec3 part; varying vec2 midrib;\n'+s.fragmentShader
  if(spray){
   // Keep leaf coverage in the mip chain. Restore colour lost at alpha edges.
   s.fragmentShader=s.fragmentShader.replace('#include <alphatest_fragment>',`
    float sparsity=smoothstep(15.,138.,length(vViewPosition));
    if(diffuseColor.a < mix(.368,.174,sparsity))discard;
    diffuseColor.rgb*=1.08/(.42+.58*sampledDiffuseColor.a);
   `)
  }
  s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   ${wood?`
    float dist=length(vViewPosition);
    float close=1.-smoothstep(5.,22.,dist);
    vec2 barkPatch=texture(treeEddy,part*vec3(.081,.081,.046)).rg-.5;
    vec3 rawBark=part*vec3(.56,.56,.071)+vec3(barkPatch,.0)*.043;
    vec2 bark=texture(treeEddy,rawBark).rg-.5;
    vec2 crack=texture(treeEddy,rawBark*3.216).rg-.5;
    float line=midrib.x*48.+sin(part.z*3.6)+bark.y*6.23;
    float groove=sin(line)*.054+.67*bark.x+.46*crack.y+.41*barkPatch.x-.38*smoothstep(.18,.44,bark.y+.29*crack.x);
    float lichen=sin(31.*part.y+2.3*sin(part.x*8.))*sin(16.*part.z+part.x*26.);
    diffuseColor.rgb*=vec3(1.024,1.02,1.05)*(.902+close*(groove+lichen*.16));
    diffuseColor.rgb*=.74+.26*smoothstep(0.,.56,part.z);
    diffuseColor.rgb+=vec3(.018,.034,.009)*close*smoothstep(.24,.67,barkPatch.y+.21*lichen+.22*crack.y);
   `:spray?'':`
    float tip=clamp(midrib.y,0.,1.);
    float rib=abs(midrib.x-.5)*2.;
    float near=1.-smoothstep(2.1,7.,length(vViewPosition));
    float vein=1.-smoothstep(.018,.067,rib);
    float lobes=abs(fract(tip*7.4-rib*(1.14-.18*tip)+.16*rib*rib)-.5);
    float veins=(1.-smoothstep(.0,.072,lobes))*(1.-rib);
    float tissue=.96+.27*tip-.091*rib+.041*sin(part.x*419.)*sin(part.z*317.);
    tissue+=.11*texture(treeEddy,part*1.9).g-.055;
    diffuseColor.rgb*=mix(vec3(1.),vec3(tissue)+vec3(.44,.35,.124)*vein+vec3(.25,.22,.13)*veins,near*step(0.,midrib.y));
   `}
  `).replace('#include <opaque_fragment>',`
   ${wood?'':`
    vec3 sunlight=normalize(mat3(viewMatrix)*leafRay);
    vec3 V=normalize(vViewPosition);
    float tissueLight=max(0.,-dot(sunlight,normal));
    float facing=max(0.,-dot(sunlight,V));
    float backlit=facing*facing;
    float bright=smoothstep(.01,.33,leafRay.y);
    float rimLight=.5+.5*smoothstep(.19,.89,part.x);
    float filterLeaf=(.084+.48*backlit*backlit)*(.136+.864*tissueLight)*rimLight*bright;
    outgoingLight*=vec3(.956,1.,1.052)*(.76+.32*rimLight);
    outgoingLight+=diffuseColor.rgb*treeWarm*vec3(1.46,1.39,.53)*filterLeaf;
    vec3 reflectView=reflect(-V,normal);
    float skyCoat=smoothstep(.35,.97,(vec4(reflectView,0.)*viewMatrix).y);
    outgoingLight+=vec3(.012,.019,.023)*skyCoat*shoreLight*rimLight;
   `}
   outgoingLight+=diffuseColor.rgb*(.005+shoreLight*${wood?'.077':spray?'.143':'.166'});
   #include <opaque_fragment>`)
 }
 return m
}
export function grove(scene,user,data,atlas,weather,mobile){
 const {instances,types,sprigs}=JSON.parse(new TextDecoder().decode(data))
 atlas.wrapS=atlas.wrapT=T.ClampToEdgeWrapping;atlas.anisotropy=4;atlas.needsUpdate=true
 const bark=surfaces('bark',atlas,weather,mobile),leaf=surfaces('leaf',atlas,weather,mobile),cards=surfaces('spray',atlas,weather,mobile)
 const meshes=[]
 function make(g,m,count){
  const obj=new T.InstancedMesh(g,m,Math.max(count,1))
  obj.name='湖岸 · '+m.name;obj.frustumCulled=false;obj.receiveShadow=true;obj.castShadow=true
  obj.instanceMatrix.setUsage(T.DynamicDrawUsage)
  obj.setColorAt(0,new T.Color())
  obj.instanceColor.setUsage(T.DynamicDrawUsage)
  meshes.push(obj);scene.add(obj);return obj
 }
 const count=sprigs.map(()=>0)
 const root=new T.Matrix4().makeRotationX(-Math.PI/2)
 const trees=instances.map(([idx,x,y,z,sx,sy,sz,az],id)=>{
  const world=root.clone().multiply(new T.Matrix4().makeRotationZ(az).scale(new T.Vector3(sx,sy,sz))).setPosition(x,z,-y)
  const tips=types[idx].tips.map(([kind,e,u,v,w,a,b,c,d,h,f,g,j,k],index)=>{
   const q=world.clone().multiply(new T.Matrix4().set(a,b,c,u,d,h,f,v,g,j,k,w,0,0,0,1))
   count[kind]++
   const v0=.5+.5*Math.sin(id*4.17+index*3.85)
   return {q,kind,tint:new T.Color(e*(1.01+.112*v0),e*(1.08+.047*v0),e*(1.13-.22*v0)),limit:(mobile?4.3:6.85)+v0*(mobile?2.4:3.75)}
  })
  return {x,y,idx,world,tips}
 })
 const branches=types.map((g,i)=>[make(geometry(g),bark,instances.length),make(geometry(g,true),bark,instances.length)])
 const clusters=sprigs.map((g,i)=>[make(geometry(g),leaf,count[i]),make(projection(i),cards,count[i])])
 const white=new T.Color(1,1,1)
 function add(mesh,mat,tint){
  const n=mesh.count++;mesh.setMatrixAt(n,mat);mesh.setColorAt(n,tint)
 }
 let px=-999,py=-999,heading=-999,field=0
 return force=>{
  const x=user.x,y=user.n
  if(!force&&(px-x)**2+(py-y)**2<.16&&Math.abs(user.yaw-heading)<6&&field===innerWidth/innerHeight)return
  px=x;py=y;heading=user.yaw;field=innerWidth/innerHeight
  const dx=Math.sin(heading*Math.PI/180),dy=Math.cos(heading*Math.PI/180)
  // Margin covers the wider reflected camera and the six-degree update step.
  const cone=Math.cos(Math.atan(.78*Math.max(1.2,field))+.31)
  for(const o of meshes)o.count=0
  for(const t of trees){
   const d=(x-t.x)**2+(y-t.y)**2
   const forward=(t.x-x)*dx+(t.y-y)*dy
   if(d>2601&&forward+13<cone*Math.sqrt(d))continue
   add(branches[t.idx][d>(mobile?22:32)**2?1:0],t.world,white)
   for(const {q,kind,tint,limit}of t.tips){
    const p=q.elements
    const near=d<324&&((p[12]-x)*dx+(-p[14]-y)*dy)>-2.5&&(p[12]-x)**2+(p[14]+y)**2+(p[13]-2.9)**2<limit*limit
    add(clusters[kind][near?0:1],q,tint)
   }
  }
  for(const o of meshes){
   o.visible=!!o.count
   if(o.count){o.instanceMatrix.needsUpdate=true;o.instanceColor.needsUpdate=true}
  }
 }
}
