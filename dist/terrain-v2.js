import * as T from './assets/three.js';

const asset = name => new URL('./assets/' + name, import.meta.url);

async function fetchAsset(name, type) {
  const response = await fetch(asset(name));
  if (!response.ok) throw new Error('无法载入地形资源 ' + name);
  return response[type]();
}

function contains(g, x, n) {
  return x >= g.x && n >= g.y && x <= g.x+(g.nx-1)*g.step && n <= g.y+(g.ny-1)*g.step;
}

function interpolate(data, g, x, n) {
  const u = T.MathUtils.clamp((x-g.x)/g.step, 0, g.nx-1);
  const v = T.MathUtils.clamp((n-g.y)/g.step, 0, g.ny-1);
  const i = Math.min(Math.floor(u), g.nx-2), j = Math.min(Math.floor(v), g.ny-2);
  const a = u-i, b = v-j, k = i+j*g.nx;
  return (1-b)*((1-a)*data[k]+a*data[k+1]) + b*((1-a)*data[k+g.nx]+a*data[k+g.nx+1]);
}

export async function loadTerrainV2(park, hbuf) {
  const [layout, navBuffer, patchBuffer, reliefBuffer, sandMap] = await Promise.all([
    fetchAsset('terrain-v2.json','json'),fetchAsset('shore-v2.bin','arrayBuffer'),
    fetchAsset('bunkers-v2.bin','arrayBuffer'),fetchAsset('relief-v2.bin','arrayBuffer'),
    new T.TextureLoader().loadAsync(asset('bunker-sand-v2.webp').href)
  ]);
  const {nav, patch} = layout, base = park.terrain;
  if (reliefBuffer.byteLength !== hbuf.byteLength) throw new Error('环湖地形尺寸与底图不符');
  const relief = new Int16Array(reliefBuffer);
  const navCount = nav.nx*nav.ny, patchCount = patch.nx*patch.ny;
  const coast = new Int16Array(navBuffer,0,navCount), dry = new Uint8Array(navBuffer,2*navCount);
  const elevations = new Int16Array(patchBuffer,0,patchCount), sandSdf = new Int16Array(patchBuffer,2*patchCount);
  sandMap.wrapS = sandMap.wrapT = T.RepeatWrapping;
  sandMap.colorSpace = T.SRGBColorSpace;
  sandMap.anisotropy = 4;

  function height(x,n) {
    if (contains(patch,x,n)) {
      const edge = Math.min(x-patch.x,n-patch.y,patch.x+(patch.nx-1)*patch.step-x,patch.y+(patch.ny-1)*patch.step-n);
      // Use the exact coarse interpolation on the shared boundary to avoid sub-centimetre cracks.
      if (edge > .0001) return interpolate(elevations,patch,x,n)*.01;
    }
    return interpolate(relief,base,x,n)*.01;
  }

  function sandDistance(x,n) {
    return contains(patch,x,n) ? interpolate(sandSdf,patch,x,n)*.01 : -5;
  }

  function shoreDistance(x,n) {
    // Outside the finite navigation grid every point is beyond the lake boundary.
    if (!contains(nav,x,n)) {
      const xx = T.MathUtils.clamp(x,nav.x,nav.x+(nav.nx-1)*nav.step);
      const nn = T.MathUtils.clamp(n,nav.y,nav.y+(nav.ny-1)*nav.step);
      return interpolate(coast,nav,xx,nn)*.1 + Math.hypot(x-xx,n-nn);
    }
    return interpolate(coast,nav,x,n)*.1;
  }

  function walkable(x,n) {
    if (!contains(nav,x,n)) return false;
    const i = Math.round((x-nav.x)/nav.step) + Math.round((n-nav.y)/nav.step)*nav.nx;
    return ((dry[i>>3]>>(i&7))&1)===1;
  }

  function createGround(grass) {
    grass.wrapS = grass.wrapT = T.RepeatWrapping;
    const positions=[], uv=[], colours=[], sdf=[], indices=[];
    function appendGrid(g, isFine) {
      const first = positions.length/3;
      for (let j=0; j<g.ny; j++) for (let i=0; i<g.nx; i++) {
        const x=g.x+i*g.step, n=g.y+j*g.step;
        positions.push(x,height(x,n),-n);
        uv.push(x*.25,n*.25);
        const c=.93+.048*Math.sin(x*.39+n*.23)+.046*Math.cos(n*.115-x*.23);
        colours.push(c,c*.997,c*.91);
        sdf.push(sandDistance(x,n));
        if (!i || !j || (!isFine && contains(patch,x-.5*g.step,n-.5*g.step))) continue;
        const k=first+i+j*g.nx;
        indices.push(k-g.nx-1,k-g.nx,k,k-g.nx-1,k,k-1);
      }
    }
    appendGrid(base,false);
    appendGrid(patch,true);
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geometry.setAttribute('color',new T.Float32BufferAttribute(colours,3));
    geometry.setAttribute('sandSdf',new T.Float32BufferAttribute(sdf,1));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const material = new T.MeshStandardMaterial({map:grass,color:0xf1f1d8,vertexColors:true,roughness:1});
    material.onBeforeCompile = shader => {
      shader.uniforms.bunkerSand = {value:sandMap};
      shader.vertexShader = 'attribute float sandSdf; varying float vSandEdge;\n' + shader.vertexShader
        .replace('#include <begin_vertex>','#include <begin_vertex>\nvSandEdge=sandSdf;');
      shader.fragmentShader = 'uniform sampler2D bunkerSand; varying float vSandEdge;\n' + shader.fragmentShader
        .replace('#include <map_fragment>', `#include <map_fragment>
        vec2 lawnUv = mat2(.8,.6,-.6,.8)*vMapUv*.86+vec2(.37,.13);
        float lawnMix = .47 + .19*sin(vMapUv.x*.93+sin(vMapUv.y*.63))*cos(vMapUv.y*.72);
        vec3 lawn = mix(sampledDiffuseColor.rgb,texture2D(map,lawnUv).rgb,lawnMix);
        float nearDetail = 1.-smoothstep(12.,52.,vViewPosition.z);
        lawn = mix(lawn,texture2D(map,vMapUv*2.17+.41).rgb,.25-.14*nearDetail);
        diffuseColor.rgb = diffuse*lawn;
        vec2 sandUv = vMapUv * 3.4;
        vec3 fineSand = texture2D(bunkerSand,sandUv).rgb;
        vec3 coarseSand = texture2D(bunkerSand,mat2(.8,.6,-.6,.8)*sandUv*.37).rgb;
        float grain = dot(fineSand,vec3(.2126,.7152,.0722));
        float boundary = smoothstep(-.10,.12,vSandEdge+(grain-.52)*.28);
        diffuseColor.rgb = mix(diffuseColor.rgb,mix(fineSand,coarseSand,.26),boundary);`);
    };
    material.customProgramCacheKey = () => 'shore-photos-sand-v2';
    const mesh = new T.Mesh(geometry,material);
    mesh.name = '环湖地形与实拍沙坑';
    mesh.receiveShadow = true;
    return mesh;
  }
  return {height, shoreDistance, sand:(x,n)=>T.MathUtils.smoothstep(sandDistance(x,n),-.10,.12), walkable, createGround};
}
