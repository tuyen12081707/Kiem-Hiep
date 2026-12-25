import * as THREE from 'three';

/**
 * Vật liệu PBR procedural. Mọi bề mặt được tính bằng noise trong shader, không dùng ảnh.
 * Sương mù kiểu volumetric (theo độ cao + noise + tán xạ nắng) được gắn vào mọi vật liệu qua các uniform dùng chung U.
 */
export const U = {
  uTime: { value: 0 },
  uWind: { value: 1 },
  uFogColor: { value: new THREE.Color(0x9fb4a8) },
  uFogDensity: { value: 0.012 },
  /** x: cao độ đáy sương, y: tốc độ loãng theo độ cao, z: độ dày lớp thấp, w: độ cuộn. */
  uFogShape: { value: new THREE.Vector4(0, 0.35, 1, 0.8) },
  uSunDir: { value: new THREE.Vector3(0.4, 0.7, 0.2).normalize() },
  uSunGlow: { value: new THREE.Color(0xffd9a0) },
  /** Nhân vật gần camera hơn khoảng này (m) thì mờ dần để không che tầm nhìn. */
  uNear: { value: 2.6 },
};

export const NOISE_GLSL = /* glsl */ `
float h13(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float h12(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x),mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x),f.y),f.z); }
float vn2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h12(i),h12(i+vec2(1,0)),f.x),mix(h12(i+vec2(0,1)),h12(i+vec2(1,1)),f.x),f.y); }
float fbm3(vec3 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vn3(p); p=p*2.03+vec3(7.1,3.3,5.7); a*=.5; } return s; }
float fbm2(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vn2(p); p=p*2.03+vec2(7.1,3.3); a*=.5; } return s; }
`;

export const FOG_GLSL = /* glsl */ `
uniform vec3 uFogColor; uniform float uFogDensity; uniform vec4 uFogShape; uniform vec3 uSunDir; uniform vec3 uSunGlow;
vec3 wuxiaFog(vec3 col, vec3 wp){
  vec3 d=wp-cameraPosition; float dist=length(d); vec3 dir=d/max(dist,1e-4);
  float base=1.-exp(-pow(dist*uFogDensity,1.6));
  float hgt=exp(-max(wp.y-uFogShape.x,0.)*uFogShape.y);
  float n=fbm2(wp.xz*.055+vec2(uTime*.035,uTime*.02))*1.7;
  float low=(1.-exp(-dist*.028*uFogShape.z*hgt))*mix(1.,n,uFogShape.w);
  float f=clamp(base+low*(1.-base),0.,1.);
  float sun=pow(max(dot(dir,uSunDir),0.),7.);
  return mix(col,uFogColor+uSunGlow*sun*.75,f);
}
`;

const WIND_GLSL = /* glsl */ `
uniform float uWind;
vec2 windBend(vec2 base,float h,float ph){
  float gust=.55+.45*sin(uTime*.37+base.x*.05+base.y*.04);
  float s=sin(uTime*1.05+base.x*.13+base.y*.17+ph)*.55+sin(uTime*2.3+ph*3.+base.y*.3)*.16+.35*gust;
  return vec2(.86,.5)*s*gust*uWind*h*h*.0062;
}
`;

export type SurfaceKind = 'plain' | 'forest' | 'rock' | 'paving' | 'wood' | 'roof' | 'bamboo' | 'cloth' | 'cliff' | 'metal' | 'skin' | 'hair' | 'eye';
export type WindKind = 'none' | 'culm' | 'leaf' | 'grass';

