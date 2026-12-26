import { ART_IDS, CARRY, carryList, type Loadout, type SlotArt, CHEAT, MASTERY, CYCLE, ENEMIES, REALMS, SKILLS, SKILL_IDS, UPGRADES, UPGRADE_IDS, upgradeCost, REPLAY, TOWER } from './balance';
import { buildMods, PATHS, rollRoots, TALENT_IDS, talentOffer, TRIAL, type Build, type Mods, type PathId, type Roots, type TalentId } from './build';
import { BREW, brewYield, canWater, CROPS, CROP_IDS, FARM, forgeCost, GEAR, GEM, GEMS, GEM_IDS, GEM_KEYS, gemKey, itemMods, sockets, makeItem, MAT_IDS, PET, PETS, PET_IDS, PILLS, PILL_IDS, RELIC, RELICS, RELIC_IDS, ripeAt, rollTier, ROOMS, ROOM_IDS, salvage, SLOTS, SLOT_IDS, stealable, temperCost, TIERS, VEIN, type CropId, type GemId, type Item, type MatId, type Mats, type PetId, type PillId, type Plot, type RelicId, type RoomId, type Slot } from './items';
import { ALL_CAVE_IDS, CAVE, CAVES, CAVE_IDS, cavePower, STORY_IDS, storyShut, topGrade, GRIT, type CaveId } from './cave';
import { insight, LEVEL, levelOf, rankOf, spentOn, trainable, tuCap, tuNeed, tuSpan, type Mastery } from './level';
import { NPC_IDS, NPCS, type Folk, type NpcId } from './npcs';
import { CHAPTERS, claim, DAILY, meet, newBook, prizeMats, prizeTu, tally, type QuestBook, type QuestSlot } from './quests';
import { artCost, newTies, parseTies, SECT, SECT_ARTS, tieMods, tieTu, type SectArtId, type Ties } from './ties';
import { honours, isLook, newStanding, parseStanding, turnSeason, type LookId, type Standing } from './rank';
import { floorPower, towerStones } from './tower';
import type { ArtId, EnemyKind, SkillId, UpgradeId } from './types';

/**
 * Sổ tu sĩ: mọi thứ có giá trị của một nhân vật và mọi cách làm nó thay đổi.
 * Trình duyệt và máy chủ chạy cùng một hàm act(), nên máy chủ tính lại được và người chơi thấy kết quả ngay.
 * Mọi may rủi lấy từ h.rng để hai bên ra cùng một kết quả.
 */
export type DaoId = 'tien' | 'ma';
export const DAOS: Record<DaoId, { name: string; desc: string; mods: Partial<Mods>; css: string }> = {
  tien: { name: 'Tiên đạo', desc: 'Chuẩn xác, giữ khoảng cách. Hồi nội lực +20%, giảm 4% sát thương.', mods: { regen: 0.2, reduce: 0.04 }, css: '#9fe8ff' },
  ma: { name: 'Ma đạo', desc: 'Mạo hiểm, càng đánh càng mạnh. Công lực +7%, hút 1,5% máu, chịu thêm 4% sát thương.', mods: { attack: 0.07, leech: 0.015, reduce: -0.04 }, css: '#ff6a6a' },
};
export interface Holdings {
  /** Tu vi của cảnh giới đang tu. */ tu: number;
  /** Lần cuối sổ được ghi, mili giây. Bế quan tính từ mốc này. */ seen: number;
  dao: DaoId | null;
  bag: Item[]; worn: Record<Slot, Item | null>; mats: Mats; /** Ngọc chưa khảm, khóa là loại kèm cấp. */ gems: Record<string, number>; dan: Record<PillId, number>;
  /** Đan đang ngấm: hết hạn lúc nào. */ buffs: Partial<Record<PillId, number>>;
  /** Linh căn vừa tẩy ra, chờ chọn giữ hay bỏ. */ fresh: Roots | null; washes: number;
  rooms: Record<RoomId, number>; plots: (Plot | null)[]; veinAt: number;
  pets: Partial<Record<PetId, number>>; pet: PetId | null;
  relics: RelicId[]; held: RelicId[];
  rng: number; nextId: number;
  /** Phần chỉ máy chủ dùng để chặn gian lận: thể lực đánh quái, đá đã rơi chưa nhặt, lượt trộm trong ngày. */
  vig: number; /** Linh khí còn lại, 0 tới FLOW.max. */ flow: number; owe: number; thefts: { day: number; n: number }; lastFloor: number; loops: number; /** Lượt mở rương bí cảnh trong ngày. */ caves: { day: number; n: number; at: number };
  /** Trọng của từng chiêu, không ghi là trọng 1. */ arts: Mastery;
  quest: QuestBook;
  /** Bậc cao nhất đã dẹp ở từng bí cảnh. */ trips: Partial<Record<CaveId, number>>;
  /** Số tầng khổ luyện ở từng bí cảnh chưa dẹp được. */ grit: Partial<Record<CaveId, number>>;
  /** Tông môn, đạo lữ, sư đồ: bản chép từ máy chủ. */ ties: Ties;
  /** Điểm hạng, thành tích mùa và ngoại trang. Điểm do máy chủ giữ. */ rank: Standing;
}
export type Hero = Build & Holdings & { stones: number; realm: number; upgrades: Record<UpgradeId, number>; skills: SkillId[]; carried: Loadout; tower: number; cycle: number };

