import * as T from 'three'

// The two hollows share an 8 x 24 m detail map. The rim follows the signed
// distance field from the photo-derived Blender mesh without moving geometry.
function terrainDetail(mobile){
 let seed=9799
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 function texture(data,w,h,tile=false){
  const t=new T.DataTexture(data,w,h,T.RGBAFormat,T.UnsignedByteType)
  if(tile)t.wrapS=t.wrapT=T.RepeatWrapping
  t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter
  t.generateMipmaps=true;t.needsUpdate=true
  return t
 }
 const noise=new Uint8Array(256*256*4)
 for(let i=0;i<noise.length;i++)noise[i]=rand()*256
 const ppm=mobile?40:64,w=8*ppm,h=24*ppm
 const z=new Float32Array(w*h),packed=new Uint8ClampedArray(w*h*4)
 // A hollow displaces some of its sand into a low, irregular collar.
 function stamp(x,y,a,rx,ry,depth){
  const ca=Math.cos(a),sa=Math.sin(a)
  const u=(x-30)*ppm-.5,v=(y-25)*ppm-.5
  rx*=ppm;ry*=ppm
  const bx=Math.abs(ca*rx)+Math.abs(sa*ry),by=Math.abs(sa*rx)+Math.abs(ca*ry)
  const x0=Math.max(1,Math.floor(u-bx)),x1=Math.min(w-2,Math.ceil(u+bx))
  const y0=Math.max(1,Math.floor(v-by)),y1=Math.min(h-2,Math.ceil(v+by))
  for(let j=y0;j<=y1;j++)for(let i=x0;i<=x1;i++){
   const r=((i-u)*ca+(j-v)*sa)/rx,s=((j-v)*ca-(i-u)*sa)/ry,d=r*r+s*s
   if(d<1)z[j*w+i]+=depth*(1-d)*(1-d)*(1-4.4*d)*(.89+.22*rand())
  }
 }
 // Shallow disturbance where people played in IMG_9799, then impressions and short scuff trails.
 for(const [cx,cy,dx,dy] of [[33.35,30.24,1.67,2.60],[34.35,42.29,2.71,5.23]]){
  for(let j=0;j<dx*dy*15;j++){
   const x=cx+dx*(rand()*2-1),y=cy+dy*(rand()*2-1),r=.13+.27*rand()
   stamp(x,y,rand()*6.28,r,r*(.37+.53*rand()),(rand()-.58)*.023)
  }
  for(let i=0;i<dx*dy*50;i++){
   const a=rand()*6.28,x=cx+dx*(rand()*2-1),y=cy+dy*(rand()*2-1)
   const r=.055+.10*rand()
   stamp(x,y,a,r,.040+rand()*.05,(rand()-.71)*.015)
  }
  for(let i=0;i<dx*dy*3;i++){
   let x=cx+dx*(rand()*2-1),y=cy+dy*(rand()*2-1),a=rand()*6.28
   const size=.68+.33*rand()
   for(let k=0;k<6;k++){
    a+=(rand()-.5)*.54
    const ca=Math.cos(a),sa=Math.sin(a),side=k%2?.085:-.085
    const u=x-side*sa,v=y+side*ca
    const depth=-.006-.013*rand()
    stamp(u,v,a,.116*size,.075*size,depth)
    stamp(u-ca*.124*size,v-sa*.124*size,a,.073*size,.06*size,depth*.82)
    x+=ca*.46*size;y+=sa*.46*size
   }
  }
 }
 for(let i=0;i<40;i++){
  const r=.08+rand()*.29
  stamp(33.38+rand()*.95,29.86+rand()*.69,rand()*6.28,r,r*.68,(rand()-.425)*.043)
 }
 for(let i=0;i<70;i++){
  const t=i/70
  stamp(32.31+t*2.01,29.51+.56*t*t,.47*t,.070,.040,-.006*(.48+.9*rand()))
 }
 for(let j=1;j<h-1;j++)for(let i=1;i<w-1;i++){
  const k=i+j*w
  // Encode east & north slope and two scales of compaction. The neutral values survive mip filtering.
  packed[4*k]=128+ppm*90*(z[k+1]-z[k-1])
  packed[4*k+1]=128+ppm*90*(z[k+w]-z[k-w])
  packed[4*k+2]=128+z[k]*5600
  packed[4*k+3]=Math.max(0,-z[k]*12300)
 }
 return {sand:texture(new Uint8Array(packed.buffer),w,h),noise:texture(noise,256,256,true)}
}

