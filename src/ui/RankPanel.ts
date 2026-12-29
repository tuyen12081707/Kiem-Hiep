import { REALMS } from '../core/balance';
import { CAVES } from '../core/cave';
import type { Hero } from '../core/hero';
import { BOARDS, DUEL, GRADES, gradeOf, LOOKS, LOOK_IDS, RAID, raidOpen, raidTurn, seasonEnd, type BoardId, type LookId, type Match, type RankOp, type RankView, type Row } from '../core/rank';

export type RankReply = { rank?: RankView; match?: Match; wait?: number } | string;
export interface RankPort {
  on(): boolean; id(): string; now(): number; me(): Hero | null; rank(op: RankOp): Promise<RankReply>;
  duel(m: Match): Promise<string | null>; raid(): Promise<string | null>; wear(id: LookId | null): string | null; account(): void; bell(): void;
}
type Tab = 'arena' | 'boss' | 'board' | 'season';
const TABS: [Tab, string][] = [['arena', 'Đấu Trường'], ['boss', 'Thiên Yêu'], ['board', 'Phong Thần Bảng'], ['season', 'Mùa Giải']];
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
/** Còn bao lâu, đọc như người nói. */
export const span = (ms: number): string => { const m = Math.max(1, Math.ceil(ms / 60_000)); return m < 60 ? `${m} phút` : m < 1440 ? `${Math.floor(m / 60)} giờ ${m % 60} phút` : `${Math.floor(m / 1440)} ngày`; };

/** Đấu trường, Thiên Yêu, bảng xếp hạng và ngoại trang mùa. Tên người khác luôn đặt bằng textContent. */
export class RankPanel {
  readonly root = el('section', 'screen veil hidden ranked');
  private port: RankPort | null = null;
  private data: RankView | null = null;
  private tab: Tab = 'arena';
  private busy = false;
  /** Mỗi lần tìm đối thủ một số, đổi số là lần tìm cũ tự thôi. */
  private seek = 0;
  private seeking = false;
  private readonly note = el('p', 'note');
  /** Thẻ Xuất chiến, UIManager gắn vào. */ fighter: (() => HTMLElement) | null = null;
  constructor() { this.note.setAttribute('role', 'status'); }
  use(port: RankPort): void { this.port = port; }
  get ready(): boolean { return this.port !== null; }
  /** Thiên Yêu đang giáng thế. */
  get hot(): boolean { return raidOpen(this.port?.now() ?? Date.now()); }
  get shown(): boolean { return !this.root.classList.contains('hidden'); }
  open(tab: Tab = this.tab, why = ''): void {
    if (!this.port) return;
    this.tab = tab; this.tell(why, true); this.root.classList.remove('hidden'); this.draw();
    if (this.port.on()) void this.refresh();
  }
  hide(): void { if (this.seeking) this.stop(); this.root.classList.add('hidden'); }
  /** Vào tìm đối thủ ngay, dùng sau khi xong một trận. */
  again(): void { this.open('arena'); void this.find(); }