export const TU = { /** Tu vi mỗi Linh Thạch địch rơi. */ kill: 1.2, /** Thiền liên tục chừng này phút thì đầy một cảnh giới. */ sit: 90, /** Bế quan chừng này phút thì đầy. */ away: 1200, maxAway: 12 * 3600_000, minAway: 5 * 60_000, root: 0.12 } as const;
export { tuCap, tuNeed };
/** Linh khí: đánh liên tục quá nhanh (treo máy) thì tu vi từ việc đánh giảm còn `thin`, nghỉ tay là hồi. Đơn vị là phần của một cảnh giới. minutes: chừng này phút hồi đủ cho một cảnh giới. */
export const FLOW = { max: 0.5, thin: 0.08, minutes: [4, 7, 12, 16, 18, 18, 20, 20, 20, 20] } as const;
/** Quái ngoài đường chính là quái của người mới: từ Kết Đan trở đi càng mạnh càng học được ít từ chúng, để cày một chỗ không nhanh hơn đi bí cảnh. */
export const roadTu = (realm: number, cycle: number): number => (cycle ? 0.7 / (1 + CYCLE.stones * cycle) : 1) / (1 + 0.9 * Math.max(0, realm - 1));
/** Linh căn càng tinh thuần thì tu càng nhanh, linh tuyền cộng thêm. */
export const tuSpeed = (h: Pick<Hero, 'roots' | 'rooms' | 'ties'>): number => (1 + tieTu(h.ties)) * (1 + (h.roots.els.length ? (5 - (h.roots.odd ? 1 : h.roots.els.length)) * TU.root : 0)) * (1 + 0.15 * h.rooms.spring);
export const WASH = { base: 80, grow: 40, max: 400, realm: 1 } as const;
export const washCost = (n: number): number => Math.min(WASH.max, WASH.base + WASH.grow * n);
export const DAO = { realm: 1, change: 150 } as const;
/** Chiêu này có hợp đường tu và đạo của mình không. */
export const fits = (h: { path: PathId | null; dao: DaoId | null }, id: SkillId): boolean => (!SKILLS[id].dao || SKILLS[id].dao === h.dao) && (!SKILLS[id].path || SKILLS[id].path === h.path);
/** Chiêu được tặng: đủ cảnh giới, hợp đường tu, và chiêu nhập môn của đường tu. */
export const gifted = (h: { path: PathId | null; dao: DaoId | null; realm: number }, id: SkillId): boolean => (SKILLS[id].cost === 0 && SKILLS[id].realm <= h.realm && fits(h, id)) || (h.path !== null && PATHS[h.path].gift === id);
const VIGOR = { max: 45, perSec: 0.8, boss: 15 } as const;
const DAY = 86400_000;

export const newHoldings = (): Holdings => ({
  tu: 0, seen: 0, dao: null, bag: [], worn: { vu: null, bao: null, quan: null, hai: null, ngoc: null, gioi: null }, mats: { thiet: 0, ngoc: 0, yeu: 0, thao: 0, sam: 0, lien: 0 }, gems: {},
  dan: { tuKhi: 0, cuongThe: 0, kimCang: 0, doKiep: 0, tayTuy: 0 }, buffs: {}, fresh: null, washes: 0, rooms: { spring: 0, vein: 0, field: 0 }, plots: [], veinAt: 0,
  pets: {}, pet: null, relics: [], held: [], rng: 1, nextId: 1, vig: VIGOR.max, flow: FLOW.max, owe: 0, thefts: { day: 0, n: 0 }, lastFloor: 0, loops: 0, caves: { day: 0, n: 0, at: 0 }, arts: {}, quest: newBook(), trips: {}, grit: {}, ties: newTies(), rank: newStanding(),
});
/** Chỉ số cộng dồn của đường tu, thiên phú, đạo, trang bị và đan. */
export function heroMods(b: Pick<Build, 'path' | 'roots' | 'talents'>, h: Pick<Holdings, 'dao' | 'worn' | 'buffs' | 'ties'>, now: number, extra: readonly Partial<Mods>[] = []): Mods {
  const m = buildMods(b), add = (p: Partial<Mods>): void => { for (const k of Object.keys(p) as (keyof Mods)[]) m[k] += p[k] ?? 0; };
  if (h.dao) add(DAOS[h.dao].mods);
  for (const s of SLOT_IDS) { const i = h.worn[s]; if (i) add(itemMods(i)); }
  for (const id of PILL_IDS) if ((h.buffs[id] ?? 0) > now) add(PILLS[id].mods ?? {});
  for (const e of tieMods(h.ties)) add(e);
  for (const e of extra) add(e);
  m.reduce = Math.max(-0.2, Math.min(0.5, m.reduce)); m.cooldown = Math.min(0.45, m.cooldown); m.crit = Math.min(0.75, m.crit); m.haste = Math.min(0.45, m.haste); m.move = Math.min(0.35, m.move); m.leech = Math.min(0.08, m.leech);
  return m;
}

/** Mọi việc làm đổi sổ. */
export type Act =
  | { t: 'kill'; k: EnemyKind; f?: number; /** Bậc bí cảnh. */ c?: number } | { t: 'clear'; g: number; c?: CaveId; /** Mã sổ của người đi cùng, máy chủ đối chiếu hai bên. */ w?: string[] } | /** Bại trận trong bí cảnh. p: đã đi được mấy phần, 0 tới 1. */ { t: 'fail'; c: CaveId; p: number } | { t: 'got'; n: number } | { t: 'floor'; n: number } | { t: 'loop' }
  | { t: 'up'; id: UpgradeId } | { t: 'learn'; id: SkillId } | { t: 'rise' } | { t: 'fell' } | { t: 'talent'; id: TalentId } | { t: 'pill' } | { t: 'carry'; id: ArtId } | { t: 'slot'; id: SlotArt; i: number } | { t: 'dao'; id: DaoId }
  | { t: 'path'; id: PathId } | { t: 'train'; id: SkillId } | { t: 'forget' } | { t: 'claim'; q: QuestSlot } | /** Nhận việc của người trong giang hồ. */ { t: 'meet'; w: NpcId } | { t: 'sart'; id: SectArtId } | { t: 'title'; id: LookId | null }
  | { t: 'wash' } | { t: 'root'; keep: boolean } | { t: 'sit'; s: number } | { t: 'wake' } | { t: 'cheat' }
  | { t: 'wear'; id: number } | { t: 'off'; s: Slot } | { t: 'melt'; ids: number[] } | { t: 'forge'; s: Slot } | { t: 'temper'; id: number }
  | { t: 'cut'; g: GemId } | { t: 'fuse'; g: GemId; l: number } | { t: 'inlay'; id: number; g: GemId; l: number } | { t: 'pry'; id: number; i: number }
  | { t: 'brew'; id: PillId; q: number } | { t: 'eat'; id: PillId }
  | { t: 'room'; id: RoomId } | { t: 'vein' } | { t: 'sow'; i: number; c: CropId } | { t: 'water'; i: number } | { t: 'reap'; i: number } | { t: 'robbed'; i: number; n: number } | { t: 'loot'; c: CropId }
  | { t: 'pet'; id: PetId } | { t: 'feed'; id: PetId } | { t: 'relic'; id: RelicId } | { t: 'hold'; id: RelicId };
export interface Reply { ok: boolean; /** Vì sao không được. */ why?: string; stones?: number; tu?: number; mats?: Partial<Mats>; item?: Item; n?: number; lost?: number; away?: number; /** Lần đầu dẹp bí cảnh này. */ first?: boolean; /** Tên nhiệm vụ vừa nhận thưởng. */ quest?: string; /** Cống hiến vừa được. */ merit?: number; /** Ngoại trang vừa mở. */ looks?: LookId[] }
/** Việc chỉ máy chủ mới được làm thay người chơi. */
export const SERVER_ACTS: ReadonlySet<string> = new Set<Act['t']>(['robbed', 'loot']);
const no = (why: string): Reply => ({ ok: false, why }), YES: Reply = { ok: true };

