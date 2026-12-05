import * as T from './assets/three.js';

const photoShader = `
uniform sampler2D surveyA, surveyB;
uniform float surveyBlend;
uniform vec3 eyeA,eyeB;
vec2 surveyUV(vec3 d) {
 d = normalize(d);
 return vec2(.5 + atan(d.x,-d.z)/6.2831853,.5+asin(clamp(d.y,-1.,1.))/3.14159265);
}
vec3 survey(vec3 d) {
 vec2 uv=surveyUV(d);
 return mix(texture2D(surveyA,uv).rgb,texture2D(surveyB,uv).rgb,surveyBlend);
}`;
const surfaceVertex=`varying vec3 surveyPoint;
void main(){surveyPoint=(modelMatrix*vec4(position,1.)).xyz;
gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;

export async function createEnvironment(scene,field,park) {
 const stations=await (await fetch('./assets/surround/stations.json')).json();
 const loader=new T.TextureLoader();
 async function load(station) {
  const t=await loader.loadAsync('./assets/surround/'+station.id+'.webp');
  t.colorSpace=T.SRGBColorSpace;t.wrapS=T.RepeatWrapping;return t;
 }
 let current=stations[0],pending=false,previous=null,lastCheck=-Infinity;
 const start=await load(current);
 const stationEye=s=>new T.Vector3(s.x,field.height(s.x,s.n)+1.65,-s.n);
 const uniforms={eyeA:{value:stationEye(current)},eyeB:{value:stationEye(current)},surveyA:{value:start},surveyB:{value:start},surveyBlend:{value:1}};
 const dome=new T.Mesh(new T.SphereGeometry(1200,40,24),new T.ShaderMaterial({
  side:T.BackSide,depthWrite:false,uniforms,vertexShader:surfaceVertex,
  fragmentShader:photoShader+`varying vec3 surveyPoint;void main(){
    gl_FragColor=vec4(survey(surveyPoint-cameraPosition),1.);
    #include <colorspace_fragment>
  }`}));
 dome.renderOrder=-2;scene.add(dome);

 function blendTerrain(material,near=12,far=38,projectGrass=false) {
  const prepare=material.onBeforeCompile.bind(material);
  material.onBeforeCompile=(shader,renderer)=>{
   prepare(shader,renderer);Object.assign(shader.uniforms,uniforms);
   shader.vertexShader='varying vec3 surveyPoint;\n'+shader.vertexShader.replace('#include <project_vertex>',
    '#include <project_vertex>\nsurveyPoint=(modelMatrix*vec4(transformed,1.)).xyz;');
   shader.fragmentShader=photoShader+'\nvarying vec3 surveyPoint;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',
    `vec3 ray=surveyPoint-cameraPosition;
     ${projectGrass ? `vec3 pa=surveyPoint-eyeA, pb=surveyPoint-eyeB;
     vec3 ca=texture2D(surveyA,surveyUV(pa)).rgb, cb=texture2D(surveyB,surveyUV(pb)).rgb;
     vec3 localPhoto=mix(ca,cb,surveyBlend);
     vec3 src=mix(pa,pb,surveyBlend);
     float slope=normalize(src).y;
     float green=smoothstep(.01,.09,localPhoto.g-max(localPhoto.r*.82,localPhoto.b));
     float confidence=green*(1.-smoothstep(-.15,-.04,slope))*smoothstep(-.86,-.52,slope)*(1.-smoothstep(16.,32.,length(src)));
     confidence*=1.-smoothstep(-.22,.0,vSandEdge);
     outgoingLight=mix(outgoingLight,localPhoto,.17*confidence);` : ''}
     outgoingLight=mix(outgoingLight,survey(ray),smoothstep(${near.toFixed(1)},${far.toFixed(1)},length(ray)));
     #include <opaque_fragment>`);
  };
  material.customProgramCacheKey=()=> 'photo-'+near+'-'+far;
 }
 const normal=await loader.loadAsync('./assets/lake-normal.webp');
 normal.wrapS=normal.wrapT=T.RepeatWrapping;
 const contour=park.lake.map(point=>new T.Vector2(...point)),geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(park.lake.flatMap(([x,n])=>[x,.063,-n]),3));
 geometry.setIndex(T.ShapeUtils.triangulateShape(contour,[]).flat());
 const waterTime={value:0};
 const water=new T.Mesh(geometry,new T.ShaderMaterial({
  side:T.DoubleSide,uniforms:{...uniforms,ripple:{value:normal},waterTime},vertexShader:surfaceVertex,
  fragmentShader:photoShader+`uniform sampler2D ripple;uniform float waterTime;varying vec3 surveyPoint;
  void main(){
   vec3 ray=normalize(surveyPoint-cameraPosition);float range=length(surveyPoint-cameraPosition);
   vec2 flow=vec2(.015,-.006)*waterTime;
   vec2 a=texture2D(ripple,surveyPoint.xz*vec2(.17,.25)+flow).rg-.5;
   vec2 b=texture2D(ripple,surveyPoint.zx*vec2(.47,.23)-flow*.64).gr-.5;
   vec2 wind=(a+.43*b)*(.11+.09*(1.-smoothstep(10.,50.,range)));
   vec3 reflected=survey(reflect(ray,normalize(vec3(wind.x,1.,wind.y))));
   vec3 measured=survey(ray+vec3(wind.x*.10,wind.y*.08,0.));
   float fres=.24+.66*pow(1.-abs(ray.y),4.);
   vec3 closeWater=mix(vec3(.038,.083,.075),reflected,fres*.79);
   gl_FragColor=vec4(mix(closeWater,measured,.22+.78*smoothstep(13.,42.,range)),1.);
   #include <colorspace_fragment>
  }`}));
 scene.add(water);
 const reed=await loader.loadAsync('./assets/reeds-scan.webp');reed.colorSpace=T.SRGBColorSpace;
 const reedMat=new T.MeshBasicMaterial({map:reed,alphaTest:.52,side:T.DoubleSide,color:0xddddcc});
 const reedGeo=new T.PlaneGeometry(1,1);reedGeo.translate(0,.5,0);
 const clumps=[];
 for(const [i,p] of park.lake.entries()){
  if(i%4 || !(p[0]>245 || p[0]>98 && p[0]<145 && p[1]>60))continue;
  const out=new T.Vector2(p[0]-166,p[1]+16).normalize(),x=p[0]+out.x*.95,n=p[1]+out.y*.95;
  const clump=new T.Mesh(reedGeo,reedMat);clump.position.set(x,field.height(x,n)-.04,-n);
  const size=.73+.43*(.5+.5*Math.sin(i*9));clump.scale.set(size*1.12,size,1);scene.add(clump);clumps.push(clump);
 }
 async function switchTo(next){
  pending=true;
  try {
   const texture=await load(next);
   uniforms.eyeA.value.copy(uniforms.eyeB.value);uniforms.eyeB.value.copy(stationEye(next));
   previous=uniforms.surveyB.value;uniforms.surveyA.value=previous;
   uniforms.surveyB.value=texture;uniforms.surveyBlend.value=0;current=next;
  }catch(error){console.warn('环湖影像载入失败',next.id,error);}
  finally{pending=false;}
 }
 return {blendTerrain,update(camera,pos,time,delta){
  dome.position.copy(camera.position);waterTime.value=time;
  if(uniforms.surveyBlend.value<1){
   uniforms.surveyBlend.value=Math.min(1,uniforms.surveyBlend.value+delta*1.6);
   if(uniforms.surveyBlend.value===1){uniforms.surveyA.value=uniforms.surveyB.value;previous?.dispose();previous=null;}
  }
  if(time-lastCheck>.25&&!pending&&uniforms.surveyBlend.value===1){
   lastCheck=time;const dist=s=>Math.hypot(s.x-pos.x,s.n+pos.z);
   const nearest=stations.reduce((a,b)=>dist(a)<dist(b)?a:b);
   if(dist(nearest)+4<dist(current))void switchTo(nearest);
  }
  for(const g of clumps){g.visible=g.position.distanceToSquared(pos)<36*36;if(g.visible)g.rotation.y=Math.atan2(camera.position.x-g.position.x,camera.position.z-g.position.z);}
 }};
}
