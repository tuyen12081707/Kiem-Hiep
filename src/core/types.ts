/** Kiểu dữ liệu dùng chung. File này không import module nào khác để tránh phụ thuộc vòng. */

export type Element = 'kim' | 'moc' | 'thuy' | 'hoa' | 'tho';
export type Team = 'player' | 'enemy';
/** normal: đỡ/gạt được · heavy: phá giáp, đỡ thường rất đắt · danger: không thể đỡ hay gạt, chỉ né. */
export type AttackKind = 'normal' | 'heavy' | 'danger';
export type AreaId = 'bamboo' | 'temple' | 'huashan' | /** Mười màn sau Hoa Sơn, mặt bằng theo `Look.site`. */ 'wild';
export type SkillId = 'combo' | 'wave' | 'dash' | 'swords' | ArtId;
/** Thần thông tu tiên: phù lục, dẫn lôi, kiếm trận, phi hành, pháp tướng, đại thủ ấn, kiếm vực. Tiên đạo (rain, crane), Ma đạo (claw, souls), còn lại là bí kỹ của từng đường tu. */
export type ArtId = 'talisman' | 'thunder' | 'array' | 'fly' | 'dharma' | 'palm' | 'domain' | 'rain' | 'crane' | 'claw' | 'souls' | PathArtId;
/** Bí kỹ: mỗi đường tu sáu chiêu, thêm một tuyệt học Tiên và một tuyệt học Ma. */
export type PathArtId = 'shadowcut' | 'severance' | 'swordtomb' | 'starfall' | 'bloodblade'
  | 'tigerfist' | 'quake' | 'goldbell' | 'elephant' | 'bloodburst'
  | 'firelotus' | 'icelance' | 'stormcage' | 'fiveseal' | 'hellfire'
  | 'foxswarm' | 'revival' | 'azuredragon' | 'phoenix' | 'corpsebomb'
  | 'skywheel' | 'flashcut' | 'swordtide' | 'lionroar' | 'skyfall' | 'fistrain'
  | 'chainbolt' | 'tornado' | 'meteors' | 'thornbind' | 'moonwell' | 'beasttide';
/** Biến chiêu: hướng di chuyển + phím, hoặc nối sau đòn khác. */
export type MoveId = 'waveFwd' | 'waveBack' | 'waveSide' | 'dashBack' | 'comboWave' | 'airStrike' | 'dodgeStrike' | 'counter'
  | 'swordShield' | 'swordLance' | 'airWave' | 'dodgeWave' | 'comboThunder';
export type UpgradeId = 'congLuc' | 'noiLuc' | 'hoiKhi' | 'thePhach';
export type EnemyKind = 'bandit' | 'archer' | 'assassin' | 'ironPalm' | 'bloodSwordLord' | 'bloodClone'
  // Chỉ gặp ở bí cảnh. Gói tin gửi số thứ tự nên loại mới luôn thêm vào cuối
  | 'swordsman' | 'monk' | 'iceQueen' | 'shadowKing' | 'arrowSage' | 'earthSage'
  | 'spearman' | 'brute' | 'witch' | 'wraith' | 'puppet' | 'windKing' | 'ferryman' | 'snowGeneral' | 'boneLord' | 'sandQueen' | 'flameLord' | 'thunderSage' | 'demonPriest' | 'netherKing' | 'fallenGod';
export type HitOutcome = 'hit' | 'block' | 'parry' | 'evade' | 'guardBreak' | 'immune';
export type MusicMode = 'silent' | 'title' | 'explore' | 'combat' | 'boss' | 'boss2' | 'victory';

export type ClipName =
  | 'slash1' | 'slash2' | 'slash3' | 'waveCast' | 'dash' | 'dodge' | 'summon' | 'execute'
  | 'parry' | 'hurt' | 'broken' | 'death' | 'drink' | 'meditate' | 'levitate' | 'roar'
  | 'chop' | 'sweep' | 'thrust' | 'bowShot' | 'stab' | 'doubleStab'
  | 'backflip' | 'plunge' | 'retreat' | 'seal' | 'ride' | 'skyPalm'
  | 'palmLeft' | 'palmRight' | 'slam' | 'leapSlam' | 'spin';

export interface ProjectileSpec {
  type: 'dart' | 'crescent' | 'arrow' | 'orb' | 'knife';
  speed: number;
  life: number;
  count: number;
  /** Tổng góc xòe (radian) khi count > 1. */
  spread: number;
  radius: number;
  /** Bẻ hướng theo địch, radian mỗi giây. */
  turn?: number;
  /** Xuyên qua nhiều mục tiêu. */
  pierce?: boolean;
}

export interface AttackDef {
  id: string;
  clip: ClipName;
  kind: AttackKind;
  /** Giây: chuẩn bị, khung sát thương, thu chiêu. */
  windup: number;
  active: number;
  recovery: number;
  damage: number;
  posture: number;
  knockback: number;
  hitStop: number;
  /** Bán kính cộng thêm quanh lưỡi kiếm khi quét hitbox. */
  bladeRadius: number;
  /** Quãng đường lao tới (m) trong cuối windup và active. */
  lunge: number;
  /** AI chỉ ra đòn khi mục tiêu trong khoảng [minRange, range]. */
  minRange: number;
  range: number;
  weight: number;
  cooldown: number;
  aoe?: { radius: number; forward: number };
  projectile?: ProjectileSpec;
  /** Nối ngay sang đòn khác (chuỗi chiêu). */
  next?: string;
  /** Gọi nhiều vùng nổ quanh người chơi, báo trước bằng vòng đỏ. */
  storm?: { count: number; radius: number; spread: number; delay: number; damage: number };
}

export interface StrikeSpec {
  id: string;
  kind: AttackKind;
  damage: number;
  posture: number;
  knockback: number;
  hitStop: number;
  ranged: boolean;
  /** Luôn mang hệ này, bất kể kiếm ý đang dùng. */
  element?: Element;
  /** Phần sát thương hút lại thành máu. */
  leech?: number;
  /** Tia của đòn đánh thường tầm xa: được hồi nội lực, hút máu, chí mạng như đòn cận chiến, theo phần này. */
  basic?: number;
}

export interface EnemyDef {
  kind: EnemyKind;
  name: string;
  title?: string;
  element: Element;
  hp: number;
  posture: number;
  postureRegen: number;
  attack: number;
  walk: number;
  run: number;
  radius: number;
  height: number;
  scale: number;
  aggro: number;
  preferred: number;
  stones: number;
  boss: boolean;
  /** Hệ số giảm khựng khi trúng đòn: 1 = luôn khựng, 0 = bá thể. */
  flinch: number;
  attacks: AttackDef[];
  /** Còn nửa máu thì nổi giận: nhanh hơn và thêm đòn. */
  rage?: { cry: string; speed: number; attacks: AttackDef[]; /** Gọi thêm quân lúc nổi giận. */ call?: EnemyKind[] };
}
