import { ENEMIES, REALMS } from './balance';
import { CAVES, CAVE_IDS, type CaveId } from './cave';
import { levelOf, tuSpan } from './level';
import { makeRng } from './math';
import { NPC_IDS, NPCS, type Folk, type NpcId } from './npcs';
import type { MatId, Mats } from './items';
import type { Act, Hero, Reply } from './hero';
import type { EnemyKind } from './types';

/**
 * Nhiệm vụ. Tiến độ chỉ được đếm ở một chỗ (tally, gọi trong act) nên máy chủ tính lại ra cùng con số.
 * Nhiệm vụ chính ưu tiên hỏi trạng thái (đã tới cấp mấy, đã dẹp nơi nào) để bản lưu cũ không bao giờ kẹt.
 */
export type CountKind = 'kill' | 'boss' | 'clear' | 'brew' | 'temper' | 'reap' | 'sit';
export type Goal =
  | { is: 'count'; what: CountKind; n: number; foe?: EnemyKind }
  | { is: 'level' | 'realm' | 'tower' | 'skills' | 'ups' | 'dao' | 'pets' | 'relics' | 'worn' | 'ranks' | 'caves'; n: number }
  | { is: 'cave'; id: CaveId; n: 1 };
/** tu: phần của một cảnh giới. */
export interface Prize { tu: number; stones?: number; mats?: Partial<Mats> }
export interface Quest { name: string; text: string; goal: Goal; prize: Prize }
/** at: cảnh giới dùng để tính phần thưởng, để người đã mạnh không gom cả chuỗi mà nhảy mấy cảnh giới. */
interface Chapter extends Quest { at: number }

const q = (at: number, name: string, text: string, goal: Goal, tu: number, stones = 0, mats: Partial<Mats> = {}): Chapter => ({ at, name, text, goal, prize: { tu, stones, mats } });
const cave = (at: number, id: CaveId, tu: number, stones: number, mats: Partial<Mats> = {}): Chapter => q(at, CAVES[id].name, `Dẹp yên ${CAVES[id].name}.`, { is: 'cave', id, n: 1 }, tu, stones, mats);
const rise = (r: number): Chapter => q(r, REALMS[r].name, `Đột phá lên ${REALMS[r].name}.`, { is: 'realm', n: r }, 0.08, 0, { ngoc: 1, sam: 1 });
export const CHAPTERS: readonly Chapter[] = [
  q(0, 'Xuất sơn', 'Hạ ba kẻ địch bất kỳ.', { is: 'count', what: 'kill', n: 3 }, 0.12, 6),
  q(0, 'Đặt nền móng', 'Nâng một tầng căn cơ trong bảng tu luyện.', { is: 'ups', n: 1 }, 0.1, 6),
  q(0, 'Tĩnh tâm', 'Ngồi thiền hai mươi giây.', { is: 'count', what: 'sit', n: 20 }, 0.12, 0, { thao: 3 }),
  q(0, 'Khí tụ đan điền', 'Đạt cấp 4.', { is: 'level', n: 4 }, 0.08, 8),
  q(0, 'Khổ luyện', 'Nâng một chiêu lên trọng 2 bằng điểm ngộ tính.', { is: 'ranks', n: 1 }, 0.1, 6),
  cave(0, 'truc', 0.12, 10, { thiet: 4 }),
  q(0, 'Có đồ mới bền', 'Mặc một món trang bị.', { is: 'worn', n: 1 }, 0.08, 8),
  q(0, 'Luyện Khí viên mãn', 'Đạt cấp 10.', { is: 'level', n: 10 }, 0.05, 10),
  rise(1),
  q(1, 'Ngã ba tiên ma', 'Chọn Tiên đạo hoặc Ma đạo.', { is: 'dao', n: 1 }, 0.08, 15),
  cave(1, 'mieu', 0.1, 15),
  q(1, 'Lò đan đầu tiên', 'Luyện một lò đan.', { is: 'count', what: 'brew', n: 1 }, 0.08, 10, { thao: 4, yeu: 2 }),
  cave(1, 'bang', 0.1, 20, { ngoc: 1 }),
  q(1, 'Bí kỹ thành hình', 'Có sáu chiêu trong tay.', { is: 'skills', n: 6 }, 0.1, 20),
  rise(2),
  q(2, 'Bạn đường', 'Thu phục một linh thú.', { is: 'pets', n: 1 }, 0.08, 20, { yeu: 4 }),
  cave(2, 'loi', 0.1, 25, { ngoc: 1 }),
  q(2, 'Nhà nông tu tiên', 'Thu hoạch linh điền hai lần.', { is: 'count', what: 'reap', n: 2 }, 0.08, 20, { sam: 1 }),
  cave(2, 'am', 0.1, 25, { ngoc: 1 }),
  q(2, 'Lửa thử vàng', 'Cường hóa trang bị ba lần.', { is: 'count', what: 'temper', n: 3 }, 0.08, 20, { thiet: 8 }),
  rise(3),
  q(3, 'Thu phục pháp bảo', 'Có một pháp bảo.', { is: 'relics', n: 1 }, 0.08, 30, { ngoc: 1 }),
  cave(3, 'dia', 0.1, 30, { ngoc: 1 }),
  q(3, 'Thuần thục', 'Luyện chiêu thêm tổng cộng tám trọng.', { is: 'ranks', n: 8 }, 0.08, 30),
  rise(4),
  cave(4, 'huyet', 0.1, 40, { ngoc: 1 }),
  cave(4, 'song', 0.1, 40, { ngoc: 2 }),
  q(4, 'Tháp cao vạn trượng', 'Vượt tầng 5 Vạn Ma Tháp. Tháp mở sau khi hạ Boss Cổ Tự.', { is: 'tower', n: 5 }, 0.1, 40),
  rise(5),
  cave(5, 'kiem', 0.1, 50, { ngoc: 2 }),
  cave(5, 'thien', 0.1, 50, { ngoc: 2 }),
  rise(6),
  cave(6, 'luan', 0.1, 60, { ngoc: 2, lien: 1 }),
  q(6, 'Người đi khắp chốn', 'Dẹp yên mười bí cảnh khác nhau.', { is: 'caves', n: 10 }, 0.1, 60, { ngoc: 2 }),
  rise(7),
  cave(7, 'vuc', 0.1, 80, { ngoc: 3, lien: 1 }),
  rise(8),
  cave(8, 'tien', 0.1, 100, { ngoc: 3, lien: 2 }),
  rise(9),
  q(9, 'Danh trấn tam giới', 'Dẹp yên cả hai mươi bí cảnh.', { is: 'caves', n: 20 }, 0.2, 200, { ngoc: 5, lien: 3 }),
];

