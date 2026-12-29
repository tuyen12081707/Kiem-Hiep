import { SITES } from '../core/sites';
import * as THREE from 'three';
import { carryList, COMBAT, ELEMENT_INFO, ELEMENTS } from '../core/balance';
import { cleanName, newBuild } from '../core/build';
import { TAU } from '../core/math';
import { BOUT, fighting, judge, packResult, parseResult, phaseOf, rankRows, ringAt, RULE, secondsLeft, tagOf, tally, type BoutMeta, type Phase, type Result, type Rule, type Score } from '../core/bout';
import { DUEL, type Verdict } from '../core/rank';
import type { Element, SkillId, StrikeSpec } from '../core/types';
import type { HitOutcome } from '../core/types';
import { newProgress, type Progress } from '../engine/SaveStore';
import { parseAvatar, type Avatar } from '../entities/Avatar';
import { ensureModel } from '../entities/CharacterModels';
import { avatarStyle } from '../entities/rigStyles';
import { RemoteFoe } from '../entities/RemoteFoe';
import { ArenaWall } from '../fx/ArenaWall';
import type { Link, Peer } from '../net/link';
import { FLAG, KINDS, OUTCOMES, PK, TAG_BIT, type NetHit, type NetMail } from '../net/wire';
import type { CollisionWorld } from '../world/Collision';
import { Mirror } from './Mirror';
import type { GameContext } from './context';

/** Chiêu dùng được khi tỷ thí: chỉ những chiêu mà đối thủ cũng nhìn thấy để còn né. */
const SKILLS: SkillId[] = ['combo', 'wave', 'dash', 'swords', 'talisman', 'thunder', 'palm'];
export const DUEL_AREA = 'huashan' as const;
const CENTER = { ...(({ x, z }) => ({ x, z }))(SITES.hoa.main[SITES.hoa.main.length - 1]), r: 9.5 };
const WHITE = new THREE.Color(1, 0.95, 0.85), BLOOD = new THREE.Color(0.9, 0.08, 0.05);

