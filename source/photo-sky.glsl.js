// Upper cloud volume in metres. A ray intersects the same wind-advected field
// in every direction, including through the zenith and the reflected camera.
export const photoSky=mobile=>`
vec4 iceVolume(vec3 p,vec3 ray,float lod){
 if(ray.y<=.076)return vec4(0.);
 const int count=${mobile?22:42};
 const vec3 inv=vec3(1./38912.,1./38912.,1./912.);
 vec3 o=toENU(p)-vec3(166.,-16.,0.),view=toENU(ray);
 vec3 light=scatteringDirection()*inv;
 vec2 wind=highMove*1.19;
 vec2 shear=wind*.18/(1.+length(highMove)/1900.);
 vec3 slip=vec3(curlMove.x,-curlMove.y,curlMove.y*.55);
 float m=clamp(log2(.218/view.z)+.24*lod,0.,1.26);
 float dz=912./float(count);
 // Curved-earth crossing, temporally stable midpoint integration.
 float ct=sqrt(view.z*view.z+2.*(4626.-o.z)/6371000.);
 float t=2.*(4626.-o.z)/(ct+view.z);
 const float spacing=.292/float(count);
 const float ratio=exp2(spacing);
 float begin=t-456./ct,finish=t+456./ct;
 float limit=exp2(floor(log2(begin)/spacing)*spacing);
 float iceFoot=clamp(log2((dz/ct)/38.)*.43+.21*lod,0.,1.3);
 vec2 tangent=view.xy-shear*(ct/912.);
 vec2 centre=o.xy-wind+t*view.xy;
 float amount=.86*skyMix.y+.28*skyMix.w;

 // Resolve the sub-voxel curl at the centre crossing. Smaller eddies
 // are advected separately and perturb the ray footprint, not its angle.
 vec3 anchor=vec3(o.xy+t*view.xy-wind,456.)+slip;
 // The anchor slides faster across the horizon than the volume itself.
 // Filter each noise octave by the projected width at that crossing.
 float footprint=cloudPixel*t/ct;
 float filterWidth=log2(max(1.,footprint/25.));
 vec2 curl=textureLod(eddy,anchor*.000084,max(m*.28,(filterWidth-2.85)*.62)).rg-.5;
 vec2 fold=textureLod(eddy,(anchor+vec3(curl*143.,0.)+.53*slip)*.000241,max(m*.61,(filterWidth-1.38)*.71)).rg-.5;
 vec2 strand=textureLod(eddy,(anchor+vec3(fold*50.,0.)+.95*slip)*.000572,.24+max(filterWidth*.69,m*.58+iceFoot*.31)+lod*.28).rg-.5;
 centre+=83.*curl+37.*fold+16.*strand;
 float iceHumidity=.43*curl.x+.21*fold.x+.104*strand.y;
 vec4 acc=vec4(0.);
 for(int i=0;i<count+2;i++){
  float lo=max(begin,limit);limit*=ratio;
  float hi=min(finish,limit);
  if(lo>=finish)break;
  if(hi<=lo)continue;
  float u=.5*(hi+lo)-t;
  vec3 pos=vec3(centre+u*tangent,456.+u*ct);
  float sigma=.0035*amount*(hi-lo);
  // Multiscale erosion in metric space. Small eddies pass through the main
  // body and separate from it. Capped shear cannot stretch a patch forever.
  vec3 a=pos+.87*slip;
  vec2 f=textureLod(eddy,a*.000047,0.).rg-.5;
  vec2 g=textureLod(eddy,(a+slip*.92)*.000159,m*.39+iceFoot*.28).rg-.5;
  vec3 bend=vec3(241.*f+96.*g,82.*f.y+39.*g.x);
  vec3 uv=(pos+bend)*inv+vec3(.5,.5,0.);
  vec2 voxel=textureLod(bankIce,uv,m).rg;
  if(voxel.r>.002){
   vec2 fine=textureLod(eddy,(a+slip*1.31)*.000544,.15+max(iceFoot*.81,filterWidth*.39)+.26*m).rg-.5;
   float detail=.47*f.x+.68*g.y+.56*fine.x+.39*fine.y+iceHumidity*1.16;
   float den=max(0.,voxel.r*(1.+.87*detail)+.128*detail-.021*(1.72-amount));
   den*=smoothstep(.001,.035,voxel.r);
   float w=(1.-acc.x)*(1.-exp(-sigma*den*1.16));
   float sky=clamp(voxel.g/max(.017,voxel.r),0.,1.);
   float n0=textureLod(bankIce,uv+102.*light,.14).r;
   float n1=textureLod(bankIce,uv+304.*light,.84).r;
   float n2=textureLod(bankIce,uv+716.*light,1.48).r;
   float tau=(.24*den+.63*n0+1.09*n1+1.58*n2)*amount;
   float beam=exp(-tau);
   float scatter=.64*beam+.22*exp(-tau*.34)+.14*sky;
   float fringe=beam*(1.-smoothstep(.04,.48,den))*(.54+.46*sky);
   acc+=w*vec4(1.,scatter+.28*(den-n0)+.138*detail,sky,fringe);
   if(acc.x>.993)break;
  }
 }
 return max(acc,vec4(0.))*smoothstep(.076,.29,ray.y);
}
// Meter-space OpenVDB. The western cells sit in front of the taller ones
// at the lakeshore. The ridgeline in horizon() occludes it before compositing.
vec4 karstCloud(vec3 p,vec3 ray,float lod){
 if(ray.x<.58||ray.y<.012||ray.y>.39||skyMix.z<.231||towerLife.y>=1.)return vec4(0.);
 float growth=towerLife.x,dry=towerLife.y;
 vec2 ph=towerLife.zw;
 // Hold the condensation base against the ridge. Anvils fan out even as
 // the decaying lower layer loses its supply of warm rising air.
 float width=.84+.16*growth+.014*ph.x+.056*dry;
 vec3 extent=vec3(2816.,10560.*width,2464.*(.70+.30*growth));
 vec3 o=toENU(p)-vec3(9258.,-2440.-.5*extent.y,360.)-vec3(peakMove,0.);
 vec2 shear=lowMove*.43/(1.+length(lowMove)/1050.);
 vec3 curlPhase=vec3(ph*.0131,ph.y*.0119);
 vec3 dir=toENU(ray);
 vec3 inv=mix(vec3(-1.),vec3(1.),step(vec3(0.),dir))/max(abs(dir),vec3(.00001));
 vec3 s0=-o*inv,s1=(extent-o)*inv;
 vec3 lo=min(s0,s1),hi=max(s0,s1);
 float t=max(0.,max(lo.x,max(lo.y,lo.z))),end=min(hi.x,min(hi.y,hi.z));
 if(t>=end)return vec4(0.);
 vec3 lightDir=scatteringDirection();
 vec3 sunStep=lightDir/extent;
 const int COUNT=${mobile?44:80};
 float ds=(end-t)/float(COUNT);
 vec3 flow=vec3(lowMove*.39-peakMove*.33,curlMove.x*.65);
 vec3 local=o+dir*(t+.5*ds);
 vec4 moments=vec4(0.);
 for(int i=0;i<COUNT;i++){
  vec3 uv=local/extent;
  vec3 air=vec3(local.xy-flow.xy,local.z*.79-flow.z);
  vec2 plume=textureLod(eddy,air*.000016+curlPhase,0.).rg-.5;
  vec2 cells=textureLod(eddy,air*.000043+curlPhase*1.7,0.).rg-.5;
  // Individual heads rise, lean with height, and break into uneven gaps.
  // Anchor offsets at the boundary to keep the whole volume inside the box.
  float z=uv.z,edge=4.*z*(1.-z);
  uv.xy-=(shear*z+vec2(plume.y,cells.x)*vec2(117.,204.))*4.*uv.xy*(1.-uv.xy)/extent.xy;
  float plumeAngle=uv.y*32.8+uv.x*2.6;
  float updraft=dot(ph,vec2(sin(plumeAngle),cos(plumeAngle)));
  uv.z-=edge*(.052*plume.x+.034*cells.y+.039*updraft+.017*dry);
  uv.y+=.015*ph.y*edge*edge*(1.-(2.*uv.y-1.)*(2.*uv.y-1.));
  float broad=textureLod(peakBank,uv,1.63).r;
  if(broad>.002){
   vec3 j=(local-flow)/4780.;
   vec2 roll=textureLod(eddy,j*.61,0.).rg-.5;
   vec2 fine=textureLod(eddy,j*1.84+vec3(.234,.17,.38),0.).rg-.5;
   vec2 foam=textureLod(eddy,j*5.04+fine.x*.019,.32+.34*lod).rg-.5;
   vec3 q=uv+(vec3(roll,roll.x)*36.+vec3(fine,fine.y)*16.+vec3(foam,foam.x)*10.)/extent;
   vec2 vox=textureLod(peakBank,q,lod*.28).rg;
   float rho=vox.r*clamp(1.+.95*fine.x+.95*foam.y+.61*roll.y,.0,1.8);
   float density=rho*smoothstep(.0008,.029,broad)*mix(.38,1.49,smoothstep(.022,.31,rho));
   // Small droplets evaporate first. Remove the core locally as the
   // dry front advances. The last illuminated fluid separates into scud.
   float humid=.5+.62*plume.y+.38*cells.x+.23*roll.x+.11*foam.x;
   float moisture=humid+.21*vox.r+.21*z+.069*growth-.31*(1.-growth)
                  +.161*updraft-.23*abs(uv.y-.5);
   float survival=smoothstep(-.22,.19,moisture-1.31*dry);
   density*=survival;
   float k=1.-exp(-ds*.0093*density*(.52+.48*growth)*(1.-.55*dry));
   float light0=textureLod(peakBank,q+sunStep*36.,.37).r;
   float light1=textureLod(peakBank,q+sunStep*96.,.84).r;
   float light2=textureLod(peakBank,q+sunStep*239.,1.59).r;
   float light3=textureLod(peakBank,q+sunStep*486.,2.2).r;
   float light4=textureLod(peakBank,q+sunStep*886.,2.44).r;
   float occlusion=.448*light0+.74*light1+1.31*light2+2.13*light3+2.35*light4;
   float radiance=exp(-occlusion*(.76+.72*growth)*(1.-.51*dry));
   float detail=vox.r-.5*light0-.5*light1;
   float key=radiance+.52*detail+.112*foam.x+.130*fine.y;
   float ambient=clamp(vox.g/max(.018,vox.r),0.,1.);
   float weight=(1.-moments.x)*k;
   moments+=weight*vec4(1.,clamp(key,0.,1.),ambient,z*extent.z/2464.);
   if(moments.x>.994)break;
  }
  local+=dir*ds;
 }
 return moments;
}
`