export const DAILY = { count: 4, tu: 0.06, chest: { tu: 0.12, stones: 30, mats: { ngoc: 1, thao: 3, sam: 1 } } as Prize, hunts: 8 } as const;
type Pick = { name: string; text: string; what: CountKind; n: number; foe?: EnemyKind; realm?: number };
const DAILIES: Pick[] = [
  { name: 'Trừ gian', text: 'Hạ 20 kẻ địch.', what: 'kill', n: 20 }, { name: 'Dẹp phó bản', text: 'Hoàn thành 2 bí cảnh.', what: 'clear', n: 2 },
  { name: 'Diệt trùm', text: 'Hạ 2 Boss.', what: 'boss', n: 2 }, { name: 'Định tâm', text: 'Ngồi thiền 60 giây.', what: 'sit', n: 60 },
  { name: 'Đan hỏa', text: 'Nhóm lò luyện đan 1 lần.', what: 'brew', n: 1 }, { name: 'Vun trồng', text: 'Thu hoạch linh điền 1 lần.', what: 'reap', n: 1 },
  { name: 'Tôi luyện', text: 'Cường hóa trang bị 1 lần.', what: 'temper', n: 1 }, { name: 'Phá trại', text: 'Hạ 10 Sơn Tặc.', what: 'kill', n: 10, foe: 'bandit' },
  { name: 'Bẻ cung', text: 'Hạ 5 Cung Thủ.', what: 'kill', n: 5, foe: 'archer' },
];
const HUNTS: Pick[] = [
  ...([['bandit', 8, 0], ['archer', 4, 0], ['assassin', 4, 0], ['swordsman', 4, 1], ['monk', 3, 3]] as [EnemyKind, number, number][]).map(([foe, n, realm]): Pick => ({ name: `Truy nã ${ENEMIES[foe].name}`, text: `Hạ ${n} ${ENEMIES[foe].name}.`, what: 'kill', n, foe, realm })),
  { name: 'Săn đầu trùm', text: 'Hạ 1 Boss.', what: 'boss', n: 1 }, { name: 'Dò đường', text: 'Hoàn thành 1 bí cảnh.', what: 'clear', n: 1 }, { name: 'Quét sạch', text: 'Hạ 15 kẻ địch.', what: 'kill', n: 15 },
];

