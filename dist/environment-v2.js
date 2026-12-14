import * as T from './assets/three.js';

// Shared by the visible skyline and its reflection. Intersect a world-fixed shell
// so sideways travel changes mountain bearings and both views agree at the horizon.
const landscapeShader = `
uniform sampler2D landscape;
uniform vec3 landscapeCentre;
uniform float landscapeRadius;
vec3 distantColour(vec3 origin, vec3 direction, float softness) {
 vec3 ray=normalize(direction);
 vec3 delta=origin-landscapeCentre;
 float along=dot(delta,ray);
 float travel=-along+sqrt(max(0.,along*along+landscapeRadius*landscapeRadius-dot(delta,delta)));
 vec3 bearing=normalize(delta+travel*ray);
 vec2 uv=vec2(.5+atan(bearing.x,-bearing.z)/6.2831853,.5+asin(clamp(bearing.y,-1.,1.))/3.14159265);
 vec3 colour=texture2D(landscape,uv,softness).rgb;
 float light=dot(colour,vec3(.2126,.7152,.0722));
 vec3 dusk=mix(vec3(light),colour,.70)*vec3(.48,.57,.69);
 return mix(dusk,vec3(.22,.26,.30),.095*exp(-11.*abs(bearing.y)));
}`;
const surfaceVertex=`varying vec3 worldPoint;
void main(){
 worldPoint=(modelMatrix*vec4(position,1.)).xyz;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;

export async function createEnvironment(scene,field,park) {
 const loader=new T.TextureLoader();
 const [landscape,normal,reed,layout]=await Promise.all([
  ...['lake-horizon-restored.webp','lake-normal.webp','reeds-scan.webp'].map(name=>loader.loadAsync('./assets/'+name)),
  fetch('./assets/distant-landscape.json').then(r=>r.json())
 ]);
 landscape.colorSpace=reed.colorSpace=T.SRGBColorSpace;
 landscape.wrapS=T.RepeatWrapping;
 normal.wrapS=normal.wrapT=T.RepeatWrapping;
 const uniforms={landscape:{value:landscape},landscapeCentre:{value:new T.Vector3(...layout.centre)},landscapeRadius:{value:layout.radius}};
 const sky=new T.Mesh(new T.SphereGeometry(1500,48,32),new T.ShaderMaterial({
  side:T.BackSide,depthWrite:false,uniforms,vertexShader:surfaceVertex,
  fragmentShader:landscapeShader+`varying vec3 worldPoint;
  void main(){
   gl_FragColor=vec4(distantColour(cameraPosition,worldPoint-cameraPosition,0.),1.);
   #include <colorspace_fragment>
  }`}));
 sky.position.copy(uniforms.landscapeCentre.value);sky.renderOrder=-2;scene.add(sky);

 const contour=park.lake.map(point=>new T.Vector2(...point)),geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(park.lake.flatMap(([x,n])=>[x,.063,-n]),3));
 geometry.setIndex(T.ShapeUtils.triangulateShape(contour,[]).flat());
 const waterTime={value:0};
 const mirror=new T.WebGLRenderTarget(512,256,{minFilter:T.LinearFilter,magFilter:T.LinearFilter});
 const mirrorVP=new T.Matrix4(),mirrorCamera=new T.PerspectiveCamera(),forward=new T.Vector3();
 const clip=[new T.Plane(new T.Vector3(0,1,0),-.065)],clearColour=new T.Color();
 const lastVP=new T.Matrix4(),vp=new T.Matrix4(),size=new T.Vector2();
 const water=new T.Mesh(geometry,new T.ShaderMaterial({
  side:T.DoubleSide,uniforms:{...uniforms,ripple:{value:normal},bankReflection:{value:mirror.texture},mirrorVP:{value:mirrorVP},waterTime},vertexShader:surfaceVertex,
  fragmentShader:landscapeShader+`uniform sampler2D ripple,bankReflection;uniform mat4 mirrorVP;uniform float waterTime;varying vec3 worldPoint;
  void main(){
   vec3 ray=normalize(worldPoint-cameraPosition);
   vec2 flow=vec2(.012,-.005)*waterTime;
   vec2 a=texture2D(ripple,worldPoint.xz*vec2(.17,.25)+flow).rg-.5;
   vec2 b=texture2D(ripple,worldPoint.zx*vec2(.47,.23)-flow*.64).gr-.5;
   float range=length(worldPoint-cameraPosition);
   float fine=1.-smoothstep(24.,120.,range);
   vec2 wave=.005*vec2(sin(dot(worldPoint.xz,vec2(.66,.27))+waterTime*.72),
                         sin(dot(worldPoint.xz,vec2(-.23,.54))+waterTime*.56));
   vec2 wind=(a+b*(.2+.23*fine))*(.083+.07*fine)+wave;
   vec3 reflected=distantColour(worldPoint,reflect(ray,normalize(vec3(wind.x,1.,wind.y))),1.9);
   vec4 proj=mirrorVP*vec4(worldPoint,1.);
   vec2 uv=.5+.5*proj.xy/proj.w+wind*vec2(.16,.31);
   vec4 bank=texture2D(bankReflection,clamp(uv,0.,1.));
   vec2 edge=min(uv,1.-uv);
   float inside=smoothstep(0.,.018,min(edge.x,edge.y));
   reflected=reflected*(1.-bank.a*inside)+bank.rgb*inside;
   float fres=.20+.75*pow(1.-abs(ray.y),4.);
   gl_FragColor=vec4(mix(vec3(.030,.058,.059),reflected,fres*.76),1.);
   #include <colorspace_fragment>
  }`}));
 scene.add(water);
 // Fixed, crossed reed clusters keep their silhouette and sell lateral parallax.
 const reedMat=new T.MeshBasicMaterial({map:reed,alphaTest:.48,side:T.DoubleSide,color:0x99a39d});
 const reedGeo=new T.PlaneGeometry(1,1);reedGeo.translate(0,.5,0);
 for(const [i,p] of park.lake.entries()){
  if(i%4 || !(p[0]>245 || p[0]>98 && p[0]<145 && p[1]>60))continue;
  const out=new T.Vector2(p[0]-166,p[1]+16).normalize(),x=p[0]+out.x*.95,n=p[1]+out.y*.95;
  const size=.73+.43*(.5+.5*Math.sin(i*9));
  for(let j=0;j<2;j++){
   const card=new T.Mesh(reedGeo,reedMat);card.position.set(x,field.height(x,n)-.04,-n);
   card.rotation.y=i*2.4+j*Math.PI*.5;card.scale.set(size*1.12,size,1);scene.add(card);
  }
 }
 // Only land, architecture and foliage participate in this reflection pass.
 // The source sky and the bank pass use the same world-space reflection ray.
 return {update(time,renderer,camera){
  waterTime.value=time;
  vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
  renderer.getDrawingBufferSize(size);
  const width=Math.max(1,Math.min(620,Math.round(size.x*.45)));
  const height=Math.max(1,Math.round(width*size.y/size.x));
  if(vp.equals(lastVP)&&mirror.width===width&&mirror.height===height)return;
  lastVP.copy(vp);mirror.setSize(width,height);
  mirrorCamera.position.copy(camera.position);mirrorCamera.position.y=.126-camera.position.y;
  camera.getWorldDirection(forward);forward.y=-forward.y;
  mirrorCamera.lookAt(forward.add(mirrorCamera.position));mirrorCamera.updateMatrixWorld();
  mirrorCamera.projectionMatrix.copy(camera.projectionMatrix);mirrorCamera.layers.set(2);
  mirrorVP.multiplyMatrices(mirrorCamera.projectionMatrix,mirrorCamera.matrixWorldInverse);
  const back=scene.background,planes=renderer.clippingPlanes,target=renderer.getRenderTarget();
  const alpha=renderer.getClearAlpha(),shadows=renderer.shadowMap.autoUpdate;
  renderer.getClearColor(clearColour);
  try{
   scene.background=null;renderer.clippingPlanes=clip;renderer.shadowMap.autoUpdate=false;
   renderer.setClearColor(0,0);renderer.setRenderTarget(mirror);renderer.render(scene,mirrorCamera);
  }finally{
   renderer.setRenderTarget(target);renderer.setClearColor(clearColour,alpha);
   scene.background=back;renderer.clippingPlanes=planes;renderer.shadowMap.autoUpdate=shadows;
  }
 }};
}
