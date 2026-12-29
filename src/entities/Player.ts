import * as THREE from 'three';
import type { ArmsDef } from '../core/arms';
import { armsOf } from '../core/heroArts';
import { buildMods, CRIT_BASE, newBuild, rootBonus, type Build, type Mods, type TalentId } from '../core/build';
import { ARMS_ART, COUNTER, COUNTERS, ART, ART_IDS, type Loadout, type SlotArt, CANCEL, COMBAT, ELEMENTS, ELEMENT_INFO, MEDITATE, MOVE, PLAYER, PLAYER_EXECUTE, POWER, REALM, REALMS, SKILLS, UPGRADES, UPGRADE_IDS } from '../core/balance';
import { clamp, clamp01, damp, wrapAngle } from '../core/math';
import { insight, LEVEL, levelOf, masteryExtra, masteryHaste, masteryPower, rankOf, stepOf } from '../core/level';
import { act, fits, heroMods, HOLD_KEYS, newHoldings, riseBlock, type Act, type Hero, type Holdings, type Reply } from '../core/hero';
import type { ArtId, Element, SkillId, UpgradeId } from '../core/types';
import { questsReady } from '../core/quests';
import { hotColor } from '../combat/ArtSystem';
import { canCancelAttack, nextParryWindow, pickMove, type GuardInput } from '../combat/formulas';
import { SLOTS, type Action } from '../engine/InputManager';
import type { Progress } from '../engine/SaveStore';
import { JADE } from '../fx/VfxSystem';
import type { GameContext } from '../game/context';
import { PK } from '../net/wire';
import { Actor } from './Actor';
import { defaultAvatar, type Avatar } from './Avatar';
import { ensureModel, hasModel } from './CharacterModels';
import { CharacterRig, type RigStyle } from './CharacterRig';
import { avatarStyle } from './rigStyles';

type State = 'free' | 'dodge' | 'cast' | 'drink' | 'meditate' | 'levitate' | 'fly';
const BELL = new THREE.Color(1.05, 0.62, 0.14);

/** Người chơi: điều khiển, cảnh giới, tu luyện và phòng thủ. */
export class Player extends Actor {
  stones = 0;
  realm = 0;
  readonly upgrades: Record<UpgradeId, number> = { congLuc: 0, noiLuc: 0, hoiKhi: 0, thePhach: 0 };
  readonly skills = new Set<SkillId>(['combo']);
  mp = 1; maxMp = 1; mpRegen = 1;
  skillPower = 1;
  attackSpeed = 1;
  mpOnHit: number = PLAYER.mpOnHit;
  potions: number = PLAYER.potions;
  guarding = false;
  state: State = 'free';
  private stateT = 0;
  private armor = false;
  private readonly velocity = new THREE.Vector2();
  readonly wish = new THREE.Vector2();
  private airJumps = 0;
  private dodgeCd = 0;
  private dodgeYaw = 0;
  private dodgeMoved = 0;
  private sinceDodge = 9;
  private sincePress = 99;
  private parryWindow: number = COMBAT.parryWindow;
  private parryOk = false;
  private drank = false;
  private evadeCd = 0;
  /** Thời gian đã ngồi thiền, để hồi phục tăng dần. */
  private zenT = 0;
  private zenFull = false;
  private executeTarget: Actor | null = null;
  /** Linh quang hộ thể còn lại, và thời gian chờ trước khi tự hồi. */
  shield = 0; maxShield = 0;
  /** Chuông vàng của Kim Chung Hộ Thể, chịu đòn trước mọi thứ. */
  bell = 0;
  private bellT = 0;
  private shieldWait = 0;
  /** Còn lượt Nguyên Anh tái sinh. */
  rebirth = false;
  costMul = 1;
  cooldownMul = 1;
  /** Độ cao khi ngự kiếm. */
  private altitude = 0;
  private board = -1;
  /** Điểm camera nhìn theo: gồm cả độ cao khi bay. */
  readonly focus = new THREE.Vector3();

  constructor(ctx: GameContext) {
    super(ctx, avatarStyle(defaultAvatar()), 'player', PLAYER.radius, PLAYER.height, JADE);
    this.setElement('moc');
    this.recompute(true);
  }