/** Sổ nhiệm vụ. step: chương đang làm, n: số đã đếm của chương đó. */
export interface QuestBook { step: number; n: number; day: number; prog: number[]; got: number[]; hunt: number; hunts: number; /** Việc của người trong giang hồ. */ folk: Folk }
export const newBook = (): QuestBook => ({ step: 0, n: 0, day: 0, prog: [0, 0, 0, 0], got: [], hunt: 0, hunts: 0, folk: {} });
const DAY = 86400_000;
export const dayOf = (now: number): number => Math.floor(now / DAY);
/** Sang ngày mới thì phần hằng ngày và treo thưởng về không. */
const today = (b: QuestBook, now: number): QuestBook => (b.day === dayOf(now) ? b : { ...b, day: dayOf(now), prog: [0, 0, 0, 0], got: [], hunt: 0, hunts: 0 });
const asQuest = (p: Pick, prize: Prize): Quest => ({ name: p.name, text: p.text, goal: { is: 'count', what: p.what, n: p.n, ...(p.foe ? { foe: p.foe } : {}) }, prize });
/** Bốn việc trong ngày. Hai việc đầu luôn là đánh đấm để ai cũng làm được ngay. */
export function dailiesOf(h: Hero, now: number): Quest[] {
  const r = makeRng((h.seed ^ (dayOf(now) * 2654435761)) >>> 0), pool = [...DAILIES], out = [pool.shift() as Pick, pool.shift() as Pick];
  while (out.length < DAILY.count) out.push(pool.splice(Math.floor(r() * pool.length) % pool.length, 1)[0]);
  return out.map((p) => asQuest(p, { tu: DAILY.tu, stones: 10 + 6 * h.realm }));
}
export function huntOf(h: Hero, now: number): Quest | null {
  const b = today(h.quest, now);
  if (b.hunts >= DAILY.hunts) return null;
  const pool = HUNTS.filter((p) => (p.realm ?? 0) <= h.realm), r = makeRng((h.seed ^ (dayOf(now) * 40503 + b.hunts * 7919 + 17)) >>> 0), p = pool[Math.floor(r() * pool.length) % pool.length];
  return asQuest(p, { tu: 0.035, stones: 8 + 5 * h.realm, mats: { thiet: 2 } });
}
/** Đã làm được bao nhiêu của một mục tiêu; count là số đếm riêng của nhiệm vụ đó. */
export function reached(h: Hero, g: Goal, count: number): number {
  const n = ((): number => {
    switch (g.is) {
      case 'count': return count;
      case 'cave': return h.trips[g.id] ? 1 : 0;
      case 'level': return levelOf(h);
      case 'realm': return h.realm;
      case 'tower': return h.tower;
      case 'skills': return h.skills.length;
      case 'ups': return h.upgrades.congLuc + h.upgrades.noiLuc + h.upgrades.hoiKhi + h.upgrades.thePhach;
      case 'dao': return h.dao ? 1 : 0;
      case 'pets': return Object.keys(h.pets).length;
      case 'relics': return h.relics.length;
      case 'worn': return Object.values(h.worn).filter(Boolean).length;
      case 'ranks': return (Object.values(h.arts) as number[]).reduce((s, r) => s + r - 1, 0);
      case 'caves': return CAVE_IDS.filter((id) => h.trips[id]).length;
    }
  })();
  return Math.min(g.n, Math.floor(n));
}
export type QuestSlot = 'main' | 'chest' | 'hunt' | number | `n:${NpcId}`;
export interface QuestView { slot: QuestSlot; quest: Quest; have: number; done: boolean; /** Đã nhận thưởng. */ taken: boolean; at: number }
/** Mọi nhiệm vụ đang có, để vẽ bảng và để nhận thưởng. */
export function questsOf(h: Hero, now: number): QuestView[] {
  const b = today(h.quest, now), out: QuestView[] = [], add = (slot: QuestSlot, quest: Quest, count: number, taken: boolean, at = h.realm): void => { const have = reached(h, quest.goal, count); out.push({ slot, quest, have, done: have >= quest.goal.n, taken, at }); };
  const c = CHAPTERS[b.step];
  if (c) add('main', c, b.n, false, c.at);
  dailiesOf(h, now).forEach((d, i) => add(i, d, b.prog[i], b.got.includes(i)));
  add('chest', { name: 'Rương hằng ngày', text: 'Nhận đủ bốn việc trong ngày.', goal: { is: 'count', what: 'kill', n: DAILY.count }, prize: DAILY.chest }, b.got.filter((x) => x < DAILY.count).length, b.got.includes(DAILY.count));
  const hunt = huntOf(h, now);
  if (hunt) add('hunt', hunt, b.hunt, false);
  for (const id of NPC_IDS) { const f = b.folk[id], q = f?.on ? NPCS[id].errands[f.s] : undefined; if (f && q) add(`n:${id}`, q, f.n, false, NPCS[id].realm); }
  return out;
}
export const questsReady = (h: Hero, now: number): number => questsOf(h, now).filter((v) => v.done && !v.taken).length;
/** Tu vi thật nhận được từ một phần thưởng. */
export const prizeTu = (p: Prize, realm: number): number => Math.round(tuSpan(realm) * p.tu);

