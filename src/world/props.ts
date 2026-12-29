import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { fbm2, makeRng, noise2, TAU } from '../core/math';
import { TOUCH } from '../engine/device';
import type { LandGrid } from './footing';
import { depthFor, FOG_GLSL, fxMaterial, NOISE_GLSL, pbr, U, type PatchOptions } from '../engine/materials';

/** Thư viện đạo cụ procedural dùng chung cho các khu vực. */

export interface Placement { x: number; y: number; z: number; rot?: number; scale?: number; sy?: number; tiltX?: number; tiltZ?: number; color?: THREE.Color; /** Nhân thêm bề ngang. */ sx?: number }
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();

export function instanced(geo: THREE.BufferGeometry, mat: THREE.Material, list: Placement[], opts: { cast?: boolean; receive?: boolean; depth?: THREE.Material } = {}): THREE.InstancedMesh {
  // Cỏ không có va chạm nên điện thoại bớt gần một nửa
  if (TOUCH && opts.cast === false && list.length > 400) list = list.filter((_, i) => i % 5 < 3);
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
  mesh.count = list.length;
  list.forEach((p, i) => {
    const s = p.scale ?? 1;
    _m.compose(_p.set(p.x, p.y, p.z), _q.setFromEuler(_e.set(p.tiltX ?? 0, p.rot ?? 0, p.tiltZ ?? 0)), _s.set(s * (p.sx ?? 1), s * (p.sy ?? 1), s));
    mesh.setMatrixAt(i, _m);
    if (p.color) mesh.setColorAt(i, p.color);
  });
  mesh.castShadow = opts.cast ?? true;
  mesh.receiveShadow = opts.receive ?? true;
  if (opts.depth) mesh.customDepthMaterial = opts.depth;
  mesh.computeBoundingSphere();
  return mesh;
}
export function solid(geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0, rot = 0): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.y = rot;
  m.castShadow = m.receiveShadow = true;
  return m;
}
export function combine(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const flat = list.map((g) => {
    const n = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(k)) n.deleteAttribute(k);
    if (n !== g) g.dispose();
    return n;
  });
  const out = mergeGeometries(flat);
  for (const g of flat) g.dispose();
  return out;
}

/** Mặt đất từ hàm độ cao, đúng hàm mà vật lý dùng. mask ghi vào vertex color. */
export function terrain(x0: number, x1: number, z0: number, z1: number, step: number, height: (x: number, z: number) => number, mask: (x: number, z: number) => number, mat: THREE.Material): THREE.Mesh {
  const nx = Math.round((x1 - x0) / step), nz = Math.round((z1 - z0) / step);
  const pos = new Float32Array((nx + 1) * (nz + 1) * 3), col = new Float32Array(pos.length), idx: number[] = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const k = (j * (nx + 1) + i) * 3, x = x0 + ((x1 - x0) * i) / nx, z = z0 + ((z1 - z0) * j) / nz;
    pos[k] = x; pos[k + 1] = height(x, z); pos[k + 2] = z;
    col[k] = mask(x, z); col[k + 1] = 1; col[k + 2] = 1;
    if (i < nx && j < nz) { const a = j * (nx + 1) + i, b = a + nx + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat);
  m.receiveShadow = true; m.userData.walk = 'đất'; m.userData.grid = { x0, z0, dx: (x1 - x0) / nx, dz: (z1 - z0) / nz, nx, nz } satisfies LandGrid;
  return m;
}

export function rockGeometry(seed: number, detail = TOUCH ? 3 : 4): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = fbm2(v.x * 1.3 + seed * 7 + v.y, v.z * 1.3 - v.y * 0.8 + seed * 3, 4);
    const facet = Math.round(n * 7) / 7;
    v.multiplyScalar(0.62 + (n * 0.35 + facet * 0.65) * 0.72);
    v.y *= 0.72;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

