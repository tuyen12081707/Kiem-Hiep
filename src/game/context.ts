import type * as THREE from 'three';
import type { EventBus } from '../core/EventBus';
import type { Element, EnemyKind, HitOutcome, SkillId } from '../core/types';
import type { AudioSynth, Sfx } from '../engine/AudioSynth';
import type { CameraRig } from '../engine/CameraRig';
import type { GameEngine } from '../engine/GameEngine';
import type { InputManager } from '../engine/InputManager';
import type { CollisionWorld } from '../world/Collision';
import type { WorldBuilder } from '../world/WorldBuilder';
import type { VfxSystem } from '../fx/VfxSystem';
import type { SpellFx } from '../fx/SpellFx';
import type { SwordDrops } from '../fx/SwordDrops';
import type { CombatSystem } from '../combat/CombatSystem';
import type { Projectiles } from '../combat/Projectiles';
import type { SkillSystem } from '../combat/SkillSystem';
import type { Cave } from './Cave';
import type { Duel } from './Duel';
import type { Actor } from '../entities/Actor';
import type { Player } from '../entities/Player';
import type { Enemy } from '../entities/EnemyFactory';
import type { SpiritStones } from '../entities/SpiritStones';

export interface GameEvents {
  damage: { pos: THREE.Vector3; amount: number; multiplier: number; toPlayer: boolean; outcome: HitOutcome; critical: boolean };
  skill: { id: SkillId | 'execute' | 'boss'; name: string; element?: Element };
  danger: { actor: Actor };
  enemyDied: { enemy: Enemy };
  enemyBroken: { enemy: Enemy };
  playerDied: null;
  parry: null;
  stones: { amount: number };
  phase2: { enemy: Enemy };
  /** Vừa lên một cấp tu luyện. */
  level: { level: number };
  /** Có thêm nhiệm vụ làm xong. */
  quest: { due: number };
  notice: { text: string; tone: 'info' | 'warn' | 'gold' };
}

/** Những gì mọi thực thể và hệ thống gameplay được phép dùng. Game hiện thực interface này. */
export interface GameContext {
  readonly engine: GameEngine;
  readonly input: InputManager;
  readonly audio: AudioSynth;
  readonly cam: CameraRig;
  readonly world: WorldBuilder;
  readonly collision: CollisionWorld;
  readonly vfx: VfxSystem;
  readonly swordDrops: SwordDrops;
  readonly spells: SpellFx;
  /** Số lần đã phá đảo, địch mạnh dần theo. */
  readonly cycle: number;
  /** Trận tỷ thí qua mạng, null khi chơi đơn. */
  readonly duel: Duel | null;
  /** Bí Cảnh, đi một mình hoặc cả đội. */
  readonly cave: Cave | null;
  readonly combat: CombatSystem;
  readonly skills: SkillSystem;
  readonly projectiles: Projectiles;
  readonly stones: SpiritStones;
  readonly events: EventBus<GameEvents>;
  readonly player: Player;
  readonly enemies: Enemy[];
  readonly lockTarget: Enemy | null;
  spawnEnemy(kind: EnemyKind, x: number, z: number): Enemy;
  /** Phát hiệu ứng âm thanh, nhỏ dần theo khoảng cách tới người chơi. */
  sound(name: Sfx, at?: THREE.Vector3, vol?: number, variant?: number): void;
}