const resources=new WeakMap()
export function refineGround(m,tex,solar,mobile){
 if(!resources.has(tex))resources.set(tex,terrainDetail(mobile))
 const detail=resources.get(tex)
 m.side=T.FrontSide;m.map=tex.Turf;m.color.setHex(0xffffff);m.roughness=1;m.metalness=0
 m.customProgramCacheKey=()=> 'meadow-bunker-v3'
 m.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,{
   sandTex:{value:tex.Sand}, aoTex:{value:tex.ao},
   marksTex:{value:detail.sand}, landNoise:{value:detail.noise}, turfSun:solar.uSun, turfRise:solar.uRise
  })
  shader.vertexShader='attribute vec2 uv1; varying vec4 landP;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nlandP=vec4(position.x,-position.z,uv1);')
  shader.fragmentShader=`
   varying vec4 landP;
   uniform sampler2D sandTex,aoTex,marksTex,landNoise;
   uniform vec3 turfSun;
   uniform float turfRise;
   vec4 leafPatch(vec2 uv){
    vec2 f=fract(uv);
    return texture2D(landNoise,(floor(uv)+.5+f*f*(3.-2.*f))/256.)-.5;
   }
  `+shader.fragmentShader
    .replace('#include <map_fragment>',`
    vec2 siteUV=landP.xy;
    vec2 deltaX=dFdx(siteUV), deltaY=dFdy(siteUV);
    float footprint=max(length(deltaX),length(deltaY));
    vec4 broad=leafPatch(mat2(.18,-.15,.15,.18)*siteUV+11.7);
    vec4 fine=leafPatch(mat2(.68,.37,-.37,.68)*siteUV+51.7);
    vec4 small=leafPatch(mat2(-1.43,1.81,-1.81,-1.43)*siteUV+84.5);
    vec4 grit=texture2D(landNoise,siteUV*.293)-.5;
    vec2 q=siteUV + .38*broad.xy + .15*fine.xy + .043*small.yw;
    // Rotate and crossfade two differently scaled patches. No repeated mower bands.
    vec2 uvA=(mat2(.84,.54,-.54,.84)*q)*vec2(.288,.432);
    vec2 uvB=(mat2(.56,-.83,.83,.56)*q)*vec2(.51,.765)+.211;
    vec3 base=vec3(.074,.131,.0078);
    vec3 turfA=texture2D(map,uvA).rgb,turfB=texture2D(map,uvB).rgb;
    float local=1.-smoothstep(.06,.32,footprint);
    turfA-=textureLod(map,uvA,5.95).rgb;
    turfB-=textureLod(map,uvB,5.95).rgb;
    vec3 turfColor=base+mix(turfA,turfB,.48+.49*broad.b+.37*fine.g)*local;
    turfColor=mix(turfColor,base*1.08,smoothstep(.016,.054,turfColor.b));
    turfColor=clamp(turfColor,base*.13,base*2.05);
    float blades=turfColor.g-.13;
    float healthy=clamp(.54+.82*broad.a+.34*small.b,0.,1.);
    vec3 turf=turfColor*mix(vec3(1.12,1.22,1.74),vec3(.82,1.37,1.38),healthy);
    turf*=1.+.37*broad.r+.19*fine.z+.123*small.g+.098*grit.b;
    turf+=vec3(.015,.020,.004)*(1.-healthy);
    float edge=landP.z+.015*small.r+.016*grit.r+.087*blades;
    float feather=.010+.43*min(fwidth(landP.z),.15);
    float inSand=smoothstep(-feather,feather,edge);
    float lip=1.-smoothstep(.0,.56,abs(edge));
    turf*=1.-.30*lip-.24*exp(-19.*abs(edge));
    // Bank wetness is measured inland, along the signed shore-distance field.
    float bank=smoothstep(.06,.48,landP.w+turfColor.r*.51+.04*small.g);
    vec3 silt=vec3(.104,.081,.044)*(.58+turfColor.g*2.7+.33*small.b);
    vec3 albedo=mix(silt,turf,bank);
    float micro=blades*.008+grit.a*.00067;
    vec2 relief=vec2(0.);
    float gloss=mix(.45,.775+.07*small.b,bank);
    if(landP.z>-.33){
     vec2 extent=vec2(.125,1./24.);
     vec4 marks=textureGrad(marksTex,(siteUV-vec2(30.,25.))*extent,deltaX*extent,deltaY*extent);
     float displaced=marks.b-.50196;
     vec2 scaleA=vec2(.46,.35),scaleB=vec2(.79,.62);
     mat2 A=mat2(.963,.267,-.267,.963),B=mat2(.415,-.91,.91,.415);
     vec3 a=textureGrad(sandTex,A*q*scaleA,A*deltaX*scaleA,A*deltaY*scaleA).rgb;
     vec3 b=textureGrad(sandTex,B*q*scaleB+.273,B*deltaX*scaleB,B*deltaY*scaleB).rgb;
     vec3 sandColor=mix(a,b,.42+.45*small.z+.31*broad.x);
     // Suppress mirrored debris in the original sand scan, keep isolated flecks.
     sandColor=mix(sandColor,vec3(.512,.484,.42),smoothstep(.15,.39,.58-sandColor.g)*(.78+.40*small.w));
     float powder=sandColor.g-.58;
     sandColor*=vec3(1.035,1.015,.956);
     sandColor*=1.+.41*powder+.125*small.a+.115*grit.b+.2*displaced;
     sandColor*=1.-.27*marks.a-.16*exp(-abs(edge)*12.)-.48*smoothstep(.414,.483,grit.w)*smoothstep(.07,.39,small.g);
     sandColor*=mix(vec3(1.),vec3(.825,.76,.665),marks.a);
     albedo=mix(albedo,sandColor,inSand);
     relief=(marks.rg-.50196)*1.4*inSand;
     micro=mix(micro,.017*powder+.00077*grit.r,inSand);
     gloss=mix(gloss,.82-.19*marks.a+.067*small.a,inSand);
    }
    float ao=texture2D(aoTex,(siteUV+vec2(40.,176.))/vec2(384.,336.)).r;
    diffuseColor.rgb*=albedo*ao;
   `)
   .replace('#include <roughnessmap_fragment>','float roughnessFactor=clamp(gloss,.38,.95);')
   .replace('#include <normal_fragment_maps>',`
    float det=deltaX.x*deltaY.y-deltaX.y*deltaY.x;
    mat2 invDifferential=mat2(deltaY.y,-deltaX.y,-deltaY.x,deltaX.x);
    vec2 slope=invDifferential*vec2(dFdx(micro),dFdy(micro))*sign(det)/max(1.e-7,abs(det));
    slope=relief+clamp(slope,-.31,.31)*(1.-smoothstep(.012,.085,footprint));
    normal=normalize(normal-mat3(viewMatrix)*vec3(slope.x,0.,-slope.y));
   `)
   .replace('#include <lights_fragment_end>',`
    #include <lights_fragment_end>
    // Sunward grass tips catch grazing light. The main direct term already carries tree shadows.
    reflectedLight.directSpecular*=mix(.82,mix(.225,.61,inSand),bank);
    float towardSun=max(0.,-dot(mat3(viewMatrix)*turfSun,normalize(vViewPosition)));
    float slant=turfRise*(1.-smoothstep(.13,.53,turfSun.y));
    vec3 backlit=pow(towardSun,5.)*vec3(.66,.44,.21)*bank;
    vec3 dust=vec3(.31,.165,.062)*(1.-lip*.35);
    reflectedLight.directDiffuse*=1.+slant*mix(backlit,dust,inSand);
   `)
 }
}