export function bambooCulm(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [], nodes = TOUCH ? 7 : 11, h = 12;
  for (let i = 0; i < nodes; i++) {
    const t = i / nodes, r = 0.068 * (1 - t * 0.62), y = t * h;
    pts.push(new THREE.Vector2(r * 1.16, y), new THREE.Vector2(r * 0.96, y + 0.05));
    if (!TOUCH) pts.push(new THREE.Vector2(r * 0.95, y + h / nodes - 0.04));
  }
  pts.push(new THREE.Vector2(0.012, h));
  return new THREE.LatheGeometry(pts, TOUCH ? 4 : 7);
}
/** Một nhánh lá trúc: các lá nhọn xòe quanh cành. uv.y = 1 ở ngọn lá để gió rung mạnh hơn. */
export function leafSpray(count: number, size: number, seed: number, droop = 0.5): THREE.BufferGeometry {
  // Điện thoại: ít lá hơn nhưng to hơn, tán nhìn vẫn dày
  if (TOUCH) { count = Math.ceil(count * 0.6); size *= 1.2; }
  const rng = makeRng(seed), pos: number[] = [], uv: number[] = [], nor: number[] = [];
  const m = new THREE.Matrix4(), e = new THREE.Euler(), q = new THREE.Quaternion();
  for (let i = 0; i < count; i++) {
    const a = rng() * TAU, l = size * (0.7 + rng() * 0.6), w = l * 0.085, r = rng() * size * 1.5;
    e.set(droop * (0.4 + rng()) , a, (rng() - 0.5) * 1.1, 'YXZ');
    m.compose(new THREE.Vector3(Math.sin(a) * r * 0.55, (rng() - 0.5) * size * 1.3, Math.cos(a) * r * 0.55), q.setFromEuler(e), new THREE.Vector3(1, 1, 1));
    const v = [[0, 0, 0], [-w, 0, l * 0.32], [w, 0, l * 0.32], [0, -l * 0.08, l]].map((c) => new THREE.Vector3(c[0], c[1], c[2]).applyMatrix4(m));
    const n = new THREE.Vector3(0, 1, 0).transformDirection(m).lerp(new THREE.Vector3(0, 1, 0), 0.5).normalize();
    for (const [k, t] of [[0, 0], [1, 0.3], [2, 0.3], [1, 0.3], [3, 1], [2, 0.3]]) { pos.push(v[k].x, v[k].y, v[k].z); uv.push(0.5, t); nor.push(n.x, n.y, n.z); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}
export function grassTuft(seed: number): THREE.BufferGeometry {
  const rng = makeRng(seed), pos: number[] = [], nor: number[] = [], uv: number[] = [];
  for (let i = 0; i < 7; i++) {
    const a = rng() * TAU, h = 0.22 + rng() * 0.3, w = 0.012 + rng() * 0.012, r = rng() * 0.16, l = 0.08 + rng() * 0.16;
    const cx = Math.sin(a) * r, cz = Math.cos(a) * r, px = Math.cos(a) * w, pz = -Math.sin(a) * w, dx = Math.sin(a) * l, dz = Math.cos(a) * l;
    const b0 = [cx - px, 0, cz - pz], b1 = [cx + px, 0, cz + pz], m0 = [cx - px * 0.8 + dx * 0.35, h * 0.55, cz - pz * 0.8 + dz * 0.35], m1 = [cx + px * 0.8 + dx * 0.35, h * 0.55, cz + pz * 0.8 + dz * 0.35], t = [cx + dx, h, cz + dz];
    for (const v of [b0, b1, m0, m0, b1, m1, m0, m1, t]) { pos.push(v[0], v[1], v[2]); nor.push(0, 1, 0); uv.push(0.5, v[1] / h); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

/** Mái ngói cong kiểu Á Đông, bốn góc vểnh lên. */
export function curvedRoof(w: number, d: number, h: number, ridge: number, lift: number): THREE.BufferGeometry {
  const rows = 12, side = 16, per: { x: number; z: number; rx: number; c: number; u: number }[] = [];
  const corners: [number, number][] = [[-w, -d], [w, -d], [w, d], [-w, d]];
  let u = 0;
  for (let s = 0; s < 4; s++) {
    const [ax, az] = corners[s], [bx, bz] = corners[(s + 1) % 4], len = Math.hypot(bx - ax, bz - az);
    for (let i = 0; i <= side; i++) {
      const t = i / side, k = Math.abs(t - 0.5) * 2, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
      const out = 1 + 0.07 * k ** 6;
      per.push({ x: x * out, z: z * out, rx: Math.max(-ridge, Math.min(ridge, x)), c: k ** 5, u: u + len * t });
    }
    u += len;
  }
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], n = per.length;
  for (let r = 0; r <= rows; r++) {
    const v = r / rows;
    for (const p of per) {
      pos.push(p.x + (p.rx - p.x) * v, h * v ** 1.55 + lift * p.c * (1 - v) ** 2.4, p.z * (1 - v));
      uv.push(p.u / 0.34, v * rows * 0.75);
    }
  }
  for (let r = 0; r < rows; r++) for (let i = 0; i < n - 1; i++) {
    if ((i + 1) % (side + 1) === 0) continue;
    const a = r * n + i, b = a + n;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export const MAT = {
  stone: (moss = 0.7): THREE.MeshStandardMaterial => pbr({ color: 0x7d7b74, roughness: 0.92 }, { surface: 'rock', moss }),
  paving: (moss = 0.7, tile = 1.3, color = 0x77736a): THREE.MeshStandardMaterial => pbr({ color, roughness: 0.85 }, { surface: 'paving', moss, tile }),
  wood: (color = 0x4a1f16): THREE.MeshStandardMaterial => pbr({ color, roughness: 0.75 }, { surface: 'wood' }),
  roof: (moss = 0.6): THREE.MeshStandardMaterial => pbr({ color: 0x3d4a4c, roughness: 0.7, side: THREE.DoubleSide }, { surface: 'roof', moss }),
  gold: (): THREE.MeshStandardMaterial => pbr({ color: 0xb08a3a, roughness: 0.35, metalness: 0.9 }, { surface: 'metal' }),
};

/** Lồng đèn đỏ: đung đưa quanh điểm treo. */
export class Lanterns {
  readonly group = new THREE.Group();
  readonly lights: THREE.Vector3[] = [];
  private readonly items: { pivot: THREE.Group; phase: number; amp: number }[] = [];
  private readonly shellGeo = new THREE.SphereGeometry(0.24, 18, 14).scale(1, 1.12, 1);
  private readonly shell = fxMaterial(/* glsl */ `
    void main(){ float rib=.72+.28*abs(sin(vUv.x*56.)); float e=smoothstep(0.,.18,vUv.y)*smoothstep(1.,.82,vUv.y);
      float fl=.88+.12*sin(uTime*7.+vWPos.x*5.)*sin(uTime*11.3+vWPos.z*3.);
      vec3 V=normalize(cameraPosition-vWPos); float c=pow(max(dot(normalize(vN),V),0.),1.4);
      vec3 col=mix(vec3(.55,.018,.01),vec3(2.6,.62,.13),c*.85)*rib*fl; col=mix(vec3(.25,.15,.04),col,e);
      gl_FragColor=vec4(wuxiaFog(col,vWPos),1.); }`, {}, { transparent: false, depthWrite: true, blending: THREE.NormalBlending, side: THREE.FrontSide });
  private readonly trimGeo = combine([
    new THREE.CylinderGeometry(0.11, 0.13, 0.05, 12).translate(0, 0.27, 0), new THREE.CylinderGeometry(0.13, 0.11, 0.05, 12).translate(0, -0.27, 0),
    new THREE.CylinderGeometry(0.006, 0.006, 0.5, 4).translate(0, 0.52, 0), new THREE.ConeGeometry(0.045, 0.34, 8).translate(0, -0.48, 0),
  ]);
  private readonly trim = MAT.gold();
  add(x: number, y: number, z: number, scale = 1): void {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);
    pivot.scale.setScalar(scale);
    const shell = new THREE.Mesh(this.shellGeo, this.shell), trim = new THREE.Mesh(this.trimGeo, this.trim);
    shell.position.y = trim.position.y = -0.77;
    trim.castShadow = true;
    pivot.add(shell, trim);
    this.group.add(pivot);
    this.items.push({ pivot, phase: x * 1.7 + z * 0.9, amp: 0.1 + noise2(x, z) * 0.09 });
    this.lights.push(new THREE.Vector3(x, y - 0.8 * scale, z));
  }
  update(): void {
    const t = U.uTime.value;
    for (const i of this.items) i.pivot.rotation.set(Math.sin(t * 1.5 + i.phase) * i.amp * 0.7, 0, Math.sin(t * 1.15 + i.phase * 1.3) * i.amp);
  }
}

/** Hạt rơi (lá trúc, lá phong, tàn hoa) chạy hoàn toàn trên GPU, cuộn quanh người chơi. */
export class Falling {
  readonly mesh: THREE.InstancedMesh;
  private readonly center = { value: new THREE.Vector3() };
  readonly tint = { value: new THREE.Color() };
  constructor(count: number, colorA: number, colorB: number, size: number, fall: number, light: number, glow = 0) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -1, -0.24, 0, 0, 0.24, 0, 0, 0.24, 0, 0, -0.24, 0, 0, 0, 0, 1], 3));
    const seed = new Float32Array(count * 4), rng = makeRng(77);
    for (let i = 0; i < seed.length; i++) seed[i] = rng();
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
    this.tint.value.set(1, 1, 1);
    const mat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: { ...U, uCenter: this.center, uA: { value: new THREE.Color(colorA) }, uB: { value: new THREE.Color(colorB) }, uSize: { value: size }, uFall: { value: fall }, uLight: { value: light }, uGlow: { value: glow }, uTint: this.tint },
      vertexShader: /* glsl */ `
        attribute vec4 aSeed; uniform vec3 uCenter; uniform float uTime,uSize,uFall,uWind; varying vec3 vWPos; varying float vS,vL;
        mat3 rot(vec3 a){ vec3 s=sin(a),c=cos(a); return mat3(c.y*c.z,c.y*s.z,-s.y, s.x*s.y*c.z-c.x*s.z,s.x*s.y*s.z+c.x*c.z,s.x*c.y, c.x*s.y*c.z+s.x*s.z,c.x*s.y*s.z-s.x*c.z,c.x*c.y); }
        void main(){ vec3 box=vec3(44.,15.,44.); float t=uTime;
          vec3 p=aSeed.xyz*box; p.y-=t*uFall*(.6+.8*aSeed.w); p.x+=t*uWind*(.5+aSeed.w)+sin(t*1.3+aSeed.x*40.)*.7; p.z+=t*uWind*.35+cos(t*1.1+aSeed.z*40.)*.7;
          vec3 o=uCenter-box*vec3(.5,.15,.5); p=mod(p-o,box)+o;
          mat3 R=rot(vec3(t*(1.2+aSeed.x*2.),aSeed.y*6.28+t*.6,t*(.9+aSeed.z*2.))); vec3 n=R*vec3(0,1,0);
          vL=abs(n.y); vS=aSeed.w; vec3 w=p+R*position*uSize*(.7+.6*aSeed.x); vWPos=w; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
      fragmentShader: `uniform float uTime,uLight,uGlow; uniform vec3 uA,uB,uTint; varying vec3 vWPos; varying float vS,vL; ${NOISE_GLSL} ${FOG_GLSL}
        void main(){ vec3 c=mix(uA,uB,vS)*uTint*(uLight*(.45+.55*vL)+uGlow); gl_FragColor=vec4(wuxiaFog(c,vWPos),1.); }`,
    });
    this.mesh = new THREE.InstancedMesh(g, mat, count);
    if (TOUCH) this.mesh.count = Math.ceil(count * 0.6);
    this.mesh.frustumCulled = false;
  }
  update(c: THREE.Vector3): void { this.center.value.copy(c); }
}

/** Dải sương mềm trôi ngang, luôn quay mặt về camera. */
export class MistCards {
  readonly group = new THREE.Group();
  readonly color = { value: new THREE.Color() };
  private readonly geo = new THREE.PlaneGeometry(1, 1);
  constructor(list: { x: number; y: number; z: number; w: number; h: number }[], color: number, alpha: number) {
    this.color.value.set(color);
    const mat = fxMaterial(/* glsl */ `uniform vec3 uCol; uniform float uAlpha;
      void main(){ vec2 e=smoothstep(vec2(0.),vec2(.3,.45),vUv)*smoothstep(vec2(1.),vec2(.7,.45),vUv);
        float n=fbm2(vWPos.xy*.13+vWPos.zx*.09+vec2(uTime*.05,-uTime*.018)); n=smoothstep(.28,.75,n);
        float nearF=smoothstep(2.,9.,distance(vWPos,cameraPosition)); float a=e.x*e.y*n*uAlpha*nearF;
        vec3 d=normalize(vWPos-cameraPosition); gl_FragColor=vec4(uCol+uSunGlow*pow(max(dot(d,uSunDir),0.),6.)*.6,a); }`,
    { uCol: this.color, uAlpha: { value: alpha } }, { blending: THREE.NormalBlending });
    for (const c of list) {
      const m = new THREE.Mesh(this.geo, mat);
      m.position.set(c.x, c.y, c.z);
      m.scale.set(c.w, c.h, 1);
      m.renderOrder = 5;
      this.group.add(m);
    }
  }
  update(cam: THREE.Vector3): void {
    for (const m of this.group.children) m.rotation.y = Math.atan2(cam.x - m.position.x, cam.z - m.position.z);
  }
}

/** Tia nắng xuyên kẽ lá: các tấm mỏng dựng theo hướng nắng. */
export function godRays(points: { x: number; y: number; z: number }[], dir: THREE.Vector3, color: number, strength: number): THREE.InstancedMesh {
  const mat = fxMaterial(/* glsl */ `uniform vec3 uCol; uniform float uK;
    void main(){ float s=fbm2(vec2(vUv.x*5.+vWPos.x*.2,uTime*.06+vWPos.z)); s=smoothstep(.38,.8,s);
      float e=smoothstep(0.,.3,vUv.x)*smoothstep(1.,.7,vUv.x)*smoothstep(0.,.35,vUv.y)*smoothstep(1.,.75,vUv.y);
      vec3 V=normalize(cameraPosition-vWPos); vec3 fn=normalize(cross(dFdx(vWPos),dFdy(vWPos))); float face=smoothstep(.12,.55,abs(dot(fn,V)));
      float nf=smoothstep(1.5,7.,distance(vWPos,cameraPosition)); gl_FragColor=vec4(uCol*s*e*uK*nf*face,1.); }`,
  { uCol: { value: new THREE.Color(color) }, uK: { value: strength } });
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.6, 15), mat, points.length * 2);
  const up = dir.clone().normalize(), m = new THREE.Matrix4(), x = new THREE.Vector3(), z = new THREE.Vector3();
  points.forEach((p, i) => {
    for (let k = 0; k < 2; k++) {
      x.set(Math.cos(k * 1.57 + i), 0, Math.sin(k * 1.57 + i));
      z.crossVectors(x, up).normalize();
      x.crossVectors(up, z).normalize();
      m.makeBasis(x, up, z).setPosition(p.x + up.x * 6, p.y + up.y * 6, p.z + up.z * 6);
      mesh.setMatrixAt(i * 2 + k, m);
    }
  });
  mesh.renderOrder = 6;
  mesh.computeBoundingSphere();
  return mesh;
}

/** Mặt nước: gợn sóng fbm, fresnel, phản chiếu trời giả lập và ánh nắng lấp lánh. */
export function waterMaterial(deep: number, sky: number): THREE.ShaderMaterial {
  return fxMaterial(/* glsl */ `uniform vec3 uDeep,uSkyC;
    float hgt(vec2 p){ return fbm2(p*1.4+vec2(uTime*.16,uTime*.09))+.5*vn2(p*4.5-vec2(uTime*.4,-uTime*.25)); }
    void main(){ vec2 p=vWPos.xz; float e=.06, h=hgt(p); vec3 n=normalize(vec3((h-hgt(p+vec2(e,0.)))/e*.13,1.,(h-hgt(p+vec2(0.,e)))/e*.13));
      vec3 V=normalize(cameraPosition-vWPos); float f=.04+.96*pow(1.-max(dot(n,V),0.),4.); vec3 R=reflect(-V,n);
      vec3 sky=mix(uSkyC*.35,uSkyC,smoothstep(0.,.5,R.y+.12*vn2(p*.7+R.xz*4.))); float sp=pow(max(dot(R,uSunDir),0.),220.);
      vec3 c=mix(uDeep,sky,f)+uSunGlow*sp*5.; float r=length(vUv-.5)*2.; float foam=smoothstep(.9,1.,r+.08*fbm2(p*3.+uTime*.2));
      c=mix(c,vec3(.35,.4,.36),foam*.35); gl_FragColor=vec4(wuxiaFog(c,vWPos),smoothstep(1.02,.96,r)*.94); }`,
  { uDeep: { value: new THREE.Color(deep) }, uSkyC: { value: new THREE.Color(sky) } }, { blending: THREE.NormalBlending });
}

/** Biển mây cuồn cuộn: lưới lớn dời đỉnh theo fbm, chiếu sáng bằng đạo hàm. */
export class CloudSea {
  readonly mesh: THREE.Mesh;
  readonly blood = { value: 0 };
  constructor(y: number, lit: number, dark: number) {
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...U, uLit: { value: new THREE.Color(lit) }, uDark: { value: new THREE.Color(dark) }, uBlood: this.blood },
      vertexShader: `uniform float uTime; varying vec3 vWPos; varying float vH; ${NOISE_GLSL}
        void main(){ vec3 p=(modelMatrix*vec4(position,1.)).xyz; vec2 q=p.xz*.021; float w=fbm2(q*.6+uTime*.012); float h=fbm2(q+w*1.6+vec2(uTime*.022,uTime*.013)); h=h*.75+fbm2(q*3.1-uTime*.02)*.25;
          vH=h; p.y+=(h-.45)*22.; vWPos=p; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: `uniform float uTime,uBlood; uniform vec3 uLit,uDark; varying vec3 vWPos; varying float vH; ${NOISE_GLSL} ${FOG_GLSL}
        void main(){ vec3 n=normalize(cross(dFdx(vWPos),dFdy(vWPos))); if(n.y<0.) n=-n; float d=fbm2(vWPos.xz*.16+uTime*.05)*.5+fbm2(vWPos.xz*.5-uTime*.06)*.2;
          float l=clamp(dot(n,uSunDir)*.55+.35,0.,1.)*.6+smoothstep(.25,.7,vH+d*.35-.12)*.55; vec3 lit=mix(uLit,vec3(.55,.10,.06),uBlood), dk=mix(uDark,vec3(.05,.006,.012),uBlood);
          vec3 c=mix(dk,lit,clamp(l,0.,1.)); vec3 v=normalize(vWPos-cameraPosition); c+=uSunGlow*pow(max(dot(v,uSunDir),0.),5.)*.35; gl_FragColor=vec4(wuxiaFog(c,vWPos),1.); }`,
    });
    const g = new THREE.PlaneGeometry(1000, 1000, TOUCH ? 90 : 190, TOUCH ? 90 : 190).rotateX(-Math.PI / 2);
    // Dồn đỉnh về trung tâm để mây gần mịn, mây xa thưa.
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) / 500, z = p.getZ(i) / 500;
      p.setXYZ(i, Math.sign(x) * Math.abs(x) ** 1.7 * 560, 0, Math.sign(z) * Math.abs(z) ** 1.7 * 560);
    }
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.position.y = y;
    this.mesh.frustumCulled = false;
  }
}