/** Mỗi loại bề mặt sửa albedo (c), roughness (r) và độ cao bump (h). */
const SURFACES: Record<SurfaceKind, string> = {
  plain: '',
  cloth: `float w=sin(vOPos.x*190.)*sin(vOPos.y*190.+vOPos.z*120.)*smoothstep(.8,.2,length(fwidth(vOPos))*190.); float f=fbm3(vOPos*vec3(9.,3.,9.));
    c*=.82+.36*f; h=f*.006; r=clamp(r+.1*f,0.,1.);`,
  // Da: hồng ấm ở rìa để giả tán xạ dưới da
  skin: `float f=fbm3(vOPos*26.); c*=.965+.07*f; r=clamp(r+.10*(f-.5),.05,1.); float nv0=saturate(dot(normalize(vNormal),normalize(vViewPosition))); c=mix(c*vec3(1.08,.82,.74),c,smoothstep(.0,.62,nv0));`,
  hair: `float f=vn2(vec2(vUvR.x*170.,vUvR.y*5.)), g=vn2(vec2(vUvR.x*60.+4.,vUvR.y*3.)); c*=.55+.55*f+.45*g; r=clamp(r-.12*f+.1*g,.2,1.); h=(f+g)*.0005;`,
  eye: `vec2 q=vec2(vUvR.x-.5,.5-vUvR.y)*2.; float d=length(q), a=atan(q.y,q.x); vec3 ir=c*(.5+1.15*smoothstep(.16,.5,d))*(.72+.5*vn2(vec2(a*11.,d*5.)));
    ir=mix(ir,c*.18,smoothstep(.50,.60,d)); ir=mix(vec3(.006),ir,smoothstep(.20,.25,d)); ir+=c*1.6*smoothstep(.25,-.55,q.y)*smoothstep(.62,.35,d);
    vec3 sc=vec3(.80,.77,.74)*mix(1.,.72,smoothstep(.6,1.05,d)); c=mix(ir,sc,smoothstep(.585,.64,d)); c*=mix(.42,1.,smoothstep(.62,.1,q.y));
    c+=1.5*smoothstep(.15,.10,length(q-vec2(-.20,.24)))+.55*smoothstep(.08,.04,length(q-vec2(.22,-.20)));`,
  metal: `float f=vn3(vOPos*vec3(60.,8.,60.)); c*=.9+.2*f; r=clamp(r+.18*(f-.4),.05,1.); h=f*.0008;`,
  forest: `float f=fbm2(vWPos.xz*.7), g=fbm2(vWPos.xz*3.7+9.), k=vn2(vWPos.xz*21.);
    float path=clamp(vColor.r,0.,1.); path=smoothstep(.25,.75,path+(f-.45)*.7);
    vec3 moss=mix(vec3(.035,.062,.022),vec3(.10,.135,.042),g); vec3 litter=mix(vec3(.13,.095,.045),vec3(.24,.19,.09),k);
    moss=mix(moss,litter,smoothstep(.5,.68,fbm2(vWPos.xz*1.9+31.)));
    vec3 dirt=mix(vec3(.12,.088,.058),vec3(.25,.195,.135),f*.7+g*.4);
    float peb=smoothstep(.72,.86,vn2(vWPos.xz*6.3)); dirt=mix(dirt,vec3(.27,.26,.23),peb*.7);
    c=mix(moss,dirt,path); r=mix(.97,.86,path*peb); h=g*.09+k*.02+peb*path*.05;`,
  rock: `float f=fbm3(vWPos*1.3), g=fbm3(vWPos*5.1+4.); c*=.55+.95*f; c*=.8+.4*g;
    float m=smoothstep(.35,.8,vWNormal.y+(f-.5)*1.3); c=mix(c,vec3(.055,.095,.03)*(0.6+g),m*uMoss); r=.93; h=f*.16+g*.06;`,
  cliff: `float st=fbm3(vec3(vWPos.x*.25,vWPos.y*1.5,vWPos.z*.25)), f=fbm3(vWPos*.8), g=fbm3(vWPos*4.);
    c*=.45+.9*st; c*=.75+.55*g; float m=smoothstep(.62,.95,vWNormal.y+(f-.5)*.6);
    c=mix(c,vec3(.10,.115,.06)*(.6+g),m*uMoss); r=.95; h=st*.35+g*.07;`,
  paving: `vec2 q=vWPos.xz/uTile; q.x+=floor(q.y)*.5; vec2 id=floor(q), e=abs(fract(q)-.5);
    float rnd=h12(id), f=fbm2(vWPos.xz*1.4), g=fbm2(vWPos.xz*7.);
    float gap=smoothstep(.485-.012*g,.455-.02*g,max(e.x,e.y));
    float crack=smoothstep(.03,.0,abs(fbm2(vWPos.xz*1.1+rnd*9.)-.5))*step(.55,rnd);
    c*=(.72+.5*rnd*.6+.35*g)*(.75+.45*f); c=mix(vec3(.045,.05,.028),c,gap); c*=1.-crack*.55;
    float m=smoothstep(.5,.72,f+(1.-gap)*.16); c=mix(c,vec3(.06,.10,.032)*(.55+g),m*uMoss);
    r=mix(.72,.95,m)+.1*g; h=gap*.045+g*.022+rnd*.02-crack*.03;`,
  wood: `float f=fbm3(vec3(vOPos.x*9.,vOPos.y*.9,vOPos.z*9.)), g=vn3(vec3(vOPos.x*46.,vOPos.y*2.,vOPos.z*46.));
    c*=.55+.75*f; c*=.8+.35*g; r=.7+.25*f; h=g*.012+f*.02;`,
  roof: `float s=abs(fract(vUvR.x)-.5)*2., b=fract(vUvR.y); float f=fbm3(vWPos*1.6);
    c*=(.45+.75*s)*(.7+.4*b)*(.65+.7*f); c=mix(c,vec3(.06,.09,.035),smoothstep(.55,.75,f)*uMoss);
    r=.78; h=sqrt(max(1.-(1.-s)*(1.-s),0.))*.09+b*.03;`,
  bamboo: `float f=fbm3(vec3(vWPos.x*4.,vWPos.y*.7,vWPos.z*4.)), g=vn3(vWPos*vec3(30.,1.5,30.)); c*=.62+.7*f; c*=.88+.24*g;
    c=mix(c,vec3(.42,.36,.16),smoothstep(.6,.82,f)*.5); r=.42+.3*f; h=g*.004;`,
};

