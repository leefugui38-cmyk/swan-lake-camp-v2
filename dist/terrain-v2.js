import {meadowAt,reliefAt,plots} from './meadows.js';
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

  function surveyHeight(x,n) {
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

  function height(x,n) {
    const survey=surveyHeight(x,n),d=shoreDistance(x,n);
    // The fitted bunker patch can contain positive elevations inside the lake.
    // Keep the submerged bed below the same contour used for navigation.
    if(d<=0){
      const bed=.063+.25*Math.max(d,-10);
      return T.MathUtils.lerp(bed,Math.min(survey,bed),T.MathUtils.smoothstep(-d,.5,2.0));
    }
    if(d>=4.2){
      const raised=survey+reliefAt(x,n);
      for(const p of plots){
        const edge=Math.max(Math.abs(x-p.x)-p.w/2,Math.abs(n-p.n)-p.d/2);
        if(edge<4)return T.MathUtils.lerp(surveyHeight(p.x,p.n),raised,T.MathUtils.smoothstep(edge,.8,4));
      }
      return raised;
    }
    // Keep the surveyed contour at the water level, then grade the damp bank
    // into the measured terrain. The same height is used by feet and vegetation.
    const bank=.063+d*.19;
    return T.MathUtils.lerp(bank,survey,T.MathUtils.smoothstep(d,1.1,4.2));
  }

  function walkable(x,n) {
    if(meadowAt(x,n) && shoreDistance(x,n)>1.3)return true;
    if (!contains(nav,x,n)) return false;
    const i = Math.round((x-nav.x)/nav.step) + Math.round((n-nav.y)/nav.step)*nav.nx;
    return ((dry[i>>3]>>(i&7))&1)===1;
  }

  function createGround(grass) {
    grass.wrapS = grass.wrapT = T.RepeatWrapping;
    const positions=[], uv=[], colours=[], sdf=[], coastDistance=[], indices=[];
    function point(x,n) {
      const k=positions.length/3;
      positions.push(x,height(x,n),-n);uv.push(x*.25,n*.25);
      const c=.93+.048*Math.sin(x*.39+n*.23)+.046*Math.cos(n*.115-x*.23);
      colours.push(c,c*.997,c*.91);sdf.push(sandDistance(x,n));coastDistance.push(shoreDistance(x,n));
      return k;
    }
    function quad(a,b,c,d){indices.push(a,b,c,a,c,d);}
    function appendGrid(g, isFine) {
      const bank=[];
      for(let j=0;j<g.ny;j++)for(let i=0;i<g.nx;i++){
        const x=g.x+i*g.step,n=g.y+j*g.step;
        const k=point(x,n);
        if(!i||!j||(!isFine&&contains(patch,x-.5*g.step,n-.5*g.step)))continue;
        if(!isFine && Math.abs(shoreDistance(x-g.step*.5,n-g.step*.5))<5.5)bank.push([x-g.step,n-g.step]);
        else quad(k-g.nx-1,k-g.nx,k,k-1);
      }
      // Six half-metre intervals resolve the irregular waterline within a coarse terrain cell.
      const divisions=6,side=divisions+1;
      for(const [x,n] of bank){
        for(let j=0;j<=divisions;j++)for(let i=0;i<=divisions;i++){
          const k=point(x+i*g.step/divisions,n+j*g.step/divisions);
          if(i&&j)quad(k-side-1,k-side,k,k-1);
        }
      }
    }
    appendGrid(base,false);
    appendGrid(patch,true);
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geometry.setAttribute('color',new T.Float32BufferAttribute(colours,3));
    geometry.setAttribute('coastSdf',new T.Float32BufferAttribute(coastDistance,1));
    geometry.setAttribute('sandSdf',new T.Float32BufferAttribute(sdf,1));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const material = new T.MeshStandardMaterial({map:grass,color:0xf1f1d8,vertexColors:true,roughness:1});
    material.onBeforeCompile = shader => {
      shader.uniforms.bunkerSand = {value:sandMap};
      shader.vertexShader = 'attribute float sandSdf,coastSdf; varying float vSandEdge,vBank;\n' + shader.vertexShader
        .replace('#include <begin_vertex>','#include <begin_vertex>\nvSandEdge=sandSdf;vBank=coastSdf;');
      shader.fragmentShader = 'uniform sampler2D bunkerSand; varying float vSandEdge,vBank;\n' + shader.fragmentShader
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
        diffuseColor.rgb = mix(diffuseColor.rgb,mix(fineSand,coarseSand,.26),boundary);
        float edgeNoise=(grain-.46)*.68+.13*sin(vMapUv.y*7.+vMapUv.x);
        float wet=1.-smoothstep(.01,.77,vBank+edgeNoise);
        vec3 silt=mix(vec3(.057,.054,.034),vec3(.19,.171,.120),clamp(grain*1.7,0.,1.));
        diffuseColor.rgb=mix(diffuseColor.rgb,silt,wet*.88);`);
    };
    material.customProgramCacheKey = () => 'shore-photos-sand-v2';
    const mesh = new T.Mesh(geometry,material);
    mesh.name = '环湖地形与实拍沙坑';
    mesh.receiveShadow = true;
    return mesh;
  }
  return {height, shoreDistance, sand:(x,n)=>T.MathUtils.smoothstep(sandDistance(x,n),-.10,.12), walkable, createGround};
}