export function distantPeaks(count: number, r0: number, r1: number, baseY: number, seed: number): THREE.InstancedMesh {
  const rng = makeRng(seed);
  // Núi trụ đá kiểu Hoa Sơn: thân dựng đứng, khe nứt dọc, đỉnh tù.
  const g = new THREE.CylinderGeometry(1, 1, 2.4, 72, 52, true), p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), a = Math.atan2(p.getZ(i), p.getX(i)), t = Math.min(1, Math.max(0, (y + 1.2) / 2.4));
    const c = Math.cos(a), s = Math.sin(a);
    const big = fbm2(c * 1.4 + 9, s * 1.4 + t * 1.3 + 4, 3), crack = Math.abs(fbm2(c * 4.5 + 20, s * 4.5 + t * 0.7, 4) - 0.5) * 2;
    const ledge = Math.min(1, Math.floor((t + big * 0.35) * 7) / 7);
    const profile = 0.2 + 0.62 * (1 - ledge) ** 1.25;
    const cap = Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.86) / 0.14) ** 2));
    const r = profile * cap * (0.55 + big * 0.7 + crack * 0.55);
    p.setXYZ(i, c * r, y + (fbm2(c * 3, s * 3 + 7, 3) - 0.5) * 0.5 * t, s * r);
  }
  g.computeVertexNormals();
  const list: Placement[] = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU + rng() * 0.3, r = r0 + (r1 - r0) * rng() ** 0.8, s = 22 + rng() * 34;
    list.push({ x: Math.cos(a) * r, y: baseY + s * 0.55, z: Math.sin(a) * r, rot: rng() * TAU, scale: s, sy: 1.1 + rng() * 0.9 });
  }
  return instanced(g, pbr({ color: 0x59625c, roughness: 1 }, { surface: 'cliff', moss: 0.75 }), list, { cast: false, receive: false });
}

