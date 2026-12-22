// Three-dimensional media from Blender. x / y here mean East / North in metres.
// The sun is evaluated through each lit voxel. Never switch palettes by hour.
export const cloudGLSL=mobile=>`
uniform highp sampler3D bankLow,bankHigh,eddy,peakBank,bankIce;
uniform vec4 skyMix,towerLife;
uniform vec2 peakMove;
uniform vec2 lowMove,highMove,curlMove;
uniform float sunCloud;
const int stepsLow=${mobile?33:64},stepsHigh=${mobile?7:12};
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
 float haze=smoothstep(.048,.252,ray.y)*(1.-.85*east*skyMix.z);
 float thin=smoothstep(.092,.42,ray.y);
 vec4 sum=vec4(0.);
 float yStep=832./float(stepsLow);
 float extinction=.016*yStep/max(.065,ray.y)*smoothstep(.02,.68,skyMix.x);
 // Stable interleaved gradient quadrature breaks up horizontal marching bands.
 vec2 cell=floor(gl_FragCoord.xy*.5);
 float seed=fract(52.982*fract(dot(cell,vec2(.06711056,.00583715))));
 vec2 quadrant=step(vec2(.5),fract(gl_FragCoord.xy*.5));
 float dither=fract(seed+dot(quadrant,vec2(.50,.25)));
 float bias=mix(.5,dither,.97-.52*smoothstep(.35,.76,ray.y));
 vec3 pos=vec3(origin.xy-lowMove,0.)+r*(768.-origin.z+bias*yStep);
 pos.z=yStep*bias;
 vec3 delta=r*yStep;
 vec3 slip=vec3(curlMove.x,-curlMove.y,.68*curlMove.y);
 float m=clamp(log2(.313/max(.069,ray.y))+.36*lod,0.,1.63);
 // A 3D vapour field opens and closes gaps over hundreds of metres.
 float energy=clamp(skyMix.x,0.,1.);
 float humidity=textureLod(eddy,(pos+delta*float(stepsLow)*.43+slip*.75)*.000067,0.).r;
 if(energy>.021)for(int i=0;i<stepsLow;i++){
  vec3 drift=vec3(curlMove.x,-curlMove.y,0.)*.61;
  vec3 deform=textureLod(eddy,(pos+drift)*.000214,0.).rgr-.5;
  vec3 uv=(pos+deform*vec3(53.,57.,31.))*bankScale+vec3(.5,.5,0.);
  vec2 raw=textureLod(bankLow,uv,m).rg;
  if(raw.r>.004){
   vec3 pt=pos+slip;
   vec2 f0=textureLod(eddy,pt*(1./3170.),0.).rg-.5;
   vec2 f1=textureLod(eddy,(pt+.63*slip)*(1./997.),m*.35).rg-.5;
   vec3 disp=vec3(f0,f1.x)*37.+vec3(f1, f0.y)*11.;
   vec3 q=uv+disp*bankScale*(.7+.62*thin);
   vec2 state=textureLod(bankLow,q,m*.77).rg;
   vec2 fibre=textureLod(eddy,(pt+slip)*(1./335.),m*.68+.3*lod).rg-.5;
   float fine=.5+fibre.r;
   vec3 fray=vec3(fibre,f1.y)*8.+vec3(f1,f0.x)*15.;
   float lace=textureLod(eddy,(pt+fray+.17*slip)*(1./179.),.26+m*.62+.38*lod).g-.5;
   // Erode the optical boundary at successively smaller scales. The denser
   // core survives this self-shadowed breakup, only the wisps evaporate.
   float body=.21*raw.r+.79*state.r;
   float edgeF=.34*f0.x+.36*f1.y+.24*fibre.x+.16*fibre.y+.28*lace;
   float dry=.064+.30*(1.-energy)+.30*(.5-humidity);
   float rho=body+edgeF*(.62+.38*thin)-dry+.09*deform.z;
   float cloud=smoothstep(-.05,.64,rho)*smoothstep(.001,.064,raw.r);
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
   float light=.68*single+.32*bounce;
   light+=.32*(body-sunSide)+.21*(body-s0)+.17*fibre.x+.106*f1.x+.15*lace;
   float rim=single*(.30+.70*access)*(1.-.59*cloud);
   sum+=weight*vec4(1.,light,access,rim);
   if(sum.r>.992)break;
  }
  pos+=delta;
 }
 // Retain the opaque heart of a mature cell against the transmitting fringe.
 float core=smoothstep(.52,.995,sum.x)*smoothstep(.13,.36,uSun.y);
 sum*=haze*smoothstep(.069,.594-.079*core,energy)*(.68+.32*max(.68*core,smoothstep(.025,.64,humidity)));
 if(sum.x<.984&&thin>.0){
  float stepZ=560./float(stepsHigh);
  vec3 p2=vec3(origin.xy-highMove,0.)+r*(2230.-origin.z+stepZ*bias);
  p2.z=stepZ*bias;
  for(int j=0;j<stepsHigh;j++){
   vec2 middle=textureLod(eddy,(p2+slip)*.000097,0.).rg-.5;
   vec3 st=(p2+vec3(middle*104.,middle.x*41.))/vec3(15360.,15360.,560.)+vec3(.5,.5,0.);
   vec2 b=textureLod(bankHigh,st,m+.25).rg;
   vec2 wave=textureLod(eddy,(p2+slip*2.0)*.00045,.45).rg-.5;
   float noise=.51+.58*middle.y+.49*wave.x+.19*wave.y;
   float d=(1.-sum.r)*(1.-exp(-b.r*stepZ*.0029/ray.y))*(.23+.83*noise)*thin*skyMix.w;
   float glow=clamp(b.g/max(.013,b.r),0.,1.);
   sum+=d*vec4(1.,.41+.47*glow+.18*noise,.45+.51*glow,.46*glow);
   p2+=r*stepZ;
  }
 }
 // Reconstruct optical moments from a 2x2 quad before exponential tone mapping.
 // The clamped kernel suppresses marching noise without storing previous frames.
 vec4 dx=dFdx(sum),dy=dFdy(sum);
 vec4 aa=(.5-quadrant.x)*dx+(.5-quadrant.y)*dy;
 vec4 smoothSum=sum+clamp(aa,vec4(-.14),vec4(.14))*.81;
 return max(vec4(0.),smoothSum);
}
`
