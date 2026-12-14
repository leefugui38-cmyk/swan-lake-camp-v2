// Surface-aligned RGB-D Gaussians on the registered ground, asphalt and building surfaces.
// Directly project their measured tangent disks so opacity and local image details follow perspective.
const vertex = `
  attribute vec3 centre, axisU, axisV, photoColour;
  attribute vec2 photoTile;
  attribute float opacity, category;
  uniform vec2 atlasSize;
  uniform float tilePixels;
  varying vec2 surfaceUV, sourceUV;
  varying vec3 sourceColour;
  varying float coverage, surfaceCategory;
  varying vec2 lawnUV;
  void main() {
    vec2 q=position.xy;
    vec3 world=centre+q.x*axisU+q.y*axisV;
    vec3 eye=cameraPosition-centre;
    vec3 normal=normalize(cross(axisU,axisV));
    float cosine=dot(normal,normalize(eye));
    float range=length(eye);
    float farLimit=category>2.5 ? 65. : 47.;
    coverage=opacity*smoothstep(.008,.075,cosine)*(1.-smoothstep(farLimit*.73,farLimit,range));
    // The two western elevations now carry the rectified survey photograph.
    if(category>2.5 && centre.x<25. && centre.z< -16. && centre.z> -67.)coverage*=.045;
    surfaceCategory=category;
    lawnUV=world.xz*vec2(.74,-.74);
    sourceColour=photoColour;
    surfaceUV=q;
    sourceUV=(photoTile*tilePixels+vec2(.5)+(q*.5+.5)*(tilePixels-1.))/atlasSize;
    gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
  }`;

const fragment = `
  uniform sampler2D radiance, turfGrain;
  varying vec2 surfaceUV, sourceUV;
  varying vec3 sourceColour;
  varying float coverage, surfaceCategory;
  varying vec2 lawnUV;
  void main() {
    float r2=dot(surfaceUV,surfaceUV);
    // Keep measured broad grass illumination underneath the native photographic blade texture.
    float opacityScale=surfaceCategory<1.5 ? .34 : (surfaceCategory<2.5 ? .74 : .60);
    float alpha=opacityScale*coverage*exp(-2.8*r2)*(1.-smoothstep(.78,1.,r2));
    if(alpha<.012) discard;
    vec3 local=texture2D(radiance,sourceUV).rgb;
    vec3 colour=mix(sourceColour,local,.88);
    if(surfaceCategory<1.5){
      vec3 turf=texture2D(turfGrain,lawnUV).rgb;
      float luma=dot(turf,vec3(.213,.715,.072));
      colour*=clamp(.72+luma*.79,.73,1.20);
    }
    gl_FragColor=vec4(mix(vec3(dot(colour,vec3(.21,.72,.07))),colour,.54)*vec3(.62,.69,.78),alpha);
  }`;

const url = filename => new URL('./assets/'+filename,import.meta.url);

async function resource(filename, type) {
  const response=await fetch(url(filename));
  if (!response.ok) throw new Error('静态高斯资源载入失败 '+response.status);
  return response[type]();
}

