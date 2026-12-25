import * as THREE from 'three';
import { fbm2, makeRng, TAU } from '../../core/math';
import { fxMaterial, pbr } from '../../engine/materials';
import type { Area } from '../Area';
import { CollisionWorld } from '../Collision';
import { distantPeaks, Falling, instanced, MAT, MistCards, rockGeometry, solid, stoneLantern, terrain, tree, waterMaterial, type Placement } from '../props';

/** Đài sen dưới trăng: bối cảnh chọn đường tu và chỉnh dung mạo. Nhân vật đứng ở gốc tọa độ, nhìn về +Z. */
export function buildSelectStage(): Area {
  const group = new THREE.Group(), rng = makeRng(71);
  // Hồ sen quanh đài, bờ đất phía sau dâng dần
  const height = (x: number, z: number): number => { const r = Math.hypot(x, z); if (r < 2.7) return 0; const bank = Math.max(0, (r - 7.5 - (z > 0 ? 6 : 0)) * 0.32); return -1.1 + Math.min(4.5, bank * (0.6 + fbm2(x * 0.25 + 9, z * 0.25, 3))) + fbm2(x * 0.6, z * 0.6, 3) * 0.35; };
  const col = new CollisionWorld(height, [{ type: 'rect', x0: -3, x1: 3, z0: -3, z1: 3 }]);
  group.add(terrain(-24, 24, -26, 14, 0.7, (x, z) => (Math.hypot(x, z) < 3 ? -1.1 : height(x, z)), () => 0, pbr({ color: 0x4d5f52, roughness: 1 }, { surface: 'cliff', moss: 1 })));
  const water = new THREE.Mesh(new THREE.CircleGeometry(20, 48).rotateX(-Math.PI / 2).translate(0, -0.5, -2), waterMaterial(0x07252c, 0x3f7fa8));
  water.renderOrder = 1; group.add(water);
  const stone = MAT.stone(0.35), pale = pbr({ color: 0x9aa39c, roughness: 0.8 }, { surface: 'rock', moss: 0.25 });
  for (const [r, y, h, m] of [[3.1, -0.42, 0.5, stone], [2.55, -0.2, 0.22, pale], [1.95, -0.09, 0.1, stone]] as const) group.add(solid(new THREE.CylinderGeometry(r, r * 1.04, h, 8).rotateY(Math.PI / 8), m, 0, y, 0));
  // Trận đồ phát sáng trên mặt đài
  const rune = new THREE.Mesh(new THREE.CircleGeometry(1.86, 64).rotateX(-Math.PI / 2).translate(0, -0.028, 0), fxMaterial(/* glsl */ `
    float ring(float r,float a,float w){ return smoothstep(w,0.,abs(r-a)); }
    void main(){ vec2 p=(vUv-.5)*2.; float r=length(p), a=atan(p.y,p.x), t=uTime*.12;
      float g=ring(r,.95,.012)+ring(r,.88,.006)+ring(r,.6,.008)+ring(r,.3,.008);
      float k=abs(fract((a+t)/6.2832*8.)-.5); g+=smoothstep(.06,.0,k)*step(.6,r)*step(r,.88)*.8;
      float q=abs(fract((a-t*1.7)/6.2832*24.)-.5); g+=smoothstep(.16,.1,q)*ring(r,.74,.045)*.8;
      vec2 s=mat2(cos(t*2.),-sin(t*2.),sin(t*2.),cos(t*2.))*p/.29; float yy=length(s)<1.?(s.x>0.||length(s-vec2(0.,.5))<.5)&&length(s+vec2(0.,.5))>.5?1.:.18:0.; g+=yy*.35;
      float glow=.75+.25*sin(uTime*1.4+r*9.); gl_FragColor=vec4(vec3(.16,.5,.95)*g*glow+vec3(.02,.09,.16)*smoothstep(1.,.2,r),1.); }`));
  rune.renderOrder = 2; group.add(rune);
  // Trăng lớn sau lưng
  const moon = new THREE.Mesh(new THREE.PlaneGeometry(26, 26), fxMaterial(/* glsl */ `
    void main(){ vec2 p=(vUv-.5)*2.6; float r=length(p); float d=smoothstep(1.,.975,r); float n=fbm2(p*2.4+3.)*.55+fbm2(p*6.)*.2; vec3 c=mix(vec3(.95,.98,1.),vec3(.62,.74,.86),smoothstep(.3,.62,n));
      gl_FragColor=vec4(c*d*.5+vec3(.18,.32,.5)*pow(max(1.3-r,0.)/1.3,2.4)*.4,1.); }`));
  moon.position.set(-8, 13.5, -58); group.add(moon);
  // Vòng nguyệt môn đá phía sau
  const arch = new THREE.TorusGeometry(2.5, 0.2, 10, 48, TAU * 0.72).rotateZ(-TAU * 0.11);
  group.add(solid(arch, pale, -3.6, 1.1, -5.2, 0.35));
  // Thác nước
  const fall = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 7, 1, 1), fxMaterial(/* glsl */ `
    void main(){ float x=vUv.x, y=vUv.y; float n=fbm2(vec2(x*14.,y*2.5+uTime*1.5))*.7+fbm2(vec2(x*34.,y*5.+uTime*2.6))*.5; float e=smoothstep(0.,.18,x)*smoothstep(1.,.82,x)*smoothstep(1.,.9,y);
      float foam=smoothstep(.22,0.,y); gl_FragColor=vec4(vec3(.3,.62,.78)*(smoothstep(.35,.95,n)*.8+.14+foam*.5)*e,1.); }`));
  fall.position.set(3.7, 2.3, -9.6); fall.rotation.y = -0.25; group.add(fall);
  const rocks: Placement[] = [];
  for (const [x, z, s] of [[1.5, -10, 1], [6.1, -9.6, 1.5], [3.9, -12.6, 2.4], [7.9, -8, 1.3], [-7.4, -8.8, 1.4], [-8, -5, 1.1], [0.2, -12.5, 1]]) rocks.push({ x, y: height(x, z) + s * 0.55, z, rot: rng() * TAU, scale: s, sy: 1.5 });
  for (let i = 0; i < 26; i++) { const a = rng() * TAU, r = 6.5 + rng() * 6, x = Math.cos(a) * r, z = Math.sin(a) * r - 2, s = 0.25 + rng() * 0.6; if (z < 3) rocks.push({ x, y: height(x, z) + s * 0.15, z, rot: rng() * TAU, scale: s }); }
  group.add(instanced(rockGeometry(4), pbr({ color: 0x66726c, roughness: 1 }, { surface: 'cliff', moss: 0.85 }), rocks));
  for (const [x, z, h, s] of [[-6.2, -5.4, 5.6, 3], [5.9, -6, 5.2, 8], [-9, -10.5, 6.4, 5]]) { const t = tree('maple', s, h); t.position.set(x, Math.max(-0.6, height(x, z)) - 0.1, z); group.add(t); }
  // Lá sen và hoa sen
  const pads: Placement[] = [], blooms: Placement[] = [], green = new THREE.Color();
  for (let i = 0; i < 46; i++) {
    const a = rng() * TAU, r = 3.7 + rng() * 4.6, x = Math.cos(a) * r, z = Math.sin(a) * r - 1, s = 0.28 + rng() * 0.42;
    if (z > 3.4 || height(x, z) > -0.55) continue;
    pads.push({ x, y: -0.46 + rng() * 0.1, z, rot: rng() * TAU, scale: s, tiltX: (rng() - 0.5) * 0.3, tiltZ: (rng() - 0.5) * 0.3, color: green.setHSL(0.36 + rng() * 0.05, 0.42, 0.3 + rng() * 0.12).clone() });
    if (rng() < 0.42) blooms.push({ x: x + 0.2, y: -0.2 + rng() * 0.2, z: z + 0.1, rot: rng() * TAU, scale: 0.17 + rng() * 0.09 });
  }
  const pad = new THREE.CircleGeometry(1, 20, 0.12, TAU - 0.24).rotateX(-Math.PI / 2), pp = pad.attributes.position;
  for (let i = 0; i < pp.count; i++) pp.setY(i, (pp.getX(i) ** 2 + pp.getZ(i) ** 2) * 0.16);
  pad.computeVertexNormals();
  group.add(instanced(pad, pbr({ color: 0xffffff, roughness: 0.55, side: THREE.DoubleSide }, { surface: 'plain' }), pads));
  const petal: number[] = [], pi: number[] = [];
  for (let k = 0; k < 14; k++) { const a = (k / 7) * TAU + (k > 6 ? 0.45 : 0), o = k > 6 ? 0.55 : 1, b = petal.length / 3; for (const [u, w, y] of [[0.1, 0, 0], [0.55, 0.3, 0.32 / o], [0.55, -0.3, 0.32 / o], [0.98, 0, 0.8 / o]]) petal.push(Math.cos(a) * u * o - Math.sin(a) * w * o, y, Math.sin(a) * u * o + Math.cos(a) * w * o); pi.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
  const lotus = new THREE.BufferGeometry(); lotus.setAttribute('position', new THREE.Float32BufferAttribute(petal, 3)); lotus.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((petal.length / 3) * 2), 2)); lotus.setIndex(pi); lotus.computeVertexNormals();
  group.add(instanced(lotus, pbr({ color: 0xf09cc0, roughness: 0.6, side: THREE.DoubleSide, emissive: 0x7a2348, emissiveIntensity: 0.5 }, { surface: 'plain' }), blooms));
  const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(4.2, 2.1, 0.65) });
  const lamps: THREE.Vector3[] = [];
  for (const sx of [-1, 1]) { const l = stoneLantern(stone, glow); l.position.set(sx * 2.25, -0.1, -0.95); l.scale.setScalar(0.8); group.add(l); lamps.push(new THREE.Vector3(sx * 2.0, 1, -0.6)); }
  group.add(distantPeaks(16, 70, 160, -18, 21));
  const leaves = new Falling(120, 0xe0762c, 0xf2a640, 0.06, 0.4, 1.3), mist = new MistCards(Array.from({ length: 9 }, (_, i) => { const a = Math.PI + (i / 8) * Math.PI; return { x: Math.cos(a) * 11, y: 0.2, z: Math.sin(a) * 9 - 2, w: 13, h: 3.4 }; }), 0x4a7390, 0.4);
  group.add(leaves.mesh, mist.group);
  const o = new THREE.Vector3();
  return {
    id: 'stage', name: '', subtitle: '', group, collision: col, spawn: { x: 0, z: 0, yaw: 0 }, shrine: null, portal: null, portalTo: null, encounters: [],
    lighting: { sunColor: 0xe6efff, sunIntensity: 2.5, sunDir: [-0.5, 0.62, 0.75], sky: 0x7ea2d8, ground: 0x2c4a48, hemi: 1.05, env: 0.75, exposure: 1.05, bloom: 0.55, fogColor: 0x16304e, fogDensity: 0.011, fogShape: [-1, 0.22, 0.5, 1.4], sunGlow: 0x0a1420, wind: 0.5 },
    sky: { top: 0x061026, mid: 0x10294c, horizon: 0x2c5878, sunColor: 0x000000, sunSize: 0.0001, stars: 1, clouds: 0.55, cloudLit: 0x4a6e98, cloudDark: 0x0c1a30 },
    lights: lamps.map((pos) => ({ pos, color: 0xffa040, intensity: 5 })), thunder: false,
    update: (_dt, _p, camera) => { leaves.update(o); mist.update(camera); moon.lookAt(camera); },
  };
}