// All optical sums are linear radiances. Film compression is applied only after
// the sun disc, cloud transmission, airlight, and illuminated edges are combined.
export const paintSky=`
vec3 photographic(vec3 p,vec3 ray,float lod,vec3 base,vec3 lowCloud,float cover,out float alpha){
 float h=max(0.,ray.y);
 float s=uSun.y;
 float mu=dot(ray,uSun);
 float forward=max(mu,0.);
 float facing=pow(forward,4.);
 float opposite=pow(max(0.,-mu),2.);
 float dusk=smoothstep(-.22,.26,-uSun.x);
 float day=smoothstep(-.158,.167,s);
 float twilight=smoothstep(-.141,-.033,s)*(1.-smoothstep(.015,.164,s));
 float after=smoothstep(-.118,-.041,s)*(1.-smoothstep(-.031,.032,s));
 float highSun=smoothstep(.051,.25,s);
 float direct=smoothstep(-.084,.023,s);
 float silver=smoothstep(-.12,-.022,s);
 // 8834: blue air collects between ridges, 9488 and 8273: large clear opening.
 vec3 blueTop=mix(vec3(.029,.264,.743),vec3(.022,.155,.53),smoothstep(.21,.65,s));
 blueTop=mix(blueTop,vec3(.045,.351,.768),.72*(1.-dusk));
 vec3 blueBase=mix(vec3(.338,.729,1.03),vec3(.388,.694,.942),dusk);
 vec3 clear=mix(blueTop,blueBase,exp(-6.18*h));
 clear+=vec3(.26,.218,.164)*facing*(.24+.76*exp(-2.76*h));
 float slack=1.-smoothstep(.084,.274,s);
 vec3 rimSky=mix(vec3(.058,.305,.773),vec3(.496,.751,.966),exp(-3.34*h));
 rimSky+=vec3(.422,.258,.117)*facing*slack;
 clear=mix(clear,rimSky,.51*slack);
 base=mix(base,clear,(.85+.14*(1.-facing))*smoothstep(.024,.144-.057*opposite,s));
 // A low sun lights one portion of the sky while the opposite side stays open.
 float band=exp(-h*4.4);
 vec3 peach=mix(vec3(.425,.229,.184),vec3(.77,.548,.333),smoothstep(-.054,.033,s));
 vec3 antiSky=mix(vec3(.132,.233,.321),peach,exp(-2.45*h));
 base=mix(base,antiSky,opposite*.71*twilight);
 base+=vec3(.104,.045,.018)*band*after;
 float openEast=(1.-smoothstep(-.89,.08,mu))*(1.-smoothstep(.017,.099,s))*smoothstep(-.104,-.002,s);
 vec3 dust=mix(vec3(.244,.302,.351),vec3(.69,.479,.342),exp(-5.*h));
 base=mix(base,dust,openEast*.92);
 // Cool zenith and mist at the skyline, with the rosy belt between them.
 float blueHour=smoothstep(-.129,-.026,s)*(1.-smoothstep(.014,.131,s));
 float away=smoothstep(-.18,.704,-mu);
 vec3 upper=mix(vec3(.047,.079,.164),vec3(.059,.245,.542),smoothstep(-.052,.091,s));
 vec3 belt=mix(vec3(.36,.228,.246),vec3(.699,.513,.402),smoothstep(-.063,.043,s));
 vec3 arch=mix(upper,belt,exp(-pow(5.51*h,1.56)));
 float lee=1.-smoothstep(.014,.096,h);
 arch=mix(arch,vec3(.231,.238,.318)*(.78+.37*day),lee*.71);
 base=mix(base,arch,blueHour*away*.868);
 vec4 upperCloud=iceVolume(p,ray,lod);
 float wisps=clamp(upperCloud.x,0.,1.);
 vec3 moment=upperCloud.yzw/max(.0001,wisps);
 float beam=clamp(moment.x,0.,1.),skyA=clamp(moment.y,0.,1.);
 float forwardIce=pow(max(0.,mu),6.);
 float rim=clamp(moment.z,0.,1.)*(1.-.73*wisps);
 float hue=twilight*(.46+.45*facing);
 vec3 blueFill=mix(vec3(.009,.018,.042),vec3(.162,.223,.327),day)*(.74+.36*skyA);
 vec3 white=mix(vec3(.032,.057,.094),vec3(1.15,1.154,1.14),day);
 white=mix(white,vec3(1.36,.68,.29),hue);
 white=mix(white,vec3(.947,.248,.134),after*(.54+.36*facing));
 float diffuse=smoothstep(.211,1.086,.84*beam+.16*skyA);
 vec3 ice=mix(blueFill,white,diffuse*(1.-.22*forwardIce*wisps));
 ice+=white*rim*(.11+.82*forwardIce+.37*twilight);
 ice=mix(ice,base,.66*exp(-5.1*h));
 base=mix(base,ice,wisps);
 // 8723 -> 8724 -> 8728. At about +5 degrees the top still reads white.
 // With the sun on the opposite horizon the elevated turrets stay lit longer.
 vec4 bank=karstCloud(p,ray,lod);
 float a=bank.x*smoothstep(.233,.817,skyMix.z);
 if(a>.0001){
  vec3 moments=bank.yzw/max(.00001,bank.x);
  float key=moments.x,sky=moments.y,alt=moments.z;
  // Only the sunlit cap holds a warm hue as the basin enters shadow.
  float crest=smoothstep(.267,.553,alt+.048*sky);
  float lit=smoothstep(.055,.969,.615*key+.385*sky);
  float sheen=.26+.74*crest;
  float last=1.-smoothstep(-.022,.054,s);
  float tint=smoothstep(-.063,-.004,s+.021*(crest-.45))*(1.-smoothstep(.008,.101,s));
  float light=smoothstep(-.076,.033,s+.032*(crest-.5));
  vec3 shade=mix(vec3(.043,.056,.092),vec3(.232,.275,.345),light);
  shade=mix(shade,vec3(.25,.153,.182),tint*.88);
  vec3 directCloud=mix(vec3(.112,.159,.228),vec3(1.193,1.128,1.036),light);
  vec3 apricot=mix(vec3(1.51,.672,.331),vec3(1.42,.314,.118),last);
  float facet=smoothstep(.53,.984,lit)*smoothstep(.421,.549,alt);
  vec3 sunTint=mix(apricot,vec3(1.923,.816,.237),facet*.94);
  float warm=tint*smoothstep(-.16,.63,-mu);
  directCloud=mix(directCloud,sunTint,warm);
  // Blue skylight from above and multiply scattered light in soft shadow.
  float response=clamp((.09+.943*lit)*(.54+.46*sheen)+.134*(lit-.55),0.,1.);
  response*=1.-.455*warm*(1.-crest);
  vec3 tower=mix(shade,directCloud,response);
  tower+=vec3(.136,.048,.021)*warm*lit;
  tower+=vec3(.049,.022,.015)*warm*(1.-crest);
  // At the end of twilight unresolved wisps have almost no contrast against the air.
  tower=mix(tower,base,.83*smoothstep(.285,.779,towerLife.y));
  float air=clamp(.285-.171*crest-.046*key+.03*(1.-sky),.073,.315);
  // Suspended ice catches much less direct light than the opaque updraft.
  float vapor=1.-smoothstep(.06,.67,bank.x);
  tower=mix(tower,mix(base,shade,.36),.31*vapor);
  tower=mix(tower,base,air);
  base=mix(base,tower,a);
 }
 // Nearby cumulus crosses in front. Match shadow and silver lining to sky fill.
 lowCloud=mix(lowCloud,lowCloud*vec3(.917,1.005,1.056),highSun*.84);
 lowCloud=mix(lowCloud,lowCloud*vec3(1.13,.917,.845)+vec3(.109,.015,.008),after*.72);
 if(s<-.042){
  float moonLight=smoothstep(.042,.19,-s);
  vec3 litNight=vec3(.013,.026,.051)*(.64+1.32*opposite+.5*skyA);
  lowCloud=mix(lowCloud,litNight+lowCloud*.155,moonLight);
 }
 alpha=1.-(1.-cover)*(1.-a)*(1.-.95*wisps);
 return mix(base,lowCloud,cover);
}
`
