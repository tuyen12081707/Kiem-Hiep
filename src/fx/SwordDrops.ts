import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { fxMaterial } from '../engine/materials';

interface Drop {
  root: THREE.Group; mat: THREE.ShaderMaterial; beam: THREE.Mesh;
  state: 'free' | 'held' | 'wait' | 'fall' | 'stuck'; t: number; delay: number; fall: number;
  from: THREE.Vector3; to: THREE.Vector3; onImpact: ((p: THREE.Vector3) => void) | null;
}
const DOWN = new THREE.Vector3(0, -1, 0);

/** Pool linh kiếm dùng chung cho Vạn Kiếm Quy Tông (ngọc) và Huyết Vũ của Boss (đỏ). Mũi kiếm hướng -Y cục bộ. */
export class SwordDrops {
  private readonly pool: Drop[] = [];
  private readonly dir = new THREE.Vector3();
  constructor(scene: THREE.Scene, size = 26) {
    const blade = new THREE.CylinderGeometry(0.075, 0.001, 1.7, 4).scale(1, 1, 0.28).translate(0, 0.85, 0).toNonIndexed();
    const guard = new THREE.BoxGeometry(0.42, 0.06, 0.1).translate(0, 1.73, 0).toNonIndexed(), grip = new THREE.CylinderGeometry(0.03, 0.03, 0.36, 8).translate(0, 1.93, 0).toNonIndexed();
    const geo = mergeGeometries([blade, guard, grip]);
    const beamGeo = new THREE.CylinderGeometry(0.16, 0.02, 5, 10, 1, true).translate(0, 4, 0);
    for (let i = 0; i < size; i++) {
      const u = { uCol: { value: new THREE.Color() }, uA: { value: 1 } };
      const mat = fxMaterial(`uniform vec3 uCol; uniform float uA; void main(){ vec3 V=normalize(cameraPosition-vWPos); float f=pow(1.-abs(dot(normalize(vN),V)),1.5);
        gl_FragColor=vec4((uCol*(.75+f*1.6)+vec3(.35)*f)*uA,1.); }`, u);
      const beamMat = fxMaterial(`uniform vec3 uCol; uniform float uA; void main(){ vec3 V=normalize(cameraPosition-vWPos); float f=pow(abs(dot(normalize(vN),V)),2.); gl_FragColor=vec4(uCol*f*pow(max(1.-vUv.y,0.),1.5)*uA*1.1,1.); }`, u);
      const root = new THREE.Group(), beam = new THREE.Mesh(beamGeo, beamMat);
      root.add(new THREE.Mesh(geo, mat), beam);
      root.visible = false;
      scene.add(root);
      this.pool.push({ root, mat, beam, state: 'free', t: 0, delay: 0, fall: 0.2, from: new THREE.Vector3(), to: new THREE.Vector3(), onImpact: null });
    }
  }
  /** Lấy một thanh kiếm để tự điều khiển (giai đoạn xoay quanh người). */
  hold(color: THREE.Color): number {
    const i = this.pool.findIndex((d) => d.state === 'free');
    if (i < 0) return -1;
    const d = this.pool[i];
    d.state = 'held';
    d.root.visible = true;
    d.beam.visible = false;
    (d.mat.uniforms.uCol.value as THREE.Color).copy(color);
    d.mat.uniforms.uA.value = 1;
    return i;
  }
  pose(i: number, p: THREE.Vector3, tip: THREE.Vector3, scale = 1): void {
    const d = this.pool[i];
    if (!d || d.state !== 'held') return;
    d.root.position.copy(p);
    d.root.quaternion.setFromUnitVectors(DOWN, this.dir.copy(tip).normalize());
    d.root.scale.setScalar(scale);
  }
  /** Phóng thanh kiếm đang giữ (hoặc thanh mới nếu i < 0) từ `from` xuống `to`. */
  drop(i: number, from: THREE.Vector3, to: THREE.Vector3, delay: number, fall: number, color: THREE.Color, onImpact: (p: THREE.Vector3) => void): void {
    const idx = i >= 0 && this.pool[i].state === 'held' ? i : this.hold(color);
    if (idx < 0) { onImpact(to); return; }
    const d = this.pool[idx];
    d.state = 'wait'; d.t = 0; d.delay = delay; d.fall = fall;
    d.from.copy(from); d.to.copy(to); d.onImpact = onImpact;
    d.root.visible = i >= 0;
  }
  release(i: number): void { const d = this.pool[i]; if (d) { d.state = 'free'; d.root.visible = false; } }
  clear(): void { for (const d of this.pool) { d.state = 'free'; d.root.visible = false; d.onImpact = null; } }
  update(dt: number): void {
    for (const d of this.pool) {
      if (d.state === 'free' || d.state === 'held') continue;
      d.t += dt;
      if (d.state === 'wait' && d.t >= d.delay) { d.state = 'fall'; d.t = 0; d.root.visible = true; d.beam.visible = true; d.root.scale.setScalar(1.15); }
      if (d.state === 'fall') {
        const k = Math.min(1, d.t / d.fall);
        d.root.position.lerpVectors(d.from, d.to, k * k);
        d.root.quaternion.setFromUnitVectors(DOWN, this.dir.subVectors(d.to, d.from).normalize());
        if (k >= 1) { d.state = 'stuck'; d.t = 0; const cb = d.onImpact; d.onImpact = null; cb?.(d.to); }
      } else if (d.state === 'stuck') {
        d.mat.uniforms.uA.value = Math.max(0, 1 - d.t / 0.6);
        if (d.t > 0.6) { d.state = 'free'; d.root.visible = false; }
      }
    }
  }
}