/** Tùng cổ thụ hoặc phong đỏ: thân cong và các tán lá cụm. */
export function tree(kind: 'pine' | 'maple' | 'peach', seed: number, height: number): THREE.Group {
  const g = new THREE.Group(), rng = makeRng(seed);
  const pts = [new THREE.Vector3(0, -0.3, 0)];
  let x = 0, z = 0;
  for (let i = 1; i <= 5; i++) { x += (rng() - 0.42) * height * 0.13; z += (rng() - 0.5) * height * 0.12; pts.push(new THREE.Vector3(x, (height * i) / 5, z)); }
  const trunkCurve = new THREE.CatmullRomCurve3(pts), geos: THREE.BufferGeometry[] = [];
  const tube = (c: THREE.Curve<THREE.Vector3>, r0: number, r1: number, seg: number): THREE.BufferGeometry => {
    const t = new THREE.TubeGeometry(c, seg, 1, 8), p = t.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i <= seg; i++) {
      const o = c.getPointAt(i / seg), r = (r0 + (r1 - r0) * (i / seg)) * (0.85 + 0.3 * noise2(i * 0.9, seed));
      for (let k = 0; k <= 8; k++) { const j = i * 9 + k; p.setXYZ(j, o.x + (p.getX(j) - o.x) * r, o.y + (p.getY(j) - o.y) * r, o.z + (p.getZ(j) - o.z) * r); }
    }
    t.computeVertexNormals();
    return t;
  };
  geos.push(tube(trunkCurve, height * 0.055, height * 0.018, 18));
  const tufts: { p: THREE.Vector3; s: number }[] = [];
  const branches = kind === 'pine' ? 9 : 12;
  for (let i = 0; i < branches; i++) {
    const t = 0.38 + (i / branches) * 0.6, o = trunkCurve.getPointAt(Math.min(1, t)), a = i * 2.4 + rng(), l = height * (0.42 - t * 0.2) * (0.8 + rng() * 0.5);
    const up = kind === 'pine' ? 0.12 : 0.45;
    const e = new THREE.Vector3(o.x + Math.cos(a) * l, o.y + l * up, o.z + Math.sin(a) * l), m = o.clone().lerp(e, 0.5);
    m.y += l * (kind === 'pine' ? -0.06 : 0.16);
    const c = new THREE.CatmullRomCurve3([o, m, e]);
    geos.push(tube(c, height * 0.018, height * 0.005, 7));
    for (let k = 0; k < 5; k++) {
      const q = c.getPointAt(0.45 + k * 0.137);
      tufts.push({ p: q.add(new THREE.Vector3((rng() - 0.5) * l * 0.5, rng() * 0.22 * height * 0.2, (rng() - 0.5) * l * 0.5)), s: height * (0.1 + rng() * 0.07) });
    }
  }
  g.add(solid(combine(geos), pbr({ color: 0x4a3626, roughness: 1 }, { surface: 'wood', nearFade: true })));
  const leaf = kind === 'pine' ? leafSpray(120, 0.42, seed, 0.12) : leafSpray(110, 0.5, seed, 0.7);
  if (kind === 'pine') leaf.scale(1.25, 0.38, 1.25);
  const base = new Float32Array(tufts.length * 4);
  tufts.forEach((t, i) => base.set([t.p.x, t.p.y - 1.5, t.p.z, rng() * 6], i * 4));
  leaf.setAttribute('aBase', new THREE.InstancedBufferAttribute(base, 4));
  const o: PatchOptions = { nearFade: true, translucent: 0.9 };
  const colors = kind === 'pine' ? [0x1e3a22, 0x35552b] : kind === 'peach' ? [0xd8708e, 0xffd2de] : [0x8c1d10, 0xc8501a];
  const ca = new THREE.Color(colors[0]), cb = new THREE.Color(colors[1]);
  g.add(instanced(leaf, pbr({ color: 0xffffff, roughness: 0.8, side: THREE.DoubleSide }, o),
    tufts.map((t) => ({ x: t.p.x, y: t.p.y, z: t.p.z, rot: rng() * TAU, scale: t.s / 0.62, color: ca.clone().lerp(cb, rng()) })), { depth: depthFor(o) }));
  return g;
}

