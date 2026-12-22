// The atlas planes remain porous at distance. Their UVs describe a spray of
// leaves, so give each spray a curved normal instead of lighting an entire quad.
export function refineCard(mm,name,solar,mobile){
 const before=mm.onBeforeCompile,cache=mm.customProgramCacheKey()
 const tree=name==='CrownA'||name==='CrownB',leaf=name==='Leaves'
 mm.customProgramCacheKey=()=>cache+'-crown-'+(mobile?'small':'full')
 mm.onBeforeCompile=(s,r)=>{
  before.call(mm,s,r)
  Object.assign(s.uniforms,{leafSun:solar.uSun,leafTint:solar.uTint,leafRise:solar.uRise,leafWarm:solar.uWarm})
  const vary='varying vec3 sprayView;varying vec4 sprayAxis;\n'
  s.vertexShader=vary+s.vertexShader.replace('#include <project_vertex>',`
   vec3 sprayWorld=(modelMatrix*vec4(transformed,1.)).xyz;
   sprayView=cameraPosition-sprayWorld;
   vec3 facing=mat3(modelMatrix)*normal;
   sprayAxis.xyz=normalize(vec3(facing.z,.001,-facing.x));
   sprayAxis.w=sin(dot(position,vec3(2.14,.53,1.78)))+.17*sin(elapsed*1.4+position.x);
   #include <project_vertex>`)
  s.fragmentShader=vary+'uniform vec3 leafSun,leafTint; uniform float leafRise,leafWarm;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
   vec3 toEye=normalize(sprayView);
   vec2 coord=vec2(vMapUv.x-.5,.52-vMapUv.y);
   float tip=smoothstep(-.36,.29,coord.y);
   // Low-frequency tilt simulates different leaf bunches. The texture supplies
   // fine orientation at nearby pixels and automatically smooths with mipmaps.
   float grain=clamp((sampledDiffuseColor.g-.145)*2.7,-.36,.48);
   vec3 side=sprayAxis.xyz,upLeaf=vec3(0.,1.,0.);
   vec3 slope=side*(2.36*coord.x+.28*sprayAxis.w+grain)+upLeaf*(1.75*coord.y+.18-.3*grain);
   vec3 crownN=normalize(slope+toEye*.53+upLeaf*.19);
   float face=max(0.,dot(crownN,leafSun));
   float facingSun=max(0.,-dot(toEye,leafSun));
   float back=facingSun*facingSun;back*=back;
   float edge=clamp(dot(coord,coord)*3.+.61*tip+.38*grain,0.,1.);
   float lit=face*(.56+.61*tip)+.11*tip;
   float trans=back*edge*(.56+.73*leafWarm);
   float power=leafRise*${tree?'.84':leaf?'1.07':'.90'};
   vec3 ambient=vec3(.66,.72,.83);
   vec3 warm=leafTint*vec3(1.09,1.,.91);
   vec3 lightFactor=ambient+warm*(lit*.68+trans*vec3(1.26,1.11,.48));
   outgoingLight*=mix(vec3(1.),lightFactor,power);
   ${mobile?'':`
   // A faint waxy lobe at the top of each spray, capped at grazing angles.
   vec3 hLeaf=toEye+leafSun;hLeaf*=inversesqrt(max(.012,dot(hLeaf,hLeaf)));
   float gloss=pow(max(0.,dot(crownN,hLeaf)),18.);
   outgoingLight+=power*leafTint*gloss*face*edge*.029*(.55+grain);
   `}
   #include <opaque_fragment>`)
 }
}

// For modelled blades lighting uses the actual folded normals. Evaluate with
// the already shadowed source in the Lambert loop, including nearby lamps.
export function thinBlade(s,key,mobile){
 const plume=key==='Plume',leaf=key==='LeafDetail',reed=key==='ReedBlade'
 const spec=plume?'.068':leaf?'.103':reed?'.074':'.036'
 const transmission=plume?'vec3(1.13,1.08,.92)':reed?'vec3(1.15,1.04,.63)':'vec3(1.13,1.15,.54)'
 s.fragmentShader=s.fragmentShader.replace('#include <lights_lambert_pars_fragment>',`
  #include <lights_lambert_pars_fragment>
  void bladeLight( const in IncidentLight light, const in vec3 pos, const in vec3 N,
    const in vec3 V, const in vec3 coatN, const in LambertMaterial mat, inout ReflectedLight refl ){
    if (!light.visible) return;
    vec3 L=light.direction;
    float front=dot(N,L),opposed=max(0.,-dot(V,L));
    float through=opposed*opposed;through*=through;
    float turn=max(-front,0.)*(.37+through*${plume?'1.38':'1.04'})+through*.19;
    vec3 scatter=mat.diffuseColor*RECIPROCAL_PI*(max(0.,front)+.044+turn*${transmission});
    vec3 halfWay=L+V;halfWay*=inversesqrt(max(.015,dot(halfWay,halfWay)));
    float wax=pow(max(0.,dot(N,halfWay)),${mobile?'14.':leaf?'26.':plume?'9.':'19.'});
    float glint=wax*max(0.,front)*${spec}*(.42+.85*opposed);
    refl.directDiffuse+=light.color*(scatter+glint);
  }
  #undef RE_Direct
  #define RE_Direct bladeLight`)
}

// plants.py emits four triangles around each folded midrib. Preserve the
// original count, assign a signed distance from midrib and base-to-tip UV.
export function bladeUV(geo,T){
 const index=geo.index.array,uv=new Float32Array(geo.attributes.position.count*2)
 const patch=[0,0,-1,.44,0,.44, 0,0,0,.44,1,.44,
              0,.44,-1,.44,0,1, 0,.44,0,1,1,.44]
 for(let j=0;j<index.length;j++){
  uv[2*index[j]]=patch[(2*j)%24]
  uv[2*index[j]+1]=patch[(2*j+1)%24]
 }
 geo.setAttribute('uv',new T.BufferAttribute(uv,2))
}

export function leafSurface(s,mobile){
 s.vertexShader='varying vec2 blade;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nblade=uv;')
 s.fragmentShader='varying vec2 blade;\n'+s.fragmentShader.replace('#include <color_fragment>',`
  #include <color_fragment>
  float rib=abs(blade.x);
  float taper=abs(blade.y-.44)/(blade.y<.44?.44:.56);
  float width=(1.-taper)*(.71+.59*taper);
  float detail=1.-smoothstep(5.,12.,length(vViewPosition));
  if (rib>mix(1.,width,detail))discard;
  float vein=1.-smoothstep(.008,.055,rib);
  diffuseColor.rgb*=1.-.09*rib+.21*vein*detail;
  ${mobile?'':`
  float veins=blade.y*42.-8.2*rib;
  diffuseColor.rgb*=1.+.063*cos(veins)*(1.-smoothstep(1.2,3.8,fwidth(veins)))*detail;
  `}
 `)
}
