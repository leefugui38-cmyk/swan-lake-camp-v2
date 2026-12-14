// Near-field blades take their colour from the existing photograph of the park turf.
function generator(seed) {
  return () => {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  };
}

function surfaceMask(scene,park,site,radius) {
  const scale=6, size=2*radius*scale;
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=size;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  const lowerX=site.x-radius,lowerN=site.n-radius;
  const tags=new Set(['road','rock','wood','wall','roof','glass']);
  const counts=new Set(park.groups.filter(g=>tags.has(g.tag)).map(g=>g.vertices));
  scene.traverse(obj=>{
    const geo=obj.geometry, p=geo?.getAttribute('position');
    if (!geo?.index || !p || !counts.has(p.count)) return;
    const index=geo.index.array;
    ctx.fillStyle='#fff';
    ctx.strokeStyle='#fff';
    ctx.lineWidth=1.8;
    for(let i=0;i<index.length;i+=3){
      const a=index[i],b=index[i+1],c=index[i+2];
      const x1=(p.getX(a)-lowerX)*scale,y1=(-p.getZ(a)-lowerN)*scale;
      const x2=(p.getX(b)-lowerX)*scale,y2=(-p.getZ(b)-lowerN)*scale;
      const x3=(p.getX(c)-lowerX)*scale,y3=(-p.getZ(c)-lowerN)*scale;
      if(Math.max(x1,x2,x3)<-2 || Math.min(x1,x2,x3)>size+2 ||
         Math.max(y1,y2,y3)<-2 || Math.min(y1,y2,y3)>size+2) continue;
      ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.lineTo(x3,y3);
      ctx.closePath();ctx.fill();ctx.stroke();
    }
  });
  const pixels=ctx.getImageData(0,0,size,size).data;
  return (x,n)=>pixels[(Math.floor((n-lowerN)*scale)*size+Math.floor((x-lowerX)*scale))*4+3]>8;
}

function bladeCluster(T) {
  const rnd=generator(6241),vertices=[],colours=[],indices=[];
  const rows=[[0,1],[.61,.72],[1,0]];
  for(let i=0;i<11;i++){
    const heading=rnd()*Math.PI*2,cs=Math.cos(heading),sn=Math.sin(heading);
    const r=.064*Math.sqrt(rnd()),rootX=r*cs,rootZ=r*sn;
    const height=.038+.058*rnd(),width=.0025+.0042*rnd(),bend=.012+.028*rnd(),hue=rnd();
    let previous=0;
    for(const [t,profile] of rows){
      const cx=rootX+cs*bend*t*t,cz=rootZ+sn*bend*t*t;
      const halfWidth=width*profile,lit=.47+.50*t+.12*hue;
      const j=vertices.length/3;
      vertices.push(cx-sn*halfWidth,height*t,cz+cs*halfWidth,
                    cx+sn*halfWidth,height*t,cz-cs*halfWidth);
      colours.push(lit*.92,lit,lit*.77,lit*.83,lit*.93,lit*.72);
      if(t>0) indices.push(previous,previous+1,j);
      if(t>0&&t<1)indices.push(previous+1,j+1,j);
      previous=j;
    }
  }
  const geometry=new T.InstancedBufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colours,3));
  geometry.setIndex(indices);
  return geometry;
}

