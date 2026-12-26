/** Phòng chụp nhân vật (chỉ chạy với `npm run dev`): dựng rig thật của game dưới ánh sáng cố định để harness chụp và đo. */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { U } from '../../src/engine/materials';
import { defaultAvatar, randomAvatar, type Avatar } from '../../src/entities/Avatar';
import { characterModel, loadCharacterModels, type ModelId } from '../../src/entities/CharacterModels';
import { CharacterRig, type RigStyle } from '../../src/entities/CharacterRig';
import { avatarStyle, ENEMY_STYLES, folkStyle } from '../../src/entities/rigStyles';
import type { ClipName } from '../../src/core/types';

const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
r.setSize(innerWidth, innerHeight);
r.shadowMap.enabled = true;
r.toneMapping = THREE.ACESFilmicToneMapping;
document.body.append(r.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x6f7c78);
scene.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.3;
U.uNear.value = 0.01; U.uFogDensity.value = 0; U.uFogShape.value.set(0, 1, 0, 0); U.uSunGlow.value.set(0, 0, 0);
const sun = new THREE.DirectionalLight(0xfff0dc, 2.1);
sun.position.set(-2.5, 4, 4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 4, bottom: -2 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
scene.add(sun, new THREE.HemisphereLight(0xcfe0ff, 0x4a4034, 0.7));
const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x59605c }));
floor.receiveShadow = true;
scene.add(floor);
const cam = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.05, 50);
let rigs: CharacterRig[] = [];

const api = {
  ready: false,
  load: (ids?: ModelId[]) => loadCharacterModels(undefined, ids),
  model: characterModel, defaultAvatar, randomAvatar,
  clear(): void { for (const x of rigs) x.dispose(); rigs = []; },
  add(style: RigStyle, x = 0, yaw = 0): number {
    const rig = new CharacterRig(style);
    rig.root.position.x = x; rig.root.rotation.y = yaw;
    rig.addTo(scene); rigs.push(rig);
    return rigs.length - 1;
  },
  hero: (a: Avatar, x = 0, yaw = 0, over: Partial<RigStyle> = {}) => api.add({ ...avatarStyle(a), ...over }, x, yaw),
  enemy: (k: keyof typeof ENEMY_STYLES, x = 0, yaw = 0) => api.add(ENEMY_STYLES[k], x, yaw),
  folk: (id: string, x = 0, yaw = 0) => api.add(folkStyle(id) as RigStyle, x, yaw),
  /** Đặt tư thế: clip tại thời điểm u (0..3) hoặc chạy với tốc độ speed. */
  pose(i: number, clip: ClipName | null, u = 1, speed = 0, time = 0.9): void {
    const g = rigs[i], m = { speed, dirX: 0, dirZ: 1, grounded: true, vy: 0, guard: false, combat: false };
    if (clip) { g.play(clip, 1, 1, 1.0001, 0.001); g.update(u, m); g.update(0, m); } else for (let k = 0; k < time * 60; k++) g.update(1 / 60, m);
    g.updateMatrices();
    for (const c of g.cloths) c.reset();
    for (let k = 0; k < 50; k++) g.updateCloth(1 / 60, 0);
  },
  shot(px: number, py: number, pz: number, tx: number, ty: number, tz: number, fov = 30): void {
    cam.fov = fov; cam.position.set(px, py, pz); cam.lookAt(tx, ty, tz); cam.updateProjectionMatrix();
    r.render(scene, cam);
  },
  /** Nền sau lưng, cho ảnh chân dung. */
  backdrop(color: number): void { scene.background = new THREE.Color(color); floor.visible = false; },
  tris: () => { r.render(scene, cam); return { tris: r.info.render.triangles, calls: r.info.render.calls }; },
  rigs: () => rigs,
};
/** Chụp chính diện khuôn mặt vào canvas 2D để bộ dò soi. */
export function portrait(a: Avatar, size = 640, yaw = 0): HTMLCanvasElement {
  api.clear(); api.hero({ ...a, hat: false, glasses: false }, 0, yaw); api.pose(0, null, 1, 0, 0.1);
  const m = characterModel(a.sex === 'f' ? 'hero_f' : 'hero_m'), y = m.headY;
  cam.aspect = 1; r.setPixelRatio(1); r.setSize(size, size, false);
  api.shot(0, y, 1.3, 0, y - 0.02, 0, 18);
  const c = document.createElement('canvas'); c.width = c.height = size; c.getContext('2d')?.drawImage(r.domElement, 0, 0, size, size);
  return c;
}
(window as unknown as { studio: typeof api }).studio = api;
api.ready = true;
