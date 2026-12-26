import { isLand, LAND_IDS, LANDS, WAR, warEnd, warTurn, warWinners, type LandId, type WarView } from '../src/core/war';
import { RAID, raidCap } from '../src/core/rank';
import type { Hero } from '../src/core/hero';
import type { Account, Answer, Store } from './realm';
import type { Sect } from './social';

/** Bang chiến. Chạy trong hàng một người của Realm nên không có hai việc cùng lúc. */
interface Soldier { day: number; n: number; land: LandId; /** Lượt đang đánh: lúc bắt đầu, điểm đã báo. */ at: number; run: number; sect: string }
interface War { turn: number; held: Partial<Record<LandId, string>>; names: Record<string, string>; pts: Partial<Record<LandId, Record<string, number>>>; who: Record<string, Soldier> }
const DAY = 86400_000, err = (why: string, status = 409): Answer => ({ status, body: { why } });

/** Trạng thái bang chiến lúc này. Sang kỳ mới thì chia linh địa trước, ai gọi tới đầu tiên thì làm hộ. */
export async function warNow(store: Store, now: number): Promise<War> {
  const turn = warTurn(now), w = await store.get<War>('war');
  if (w?.turn === turn) return w;
  const next: War = { turn, held: w ? warWinners(w.pts, w.held) : {}, names: {}, pts: {}, who: {} };
  for (const l of LAND_IDS) {
    const id = next.held[l], s = id ? await store.get<Sect>(`s:${id}`) : undefined;
    if (!id || !s) { delete next.held[l]; continue; }
    next.names[id] = s.name;
    if (w?.held[l] === id && !(w.pts[l]?.[id] ?? 0)) continue;
    s.fund += WAR.fund; s.log = [`Giành ${LANDS[l].name}, quỹ thêm ${WAR.fund}`, ...s.log].slice(0, 20);
    await store.put(`s:${id}`, s);
  }
  await store.put('war', next);
  return next;
}
export const landsOf = (w: War, sect: string): LandId[] => LAND_IDS.filter((l) => w.held[l] === sect);
/** Tông môn giải tán thì linh địa thành vô chủ. */
export async function warDrop(store: Store, now: number, sect: string): Promise<void> {
  const w = await warNow(store, now);
  for (const l of LAND_IDS) { if (w.held[l] === sect) delete w.held[l]; delete w.pts[l]?.[sect]; }
  await store.put('war', w);
}
/** Thắng đấu trường trước người của tông môn khác: thêm điểm cho linh địa mình vừa đánh trong kỳ này. */
export async function warDuel(store: Store, now: number, id: string, win: Hero, lose: Hero): Promise<void> {
  const mine = win.ties.sect?.id, theirs = lose.ties.sect?.id;
  if (!mine || !theirs || mine === theirs) return;
  const w = await warNow(store, now), q = w.who[id];
  if (!q || q.sect !== mine) return;
  const p = (w.pts[q.land] ??= {});
  p[mine] = (p[mine] ?? 0) + WAR.duel;
  await store.put('war', w);
}

export class Wars {
  constructor(private readonly store: Store, private readonly id: string, private readonly me: Account, private readonly now: number) {}
  private get h(): Hero { return this.me.hero; }
  private view(w: War): WarView {
    const sect = this.h.ties.sect?.id ?? null, q = w.who[this.id], day = Math.floor(this.now / DAY);
    return {
      turn: w.turn, end: warEnd(w.turn), sect, left: WAR.runs - (q?.day === day ? q.n : 0),
      lands: LAND_IDS.map((id) => { const l = Object.entries(w.pts[id] ?? {}).filter(([, p]) => p > 0).sort((a, b) => b[1] - a[1]), h = w.held[id]; return { id, holder: h ? w.names[h] ?? '' : '', mine: Math.round(sect ? w.pts[id]?.[sect] ?? 0 : 0), top: l.slice(0, WAR.shown).map(([s, p]) => ({ name: w.names[s] ?? '', p: Math.round(p), me: s === sect })) }; }),
    };
  }
  async run(d: Record<string, unknown>): Promise<Answer> {
    const w = await warNow(this.store, this.now), wrap = (extra: Record<string, unknown> = {}): Answer => ({ status: 200, body: { war: this.view(w), hero: this.h, ...extra } });
    if (d.op === 'view') return wrap();
    if (d.op === 'march') {
      const t = this.h.ties.sect, s = t ? await this.store.get<Sect>(`s:${t.id}`) : undefined, day = Math.floor(this.now / DAY), had = w.who[this.id], n = had?.day === day ? had.n : 0;
      if (!isLand(d.l)) return err('Không có linh địa này');
      if (!t || !s?.members.some((m) => m.id === this.id)) return err('Cần ở trong một tông môn');
      if (this.h.realm < WAR.realm) return err('Cần Trúc Cơ mới ra trận được');
      if (n >= WAR.runs) return err(`Mỗi ngày công phá nhiều nhất ${WAR.runs} lượt`);
      if (this.now > warEnd(w.turn) - RAID.limit * 1000) return err('Kỳ này sắp khép, chờ kỳ sau');
      w.names[t.id] = s.name; w.who[this.id] = { day, n: n + 1, land: d.l, at: this.now, run: 0, sect: t.id };
      await this.store.put('war', w);
      return wrap();
    }
    if (d.op === 'hit') {
      const q = w.who[this.id], p = Number(d.p);
      if (!q?.at || q.sect !== this.h.ties.sect?.id) return wrap();
      const add = Math.min(Number.isFinite(p) ? p : 0, raidCap(this.now - q.at), RAID.max) - q.run;
      if (add <= 0) return wrap();
      // Mỗi lượt có điểm thì được cống hiến một lần
      if (!q.run) this.h.ties.merit += WAR.merit;
      q.run += add;
      const l = (w.pts[q.land] ??= {});
      l[q.sect] = (l[q.sect] ?? 0) + add;
      await this.store.put('war', w);
      return wrap();
    }
    return err('Không có việc này', 404);
  }
}