function dice(h: Hero): number {
  h.rng = (h.rng + 0x6d2b79f5) >>> 0;
  let t = h.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const spend = (h: Hero, stones: number, mats: Partial<Mats> = {}): Reply | null => {
  if (h.stones < stones) return no(`Cần ${stones} Linh Thạch`);
  for (const k of MAT_IDS) if (h.mats[k] < (mats[k] ?? 0)) return no('Chưa đủ nguyên liệu');
  h.stones -= stones;
  for (const k of MAT_IDS) h.mats[k] -= mats[k] ?? 0;
  return null;
};
const hasGem = (h: Hero, g: GemId, l: number, n = 1): boolean => GEM_IDS.includes(g) && Number.isInteger(l) && l >= 1 && l <= GEM.max && (h.gems[gemKey(g, l)] ?? 0) >= n;
const addGem = (h: Hero, g: GemId, l: number, n: number): void => { const k = gemKey(g, l), v = Math.min(999, (h.gems[k] ?? 0) + n), next = { ...h.gems }; if (v > 0) next[k] = v; else delete next[k]; h.gems = next; };
const findItem = (h: Hero, id: number): Item | undefined => h.bag.find((x) => x.id === id) ?? SLOT_IDS.map((s) => h.worn[s]).find((x): x is Item => x?.id === id);
export const gain = (h: Hero, k: MatId, n: number, into: Partial<Mats>): void => { if (n <= 0) return; h.mats[k] = Math.min(9999, h.mats[k] + n); into[k] = (into[k] ?? 0) + n; };
/** Tu vi từ đánh quái và dẹp bí cảnh, phải có linh khí mới được trọn. */
const fightTu = (h: Hero, n: number): number => { const span = tuSpan(h.realm), room = Math.max(0, tuCap(h.realm) - h.tu), full = Math.min(n, h.flow * span), got = Math.min(room, full + (n - full) * FLOW.thin); h.flow = Math.max(0, h.flow - Math.min(full, got) / span); return addTu(h, got); };
export const addTu = (h: Hero, n: number): number => { const was = h.tu; h.tu = Math.min(tuCap(h.realm), h.tu + n); return Math.round(h.tu - was); };
/** Cống hiến cho tông môn. fresh để máy chủ ghi vào sổ chung. */
const earnMerit = (h: Hero, n: number): number => { if (!h.ties.sect) return 0; h.ties = { ...h.ties, merit: Math.min(1e6, h.ties.merit + n), fresh: h.ties.fresh + n }; return n; };
/** Học các chiêu được tặng rồi mang theo luôn nếu tay còn trống. */
export const learnGifts = (h: Pick<Hero, 'path' | 'dao' | 'realm' | 'skills' | 'carried'>): void => {
  const fresh = SKILL_IDS.filter((id) => gifted(h, id) && !h.skills.includes(id));
  h.skills.push(...fresh);
  h.carried = carryList(h.skills.filter((id) => fits(h, id)), [...h.carried, ...Array(Math.max(0, CARRY - h.carried.length)).fill(null), ...fresh]);
};
export const totalUpgrades = (h: Pick<Hero, 'upgrades'>): number => UPGRADE_IDS.reduce((s, id) => s + h.upgrades[id], 0);
/** Lý do chưa đột phá được, null là được. */
export function riseBlock(h: Pick<Hero, 'realm' | 'upgrades' | 'stones' | 'tu'>): string | null {
  const n = REALMS[h.realm + 1];
  if (!n) return 'Đã thành tiên';
  if (h.tu < tuNeed(h.realm)) return `Cần cấp ${(h.realm + 1) * LEVEL.perRealm}`;
  if (totalUpgrades(h) < n.upgrades) return `Cần ${n.upgrades - totalUpgrades(h)} tầng căn cơ nữa`;
  return h.stones < n.cost ? `Cần ${n.cost} Linh Thạch` : null;
}
export const plotCount = (h: Pick<Hero, 'rooms'>): number => FARM.start + h.rooms.field;
export const veinReady = (h: Pick<Hero, 'rooms' | 'veinAt'>, now: number): number => (h.rooms.vein && h.veinAt ? Math.floor(Math.min(VEIN.hours, Math.max(0, now - h.veinAt) / 3600_000) * VEIN.perHour * h.rooms.vein) : 0);
/** Bế quan từ lần ghi sổ trước tới giờ được bao nhiêu tu vi. */
export function awayGain(h: Hero, now: number): { ms: number; tu: number } {
  const ms = h.seen ? Math.min(TU.maxAway, now - h.seen) : 0;
  return ms < TU.minAway ? { ms: 0, tu: 0 } : { ms, tu: Math.round((tuSpan(h.realm) * (ms / 60000) * tuSpeed(h)) / TU.away) };
}

/**
 * Áp một việc vào sổ, sửa thẳng h. strict: chạy ở máy chủ, có thêm các phép chặn khai khống.
 * Không được thì trả lý do và h giữ nguyên.
 */
export function act(h: Hero, a: Act, now: number, strict = false): Reply {
  const gap = Math.max(0, now - h.seen);
  if (a.t !== 'wake' && a.t !== 'robbed') { if (h.seen) { h.vig = Math.min(VIGOR.max, h.vig + (gap / 1000) * VIGOR.perSec); h.flow = Math.min(FLOW.max, h.flow + gap / 60000 / FLOW.minutes[Math.min(h.realm, FLOW.minutes.length - 1)]); } }
  const r = run(h, a, now, strict, gap);
  if (r.ok) tally(h, a, r, now);
  // Người khác hái trộm thì không tính là chủ nhà vừa vào game, nếu không họ mất tu vi bế quan
  if (!(a.t === 'robbed') && (a.t !== 'wake' || r.ok)) h.seen = Math.max(h.seen, now);
  return r;
}
function run(h: Hero, a: Act, now: number, strict: boolean, gap: number): Reply {
  switch (a.t) {
    case 'kill': {
      const d = ENEMIES[a.k];
      if (!d || d.stones <= 0) return no('Không có gì');
      const cost = d.boss ? VIGOR.boss : 1, floor = int(a.f, 0, 9999), /* Theo sư phụ vào bậc cao thì chỉ được phần thưởng của bậc mình tới được */ grade = int(a.c, 0, topGrade(h.realm));
      if (strict) { if (h.vig < cost) return no('Quá nhanh'); if (floor > h.tower + 1) return no('Chưa tới tầng này'); }
      h.vig = Math.max(0, h.vig - cost);
      const power = floor ? floorPower(floor) : grade ? cavePower(grade) : h.cycle, raw = Math.round(d.stones * (1 + (floor || grade ? REPLAY : CYCLE.stones) * power)), stones = floor ? towerStones(raw) : grade ? Math.max(1, Math.round(raw * CAVE.stones)) : raw, mats: Partial<Mats> = {};
      h.owe = Math.min(1e6, h.owe + stones);
      // Bí cảnh đông quái nên mỗi con cho ít tu vi hơn, phần lớn nằm ở lần dẹp xong
      const tu = fightTu(h, stones * TU.kill * (grade ? CAVE.tu : floor ? TOWER.tu : roadTu(h.realm, h.cycle))), out: Reply = { ok: true, stones, tu, mats };
      if (d.boss) { gain(h, 'thiet', 4, mats); gain(h, 'ngoc', a.k === 'bloodSwordLord' ? 2 : 1, mats); gain(h, 'sam', 1, mats); gain(h, 'yeu', 2, mats); if (a.k === 'bloodSwordLord' && !floor && !grade) h.loops = 1; }
      else { if (dice(h) < 0.45) gain(h, 'thiet', 1, mats); if (dice(h) < 0.4) gain(h, 'thao', 1, mats); if (dice(h) < 0.3) gain(h, 'yeu', 1, mats); }
      if (dice(h) < (d.boss ? 1 : 0.13)) {
        const slot = SLOT_IDS[Math.floor(dice(h) * 6) % 6], it = makeItem(h.nextId++, slot, rollTier(d.boss ? (a.k === 'bloodSwordLord' ? 2 : 1) : 0, () => dice(h)), h.realm, () => dice(h));
        // Túi đầy thì món mới tự tan thành nguyên liệu
        if (h.bag.length >= GEAR.bag) { const s = salvage(it); gain(h, 'thiet', s.thiet, mats); gain(h, 'ngoc', s.ngoc, mats); } else { h.bag.push(it); out.item = it; }
      }
      return out;
    }
    case 'got': {
      const n = Math.max(0, Math.floor(strict ? Math.min(a.n, h.owe) : a.n));
      if (!Number.isFinite(n)) return no('Số lạ');
      h.owe = Math.max(0, h.owe - n); h.stones = Math.min(1e7, h.stones + n);
      return { ok: true, stones: n };
    }
    case 'floor':
      if (!Number.isInteger(a.n) || a.n < 1) return no('Tầng lạ');
      if (strict && (a.n > h.tower + 1 || now - h.lastFloor < 4000)) return no('Chưa tới tầng này');
      h.lastFloor = now; h.tower = Math.max(h.tower, a.n);
      h.rank = { ...h.rank }; turnSeason(h.rank, now); h.rank.floor = Math.max(h.rank.floor, a.n);
      return { ok: true, looks: honours(h.rank) };
    case 'clear': {
      const g = int(a.g, 1, topGrade(h.realm)), day = Math.floor(now / DAY), mats: Partial<Mats> = {};
      if (a.c !== undefined && !ALL_CAVE_IDS.includes(a.c)) return no('Không có bí cảnh này');
      const story = a.c !== undefined && CAVES[a.c].story !== undefined, shut = a.c !== undefined && story ? storyShut(a.c, h) : '';
      if (shut) return no(shut === 'realm' ? `Cần ${REALMS[CAVES[a.c as CaveId].realm].name}` : 'Chưa tới màn này');
      const duo = a.c !== undefined && CAVES[a.c].duo === true, own = a.c !== undefined && !duo && CAVES[a.c].realm <= h.realm;
      if (a.c !== undefined && (CAVES[a.c].raid || CAVES[a.c].war)) return no('Thưởng nơi này do máy chủ phát');
      if (duo && !h.ties.mate) return no('Chỉ dành cho đạo lữ');
      const first = own && a.c !== undefined && !h.trips[a.c], part = first && a.c ? CAVES[a.c].story ?? 0 : 0;
      // Qua màn mới của hành trình thì tính nhanh hơn: người mạnh có thể xong một màn trong nửa phút
      if (strict && now - h.caves.at < (part ? 20_000 : 60_000)) return no('Quá nhanh');
      if (h.caves.day !== day) h.caves = { day, n: 0, at: 0 };
      // Lần đầu qua màn luôn có rương đầy và không ăn vào ba lượt trong ngày
      const rich = part > 0 || h.caves.n < CAVE.richPerDay, stones = Math.round((40 + 30 * g) * (rich ? 1 : 0.35)) + part * 30;
      if (!part) h.caves.n++; h.caves.at = now; h.stones = Math.min(1e7, h.stones + stones);
      gain(h, 'thiet', rich ? 5 + g : 2, mats); gain(h, 'thao', 2, mats);
      if (a.c && h.grit[a.c]) { h.grit = { ...h.grit }; delete h.grit[a.c]; }
      if (own && a.c) h.trips = { ...h.trips, [a.c]: Math.max(h.trips[a.c] ?? 0, g) };
      if (first) gain(h, 'ngoc', part ? 3 : 1, mats);
      const out: Reply = { ok: true, stones, mats, tu: fightTu(h, tuSpan(h.realm) * ((rich ? 0.1 : 0.03) + (first ? CAVE.first : 0))), n: h.caves.n, first, merit: earnMerit(h, rich ? SECT.clear : SECT.clearPoor) };
      if (rich) {
        gain(h, 'ngoc', 1 + Math.floor(g / 3), mats); gain(h, 'sam', 2, mats); gain(h, 'yeu', 2, mats); gain(h, 'lien', g >= 3 ? 1 : 0, mats);
        const it = makeItem(h.nextId++, SLOT_IDS[Math.floor(dice(h) * 6) % 6], rollTier(part ? 3 : 2, () => dice(h)), h.realm, () => dice(h));
        if (h.bag.length >= GEAR.bag) { const s = salvage(it); gain(h, 'thiet', s.thiet, mats); gain(h, 'ngoc', s.ngoc, mats); } else { h.bag.push(it); out.item = it; }
      }
      return out;
    }
    case 'fail': {
      const d = ALL_CAVE_IDS.includes(a.c) ? CAVES[a.c] : null, p = typeof a.p === 'number' && Number.isFinite(a.p) ? Math.max(0, Math.min(1, a.p)) : 0;
      if (!d || d.raid || d.war) return no('Không có bí cảnh này');
      if (d.story !== undefined && storyShut(a.c, h)) return no('Chưa tới màn này');
      if (strict && now - h.caves.at < GRIT.gap) return no('Quá nhanh');
      h.caves = { ...h.caves, at: now };
      const n = Math.min(GRIT.max, (h.grit[a.c] ?? 0) + 1);
      h.grit = { ...h.grit, [a.c]: n };
      return { ok: true, n, tu: fightTu(h, tuSpan(h.realm) * GRIT.tu * p) };
    }
    case 'loop': if (strict && !h.loops) return no('Chưa phá đảo'); h.loops = 0; h.cycle = Math.min(99, h.cycle + 1); return YES;
    case 'up': {
      const u = UPGRADES[a.id];
      if (!u) return no('Không có');
      if (h.upgrades[a.id] >= u.max) return no('Đã viên mãn');
      const e = spend(h, upgradeCost(a.id, h.upgrades[a.id]));
      if (e) return e;
      h.upgrades[a.id]++;
      return YES;
    }
    case 'learn': {
      const s = SKILLS[a.id];
      if (!s || s.cost <= 0 || h.skills.includes(a.id)) return no('Không học được');
      if (h.realm < s.realm) return no(`Cần ${REALMS[s.realm].name}`);
      if (!fits(h, a.id)) return no(s.path && s.path !== h.path ? `Bí kỹ của ${PATHS[s.path].name}` : `Chiêu của ${DAOS[s.dao ?? 'tien'].name}`);
      const e = spend(h, s.cost);
      if (e) return e;
      h.skills.push(a.id);
      h.carried = carryList(h.skills, [...h.carried, a.id]);
      return YES;
    }
    case 'rise': {
      const why = riseBlock(h);
      if (why) return no(why);
      h.stones -= REALMS[h.realm + 1].cost; h.tu = Math.max(0, h.tu - tuNeed(h.realm)); h.realm++;
      learnGifts(h);
      h.pills = 0;
      return YES;
    }
    case 'fell': { const n = REALMS[h.realm + 1]; if (!n) return no('Không có'); const lost = Math.min(h.stones, Math.round(n.cost * TRIAL.lose)); h.stones -= lost; h.pills = 0; return { ok: true, lost }; }
    case 'talent': {
      if (!TALENT_IDS.includes(a.id) || h.realm - h.talents.length <= 0 || h.talents.includes(a.id)) return no('Chưa tới lúc ngộ đạo');
      if (strict && !talentOffer(h.seed, h.talents).includes(a.id)) return no('Không có trong ba thẻ');
      h.talents.push(a.id);
      return YES;
    }
    case 'pill': { if (h.pills >= TRIAL.maxPills) return no('Đủ dùng'); const e = spend(h, TRIAL.pillCost); if (e) return e; h.pills++; return YES; }
    case 'carry': {
      if (!ART_IDS.includes(a.id) || !fits(h, a.id)) return no('Không hợp đường tu của bạn');
      const has = (h.carried as unknown[]).includes(a.id), next = has ? h.carried.map((k) => (k === a.id ? null : k)) : carryList(h.skills, [...h.carried, a.id]);
      if (!has && !(next as unknown[]).includes(a.id)) return no('Bốn ô đã đầy, cất bớt một chiêu');
      h.carried = next;
      return YES;
    }
    case 'slot': {
      if (!Number.isInteger(a.i) || a.i < 0 || a.i >= CARRY || !ART_IDS.includes(a.id) || (a.id as string) === 'fly' || !h.skills.includes(a.id)) return no('Không đặt được');
      if (!fits(h, a.id)) return no('Không hợp đường tu của bạn');
      // Bấm lại đúng ô là cất đi, sang ô có chiêu khác thì hai chiêu đổi chỗ
      const next = carryList(h.skills, h.carried), from = next.indexOf(a.id), there = next[a.i];
      next[a.i] = from === a.i ? null : a.id;
      if (from >= 0 && from !== a.i) next[from] = there;
      h.carried = next;
      return YES;
    }
    case 'dao': {
      if (!DAOS[a.id] || h.dao === a.id) return no('Đang theo đạo này');
      if (h.realm < DAO.realm) return no(`Cần ${REALMS[DAO.realm].name}`);
      const e = h.dao ? spend(h, DAO.change) : null;
      if (e) return e;
      h.dao = a.id;
      // Chiêu của đạo cũ vẫn nhớ nhưng không mang theo được
      h.carried = h.carried.map((s) => (s && fits(h, s) ? s : null));
      return YES;
    }
    case 'path': {
      if (!PATHS[a.id]) return no('Không có đường này');
      if (h.path) return no('Đã theo một đường tu');
      h.path = a.id;
      learnGifts(h);
      return YES;
    }
    case 'train': {
      const rank = rankOf(h.arts, a.id);
      if (!SKILLS[a.id] || !trainable(a.id) || !h.skills.includes(a.id)) return no('Chưa học chiêu này');
      if (rank >= MASTERY.max) return no('Đã viên mãn');
      if (insight(h) < rank) return no(`Cần ${rank} điểm ngộ tính`);
      h.arts = { ...h.arts, [a.id]: rank + 1 };
      return { ok: true, n: rank + 1 };
    }
    case 'forget': { if (!Object.keys(h.arts).length) return no('Chưa luyện chiêu nào'); const e = spend(h, MASTERY.forget); if (e) return e; h.arts = {}; return YES; }
    case 'claim': {
      const due = tuCap(h.realm) - h.tu;
      if (due < 1 && h.realm < REALMS.length - 1) return no('Tu vi đã đầy, hãy đột phá rồi nhận');
      const v = claim(h, a.q, now);
      if (typeof v === 'string') return no(v);
      const mats: Partial<Mats> = {}, p = v.quest.prize, stones = p.stones ?? 0;
      for (const [k, n] of prizeMats(p)) gain(h, k, n, mats);
      h.stones = Math.min(1e7, h.stones + stones);
      return { ok: true, stones, mats, tu: addTu(h, prizeTu(p, Math.min(h.realm, v.at))), quest: v.quest.name, ...(typeof a.q === 'number' || a.q === 'chest' ? { merit: earnMerit(h, a.q === 'chest' ? SECT.chest : SECT.daily) } : {}) };
    }
    case 'meet': {
      const who = Object.hasOwn(NPCS, a.w) ? NPCS[a.w] : null;
      // Người đứng ở màn chưa mở thì chưa gặp được
      if (who && (STORY_IDS as string[]).includes(who.place) && storyShut(who.place as CaveId, h)) return no('Chưa gặp được người này');
      const why = meet(h, a.w, now);
      return why ? no(why) : YES;
    }
    case 'sart': {
      const s = h.ties.sect, n = h.ties.arts[a.id] ?? 0;
      if (!Object.hasOwn(SECT_ARTS, a.id)) return no('Không có kỹ năng này');
      if (!s) return no('Chưa vào tông môn');
      if (n >= SECT.maxLv) return no('Đã viên mãn');
      if (n >= s.lv) return no(`Cần tông môn cấp ${n + 1}`);
      if (h.ties.merit < artCost(n)) return no(`Cần ${artCost(n)} cống hiến`);
      h.ties = { ...h.ties, merit: h.ties.merit - artCost(n), arts: { ...h.ties.arts, [a.id]: n + 1 } };
      return { ok: true, n: n + 1 };
    }
    case 'title': if (a.id !== null && !(isLook(a.id) && h.rank.looks.includes(a.id))) return no('Chưa có danh hiệu này'); h.rank = { ...h.rank, title: a.id }; return YES;
    case 'wash': {
      if (h.realm < WASH.realm) return no(`Cần ${REALMS[WASH.realm].name}`);
      if (h.fresh) return no('Còn linh căn chờ chọn');
      if (h.dan.tayTuy > 0) h.dan.tayTuy--; else { const e = spend(h, washCost(h.washes)); if (e) return e; h.washes++; }
      h.fresh = rollRoots(() => dice(h));
      return YES;
    }
    case 'root': if (!h.fresh) return no('Không có'); if (a.keep) h.roots = h.fresh; h.fresh = null; return YES;
    case 'sit': {
      // Thời gian thiền khai ra không thể dài hơn thời gian thật trôi qua
      const s = Math.min(Math.max(0, a.s), 120, strict ? gap / 1000 + 1 : 120);
      return Number.isFinite(s) ? { ok: true, n: s, tu: addTu(h, (tuSpan(h.realm) * (s / 60) * tuSpeed(h)) / TU.sit) } : no('Số lạ');
    }
    case 'wake': { const g = awayGain(h, now); return g.ms ? { ok: true, tu: addTu(h, g.tu), away: g.ms } : { ok: true, tu: 0, away: 0 }; }
    case 'cheat': if (strict) return no('Máy chủ không nhận mật lệnh'); h.stones = Math.max(h.stones, CHEAT.stones); h.tu = tuCap(h.realm); for (const k of MAT_IDS) h.mats[k] = Math.max(h.mats[k], 99); return YES;
    case 'wear': {
      const i = h.bag.findIndex((x) => x.id === a.id);
      if (i < 0) return no('Không có món này');
      const [it] = h.bag.splice(i, 1), old = h.worn[it.slot];
      h.worn[it.slot] = it;
      if (old) h.bag.push(old);
      return { ok: true, item: it };
    }
    case 'off': { const it = SLOTS[a.s] ? h.worn[a.s] : null; if (!it) return no('Ô trống'); if (h.bag.length >= GEAR.bag) return no('Túi đã đầy'); h.worn[a.s] = null; h.bag.push(it); return YES; }
    case 'melt': {
      if (!Array.isArray(a.ids)) return no('Số lạ');
      const mats: Partial<Mats> = {}, gone = h.bag.filter((x) => a.ids.includes(x.id));
      if (!gone.length) return no('Không có món này');
      h.bag = h.bag.filter((x) => !gone.includes(x));
      for (const x of gone) { const s = salvage(x); for (const [g, l] of x.gems ?? []) addGem(h, g, l, 1); gain(h, 'thiet', s.thiet, mats); gain(h, 'ngoc', s.ngoc, mats); }
      return { ok: true, mats, n: gone.length };
    }
    case 'forge': {
      if (!SLOTS[a.s]) return no('Không có ô này');
      if (h.bag.length >= GEAR.bag) return no('Túi đã đầy');
      const c = forgeCost(h.realm), e = spend(h, c.stones, { thiet: c.thiet });
      if (e) return e;
      const item = makeItem(h.nextId++, a.s, rollTier(0.5, () => dice(h)), h.realm, () => dice(h));
      h.bag.push(item);
      return { ok: true, item };
    }
    case 'temper': {
      const it = findItem(h, a.id);
      if (!it) return no('Không có món này');
      if (it.plus >= GEAR.maxPlus) return no(`Đã tới +${GEAR.maxPlus}`);
      const c = temperCost(it), e = spend(h, c.stones, { thiet: c.thiet, ngoc: c.ngoc });
      if (e) return e;
      if (dice(h) >= GEAR.rate[it.plus]) return { ok: true, item: it, n: 0 };
      it.plus++;
      return { ok: true, item: it, n: 1 };
    }
    case 'cut': {
      if (!GEM_IDS.includes(a.g)) return no('Không có loại ngọc này');
      const e = spend(h, GEM.cut.stones, { ngoc: GEM.cut.ngoc });
      if (e) return e;
      addGem(h, a.g, 1, 1);
      return { ok: true, n: 1 };
    }
    case 'fuse': {
      if (!hasGem(h, a.g, a.l, GEM.fuse)) return no(`Cần ${GEM.fuse} viên cùng loại, cùng cấp`);
      if (a.l >= GEM.max) return no('Ngọc đã tới cấp cao nhất');
      const e = spend(h, GEM.fuseStones * a.l);
      if (e) return e;
      addGem(h, a.g, a.l, -GEM.fuse); addGem(h, a.g, a.l + 1, 1);
      return { ok: true, n: a.l + 1 };
    }
    case 'inlay': {
      const it = findItem(h, a.id), had = it?.gems ?? [];
      if (!it) return no('Không có món này');
      if (!hasGem(h, a.g, a.l)) return no('Chưa có viên ngọc này');
      if (had.length >= sockets(it)) return no(sockets(it) ? 'Hết lỗ khảm' : `Cường hóa tới +${GEM.step} mới có lỗ khảm`);
      if (had.some(([g]) => g === a.g)) return no(`Món này đã có ${GEMS[a.g].name}`);
      it.gems = [...had, [a.g, a.l]]; addGem(h, a.g, a.l, -1);
      return { ok: true, item: it };
    }
    case 'pry': {
      const it = findItem(h, a.id), had = it?.gems?.[a.i];
      if (!it || !had) return no('Lỗ này đang trống');
      const e = spend(h, GEM.pry * had[1]);
      if (e) return e;
      it.gems = (it.gems ?? []).filter((_, i) => i !== a.i); addGem(h, had[0], had[1], 1);
      return { ok: true, item: it };
    }
    case 'brew': {
      const p = PILLS[a.id];
      if (!p || !Number.isFinite(a.q)) return no('Không có đan phương này');
      if (h.realm < p.realm) return no(`Cần ${REALMS[p.realm].name}`);
      const e = spend(h, 0, p.need);
      if (e) return e;
      const n = brewYield(Math.min(1, Math.max(0, a.q)));
      h.dan[a.id] = Math.min(BREW.max, h.dan[a.id] + n);
      return { ok: true, n };
    }
    case 'eat': {
      const p = PILLS[a.id];
      if (!p || h.dan[a.id] < 1) return no('Hết đan');
      if (a.id === 'tayTuy') return no('Dùng khi tẩy linh căn');
      if (a.id === 'doKiep' && h.pills >= TRIAL.maxPills) return no('Mang đủ rồi');
      if (a.id === 'tuKhi' && h.tu >= tuCap(h.realm)) return no('Tu vi đã đầy, hãy đột phá');
      h.dan[a.id]--;
      if (a.id === 'tuKhi') return { ok: true, tu: addTu(h, tuSpan(h.realm) * 0.15) };
      if (a.id === 'doKiep') h.pills++;
      if (p.time) h.buffs[a.id] = now + p.time * 1000;
      return YES;
    }
    case 'room': {
      const d = ROOMS[a.id];
      if (!d) return no('Không có');
      if (h.rooms[a.id] >= d.max) return no('Đã tới tầng cao nhất');
      const e = spend(h, d.cost(h.rooms[a.id]));
      if (e) return e;
      if (a.id === 'vein') { h.stones += veinReady(h, now); h.veinAt = now; }
      h.rooms[a.id]++;
      return YES;
    }
    case 'vein': { const n = veinReady(h, now); if (!n) return no('Linh mạch chưa kết tinh'); h.stones += n; h.veinAt = now; return { ok: true, stones: n }; }
    case 'sow': {
      const c = CROPS[a.c];
      if (!c || !Number.isInteger(a.i) || a.i < 0 || a.i >= plotCount(h)) return no('Không có ô này');
      if (h.plots[a.i]) return no('Ô này đang trồng');
      if (h.realm < c.realm) return no(`Cần ${REALMS[c.realm].name}`);
      const e = spend(h, c.cost);
      if (e) return e;
      while (h.plots.length < plotCount(h)) h.plots.push(null);
      h.plots[a.i] = { crop: a.c, at: now, wet: 0, lost: 0 };
      return YES;
    }
    case 'water': { const p = h.plots[a.i]; if (!p) return no('Ô trống'); if (!canWater(p, now)) return no('Đất còn ẩm'); p.wet++; return YES; }
    case 'reap': {
      const p = h.plots[a.i], mats: Partial<Mats> = {};
      if (!p) return no('Ô trống');
      if (now < ripeAt(p)) return no('Chưa chín');
      gain(h, p.crop, CROPS[p.crop].yield - p.lost, mats);
      h.plots[a.i] = null;
      return { ok: true, mats };
    }
    case 'robbed': { const p = h.plots[a.i]; if (!p || !(a.n > 0)) return no('Ô trống'); const n = Math.min(stealable(p), Math.floor(a.n)); p.lost += n; return { ok: true, n }; }
    case 'loot': {
      const day = Math.floor(now / DAY), mats: Partial<Mats> = {};
      if (!CROP_IDS.includes(a.c)) return no('Không có');
      if (h.thefts.day !== day) h.thefts = { day, n: 0 };
      if (h.thefts.n >= FARM.stealsPerDay) return no('Hôm nay đã hái trộm đủ rồi');
      h.thefts.n++;
      gain(h, a.c, 1, mats);
      return { ok: true, mats };
    }
    case 'pet': {
      const d = PETS[a.id];
      if (!d) return no('Không có');
      if (h.pets[a.id]) { h.pet = h.pet === a.id ? null : a.id; return YES; }
      if (h.realm < d.realm) return no(`Cần ${REALMS[d.realm].name}`);
      const e = spend(h, d.cost);
      if (e) return e;
      h.pets[a.id] = 1; h.pet = a.id;
      return YES;
    }
    case 'feed': { const lv = PET_IDS.includes(a.id) ? h.pets[a.id] : 0; if (!lv) return no('Chưa nuôi'); if (lv >= PET.maxLv) return no('Đã trưởng thành'); const e = spend(h, PET.feed(lv)); if (e) return e; h.pets[a.id] = lv + 1; return YES; }
    case 'relic': {
      const d = RELICS[a.id];
      if (!d || h.relics.includes(a.id)) return no('Đã có');
      if (h.realm < d.realm) return no(`Cần ${REALMS[d.realm].name}`);
      const e = spend(h, d.cost);
      if (e) return e;
      h.relics.push(a.id);
      if (h.held.length < RELIC.carry) h.held.push(a.id);
      return YES;
    }
    case 'hold': {
      if (h.held.includes(a.id)) { h.held = h.held.filter((x) => x !== a.id); return YES; }
      if (!h.relics.includes(a.id)) return no('Chưa có');
      if (h.held.length >= RELIC.carry) return no('Đang mang đủ hai món');
      h.held.push(a.id);
      return YES;
    }
    default: return no('Việc lạ');
  }
}

// ───────────── Đọc an toàn ─────────────
type Rec = Record<string, unknown>;
const rec = (v: unknown): Rec => (v && typeof v === 'object' ? (v as Rec) : {});
const num = (v: unknown, lo: number, hi: number, d = lo): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const int = (v: unknown, lo: number, hi: number, d = lo): number => Math.floor(num(v, lo, hi, d));
const STATS = new Set(['attack', 'hp', 'skill', 'mp', 'regen', 'crit', 'critDmg', 'haste', 'reduce', 'cooldown', 'leech', 'move']);
function parseItem(v: unknown): Item | null {
  const d = rec(v);
  if (!SLOT_IDS.includes(d.slot as Slot)) return null;
  const tier = int(d.tier, 0, TIERS.length - 1), aff = (Array.isArray(d.aff) ? d.aff : []).filter((a): a is [never, number] => Array.isArray(a) && STATS.has(a[0] as string) && typeof a[1] === 'number').slice(0, tier).map(([k, n]): [never, number] => [k, num(n, 0, 0.12)]);
  const plus = int(d.plus, 0, GEAR.maxPlus), gems = (Array.isArray(d.gems) ? d.gems : []).filter((g): g is [GemId, number] => Array.isArray(g) && GEM_IDS.includes(g[0] as GemId)).filter(([g], i, all) => all.findIndex(([k]) => k === g) === i).slice(0, sockets({ plus })).map(([g, l]): [GemId, number] => [g, int(l, 1, GEM.max)]);
  return { id: int(d.id, 0, 1e9), slot: d.slot as Slot, tier, lv: int(d.lv, 0, 9), plus, aff, ...(gems.length ? { gems } : {}) };
}
/** Đọc phần sổ từ bản lưu hoặc gói tin. Hỏng phần nào bỏ phần đó. Bản lưu cũ chưa có tu vi thì được đủ cho một lần đột phá. */
export function parseHoldings(raw: unknown, realm: number, seed: number): Holdings {
  const d = rec(raw), h = newHoldings(), mats = rec(d.mats), dan = rec(d.dan), rooms = rec(d.rooms), pets = rec(d.pets), worn = rec(d.worn), buffs = rec(d.buffs), fresh = rec(d.fresh), th = rec(d.thefts), cv = rec(d.caves);
  h.tu = typeof d.tu === 'number' ? num(d.tu, 0, tuCap(realm)) : tuNeed(realm);
  h.seen = num(d.seen, 0, 1e14); h.veinAt = num(d.veinAt, 0, 1e14); h.lastFloor = num(d.lastFloor, 0, 1e14);
  h.dao = d.dao === 'tien' || d.dao === 'ma' ? d.dao : null;
  h.bag = (Array.isArray(d.bag) ? d.bag : []).map(parseItem).filter((x): x is Item => x !== null).slice(0, GEAR.bag);
  for (const s of SLOT_IDS) { const i = parseItem(worn[s]); if (i?.slot === s) h.worn[s] = i; }
  for (const k of MAT_IDS) h.mats[k] = int(mats[k], 0, 9999);
  for (const k of GEM_KEYS) { const n = int(rec(d.gems)[k], 0, 999); if (n) h.gems[k] = n; }
  for (const k of PILL_IDS) { h.dan[k] = int(dan[k], 0, BREW.max); if (typeof buffs[k] === 'number') h.buffs[k] = num(buffs[k], 0, 1e14); }
  for (const k of ROOM_IDS) h.rooms[k] = int(rooms[k], 0, ROOMS[k].max);
  h.plots = (Array.isArray(d.plots) ? d.plots : []).slice(0, FARM.max).map((v) => { const p = rec(v); return CROP_IDS.includes(p.crop as CropId) ? { crop: p.crop as CropId, at: num(p.at, 0, 1e14), wet: int(p.wet, 0, FARM.waters), lost: int(p.lost, 0, 9) } : null; });
  for (const k of PET_IDS) if (pets[k]) h.pets[k] = int(pets[k], 1, PET.maxLv);
  h.pet = PET_IDS.includes(d.pet as PetId) && h.pets[d.pet as PetId] ? (d.pet as PetId) : null;
  h.relics = RELIC_IDS.filter((r) => Array.isArray(d.relics) && d.relics.includes(r));
  h.held = h.relics.filter((r) => Array.isArray(d.held) && d.held.includes(r)).slice(0, RELIC.carry);
  if (Array.isArray(fresh.els) && fresh.els.length) h.fresh = { els: (['kim', 'moc', 'thuy', 'hoa', 'tho'] as const).filter((e) => (fresh.els as unknown[]).includes(e)), odd: fresh.odd === 'loi' || fresh.odd === 'bang' || fresh.odd === 'phong' ? fresh.odd : null };
  h.washes = int(d.washes, 0, 999); h.rng = int(d.rng, 0, 4294967295, (seed * 7919) >>> 0); h.nextId = Math.max(int(d.nextId, 1, 1e9), 1, ...h.bag.map((i) => i.id + 1), ...SLOT_IDS.map((s) => (h.worn[s]?.id ?? 0) + 1));
  h.ties = parseTies(d.ties); h.rank = parseStanding(d.rank);
  const arts = rec(d.arts), trips = rec(d.trips), qb = rec(d.quest);
  for (const id of SKILL_IDS) if (trainable(id) && typeof arts[id] === 'number') { const r = int(arts[id], 1, MASTERY.max); if (r > 1) h.arts[id] = r; }
  // Số điểm đã dồn vượt quá cấp hiện có thì coi như chưa luyện, trả lại điểm
  if ((Object.values(h.arts) as number[]).reduce((s, r) => s + spentOn(r), 0) > levelOf({ realm, tu: h.tu }) - 1) h.arts = {};
  for (const id of [...CAVE_IDS, ...STORY_IDS]) if (typeof trips[id] === 'number') h.trips[id] = int(trips[id], 1, CAVE.maxGrade);
  const grit = rec(d.grit);
  for (const id of ALL_CAVE_IDS) { const n = int(grit[id], 0, GRIT.max); if (n) h.grit[id] = n; }
  h.quest = { step: int(qb.step, 0, CHAPTERS.length), n: num(qb.n, 0, 9999), day: int(qb.day, 0, 1e6), prog: Array.from({ length: DAILY.count }, (_, i) => num(Array.isArray(qb.prog) ? qb.prog[i] : 0, 0, 999)), got: [...new Set((Array.isArray(qb.got) ? qb.got : []).filter((x): x is number => Number.isInteger(x) && x >= 0 && x <= DAILY.count))], hunt: num(qb.hunt, 0, 999), hunts: int(qb.hunts, 0, 99), folk: parseFolk(qb.folk) };
  h.vig = num(d.vig, 0, VIGOR.max, VIGOR.max); h.flow = num(d.flow, 0, FLOW.max, FLOW.max); h.owe = num(d.owe, 0, 1e6); h.loops = int(d.loops, 0, 1); h.caves = { day: int(cv.day, 0, 1e6), n: int(cv.n, 0, 999), at: num(cv.at, 0, 1e14) }; h.thefts = { day: int(th.day, 0, 1e6), n: int(th.n, 0, 99) };
  return h;
}
function parseFolk(v: unknown): Folk {
  const d = rec(v), out: Folk = {};
  for (const id of NPC_IDS) if (d[id]) { const f = rec(d[id]), s = int(f.s, 0, NPCS[id].errands.length), e = NPCS[id].errands[s]; out[id] = { s, on: f.on === true && !!e, n: num(f.n, 0, e?.goal.n ?? 0) }; }
  return out;
}
export const HOLD_KEYS = Object.keys(newHoldings()) as (keyof Holdings)[];
