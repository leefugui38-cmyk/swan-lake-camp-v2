// Perspective covariance projection of depth-derived, photo-coloured Gaussian surfels.
const vertex = `
uniform sampler2D attributesTex;
uniform vec2 viewport;
in float splatIndex;
out vec2 kernel;
out vec4 tint;
out vec2 photoUV;
out vec2 photoMix;
uniform vec2 detailSize;
vec4 readAttribute(int address) {
  int width = textureSize(attributesTex, 0).x;
  return texelFetch(attributesTex, ivec2(address % width, address / width), 0);
}
vec3 rotateAxis(vec3 v, vec4 q) {
  return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v);
}
vec2 projectAxis(vec3 axis, vec3 view) {
  float depth = max(-view.z, .09);
  return .5 * viewport * vec2(projectionMatrix[0][0], projectionMatrix[1][1])
    * (axis.xy + view.xy * axis.z / depth) / depth;
}
void main() {
  int address = int(splatIndex + .5) * 4;
  vec4 cp = readAttribute(address);
  tint = readAttribute(address + 1);
  vec4 scaleAndAngle = readAttribute(address + 2);
  vec3 s = scaleAndAngle.xyz;
  vec4 q = normalize(readAttribute(address + 3));
  vec3 view = (modelViewMatrix * vec4(cp.xyz, 1.0)).xyz;
  kernel = position.xy * 2.8;
  vec4 clip = projectionMatrix * vec4(view, 1.0);
  if (-view.z < .12) { gl_Position = vec4(2.,2.,2.,1.); return; }
  mat3 v = mat3(modelViewMatrix);
  vec2 dx = projectAxis(v * rotateAxis(vec3(s.x,0.,0.),q),view);
  vec2 dy = projectAxis(v * rotateAxis(vec3(0.,s.y,0.),q),view);
  vec2 dz = projectAxis(v * rotateAxis(vec3(0.,0.,s.z),q),view);
  float a = dx.x*dx.x + dy.x*dy.x + dz.x*dz.x;
  float b = dx.x*dx.y + dy.x*dy.y + dz.x*dz.y;
  float c = dx.y*dx.y + dy.y*dy.y + dz.y*dz.y;
  float rawDet = max(0.,a*c-b*b);
  a += .22; c += .22;
  float avg = .5*(a+c);
  float delta = length(vec2(.5*(a-c), b));
  float major = avg + delta, minor = max(avg-delta,.13);
  vec2 e = abs(b) > 1e-5 ? normalize(vec2(major-c,b)) : (a>=c?vec2(1.,0.):vec2(0.,1.));
  vec2 offset = e * min(sqrt(major),64.) * kernel.x + vec2(-e.y,e.x) * min(sqrt(minor),64.) * kernel.y;
  clip.xy += offset * (2. / viewport) * clip.w;
  gl_Position = clip;
  float farLimit = tint.w < 1.5 ? 36. : 27.;
  float range = length(view);
  // Each depth observation has a measured front side. Fade single-view patches
  // into the surrounding park geometry before their depth edges become visible.
  float angle = scaleAndAngle.w;
  float facing = dot(normalize(cameraPosition.xz - cp.xz + vec2(.0001)),vec2(cos(angle),-sin(angle)));
  float viewWeight = smoothstep(-.05,.55,facing);
  // A centred eight-pixel crop was resampled along the original photo rays for this surfel.
  // Derive its quadrant from screen displacement, keeping the observed canopy upright.
  int id = address/4, tileColumns = int(detailSize.x)/8;
  vec2 tile = 8.*vec2(id%tileColumns,id/tileColumns);
  vec2 offsetUV = vec2(offset.x,-offset.y) / max(1.,2.8*sqrt(major));
  photoUV = (tile+vec2(4.)+3.5*clamp(offsetUV,vec2(-1.),vec2(1.)))/detailSize;
  photoMix = vec2(smoothstep(.25,.85,facing)*(1.-smoothstep(25.,50.,range)),tint.w<2.5?1.:0.);
  tint.a = cp.w * mix(1.,viewWeight,fract(tint.w)*2.) * smoothstep(.45,1.45,range) * (1. - smoothstep(farLimit*.82,farLimit,range))
           * sqrt(clamp(rawDet/max(.0001,a*c-b*b),0.,1.));
}`;
const fragment = `
in vec2 kernel;
in vec4 tint;
in vec2 photoUV;
in vec2 photoMix;
uniform sampler2D capturedDetail;
out vec4 splatColor;
void main() {
  float weight = tint.a * exp(-0.5 * dot(kernel,kernel));
  vec3 captured = texture(capturedDetail,photoUV).rgb;
  // Let original sky flecks and gaps between leaves show the live background.
  float leaf = smoothstep(-.035,.025,captured.g-captured.b);
  weight *= mix(1.,leaf,photoMix.x*photoMix.y*.82);
  if(weight < .018) discard;
  vec3 color=mix(tint.rgb,captured,.9*photoMix.x);
  splatColor=vec4(mix(vec3(dot(color,vec3(.21,.72,.07))),color,.54)*vec3(.62,.69,.78),weight);
}`;