const COUNTS: Partial<Record<Act['t'], CountKind>> = { clear: 'clear', brew: 'brew', temper: 'temper', reap: 'reap', sit: 'sit' };
/** Ghi tiến độ sau một việc đã làm được. */
export function tally(h: Hero, a: Act, r: Reply, now: number): void {
  const what = a.t === 'kill' ? 'kill' : COUNTS[a.t];
  h.quest = { ...today(h.quest, now) };
  if (!what) return;
  const n = a.t === 'sit' ? Math.max(0, Math.min(120, r.n ?? 0)) : 1, foe = a.t === 'kill' ? a.k : undefined, boss = foe !== undefined && ENEMIES[foe].boss;
  const hit = (g: Goal): number => (g.is === 'count' && (g.what === what || (g.what === 'boss' && boss)) && (!g.foe || g.foe === foe) ? n : 0);
  const b = h.quest, c = CHAPTERS[b.step], hunt = huntOf(h, now);
  if (c) b.n = Math.min(9999, b.n + hit(c.goal));
  b.prog = dailiesOf(h, now).map((d, i) => Math.min(d.goal.n, (b.prog[i] ?? 0) + hit(d.goal)));
  if (hunt) b.hunt = Math.min(hunt.goal.n, b.hunt + hit(hunt.goal));
  b.folk = Object.fromEntries(Object.entries(b.folk).map(([id, f]) => { const e = f.on ? NPCS[id as NpcId].errands[f.s] : undefined; return [id, e ? { ...f, n: Math.min(e.goal.n, f.n + hit(e.goal)) } : f]; }));
}
/** Đánh dấu đã nhận. Trả phần thưởng, hoặc lý do chưa nhận được. */
export function claim(h: Hero, slot: QuestSlot, now: number): QuestView | string {
  const v = questsOf(h, now).find((x) => x.slot === slot);
  if (!v) return 'Không có nhiệm vụ này';
  if (v.taken) return 'Đã nhận rồi';
  if (!v.done) return 'Chưa làm xong';
  const b = (h.quest = { ...today(h.quest, now) });
  if (slot === 'main') { b.step++; b.n = 0; }
  else if (slot === 'hunt') { b.hunts++; b.hunt = 0; }
  else if (typeof slot === 'string' && slot !== 'chest') { const id = slot.slice(2) as NpcId, f = b.folk[id]; if (f) b.folk = { ...b.folk, [id]: { s: f.s + 1, on: false, n: 0 } }; }
  else b.got = [...b.got, slot === 'chest' ? DAILY.count : slot];
  return v;
}
/** Nhận việc của một người. Việc đếm trạng thái mà đã làm từ trước thì xong ngay. */
export function meet(h: Hero, id: NpcId, now: number): string {
  if (!Object.hasOwn(NPCS, id)) return 'Không có người này';
  const f = h.quest.folk[id] ?? { s: 0, on: false, n: 0 };
  if (f.on) return 'Đang làm việc này rồi';
  if (!NPCS[id].errands[f.s]) return 'Người này không còn việc gì';
  h.quest = { ...today(h.quest, now), folk: { ...h.quest.folk, [id]: { ...f, on: true, n: 0 } } };
  return '';
}
export const prizeMats = (p: Prize): [MatId, number][] => Object.entries(p.mats ?? {}) as [MatId, number][];