export interface PatchOptions {
  surface?: SurfaceKind;
  wind?: WindKind;
  /** Lượng rêu 0..1 cho đá, gạch, mái. */
  moss?: number;
  tile?: number;
  rim?: THREE.ColorRepresentation;
  rimPower?: number;
  /** Cho phép tan biến / tàng hình bằng dither. */
  dissolve?: { value: number };
  flash?: { value: THREE.Color };
  /** Làm mờ khi sát camera để không che tầm nhìn. */
  nearFade?: boolean;
  fog?: boolean;
  translucent?: number;
}

function vertexPatch(src: string, wind: WindKind, depthOnly: boolean): string {
  const windCode =
    wind === 'none' ? '' :
    wind === 'leaf' ? 'float wh=wp_.y-aBase.y; wp_.xz+=windBend(aBase.xz,wh,aBase.w); wp_.xyz+=.05*uWind*sin(uTime*3.1+aBase.w*7.+wp_.x*2.+vec3(0.,1.7,3.1)+wh)*uv.y;' :
    `vec3 wb_=(modelMatrix*instanceMatrix[3]).xyz; float wh=wp_.y-wb_.y; ${wind === 'grass'
      ? 'wp_.xz+=vec2(.8,.45)*uWind*(sin(uTime*1.7+wb_.x*.5+wb_.z*.4)*.5+.35+.25*sin(uTime*4.1+wb_.x*2.))*wh*wh*.55;'
      : 'wp_.xz+=windBend(wb_.xz,wh,fract(wb_.x*3.17+wb_.z*1.71)*6.28);'}`;
  let out = src.replace('#include <common>', `#include <common>
    uniform float uTime; varying vec3 vWPos; varying vec3 vOPos; ${depthOnly ? '' : 'varying vec3 vWNormal; varying vec2 vUvR;'}
    ${wind === 'leaf' ? 'attribute vec4 aBase;' : ''} ${wind === 'none' ? '' : WIND_GLSL}`)
    .replace('#include <project_vertex>', `
    vec4 wp_=vec4(transformed,1.);
    #ifdef USE_INSTANCING
      wp_=instanceMatrix*wp_;
    #endif
    wp_=modelMatrix*wp_; ${windCode}
    vWPos=wp_.xyz; vOPos=position;
    vec4 mvPosition=viewMatrix*wp_; gl_Position=projectionMatrix*mvPosition;`)
    .replace('#include <worldpos_vertex>', `vec4 worldPosition=wp_; vUvR=uv;
    vWNormal=normalize((vec4(transformedNormal,0.)*viewMatrix).xyz);`);
  if (depthOnly) out = out.replace('vUvR=uv;', '');
  return out;
}