export function addCampGroundcover(T,scene,field,sites,park) {
  let turf=null;
  scene.traverse(o=>{if(o.name==='环湖地形与实拍沙坑') turf=o.material.map;});
  const viewer={value:new T.Vector2()},clock={value:0};
  const uniforms={viewerXZ:viewer,grassTime:clock};
  if(turf)uniforms.turfPhoto={value:turf};
  const material=new T.ShaderMaterial({
    uniforms,side:T.DoubleSide,vertexColors:true,
    vertexShader:`
      attribute vec3 rootPoint;
      attribute vec4 tuft;
      uniform vec2 viewerXZ;
      uniform float grassTime;
      varying vec3 tint;
      varying vec2 turfUV;
      void main(){
        vec2 q=vec2(tuft.x*position.x-tuft.y*position.z,tuft.y*position.x+tuft.x*position.z);
        float distanceToViewer=length(viewerXZ-rootPoint.xz);
        float visible=1.-smoothstep(9.,17.,distanceToViewer);
        float h=position.y*tuft.z*visible;
        float wave=sin(dot(rootPoint.xz,vec2(.47,.22))+grassTime*1.55)
                 +.33*sin(dot(rootPoint.xz,vec2(.74,-.58))+grassTime*2.43);
        q+=vec2(.77,.29)*(.78*wave+1.)*h*h*1.27;
        vec3 p=rootPoint+vec3(q.x*tuft.w,h-.003,q.y*tuft.w);
        tint=color*(.98+.08*tuft.x);
        turfUV=p.xz*vec2(.25,-.25);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying vec3 tint;
      varying vec2 turfUV;
      ${turf?'uniform sampler2D turfPhoto;':''}
      void main(){
        vec3 turf=${turf?'texture2D(turfPhoto,turfUV).rgb':'vec3(.074,.133,.012)'};
        gl_FragColor=vec4(mix(vec3(dot(turf,vec3(.21,.72,.07))),turf,.59)*tint*vec3(.54,.53,.60)+vec3(.002,.003,.002),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const radius=23, spacing=.34, prototype=bladeCluster(T),meshes=[];
  const anchors=[[6,-4,2.32],[-.6,-5.6,2.32],[3.1,-3.9,1.2],[3.55,-4.8,.65]];
  for(let id=0;id<sites.length;id++){
    const site=sites[id], blocked=surfaceMask(scene,park,site,radius);
    const rnd=generator(742927+id*43),cells=new Map();
    for(let i=-radius;i<radius;i+=spacing)for(let j=-radius;j<radius;j+=spacing){
      const a=i+rnd()*spacing,b=j+rnd()*spacing,dist=Math.hypot(a,b);
      if(dist>radius-.5 || anchors.some(([u,v,r])=>Math.hypot(a-u,b-v)<r))continue;
      const x=site.x+a,n=site.n+b;
      if(!field.walkable(x,n)||field.sand(x,n)>.005||blocked(x,n))continue;
      const shore=field.shoreDistance(x,n);
      if(shore<.80)continue;
      const variation=.5+.28*Math.sin(x*.51+n*.24)+.22*Math.sin(n*.86-x*.32);
      if(rnd()>(.52+.40*variation)*Math.min(1,(radius-dist)/3))continue;
      const fringe=Math.max(0,1-Math.abs(shore-2)/2);
      const h=(.59+.35*variation+.37*rnd())*(1+.66*fringe);
      const angle=rnd()*Math.PI*2;
      const ix=Math.floor(x/7),iy=Math.floor(n/7),key=ix+','+iy;
      if(!cells.has(key))cells.set(key,{roots:[],attributes:[],cx:ix*7+3.5,cn:iy*7+3.5});
      const {roots,attributes}=cells.get(key);
      roots.push(x,field.height(x,n),-n);
      attributes.push(Math.cos(angle),Math.sin(angle),h,.81+.50*rnd());
    }
    for(const {roots,attributes,cx,cn} of cells.values()){
      const geometry=new T.InstancedBufferGeometry();
      geometry.setIndex(prototype.index);
      geometry.setAttribute('position',prototype.getAttribute('position'));
      geometry.setAttribute('color',prototype.getAttribute('color'));
      geometry.setAttribute('rootPoint',new T.InstancedBufferAttribute(new Float32Array(roots),3));
      geometry.setAttribute('tuft',new T.InstancedBufferAttribute(new Float32Array(attributes),4));
      geometry.instanceCount=roots.length/3;
      geometry.boundingSphere=new T.Sphere(new T.Vector3(cx,field.height(cx,cn),-cn),5.4);
      const mesh=new T.Mesh(geometry,material);
      mesh.name=site.name+' · 短草';mesh.visible=false;scene.add(mesh);meshes.push(mesh);
    }
  }
  return {update(position,time){
    const z=position.z??-position.n;
    viewer.value.set(position.x,z);clock.value=time;
    for(const mesh of meshes){
      const c=mesh.geometry.boundingSphere.center;
      mesh.visible=Math.hypot(position.x-c.x,z-c.z)<24;
    }
  }};
}