  private tell(text: string, bad = false): void { this.note.textContent = text; this.note.classList.toggle('bad', bad && text !== ''); }
  private btn(text: string, run: () => void, cls = 'btn'): HTMLButtonElement { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', run); return b; }
  private async refresh(): Promise<void> {
    if (!this.port || this.busy) return;
    this.busy = true;
    const r = await this.port.rank({ op: 'view' });
    this.busy = false;
    if (typeof r === 'string') this.tell(r, true); else if (r.rank) this.data = r.rank;
    if (this.shown && !this.seeking) this.draw();
  }

  // ───────────── Tìm đối thủ ─────────────
  private stop(): void { this.seek++; this.seeking = false; void this.port?.rank({ op: 'quit' }); }
  private async find(): Promise<void> {
    const port = this.port, my = ++this.seek, t0 = performance.now();
    if (!port || this.seeking) return;
    this.seeking = true; this.tell(''); this.draw();
    while (my === this.seek) {
      const r = await port.rank({ op: 'find' });
      if (my !== this.seek) return;
      if (typeof r === 'string') { this.seeking = false; this.seek++; this.tell(r, true); this.draw(); return; }
      if (r.match) {
        this.seek++; this.seeking = false; port.bell();
        this.tell(`Gặp ${r.match.foe.name}, ${r.match.foe.elo} điểm. Đang lên đài…`);
        const why = await port.duel(r.match);
        if (why) { this.tell(why, true); this.draw(); }
        return;
      }
      if (performance.now() - t0 > DUEL.giveUp) { this.stop(); this.tell('Chưa có ai cùng tìm lúc này. Rủ bạn cùng bấm tìm, hoặc thử lại sau.', true); this.draw(); return; }
      this.tell(`Đang tìm đối thủ ngang sức… ${Math.round((performance.now() - t0) / 1000)} giây`);
      await new Promise((ok) => setTimeout(ok, DUEL.poll));
    }
  }

  // ───────────── Vẽ ─────────────
  private draw(): void {
    const port = this.port, me = port?.me() ?? null, p = el('div', 'panel duel ties'), head = el('header'), tabs = el('nav', 'tabs'), body = el('div', 'body'), d = this.data;
    if (!port) return;
    head.append(el('h2', '', 'Tranh Hạng'), this.btn('Đóng', () => this.hide(), 'btn quiet'));
    for (const [id, name] of TABS) { const b = this.btn(name, () => { this.tab = id; if (!this.seeking) this.tell(''); this.draw(); }, ''); b.setAttribute('aria-pressed', String(this.tab === id)); tabs.append(b); }
    if (!me || !port.on()) { body.append(el('p', 'lead', me ? 'Tranh hạng cần Sổ Tu Sĩ, vì điểm do máy chủ giữ. Mở sổ miễn phí, không cần đăng ký.' : 'Hãy lập nhân vật trước.'), ...(me ? [this.btn('Mở Sổ Tu Sĩ', () => port.account(), 'btn go')] : [])); }
    else if (!d) body.append(el('p', 'lead', this.busy || !this.note.textContent ? 'Đang đọc bảng hạng…' : 'Chưa đọc được bảng hạng.'), ...(this.busy ? [] : [this.btn('Thử lại', () => void this.refresh())]));
    else if (this.tab === 'arena') this.drawArena(body, d, me);
    else if (this.tab === 'boss') this.drawBoss(body, d, me);
    else if (this.tab === 'board') this.drawBoards(body, d);
    else this.drawSeason(body, d, me);
    p.append(head, tabs, body, this.note);
    this.root.replaceChildren(p);
  }
  private bar(k: number, cls = ''): HTMLElement { const b = el('i', `fund ${cls}`), u = el('u'); u.style.transform = `scaleX(${Math.min(1, Math.max(0, k)).toFixed(3)})`; b.append(u); return b; }
  private rows(l: Row[], unit: string, none: string): HTMLElement {
    if (!l.length) return el('p', 'lead dim', none);
    const ol = el('ol', 'folk board'), id = this.port?.id();
    l.forEach((r, i) => { const li = el('li', r.id === id ? 'me' : ''), t = el('div'); if (i >= DUEL.shown) li.classList.add('far'); t.append(el('b', '', r.name), el('small', '', REALMS[r.realm]?.name ?? '')); li.append(el('i', `no n${i + 1}`, i < DUEL.shown ? String(i + 1) : '…'), t, el('span', 'score', `${r.v} ${unit}`)); ol.append(li); });
    return ol;
  }
  private drawArena(body: HTMLElement, d: RankView, me: Hero): void {
    const left = el('div', 'half'), right = el('div', 'half'), r = d.me, g = gradeOf(r.elo), next = GRADES[GRADES.indexOf(g) + 1], big = el('p', 'elo'), low = me.realm < DUEL.realm;
    big.style.setProperty('--c', g.css); big.append(el('b', '', String(r.elo)), el('span', '', g.name));
    left.append(big);
    if (next) left.append(this.bar((r.elo - g.at) / (next.at - g.at)), el('p', 'lead dim', `Còn ${next.at - r.elo} điểm nữa lên ${next.name}.`));
    left.append(el('p', 'lead', r.games ? `Mùa này ${r.games} trận, thắng ${r.win}. Cao nhất ${r.peak} điểm.` : 'Bạn chưa đấu trận nào trong mùa này.'));
    const go = this.seeking ? this.btn('Thôi tìm', () => { this.stop(); this.tell(''); this.draw(); }, 'btn') : this.btn('Tìm đối thủ', () => void this.find(), 'btn go');
    go.disabled = low; left.append(...(this.fighter ? [this.fighter()] : []), go);
    left.append(el('p', 'twist', low ? `Cần cảnh giới ${REALMS[DUEL.realm].name} mới vào đấu trường.` : `Hạ đối thủ ${DUEL.goal} lần trước thì thắng, hết ${DUEL.limit / 60} phút thì so số lần hạ. Bỏ giữa chừng tính là thua.`), el('p', 'lead dim', `Lên đài ai cũng cùng cảnh giới và tầng tu luyện, hơn nhau ở tay kiếm. Hôm nay còn ${Math.max(0, DUEL.paid - r.paid)} trận có Linh Thạch.`));
    right.append(el('h3', '', 'Cao thủ mùa này'), this.rows(d.boards.elo, 'điểm', 'Chưa ai lên đài. Trận đầu tiên có thể là của bạn.'));
    body.classList.add('two'); body.append(left, right);
  }
  private drawBoss(body: HTMLElement, d: RankView, me: Hero): void {
    const left = el('div', 'half'), right = el('div', 'half'), b = d.boss, def = CAVES[b.c as keyof typeof CAVES] ?? CAVES.yvuong, now = this.port?.now() ?? Date.now(), open = raidOpen(now) && !b.slain, name = el('h3', '', def.name), left3 = Math.max(0, RAID.perDay - me.rank.raids);
    name.style.color = def.css;
    left.append(name, el('p', 'say', def.desc), this.bar(b.hp / b.max, 'blood'), el('p', 'lead', b.slain ? 'Đã bị diệt. Thưởng đã gửi cho mọi người góp sức.' : `Máu chung còn ${Math.ceil(b.hp)}/${b.max}. ${open ? `Rút đi sau ${span(raidTurn(now) - now)}.` : ''}`));
    const go = this.btn(open ? 'Xuất trận' : `Giáng thế sau ${span((b.slain || !raidOpen(now) ? (Math.floor(now / RAID.every) + 1) * RAID.every : raidTurn(now)) - now)}`, () => void this.charge(), 'btn go');
    go.disabled = !open || b.left <= 0; left.append(go);
    left.append(el('p', 'twist', def.twist), el('p', 'lead', open ? `Lần này bạn góp ${b.mine} điểm, còn ${b.left} lượt.` : `Mỗi ba giờ hiện một lần, từ 1 giờ sáng. Hôm nay còn tham gia được ${left3} lần.`),
      el('p', 'lead dim', `Mỗi lượt ${RAID.limit / 60} phút, tự ghép với tối đa hai người cùng tầm. Đánh càng đau càng nhiều điểm, máu trừ chung cho cả máy chủ. Diệt được thì ai cũng thêm Linh Thạch và Linh Ngọc.`));
    right.append(el('h3', '', 'Góp sức lần này'), this.rows(b.folk, 'điểm', open ? 'Chưa ai ra tay.' : 'Chưa có ai.'));
    body.classList.add('two'); body.append(left, right);
  }
  private async charge(): Promise<void> {
    if (!this.port || this.busy) return;
    this.busy = true; this.tell('Đang xuất trận…');
    const why = await this.port.raid();
    this.busy = false;
    if (why) { this.tell(why, true); void this.refresh(); }
  }
  private drawBoards(body: HTMLElement, d: RankView): void {
    body.classList.add('two');
    for (const [b, none] of [['floor', 'Chưa ai lên tháp trong mùa này.'], ['hunt', 'Chưa ai săn Thiên Yêu trong mùa này.']] as [BoardId, string][]) { const x = el('div', 'half'); x.append(el('h3', '', BOARDS[b].name), this.rows(d.boards[b], BOARDS[b].unit, none)); body.append(x); }
  }
  private drawSeason(body: HTMLElement, d: RankView, me: Hero): void {
    const r = me.rank, now = this.port?.now() ?? Date.now(), ul = el('ul', 'folk looks');
    body.append(el('p', 'lead', `Mùa ${d.me.season}, còn ${span(seasonEnd(d.me.season) - now)}. Hết mùa, mười hạng đầu mỗi bảng nhận danh hiệu Phong Thần và Linh Thạch, điểm đấu trường co về gần ${DUEL.start}. Danh hiệu và y phục đã mở thì giữ mãi.`));
    for (const id of LOOK_IDS) {
      const l = LOOKS[id], has = r.looks.includes(id), li = el('li', has ? 'has' : ''), t = el('div'), n = el('b', '', l.name), at = l.goal.by === 'top' ? -1 : l.goal.by === 'peak' ? d.me.peak : d.me[l.goal.by];
      n.style.color = l.css; t.append(n, el('small', '', `${l.robe === undefined ? 'Danh hiệu' : 'Y phục'}. ${l.how}${!has && at >= 0 ? `, đang ${at}` : ''}`)); li.append(t);
      if (has && l.robe === undefined) { const on = r.title === id; li.append(this.btn(on ? 'Đang đeo' : 'Đeo', () => { const why = this.port?.wear(on ? null : id); this.tell(why ?? (on ? 'Đã cất danh hiệu' : `Từ nay người khác thấy bạn là ${l.name}`), !!why); this.draw(); }, on ? 'btn on' : 'btn')); }
      else li.append(el('span', 'score', has ? 'Mặc ở Đổi Dung Mạo' : 'Chưa mở'));
      ul.append(li);
    }
    body.append(ul);
  }
}