export function stoneLantern(mat: THREE.Material, glow: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  g.add(solid(combine([
    new THREE.CylinderGeometry(0.34, 0.4, 0.2, 6).translate(0, 0.1, 0), new THREE.CylinderGeometry(0.13, 0.17, 0.85, 8).translate(0, 0.62, 0), new THREE.CylinderGeometry(0.33, 0.2, 0.18, 6).translate(0, 1.12, 0),
    ...[0, 1, 2, 3].map((i) => new THREE.BoxGeometry(0.07, 0.34, 0.07).translate((i & 1 ? 1 : -1) * 0.17, 1.38, (i & 2 ? 1 : -1) * 0.17)),
    new THREE.ConeGeometry(0.52, 0.32, 6).translate(0, 1.7, 0), new THREE.SphereGeometry(0.09, 10, 8).translate(0, 1.92, 0),
  ]), mat));
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8).translate(0, 1.36, 0), glow));
  return g;
}

/** Tượng Phật đá ngồi thiền, cao khoảng 3.4 m khi scale = 1. */
export function buddhaStatue(): THREE.BufferGeometry {
  const L = (pts: [number, number][], seg = 28): THREE.BufferGeometry => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
  const petals: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 16; i++) petals.push(new THREE.SphereGeometry(0.24, 8, 6).scale(1, 0.75, 0.42).translate(0, 0.62, 1.02).rotateY((i / 16) * TAU));
  return combine([
    L([[0, 0], [1.2, 0], [1.2, 0.18], [1.02, 0.26], [0.95, 0.42], [1.1, 0.66], [1.08, 0.78], [0, 0.78]]), ...petals,
    new THREE.SphereGeometry(0.42, 18, 12).scale(1.05, 0.55, 1.3).rotateY(0.75).translate(0.56, 0.98, 0.32), new THREE.SphereGeometry(0.42, 18, 12).scale(1.05, 0.55, 1.3).rotateY(-0.75).translate(-0.56, 0.98, 0.32),
    L([[0.6, 0.78], [0.62, 1.1], [0.46, 1.5], [0.54, 1.95], [0.42, 2.18], [0.16, 2.3], [0.15, 2.42]]).scale(1, 1, 0.74),
    ...[-1, 1].flatMap((s) => [new THREE.CapsuleGeometry(0.15, 0.62, 6, 10).rotateZ(s * 0.24).translate(s * 0.6, 1.72, 0.05), new THREE.CapsuleGeometry(0.12, 0.52, 6, 10).rotateZ(s * 1.15).rotateY(-s * 0.6).translate(s * 0.4, 1.3, 0.42)]),
    new THREE.SphereGeometry(0.16, 12, 8).scale(1.7, 0.6, 1).translate(0, 1.18, 0.62),
    new THREE.SphereGeometry(0.33, 22, 18).scale(0.92, 1.12, 0.98).translate(0, 2.7, 0.03), new THREE.SphereGeometry(0.14, 12, 10).translate(0, 3.08, -0.02),
    ...[-1, 1].map((s) => new THREE.SphereGeometry(0.075, 8, 8).scale(0.5, 2, 0.8).translate(s * 0.31, 2.64, 0.02)), new THREE.ConeGeometry(0.045, 0.14, 6).rotateX(-0.3).translate(0, 2.68, 0.35),
  ]);
}
/** Sư tử đá canh cổng. */
export function guardianLion(): THREE.BufferGeometry {
  const curls: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 26; i++) { const a = i * 2.4, y = 1 - (i / 26) * 1.6, r = Math.sqrt(Math.max(0, 1 - y * y)); curls.push(new THREE.SphereGeometry(0.11, 8, 6).translate(Math.cos(a) * r * 0.42, 1.92 + y * 0.42, Math.sin(a) * r * 0.36 + 0.08)); }
  return combine([
    new THREE.BoxGeometry(1.1, 0.5, 1.6).translate(0, 0.25, 0), new THREE.BoxGeometry(1.24, 0.12, 1.74).translate(0, 0.52, 0),
    new THREE.SphereGeometry(0.44, 18, 14).scale(0.92, 1.05, 1.15).translate(0, 0.98, -0.25), new THREE.SphereGeometry(0.4, 18, 14).scale(0.95, 1.3, 0.85).translate(0, 1.32, 0.18),
    ...[-1, 1].flatMap((s) => [new THREE.CapsuleGeometry(0.13, 0.55, 6, 10).translate(s * 0.25, 0.92, 0.5), new THREE.SphereGeometry(0.17, 10, 8).scale(1, 0.6, 1.3).translate(s * 0.25, 0.65, 0.62), new THREE.SphereGeometry(0.24, 10, 8).scale(0.7, 1, 1.2).translate(s * 0.36, 0.8, -0.2)]),
    new THREE.SphereGeometry(0.36, 18, 14).translate(0, 1.95, 0.28), new THREE.BoxGeometry(0.34, 0.2, 0.26).translate(0, 1.84, 0.6), new THREE.SphereGeometry(0.09, 8, 6).translate(0, 1.96, 0.72),
    ...[-1, 1].map((s) => new THREE.SphereGeometry(0.06, 8, 6).translate(s * 0.15, 2.06, 0.58)), ...curls,
  ]);
}

