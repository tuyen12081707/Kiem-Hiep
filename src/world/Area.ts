import * as THREE from 'three';
import type { AreaId, EnemyKind } from '../core/types';
import type { CollisionWorld } from './Collision';
import type { Portal, Shrine } from './props';
import type { SkyPreset } from './Sky';

export interface Encounter {
  id: string;
  /** Vùng kích hoạt trận đấu. */
  x: number; z: number; r: number;
  spawns: { kind: EnemyKind; x: number; z: number }[];
  boss?: boolean;
  /** Chỉ hiện quân khi trận này đã dọn xong. */
  after?: string;
  /** Kết giới khóa lối ra trong lúc đấu Boss. */
  gate?: { x: number; z: number; hx: number; hz: number };
}
export interface LightingPreset {
  sunColor: number; sunIntensity: number; sunDir: [number, number, number];
  sky: number; ground: number; hemi: number; env: number; exposure: number; bloom: number;
  /** Chỉnh màu của khu, thiếu thì dùng mặc định. */
  tone?: import('../engine/GameEngine').Tone;
  fogColor: number; fogDensity: number; fogShape: [number, number, number, number]; sunGlow: number; wind: number;
}
export interface Area {
  id: AreaId | 'title' | 'stage' | 'town' | 'home';
  name: string;
  subtitle: string;
  group: THREE.Group;
  collision: CollisionWorld;
  spawn: { x: number; z: number; yaw: number };
  shrine: Shrine | null;
  portal: Portal | null;
  portalTo: AreaId | null;
  encounters: Encounter[];
  lighting: LightingPreset;
  sky: SkyPreset;
  /** Vị trí nguồn sáng ấm (đèn lồng) để gán cho các PointLight cố định. */
  lights: { pos: THREE.Vector3; color: number; intensity: number }[];
  thunder: boolean;
  update(dt: number, player: THREE.Vector3, camera: THREE.Vector3, blood: number): void;
}