// A single depth view can put a distant crown in open air. Keep those surfels
// only where an independently placed tree supports their position in 3D.
function canopyIndex(crowns) {
  const cells=new Map(),cell=(x,n)=>Math.floor(x/8)+','+Math.floor(n/8);
  for(const [x,n,y,sx,sn,sy] of crowns){
    const radius=Math.max(sx,sn)*1.6+1.2;
    const bounds={x,n,y,r2:radius*radius,h:sy*1.8+1.2};
    for(let i=Math.floor((x-radius)/8);i<=Math.floor((x+radius)/8);i++)
      for(let j=Math.floor((n-radius)/8);j<=Math.floor((n+radius)/8);j++){
        const k=i+','+j;
        if(!cells.has(k))cells.set(k,[]);
        cells.get(k).push(bounds);
      }
  }
  return (x,n,y)=>cells.get(cell(x,n))?.some(b=>(x-b.x)**2+(n-b.n)**2<=b.r2 && Math.abs(y-b.y)<=b.h);
}

export async function addShoreSplats(THREE, scene, heightAt, crowns) {
  const file = await fetch(new URL('./assets/shore-gaussians.bin',import.meta.url));
  if (!file.ok) throw new Error('Shore Gaussian asset HTTP ' + file.status);
  const bytes = await file.arrayBuffer();
  if (!bytes.byteLength || bytes.byteLength%20) throw new Error('Invalid shore Gaussian records');
  const count = bytes.byteLength/20, raw = new DataView(bytes);
  const width = 512, height = Math.ceil(count*4/width);
  const attributes = new Float32Array(width*height*4);
  const cells = new Map();
  const supportsCanopy=canopyIndex(crowns);
  const classes = {canopy:0, plant:0, rock:0};
  for (let i=0;i<count;i++) {
    const p=i*20, dst=i*16;
    const x=raw.getInt16(p,true)*.01, north=raw.getInt16(p+2,true)*.01;
    const y=raw.getInt16(p+4,true)*.01 + heightAt(x,north), z=-north;
    attributes.set([x,y,z,raw.getUint8(p+9)/255],dst);
    const category=raw.getUint8(p+17);
    if(category===1 && raw.getUint8(p+19)>245 && !supportsCanopy(x,north,y))continue;
    classes[['','canopy','plant','rock'][category]]++;
    for(let k=0;k<3;k++) {
      attributes[dst+4+k]=raw.getUint8(p+6+k)/255;
      attributes[dst+8+k]=raw.getUint8(p+10+k)*.002;
    }
    attributes[dst+7]=category+raw.getUint8(p+19)/512;
    attributes[dst+11]=(raw.getUint8(p+18)/255-.5)*Math.PI*2;
    for(let k=0;k<4;k++) attributes[dst+12+k]=raw.getInt8(p+13+k)/127;
    const cx=Math.floor(x/8), cz=Math.floor(z/8), key=cx+','+cz;
    if(!cells.has(key)) cells.set(key,{x:(cx+.5)*8,z:(cz+.5)*8,low:y,high:y,ids:[]});
    const tile=cells.get(key);
    tile.low=Math.min(tile.low,y); tile.high=Math.max(tile.high,y); tile.ids.push(i);
  }
  const texture = new THREE.DataTexture(attributes,width,height,THREE.RGBAFormat,THREE.FloatType);
  texture.minFilter=texture.magFilter=THREE.NearestFilter; texture.needsUpdate=true;
  const detail=await new THREE.TextureLoader().loadAsync(new URL('./assets/shore-gaussian-detail.webp',import.meta.url).href);
  detail.flipY=false; detail.generateMipmaps=false;
  detail.minFilter=detail.magFilter=THREE.LinearFilter; detail.needsUpdate=true;
  const uniforms={attributesTex:{value:texture},capturedDetail:{value:detail},
    detailSize:{value:new THREE.Vector2(detail.image.width,detail.image.height)}, viewport:{value:new THREE.Vector2(1280,720)}};
  const material=new THREE.ShaderMaterial({glslVersion:THREE.GLSL3,vertexShader:vertex,fragmentShader:fragment,
    uniforms,transparent:true,depthWrite:false,depthTest:true,toneMapped:false,side:THREE.DoubleSide});
  material.forceSinglePass=true;
  const geometry=new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute([-1,-1,0,1,-1,0,-1,1,0,1,1,0],3));
  geometry.setIndex([0,1,2,2,1,3]);
  const budget=Math.min(count,55000);
  const indices=new THREE.InstancedBufferAttribute(new Float32Array(budget),1).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('splatIndex',indices); geometry.instanceCount=0;
  const mesh=new THREE.Mesh(geometry,material); mesh.name='实拍湖岸植被与岩石 · RGBD Gaussian';
  mesh.frustumCulled=false; mesh.renderOrder=2;
  mesh.onBeforeRender=renderer=>renderer.getDrawingBufferSize(uniforms.viewport.value);
  scene.add(mesh);
  const tiles=[...cells.values()], frustum=new THREE.Frustum(), matrix=new THREE.Matrix4();
  const sphere=new THREE.Sphere(), direction=new THREE.Vector3();
  const lastPos=new THREE.Vector3(Infinity,0,0), lastDir=new THREE.Vector3();
  const depths=new Float32Array(count);
  let lastUpdate=-Infinity;
  const stats={count,...classes,visible:0};
  function update(camera) {
    camera.updateMatrixWorld();
    camera.getWorldDirection(direction);
    const now=performance.now(), position=camera.position;
    if(lastPos.distanceToSquared(position)<.01 && lastDir.dot(direction)>.99996 && now-lastUpdate<250) return;
    lastUpdate=now; lastPos.copy(position); lastDir.copy(direction);
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    const visible=[];
    for(const tile of tiles) {
      sphere.center.set(tile.x,(tile.high+tile.low)*.5,tile.z);
      sphere.radius=Math.hypot(6,(tile.high-tile.low)*.5)+1;
      tile.dist=sphere.center.distanceTo(position);
      if(tile.dist-sphere.radius<37 && frustum.intersectsSphere(sphere)) visible.push(tile);
    }
    visible.sort((a,b)=>a.dist-b.dist);
    const active=[];
    for(const tile of visible) {

      for(let j=0;j<tile.ids.length && active.length<budget;j++) {
        const id=tile.ids[j],offset=id*16;
        depths[id]=(attributes[offset]-position.x)*direction.x+
          (attributes[offset+1]-position.y)*direction.y+(attributes[offset+2]-position.z)*direction.z;
        if(depths[id]>.12) active.push(id);
      }
      if(active.length>=budget) break;
    }
    active.sort((a,b)=>depths[b]-depths[a]);
    indices.array.set(active); indices.needsUpdate=true;
    geometry.instanceCount=active.length; stats.visible=active.length;
  }
  function dispose() {
    scene.remove(mesh); texture.dispose(); detail.dispose(); material.dispose(); geometry.dispose();
  }
  return {update,dispose,stats};
}