  // ───────────── Tu luyện ─────────────
  readonly build: Build = newBuild();
  mods: Mods = buildMods(this.build);
  /** Số lần ngộ đạo còn nợ: mỗi lần đột phá được chọn một thiên phú. */
  get talentsOwed(): number { return this.realm - this.build.talents.length; }
  /** Tu vi, túi đồ, đạo, động phủ, linh thú, pháp bảo. */
  hold: Holdings = newHoldings();
  /** Chúc phúc tạm trong một lượt leo tháp hay bí cảnh. */
  boons: Partial<Mods>[] = [];
  /** Báo mỗi việc vừa ghi vào sổ, để gửi lên máy chủ. */
  onAct: ((a: Act, now: number) => void) | null = null;
  /** Giờ ghi sổ, theo đồng hồ máy chủ khi có. */
  clock: () => number = Date.now;
  hero(): Hero { return { ...this.build, ...this.hold, stones: this.stones, realm: this.realm, upgrades: this.upgrades, skills: [...this.skills], carried: this.carried, tower: this.tower, cycle: this.cycle }; }
  tower = 0; cycle = 0;
  /** Số phần thưởng nhiệm vụ đang chờ nhận. */
  due = 0;
  /** Cửa duy nhất làm đổi sổ tu sĩ. */
  do(a: Act): Reply {
    const h = structuredClone(this.hero()), now = this.clock(), r = act(h, a, now), was = this.level, realm = this.realm;
    if (!r.ok) return r;
    this.adopt(h, a.t === 'rise');
    this.onAct?.(a, now);
    if (this.level > was && this.realm === realm) this.ctx.events.emit('level', { level: this.level });
    const due = questsReady(h, now);
    if (due > this.due && a.t !== 'claim') this.ctx.events.emit('quest', { due });
    this.due = due;
    return r;
  }
  /** Nhặt Linh Thạch: như act({ t: 'got' }) nhưng không phải tính lại chỉ số cho từng viên. */
  earn(n: number): void { this.stones = Math.min(1e7, this.stones + n); this.hold.owe = Math.max(0, this.hold.owe - n); const now = this.clock(); this.hold.seen = Math.max(this.hold.seen, now); this.onAct?.({ t: 'got', n }, now); }
  /** Nhận nguyên trạng thái sổ. */
  adopt(h: Hero, refill = false): void {
    this.stones = h.stones; this.realm = h.realm; this.tower = h.tower; this.cycle = h.cycle;
    Object.assign(this.upgrades, h.upgrades);
    this.skills.clear(); for (const s of h.skills) this.skills.add(s);
    this.carried = [...h.carried];
    Object.assign(this.build, { path: h.path, roots: h.roots, talents: h.talents, seed: h.seed, pills: h.pills, name: h.name });
    this.hold = Object.fromEntries(HOLD_KEYS.map((k) => [k, h[k]])) as unknown as Holdings;
    if (refill) this.rebirth = this.realm >= REALM.rebirth;
    this.recompute(refill);
  }
  pickTalent(id: TalentId): boolean { return this.do({ t: 'talent', id }).ok; }
  buyPill(): boolean { return this.do({ t: 'pill' }).ok; }
  /** Hệ số sát thương theo linh căn, lúc nguy kịch và chí mạng. */
  strikeBonus(e: Element): { mul: number; crit: boolean } {
    const m = this.mods, crit = m.crit > 0 && Math.random() < m.crit;
    return { crit, mul: (this.ctx.cave?.zeal ?? 1) * (1 + rootBonus(this.build.roots, e, m.root)) * (this.hp < this.maxHp * 0.3 ? 1 + m.desperate : 1) * (crit ? 1 + CRIT_BASE + m.critDmg : 1) };
  }
  /** Thiền lâu thì thêm tu vi, ghi sổ mười giây một lần. */
  private sat = 0;
  sitting(dt: number): void { if (this.ctx.duel || (this.sat += dt) < 10) return; this.sat -= 10; this.do({ t: 'sit', s: 10 }); }
  recompute(refill = false): void {
    const m = this.mods = heroMods(this.build, this.hold, Date.now(), this.boons), r = REALMS[this.realm].mul * (1 + LEVEL.stat * (stepOf(this.realm, this.hold.tu) - 1)), u = this.upgrades, hpFrac = this.maxHp > 1 ? this.hp / this.maxHp : 1;
    this.maxHp = Math.round((PLAYER.hp + UPGRADES.thePhach.per * u.thePhach) * r * (1 + m.hp));
    this.maxMp = Math.round((PLAYER.mp + UPGRADES.noiLuc.per * u.noiLuc) * (1 + (r - 1) * 0.6) * (1 + m.mp));
    this.maxPosture = PLAYER.posture + 8 * u.thePhach;
    this.attackPower = PLAYER.attack * (1 + UPGRADES.congLuc.per * u.congLuc) * r * (1 + m.attack);
    this.skillPower = (1 + 0.08 * u.noiLuc) * (this.realm >= REALM.immortal ? POWER.immortalPower : 1) * (1 + m.skill);
    this.costMul = this.realm >= REALM.immortal ? POWER.immortalCost : 1;
    this.cooldownMul = (this.realm >= REALM.haste ? POWER.haste : 1) * (1 - m.cooldown);
    this.maxShield = this.realm >= REALM.shield ? Math.round(this.maxHp * POWER.shield.fraction) : 0;
    this.shield = refill ? this.maxShield : Math.min(this.shield, this.maxShield);
    this.mpRegen = PLAYER.mpRegen * (1 + UPGRADES.hoiKhi.per * u.hoiKhi) * r * (1 + m.regen);
    this.postureRegen = PLAYER.postureRegen * (1 + UPGRADES.hoiKhi.per * u.hoiKhi);
    this.attackSpeed = 1 + Math.min(this.realm, 5) * 0.05 + m.haste;
    if (refill) { this.hp = this.maxHp; this.mp = this.maxMp; }
    else { this.hp = Math.min(this.maxHp, Math.max(1, Math.round(this.maxHp * hpFrac))); this.mp = Math.min(this.mp, this.maxMp); }
  }
  get totalUpgrades(): number { return UPGRADE_IDS.reduce((s, id) => s + this.upgrades[id], 0); }
  buyUpgrade(id: UpgradeId): boolean { return this.do({ t: 'up', id }).ok; }
  get riseBlock(): string | null { return riseBlock({ realm: this.realm, upgrades: this.upgrades, stones: this.stones, tu: this.hold.tu }); }
  canBreakthrough(): boolean { return this.riseBlock === null; }
  breakthrough(): boolean { return this.do({ t: 'rise' }).ok; }
  /** Cấp tu luyện, 1 tới 100. */
  get level(): number { return levelOf({ realm: this.realm, tu: this.hold.tu }); }
  /** Điểm ngộ tính còn dư để luyện chiêu. */
  get insight(): number { return insight({ realm: this.realm, tu: this.hold.tu, arts: this.hold.arts }); }
  rank(id: SkillId): number { return rankOf(this.hold.arts, id); }
  /** Uy lực tuyệt kỹ đã nhân trọng của chiêu. */
  powerOf(id: SkillId): number { return this.skillPower * masteryPower(this.rank(id)) * (id === 'wave' ? this.ctx.skills.arms.boost : 1); }
  hasteOf(id: SkillId): number { return this.cooldownMul * masteryHaste(this.rank(id)); }
  extraOf(id: SkillId): number { return masteryExtra(this.rank(id)); }
  /** Thần thông đang mang theo. */
  carried: Loadout = [null, null, null, null];
  /** Đang dạo trong Tiên Thành: dùng được mọi thần thông đã học. */
  roaming = false;
  ready(id: SkillId): boolean { return this.skills.has(id) && (!ART_IDS.includes(id as ArtId) || (this.roaming ? fits({ path: this.build.path, dao: this.hold.dao }, id) : id === 'fly' || this.carried.includes(id as SlotArt))); }
  /** Mang theo hoặc cất đi. Trả về false nếu tay đã đầy. */
  carry(id: ArtId): boolean { return this.do({ t: 'carry', id }).ok; }
  canLearn(id: SkillId): boolean { const s = SKILLS[id]; return !this.skills.has(id) && s.cost > 0 && this.stones >= s.cost && this.realm >= s.realm && fits({ path: this.build.path, dao: this.hold.dao }, id); }
  learn(id: SkillId): boolean { return this.do({ t: 'learn', id }).ok; }
  /** Binh khí và chiêu Q đi theo nhân vật đã chọn. */
  arms: ArmsDef = armsOf(0);
  /** Đổi diện mạo. faceOnly chỉ nắn lưới mặt nên kéo thanh trượt vẫn mượt. */
  setAvatar(a: Avatar, faceOnly = false): void {
    if (faceOnly) { this.rig.applyFace(a.face); return; }
    this.arms = armsOf(a.hero);
    // Mẫu của nhân vật này chưa nạp: giữ hình cũ tới khi tải xong, tải hỏng thì mặc tạm mẫu có sẵn
    const style = avatarStyle(a), turn = ++this.dressing, wear = (): void => { if (turn === this.dressing) this.dressUp(style); };
    if (hasModel(style.model)) wear(); else void ensureModel(style.model).then(wear);
  }
  private dressing = 0;
  private dressUp(style: RigStyle): void {
    const old = this.rig, next = new CharacterRig(style);
    next.setVisible(old.root.visible);
    this.replaceRig(next);
    this.setElement(this.element);
  }
  loadFrom(p: Progress): void {
    this.setAvatar(p.avatar);
    this.stones = p.stones;
    this.realm = p.realm;
    Object.assign(this.build, { path: p.path, roots: { els: [...p.roots.els], odd: p.roots.odd }, talents: [...p.talents], seed: p.seed, pills: p.pills, name: p.name });
    Object.assign(this.upgrades, p.upgrades);
    this.skills.clear();
    for (const s of p.skills) this.skills.add(s);
    this.carried = [...p.carried]; this.tower = p.tower; this.cycle = p.cycle; this.boons = [];
    this.hold = structuredClone(Object.fromEntries(HOLD_KEYS.map((k) => [k, p[k]]))) as unknown as Holdings;
    this.revive();
  }
  /** Nạp lại linh tửu và lượt tái sinh. */
  restock(): void { this.potions = PLAYER.potions + buildMods(this.build).potions; this.rebirth = this.realm >= REALM.rebirth; }
  revive(): void {
    this.alive = true;
    this.state = 'free';
    this.attack = null;
    this.brokenT = this.hurtT = this.invuln = this.sore = this.posture = 0;
    this.restock();
    this.stow();
    this.velocity.set(0, 0);
    this.rig.stop(0.01);
    this.rig.dissolve.value = 0;
    this.trail.clear();
    this.recompute(true);
  }
  setElement(e: Element): void {
    this.element = e;
    this.rig.bladeMaterial.emissive.set(ELEMENT_INFO[e].color);
    this.trail.setColor(hotColor(e), 0.85);
  }
  gainMp(v: number): void { this.mp = Math.min(this.maxMp, this.mp + v); }

