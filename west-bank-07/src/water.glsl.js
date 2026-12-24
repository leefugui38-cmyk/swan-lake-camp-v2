// Surface slopes at three wind scales. The reflected camera sees the same sky,
// mountains, vegetation and swimmers as the eye. The wavelets perturb only the reflection.
export const lakeShader=`
 varying vec3 point;
 uniform sampler2D reflectMap,ripple;
 uniform float time,valid;
 uniform mat4 mvp;
 void main(){
 vec3 eye=normalize(point-cameraPosition);
 float dist=length(point-cameraPosition);
 vec2 p=point.xz;
 float reach=smoothstep(2.,14.,dist);
 float farWater=smoothstep(18.,120.,dist);
 vec2 swell=texture2D(ripple,p*vec2(.042,.065)+time*vec2(.004,-.006),-.64).rg-.5;
 vec2 wave=texture2D(ripple,p*vec2(.173,.253)+time*vec2(.014,-.011)+swell*.032,-.7).rg-.5;
 vec2 chop=texture2D(ripple,p.yx*vec2(.48,.82)+time*vec2(-.028,.019)-wave*.017,-.45).gr-.5;
 vec2 lanes=mat2(.757,.653,-.653,.757)*p;
 float gust=texture2D(ripple,lanes*vec2(.007,.009)+time*vec2(.0017,.0008)).g;
 vec2 slope=(swell*.77+wave*1.09+chop*.59)*(.076+.053*gust);
 // Short, wind-skewed crests break the outline in strips. The wave train
 // lives in lake coordinates and fades into the normal map's distant mips.
 vec2 crestUV=vec2(p.y-.14*p.x,p.x+.14*p.y);
 float crests=texture2D(ripple,crestUV*vec2(.041,.121)+vec2(.003,-.019)*time+swell*.005).g-.5;
 float folds=texture2D(ripple,crestUV*vec2(.019,.035)+vec2(-.001,-.009)*time).g-.5;
 slope+=vec2(1.,.14)*(crests*.076+folds*.038)*(.53+.74*gust);
 float rainFoam=0.;
 slope*=.76+min(1.2,length(wx.zw)*.084);
 if(wx.y>.01 && dist<36.){
   for(int k=0;k<2;k++){
     vec2 rp=(p+swell*.038+wave*.021)*(2.07+float(k)*1.21)+vec2(7.,17.)*float(k);
     vec2 cell=floor(rp);
     vec3 q=fract(cell.xyx*vec3(.1031,.11369,.13787));
     q+=dot(q,q.yzx+19.19);
     vec3 s=fract((q.xxy+q.yzz)*q.zyx);
     vec2 v=fract(rp)-.5-(s.xy-.5)*.38;
     float age=fract(time*(1.55+.6*s.x)+s.z);
     float radius=length(v);
     float delta=radius-(.21+.09*s.y)*age;
     float fade=wx.y*(.42+.58*s.x)*(1.-smoothstep(4.,15.,dist))*(1.-age)*smoothstep(0.,.12,age);
     float ring=exp(-3400.*delta*delta)*fade;
     slope+=v/max(radius,.01)*ring*.13;
     rainFoam+=ring*.34;
   }
 }

 vec2 along=eye.xz/max(.04,length(eye.xz));
 vec2 across=vec2(-along.y,along.x);
 vec3 n=normalize(vec3(slope.x,1.,slope.y));vec3 ref=reflect(eye,n);
 vec4 proj=mvp*vec4(point,1.);
 vec2 uv=proj.xy/max(.01,proj.w)*.5+.5;
 vec2 slopeUV=vec2(dot(slope,across),dot(slope,along));
 vec2 rippleUV=slopeUV*mix(vec2(.139,.402),vec2(.182,.969),reach);
 rippleUV*=mix(1.,.71,farWater);
 uv+=rippleUV;
 bool reflected=valid>.5&&min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y))>.001;
 vec3 reflection;
 if(reflected){
   vec2 blur=vec2(.00050,.00165)*(.45+reach+farWater);
   reflection=texture2D(reflectMap,uv).rgb*.6+
    (texture2D(reflectMap,uv+blur).rgb+texture2D(reflectMap,uv-blur).rgb)*.2;
 }else reflection=horizon(point,normalize(ref),1.38);
 float facing=clamp(abs(dot(n,eye)),0.,1.);
 float fres=.118+.715*pow(1.-facing,3.13);
 vec3 deep=mix(vec3(.0019,.0075,.015),vec3(.026,.086,.079),uDay);
 deep*=.88+.25*gust+.42*dot(slope,along);
 deep+=vec3(.019,.025,.022)*uWarm;
 float late=duskAmount();
 float afternoon=uAfternoon*smoothstep(.002,.16,uSun.y);
 deep=mix(deep,mix(vec3(.019,.082,.093),vec3(.014,.061,.076),uSlant)*(.81+.41*gust),afternoon);
 deep=mix(deep,vec3(.009,.042,.074)*(.23+.77*uDay)*(.7+.49*gust),.82*late);
 vec3 col=mix(deep,reflection,fres);
 // Both the reflected sky and horizon() already have the film shoulder.
 // Compress only additional glints into the remaining highlight headroom.
 vec3 specular=vec3(0.);
 // Anisotropic microfacet reflection. The sun is clipped by the surveyed skyline.
 if(uSun.y>.002&&dot(uSun.xz,eye.xz)>.23){
  float solar=skyAccess(cameraPosition,uSun)*uRise;
  float clouds=sunCloud;
  float shine=mix(1.,smoothstep(.002,.026,uSun.y),uAfternoon)*solar*(1.-.943*clouds);
  float gap=dot(across,uSun.xz);
  float h=ref.y-uSun.y;
  float d=dot(across,ref.xz)-gap;
  float track=exp(-gap*gap*960.-h*h*40.);
  float glint=exp(-d*d*7200.-h*h*1790.);
  float wavelet=exp(-d*d*1640.-h*h*275.);
  vec3 glitter=mix(vec3(1.,.96,.83),vec3(1.,.49,.074),uWarm);
  glitter=mix(glitter,mix(vec3(1.,.974,.9),vec3(1.,.73,.39),uSlant),afternoon);
  glitter=mix(glitter,vec3(1.,.672,.252),late);
  specular=shine*glitter*(track*.10+wavelet*.37+glint*2.9)*(.76+.24*reach);
 }
 specular+=vec3(.07,.135,.21)*uNight*(1.-.89*sunCloud)*pow(max(0.,dot(ref,-uSun)),520.);
 vec3 room=max(vec3(.001),vec3(1.)-col);
 col+=room*(1.-exp(-specular*(1.-wx.x)/room)); col+=rainFoam*mix(vec3(.025,.04,.07),vec3(.27,.33,.38),uDay);
 col=mix(col,col*.94+vec3(.011,.018,.019)*uDay,farWater);
 gl_FragColor=vec4(col,1.);
 #include <colorspace_fragment>
 }`