/** Thanh kiếm cắm trên đá; dùng cho cảnh Title và Hoa Sơn. */
export function plantedSword(emissive: number, power: number, length = 1.5): THREE.Group {
  const g = new THREE.Group();
  const blade = new THREE.CylinderGeometry(0.055, 0.05, length, 4, 1).scale(1, 1, 0.24).translate(0, length / 2, 0);
  g.add(solid(blade, pbr({ color: 0xcfe0dc, roughness: 0.2, metalness: 0.9, emissive, emissiveIntensity: power })));
  g.add(solid(combine([
    new THREE.BoxGeometry(0.34, 0.05, 0.08).translate(0, length + 0.02, 0), new THREE.CylinderGeometry(0.026, 0.026, 0.32, 10).translate(0, length + 0.2, 0),
    new THREE.SphereGeometry(0.045, 12, 10).translate(0, length + 0.39, 0), new THREE.SphereGeometry(0.05, 10, 8).scale(1, 0.6, 1).translate(0.17, length + 0.02, 0), new THREE.SphereGeometry(0.05, 10, 8).scale(1, 0.6, 1).translate(-0.17, length + 0.02, 0),
  ]), MAT.gold()));
  return g;
}

/** Cổng dịch chuyển: vòng đá với xoáy linh khí, tắt khi khu vực chưa dọn sạch. */
export class Portal {
  readonly group = new THREE.Group();
  readonly power = { value: 0 };
  active = false;
  constructor(readonly x: number, readonly z: number, y: number, rot: number) {
    const ring: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU; ring.push(new THREE.BoxGeometry(0.42, 0.56 + (i % 3) * 0.05, 0.5).translate(0, 1.75, 0).rotateZ(a)); }
    // Vòng đá chìm một phần để ngưỡng cửa ngang mặt sàn, bước qua không vấp
    this.group.add(solid(combine(ring).translate(0, 1.47, 0), MAT.stone(0.4)));
    this.group.add(solid(new THREE.CylinderGeometry(1.7, 1.9, 0.16, 28).translate(0, -0.02, 0), MAT.stone(0.5)));
    const swirl = fxMaterial(/* glsl */ `uniform float uPower;
      void main(){ vec2 p=(vUv-.5)*2.; float r=length(p), a=atan(p.y,p.x); float n=fbm2(vec2(a*1.6+r*5.-uTime*1.6,r*4.-uTime*.8)); float n2=vn2(vec2(a*3.+uTime,r*9.-uTime*2.5));
        float m=smoothstep(1.,.86,r); vec3 c=mix(vec3(.02,.32,.27),vec3(.35,1.9,1.35),n*n*1.6)+vec3(.6,1.2,1.)*pow(n2,5.)*1.4; c+=vec3(.5,2.2,1.6)*smoothstep(.74,.97,r)*.9;
        gl_FragColor=vec4(c*m*uPower,m*uPower*.92); }`, { uPower: this.power });
    this.group.add(new THREE.Mesh(new THREE.CircleGeometry(1.52, 48).translate(0, 1.47, 0), swirl));
    this.group.position.set(x, y, z);
    this.group.rotation.y = rot;
  }
  update(dt: number): void { this.power.value += ((this.active ? 1 : 0.05) - this.power.value) * (1 - Math.exp(-2 * dt)); }
}
/** Bồ đoàn đả tọa: điểm lưu, hồi phục và tu luyện. */
export class Shrine {
  readonly group = new THREE.Group();
  constructor(readonly x: number, readonly z: number, y: number) {
    this.group.add(solid(combine([new THREE.CylinderGeometry(1, 1.12, 0.16, 8).translate(0, 0.02, 0), new THREE.CylinderGeometry(0.8, 0.86, 0.1, 8).translate(0, 0.13, 0)]), MAT.stone(0.5)));
    this.group.add(solid(new THREE.CylinderGeometry(0.46, 0.5, 0.1, 20).translate(0, 0.22, 0), pbr({ color: 0x8a5a22, roughness: 0.95 }, { surface: 'cloth' })));
    this.group.add(solid(combine([new THREE.SphereGeometry(0.17, 14, 10, 0, TAU, Math.PI * 0.35, Math.PI * 0.6).translate(0, 0.36, 0.72), new THREE.TorusGeometry(0.15, 0.02, 8, 18).rotateX(Math.PI / 2).translate(0, 0.44, 0.72)]), MAT.gold()));
    const aura = fxMaterial(/* glsl */ `void main(){ float n=fbm2(vec2(vUv.x*9.+uTime*.15,vUv.y*2.-uTime*.55)); float a=pow(max(1.-vUv.y,0.),2.2)*smoothstep(.3,.8,n); vec3 V=normalize(cameraPosition-vWPos); a*=pow(abs(dot(normalize(vN),V)),1.5)*smoothstep(1.,4.,distance(vWPos,cameraPosition)); gl_FragColor=vec4(vec3(.2,.8,.58)*a*.28,1.); }`);
    this.group.add(new THREE.Mesh(new THREE.CylinderGeometry(1.05, 0.92, 2.4, 32, 1, true).translate(0, 1.3, 0), aura));
    this.group.position.set(x, y, z);
  }
}