  // ───────────── Phòng thủ ─────────────
  guardInfo(from: THREE.Vector3): Omit<GuardInput, 'kind'> {
    // Thính Phong Kiếm: trong nhịp lắng nghe, đòn nào gạt được thì tự gạt
    if (this.ctx.skills.hero.listening) return { invulnerable: this.invuln > 0, guarding: true, sincePress: 0, parryWindow: 1, angle: 0, canGuard: true };
    const canGuard = this.brokenT <= 0 && this.hurtT <= 0 && (this.state === 'free' || this.state === 'meditate') && (!this.attack || this.attack.phase !== 'active') && this.attack?.def.id !== 'execute';
    return { invulnerable: this.invuln > 0 || this.attack?.def.id === 'execute', guarding: this.guarding, sincePress: this.sincePress, parryWindow: this.parryWindow, angle: wrapAngle(this.yawTo(from) - this.yaw), canGuard };
  }
  /** Còn được phản kích bao lâu nữa, giây. */
  riposteT = 0;
  /** Vừa đỡ được một đòn: mở cửa phản kích, sáng dưới chân để biết. Võ đài không dùng vì đối thủ thật không kịp thấy. */
  openCounter(time: number): void {
    if (this.ctx.duel || !this.alive) return;
    if (this.riposteT <= 0) { this.ctx.vfx.ring(this.pos.x, this.pos.y + 0.04, this.pos.z, 1.35, RIPOSTE, time); this.ctx.vfx.aura(this.pos, RIPOSTE, 4, 0.8, true); }
    this.riposteT = Math.max(this.riposteT, time);
  }
  onParry(src: Actor): void {
    this.parryOk = true;
    this.sincePress = 99;
    this.posture = Math.max(0, this.posture - 14);
    this.gainMp(COMBAT.parryMpGain);
    this.invuln = Math.max(this.invuln, 0.12);
    this.yaw = this.yawTo(src.pos);
    this.rig.playFor('parry', 0.3);
    this.ctx.skills.arms.onParry();
    this.ctx.skills.hero.answer();
  }
  /** Nhát chém đang vung chém rơi được tên bắn tới trước mặt. */
  private cutShots(): void {
    const { projectiles, vfx } = this.ctx, f = COUNTER.cut, at = projectiles.deflect(this.pos.x + Math.sin(this.yaw) * f, this.pos.z + Math.cos(this.yaw) * f, f, 'dart');
    if (!at) return;
    vfx.sparks(at, RIPOSTE, 14, 6);
    this.ctx.sound('block', at, 0.8);
    this.gainMp(2);
    this.openCounter(COUNTER.block);
  }
  /** Né sát nút: thưởng một nhịp chậm và chút nội lực. */
  onEvade(src: Actor): void {
    if (this.evadeCd > 0 || (this.state !== 'dodge' && !this.ctx.skills.dashing && !this.ctx.skills.moves.busy)) return;
    this.evadeCd = 0.6;
    this.gainMp(5);
    this.ctx.engine.slowMotion(0.22, 0.4);
    this.ctx.vfx.ghost(this.rig, JADE, 0.45);
    this.ctx.events.emit('damage', { pos: this.center(), amount: 0, multiplier: 1, toPlayer: true, outcome: 'evade', critical: src.team === 'enemy' });
  }
  onBroken(): void {
    this.posture = 0;
    this.brokenT = COMBAT.playerBrokenTime;
    this.interrupt();
    this.rig.playFor('broken', COMBAT.playerBrokenTime);
    this.ctx.events.emit('notice', { text: 'Thế thủ đã vỡ!', tone: 'warn' });
  }
  raiseBell(part: number, time: number): void { this.bell = Math.round(this.maxHp * part); this.bellT = time; }
  /** Bốn phím bí kỹ của đường tu đang theo: ba chiêu chung của đường, phím cuối là tuyệt học theo đạo. */
  /** Hệ khắc kẻ địch đang khóa hoặc gần nhất, null là quanh đây không có ai. */
  get edge(): Element | null {
    const { lockTarget, enemies } = this.ctx;
    let foe = lockTarget?.alive ? lockTarget : null, d = 16;
    if (!foe) for (const e of enemies) { const k = this.distTo(e.pos); if (e.alive && e.alerted && k < d) { d = k; foe = e; } }
    return foe ? (ELEMENTS.find((e) => COUNTERS[e] === foe.element) ?? null) : null;
  }
  /** Đổi hệ kiếm ý. */
  shift(e: Element): void { this.setElement(e); this.ctx.sound('ui'); this.ctx.vfx.aura(this.pos, new THREE.Color(ELEMENT_INFO[e].color), 16, 0.7, true); }
  /** Hộ thể chịu đòn trước; hết máu mà còn Nguyên Anh thì sống lại tại chỗ. */
  override limitDamage(d: number, src: Actor | null = null): number {
    if (this.ctx.skills.aides.block(src)) { this.spared = true; this.invuln = Math.max(this.invuln, COMBAT.hurtInvuln); return 0; }
    this.shieldWait = POWER.shield.delay;
    d = Math.max(1, Math.round(d * (1 - this.mods.reduce) * (this.ctx.cave?.guard ?? 1) * (this.ctx.skills.arms.ramming ? 1 - ARMS_ART.trong.charge.reduce : this.solid ? 1 - ARMS_ART.trong.reduce : 1)));
    if (this.bell > 0) {
      const a = Math.min(this.bell, d);
      this.bell -= a; d -= a;
      this.ctx.spells.dome(this.pos.x, this.pos.y + 0.9, this.pos.z, 1.6, BELL, 0.35); this.ctx.sound('gong', undefined, 0.35);
      if (this.bell <= 0) { this.ctx.sound('guardBreak', undefined, 0.5); this.ctx.vfx.sparks(this.center(), BELL, 26, 8); }
      if (d <= 0) return 0;
    }
    if (this.shield > 0) {
      const a = Math.min(this.shield, d), c = hotColor(this.element);
      this.shield -= a;
      d -= a;
      this.ctx.spells.dome(this.pos.x, this.pos.y + this.liftY + 0.9, this.pos.z, 1.25, c, this.shield > 0 ? 0.35 : 0.6);
      if (this.shield <= 0) { this.ctx.sound('guardBreak', undefined, 0.5); this.ctx.vfx.sparks(this.center(), c, 24, 7); }
    }
    if (d < this.hp || !this.rebirth) return d;
    this.rebirth = false;
    this.invuln = 2;
    this.ctx.spells.pillar(this.pos.x, this.pos.y, this.pos.z, 1.6, 12, REBORN, 1.2);
    this.ctx.vfx.ring(this.pos.x, this.pos.y, this.pos.z, 6, REBORN, 0.9);
    this.ctx.vfx.aura(this.pos, REBORN, 70, 2.4, true);
    this.ctx.sound('breakthrough');
    this.ctx.engine.slowMotion(0.7, 0.3);
    this.ctx.events.emit('notice', { text: 'Nguyên Anh tái sinh', tone: 'gold' });
    return this.hp - Math.round(this.maxHp * POWER.rebirthHp);
  }
  /** Bá thể của trọng khí: đang vung thì đòn thường không làm khựng. */
  private get solid(): boolean { return this.arms.id === 'trong' && (this.attack !== null || this.ctx.skills.arms.ramming); }
  /** Tỷ thí: còn đau vì đòn vừa trúng, giây. */
  sore = 0;
  /** Người đang bị mình khóa trong trận tỷ thí. */
  private get prey(): Actor | null { const { duel, lockTarget } = this.ctx; return duel && lockTarget?.alive && lockTarget.remote ? lockTarget : null; }
  private get hunting(): boolean {
    const { prey, wish } = this;
    if (!prey || this.arms.shots || wish.lengthSq() < 0.01) return false;
    const d = this.distTo(prey.pos);
    return d > 2.2 && d < 14 && Math.abs(wrapAngle(this.yawTo(prey.pos) - Math.atan2(wish.x, wish.y))) < 0.9;
  }
  /** Người thật không đứng yên chờ chém: nhát cận chiến xoay và lướt theo người ta cho tới lúc lưỡi kiếm quét xong. */
  private cling(dt: number): void {
    const a = this.attack, { prey } = this, c = PK.cling;
    if (!a || !prey || a.phase === 'recovery' || !a.def.lunge || a.def.aoe || a.def.projectile || this.arms.shots || a.def.id === 'execute') return;
    const d = this.distTo(prey.pos), gap = this.radius + prey.radius + this.arms.gap;
    if (d > c.within + this.arms.gap) return;
    this.turnTo(this.yawTo(prey.pos), PLAYER.turn, dt);
    const step = Math.min(d - gap, c.speed * dt, c.far - (a.clung ?? 0));
    if (step <= 0 || !this.grounded) return;
    a.clung = (a.clung ?? 0) + step;
    this.moveBy(Math.sin(this.yaw) * step, Math.cos(this.yaw) * step);
  }
  /** Đòn vừa rồi có vật chặn thay, không bị khựng. */
  private spared = false;
  onHurt(_from: THREE.Vector3, _damage: number, heavy: boolean): void {
    if (this.spared) { this.spared = false; return; }
    // Tỷ thí: đòn dồn dập vẫn trúng nhưng nhẹ tay và không làm khựng thêm (Duel.strike), để người đánh không thấy đòn mình cứ trượt
    if (this.ctx.duel) { this.ctx.sound('hurt'); if (this.sore > 0) return; this.sore = COMBAT.hurtInvuln; }
    else { this.invuln = Math.max(this.invuln, COMBAT.hurtInvuln); this.ctx.sound('hurt'); }
    if ((this.armor || this.solid || (this.mods.steady > 0 && this.attack)) && !heavy) return;
    this.interrupt();
    this.hurtT = COMBAT.hurtTime * (heavy ? 1.35 : 1);
    this.rig.playFor('hurt', this.hurtT + 0.1);
  }
  private interrupt(): void {
    this.land();
    this.attack = null;
    this.state = 'free';
    this.armor = false;
    this.guarding = false;
    this.executeTarget = null;
    this.gravityScale = 1;
    this.ctx.skills.interrupt();
  }
  onDeath(): void {
    this.interrupt();
    this.rig.playFor('death', 1.6, true);
    this.ctx.sound('death');
    this.ctx.engine.slowMotion(1.2, 0.35);
    this.ctx.events.emit('playerDied', null);
  }

