import * as T from 'three'
import heights from './skyline.json'

// One lighting model for the camera, reflected camera, window glass and offscreen water.
// Skyline samples are row numbers in the unwarped 8192x4096 projection.
import {photoSky,paintSky} from './photo-sky.glsl.js'
import {cloudGLSL} from './clouds.glsl.js'
export function loadAtmosphere(fields,renderer,mobile){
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
 return {...fields,skyline:{value:ridge},edgeWidth:{value:mobile?2.8:1.65}}
}

export const atmosphere=(horizonDef,mobile)=>`
uniform sampler2D pano,skyline;
uniform vec3 uSun,uTint;
uniform vec4 wx;
uniform float uAfternoon,uEvening,uSlant;
uniform float uDay,uWarm,uRise,uNight,uLamp,edgeWidth;
const float PI=3.14159265;
const vec3 lumen=vec3(.22,.69,.09);
// The same solar envelope is used for sky, terrain, glass and mirrored camera.
float duskAmount(){
 return uEvening;
}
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
${cloudGLSL(mobile)}
${photoSky(mobile)}
${paintSky}
// Soft rolloff above diffuse white, preserving the luminous edges around the sun.
vec3 film(vec3 c){
 return min(c,vec3(.72))+.28*(1.-exp(-max(vec3(0.),c-.72)*3.57));
}
vec3 skyRadiance(vec3 p,vec3 ray,float lod){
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
 vec3 upper=mix(vec3(.0025,.0067,.019),vec3(.035,.145,.354),light);
 upper+=blue*vec3(.011,.024,.065)+amber*vec3(.035,.012,.012);
 vec3 lower=mix(vec3(.015,.036,.069),vec3(.538,.682,.79),light);
 lower+=blue*vec3(.066,.080,.137);
 vec3 horizonTint=mix(vec3(.52,.191,.125),vec3(1.17,.426,.119),forward);
 horizonTint*=mix(vec3(1.03,1.10,1.235),vec3(1.08,.78,.69),west);
 lower=mix(lower,horizonTint,.89*amber);
 vec3 base=mix(upper,lower,haze);
 base+=light*vec3(.16,.12,.082)*forward;
 base+=amber*glow*(.24*forward+.28*nearSun)*exp(-2.53*height);
 vec4 volume=optCloud(p,ray,lod);
 float cover=clamp(volume.r,0.,1.);
 vec3 info=volume.gba/max(.0001,cover);
 float soft=smoothstep(.050,.804,info.x);
 float rim=clamp((1.-cover)*.71+info.z*.91,0.,1.);
 float sunHeight=s+.021*info.y;
 float golden=smoothstep(-.073,.058,sunHeight)*(1.-smoothstep(.083,.385,sunHeight));
 float copper=smoothstep(-.152,-.046,sunHeight)*(1.-smoothstep(-.035,.119,sunHeight));
 // The umbra stays blue. Only water droplets exposed to slanting rays catch gold.
 vec3 low=vec3(.012,.023,.043)*(1.-.77*uNight)+light*vec3(.109,.145,.177);
 low+=blue*vec3(.056,.052,.094)+amber*vec3(.055,.028,.043);
 vec3 high=mix(vec3(.033,.064,.107),vec3(1.16,1.117,.975),light);
 vec3 honey=mix(vec3(1.055,.61,.314),vec3(1.58,.733,.136),west);
 float orientation=.29+.71*pow(f,2.);
 high=mix(high,honey,golden*(.58+.42*orientation));
 high=mix(high,vec3(1.03,.231,.063),copper*(.66+.34*orientation));
 // The opposing face turns dark against the disc. Light traces the thinner
 // perimeter rather than tinting a whole bank uniformly.
 float backlit=pow(f,7.)*uRise;
 low+=light*vec3(.066,.076,.092)*smoothstep(0.,.47,info.x);
 low*=1.-.21*backlit*cover;
 vec3 cloud=mix(low,high,soft*(1.-.24*backlit*cover));
 cloud+=golden*vec3(.335,.117,.012)*(.05+.95*info.y)*(.29+.71*orientation);
 vec3 line=mix(vec3(1.,.702,.396),vec3(1.,.476,.052),west);
 // Shell thickness and forward scattering drive the moving rim, never a flash timer.
 float filigree=(.11+1.84*rim)*(.11+.68*info.y+.66*soft);
 cloud+=line*golden*filigree*(.096+.61*forward+1.06*nearSun);
 cloud+=vec3(1.,.926,.797)*uRise*(.023*pow(f,5.)+1.34*nearSun*rim);
 cloud+=vec3(.627,.128,.038)*copper*orientation*(.16+.88*info.y);
 cloud=mix(cloud,base,.80*exp(-6.9*height));
 // Afternoon skylight, direct sun and transmission evolve at different rates.
 float afternoon=uAfternoon*smoothstep(-.002,.165,s);
 if(afternoon>0.){
  float beam=pow(f,3.35);
  float oblique=uSlant;
  vec3 upperAir=mix(vec3(.044,.17,.382),vec3(.084,.183,.327),oblique);
  vec3 lowAir=mix(vec3(.573,.695,.765),vec3(.671,.62,.543),oblique);
  vec3 daylightSky=mix(upperAir,lowAir,exp(-4.18*height));
  daylightSky+=mix(vec3(.073,.095,.123),vec3(.287,.158,.056),oblique)*beam*(.32+.68*exp(-2.35*height));
  vec3 diffuse=mix(vec3(.133,.192,.252),vec3(.153,.181,.233),oblique);
  diffuse*=.89+.27*info.y-.123*backlit*cover;
  vec3 direct=mix(vec3(1.013,1.044,1.067),vec3(1.16,.817,.496),oblique*(.54+.46*beam));
  vec3 mass=mix(diffuse,direct,pow(soft,1.17)*(1.-.231*backlit*cover));
  vec3 silver=mix(vec3(.92,.963,1.),vec3(1.,.672,.313),oblique);
  mass+=silver*(.047+.25*beam+.52*nearSun)*filigree*(.38+.62*oblique);
  mass+=silver*(.034*forward+.90*nearSun*rim);
  float grazing=smoothstep(.29,.89,info.x)*smoothstep(.06,.57,cover)*(1.-.77*cover);
  mass+=silver*grazing*(.21+.39*beam)*smoothstep(.12,.38,s);
  base=mix(base,daylightSky,afternoon);
  cloud=mix(cloud,mix(mass,daylightSky,.76*exp(-7.*height)),afternoon);
 }
 // Guilin dusk. Evaluate a separate optical response before filmic compression.
 // Replace the old stack of amber + gold + copper instead of tinting its output.
 float dusk=duskAmount();
 if(dusk>0.){
  float daylight=smoothstep(-.157,.168,s);
  float early=smoothstep(-.11,.041,s);
  float lastGlow=smoothstep(-.173,-.046,s)*(1.-smoothstep(-.016,.086,s));
  float ruby=smoothstep(-.168,-.044,s)*(1.-smoothstep(-.027,.052,s));
  float arc=pow(f,5.6);
  float glowWidth=.135+.175*early;
  float band=exp(-height/glowWidth);
  float goldArc=early*(1.-smoothstep(.089,.214,s));
  vec3 zen=mix(vec3(.009,.022,.068),vec3(.052,.157,.341),daylight);
  vec3 mist=mix(vec3(.071,.111,.206),vec3(.494,.575,.635),daylight);
  vec3 evening=mix(zen,mist,exp(-3.45*height));
  vec3 tint=mix(vec3(.893,.31,.094),vec3(1.09,.625,.288)-goldArc*vec3(0.,.115,.116),early);
  float litBand=(.21+.74*pow(f,3.4))*band*max(early,lastGlow);
  evening=mix(evening,tint,litBand);
  evening+=arc*band*vec3(.189,.118,.036)*early;
  evening+=vec3(.23,.053,.038)*ruby*band*(.46+.54*arc);
  // In the shadow, skylight dominates. Near the horizon the thinner vapour
  // picks up the low-angle light before the entire bank goes into shadow.
  float sunlit=clamp(.91*soft+.09*info.y,0.,1.);
  float transmission=clamp(.58*rim+.42*info.z,0.,1.);
  float penumbra=smoothstep(.10,.84,sunlit+.35*transmission);
  float access=mix(.21,1.,pow(f,2.65));
  float lowSun=smoothstep(-.084,.028,s+.012*info.y)*(1.-smoothstep(.108,.3,s));
  vec3 bottom=mix(vec3(.017,.029,.068),vec3(.142,.181,.252),daylight);
  bottom+=vec3(.016,.006,.009)*lastGlow;
  bottom*=.88+.25*info.y-.12*backlit*cover;
  vec3 sunward=mix(vec3(.091,.111,.184),vec3(.939,.924,.841),daylight);
  float honeyLight=lowSun*(.14+.86*access)*(.4+.6*penumbra);
  sunward=mix(sunward,vec3(1.24,.664,.259)-goldArc*vec3(0.,.07,.09),honeyLight);
  sunward=mix(sunward,vec3(.925,.232,.106),ruby*(.14+.76*access)*(.36+.64*penumbra));
  vec3 body=mix(bottom,sunward,pow(sunlit,1.16)*(1.-.28*backlit*cover));
  body+=vec3(.146,.056,.023)*early*access*penumbra;
  body+=vec3(.124,.033,.029)*lastGlow*access*(.19+.81*info.y);
  vec3 edging=mix(vec3(1.,.418,.084),vec3(1.,.605,.215)-goldArc*vec3(0.,.113,.111),early);
  body+=edging*(.11+.83*arc+1.09*nearSun)*filigree*(lowSun+.32*ruby);
  body+=vec3(1.,.861,.651)*uRise*(.025*forward+.87*nearSun*rim);
  body=mix(body,evening,.73*exp(-7.1*height));
  base=mix(base,evening,dusk);
  cloud=mix(cloud,body,dusk);
 }
 float opacity;
 // The sunward path and the view path must both remain optically thin.
 float lobe=pow(f,7.6);
 float silverLight=info.z*(.29+1.19*(1.-cover))*(.105+.73*lobe+.36*nearSun);
 vec3 filterLight=mix(vec3(.96,.991,1.),vec3(1.,.605,.253),golden);
 cloud+=filterLight*silverLight*smoothstep(-.064,.062,s);
 vec3 color=photographic(p,ray,lod,base,cloud,cover,opacity);
 vec3 sunHue=mix(vec3(1.,.913,.726),glow,amber);
 sunHue=mix(sunHue,mix(vec3(1.,.946,.844),vec3(1.,.803,.486),uSlant),afternoon);
 sunHue=mix(sunHue,vec3(1.,.704,.255),dusk);
 float through=(1.-smoothstep(.16,.8,wx.x))*(1.-.996*opacity)*mix(1.,1.-.89*sunCloud,smoothstep(.982,.9997,mu));
 // Mist in front of the cloud, with a finite forward-scattering phase peak.
 float fogGain=smoothstep(.03,.21,s)*(1.-smoothstep(.51,.92,s))*smoothstep(.69,.96,mu);
 if(fogGain>.0005){
  float visibility=airlight(p,ray);
  float phase=pow(.034/(.034+max(0.,1.-mu)),1.21);
  color*=1.-fogGain*(.23+.27*(1.-visibility));
  color+=sunHue*phase*fogGain*(.043+.37*visibility);
  color+=sunHue*nearSun*fogGain*(visibility-.45)*.073;
 }
 float aureole=pow(f,151.)*.17+pow(f,1320.)*.71;
 color+=mix(vec3(1.,.895,.72),vec3(1.,.592,.168),golden)*aureole*uRise*(.07+.93*rim)*(1.-.82*sunCloud);
 float solarDisk=smoothstep(.999924,.999956,mu);
 color+=sunHue*(.093*pow(f,54.)+.48*pow(f,490.)+2.3*pow(f,2950.))*through*uRise;
 color+=vec3(5.7,4.95,3.7)*solarDisk*uRise*through;
 if(uNight>.003){
  float m=max(0.,-mu);
  vec3 pos=ray*257.;
  float stars=step(.991,starNoise(floor(pos)))*(1.-smoothstep(.06,.365,length(fract(pos)-.5)));
  color+=uNight*(1.-smoothstep(.3,.81,wx.x))*vec3(.55,.704,1.)*(.075*pow(m,70.)*(1.-.9*opacity)+(.22*pow(m,500.)+1.32*smoothstep(.99991,.999955,m)+stars*.65*smoothstep(.08,.33,height))*(1.-opacity));
 }
 return film(color);
}
vec3 horizon(vec3 p,vec3 ray,float lod){
 vec2 uv=landscape(p,ray);
 float sy=(1.-uv.y)*4096.;
 float edge=ridgeRow(uv.x);
 float coverage=smoothstep(-.55*edgeWidth,.90*edgeWidth,sy-edge);
 if(coverage<.001)return skyRadiance(p,ray,lod);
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
 // The apparent face normal follows the measured skyline derivative. Keep the
 // original high-frequency rock pattern, then blend toward valley skylight.
 float afternoon=uAfternoon*smoothstep(-.002,.165,uSun.y);
 if(afternoon>0.){
  float oblique=uSlant;
  float faceLit=smoothstep(.045,.926,orient+.18*uSun.y-.055*h)*(1.-.856*back);
  float stone=smoothstep(.047,.43,lum);
  float path=clamp(.112+.214*h*h+.116*stone+.095*back+.066*valley*oblique,0.,.62);
  vec3 cool=mix(vec3(.66,.846,.938),vec3(.45,.61,.85),oblique);
  vec3 mountain=rock*cool*(.55+.31*(1.-back))+.018*vec3(.35,1.,1.73);
  vec3 side=mix(vec3(1.018,.988,.871),vec3(1.27,.748,.34),oblique);
  mountain+=side*(.84*rock+.235*stone*oblique)*faceLit*(1.-.61*h);
  vec3 humid=mix(vec3(.375,.541,.677),vec3(.262,.361,.492),oblique);
  humid+=vec3(.204,.103,.043)*back*oblique;
  mountain=mix(mountain,humid,path);
  mountain=mix(mountain,vec3(.084,.154,.132),smoothstep(2047.,2075.,sy));
  mt=mix(mt,mountain,afternoon);
 }
 // Peak light is controlled by face angle and source luminance. Existing
 // single panorama has no range data, so relief cues are only a depth proxy.
 float dusk=duskAmount();
 if(dusk>0.){
  float daylight=smoothstep(-.15,.163,uSun.y);
  float beam=smoothstep(-.015,.066,uSun.y);
  float heightSun=smoothstep(-.126,.027,uSun.y);
  float across=mix(.11,1.,smoothstep(.22,.97,orient));
  float illuminated=across*smoothstep(.087,.378,lum)*(1.-.958*pow(facing,1.86));
  float veil=clamp(.055+.14*h+.27*smoothstep(.08,.43,lum)+mistVeil*.173,0.,.67);
  vec3 hazeBlue=mix(vec3(.012,.027,.064),vec3(.171,.234,.33),daylight);
  vec3 slate=mix(vec3(.006,.013,.032),vec3(.026,.055,.092),daylight);
  vec3 textured=slate*(.74+.94*lum)+rock*vec3(.34,.41,.56)*(.06+.85*daylight)*(.96-.51*back);
  vec3 ridge=mix(textured,hazeBlue,veil);
  ridge+=vec3(.155,.077,.045)*heightSun*back*(.18+.82*veil);
  ridge+=vec3(.079,.027,.041)*(1.-beam)*heightSun*pow(facing,6.)*(.29+.71*h);
  ridge+=vec3(.694,.32,.089)*illuminated*beam*(.51+.49*heightSun)*(1.-.85*h);
  ridge=mix(ridge,vec3(.066,.103,.123)*(.07+.77*uDay),smoothstep(2047.,2075.,sy));
  // Skimming sunset on the limestone, cooler fill and a little moist air
  // in the low saddles. Keep the ridge mask identical for glass and water.
  float basin=smoothstep(.48,.963,ray.x)*smoothstep(-.123,-.013,uSun.y)*(1.-smoothstep(.076,.184,uSun.y));
  float residual=basin*smoothstep(-.019,.018,uSun.y);
  ridge+=vec3(.32,.081,.019)*residual*illuminated*(1.-.72*h);
  vec3 vapourTint=vec3(.213,.237,.311)+vec3(.181,.059,.021)*residual;
  float depthFalloff=clamp(.055+.29*h*h+.38*valley+.23*mistVeil-.11*smoothstep(.055,.48,lum),0.,.53);
  ridge=mix(ridge,vapourTint,basin*depthFalloff*.5);
  mt=mix(mt,ridge,dusk);
 }
 if(coverage>.999)return film(mt);
 return mix(skyRadiance(p,ray,lod),film(mt),coverage);
}
`