/** Dung mạo gửi từ máy khác, hỏng thì dùng mặc định. */
const readLook = (raw: string): Avatar => { let v: unknown = null; try { v = JSON.parse(raw); } catch { /* dùng mặc định */ } return parseAvatar(v); };
/** Nhân vật mang vào võ đài: giữ đường tu, linh căn, dung mạo; cảnh giới và tu luyện ngang nhau. */
export function duelProgress(save: Progress | null, name: string): Progress {
  const p = save ?? { ...newProgress(), ...newBuild(), path: 'kiem' as const };
  return { ...newProgress(), avatar: p.avatar, path: p.path, roots: p.roots, name, talents: [], pills: 0, stones: 0, realm: PK.realm, upgrades: { congLuc: PK.upgrades, noiLuc: PK.upgrades, hoiKhi: PK.upgrades, thePhach: PK.upgrades }, skills: [...SKILLS], carried: carryList(SKILLS) };
}
/** Trận tính điểm: hạ đủ số lần thì xong, bỏ đi là thua. */
export interface Bout { m: string; foe: string }
export interface Rank { name: string; kills: number; deaths: number; me: boolean }
/** Mặt đồng hồ trên HUD. count lớn hơn 0 là đang đếm ngược giữa màn hình. */
export interface Dial { time: string; note: string; hot: boolean; left: number; count: number }
const mmss = (s: number): string => { const n = Math.max(0, Math.ceil(s)); return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`; };
/** Nhãn của bản mới khi phòng chưa có trận nào, khác 0 để phân biệt với bản cũ. */
const NO_ROUND = 63;
/** Góc sân của người ngồi chỗ nhỏ nhất, những người sau chia đều quanh vòng. */
const FIRST = 0.4;

/** Trận tỷ thí qua mạng: gửi trạng thái của mình, dựng người khác, và phân xử đòn đánh trúng mình. */
export class Duel extends Mirror {
  /** Đang áp đòn từ mạng, CombatSystem được phép phân xử đòn của người khác. */
  applying = false;
  kills = 0; deaths = 0;
  onLost: () => void = () => {};
  /** Trận tính điểm vừa ngã ngũ. */ onVerdict: (v: Verdict) => void = () => {};
  verdict: Verdict | null = null;
  clock = 0;
  private met = false;
  private respawnT = 0;
  private slowT = 0;
  private inbox: { from: string; m: NetMail; at: number }[] = [];
  private readonly rate = new Map<string, number>();
  private readonly taken = new Map<string, number>();
  /** Đòn mình đã gửi mà chưa có hồi âm, và đòn mình chém trúng có thể bị dội lại. Thư trả lời không ứng với đòn nào thì là thư giả. */
  private readonly owed = new Map<string, number[]>();
  private readonly struck = new Map<string, number[]>();
  private readonly tmp = new THREE.Vector3();
  constructor(ctx: GameContext, link: Link, name: string, readonly bout: Bout | null = null, private look: Avatar, public law: Rule = RULE) { super(ctx, link, name, PK); }
  private rule(v: Verdict): void { if (!this.bout || this.verdict) return; this.verdict = v; this.onVerdict(v); }
  /** Mình rời đài giữa chừng: chưa gặp ai thì không tính, gặp rồi thì là thua. */
  forfeit(): void { this.rule(this.met ? 'broke' : 'none'); }
  private referee(dt: number): void {
    if (!this.bout || this.verdict) return;
    this.clock += dt;
    if (this.foes.size && !this.met) { this.met = true; this.clock = 0; }
    if (!this.met) { if (this.clock > DUEL.noShow) this.rule('none'); return; }
    if (this.deaths >= DUEL.goal) this.rule('l'); else if (this.kills >= DUEL.goal) this.rule('w'); else if (!this.foes.size) this.rule('left');
    else if (this.clock >= DUEL.limit) this.rule(this.kills > this.deaths ? 'w' : this.kills < this.deaths ? 'l' : 'd');
  }

  /** Kết giới quanh sân: vừa là hình, vừa là vòng chắn trong hệ va chạm nên chạy, lướt, dịch chuyển hay bị đẩy lùi đều không ra được. */
  private wall: ArenaWall | null = null;
  private ground: CollisionWorld | null = null;
  start(): void {
    const c = this.ground = this.ctx.collision;
    c.ring = { x: CENTER.x, z: CENTER.z, r: BOUT.ring };
    this.wall = new ArenaWall(this.ctx.engine.scene, CENTER.x, c.heightAt(CENTER.x, CENTER.z), CENTER.z, BOUT.ring);
    this.link.listen({
      join: (p) => { this.drop(p.slot); this.waiting.set(p.slot, { p, at: performance.now() }); }, leave: (s) => { this.waiting.delete(s); this.drop(s); }, state: (s, v) => this.foes.get(s)?.hear(v),
      mail: (from, m) => { if (this.inbox.length < 200) this.inbox.push({ from, m, at: performance.now() }); }, lost: () => this.onLost(),
      dress: (s, look) => this.redress(s, look), ...(this.bout ? {} : { bout: (m: BoutMeta | null, ok: boolean) => { this.meta = m; this.timed = ok; } }),
    });
    if (this.bout) this.timed = false; else void this.link.others().then((l) => { this.seats = l; }, () => { this.seats = ['?']; });
    this.spawn();
  }
  protected join(p: Peer): void {
    const foe = new RemoteFoe(this.ctx, p.slot, cleanName(p.name) || 'Vô Danh', readLook(p.look), (f, e) => this.replay(f, e));
    this.foes.set(p.slot, foe); this.looks.set(p.slot, p.look);
    this.ctx.enemies.push(foe);
    this.ctx.events.emit('notice', { text: `${foe.name} bước vào võ đài`, tone: 'info' });
  }
  protected drop(slot: string): void {
    const f = this.foes.get(slot);
    if (!f) return;
    this.foes.delete(slot); this.looks.delete(slot); this.closet.delete(slot);
    f.alive = false;
    f.gone = true; // Game dọn khỏi danh sách địch ở nhịp sau
    this.ctx.events.emit('notice', { text: `${f.name} đã rời đi`, tone: 'info' });
  }
  ranks(): Rank[] { return [{ name: this.name, kills: this.kills, deaths: this.deaths, me: true }, ...[...this.foes.values()].map((f) => ({ name: f.name, ...this.scoreOf(f), me: false }))].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths); }

  // ───────────── Đổi nhân vật ─────────────
  private next: Avatar | null = null;
  private readonly looks = new Map<string, string>();
  private readonly closet = new Map<string, string>();
  private readonly dressed = new Map<string, number>();
  /** Đang đánh thì đợi lần hồi sinh hoặc trận sau, chưa đánh thì thay ngay. Trả về true nếu thay ngay. */
  swap(a: Avatar): boolean {
    this.next = a;
    void ensureModel(avatarStyle(a).model);
    if (this.foes.size && (fighting(this.phase) || this.phase === 'settle')) return false;
    this.change();
    return true;
  }
  private change(): void {
    const a = this.next, { player, skills, vfx } = this.ctx;
    this.next = null;
    if (!a || JSON.stringify(a) === JSON.stringify(this.look)) return;
    this.look = a;
    player.cancelAttack(); skills.reset();
    player.setAvatar(a); vfx.prepareGhosts(player.rig);
    this.link.dress(JSON.stringify(a));
  }
  private redress(slot: string, look: string): void {
    const w = this.waiting.get(slot);
    if (w) { w.p.look = look; return; }
    if (this.foes.has(slot) && this.looks.get(slot) !== look) this.closet.set(slot, look);
  }
  /** Dựng thân mới khá nặng: mỗi nhịp một người, cùng một người thì cách nhau vài giây. */
  private restyle(): void {
    const now = performance.now();
    for (const [slot, look] of this.closet) if (now - (this.dressed.get(slot) ?? -1e9) > 2500) { this.closet.delete(slot); this.dressed.set(slot, now); this.looks.set(slot, look); this.foes.get(slot)?.wear(readLook(look)); return; }
  }

  // ───────────── Trận có giờ ─────────────
  meta: BoutMeta | null = null;
  phase: Phase = 'free';
  /** Đã bấm Đấu lại, đang chờ người khác. */ ready = false;
  onPhase: (p: Phase, was: Phase) => void = () => {};
  /** null: chưa nghe tin. false: đấu trường tính điểm, hoặc máy chủ chưa có luật cho thẻ phòng, khi đó đánh không giờ như trước. */
  private timed: boolean | null = null;
  /** Những chỗ có người ngồi từ trước lúc mình vào, null là chưa hỏi xong. */
  private seats: string[] | null = null;
  private opened = false;
  private round = 0;
  private blade = 0;
  /** Đang đứng ngoài xem hiệp Nhất Kiếm. */ out = false;
  private quiet = 0;
  private readonly t = { settle: 0, wait: 0, alone: 0, claim: 0 };
  private local: Result | null = null;
  private read: { raw: string; res: Result } | null = null;
  /** Vào hẳn trong sân rồi mới gửi trạng thái, để trận không khai chiến lúc mình còn ở màn hình tải. */ live = false;
  private get truce(): boolean { return this.verdict !== null || !fighting(this.phase); }
  /** Mình đang giữ thẻ phòng. */
  get keeper(): boolean { return this.meta?.h === this.link.slot; }
  get company(): number { return this.foes.size; }
  private scoreOf(f: RemoteFoe): { kills: number; deaths: number } { if (!this.meta || !this.timed) return { kills: f.kills, deaths: f.deaths }; const tag = f.flags >> TAG_BIT; return { kills: tally(tag, this.round, f.kills, f.base.kills), deaths: tally(tag, this.round, f.deaths, f.base.deaths) }; }
  private scores(): Score[] {
    const p = this.ctx.player;
    return [{ slot: this.link.slot, name: this.name, hero: this.look.hero, kills: this.kills, deaths: this.deaths, hp: p.alive ? p.hp / p.maxHp : 0 }, ...[...this.foes.values()].filter((f) => f.here).map((f) => ({ slot: f.slot, name: f.name, hero: f.hero, ...this.scoreOf(f), hp: f.alive ? f.hp / f.maxHp : 0 }))];
  }
  /** Kết quả trận vừa xong. Mọi máy đọc cùng một thẻ nên bảng giống hệt nhau. */
  get final(): Result | null {
    const raw = this.meta?.r;
    if (!raw) return this.local;
    if (this.read?.raw !== raw) this.read = { raw, res: parseResult(raw) ?? { win: '', why: 'draw', rows: rankRows('', this.scores()) } };
    return this.read.res;
  }
  /** Còn mấy giây thì trận sau tự bắt đầu. Âm là máy mình tự chấm vì chủ phòng im lặng, chưa biết bao giờ. */
  get rest(): number { return this.meta?.r ? Math.max(0, Math.ceil(BOUT.rest - (this.link.now() - this.meta.e) / 1000)) : -1; }
  private get present(): RemoteFoe[] { return [...this.foes.values()].filter((f) => f.here); }
  /** Bao nhiêu người đã bấm Đấu lại, trên tổng số, kể cả người vừa tới còn đang dựng hình. */
  get votes(): [number, number] { const l = this.present; return [l.filter((f) => f.flags & FLAG.ready).length + (this.ready ? 1 : 0), l.length + this.waiting.size + 1]; }
  setLaw(r: Rule): void { this.law = r; if (this.keeper && this.meta && (this.phase === 'over' || this.phase === 'wait')) this.post({ ...this.meta, s: r.secs, g: r.goal }, true); }
  get dial(): Dial | null {
    const m = this.meta, now = this.link.now();
    if (this.bout) { const left = Math.ceil(DUEL.limit - (this.met ? this.clock : 0)); return this.verdict ? null : { time: mmss(left), note: `Hạ ${DUEL.goal} lần là thắng`, hot: this.met && left <= BOUT.hot, left, count: 0 }; }
    if (!m || !this.opened || this.phase === 'free') return null;
    if (this.phase === 'wait') return { time: mmss(m.s), note: this.present.length ? 'Sắp khai chiến' : 'Khởi động, chờ đối thủ', hot: false, left: m.s, count: 0 };
    if (this.phase === 'over') return { time: mmss(this.rest), note: this.rest < 0 ? 'Đang chờ chủ phòng' : 'Trận sau bắt đầu', hot: false, left: this.rest, count: 0 };
    const left = secondsLeft(m, now), hot = this.phase === 'sudden' || (this.phase === 'play' && left <= BOUT.hot);
    const goal = this.out ? 'Bạn đang đứng xem' : m.sd ? 'Hạ trước là thắng' : `Hạ ${m.g} lần là thắng`;
    if (this.phase === 'ready') return { time: mmss(m.sd ? BOUT.sudden : m.s), note: goal, hot: m.sd > 0, left: 999, count: left };
    if (this.phase === 'settle') return { time: '0:00', note: this.t.settle > BOUT.late ? 'Đang chờ chủ phòng' : 'Đang phân định', hot: true, left: 0, count: 0 };
    return { time: mmss(left), note: goal, hot, left, count: 0 };
  }

  private post(m: BoutMeta, now = false): void {
    const t = performance.now();
    if (!now && t < this.quiet) return;
    this.quiet = t + 1000;
    // Ghi mãi không được mà phòng cũng chưa từng có thẻ: máy chủ chưa có luật mới, đánh không giờ như trước còn hơn đứng nhìn nhau
    void this.link.postBout(m).then((ok) => { if (ok) this.misses = 0; else { this.quiet = performance.now() + 2500; if (!this.meta && ++this.misses > 1) this.timed = false; } });
  }
  private misses = 0;
  /** Trận mới của thẻ m: điểm về 0. at bằng 0 là quay về khởi động. */
  private fresh(m: Pick<BoutMeta, 'n' | 's' | 'g'>, at: number): BoutMeta { return { h: this.link.slot, n: m.n + 1, s: m.s, g: m.g, at: Math.round(at), sd: 0, c: '', k: 0, r: '', e: 0 }; }

  private steer(dt: number): void {
    const now = this.link.now(), mine = { n: 0, s: this.law.secs, g: this.law.goal };
    if (this.timed === false) { this.turn('free'); return; }
    if (!this.opened) {
      if (this.timed === null || !this.seats) { this.turn('wait'); return; }
      // Phòng trống mà còn thẻ cũ thì thẻ đó là của trận từ đời nào
      if (!this.seats.length) this.post(this.fresh({ ...mine, n: this.meta?.n ?? 0 }, 0), true);
      this.opened = true;
      return;
    }
    const m = this.meta, here = this.present, senior = here.some((f) => f.flags >> TAG_BIT > 0 && f.slot < this.link.slot), t = this.t;
    // Chủ phòng đã đi, hoặc im lặng quá lâu, thì người ngồi chỗ nhỏ nhất nhận thẻ. Máy chủ chỉ cho nhận khi dấu giờ của chủ phòng đã cũ, nên cứ vài giây lại xin. Thẻ của trận đã nguội từ lâu thì mở lại từ đầu
    const boss = m && this.foes.get(m.h), gone = !m || (!this.keeper && !boss && !this.waiting.has(m.h)), mute = !!boss && !boss.here;
    if (gone || mute) { if ((t.claim += dt) > (mute ? 5 : senior ? 3 : 0.6)) { t.claim = 0; this.post(!m ? this.fresh(mine, 0) : m.at && now > (m.e || Math.max(m.sd, m.at + m.s * 1000)) + 90_000 ? this.fresh(m, 0) : { ...m, h: this.link.slot }); } } else t.claim = 0;
    if (!m) { this.turn('wait'); return; }
    if (m.n !== this.round) this.begin(m, now);
    if (m.sd && !m.r && m.sd !== this.blade) this.draw(m);
    const list = this.scores(), pool = m.sd ? list.filter((r) => m.c.includes(r.slot)) : list;
    let p = phaseOf(m, now, Math.max(0, ...pool.map((r) => r.kills)));
    // Hiệp Nhất Kiếm chỉ còn một người trên sân thì không còn gì để đánh
    if (p === 'sudden' && pool.length < 2) p = 'settle';
    t.settle = p === 'settle' ? t.settle + dt : 0;
    if (p === 'settle' && t.settle > BOUT.late) { const j = judge(m, list, now); if ('win' in j) this.local ??= { win: j.win, why: j.why, rows: rankRows(j.win, list) }; }
    if (p === 'settle' && this.local) p = 'over';
    const r = ringAt(m, now), ring = this.ground?.ring;
    if (ring && ring.r !== r) { ring.r = r; this.wall?.size(r); }
    this.wall?.rage(m.sd > 0 && !m.r);
    this.turn(p);
    if (this.keeper) this.keep(m, now, dt, p, here.length, list);
  }
  private turn(p: Phase): void { const was = this.phase; if (p === was) return; this.phase = p; this.onPhase(p, was); }
  /** Việc của chủ phòng: khai chiến khi đủ người, chốt điểm, mở trận sau. */
  private keep(m: BoutMeta, now: number, dt: number, p: Phase, mates: number, list: Score[]): void {
    const t = this.t, start = (): void => this.post(this.fresh(m, now + BOUT.ready * 1000)), idle = (): void => this.post(this.fresh(m, 0));
    t.alone = mates ? 0 : t.alone + dt; t.wait = p === 'wait' && mates ? t.wait + dt : 0;
    if (p === 'wait') { if (t.wait > 1) start(); return; }
    if (p === 'over' && m.r) { const all = this.ready && this.present.every((f) => f.flags & FLAG.ready || !(f.flags >> TAG_BIT)); if (all || now - m.e > BOUT.rest * 1000) { if (mates) start(); else idle(); } return; }
    // Đối thủ đi hết: đã có giao tranh thì người ở lại thắng, chưa thì về khởi động
    const left = t.alone > BOUT.alone;
    if (left && !this.kills && !this.deaths) { idle(); return; }
    if (!left && t.settle < BOUT.grace) return;
    // Vừa nhận thẻ thay người im lặng mà mọi máy đã tự chấm rồi thì chốt đúng kết quả đang hiện, không chấm lại lúc người ta đã vắng
    const j = this.local ?? judge(m, list, now);
    this.post('tie' in j ? { ...m, sd: m.sd || Math.round(now + BOUT.hush * 1000), c: j.tie.join(''), k: j.k } : { ...m, r: packResult({ win: j.win, why: j.why, rows: this.local?.rows ?? list }), e: Math.round(now) });
  }
  /** Thẻ phòng sang trận mới. */
  private begin(m: BoutMeta, now: number): void {
    const first = this.round === 0;
    this.round = m.n; this.kills = this.deaths = 0; this.ready = false; this.local = null; this.blade = 0;
    this.owed.clear(); this.struck.clear(); this.taken.clear();
    for (const f of this.foes.values()) f.base = { kills: f.kills, deaths: f.deaths };
    if (this.out || (m.at && now < m.at && !first)) this.spawn(this.seatAngle([this.link.slot, ...this.foes.keys()]));
  }
  /** Vào hiệp Nhất Kiếm: người đang hòa ở đầu thì đầy máu đứng đối nhau, còn lại lui ra xem. */
  private draw(m: BoutMeta): void {
    const p = this.ctx.player;
    this.blade = m.sd; this.local = null; // chủ phòng tỉnh lại và xử hòa thì bỏ kết quả máy mình tự chấm
    if (m.c.includes(this.link.slot)) { this.spawn(this.seatAngle([...m.c])); return; }
    this.out = true; this.respawnT = 0;
    p.cancelAttack(); p.alive = false; p.rig.setVisible(false);
    // Đứng ở mép sân, bên hông hai người đang đối mặt, để thấy trọn cả đôi. Đứng giữa sân thì luôn có một người nằm sau lưng máy quay
    const a = FIRST + Math.PI / 2, r = BOUT.ring - 1;
    p.place(CENTER.x + Math.sin(a) * r, CENTER.z + Math.cos(a) * r, a + Math.PI); p.interpolate(1, 0);
    this.ctx.cam.snap(p.pos.x, p.pos.y, p.pos.z, p.yaw);
  }
  /** Mỗi người một góc sân, máy nào tính cũng ra như nhau nên không ai đứng chồng lên ai. */
  private seatAngle(slots: string[]): number { const l = [...new Set(slots)].sort(); return (Math.max(0, l.indexOf(this.link.slot)) / Math.max(1, l.length)) * TAU + FIRST; }
  protected override marks(): number { return (this.out ? FLAG.out : 0) | (this.ready ? FLAG.ready : 0) | ((this.meta && this.round ? tagOf(this.round) : NO_ROUND) << TAG_BIT); }
  override flush(dt: number): void { if (this.live) super.flush(dt); }

  // ───────────── Ra đòn ─────────────
  /** Đòn của mình chạm người khác trên màn hình mình: gửi đi và hiện phản hồi nhẹ, con số chờ máy kia trả lời. */
  attack(foe: RemoteFoe, spec: StrikeSpec, mul: number, point: THREE.Vector3, element: Element): HitOutcome {
    if (this.truce) return 'evade';
    const { player, vfx, engine, cam, skills } = this.ctx, edge = player.strikeBonus(element);
    this.note(this.owed, foe.slot);
    this.note(this.struck, foe.slot);
    this.link.mail(foe.slot, { k: 'h', t: performance.now(), kind: KINDS.indexOf(spec.kind), attack: player.attackPower, mul: mul * edge.mul, posture: spec.posture, knock: spec.knockback, ranged: spec.ranged ? 1 : 0, element: ELEMENTS.indexOf(element), crit: edge.crit ? 1 : 0, chill: !spec.ranged && player.build.roots.odd === 'bang' ? 1 : 0 });
    this.depth++;
    vfx.sparks(point, new THREE.Color(ELEMENT_INFO[element].color), 10, 5, 0.055);
    vfx.impact(point, WHITE, 1, engine.camera, 0.14);
    this.depth--;
    this.ctx.sound('hit', point, 0.7);
    engine.hitStop(Math.min(0.05, spec.hitStop));
    cam.shake(0.12);
    if (edge.crit && !spec.ranged) skills.arts.onCrit();
    return 'hit';
  }
  private note(map: Map<string, number[]>, slot: string): void { const l = map.get(slot) ?? []; if (l.length > 60) l.shift(); l.push(performance.now()); map.set(slot, l); }
  private claim(map: Map<string, number[]>, slot: string, within: number): boolean { const l = map.get(slot); while (l?.length && performance.now() - l[0] > within) l.shift(); return l?.shift() !== undefined; }
  raw(foe: RemoteFoe, k: 'x' | 'r', amount: number): void {
    if (this.truce) return;
    this.note(this.owed, foe.slot);
    if (k === 'x') this.note(this.struck, foe.slot);
    this.link.mail(foe.slot, { k, t: performance.now(), amount });
  }

  // ───────────── Nhận đòn ─────────────
  private receive(foe: RemoteFoe, m: NetMail): void {
    const { player, combat, events, engine } = this.ctx;
    if (m.k === 'o') { if (this.claim(this.owed, foe.slot, 4000)) this.result(foe, OUTCOMES[m.outcome], m.damage, m.crit === 1, m.dead === 1); return; }
    if (!player.alive || this.truce || foe.distTo(player.pos) > PK.reach) return;
    if (m.k === 'r' && (player.invuln > 0 || player.sore > 0 || !this.claim(this.struck, foe.slot, 2500))) return;
    const before = player.hp + player.shield;
    let out: HitOutcome = 'hit';
    if (m.k === 'h') out = this.strike(foe, m);
    else {
      // Phá Thế chỉ hợp lệ khi mình thật sự đang vỡ thế
      if (m.k === 'x' && (player.brokenT <= 0 || player.invuln > 0)) return;
      const amount = Math.round(Math.min(m.amount, player.maxHp * (m.k === 'x' ? PK.maxHit : PK.maxReflect)));
      combat.hurt(player, amount, foe);
      events.emit('damage', { pos: player.center(), amount, multiplier: 1, toPlayer: true, outcome: 'hit', critical: m.k === 'x' });
      if (m.k === 'x') { player.brokenT = 0; player.invuln = 0.8; engine.hurtFlash(0.9); this.ctx.sound('execute'); }
    }
    this.taken.set(foe.slot, (this.taken.get(foe.slot) ?? 0) + Math.max(0, before - player.hp - player.shield));
    const dead = !player.alive;
    if (dead) events.emit('notice', { text: `${foe.name} đã hạ bạn`, tone: 'warn' });
    this.link.mail(foe.slot, { k: 'o', t: performance.now(), outcome: OUTCOMES.indexOf(out), damage: Math.max(0, before - player.hp - player.shield), crit: m.k === 'x' || (m.k === 'h' && m.crit === 1) ? 1 : 0, dead: dead ? 1 : 0 });
  }
  /** Đòn nặng nhất vừa trúng trong lúc còn đau. */ private felt = 0;
  private strike(foe: RemoteFoe, m: NetHit): HitOutcome {
    const { player, combat } = this.ctx, sore = player.sore > 0, mul = sore ? Math.max(m.mul * PK.graze, m.mul - this.felt) : m.mul;
    if (!sore) this.felt = 0;
    const spec: StrikeSpec = { id: 'net', kind: KINDS[m.kind], damage: mul, posture: sore ? m.posture * PK.graze : m.posture, knockback: sore ? 0 : m.knock, hitStop: 0.05, ranged: m.ranged === 1 };
    foe.attackPower = m.attack;
    this.applying = true;
    // Chặn trần để một gói tin lạ không thể kết liễu ngay
    const cap = Math.max(0, Math.min(player.maxHp * PK.maxHit, player.maxHp * PK.burst - (this.taken.get(foe.slot) ?? 0))) / Math.max(1, m.attack), out = combat.strike(foe, player, spec, Math.min(mul * PK.damage, cap), player.center(this.tmp), ELEMENTS[m.element]);
    this.applying = false;
    if (out === 'hit') this.felt = Math.max(this.felt, m.mul);
    if (m.chill && out === 'hit') this.slowT = 1.2;
    return out;
  }
  private result(foe: RemoteFoe, out: HitOutcome, damage: number, crit: boolean, dead: boolean): void {
    const { player, events, vfx, engine } = this.ctx, c = foe.center(), sip = this.ctx.skills.hero.drink(damage);
    events.emit('damage', { pos: c, amount: Math.round(damage), multiplier: 1, toPlayer: false, outcome: out === 'parry' ? 'block' : out, critical: crit });
    if (out === 'parry') {
      this.depth++; vfx.sparks(c, WHITE, 20, 6, 0.06); this.depth--;
      this.ctx.sound('parry', c);
      events.emit('notice', { text: `${foe.name} gạt được đòn!`, tone: 'warn' });
      if (player.alive && player.addPosture(COMBAT.parryPosture)) player.onBroken();
    } else if (out === 'hit' || out === 'guardBreak') {
      foe.rig.flash.value.copy(BLOOD).multiplyScalar(0.3);
      if (player.alive) { player.gainMp(player.mpOnHit); player.hp = Math.min(player.maxHp, player.hp + damage * player.mods.leech + sip); }
    }
    // Hồi âm về trễ của trận trước không được cộng vào trận này
    if (dead && (fighting(this.phase) || this.phase === 'settle')) { this.kills++; events.emit('notice', { text: `Hạ gục ${foe.name}!`, tone: 'gold' }); this.ctx.sound('gong', undefined, 0.6); engine.hitStop(0.08); }
  }

  // ───────────── Mỗi nhịp ─────────────
  /** Tốc độ còn lại khi vừa trúng đòn hàn băng. */
  get stride(): number { return this.slowT > 0 ? 0.65 : 1; }
  protected override score(): { kills: number; deaths: number } { return { kills: this.kills, deaths: this.deaths }; }
  died(): void { this.deaths++; this.respawnT = PK.respawn; }
  private spawn(angle: number | null = null): void {
    const { player, cam, skills } = this.ctx;
    this.change();
    this.out = false; this.respawnT = 0;
    if (angle !== null) skills.reset(); // vào trận hoặc hiệp mới thì ai cũng đủ chiêu, hồi sinh giữa trận thì không
    // Chỗ xa người khác nhất trong tám hướng quanh võ đài
    let best = 0, far = -1;
    const r = Math.min(CENTER.r, (this.ground?.ring?.r ?? BOUT.ring) - 2);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, x = CENTER.x + Math.sin(a) * r, z = CENTER.z + Math.cos(a) * r, d = Math.min(99, ...[...this.foes.values()].filter((f) => f.alive).map((f) => Math.hypot(f.pos.x - x, f.pos.z - z))) + Math.random(); if (d > far) { far = d; best = a; } }
    best = angle ?? best;
    const yaw = best + Math.PI;
    player.revive(); player.rig.setVisible(true);
    player.hp = player.maxHp; player.mp = player.maxMp; player.shield = player.maxShield;
    player.invuln = PK.guard;
    player.place(CENTER.x + Math.sin(best) * r, CENTER.z + Math.cos(best) * r, yaw);
    player.interpolate(1, 0);
    cam.snap(player.pos.x, player.pos.y, player.pos.z, yaw);
  }
  /** Lưới an toàn, gọi sau khi mọi người đã cử động: lọt khỏi vòng hoặc chìm dưới mặt sân thì về mép ngay trong nhịp này. */
  hold(): void {
    const { player: p, collision: c } = this.ctx, { pos } = p, bad = !Number.isFinite(pos.x + pos.y + pos.z);
    if (bad || c.boundaryDistance(pos.x, pos.z) + p.radius > 0.05) {
      const r = c.ring?.r ?? BOUT.ring, dx = bad ? 0 : pos.x - CENTER.x, dz = bad ? 0 : pos.z - CENTER.z, k = Math.min(1, (r - p.radius - 0.05) / Math.max(0.01, Math.hypot(dx, dz)));
      pos.set(CENTER.x + dx * k, bad ? 0 : pos.y, CENTER.z + dz * k);
      c.resolve(pos, p.radius);
      if (Math.hypot(pos.x - p.prev.x, pos.z - p.prev.z) > 1.5 || bad) { p.push.set(0, 0, 0); p.prev.copy(pos); }
    }
    const y = c.heightAt(pos.x, pos.z);
    if (pos.y < y) { pos.y = y; p.vy = Math.max(0, p.vy); }
  }
  override async stop(): Promise<void> { if (this.ground) this.ground.ring = null; this.wall?.dispose(); this.wall = null; if (this.keeper && !this.foes.size && !this.waiting.size) void this.link.dropBout(); await super.stop(); }
  /** Gọi mỗi nhịp mô phỏng, trước khi người chơi cử động. */
  update(dt: number): void {
    this.slowT = Math.max(0, this.slowT - dt);
    this.referee(dt);
    this.steer(dt);
    this.admit(); this.restyle();
    if (this.respawnT > 0 && (this.respawnT -= dt) <= 0) this.spawn();
    for (const [k, v] of this.taken) this.taken.set(k, Math.max(0, v - dt * PK.burstRegen * this.ctx.player.maxHp));
    for (const [k, v] of this.rate) this.rate.set(k, Math.max(0, v - dt * PK.hitsPerSecond));
    this.inbox = this.inbox.filter(({ from, m, at }) => {
      const foe = this.foes.get(from);
      if (!foe) return performance.now() - at < 1000;
      // Đòn đánh chờ tới đúng lúc màn hình mình thấy kiếm chạm người, nhờ vậy gạt theo mắt nhìn là trúng
      if (m.k === 'h' && !foe.due(m.t) && performance.now() - at < 400) return true;
      const n = this.rate.get(from) ?? 0;
      if (n < PK.hitsPerSecond) { this.rate.set(from, n + 1); this.receive(foe, m); }
      return false;
    });
  }
}
