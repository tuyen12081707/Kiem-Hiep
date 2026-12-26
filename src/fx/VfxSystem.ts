import * as THREE from 'three';
import { clamp01, TAU } from '../core/math';
import { ART } from '../core/balance';
import { fxMaterial } from '../engine/materials';
import type { CharacterRig } from '../entities/CharacterRig';

const JADE = new THREE.Color(0.24, 1.0, 0.66);
const MAX_PARTICLES = 1400;
const TRAIL_PTS = 64;

/** Vệt kiếm: dải lưới nối các vị trí lưỡi kiếm qua từng tick, làm mượt bằng Catmull-Rom. */
export class SlashTrail {
  readonly mesh: THREE.Mesh;
  private readonly samples: { b: THREE.Vector3; t: THREE.Vector3; age: number }[] = [];
  private readonly pos = new Float32Array(TRAIL_PTS * 2 * 3);
  private readonly uv = new Float32Array(TRAIL_PTS * 2 * 2);
  private readonly color = { value: new THREE.Color() };
  private readonly power = { value: 1 };
  emitting = false;
  constructor(color: THREE.Color, private readonly life = 0.17) {
    this.color.value.copy(color);
    const g = new THREE.BufferGeometry(), idx: number[] = [];
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.BufferAttribute(this.uv, 2).setUsage(THREE.DynamicDrawUsage));
    for (let i = 0; i < TRAIL_PTS - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, fxMaterial(/* glsl */ `uniform vec3 uCol; uniform float uPow;
      void main(){ float age=clamp(vUv.x,0.,1.), v=clamp(vUv.y,0.,1.); float n=fbm2(vec2(age*3.2+uTime*2.,v*9.));
        float edge=smoothstep(.72,.98,v)*smoothstep(1.,.975,v); float body=pow(v,2.4)*(.35+.9*n); float a=pow(1.-age,1.5);
        float ink=smoothstep(.35,.75,vn2(vec2(age*2.,v*34.)))*v; vec3 c=uCol*(body*.95+edge*2.2+ink*.55)+vec3(1.)*edge*pow(1.-age,4.)*1.3; gl_FragColor=vec4(c*a*uPow,min((body+edge)*.45,1.)*a); }`, { uCol: this.color, uPow: this.power }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 8;
  }
  setColor(c: THREE.Color, power = 1): void { this.color.value.copy(c); this.power.value = power; }
  push(b: THREE.Vector3, t: THREE.Vector3): void { this.samples.unshift({ b: b.clone(), t: t.clone(), age: 0 }); if (this.samples.length > 15) this.samples.pop(); }
  update(dt: number): void {
    for (const s of this.samples) s.age += dt;
    while (this.samples.length && this.samples[this.samples.length - 1].age > this.life) this.samples.pop();
    const n = this.samples.length;
    this.mesh.visible = n > 1;
    if (n < 2) return;
    const cr = (a: number, b: number, c: number, d: number, t: number): number => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
    for (let i = 0; i < TRAIL_PTS; i++) {
      const u = (i / (TRAIL_PTS - 1)) * (n - 1), k = Math.min(n - 2, Math.floor(u)), f = u - k;
      const s0 = this.samples[Math.max(0, k - 1)], s1 = this.samples[k], s2 = this.samples[k + 1], s3 = this.samples[Math.min(n - 1, k + 2)];
      const o = i * 6, age = clamp01((s1.age + (s2.age - s1.age) * f) / this.life);
      this.pos[o] = cr(s0.b.x, s1.b.x, s2.b.x, s3.b.x, f); this.pos[o + 1] = cr(s0.b.y, s1.b.y, s2.b.y, s3.b.y, f); this.pos[o + 2] = cr(s0.b.z, s1.b.z, s2.b.z, s3.b.z, f);
      this.pos[o + 3] = cr(s0.t.x, s1.t.x, s2.t.x, s3.t.x, f); this.pos[o + 4] = cr(s0.t.y, s1.t.y, s2.t.y, s3.t.y, f); this.pos[o + 5] = cr(s0.t.z, s1.t.z, s2.t.z, s3.t.z, f);
      this.uv[i * 4] = this.uv[i * 4 + 2] = age; this.uv[i * 4 + 1] = 0; this.uv[i * 4 + 3] = 1;
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this.mesh.geometry.attributes.uv.needsUpdate = true;
  }
  clear(): void { this.samples.length = 0; this.mesh.visible = false; }
  dispose(): void { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh.removeFromParent(); }
}

interface Ghost { meshes: THREE.Mesh[]; mat: THREE.ShaderMaterial; life: number; max: number }
interface Timed { mesh: THREE.Mesh; u: Record<string, THREE.IUniform>; t: number; dur: number }

/** Hình học bán nguyệt cho Kiếm Khí Tung Hoành. */
export function crescentGeometry(): THREE.BufferGeometry {
  const seg = 40, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, a = (t - 0.5) * 2.5, w = Math.sin(t * Math.PI) ** 0.75;
    for (let k = 0; k < 2; k++) { const r = k ? 1.12 : 1.12 - 0.58 * w; pos.push(Math.sin(a) * r, 0, Math.cos(a) * r * 0.95 - 0.35); uv.push(t, k); }
    if (i < seg) { const o = i * 2; idx.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
export const crescentMaterial = (color: THREE.Color): THREE.ShaderMaterial => fxMaterial(/* glsl */ `uniform vec3 uCol; uniform float uFade;
  void main(){ float v=clamp(vUv.y,0.,1.), t=vUv.x; float ends=smoothstep(0.,.14,t)*smoothstep(1.,.86,t); float n=fbm2(vec2(t*9.,v*3.+uTime*7.)), s=vn2(vec2(t*46.,v*2.+uTime*10.)), z=abs(fbm2(vec2(t*13.+uTime*3.,v*6.))-.5);
    float core=smoothstep(.74,.95,v)*smoothstep(1.01,.965,v), body=pow(v,1.5)*(.35+n), wisp=pow(v,.6)*smoothstep(.55,1.,s)*(1.-v), arc=smoothstep(.035,.0,z)*smoothstep(.15,.6,v); float k=ends*uFade;
    gl_FragColor=vec4((uCol*(body*.95+core*1.7+wisp*.8+arc*.9)+vec3(1.)*core*.75)*k,min(body*.55+core*.6,1.)*k*.8); }`,
{ uCol: { value: color }, uFade: { value: 1 } }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });

/** Mọi hiệu ứng ngắn hạn dùng pool dựng sẵn, không cấp phát hay compile shader giữa trận. */
export class VfxSystem {
  readonly group = new THREE.Group();
  private readonly pts: THREE.Points;
  private readonly pPos = new Float32Array(MAX_PARTICLES * 3);
  private readonly pCol = new Float32Array(MAX_PARTICLES * 4);
  private readonly pSize = new Float32Array(MAX_PARTICLES);
  private readonly pVel = new Float32Array(MAX_PARTICLES * 3);
  private readonly pMeta = new Float32Array(MAX_PARTICLES * 4); // life, max, gravity, drag
  private readonly pBase = new Float32Array(MAX_PARTICLES * 5); // r,g,b,alpha,size
  private next = 0;
  private readonly rings: Timed[] = [];
  private readonly circles: Timed[] = [];
  private readonly lines: Timed[] = [];
  private readonly fans: Timed[] = [];
  private readonly slashes: Timed[] = [];
  private readonly ghosts: Ghost[] = [];
  private readonly light: THREE.PointLight;

  /** Độ cao mặt đất, để vòng sáng ôm theo dốc thay vì chìm một nửa. */
  ground: ((x: number, z: number) => number) | null = null;
  private phantom: Ghost | null = null;
  private phantomRig: CharacterRig | null = null;
  private phantomA = 0;
  constructor(scene: THREE.Scene, light: THREE.PointLight) {
    this.light = light;
    scene.add(this.group);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aColor', new THREE.BufferAttribute(this.pCol, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.pSize, 1).setUsage(THREE.DynamicDrawUsage));
    this.pts = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'attribute vec4 aColor; attribute float aSize; varying vec4 vC; void main(){ vC=aColor; vec4 m=viewMatrix*vec4(position,1.); gl_Position=projectionMatrix*m; gl_PointSize=min(aSize*620./max(-m.z,.2),160.); }',
      // alpha > 1 nghĩa là hạt phát sáng (cộng màu), alpha <= 1 là khói bụi (trộn thường)
      fragmentShader: 'varying vec4 vC; void main(){ float d=length(gl_PointCoord-.5)*2.; if(d>1.) discard; float g=vC.a>1.?1.:0.; float s=g>.5?pow(1.-d,2.2):(1.-d)*(1.-d)*.8; float a=g>.5?vC.a-1.:vC.a; gl_FragColor=vec4(vC.rgb*s*a,(1.-g)*s*a); }',
    }));
    this.pts.frustumCulled = false;
    this.pts.renderOrder = 9;
    this.group.add(this.pts);

    const flat = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), hilly = new THREE.PlaneGeometry(2, 2, 10, 10).rotateX(-Math.PI / 2);
    const pool = (list: Timed[], n: number, geo: THREE.BufferGeometry, frag: string, opts: THREE.ShaderMaterialParameters = {}): void => {
      for (let i = 0; i < n; i++) {
        const u = { uCol: { value: new THREE.Color() }, uT: { value: 0 }, uArc: { value: 1 }, uStrength: { value: 1 } };
        const m = new THREE.Mesh(geo === hilly ? geo.clone() : geo, fxMaterial(`uniform vec3 uCol; uniform float uT; ${frag}`, u, { ...opts, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
        m.visible = false;
        m.renderOrder = 4;
        this.group.add(m);
        list.push({ mesh: m, u, t: 0, dur: 0 });
      }
    };
    pool(this.rings, 18, hilly, `void main(){ float r=length(vUv-.5)*2., e=1.-pow(1.-uT,3.); float n=fbm2(vec2(atan(vUv.y-.5,vUv.x-.5)*3.,uTime));
      float ring=smoothstep(.16,.0,abs(r-e*.9))*(.6+n); float fill=smoothstep(e,.0,r)*.25*(1.-uT); gl_FragColor=vec4(uCol*(ring+fill)*pow(max(1.-uT,0.),1.4)*2.2*step(r,1.),1.); }`);
    // Vùng báo đòn: nền phủ màu để thấy rõ cả trên đất sáng, mép sáng, vạch chạy tới mép đúng lúc đòn ra
    const zone = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;
    const show = `vec4 zone(float edge,float body,float front,float mark){ float hot=smoothstep(.82,1.,uT); float a=clamp(body*(.2+.16*front)+edge*.5,0.,.62);
      return vec4(uCol*(body*(.12+.3*front)+edge*(.95+hot*1.1)+mark*(1.1+hot)),a); }`;
    pool(this.circles, 16, flat, `${show} void main(){ float r=length(vUv-.5)*2.; if(r>1.) discard; float a=atan(vUv.y-.5,vUv.x-.5); float edge=smoothstep(.055,.0,abs(r-.955));
      float mark=smoothstep(.045,.0,abs(r-uT*.955))+smoothstep(.93,1.,sin(a*16.+uTime*1.2))*smoothstep(.05,.0,abs(r-.86))*.8; gl_FragColor=zone(edge,1.,step(r,uT),mark); }`, zone);
    const strip = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5);
    pool(this.lines, 14, strip, `${show} void main(){ float x=abs(vUv.x-.5)*2., y=1.-vUv.y; float edge=smoothstep(.8,.97,x), end=smoothstep(1.,.72,y); float chev=step(.72,fract(y*7.-uTime*2.2-x*.5))*(1.-x)*.35;
      gl_FragColor=zone(edge,1.,step(y,uT),smoothstep(.05,.0,abs(y-uT))+chev)*end; }`, zone);
    pool(this.fans, 12, flat, `${show} uniform float uArc,uStrength; void main(){ vec2 p=vec2(vUv.x-.5,.5-vUv.y)*2.; float r=length(p), a=abs(atan(p.x,p.y)); if(r>1.||a>uArc) discard;
      float side=smoothstep(.05,.0,(uArc-a)*r), edge=max(smoothstep(.06,.0,abs(r-.95)),side*.8); gl_FragColor=zone(edge,smoothstep(.12,.4,r),step(r,uT),smoothstep(.05,.0,abs(r-uT*.95)))*uStrength; }`, zone);
    pool(this.slashes, 10, new THREE.PlaneGeometry(2, 2), `void main(){ vec2 p=(vUv-.5)*2.; float w=.05*(1.-uT)*(1.-p.x*p.x); float l=smoothstep(w+.05,w*.2,abs(p.y))*smoothstep(1.,.2,abs(p.x));
      float star=smoothstep(.35*(1.-uT),0.,length(p)); gl_FragColor=vec4((uCol*2.2+1.)*(l+star*star)*pow(max(1.-uT,0.),1.6)*1.7,1.); }`);
  }

  particle(x: number, y: number, z: number, vx: number, vy: number, vz: number, c: THREE.Color, size: number, life: number, gravity: number, drag: number, glow: boolean, alpha = 1): void {
    const i = this.next;
    this.next = (i + 1) % MAX_PARTICLES;
    this.pPos.set([x, y, z], i * 3);
    this.pVel.set([vx, vy, vz], i * 3);
    this.pMeta.set([life, life, gravity, drag], i * 4);
    this.pBase.set([c.r, c.g, c.b, glow ? alpha + 1 : alpha, size], i * 5);
  }
  sparks(p: THREE.Vector3, color: THREE.Color, count: number, speed: number, size = 0.05): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU, e = Math.random() * 1.9 - 0.7, s = speed * (0.3 + Math.random());
      this.particle(p.x, p.y, p.z, Math.cos(a) * Math.cos(e) * s, Math.sin(e) * s + 1.5, Math.sin(a) * Math.cos(e) * s, color, size * (0.6 + Math.random()), 0.22 + Math.random() * 0.4, 11, 2.2, true, 2.6);
    }
  }
  dust(x: number, y: number, z: number, count: number, spread: number, color: THREE.Color, size = 0.35): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU, s = spread * (0.4 + Math.random() * 0.7);
      this.particle(x + Math.cos(a) * 0.12, y + 0.06, z + Math.sin(a) * 0.12, Math.cos(a) * s, 0.35 + Math.random() * 0.8, Math.sin(a) * s, color, size * (0.6 + Math.random() * 0.8), 0.5 + Math.random() * 0.5, -0.2, 3.2, false, 0.32);
    }
  }
  /** Linh khí tụ vào hoặc bốc lên quanh một điểm. */
  aura(p: THREE.Vector3, color: THREE.Color, count: number, radius: number, inward: boolean): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU, r = radius * (0.6 + Math.random() * 0.5), h = Math.random() * 1.8, k = inward ? -r * 1.7 : 0;
      this.particle(p.x + Math.cos(a) * r, p.y + h, p.z + Math.sin(a) * r, Math.cos(a) * k, inward ? (0.9 - h) * 1.2 : 1.2 + Math.random() * 2, Math.sin(a) * k, color, 0.05 + Math.random() * 0.05, 0.55 + Math.random() * 0.35, 0, 0.2, true, 1.7);
    }
  }
  private take(list: Timed[]): Timed { return list.find((t) => !t.mesh.visible) ?? list.reduce((a, b) => (a.t / a.dur > b.t / b.dur ? a : b)); }
  private begin(list: Timed[], c: THREE.Color, dur: number): Timed {
    const t = this.take(list);
    t.mesh.visible = true;
    t.t = 0; t.dur = dur;
    (t.u.uCol.value as THREE.Color).copy(c);
    t.u.uT.value = 0;
    return t;
  }
  ring(x: number, y: number, z: number, radius: number, c: THREE.Color, dur = 0.5): void {
    const t = this.begin(this.rings, c, dur);
    t.mesh.position.set(x, y + 0.09, z);
    t.mesh.scale.set(radius, 1, radius);
    const p = t.mesh.geometry.attributes.position as THREE.BufferAttribute, g = this.ground, hug = g && Math.abs(g(x, z) - y) < 0.4;
    for (let i = 0; i < p.count; i++) p.setY(i, hug ? g(x + p.getX(i) * radius, z + p.getZ(i) * radius) - y : 0);
    p.needsUpdate = true;
  }
  /** Những vòng sắp nổ, để chế độ tự động biết mà né. AutoPilot đếm lùi `left`. */
  readonly blasts: { x: number; z: number; r: number; left: number }[] = [];
  /** Vòng cảnh báo trên mặt đất, đầy dần cho tới lúc nổ. Trả về hàm hủy. */
  warnCircle(x: number, y: number, z: number, radius: number, c: THREE.Color, dur: number): () => void {
    const t = this.begin(this.circles, c, dur);
    this.blasts.push({ x, z, r: radius, left: dur }); if (this.blasts.length > 48) this.blasts.shift();
    t.mesh.position.set(x, y + 0.08, z);
    t.mesh.scale.setScalar(radius);
    const id = t.mesh.uuid + performance.now();
    t.mesh.userData.id = id;
    return () => { if (t.mesh.userData.id === id) t.mesh.visible = false; };
  }
  /** Quạt báo nhát chém: half là nửa góc, strength dưới 1 cho đòn thường để không rối mắt. */
  warnFan(x: number, y: number, z: number, yaw: number, radius: number, half: number, c: THREE.Color, dur: number, strength = 1): (nx: number, ny: number, nz: number, nyaw: number) => boolean {
    const t = this.begin(this.fans, c, dur), id = t.mesh.uuid + performance.now();
    t.mesh.userData.id = id;
    t.u.uArc.value = half; t.u.uStrength.value = strength;
    t.mesh.scale.setScalar(radius);
    const set = (nx: number, ny: number, nz: number, nyaw: number): boolean => {
      if (t.mesh.userData.id !== id || !t.mesh.visible) return false;
      if (Number.isNaN(nyaw)) { t.mesh.visible = false; return false; }
      t.mesh.position.set(nx, ny + 0.09, nz);
      t.mesh.rotation.y = nyaw;
      return true;
    };
    set(x, y, z, yaw);
    return set;
  }
  warnLine(x: number, y: number, z: number, yaw: number, length: number, width: number, c: THREE.Color, dur: number): (nx: number, ny: number, nz: number, nyaw: number) => boolean {
    const t = this.begin(this.lines, c, dur);
    const id = t.mesh.uuid + performance.now();
    t.mesh.userData.id = id;
    const set = (nx: number, ny: number, nz: number, nyaw: number): boolean => {
      if (t.mesh.userData.id !== id || !t.mesh.visible) return false;
      if (Number.isNaN(nyaw)) { t.mesh.visible = false; return false; }
      t.mesh.position.set(nx, ny + 0.1, nz);
      t.mesh.rotation.y = nyaw;
      return true;
    };
    t.mesh.scale.set(width, 1, length);
    set(x, y, z, yaw);
    return set;
  }
  impact(p: THREE.Vector3, c: THREE.Color, size: number, camera: THREE.Camera, dur = 0.2): void {
    const t = this.begin(this.slashes, c, dur);
    t.mesh.position.copy(p);
    t.mesh.quaternion.copy(camera.quaternion);
    t.mesh.rotateZ(Math.random() * TAU);
    t.mesh.scale.setScalar(size);
  }
  flashLight(x: number, y: number, z: number, c: THREE.Color, intensity: number): void {
    if (intensity < this.light.intensity) return;
    this.light.position.set(x, y, z);
    this.light.color.copy(c);
    this.light.intensity = intensity;
  }

  private freeGhost(rig: CharacterRig): Ghost | undefined {
    return this.ghosts.find((x) => x.life <= 0 && x.meshes.length === rig.bodyMeshes.length && x.meshes.every((m, i) => m instanceof THREE.SkinnedMesh === rig.bodyMeshes[i] instanceof THREE.SkinnedMesh));
  }
  private makeGhost(rig: CharacterRig, giant = false): Ghost {
    const mat = giant ? fxMaterial(`uniform vec3 uCol; uniform float uA,uY; void main(){ vec3 V=normalize(cameraPosition-vWPos),N=normalize(vN); float f=pow(1.-abs(dot(N,V)),1.8), n=fbm3(vWPos*1.1+vec3(0.,-uTime*.8,0.)); float vein=smoothstep(.045,0.,abs(n-.5)); float k=uA*smoothstep(1.9,3.6,vWPos.y-uY+n*1.4)*smoothstep(2.5,6.,distance(cameraPosition,vWPos)); float l=.14+.22*max(dot(N,normalize(vec3(.3,.8,.2))),0.); gl_FragColor=vec4((uCol*(l*.8+f*.75+vein*.2)+vec3(.3,.26,.16)*pow(f,5.))*k,(.30+.45*f)*k); }`,
      { uCol: { value: new THREE.Color() }, uA: { value: 0 }, uY: { value: 0 } }, { side: THREE.FrontSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }) : fxMaterial(`uniform vec3 uCol; uniform float uA; void main(){ vec3 V=normalize(cameraPosition-vWPos); float f=pow(1.-abs(dot(normalize(vN),V)),1.6); float s=.75+.25*sin(vWPos.y*60.-uTime*9.); gl_FragColor=vec4(uCol*(f*1.1+.13)*uA*s,1.); }`,
      { uCol: { value: new THREE.Color() }, uA: { value: 0 } }, { side: THREE.FrontSide });
    const g: Ghost = { meshes: rig.bodyMeshes.map((src) => { const m = src instanceof THREE.SkinnedMesh ? frozenSkin(src, mat) : new THREE.Mesh(src.geometry, mat); m.matrixAutoUpdate = false; m.frustumCulled = false; m.visible = false; this.group.add(m); return m; }), mat, life: 0, max: 1 };
    if (!giant) this.ghosts.push(g);
    return g;
  }
  private dropGhost(g: Ghost | null): void { if (!g) return; for (const m of g.meshes) { this.group.remove(m); if (m instanceof THREE.SkinnedMesh) m.skeleton.dispose(); } g.mat.dispose(); }
  /** Dựng sẵn tàn ảnh cho người chơi lúc nạp khu vực, để chiêu đầu tiên không bị khựng. */
  prepareGhosts(rig: CharacterRig, n = 8): void {
    this.ghosts.forEach((g) => this.dropGhost(g));
    this.ghosts.length = 0;
    for (let i = 0; i < n; i++) this.makeGhost(rig);
    this.dropGhost(this.phantom);
    this.phantom = this.makeGhost(rig, true);
  }
  /** Tàn ảnh: đóng băng tư thế hiện tại của rig thành bản sao phát sáng mờ dần. */
  ghost(rig: CharacterRig, c: THREE.Color, life = 0.5): void {
    const g = this.freeGhost(rig) ?? (this.ghosts.length > 14 ? null : this.makeGhost(rig));
    if (!g) return;
    g.life = g.max = life;
    (g.mat.uniforms.uCol.value as THREE.Color).copy(c);
    rig.bodyMeshes.forEach((src, i) => { const m = g.meshes[i]; m.geometry = src.geometry; if (m instanceof THREE.SkinnedMesh && src instanceof THREE.SkinnedMesh) m.skeleton.bones.forEach((b, k) => b.matrixWorld.copy(src.skeleton.bones[k].matrixWorld)); m.matrix.copy(src.matrixWorld); m.matrixWorldNeedsUpdate = true; m.visible = true; });
  }
  /** Pháp tướng: nửa thân trên hiện giữa mây, bản sao khổng lồ bắt chước động tác của nhân vật, đứng sau lưng. */
  phantomOn(rig: CharacterRig, c: THREE.Color): void {
    if (!this.phantom || this.phantom.meshes.length !== rig.bodyMeshes.length) return;
    this.phantomRig = rig;
    this.phantom.life = 1;
    (this.phantom.mat.uniforms.uCol.value as THREE.Color).copy(c);
  }
  phantomOff(): void { if (this.phantom) this.phantom.life = 0; }
  private readonly pm = new THREE.Matrix4();
  private readonly pt = new THREE.Matrix4();
  private tickPhantom(dt: number): void {
    const g = this.phantom, rig = this.phantomRig;
    if (!g) return;
    this.phantomA += ((g.life > 0 ? 1 : 0) - this.phantomA) * (1 - Math.exp(-5 * dt));
    const on = rig !== null && this.phantomA > 0.01;
    for (const m of g.meshes) m.visible = on;
    if (!on || !rig) return;
    const o = rig.root.position;
    g.mat.uniforms.uA.value = this.phantomA;
    g.mat.uniforms.uY.value = o.y;
    const k = ART.dharma.scale * (0.6 + 0.4 * this.phantomA), yaw = rig.root.rotation.y;
    this.pm.makeTranslation(o.x - Math.sin(yaw) * ART.dharma.back, o.y - 0.4, o.z - Math.cos(yaw) * ART.dharma.back).multiply(this.pt.makeScale(k, k, k)).multiply(this.pt.makeTranslation(-o.x, -o.y, -o.z));
    rig.bodyMeshes.forEach((src, i) => { const m = g.meshes[i]; m.geometry = src.geometry; if (m instanceof THREE.SkinnedMesh && src instanceof THREE.SkinnedMesh) m.skeleton.bones.forEach((b, j) => b.matrixWorld.multiplyMatrices(this.pm, src.skeleton.bones[j].matrixWorld)); m.matrix.multiplyMatrices(this.pm, src.matrixWorld); m.matrixWorldNeedsUpdate = true; });
  }
  /** Hình học của tàn ảnh mượn từ rig, nên phải nhả ra trước khi rig bị hủy. */
  releaseGhosts(): void { for (const g of this.ghosts) { g.life = 0; for (const m of g.meshes) m.visible = false; } if (this.phantom) { this.phantom.life = 0; this.phantomA = 0; for (const m of this.phantom.meshes) m.visible = false; } this.phantomRig = null; }

  update(dt: number): void {
    this.tickPhantom(dt);
    const p = this.pPos, v = this.pVel, m = this.pMeta, b = this.pBase, c = this.pCol;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const j = i * 4;
      if (m[j] <= 0) { this.pSize[i] = 0; c[j + 3] = 0; continue; }
      m[j] -= dt;
      const k = i * 3, d = Math.exp(-m[j + 3] * dt);
      v[k] *= d; v[k + 1] = v[k + 1] * d - m[j + 2] * dt; v[k + 2] *= d;
      p[k] += v[k] * dt; p[k + 1] += v[k + 1] * dt; p[k + 2] += v[k + 2] * dt;
      const f = clamp01(m[j] / m[j + 1]), o = i * 5, glow = b[o + 3] > 1;
      c[j] = b[o]; c[j + 1] = b[o + 1]; c[j + 2] = b[o + 2];
      c[j + 3] = glow ? 1 + (b[o + 3] - 1) * f + 1e-4 : b[o + 3] * f;
      this.pSize[i] = b[o + 4] * (glow ? 0.4 + 0.6 * f : 1.6 - 0.6 * f);
    }
    const g = this.pts.geometry;
    g.attributes.position.needsUpdate = g.attributes.aColor.needsUpdate = g.attributes.aSize.needsUpdate = true;
    for (const list of [this.rings, this.circles, this.lines, this.fans, this.slashes]) for (const t of list) {
      if (!t.mesh.visible) continue;
      t.t += dt;
      t.u.uT.value = clamp01(t.t / t.dur);
      if (t.t >= t.dur) t.mesh.visible = false;
    }
    for (const gh of this.ghosts) {
      if (gh.life <= 0) continue;
      gh.life -= dt;
      gh.mat.uniforms.uA.value = clamp01(gh.life / gh.max) ** 1.3 * 0.8;
      if (gh.life <= 0) for (const x of gh.meshes) x.visible = false;
    }
    this.light.intensity *= Math.exp(-9 * dt);
  }
  clear(): void {
    this.pMeta.fill(0);
    for (const list of [this.rings, this.circles, this.lines, this.fans, this.slashes]) for (const t of list) t.mesh.visible = false;
    this.releaseGhosts();
    this.light.intensity = 0;
  }
}
export { JADE };

/** Bản sao lưới có xương với bộ xương riêng đứng yên, để tàn ảnh giữ nguyên tư thế lúc được tạo. */
function frozenSkin(src: THREE.SkinnedMesh, mat: THREE.Material): THREE.SkinnedMesh {
  const m = new THREE.SkinnedMesh(src.geometry, mat);
  m.bind(new THREE.Skeleton(src.skeleton.bones.map(() => new THREE.Bone()), src.skeleton.boneInverses), new THREE.Matrix4());
  return m;
}