  // ───────────── Hành động ─────────────
  beginCast(time: number, armor = false): void {
    this.land();
    this.cancelAttack();
    this.state = 'cast';
    this.stateT = time;
    this.armor = armor;
    this.guarding = false;
  }
  // ───────────── Ngự kiếm phi hành ─────────────
  private startFly(): void {
    const { spells, vfx, cam } = this.ctx, c = hotColor(this.element);
    if (!this.ctx.skills.takeOff()) return;
    this.endAction();
    this.ctx.skills.clearQueue();
    this.state = 'fly';
    this.altitude = ART.fly.height;
    this.rig.lift = 0;
    this.rig.play('ride', 0.3, 0.3, 0.3, 0.2);
    this.rig.playFor('ride', 0.9, true, 0.2);
    this.board = spells.take(c);
    vfx.ring(this.pos.x, this.pos.y, this.pos.z, 2.4, c, 0.5);
    vfx.dust(this.pos.x, this.pos.y, this.pos.z, 18, 2.4, DUST2, 0.35);
    spells.pillar(this.pos.x, this.pos.y, this.pos.z, 0.8, 5, c, 0.5);
    this.ctx.sound('summon', undefined, 0.5);
    this.ctx.sound('dash');
    cam.kick(8);
  }
  private stow(): void { if (this.board >= 0) this.ctx.spells.drop(this.board); this.board = -1; this.rig.lift = 0; this.rig.bank = 0; }
  /** Rời kiếm tại độ cao hiện tại rồi rơi xuống tự nhiên. */
  land(): void {
    if (this.state !== 'fly') return;
    const h = this.liftY;
    this.stow();
    this.state = 'free';
    this.pos.y += h; this.prev.y += h;
    this.vy = 0;
    this.grounded = h < 0.05;
    this.airJumps = PLAYER.airJumps;
    this.rig.stop(0.001);
  }
  private tickFly(dt: number, wishYaw: number, moving: boolean): void {
    const { input, vfx } = this.ctx, a = ART.fly, c = hotColor(this.element);
    this.mp -= ((this.loco.combat ? a.combatDrain : a.drain) + this.mpRegen) * this.costMul * dt;
    if (this.mp <= 0) { this.mp = 0; this.land(); this.ctx.events.emit('notice', { text: 'Nội lực cạn, không giữ được phi kiếm', tone: 'warn' }); return; }
    this.ctx.cam.pull(1.2, 0.2);
    this.altitude = clamp(this.altitude + ((input.isHeld('up') ? 1 : 0) - (input.isHeld('guard') ? 1 : 0)) * a.climb * dt, a.min, a.max);
    this.rig.lift = damp(this.rig.lift, this.altitude, 5, dt);
    const turn = wrapAngle(wishYaw - this.yaw);
    this.rig.bank = damp(this.rig.bank, moving ? clamp(-turn * 0.7, -0.45, 0.45) : 0, 6, dt);
    if (this.velocity.length() > 3) {
      const s = Math.sin(this.yaw), k = Math.cos(this.yaw), y = this.pos.y + this.liftY;
      vfx.particle(this.pos.x - s * 1.3 + (Math.random() - 0.5) * 0.3, y, this.pos.z - k * 1.3 + (Math.random() - 0.5) * 0.3, 0, 0.2, 0, c, 0.07, 0.7, 0, 1, true, 1.5);
    }
  }
  override interpolate(alpha: number, dt: number): void {
    super.interpolate(alpha, dt);
    const lift = this.liftY, y = this.renderPos.y + lift, yaw = this.rig.root.rotation.y, s = Math.sin(yaw), c = Math.cos(yaw);
    this.focus.copy(this.renderPos).setY(this.state === 'fly' ? y - 0.75 : this.renderPos.y);
    if (this.board < 0) return;
    // Thân kiếm nằm ngang dưới chân, chuôi ở phía sau
    BOARD_TIP.set(s, Math.sin(this.rig.bank) * 0.1 - 0.02, c);
    BOARD_POS.set(this.renderPos.x + s * 1.75, y - 0.045, this.renderPos.z + c * 1.75);
    this.ctx.spells.pose(this.board, BOARD_POS, BOARD_TIP, 1.9 * clamp01(this.rig.lift / 0.6));
  }
  override place(x: number, z: number, yaw: number): void { this.stow(); if (this.state === 'fly') { this.state = 'free'; this.rig.stop(0.001); } super.place(x, z, yaw); }