function applyPatch(mat: THREE.Material, o: PatchOptions, depthOnly: boolean): void {
  const surface = o.surface ?? 'plain';
  const wind = o.wind ?? 'none';
  const fog = o.fog ?? true;
  const own = {
    uMoss: { value: o.moss ?? 0 },
    uTile: { value: o.tile ?? 1.2 },
    uRim: { value: new THREE.Color(o.rim ?? 0x000000) },
    uRimPower: { value: o.rimPower ?? 3 },
    uTrans: { value: o.translucent ?? 0 },
    uDissolve: o.dissolve ?? { value: 0 },
    uFlash: o.flash ?? { value: new THREE.Color(0, 0, 0) },
  };
  mat.userData.own = own;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, U, own);
    shader.vertexShader = vertexPatch(shader.vertexShader, wind, depthOnly);
    const discard = `
      ${o.dissolve ? `float dn_=vn3(vOPos*vec3(17.,17.,17.)); if(uDissolve>0.001 && mix(h12(gl_FragCoord.xy),dn_,.5)*.98+.01<uDissolve) discard;` : ''}
      ${o.nearFade && !depthOnly ? `float nf_=smoothstep(uNear*.3,uNear,distance(vWPos,cameraPosition)); if(nf_<.995 && h12(gl_FragCoord.xy)>nf_) discard;` : ''}`;
    let f = shader.fragmentShader.replace('#include <common>', `#include <common>
      uniform float uTime; varying vec3 vWPos; varying vec3 vOPos; uniform float uDissolve,uNear;
      ${depthOnly ? '' : 'varying vec3 vWNormal; varying vec2 vUvR; uniform float uMoss,uTile,uRimPower,uTrans; uniform vec3 uRim,uFlash;'}
      ${NOISE_GLSL} ${depthOnly ? '' : FOG_GLSL}`);
    if (depthOnly) {
      f = f.replace('#include <map_fragment>', discard + '\n#include <map_fragment>');
    } else {
      f = f.replace('#include <map_fragment>', discard + '\n#include <map_fragment>')
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          float bumpH_=0.; { vec3 c=diffuseColor.rgb; float r=roughnessFactor, h=0.; ${SURFACES[surface]} diffuseColor.rgb=c; roughnessFactor=r; bumpH_=h; }`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          ${surface === 'plain' ? '' : `{ vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition); vec3 R1=cross(sy,normal), R2=cross(normal,sx); float det=dot(sx,R1);
            float fadeB=1./(1.+dot(vViewPosition,vViewPosition)*.0016);
            vec3 gr=sign(det)*(dFdx(bumpH_)*R1+dFdy(bumpH_)*R2)*fadeB; vec3 nn=abs(det)*normal-gr; float ln=length(nn); if(ln>1e-12) normal=nn/ln; }`}
          float nv_=1.-saturate(dot(normal,normalize(vViewPosition)));
          totalEmissiveRadiance+=uRim*pow(nv_,uRimPower)+uFlash;
          ${o.translucent ? 'totalEmissiveRadiance+=diffuseColor.rgb*uSunGlow*uTrans*pow(max(dot(normalize(vWPos-cameraPosition),uSunDir),0.),2.);' : ''}
          ${o.dissolve ? 'totalEmissiveRadiance+=vec3(.2,1.,.75)*smoothstep(.12,.0,dn_-uDissolve)*step(.02,uDissolve)*.8;' : ''}`)
        .replace('#include <opaque_fragment>', `${fog ? 'outgoingLight=wuxiaFog(outgoingLight,vWPos);' : ''}\n#include <opaque_fragment>`);
    }
    shader.fragmentShader = f;
  };
  const key = [surface, wind, depthOnly, fog, !!o.dissolve, !!o.nearFade, !!o.translucent].join('|');
  mat.customProgramCacheKey = () => key;
}

export function pbr(params: THREE.MeshStandardMaterialParameters, o: PatchOptions = {}): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial(params);
  applyPatch(m, o, false);
  return m;
}
/** Vật liệu depth tương ứng, để bóng đổ lay theo gió và tan biến đúng như hình. */
export function depthFor(o: PatchOptions): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  applyPatch(m, o, true);
  return m;
}

export const FX_VERTEX = /* glsl */ `
varying vec2 vUv; varying vec3 vWPos; varying vec3 vN;
#ifdef USE_SKINNING
#include <skinning_pars_vertex>
#endif
void main(){ vUv=uv; vec4 w=vec4(position,1.); vec3 nn=normal;
  #ifdef USE_SKINNING
    mat4 bm=skinWeight.x*getBoneMatrix(skinIndex.x)+skinWeight.y*getBoneMatrix(skinIndex.y)+skinWeight.z*getBoneMatrix(skinIndex.z)+skinWeight.w*getBoneMatrix(skinIndex.w);
    w=bindMatrixInverse*bm*bindMatrix*w; nn=mat3(bindMatrixInverse)*mat3(bm)*nn;
  #endif
  #ifdef USE_INSTANCING
    w=instanceMatrix*w;
  #endif
  w=modelMatrix*w; vWPos=w.xyz; vN=normalize(mat3(modelMatrix)*nn); gl_Position=projectionMatrix*viewMatrix*w; }`;

export function fxMaterial(fragment: string, uniforms: Record<string, THREE.IUniform> = {}, opts: THREE.ShaderMaterialParameters = {}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, ...uniforms },
    vertexShader: FX_VERTEX,
    fragmentShader: `uniform float uTime; varying vec2 vUv; varying vec3 vWPos; varying vec3 vN; ${NOISE_GLSL} ${FOG_GLSL} ${fragment}`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, ...opts,
  });
}

/** Giải phóng geometry và material của cả một nhánh cảnh. */
export function disposeTree(root: THREE.Object3D): void {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
    const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
    for (const x of mats) x.dispose();
    m.customDepthMaterial?.dispose();
    if (o instanceof THREE.InstancedMesh) o.dispose();
  });
  root.removeFromParent();
}
