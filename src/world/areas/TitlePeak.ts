import * as THREE from 'three';
import { fbm2, makeRng, TAU } from '../../core/math';
import { fxMaterial, pbr } from '../../engine/materials';
import type { Area } from '../Area';
import { CollisionWorld } from '../Collision';
import { CloudSea, distantPeaks, Falling, instanced, MistCards, plantedSword, rockGeometry, terrain, tree, type Placement } from '../props';

/** Cảnh nền Title Screen: thần kiếm cắm trên đỉnh núi giữa biển mây lúc bình minh. */
export function buildTitlePeak(): Area {
  const group = new THREE.Group(), rng = makeRng(33);
  const height = (x: number, z: number): number => {
    const r = Math.hypot(x, z), n = fbm2(x * 0.75 + 3, z * 0.75, 4);
    return Math.max(-50, 0.15 - Math.max(0, r - 1.1) ** 1.35 * (0.2 + n * 2.4) + (n - 0.5) * 0.7 * Math.min(1, r));
  };
  const col = new CollisionWorld(height, [{ type: 'rect', x0: -4, x1: 4, z0: -4, z1: 4 }]);
  group.add(terrain(-22, 22, -22, 22, 0.22, height, () => 0, pbr({ color: 0x7f7a70, roughness: 1 }, { surface: 'cliff', moss: 0.75 })));
  const sword = plantedSword(0x2effb0, 0.75, 2.3);
  sword.position.set(0, -0.25, 0);
  sword.rotation.set(0.06, 0.5, -0.09);
  group.add(sword);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.75, 9, 32, 1, true).translate(0, 4.4, 0), fxMaterial(/* glsl */ `
    void main(){ float n=fbm2(vec2(vUv.x*8.+uTime*.2,vUv.y*3.-uTime*.6)); vec3 V=normalize(cameraPosition-vWPos); float e=pow(abs(dot(normalize(vN),V)),2.5);
      gl_FragColor=vec4(vec3(.16,1.,.68)*pow(max(1.-vUv.y,0.),1.8)*smoothstep(.25,.85,n)*e*.5,1.); }`));
  group.add(beam);
  const rocks: Placement[] = [];
  for (let i = 0; i < 26; i++) { const a = rng() * TAU, r = 1.2 + rng() * 3.4, x = Math.cos(a) * r, z = Math.sin(a) * r, s = 0.12 + rng() * 0.4; rocks.push({ x, y: height(x, z) + s * 0.1, z, rot: rng() * TAU, scale: s }); }
  group.add(instanced(rockGeometry(2), pbr({ color: 0x7f7a70, roughness: 1 }, { surface: 'cliff', moss: 0.7 }), rocks));
  const pine = tree('pine', 8, 4.6);
  pine.position.set(-3.4, height(-3.4, -1.8) - 0.1, -1.8);
  group.add(pine);
  const sea = new CloudSea(-15, 0xffe0c4, 0x7d86ad);
  group.add(sea.mesh, distantPeaks(28, 80, 300, -26, 12));
  const petals = new Falling(170, 0xf2c9b8, 0xffe9d2, 0.06, 0.35, 1.3);
  const mist = new MistCards(Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * TAU; return { x: Math.cos(a) * 17, y: -5, z: Math.sin(a) * 17, w: 24, h: 8 }; }), 0xe9c9b8, 0.42);
  group.add(petals.mesh, mist.group);
  return {
    id: 'title', name: '', subtitle: '', group, collision: col, spawn: { x: 0, z: 0, yaw: 0 }, shrine: null, portal: null, portalTo: null, encounters: [],
    lighting: { sunColor: 0xffc592, sunIntensity: 3.4, sunDir: [-0.75, 0.3, -0.55], sky: 0xb4b8e0, ground: 0x6a5648, hemi: 0.75, env: 0.6, exposure: 1, bloom: 0.5, fogColor: 0xd9b3a4, fogDensity: 0.0052, fogShape: [-16, 0.3, 0.1, 0.6], sunGlow: 0xffa869, wind: 1 },
    sky: { top: 0x2f4a86, mid: 0xb8909c, horizon: 0xffc890, sunColor: 0xffc080, sunSize: 0.0014, stars: 0.15, clouds: 0.7, cloudLit: 0xffd9b8, cloudDark: 0x8a7aa0 },
    lights: [{ pos: new THREE.Vector3(0.6, 1.3, 0.6), color: 0x3dffb0, intensity: 2 }], thunder: false,
    update: (_dt, _p, camera) => { petals.update(new THREE.Vector3(0, 0, 0)); mist.update(camera); },
  };
}