  setMeditate(on: boolean): void {
    if (on) { this.cancelAttack(); this.state = 'meditate'; this.velocity.set(0, 0); this.rig.playFor('meditate', 1.4, true, 0.3); }
    else if (this.state === 'meditate') { this.state = 'free'; this.rig.stop(0.35); }
  }
  /** Tự xoay về mục tiêu hợp lý gần nhất khi ra đòn. */
  /** Mục tiêu do treo máy chọn: vừa chạy vòng vừa ra chiêu thì chiêu vẫn bay về địch, không theo hướng chạy. */
  quarry: Actor | null = null;
  aimAssist(range: number, toward?: number, cone = 0.95): Actor | null {
    const lock = this.ctx.lockTarget ?? this.quarry;
    if (lock?.alive) { this.yaw = this.yawTo(lock.pos); return lock; }
    const want = toward ?? (this.wish.lengthSq() > 0.01 ? Math.atan2(this.wish.x, this.wish.y) : this.yaw);
    let best: Actor | null = null, score = Infinity;
    for (const e of this.ctx.enemies) {
      if (!e.alive || e.stealth > 0.5) continue;
      const d = this.distTo(e.pos), a = Math.abs(wrapAngle(this.yawTo(e.pos) - want));
      if (d > range + e.radius || a > (d < 2.4 ? Math.max(1.7, cone) : cone)) continue;
      const s = d + a * 2.5;
      if (s < score) { score = s; best = e; }
    }
    this.yaw = best ? this.yawTo(best.pos) : want;
    return best;
  }
  protected override limitLunge(d: number): number {
    for (const e of this.ctx.enemies) {
      if (!e.alive) continue;
      const dist = this.distTo(e.pos), gap = this.radius + e.radius + this.arms.gap;
      if (dist < gap + d && Math.abs(wrapAngle(this.yawTo(e.pos) - this.yaw)) < 0.8) return Math.max(0, dist - gap);
    }
    return d;
  }
  private findExecutable(): Actor | null {
    let best: Actor | null = null, bd: number = COMBAT.executeRange;
    for (const e of this.ctx.enemies) {
      if (!e.alive || e.brokenT <= 0.15) continue;
      const d = this.distTo(e.pos) - e.radius;
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  update(dt: number): void {
    const { input, cam, skills } = this.ctx;
    this.invuln = Math.max(0, this.invuln - dt);
    this.sore = Math.max(0, this.sore - dt);
    this.evadeCd = Math.max(0, this.evadeCd - dt);
    this.dodgeCd = Math.max(0, this.dodgeCd - dt);
    this.hurtT = Math.max(0, this.hurtT - dt);
    this.sincePress += dt;
    this.sinceDodge += dt;
    if (!this.alive) { this.loco.speed = 0; this.guarding = false; this.gravityScale = 1; this.physics(dt); return; }
    if (this.brokenT > 0) this.brokenT = Math.max(0, this.brokenT - dt);
    this.tickPosture(this.guarding ? dt * 0.6 : dt);
    this.gainMp(this.mpRegen * (this.ctx.cave?.breath ?? 1) * dt);
    if (this.bell > 0 && (this.bellT -= dt) <= 0) this.bell = 0;
    if (this.shield < this.maxShield && (this.shieldWait -= dt) <= 0) this.shield = Math.min(this.maxShield, this.shield + this.maxShield * POWER.shield.regen * dt);

    const { f, r } = input.direction();
    const sn = Math.sin(cam.yaw), cs = Math.cos(cam.yaw);
    this.wish.set(sn * f - cs * r, cs * f + sn * r);
    if (this.wish.lengthSq() > 1) this.wish.normalize();
    const moving = this.wish.lengthSq() > 0.01, wishYaw = moving ? Math.atan2(this.wish.x, this.wish.y) : this.yaw;

    if (input.consume('element')) this.shift(this.edge && this.edge !== this.element ? this.edge : ELEMENTS[(ELEMENTS.indexOf(this.element) + 1) % ELEMENTS.length]);

    this.riposteT -= dt;
    const stunned = this.hurtT > 0 || this.brokenT > 0;
    if (this.state !== 'free' && this.state !== 'meditate' && this.state !== 'levitate' && this.state !== 'fly') {
      this.stateT -= dt;
      if (this.stateT <= 0) { this.state = 'free'; this.armor = false; }
    }
    const executing = this.attack?.def.id === 'execute';
    const canCancel = !stunned && !executing && (this.state !== 'cast' || skills.cancelable) && this.state !== 'meditate' && !skills.dashing;
    // Cắt được động tác thừa: pha chuẩn bị, pha thu chiêu, hoặc ngay khi nhát chém đã trúng
    const open = canCancel && canCancelAttack(this.attack?.phase ?? null, (this.attack?.hit.size ?? 0) > 0);
    const airborne = this.state === 'fly' || !this.grounded && this.pos.y - this.ctx.collision.heightAt(this.pos.x, this.pos.z) > MOVE.plunge.minHeight;
    const dodgeOpen = this.state !== 'dodge' || this.stateT < PLAYER.dodge.time * 0.55;
    const move = (key: 'wave' | 'dash' | 'attack' | 'swords' | 'thunder', by: Action = key as Action): boolean => {
      const d = input.directionAt(by), id = pickMove({ key, forward: d.f, side: d.r, airborne, dodging: this.sinceDodge < 0.22 || this.state === 'dodge', comboHits: skills.comboHits, riposte: this.riposteT > 0 });
      if (!id || !skills.moves.ready(id)) return false;
      // Binh khí đánh xa không cắm kiếm hay đâm trả: trên không vẫn bắn bình thường, né xong bắn ngay nhát mạnh
      if (this.arms.shots && id === 'airStrike') return false;
      if (this.arms.shots && id === 'dodgeStrike') { this.endAction(); skills.snap(); return true; }
      this.endAction();
      if (id === 'comboWave') skills.spendCombo(); else skills.clearQueue();
      return skills.moves.start(id, yawOf(d));
    };

    const yawOf = (d: { f: number; r: number }): number => (d.f || d.r ? Math.atan2(sn * d.f - cs * d.r, cs * d.f + sn * d.r) : moving ? wishYaw : this.yaw);

    if (input.peek('meditate')) {
      if (this.state === 'levitate') { input.consume('meditate'); this.endAction(0.35); }
      else if (open && this.grounded && this.state === 'free' && !moving) { input.consume('meditate'); this.startLevitate(); }
    }
    if (this.state === 'levitate') { if (moving && open) this.endAction(0.25); else this.tickLevitate(dt); }

    if (open && input.peek('fly')) {
      if (this.state === 'fly') { input.consume('fly'); this.land(); }
      else if (dodgeOpen) { input.consume('fly'); this.startFly(); }
    }
    if (this.state === 'fly') {
      // Khi bay, Space và chuột phải chỉnh độ cao, Shift tăng tốc
      input.consume('guard'); input.consume('jump'); input.consume('dodge'); input.consume('potion');
      this.tickFly(dt, wishYaw, moving);
    }

    // Thứ tự ưu tiên: đỡ > né > nhảy > tuyệt kỹ > đánh thường > uống
    if (input.peek('guard') && open && this.state !== 'dodge') {
      input.consume('guard');
      this.parryWindow = nextParryWindow(this.parryWindow, this.sincePress, this.parryOk);
      this.parryOk = false;
      this.sincePress = 0;
      this.endAction();
      skills.clearQueue();
      const lock = this.ctx.lockTarget;
      if (lock) this.yaw = this.yawTo(lock.pos); else this.faceNearestThreat();
    }
    this.guarding = input.isHeld('guard') && canCancel && this.grounded && this.state === 'free' && !this.attack;

    if (open && this.state !== 'dodge' && this.dodgeCd <= 0 && input.consume('dodge')) { this.endAction(); const d = input.directionAt('dodge'); this.startDodge(d.f || d.r || moving ? yawOf(d) : this.yaw + Math.PI); }
    if (open && dodgeOpen && input.peek('jump') && (this.grounded || this.airJumps > 0)) {
      input.consume('jump');
      this.endAction();
      skills.clearQueue();
      this.jump(moving);
    }
    if (canCancel && input.peek('dash')) {
      input.consume('dash');
      if (this.state === 'fly') this.land();
      const d = input.directionAt('dash'), busy = move('dash') ? 0 : skills.startDash(yawOf(d), moving || !!(d.f || d.r));
      if (busy) { this.state = 'cast'; this.stateT = busy; this.guarding = false; }
    }
    if (open && dodgeOpen) {
      const k = SLOTS.findIndex((a) => input.consume(a)), art = k < 0 ? null : this.carried[k];
      if (k >= 0 && !art) this.ctx.events.emit('notice', { text: `Ô ${k + 1} còn trống, mở bảng tu luyện (C) để đặt chiêu`, tone: 'warn' });
      if (input.consume('relic1')) this.ctx.skills.aides.use(0); else if (input.consume('relic2')) this.ctx.skills.aides.use(1);
      if (art) { if (!(art === 'thunder' && move('thunder', SLOTS[k]))) this.castArt(art); }
      else if (input.consume('swords')) { if (!move('swords')) skills.swords(); }
      else if (input.consume('wave')) { if (!move('wave')) skills.wave(); }
      else if (input.consume('attack')) {
        const t = this.attack ? null : this.findExecutable();
        if (t) { this.endAction(); this.startExecute(t); }
        else if (!move('attack')) { if (this.state !== 'free') this.endAction(); skills.combo(); }
      }
      if (input.consume('potion') && this.state === 'free' && !this.attack && this.grounded) this.startDrink();
    } else if (canCancel && this.attack?.phase === 'active' && this.attack.def.id.startsWith('combo') && input.consume('attack')) skills.combo();

    // Đòn đánh
    if (this.attack) {
      if (executing && this.executeTarget?.alive) this.yaw = this.yawTo(this.executeTarget.pos);
      const id = this.attack.def.id;
      // Người cầm cung giữ nút: dừng ở pha kéo dây tới khi buông
      const held = skills.arms.draw(dt), ev = held ? null : this.tickAttack(dt);
      this.rig.frozen = held;
      skills.moves.onPhase(id, ev);
      if (this.attack?.phase === 'active' && !this.ctx.duel && !this.attack.def.projectile) this.cutShots();
      if (ev === 'active') { if (this.attack?.def.projectile) skills.loose(this.attack.def); skills.arts.onSwing(); if (id.startsWith('combo3')) skills.arts.onComboFinish(); }
      skills.tryChain();
      // Đang giữ phím chạy thì bỏ phần thu chiêu, bước đi luôn
      const a = this.attack as typeof this.attack | null;
      if (a && moving && !executing && !skills.chaining && a.phase === 'recovery' && a.t > a.windup + a.active + a.recovery * CANCEL.moveAfter) { this.cancelAttack(); this.velocity.set(this.wish.x, this.wish.y).multiplyScalar(PLAYER.run * 0.6); }
    }
    const plunging = this.attack?.def.id === 'airStrike';
    this.gravityScale = plunging ? (this.attack?.phase === 'active' ? MOVE.plunge.gravity : 1) : this.attack && !this.grounded && this.vy < 1 ? 0.22 : 1;

    if (this.state === 'dodge') this.tickDodge();
    if (this.state === 'drink' && !this.drank && this.stateT < PLAYER.potionTime * 0.45) {
      this.drank = true;
      this.potions--;
      this.hp = Math.min(this.maxHp, this.hp + Math.round(this.maxHp * PLAYER.potionHeal));
      this.ctx.vfx.aura(this.pos, HEAL, 34, 0.7, false);
    }
    this.moveLocomotion(dt, moving, wishYaw, stunned);
    this.physics(dt);
    if (this.grounded) this.airJumps = PLAYER.airJumps;
  }

  private moveLocomotion(dt: number, moving: boolean, wishYaw: number, stunned: boolean): void {
    const { input, lockTarget } = this.ctx;
    const free = !stunned && !this.attack && (this.state === 'free' || this.state === 'drink' || this.state === 'fly') && !this.ctx.skills.dashing;
    const sprint = input.isHeld('sprint') && moving && !this.guarding && this.state === 'free', flying = this.state === 'fly';
    const drift = !stunned && this.attack !== null && this.attack.def.id.startsWith('combo');
    const max = drift ? PLAYER.run * CANCEL.attackDrift : !free ? 0 : flying ? (input.isHeld('sprint') ? ART.fly.boost : ART.fly.speed) : this.guarding || this.state === 'drink' ? PLAYER.walk : sprint ? PLAYER.sprint : PLAYER.run;
    const k = flying ? 3.2 : this.grounded ? PLAYER.accel : PLAYER.airAccel;
    const pace = max * (1 + this.mods.move) * (this.ctx.duel?.stride ?? 1) * (this.hunting ? PK.hunt : 1);
    this.cling(dt);
    this.velocity.x = damp(this.velocity.x, this.wish.x * pace, k, dt);
    this.velocity.y = damp(this.velocity.y, this.wish.y * pace, k, dt);
    const speed = this.velocity.length();
    if (speed > 0.02) this.moveBy(this.velocity.x * dt, this.velocity.y * dt);
    if (free) {
      if (lockTarget?.alive && !sprint) this.turnTo(this.yawTo(lockTarget.pos), PLAYER.turn, dt);
      else if (moving) this.turnTo(wishYaw, flying ? 5 : PLAYER.turn, dt);
    }
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), n = speed || 1;
    this.loco.speed = speed;
    this.loco.dirX = (this.velocity.x * c - this.velocity.y * s) / n;
    this.loco.dirZ = (this.velocity.x * s + this.velocity.y * c) / n;
    this.loco.grounded = this.grounded;
    this.loco.vy = this.vy;
    this.loco.guard = this.guarding;
    this.loco.combat = this.ctx.enemies.some((e) => e.alive && e.alerted);
  }
  private faceNearestThreat(): void {
    let best: Actor | null = null, d = 6;
    for (const e of this.ctx.enemies) { const k = this.distTo(e.pos); if (e.alive && k < d) { d = k; best = e; } }
    if (best) this.yaw = this.yawTo(best.pos);
  }
  /** Kết thúc ngay việc đang làm (đòn đánh, thu chiêu, uống, né) để nhường cho thao tác mới. */
  private endAction(blend = 0.1): void {
    this.land();
    if (this.attack || this.state !== 'free') { this.attack = null; this.rig.stop(blend); this.rig.setGlow(0); }
    this.state = 'free';
    this.armor = false;
  }
  /** Thần thông: đang bay thì thi triển ngay trên kiếm, ngược lại dừng việc đang làm để vận công. */
  private castArt(id: SlotArt): void {
    const { skills } = this.ctx;
    if (!skills.unlocked(id) || skills.cooldowns[id] > 0) { skills.art(id); return; }
    if (this.state !== 'fly') this.endAction();
    skills.clearQueue();
    skills.art(id);
  }
  private jump(moving: boolean): void {
    // Giữ đà chạy khi bật lên giữa đòn đánh
    if (moving) this.velocity.set(this.wish.x, this.wish.y).multiplyScalar(Math.max(this.velocity.length(), PLAYER.run * 0.95));
    if (!this.grounded) { this.airJumps--; this.ctx.vfx.ring(this.pos.x, this.pos.y - 0.1, this.pos.z, 1.1, JADE, 0.35); }
    else this.ctx.vfx.dust(this.pos.x, this.pos.y, this.pos.z, 6, 1, DUST2, 0.25);
    this.vy = PLAYER.jump;
    this.grounded = false;
    this.ctx.sound('jump');
  }
  private startDodge(yaw: number): void {
    this.cancelAttack();
    this.ctx.skills.clearQueue();
    this.state = 'dodge';
    this.stateT = PLAYER.dodge.time;
    this.dodgeYaw = yaw;
    this.dodgeMoved = 0;
    this.sinceDodge = 0;
    this.dodgeCd = PLAYER.dodge.time + PLAYER.dodge.cooldown;
    this.invuln = Math.max(this.invuln, PLAYER.dodge.iframes);
    if (!this.ctx.lockTarget && Math.abs(wrapAngle(yaw - this.yaw)) < 2.4) this.yaw = yaw;
    this.rig.playFor('dodge', PLAYER.dodge.time);
    this.ctx.sound('dodge');
    this.ctx.vfx.dust(this.pos.x, this.pos.y, this.pos.z, 7, 1.3, DUST2, 0.28);
  }
  private tickDodge(): void {
    this.sinceDodge = 0;
    const k = clamp01(1 - this.stateT / PLAYER.dodge.time), want = PLAYER.dodge.distance * (1 - (1 - k) ** 2.2), d = want - this.dodgeMoved;
    this.dodgeMoved = want;
    this.moveBy(Math.sin(this.dodgeYaw) * d, Math.cos(this.dodgeYaw) * d);
  }
  private startLevitate(): void {
    this.cancelAttack();
    this.ctx.skills.clearQueue();
    this.state = 'levitate';
    this.zenT = 0; this.sat = 0;
    this.zenFull = this.hp >= this.maxHp && this.mp >= this.maxMp;
    this.velocity.set(0, 0);
    this.rig.playFor('levitate', 2.2, true, 0.25);
    this.ctx.vfx.ring(this.pos.x, this.pos.y, this.pos.z, 1.8, JADE, 0.8);
    this.ctx.sound('upgrade', undefined, 0.45);
  }
  private tickLevitate(dt: number): void {
    const before = this.zenT;
    this.sitting(dt);
    this.zenT += dt;
    const k = clamp01(this.zenT / MEDITATE.warmup) * (this.loco.combat ? MEDITATE.combat : 1);
    this.hp = Math.min(this.maxHp, this.hp + this.maxHp * MEDITATE.hp * k * dt);
    this.gainMp(this.maxMp * MEDITATE.mp * k * dt);
    if (Math.floor(before / 0.14) !== Math.floor(this.zenT / 0.14)) this.ctx.vfx.aura(this.pos, this.hp < this.maxHp ? HEAL : JADE, 3, 1.3, true);
    if (Math.floor(before / 1.3) !== Math.floor(this.zenT / 1.3)) this.ctx.vfx.ring(this.pos.x, this.pos.y, this.pos.z, 1.5, JADE, 1.1);
    if (!this.zenFull && this.hp >= this.maxHp && this.mp >= this.maxMp) { this.zenFull = true; this.ctx.events.emit('notice', { text: 'Khí huyết sung mãn', tone: 'gold' }); this.ctx.sound('pickup'); }
  }
  private startDrink(): void {
    if (this.potions <= 0) { this.ctx.events.emit('notice', { text: 'Hồ lô linh tửu đã cạn', tone: 'warn' }); this.ctx.sound('deny'); return; }
    if (this.hp >= this.maxHp) return;
    this.state = 'drink';
    this.stateT = PLAYER.potionTime;
    this.drank = false;
    this.rig.playFor('drink', PLAYER.potionTime);
    this.ctx.sound('drink');
  }
  private startExecute(t: Actor): void {
    this.executeTarget = t;
    this.yaw = this.yawTo(t.pos);
    const d = Math.max(0, this.distTo(t.pos) - t.radius - this.radius - 0.55);
    this.moveBy(Math.sin(this.yaw) * d, Math.cos(this.yaw) * d);
    this.ctx.vfx.ghost(this.rig, JADE, 0.45);
    this.startAttack(PLAYER_EXECUTE);
    this.ctx.sound('slashHeavy');
    this.ctx.events.emit('skill', { id: 'execute', name: 'Phá Thế', element: this.element });
  }
}
const REBORN = new THREE.Color(1.5, 1.15, 0.5), BOARD_TIP = new THREE.Vector3(), BOARD_POS = new THREE.Vector3();
const RIPOSTE = new THREE.Color(0.62, 0.44, 0.16);
const HEAL = new THREE.Color(0.35, 1, 0.5), DUST2 = new THREE.Color(0.38, 0.35, 0.29);
