// Three-dimensional media from Blender. x / y here mean East / North in metres.
// The sun is evaluated through each lit voxel. Never switch palettes by hour.
export const cloudGLSL=mobile=>`
uniform highp sampler3D bankLow,bankHigh,eddy,peakBank,bankIce;
uniform vec4 skyMix,towerLife;
uniform vec2 peakMove;
uniform vec2 lowMove,highMove,curlMove;
uniform float sunCloud;
float cloudPixel=.0019; // nominal angle for the water material's fallback sky
const int stepsLow=${mobile?52:96},stepsHigh=${mobile?12:20};
vec3 bankScale=vec3(1./8192.,1./8192.,1./832.);
vec3 toENU(vec3 d){return vec3(d.x,-d.z,d.y);}
// A dim diffuse source rotates into the opposite hemisphere at blue hour.
// Keep the length finite while crossing the solar and lunar directions.
vec3 scatteringDirection(){
 float sun=uSun.y;
 float angle=3.14159265*(1.-smoothstep(-.163,-.042,sun));
 vec3 v=toENU(uSun);
 v.xy=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*v.xy;
 v.z=max(.028,abs(sun));
 return v;
}
// Single scattering below the deck. Trace light at several distances along
// the view ray. Shafts and shade stay attached to openings in the moving VDB.
float airlight(vec3 p,vec3 ray){
 vec3 sun=toENU(uSun);
 vec3 v=toENU(ray);
 vec2 o=toENU(p).xy-vec2(166.,-16.)-lowMove;
 vec2 shift=sun.xy/max(.087,sun.z);
 vec2 travel=v.xy-shift*v.z;
 float zmax=min(3700.,814./max(.175,v.z));
 float weight=0.;
 const int N=${mobile?6:12};
 for(int i=0;i<N;i++){
  float t=(float(i)+.5)/float(N);
  vec2 x=o+t*zmax*travel;
  vec2 st=(x+928.*shift)/8192.+.5;
  float v0=textureLod(bankLow,vec3(st,160./832.),2.23).r;
  float v1=textureLod(bankLow,vec3(st+shift*(184./8192.),344./832.),2.65).r;
  weight+=exp((-7.*v0-5.*v1)*smoothstep(.06,.74,skyMix.x));
 }
 return weight/float(N);
}
vec4 optCloud(vec3 p,vec3 ray,float lod){
 // Store cloud fraction, direct light, sky access and fine backlit fringes.
 if(ray.y<.048)return vec4(0.);
 vec3 r=toENU(ray)/max(.07,ray.y);
 vec3 origin=toENU(p)-vec3(166.,-16.,0.);
 vec3 sunlight=scatteringDirection();
 sunlight.z=max(.035,sunlight.z);
 vec3 lightStep=sunlight*bankScale;
 float east= smoothstep(.56,.976,ray.x)*(1.-smoothstep(.17,.58,ray.y));
 float haze=smoothstep(.087,.267,ray.y)*(1.-.85*east*skyMix.z);
 float thin=smoothstep(.092,.42,ray.y);
 vec4 sum=vec4(0.);
 float yStep=832./float(stepsLow);
 // Logarithmic shells are shared by all rays, irrespective of screen
 // resolution or orientation. Unlike horizontal planes they do not stretch
 // the finest density samples into stripes at grazing angles. Clip the
 // end shells to the bank so their weights go continuously to zero.
 vec2 shear=.17*lowMove/(1.+length(lowMove)/560.);
 float nearT=(768.-origin.z)/ray.y,farT=nearT+832./ray.y;
 const float octave=1.083/float(stepsLow);
 const float growth=exp2(octave);
 float shell=exp2(floor(log2(nearT)/octave)*octave);
 vec3 lowOrigin=vec3(origin.xy-lowMove+.31*shear,0.);
 vec3 flowRay=r-vec3(shear/832.,0.);
 vec3 atBase=lowOrigin+vec3(r.xy*(768.-origin.z),0.);
 float absorb=.016*smoothstep(.02,.68,skyMix.x);
 vec3 slip=vec3(curlMove.x,-curlMove.y,.68*curlMove.y);
 float m=clamp(log2(.313/max(.069,ray.y))+.36*lod,0.,1.63);
 // LOD accounts for both ray length in metres and the projected
 // pixel footprint. Keep outlines sharp at high elevation.
 float pathStep=yStep/max(.1,ray.y);
 float micro=clamp(log2(pathStep/10.)*.34,.0,.94);
 float pixel=cloudPixel*(nearT+.33*(farT-nearT));
 float foot=clamp(log2(max(1.,pixel/2.3))*.55+lod*.2,0.,1.7);
 // A 3D vapour field opens and closes gaps over hundreds of metres.
 float energy=clamp(skyMix.x,0.,1.);
 vec3 crossing=atBase+flowRay*(832.*.24);
 // Two incommensurate flow directions prevent aligned noise at the base.
 vec3 tangent=vec3(.768*crossing.x+.64*crossing.y,.64*crossing.x-.768*crossing.y,crossing.z);
 vec2 eddies=textureLod(eddy,(tangent+slip*1.33)*.000261,max(m*.31,.42*foot)).rg-.5;
 vec2 humid=textureLod(eddy,(crossing+slip*.75)*.000062,0.).rg;
 float humidity=.32*humid.x+.68*humid.y;
 vec3 drift=vec3(curlMove.x,-curlMove.y,.33*curlMove.y)*.61;
 vec3 roll=vec3(slip.x*.85,-.43*slip.y,slip.z*1.67);
 vec3 lowerDrift=textureLod(eddy,(crossing+roll)*.000117,0.).rgr-.5;
 vec3 uplift=vec3(52.*lowerDrift.xy+22.*eddies,38.*lowerDrift.z+36.*(humidity-.5)+17.*eddies.y);
 if(energy>.021)for(int i=0;i<stepsLow+2;i++){
  float next=shell*growth,lo=max(nearT,shell),hi=min(farT,next);
  if(lo>=farT)break;
  shell=next;
  if(hi<=lo)continue; // ULP rounding in the first shell should never drop the ray.
  float extinction=absorb*(hi-lo);
  vec3 pos=atBase+flowRay*((.5*(hi+lo)-nearT)*ray.y);
  vec3 flowP=pos+uplift*clamp(1.-pos.z*.00123,.1,1.);
  vec3 deform=textureLod(eddy,(flowP+drift)*.000177,0.).rgr-.5;
  vec3 uv=(flowP+deform*vec3(55.,62.,40.))*bankScale+vec3(.5,.5,0.);
  vec2 raw=textureLod(bankLow,uv,m).rg;
  if(raw.r>.004){
   vec3 pt=flowP+slip;
   vec2 cellMix=textureLod(eddy,(flowP+roll+deform*38.)*.000085,0.).rg-.5;
   vec2 f0=textureLod(eddy,pt*(1./3170.),0.).rg-.5;
   vec2 f1=textureLod(eddy,(pt+.63*slip)*(1./997.),m*.25+.20*micro).rg-.5;
   vec3 disp=vec3(f0,f1.x)*37.+vec3(f1, f0.y)*11.;
   vec3 q=uv+disp*bankScale*(.7+.62*thin);
   vec2 state=textureLod(bankLow,q,m*.77).rg;
   vec2 fibre=textureLod(eddy,(pt+slip)*(1./335.),.15+max(.48*micro,foot*.72)+m*.27).rg-.5;
   vec3 fray=vec3(fibre,f1.y)*8.+vec3(f1,f0.x)*15.;
   float lace=textureLod(eddy,(pt+fray+.17*slip)*(1./179.),.41+max(.70*micro,foot)+m*.22).g-.5;
   // Erode the optical boundary at successively smaller scales. The denser
   // core survives this self-shadowed breakup, only the wisps evaporate.
   float body=.253*raw.r+.747*state.r;
   float edgeF=.35*f0.x+.392*f1.y+.232*fibre.x+.172*fibre.y+.217*lace;
   // Condensation first fills exposed valleys, then breaks into eroded edges.
   float cellWet=cellMix.x*.39+cellMix.y*.24+.28*(humidity-.5)+.106*eddies.x;
   float dry=.057+.293*(1.-energy)-cellWet;
   float rho=body+edgeF*(.62+.38*thin)-dry+.09*deform.z;
   float cloud=smoothstep(-.112,.659,rho)*smoothstep(.002,.11,raw.r);
   float weight=(1.-sum.x)*(1.-exp(-cloud*extinction));
   float access=clamp((state.g+.12*raw.g)/max(.025,state.r+.12*raw.r),0.,1.);
   float s0=textureLod(bankLow,q+61.*lightStep,.95).r;
   float s1=textureLod(bankLow,q+174.*lightStep,1.68).r;
   float s2=textureLod(bankLow,q+385.*lightStep,2.62).r;
   float sunSide=textureLod(bankLow,q+24.*lightStep,.37).r;
   // Optical depth along the solar cone. Direct transmission and a much
   // broader multiple-scattering lobe preserve detail in dense interiors.
   float tau=(.18*cloud+.59*sunSide+1.36*s0+1.89*s1+2.14*s2)*(.56+.44*energy);
   float single=exp(-tau),multiple=exp(-.31*tau);
   float bounce=.55*multiple+.27*access+.18*smoothstep(.016,.61,uv.z);
   float light=.64*single+.36*bounce+.025*eddies.y;
   light+=.32*(body-sunSide)+.21*(body-s0)+.134*fibre.x+.116*f1.x+.155*lace;
   // Resolved curls cast a small soft shadow on the next tuft along
   // the sun direction. Keep this term out of the homogeneous core.
   float relief=textureLod(eddy,(pt+.63*slip+sunlight*12.)*(1./997.),.25+.34*micro).g-.5;
   light+=.18*(f1.y-relief)*thin*(1.-cloud*.74);
   float rim=(.84*single+.16*multiple)*(.37+.63*access)*(1.-.65*cloud);
   rim*=.84+.49*smoothstep(.04,.63,body-sunSide+.28);
   sum+=weight*vec4(1.,light,access,rim);
   if(sum.r>.992)break;
  }
 }
 // Retain the opaque heart of a mature cell against the transmitting fringe.
 float core=smoothstep(.52,.995,sum.x)*smoothstep(.13,.36,uSun.y);
 sum*=haze*smoothstep(.069,.594-.079*core,energy)*(.68+.32*max(.68*core,smoothstep(.025,.64,humidity)));
 if(sum.x<.984&&thin>.0){
  const float spacing=.332/float(stepsHigh);
  const float ratio=exp2(spacing);
  float begin=(2230.-origin.z)/ray.y,finish=begin+560./ray.y;
  float limit=exp2(floor(log2(begin)/spacing)*spacing);
  for(int j=0;j<stepsHigh+2;j++){
   float lo=max(limit,begin);limit*=ratio;
   float hi=min(limit,finish);
   if(lo>=finish)break;
   if(hi<=lo)continue;
   float stepZ=(hi-lo)*ray.y;
   float mid=.5*(hi+lo);
   vec3 p2=vec3(origin.xy-highMove+mid*r.xy*ray.y,(mid-begin)*ray.y);
   vec2 middle=textureLod(eddy,(p2+slip)*.000097,0.).rg-.5;
   vec3 st=(p2+vec3(middle*104.,middle.x*41.))/vec3(15360.,15360.,560.)+vec3(.5,.5,0.);
   vec2 b=textureLod(bankHigh,st,m+.25).rg;
   vec2 wave=textureLod(eddy,(p2+slip*2.0)*.00045,.46+.44*micro).rg-.5;
   float noise=.51+.58*middle.y+.49*wave.x+.19*wave.y;
   float d=(1.-sum.r)*(1.-exp(-b.r*stepZ*.0029/ray.y))*(.23+.83*noise)*thin*skyMix.w;
   float glow=clamp(b.g/max(.013,b.r),0.,1.);
   sum+=d*vec4(1.,.41+.47*glow+.18*noise,.45+.51*glow,.46*glow);
  }
 }
 return max(vec4(0.),sum);
}
`
