import * as T from 'three'
import heights from './skyline.json'

// One lighting model for the camera, reflected camera, window glass and offscreen water.
// Skyline samples are row numbers in the unwarped 8192x4096 projection.
export function loadAtmosphere(buffer,renderer,mobile,wind){
 const size=Math.sqrt(buffer.byteLength)
 if(!Number.isInteger(size)||size%4)throw Error('云层数据长度无效')
 const clouds=new T.DataTexture(new Uint8Array(buffer),size,size/4,T.RGBAFormat)
 clouds.minFilter=T.LinearMipmapLinearFilter;clouds.magFilter=T.LinearFilter
 clouds.wrapS=T.RepeatWrapping;clouds.generateMipmaps=true;clouds.needsUpdate=true
 const n=Math.min(heights.length,renderer.capabilities.maxTextureSize)
 const profile=new Uint8Array(n*4)
 for(let i=0;i<n;i++){
  let row=heights[Math.floor((i+.5)*heights.length/n)]
  // Encode fixed point in two channels. Filtering stays linear across byte boundaries.
  let q=Math.round(row*16)
  profile.set([q>>8,q&255,0,255],4*i)
 }
 const ridge=new T.DataTexture(profile,n,1,T.RGBAFormat)
 ridge.wrapS=T.RepeatWrapping;ridge.magFilter=ridge.minFilter=T.LinearFilter;ridge.needsUpdate=true
 return {airVolume:{value:clouds},skyline:{value:ridge},skyWind:wind,edgeWidth:{value:mobile?2.8:1.65}}
}