export async function addStaticSplats(THREE,scene,field) {
  const [meta,buffer,texture,grain]=await Promise.all([
    resource('static-splats-v2.json','json'),
    resource('static-splats-v2.bin','arrayBuffer'),
    new THREE.TextureLoader().loadAsync(url('static-detail-v2.webp').href),
    new THREE.TextureLoader().loadAsync(url('grass.webp').href)
  ]);
  if (meta.stride!==22 || buffer.byteLength!==meta.count*meta.stride)
    throw new Error('静态高斯记录长度不符');
  grain.wrapS=grain.wrapT=THREE.RepeatWrapping;
  texture.flipY=false;
  texture.generateMipmaps=false;
  texture.minFilter=texture.magFilter=THREE.LinearFilter;
  texture.needsUpdate=true;
  const material=new THREE.ShaderMaterial({
    vertexShader:vertex,fragmentShader:fragment,
    uniforms:{radiance:{value:texture},turfGrain:{value:grain},atlasSize:{value:new THREE.Vector2(meta.atlas.width,meta.atlas.height)},tilePixels:{value:meta.atlas.tile}},
    transparent:true,depthTest:true,depthWrite:false,toneMapped:false,side:THREE.DoubleSide
  });
  material.forceSinglePass=true;
  const source=new DataView(buffer),tiles=[];
  const root=new THREE.Group();
  root.name='实拍高斯 · 道路、草地和建筑';
  const quad=new THREE.Float32BufferAttribute([-1,-1,0,1,-1,0,-1,1,0,1,1,0],3);
  const eu=new THREE.Vector3(),ev=new THREE.Vector3(),normal=new THREE.Vector3();
  for (const [start,count,cx,cn,ch,radius] of meta.tiles) {
    const centres=new Float32Array(count*3),axesU=new Float32Array(count*3),axesV=new Float32Array(count*3);
    const rgb=new Uint8Array(count*3),uv=new Float32Array(count*2),opacity=new Uint8Array(count),category=new Uint8Array(count);
    for (let j=0;j<count;j++) {
      const id=start+j, k=id*meta.stride, a=j*3;
      const x=source.getUint16(k,true)*.01+meta.origin[0];
      const n=source.getUint16(k+2,true)*.01+meta.origin[1];
      let h=source.getUint16(k+4,true)*.01+meta.origin[2];
      category[j]=source.getUint8(k+20);
      // The independent surface fit can lie a few millimetres below a steep interpolated course triangle.
      if (category[j]===1) h=Math.max(h,field.height(x,n)+.012);
      centres.set([x,h,-n],a);
      normal.set(source.getInt8(k+6),source.getInt8(k+8),-source.getInt8(k+7)).normalize();
      eu.set(source.getInt8(k+9),source.getInt8(k+11),-source.getInt8(k+10)).normalize();
      ev.crossVectors(normal,eu).normalize();
      eu.multiplyScalar(source.getUint16(k+12,true)*.001).toArray(axesU,a);
      ev.multiplyScalar(source.getUint16(k+14,true)*.001).toArray(axesV,a);
      rgb.set([source.getUint8(k+16),source.getUint8(k+17),source.getUint8(k+18)],a);
      opacity[j]=source.getUint8(k+19);
      uv.set([id%meta.atlas.cols,Math.floor(id/meta.atlas.cols)],j*2);
    }
    const geometry=new THREE.InstancedBufferGeometry();
    geometry.setAttribute('position',quad);
    geometry.setIndex([0,1,2,2,1,3]);
    for (const [name,data,size,normalised] of [
      ['centre',centres,3,false],['axisU',axesU,3,false],['axisV',axesV,3,false],
      ['photoColour',rgb,3,true],['photoTile',uv,2,false],['opacity',opacity,1,true],['category',category,1,false]
    ]) geometry.setAttribute(name,new THREE.InstancedBufferAttribute(data,size,normalised));
    geometry.boundingSphere=new THREE.Sphere(new THREE.Vector3(cx,ch,-cn),radius);
    geometry.instanceCount=count;
    const mesh=new THREE.Mesh(geometry,material);
    mesh.name='实拍地表 '+start;
    mesh.renderOrder=1;
    root.add(mesh);
    tiles.push(mesh);
  }
  scene.add(root);
  const matrix=new THREE.Matrix4(),frustum=new THREE.Frustum();
  function update(camera) {
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    for (const mesh of tiles) {
      const sphere=mesh.geometry.boundingSphere;
      const range=Math.max(0,sphere.center.distanceTo(camera.position)-sphere.radius);
      mesh.visible=range<65 && frustum.intersectsSphere(sphere);
      // Individual surfels have already faded to zero at the tile cull radius.
    }
  }
  return {update,stats:meta.stats,object:root};
}
