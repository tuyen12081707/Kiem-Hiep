import * as THREE from 'three';
import { TOUCH } from './device';

/**
 * Vật liệu PBR procedural. Mọi bề mặt được tính bằng noise trong shader, không dùng ảnh.
 * Sương mù kiểu volumetric (theo độ cao + noise + tán xạ nắng) được gắn vào mọi vật liệu qua các uniform dùng chung U.
 */
/** Bảng số ngẫu nhiên lặp 256×256 cho điện thoại: kênh G là kênh R dời đi (37, 239), nên một lần tra được cả hai lát z kề nhau. */
function noiseTexture(): THREE.DataTexture {
  const n = 256, v = new Float32Array(n * n), d = new Uint16Array(n * n * 2);
  let s = 20011;
  for (let i = 0; i < v.length; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; v[i] = (s >>> 8) / 16777216; }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x; d[i * 2] = THREE.DataUtils.toHalfFloat(v[i]); d[i * 2 + 1] = THREE.DataUtils.toHalfFloat(v[((y + 239) % n) * n + ((x + 37) % n)]); }
  const t = new THREE.DataTexture(d, n, n, THREE.RGFormat, THREE.HalfFloatType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
/** Mọi shader dùng NOISE_GLSL đều phải có uniform này (U đã gồm sẵn). */
export const NOISE_UNIFORMS: Record<string, THREE.IUniform> = TOUCH ? { uNoise: { value: noiseTexture() } } : {};
export const U = {
  ...NOISE_UNIFORMS,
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
${TOUCH ? `uniform highp sampler2D uNoise;
// Tra bảng thay cho tám lần băm: GPU điện thoại không gánh nổi vài trăm phép băm mỗi điểm ảnh
float vn3(vec3 p){ vec3 i=mod(floor(p),256.),f=fract(p); f=f*f*(3.-2.*f); vec2 t=textureLod(uNoise,(mod(i.xy+vec2(37.,239.)*i.z,256.)+f.xy+.5)/256.,0.).xy; return mix(t.x,t.y,f.z); }
float vn2(vec2 p){ vec2 i=mod(floor(p),256.),f=fract(p); f=f*f*(3.-2.*f); return textureLod(uNoise,(i+f+.5)/256.,0.).x; }
float fbm3(vec3 p){ return .5*vn3(p)+.25*vn3(p*2.03+vec3(7.1,3.3,5.7))+.125*vn3(p*4.12+vec3(21.5,10.,17.3))+.031; }
float fbm2(vec2 p){ return .5*vn2(p)+.25*vn2(p*2.03+vec2(7.1,3.3))+.125*vn2(p*4.12+vec2(21.5,10.))+.031; }` : `float vn3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x),mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x),f.y),f.z); }
float vn2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h12(i),h12(i+vec2(1,0)),f.x),mix(h12(i+vec2(0,1)),h12(i+vec2(1,1)),f.x),f.y); }
float fbm3(vec3 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vn3(p); p=p*2.03+vec3(7.1,3.3,5.7); a*=.5; } return s; }
float fbm2(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vn2(p); p=p*2.03+vec2(7.1,3.3); a*=.5; } return s; }`}
`;

export const FOG_GLSL = /* glsl */ `
uniform vec3 uFogColor; uniform float uFogDensity; uniform vec4 uFogShape; uniform vec3 uSunDir; uniform vec3 uSunGlow;
vec3 wuxiaFog(vec3 col, vec3 wp){
  vec3 d=wp-cameraPosition; float dist=length(d); vec3 dir=d/max(dist,1e-4);
  float base=1.-exp(-pow(dist*uFogDensity,1.6));
  float hgt=exp(-max(wp.y-uFogShape.x,0.)*uFogShape.y);
  float n=${TOUCH ? '(.62*vn2(wp.xz*.055+vec2(uTime*.035,uTime*.02))+.16)' : 'fbm2(wp.xz*.055+vec2(uTime*.035,uTime*.02))'}*1.7;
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
  // Lỗ chân lông, dầu ở trán và mũi, môi bóng ẩm; vUvR là tọa độ khuôn mặt nhìn thẳng
  skin: `float f=fbm3(vOPos*26.); c*=.955+.09*f; r=clamp(r+.14*(f-.5),.05,1.);
    float pf=smoothstep(.9,.25,length(fwidth(vOPos))*1100.), po=vn3(vOPos*1100.); h=po*.00009*pf; c*=1.-.05*pf*smoothstep(.55,.2,po);
    float fu=(vUvR.x-.5)/.055, fv=1.-vUvR.y; r-=.07*exp(-fu*fu)*smoothstep(.40,.47,fv)+.04*exp(-fu*fu*.12)*smoothstep(.70,.80,fv); r=mix(r,.33,smoothstep(2.5,3.6,c.r/max(c.g,.001))*step(abs(vUvR.x-.5),.12)*step(fv,.44)); r=mix(1.,r,smoothstep(.1,.4,vColor.r)); c*=mix(.25,1.,smoothstep(.1,.4,vColor.r)); float nv0=saturate(dot(normalize(vNormal),normalize(vViewPosition))); c=mix(c*vec3(1.03,.86,.79),c,smoothstep(.0,.62,nv0));`,
  // Tóc: uv.x < 0 là lớp nền da đầu, > 1.5 là thẻ tóc mỏng, còn lại là lọn đặc. Mỗi sợi dài ngắn khác nhau nên ngọn và viền tơi ra
  hair: `float card=step(1.5,vUvR.x), capk=step(vUvR.x,-.5), ln=1.-vUvR.y, k=card>.5?ln:ln/.6;
    float sx=vUvR.x*(card>.5?34.:capk>.5?420.:190.)+(vn2(vec2(floor(vUvR.x)*7.,k*3.))-.5)*card*2., id=floor(sx), fs=abs(fract(sx)-.5)*2., rn=h12(vec2(id,3.7)), aa=fwidth(sx);
    float far=smoothstep(.35,1.1,aa), f=vn2(vec2(sx*1.7,k*2.5)), g=vn2(vec2(sx*.31+4.,k*2.)); c*=mix(.42+.5*rn+.55*f,.95,far)*(.75+.5*g);
    float a=1.; if(card>.5){ float e=1.-abs(fract(vUvR.x)-.5)*2.; a=smoothstep(1.,.35,fs)*step(k,.50+.55*rn)*smoothstep(.0,.08+.22*rn,k)*smoothstep(0.,.35,e+rn*.5-.25); float cl=vn2(vec2(vUvR.x*9.,2.)); a=mix(a,.92*smoothstep(1.,.55,k)*smoothstep(.05,.7,e+rn*.3)*smoothstep(.10*cl,.26+.30*cl,k),far); }
    else if(capk>.5) a=smoothstep(.05,.75,ln+(rn-.5)*.9); else a=mix(step(k,.66+.42*rn)*step(.26*rn*rn,k),smoothstep(1.05,.75,k),far);
    diffuseColor.a=a; if(a<mix(.42,.10,far*max(card,capk))) discard; r=clamp(r+.12*(rn-.5),.2,1.); h=(1.-fs)*.00012*(1.-far);`,
  eye: `vec2 q=vec2(vUvR.x-.5,.5-vUvR.y)*2.; float d=length(q), a=atan(q.y,q.x); d*=1.2; vec3 ir=c*.72*(.5+1.15*smoothstep(.16,.5,d))*(.72+.5*vn2(vec2(a*11.,d*5.)));
    ir=mix(ir,c*.18,smoothstep(.50,.60,d)); ir=mix(vec3(.006),ir,smoothstep(.20,.25,d)); ir+=c*.7*smoothstep(.25,-.55,q.y)*smoothstep(.62,.35,d);
    vec3 sc=vec3(.66,.60,.56)*mix(1.,.60,smoothstep(.6,1.05,d)); c=mix(ir,sc,smoothstep(.585,.64,d)); c*=mix(.30,1.,smoothstep(.50,.02,q.y));
    c+=1.1*smoothstep(.095,.055,length(q-vec2(-.16,.17)))+.10*smoothstep(.16,.02,length(q-vec2(.16,-.20)));`,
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

function vertexPatch(src: string, wind: WindKind, depthOnly: boolean, shrink: boolean): string {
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
    wp_=modelMatrix*wp_; ${windCode} ${shrink ? '{ vec3 ic_=(modelMatrix*instanceMatrix[3]).xyz-cameraPosition; if(dot(ic_.xz,ic_.xz)<3.2&&(ic_.y<0.||dot(ic_,ic_)<3.2)) wp_=vec4(cameraPosition-vec3(0.,1e3,0.),1.); }' : ''}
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
  // discard trong shader làm GPU điện thoại mất khả năng bỏ qua điểm ảnh bị che: cây sát camera thì giấu cả cây từ đỉnh
  const shrink = TOUCH && !!o.nearFade && !depthOnly && (wind === 'culm' || wind === 'leaf');
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, U, own);
    shader.vertexShader = vertexPatch(shader.vertexShader, wind, depthOnly, shrink);
    const discard = `
      ${o.dissolve ? `float dn_=vn3(vOPos*vec3(17.,17.,17.)); if(uDissolve>0.001 && mix(h12(gl_FragCoord.xy),dn_,.5)*.98+.01<uDissolve) discard;` : ''}
      ${o.nearFade && !depthOnly && !shrink ? `float nf_=smoothstep(uNear*.3,uNear,distance(vWPos,cameraPosition)); if(nf_<.995 && h12(gl_FragCoord.xy)>nf_) discard;` : ''}`;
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
          totalEmissiveRadiance+=uRim*pow(nv_,uRimPower)${surface === 'skin' ? '*smoothstep(.1,.4,vColor.r)' : ''}+uFlash;
          ${o.translucent ? 'totalEmissiveRadiance+=diffuseColor.rgb*uSunGlow*uTrans*pow(max(dot(normalize(vWPos-cameraPosition),uSunDir),0.),2.);' : ''}
          ${o.dissolve ? 'totalEmissiveRadiance+=vec3(.2,1.,.75)*smoothstep(.12,.0,dn_-uDissolve)*step(.02,uDissolve)*.8;' : ''}`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          ${surface === 'skin' ? `
          #if NUM_DIR_LIGHTS > 0
            // Ánh sáng ngấm dưới da: ranh giới sáng tối ửng đỏ thay vì chuyển xám
            { float nl=dot(normal,directionalLights[0].direction); reflectedLight.directDiffuse+=diffuseColor.rgb*directionalLights[0].color*vec3(.34,.085,.045)*smoothstep(-.45,.05,nl)*(1.-smoothstep(.05,.65,nl))*.20; }
          #endif` : ''}
          ${surface === 'hair' ? `
          #if NUM_DIR_LIGHTS > 0
            // Vệt sáng chạy ngang theo hướng sợi tóc
            { vec3 px_=dFdx(-vViewPosition), py_=dFdy(-vViewPosition); vec3 T=px_*dFdy(vUvR.x)-py_*dFdx(vUvR.x); float tl=length(T);
              if(tl>1e-9){ T/=tl; float sn=vn2(vec2(vUvR.x*150.,vUvR.y*3.)); vec3 H=normalize(directionalLights[0].direction+normalize(vViewPosition)); float th=dot(normalize(T+normal*(sn*.35-.12)),H);
              reflectedLight.directSpecular+=directionalLights[0].color*vec3(.020,.019,.018)*pow(max(1.-th*th,0.),14.)*(.2+sn*sn*1.6)*smoothstep(-.1,.5,dot(normal,directionalLights[0].direction)); } }
          #endif` : ''}`)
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