export const atmosphere=(horizonDef)=>`
uniform sampler2D pano,airVolume,skyline;
uniform vec3 uSun,uTint;
uniform float uDay,uWarm,uRise,uNight,uLamp,skyWind,edgeWidth;
const float PI=3.14159265;
const vec3 lumen=vec3(.22,.69,.09);
float starNoise(vec3 v){
 v=fract(v*.1031);
 v+=dot(v,v.yzx+33.33);
 return fract((v.x+v.y)*v.z);
}
float ridgeRow(float x){
 return dot(texture2D(skyline,vec2(x,.5)).rg,vec2(4080.,15.9375));
}
vec2 landscape(vec3 p,vec3 ray){
 vec3 d=(p-vec3(166.,2.,16.))/1100.;
 float a=dot(d,ray);
 vec3 u=normalize(d+ray*(sqrt(1.+a*a-dot(d,d))-a));
 vec2 uv=vec2(.5+atan(u.x,-u.z)/6.2831853,0.);
 float shift=.012;
 ${horizonDef}
 uv.y=.5+atan(u.y+shift*PI,max(.00001,length(u.xz)))/PI;
 return uv;
}
float skyAccess(vec3 eye,vec3 ray){
 vec2 uv=landscape(eye,ray);
 return smoothstep(-9.,10.,ridgeRow(uv.x)-(1.-uv.y)*4096.);
}
vec4 optical(vec3 ray,float lod){
 // Rotate a single continuous direction field; the offset converges at the horizon.
 vec3 r=normalize(ray+vec3(.125,0.,-.072)*ray.y*sin(skyWind*.009));
 float el=clamp(asin(clamp(r.y,0.,1.))*2./PI,0.,1.);
 float lat=(sqrt(.5041+1.16*el)-.71)/.58;
 vec2 uv=vec2(.5+atan(r.x,-r.z)/(2.*PI),lat);
 return textureLod(airVolume,uv,lod);
}
// Soft rolloff above diffuse white, preserving the luminous edges around the sun.
vec3 film(vec3 c){
 return min(c,vec3(.72))+.28*(1.-exp(-max(vec3(0.),c-.72)*3.57));
}
vec3 skyRadiance(vec3 ray,float lod){
 float height=clamp(ray.y,0.,1.);
 float mu=dot(ray,uSun),f=max(mu,0.),west=1.-smoothstep(-.22,.28,uSun.x);
 float s=uSun.y;
 float amber=smoothstep(-.135,-.016,s)*(1.-smoothstep(.04,.365,s));
 float light=smoothstep(-.165,.25,s);
 float blue=smoothstep(-.2,-.078,s)*(1.-smoothstep(-.075,.025,s));
 float forward=pow(f,4.);
 float nearSun=pow(f,14.);
 float haze=exp(-4.6*height);
 vec3 glow=mix(vec3(1.,.395,.147),vec3(1.,.565,.306),1.-west);
 vec3 upper=mix(vec3(.0025,.0067,.019),vec3(.029,.124,.316),light);
 upper+=blue*vec3(.011,.024,.065)+amber*vec3(.035,.012,.012);
 vec3 lower=mix(vec3(.015,.036,.069),vec3(.538,.682,.79),light);
 lower+=blue*vec3(.066,.080,.137);
 vec3 horizonTint=mix(vec3(.52,.191,.125),vec3(1.17,.426,.119),forward);
 horizonTint*=mix(vec3(1.03,1.10,1.235),vec3(1.08,.78,.69),west);
 lower=mix(lower,horizonTint,.89*amber);
 vec3 base=mix(upper,lower,haze);
 base+=light*vec3(.16,.12,.082)*forward;
 base+=amber*glow*(.24*forward+.28*nearSun)*exp(-2.53*height);
 vec4 volume=optical(ray,lod);
 float cover=volume.r;
 float scatter=clamp(volume.g/max(.005,cover),0.,1.);
 vec2 difference=(volume.ba*255.-128.)/(127.*max(.025,cover));
 float directional=dot(difference,uSun.xz);
 float direct=clamp(scatter*.87+.09+.45*directional,0.,1.);
 float soft=smoothstep(.04,.98,direct);
 float rim=pow(1.-cover,1.7);
 vec3 low=vec3(.012,.023,.043)*(1.-.77*uNight)+light*vec3(.142,.202,.30);
 low+=blue*vec3(.07,.055,.106)+amber*vec3(.074,.049,.071);
 vec3 high=mix(vec3(.033,.069,.118),vec3(1.02,1.006,.962),light);
 high=mix(high,mix(vec3(.70,.29,.162),vec3(1.29,.511,.142),forward),amber);
 vec3 cloud=mix(low,high,soft);
 cloud+=amber*vec3(1.,.318,.062)*(.18+.49*soft)*(.39+.61*forward)*exp(-height*1.93);
 cloud+=vec3(1.,.947,.804)*uRise*(.084*pow(f,5.)+1.3*nearSun*rim);
 cloud=mix(cloud,base,.78*exp(-7.7*height));
 cloud*=mix(vec3(1.,1.02,1.08),vec3(1.075,.82,.68),west*amber);
 vec3 color=mix(base,cloud,cover);
 vec3 sunHue=mix(vec3(1.,.913,.726),glow,amber);
 float through=1.-.88*cover;
 float solarDisk=smoothstep(.999924,.999956,mu);
 color+=sunHue*(.125*pow(f,54.)+.325*pow(f,490.)+1.12*pow(f,3200.))*through*uRise;
 color+=vec3(5.7,4.95,3.7)*solarDisk*uRise*through;
 if(uNight>.003){
  float m=max(0.,-mu);
  vec3 pos=ray*257.;
  float stars=step(.991,starNoise(floor(pos)))*(1.-smoothstep(.06,.365,length(fract(pos)-.5)));
  color+=uNight*vec3(.55,.704,1.)*(.075*pow(m,70.)+(.22*pow(m,500.)+1.32*smoothstep(.99991,.999955,m)+stars*.65*smoothstep(.08,.33,height))*(1.-cover));
 }
 return film(color);
}
vec3 horizon(vec3 p,vec3 ray,float lod){
 vec2 uv=landscape(p,ray);
 float sy=(1.-uv.y)*4096.;
 float edge=ridgeRow(uv.x);
 float coverage=smoothstep(-.55*edgeWidth,.90*edgeWidth,sy-edge);
 if(coverage<.001)return skyRadiance(ray,lod);
 float h=clamp((sy-edge)/max(47.,2055.-edge),0.,1.);
 float sampleY=clamp(max(sy,edge+edgeWidth+.58+lod),0.,2052.);
 vec2 texCoord=vec2(uv.x,1.-sampleY/4096.);
 vec3 raw=textureLod(pano,texCoord,lod+.22).rgb;
 float lum=max(.003,dot(raw,lumen));
 float face=clamp((ridgeRow(uv.x+.0016)-ridgeRow(uv.x-.0016))*.035,-.94,.94);
 float lateral=dot(vec2(-ray.z,ray.x),uSun.xz);
 float orient=mix(.5,.5+face*.5*lateral,1.-.64*h);
 float facing=max(0.,dot(ray,uSun));
 float back=pow(facing,4.);
 float shadowed=smoothstep(-.08,.28,uSun.y);
 float frost=smoothstep(-.13,.025,uSun.y)*(1.-smoothstep(.055,.41,uSun.y));
 // Remove the original baked highlight bias before re-lighting the relief.
 vec3 rock=mix(vec3(lum),raw,.78)*(.91-.24*smoothstep(.21,.82,lum));
 float slope=smoothstep(.055,.37,lum)*(.51+.49*orient);
 vec3 ambient=mix(vec3(.025,.068,.137),vec3(.545,.728,.922),uDay);
 vec3 mt=rock*ambient*(.67+.20*shadowed);
 mt+=rock*uTint*uRise*(.52+.33*orient+.64*slope)*(1.-.78*back);
 vec3 blush=mix(vec3(1.,.348,.141),vec3(1.,.57,.24),.5+.5*uSun.x);
 mt+=blush*frost*(.075+.72*slope)*(.74+.36*orient)*(1.-.95*back)*(1.-.92*h);
 mt=mix(mt,vec3(.112,.163,.123)*(.03+.96*uDay),smoothstep(2045.,2076.,sy));
 vec3 mist=mix(vec3(.011,.029,.058),vec3(.335,.486,.65),uDay);
 mist+=frost*mix(vec3(.104,.036,.059),vec3(.52,.214,.081),back);
 float depth=.095+.27*h*h+.078*frost+.14*back;
 float valley=1.-smoothstep(0.,.122,ray.y);
 float mistVeil=valley*valley*frost*(.6+.28*sin(uv.x*151.+ray.y*57.)+.12*sin(uv.x*264.));
 depth+=mistVeil*.37;
 mt=mix(mt,mist,depth);
 mt*=mix(vec3(1.),mix(vec3(.91,.98,1.09),vec3(1.,.86,.76),1.-smoothstep(-.22,.28,uSun.x)),frost);
 mt+=frost*blush*pow(facing,75.)*(.053+.075*(1.-h));
 if(coverage>.999)return film(mt);
 return mix(skyRadiance(ray,lod),film(mt),coverage);
}
`
