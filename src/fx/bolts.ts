import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { fxMaterial } from '../engine/materials';

export type BoltKind = 'arrow' | 'orb' | 'knife';
const PREMUL: THREE.ShaderMaterialParameters = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
/** Hai dải chéo nhau chạy dọc hướng bay, vUv.y = 1 ở mũi. */
function streak(length: number, width: number, front: number): THREE.BufferGeometry {
  const a = new THREE.PlaneGeometry(width, length).rotateX(Math.PI / 2).translate(0, 0, front - length / 2), b = a.clone().rotateZ(Math.PI / 2);
  // rotateX đưa trục y của mặt phẳng về +z nên mũi nằm ở vUv.y = 1
  return mergeGeometries([a, b]);
}
const STREAK = /* glsl */ `uniform vec3 uCol; void main(){ float x=abs(vUv.x-.5)*2., v=clamp(vUv.y,0.,1.); float n=vn2(vec2(v*14.-uTime*22.,vUv.x*3.)); float body=(1.-smoothstep(0.,.95*v+.05,x))*v*v*(.55+n*.7), core=(1.-smoothstep(0.,.3*v+.02,x))*pow(v,3.); gl_FragColor=vec4(uCol*(body*.8+core)+vec3(core*.6),min(body*.4+core*.6,1.)*.8); }`;
const ORB = /* glsl */ `uniform vec3 uCol; void main(){ vec3 e=normalize(cameraPosition-vWPos); float f=1.-abs(dot(normalize(vN),e)); float n=fbm2(vUv*vec2(9.,6.)+vec2(uTime*1.8,-uTime*1.2)); float rim=pow(f,2.2), core=pow(1.-f,3.); float s=smoothstep(.42,.75,n); gl_FragColor=vec4(uCol*(rim*.85+.12+s*.55)+vec3(s*core*.5),.35+.5*rim); }`;
let kit: { shaft: THREE.BufferGeometry; knife: THREE.BufferGeometry; orb: THREE.BufferGeometry; tails: Record<BoltKind, THREE.BufferGeometry>; wood: THREE.Material; steel: THREE.Material } | null = null;
function build(): NonNullable<typeof kit> {
  const shaft = mergeGeometries([new THREE.CylinderGeometry(0.02, 0.02, 1.05, 5).rotateX(Math.PI / 2).translate(0, 0, -0.35).toNonIndexed(), new THREE.ConeGeometry(0.06, 0.22, 4).rotateX(Math.PI / 2).translate(0, 0, 0.18).toNonIndexed()]);
  return {
    shaft, knife: new THREE.OctahedronGeometry(0.13).scale(0.55, 0.18, 2.4), orb: new THREE.SphereGeometry(0.34, 18, 12),
    tails: { arrow: streak(3.4, 0.44, 0.34), orb: streak(1.7, 0.5, 0.1), knife: streak(1.5, 0.28, 0.24) },
    wood: new THREE.MeshStandardMaterial({ color: 0xe8dcc0, roughness: 0.5, metalness: 0.2, emissive: 0x6a5a34, emissiveIntensity: 0.6 }), steel: new THREE.MeshStandardMaterial({ color: 0xdfe7ef, roughness: 0.22, metalness: 0.9, emissive: 0x7b8fa6, emissiveIntensity: 0.5 }),
  };
}
/** Một tia đánh xa của người chơi. Dựng sẵn trong pool, đổi màu qua `tint`. */
export function buildBolt(kind: BoltKind): THREE.Group {
  const k = (kit ??= build()), g = new THREE.Group(), col = { value: new THREE.Color(1, 1, 1) };
  if (kind === 'arrow') g.add(new THREE.Mesh(k.shaft, k.wood));
  else if (kind === 'knife') g.add(new THREE.Mesh(k.knife, k.steel));
  else g.add(new THREE.Mesh(k.orb, fxMaterial(ORB, { uCol: col }, { ...PREMUL, side: THREE.FrontSide })));
  g.add(new THREE.Mesh(k.tails[kind], fxMaterial(STREAK, { uCol: col }, PREMUL)));
  g.userData.col = col.value;
  return g;
}
/** Hình và chất liệu của phi đao, dùng lại cho đao cắm đất. */
export const knifeParts = (): { geometry: THREE.BufferGeometry; material: THREE.Material } => { const k = (kit ??= build()); return { geometry: k.knife, material: k.steel }; };
export const tint = (g: THREE.Object3D, c: THREE.Color): void => { (g.userData.col as THREE.Color).copy(c); };
