import * as THREE from 'three';
import type { AreaId } from '../core/types';
import type { GameEngine } from '../engine/GameEngine';
import { disposeTree, U } from '../engine/materials';
import type { Area } from './Area';
import { buildSelectStage } from './areas/SelectStage';
import { buildHome } from './areas/Homestead';
import { buildTitlePeak } from './areas/TitlePeak';
import { buildAncientTemple, buildBambooForest, buildHuaShan, buildTown, buildWild } from './areas/WildLands';
import type { Look } from './caveLooks';
import { Sky } from './Sky';

const BUILDERS: Record<AreaId | 'title' | 'stage' | 'town' | 'home', (look?: Look) => Area> = {
  title: buildTitlePeak, stage: buildSelectStage, bamboo: () => buildBambooForest(), temple: () => buildAncientTemple(), town: () => buildTown(), home: buildHome, huashan: () => buildHuaShan(), wild: buildWild,
};

/** Dựng, thay và dọn khu vực; gán ánh sáng, sương, bầu trời; điều khiển sấm chớp và huyết nguyệt. */
export class WorldBuilder {
  readonly sky = new Sky();
  area!: Area;
  onThunder: (distance: number) => void = () => {};
  private readonly skyScene = new THREE.Scene();
  private thunderIn = 5;
  private readonly bolt: THREE.LineSegments;
  private boltLife = 0;
  private readonly calmFog = new THREE.Color();
  private readonly calmGlow = new THREE.Color();
  private readonly calmSun = new THREE.Color();
  private readonly bloodFog = new THREE.Color(0x2c0a0e);
  private readonly bloodGlow = new THREE.Color(0x7a1408);
  private readonly bloodSun = new THREE.Color(0xff5a3c);

  constructor(private readonly engine: GameEngine) {
    engine.scene.add(this.sky.mesh);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(64 * 6), 3));
    this.bolt = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: new THREE.Color(5, 6, 10), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.bolt.frustumCulled = false;
    this.bolt.visible = false;
    engine.scene.add(this.bolt);
  }

  /** look: trời, nắng, sương riêng của một bí cảnh. */
  load(id: AreaId | 'title' | 'stage' | 'town' | 'home', look?: Look): Area {
    if (this.area) disposeTree(this.area.group);
    const a = BUILDERS[id](look);
    if (look) { a.lighting = { ...a.lighting, ...look.light }; a.sky = { ...a.sky, ...look.sky }; a.thunder = look.thunder ?? a.thunder; }
    this.area = a;
    this.engine.scene.add(a.group);
    const l = a.lighting;
    U.uFogColor.value.set(l.fogColor);
    U.uFogDensity.value = l.fogDensity;
    U.uFogShape.value.set(...l.fogShape);
    U.uSunGlow.value.set(l.sunGlow);
    U.uWind.value = l.wind;
    this.calmFog.set(l.fogColor); this.calmGlow.set(l.sunGlow); this.calmSun.set(l.sunColor);
    this.engine.setLighting({ ...l, sunDir: new THREE.Vector3(...l.sunDir) });
    this.sky.set(a.sky);
    this.engine.bloodTarget = 0;
    // Chụp bầu trời làm IBL (tạm chuyển vòm trời sang cảnh riêng)
    this.skyScene.add(this.sky.mesh);
    this.engine.captureEnvironment(this.skyScene);
    this.engine.scene.add(this.sky.mesh);
    this.assignLights(new THREE.Vector3(a.spawn.x, a.collision.heightAt(a.spawn.x, a.spawn.z), a.spawn.z), 1);
    return a;
  }
  setBloodMoon(on: boolean): void {
    this.sky.bloodTarget = on ? 1 : 0;
    this.engine.bloodTarget = on ? 1 : 0;
  }

  /** Các PointLight đầu bám theo nguồn sáng gần người chơi nhất; đèn cuối dành cho hiệu ứng. */
  private assignLights(p: THREE.Vector3, k: number): void {
    const near = [...this.area.lights].sort((a, b) => a.pos.distanceToSquared(p) - b.pos.distanceToSquared(p));
    const t = U.uTime.value;
    for (let i = 0; i < this.engine.points.length - 1; i++) {
      const light = this.engine.points[i], src = near[i];
      if (!src) { light.intensity = 0; continue; }
      if (light.position.distanceToSquared(src.pos) > 0.01) {
        light.intensity += (0 - light.intensity) * Math.min(1, k * 3);
        if (light.intensity < 0.4 || k >= 1) { light.position.copy(src.pos); light.color.set(src.color); }
      } else {
        const flick = 0.88 + 0.12 * Math.sin(t * 7 + i * 2.1) * Math.sin(t * 11.7 + i);
        light.intensity += (src.intensity * flick - light.intensity) * Math.min(1, k * 2);
      }
    }
  }
  private strikeBolt(): void {
    const a = Math.random() * Math.PI * 2, r = 130 + Math.random() * 110;
    let x = Math.sin(a) * r, y = 95, z = Math.cos(a) * r;
    const p = this.bolt.geometry.attributes.position as THREE.BufferAttribute;
    let i = 0;
    const seg = (ax: number, ay: number, az: number, bx: number, by: number, bz: number): void => { if (i < 127) { p.setXYZ(i++, ax, ay, az); p.setXYZ(i++, bx, by, bz); } };
    for (let s = 0; s < 26; s++) {
      const nx = x + (Math.random() - 0.5) * 11, ny = y - 4.6, nz = z + (Math.random() - 0.5) * 11;
      seg(x, y, z, nx, ny, nz);
      if (Math.random() < 0.3) { const bx = nx + (Math.random() - 0.5) * 24, bz = nz + (Math.random() - 0.5) * 24; seg(nx, ny, nz, bx, ny - 9, bz); }
      x = nx; y = ny; z = nz;
    }
    this.bolt.geometry.setDrawRange(0, i);
    p.needsUpdate = true;
    this.boltLife = 0.32;
    this.flash(1);
    this.onThunder(r);
  }
  flash(v: number): void {
    this.sky.flash(v);
    this.engine.lightFlash(this.sky.blood > 0.5 ? 0xff8070 : 0xbcd0ff, v * 1.1);
  }

  update(dt: number, player: THREE.Vector3, camera: THREE.Vector3): void {
    this.sky.update(dt);
    const b = this.sky.blood;
    U.uFogColor.value.copy(this.calmFog).lerp(this.bloodFog, b);
    U.uSunGlow.value.copy(this.calmGlow).lerp(this.bloodGlow, b);
    this.engine.sun.color.copy(this.calmSun).lerp(this.bloodSun, b);
    this.area.update(dt, player, camera, b);
    this.assignLights(player, dt * 4);
    if (this.area.thunder) {
      this.thunderIn -= dt * (1 + b);
      if (this.thunderIn <= 0) { this.thunderIn = 4 + Math.random() * 8; this.strikeBolt(); }
    }
    this.boltLife -= dt;
    this.bolt.visible = this.boltLife > 0 && Math.sin(this.boltLife * 70) > -0.4;
  }
}
