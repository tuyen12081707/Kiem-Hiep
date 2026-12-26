import { ELEMENT_INFO, MASTERY, REALMS } from '../core/balance';
import { ODD_ROOTS, PATHS, rootName, type PathId, type Roots } from '../core/build';
import { levelOf, LEVEL, phaseName, stepOf, toNext, trainable, tuCap, tuSpan } from '../core/level';
import { NPC_IDS, NPCS } from '../core/npcs';
import { CHAPTERS, DAILY, prizeMats, prizeTu, questsOf, type QuestView } from '../core/quests';
import type { SkillId } from '../core/types';
import { DAO, DAOS, plotCount, totalUpgrades, tuSpeed, TU, veinReady, WASH, washCost, type Act, type DaoId } from '../core/hero';
import { BREW, canWater, CROPS, CROP_IDS, FARM, forgeCost, GEAR, GEM, GEMS, GEM_IDS, gemKey, itemMods, itemName, itemScore, MATS, MAT_IDS, modLines, PET, PETS, PET_IDS, PILLS, PILL_IDS, RELIC, RELICS, RELIC_IDS, ripeAt, ROOMS, ROOM_IDS, salvage, SLOTS, SLOT_IDS, sockets, STAT_NAMES, temperCost, TIERS, type Item, type MatId, type PillId, type Slot } from '../core/items';
import type { Player } from '../entities/Player';
import { PATH_ICONS, SLOT_ICONS } from './icons';

export type TabId = 'tu' | 'nv' | 'do' | 'che' | 'phu' | 'thu';
export const TABS: Record<TabId, string> = { tu: 'Tu luyện', nv: 'Nhiệm vụ', do: 'Hành trang', che: 'Luyện chế', phu: 'Động phủ', thu: 'Linh thú, pháp bảo' };
type Do = (a: Act) => void;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', html = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };
const btn = (text: string, run: () => void, off: string | boolean = false, cls = 'btn'): HTMLButtonElement => { const b = el('button', cls, text); b.type = 'button'; b.disabled = !!off; if (typeof off === 'string' && off) b.title = off; b.addEventListener('click', run); return b; };
const mat = (k: MatId, n: number, have: number): string => `<span class="mat${have < n ? ' short' : ''}" title="${MATS[k].desc}"><i style="--m:${MATS[k].css}"></i>${MATS[k].name} ${have}/${n}</span>`;
export const needLine = (p: Player, need: Partial<Record<MatId, number>>, stones = 0): string => [...MAT_IDS.filter((k) => need[k]).map((k) => mat(k, need[k] ?? 0, p.hold.mats[k])), ...(stones ? [`<span class="mat${p.stones < stones ? ' short' : ''}">${stones} Linh Thạch</span>`] : [])].join('');
export const span = (ms: number): string => { const m = Math.max(1, Math.ceil(ms / 60000)); return m < 60 ? `${m} phút` : `${Math.floor(m / 60)} giờ${m % 60 ? ` ${m % 60} phút` : ''}`; };
const rootLine = (r: Roots): string => `<b>${rootName(r)}</b> ${r.els.map((e) => `<em style="color:${ELEMENT_INFO[e].css}">${ELEMENT_INFO[e].name}</em>`).join(' ')}${r.odd ? ` ${ODD_ROOTS[r.odd].desc}` : ''}`;

// ───────────── Tu luyện: tu vi, đạo, tẩy tủy ─────────────
export function tuBar(p: Player): HTMLElement {
  const h = p.hero(), step = stepOf(p.realm, h.tu), { from, to } = toNext(h), perHour = Math.round((tuSpan(p.realm) * 60 * tuSpeed(h)) / TU.away), have = Math.floor(h.tu);
  return el('div', 'tuvi', `<div><b class="lvl">Cấp ${levelOf(h)}</b><span>${phaseName(h)}</span></div><i><u style="transform:scaleX(${to ? Math.min(1, (h.tu - from) / (to - from)) : 1})"></u></i><p>${to ? `Tu vi ${have}/${Math.ceil(to)} để lên cấp ${levelOf(h) + 1}.` : `Tu vi đã đầy ${have}/${Math.round(tuSpan(p.realm))}.`} Làm nhiệm vụ, hạ địch, dẹp bí cảnh, thiền, hoặc bế quan khi thoát game (${perHour} mỗi giờ, tối đa 12 giờ).</p><span class="steps">${Array.from({ length: LEVEL.perRealm }, (_, k) => `<s class="${k < step ? 'on' : ''}"></s>`).join('')}</span>`);
}
/** Ba điều kiện đột phá, thiếu gì thấy ngay. */
export function riseList(p: Player): HTMLElement | null {
  const n = REALMS[p.realm + 1];
  if (!n) return null;
  const need = (p.realm + 1) * LEVEL.perRealm, ups = totalUpgrades({ upgrades: p.upgrades }), row = (ok: boolean, label: string, now: number, goal: number): string => `<li class="${ok ? 'ok' : ''}"><b>${label} ${goal}</b><span>${ok ? 'Đủ' : `đang ${now}`}</span></li>`;
  return el('ul', 'rise', row(p.level >= need, 'Cấp tu luyện', p.level, need) + row(ups >= n.upgrades, 'Tầng căn cơ', ups, n.upgrades) + row(p.stones >= n.cost, 'Linh Thạch', p.stones, n.cost));
}
/** Người chơi cũ chưa chọn đường tu thì chọn tại đây. */
export function pathBox(p: Player, run: Do): HTMLElement | null {
  if (p.build.path) return null;
  const s = el('section', 'dao-pick', '<h3>Chọn đường tu</h3><p>Mỗi đường có bốn bí kỹ riêng, chiêu đầu được tặng ngay. Chọn rồi không đổi được.</p>'), row = el('div', 'dao-row two-up');
  for (const id of Object.keys(PATHS) as PathId[]) row.append(btn(`${PATH_ICONS[id]}<b>${PATHS[id].name}</b><span>${PATHS[id].power}</span>`, () => run({ t: 'path', id }), false, 'btn dao-btn'));
  s.append(row);
  return s;
}
/** Nút luyện một chiêu lên trọng kế. */
export function trainBtn(p: Player, id: SkillId, run: Do): HTMLElement | null {
  if (!trainable(id)) return null;
  const rank = p.rank(id), top = rank >= MASTERY.max;
  return btn(top ? 'Viên mãn' : `Luyện (${rank} điểm)`, () => run({ t: 'train', id }), top ? true : p.insight < rank && `Cần ${rank} điểm ngộ tính, đang có ${p.insight}`, 'btn train');
}
export const rankMark = (p: Player, id: SkillId): string => (trainable(id) ? `<span class="rank" title="Trọng ${p.rank(id)}/${MASTERY.max}">${Array.from({ length: MASTERY.max }, (_, i) => `<i class="${i < p.rank(id) ? 'on' : ''}"></i>`).join('')}</span>` : '');
export function insightRow(p: Player, run: Do): HTMLElement {
  const used = Object.keys(p.hold.arts).length > 0, r = el('div', 'row insight', `<div><b>Ngộ tính: ${p.insight} điểm</b><p>Mỗi cấp được một điểm. Luyện một trọng: uy lực +${MASTERY.power * 100}%, hồi chiêu −${MASTERY.haste * 100}%. Trọng 3 và 5 của bí kỹ còn thêm nhát.</p></div>`);
  if (used) r.append(btn(`Thu lại điểm (${MASTERY.forget})`, () => run({ t: 'forget' }), p.stones < MASTERY.forget && 'Chưa đủ Linh Thạch'));
  return r;
}

// ───────────── Nhiệm vụ ─────────────
export const prizeLine = (p: Player, v: QuestView): string => [`<span class="mat tu">+${prizeTu(v.quest.prize, Math.min(p.realm, v.at))} tu vi</span>`, ...(v.quest.prize.stones ? [`<span class="mat">${v.quest.prize.stones} Linh Thạch</span>`] : []), ...prizeMats(v.quest.prize).map(([k, n]) => `<span class="mat"><i style="--m:${MATS[k].css}"></i>${n} ${MATS[k].name}</span>`)].join('');
export function questTab(p: Player, run: Do): HTMLElement {
  const box = el('div', 'tab rows quests'), now = p.clock(), list = questsOf(p.hero(), now), full = tuCap(p.realm) - p.hold.tu < 1 && p.realm < REALMS.length - 1;
  const left = 86400_000 - (now % 86400_000), row = (v: QuestView): HTMLElement => {
    const have = Math.min(v.quest.goal.n, Math.floor(v.have)), r = el('div', `row quest${v.taken ? ' taken' : v.done ? ' ready' : ''}`, `<div><b>${v.quest.name}</b><p>${v.quest.text}</p><p class="cost">${prizeLine(p, v)}</p></div><div class="prog"><span>${have}/${v.quest.goal.n}</span><i><u style="transform:scaleX(${have / v.quest.goal.n})"></u></i></div>`);
    r.append(v.taken ? el('div', 'own', 'Đã nhận') : btn(v.done ? 'Nhận thưởng' : 'Chưa xong', () => run({ t: 'claim', q: v.slot }), !v.done || (full && 'Tu vi đã đầy, hãy đột phá rồi nhận')));
    return r;
  };
  if (full) box.append(el('p', 'warnline', 'Tu vi đã đầy. Đột phá trước rồi hãy nhận thưởng, để không phí tu vi.'));
  const main = list.find((v) => v.slot === 'main');
  box.append(el('h3', '', `Tu tiên lộ<small>Bước ${Math.min(CHAPTERS.length, p.hold.quest.step + 1)}/${CHAPTERS.length}</small>`), main ? row(main) : el('p', 'none', 'Đã đi hết con đường. Việc hằng ngày và lệnh săn vẫn còn mỗi ngày.'));
  const next = CHAPTERS[p.hold.quest.step + 1];
  if (main && next) box.append(el('p', 'none next', `Bước sau: ${next.name}`));
  box.append(el('h3', '', `Việc hằng ngày<small>Đổi mới sau ${span(left)}</small>`), ...list.filter((v) => typeof v.slot === 'number' || v.slot === 'chest').map(row));
  // Người quen: việc đang làm, việc mới của người đã gặp, và chỗ tìm người chưa gặp
  const folk = p.hold.quest.folk, met = NPC_IDS.filter((id) => folk[id]), open = met.filter((id) => NPCS[id].errands[folk[id]?.s ?? 0]), fresh = NPC_IDS.filter((id) => !folk[id]);
  box.append(el('h3', '', `Người trong giang hồ<small>Đã gặp ${met.length}/${NPC_IDS.length}</small>`));
  for (const id of open) {
    const v = list.find((q) => q.slot === `n:${id}`), n = NPCS[id];
    if (v) { const r = row(v); (r.querySelector('b') as HTMLElement).append(el('small', 'from', n.name)); box.append(r); }
    else { const e = n.errands[folk[id]?.s ?? 0], r = el('div', 'row quest', `<div><b>${e.name}<small class="from">${n.name}</small></b><p>${e.text}</p></div><div class="prog"></div>`); r.append(btn('Nhận việc', () => run({ t: 'meet', w: id }), false)); box.append(r); }
  }
  if (fresh.length) box.append(el('p', 'none next', `Chưa gặp: ${fresh.slice(0, 3).map((id) => `${NPCS[id].name} ở ${NPCS[id].where}`).join(', ')}.`));
  const hunt = list.find((v) => v.slot === 'hunt');
  box.append(el('h3', '', `Lệnh săn<small>Hôm nay ${p.hold.quest.day === Math.floor(now / 86400_000) ? p.hold.quest.hunts : 0}/${DAILY.hunts}</small>`), hunt ? row(hunt) : el('p', 'none', 'Hôm nay đã nhận hết lệnh săn, mai quay lại.'));
  return box;
}
export function daoBox(p: Player, run: Do): HTMLElement | null {
  if (p.realm < DAO.realm) return null;
  const s = el('section', 'dao-pick', p.hold.dao ? `<h3>${DAOS[p.hold.dao].name}</h3><p>${DAOS[p.hold.dao].desc}</p>` : '<h3>Chọn đạo</h3><p>Tiên hay ma, mỗi đạo có hai chiêu riêng. Lần đầu không tốn gì.</p>'), row = el('div', 'dao-row');
  for (const id of Object.keys(DAOS) as DaoId[]) { if (id === p.hold.dao) continue; const b = btn(p.hold.dao ? `Chuyển sang ${DAOS[id].name} (${DAO.change})` : `<b>${DAOS[id].name}</b><span>${DAOS[id].desc}</span>`, () => run({ t: 'dao', id }), p.hold.dao && p.stones < DAO.change ? 'Chưa đủ Linh Thạch' : false, 'btn dao-btn'); b.style.setProperty('--d', DAOS[id].css); row.append(b); }
  s.append(row);
  return s;
}
export function washRow(p: Player, run: Do): HTMLElement {
  const { fresh, dan, washes } = p.hold;
  if (fresh) {
    const r = el('div', 'row wash', `<div><b>Linh căn mới</b><p>Đang có: ${rootLine(p.build.roots)}</p><p>Vừa tẩy ra: ${rootLine(fresh)}</p></div>`), two = el('div', 'two');
    two.append(btn('Nhận căn mới', () => run({ t: 'root', keep: true })), btn('Giữ căn cũ', () => run({ t: 'root', keep: false })));
    r.append(two);
    return r;
  }
  const free = dan.tayTuy > 0, cost = washCost(washes), r = el('div', 'row wash', `<div><b>Tẩy tủy linh căn</b><p>${p.build.roots.els.length ? rootLine(p.build.roots) : 'Chưa có linh căn'}. Tẩy xong được chọn giữ căn cũ hay nhận căn mới.</p></div>`);
  r.append(btn(p.realm < WASH.realm ? `Cần ${REALMS[WASH.realm].name}` : free ? `Dùng Tẩy Tủy Đan (${dan.tayTuy})` : `Tẩy (${cost})`, () => run({ t: 'wash' }), p.realm < WASH.realm || (!free && p.stones < cost)));
  return r;
}

// ───────────── Hành trang ─────────────
const face = (i: Item | null, s: Slot): string => `<span class="gem" style="--t:${i ? TIERS[i.tier].css : '#5a5346'}">${SLOT_ICONS[s]}${i?.plus ? `<sup>+${i.plus}</sup>` : ''}</span>`;
let picked = -1;
/** Lỗ khảm của món đang xem: bấm viên đang có để khảm, bấm viên đã khảm để tháo. */
function socketBox(p: Player, it: Item, run: Do): HTMLElement {
  const box = el('div', 'socks'), n = sockets(it), set = it.gems ?? [], row = el('div', 'sockrow');
  for (let i = 0; i < Math.floor(GEAR.maxPlus / GEM.step); i++) {
    const g = set[i];
    if (g) { const d = GEMS[g[0]], b = btn(`<i style="--g:${d.css}"></i>${g[1]}`, () => run({ t: 'pry', id: it.id, i }), p.stones < GEM.pry * g[1] && 'Chưa đủ Linh Thạch', 'sock full'); b.title = `${d.name} cấp ${g[1]}. Bấm để tháo, tốn ${GEM.pry * g[1]} Linh Thạch`; b.setAttribute('aria-label', b.title); row.append(b); }
    else row.append(el('span', `sock${i < n ? '' : ' shut'}`, i < n ? 'Trống' : `+${(i + 1) * GEM.step}`));
  }
  box.append(el('b', '', 'Khảm ngọc'), row);
  if (set.length < n) {
    const own = GEM_IDS.filter((g) => !set.some(([k]) => k === g)).flatMap((g) => Array.from({ length: GEM.max }, (_, i): [typeof g, number] => [g, GEM.max - i])).filter(([g, l]) => (p.hold.gems[gemKey(g, l)] ?? 0) > 0), pick = el('div', 'sockrow');
    for (const [g, l] of own) { const d = GEMS[g], b = btn(`<i style="--g:${d.css}"></i>${l}`, () => run({ t: 'inlay', id: it.id, g, l }), false, 'sock'); b.title = `Khảm ${d.name} cấp ${l}: ${STAT_NAMES[d.stat].toLowerCase()} +${(d.per * l * 100).toFixed(1)}%`; b.setAttribute('aria-label', b.title); pick.append(b); }
    box.append(own.length ? pick : el('p', 'cost', 'Chưa có ngọc, mài ở mục Luyện chế'));
  }
  return box;
}
export function bagTab(p: Player, run: Do, redraw: () => void): HTMLElement {
  const box = el('div', 'tab bagtab'), left = el('div', 'worn'), mid = el('div', 'bag'), right = el('aside', 'detail'), { worn, bag, mats } = p.hold;
  const all = [...SLOT_IDS.map((s) => worn[s]), ...bag].filter((x): x is Item => x !== null);
  if (!all.some((x) => x.id === picked)) picked = all[0]?.id ?? -1;
  const choose = (i: Item): void => { picked = i.id; redraw(); };
  for (const s of SLOT_IDS) { const i = worn[s], b = btn(`${face(i, s)}<b>${SLOTS[s].name}</b><small>${i ? itemName(i) : 'Trống'}</small>`, () => i && choose(i), false, `wslot${i?.id === picked ? ' sel' : ''}`); left.append(b); }
  mid.append(el('h3', '', `Túi đồ<small>${bag.length}/${GEAR.bag}</small>`));
  const grid = el('div', 'grid');
  for (const i of [...bag].sort((a, b) => itemScore(b) - itemScore(a))) { const w = worn[i.slot], up = !w || itemScore(i) > itemScore(w), b = btn(`${face(i, i.slot)}${up ? '<em>▲</em>' : ''}`, () => choose(i), false, `cell${i.id === picked ? ' sel' : ''}`); b.title = itemName(i); b.setAttribute('aria-label', itemName(i)); grid.append(b); }
  if (!bag.length) grid.append(el('p', 'none', 'Chưa có gì. Địch có lúc rơi trang bị, Boss luôn rơi.'));
  mid.append(grid);
  const junk = bag.filter((i) => { const w = worn[i.slot]; return w && itemScore(i) < itemScore(w) && i.tier < 3; });
  if (junk.length) mid.append(btn(`Phân giải ${junk.length} món kém hơn đồ đang mặc`, () => run({ t: 'melt', ids: junk.map((i) => i.id) }), false, 'btn wide'));
  mid.append(el('h3', '', 'Nguyên liệu'), el('div', 'mats', MAT_IDS.map((k) => `<span class="mat" title="${MATS[k].desc}"><i style="--m:${MATS[k].css}"></i>${MATS[k].name} <b>${mats[k]}</b></span>`).join('')));
  const it = all.find((x) => x.id === picked);
  if (it) {
    const on = worn[it.slot]?.id === it.id, c = temperCost(it), t = TIERS[it.tier], w = worn[it.slot], top = it.plus >= GEAR.maxPlus, back = salvage(it);
    right.append(el('h3', '', `<span style="color:${t.css}">${itemName(it)}</span>`), el('p', 'sub', `${t.name}, ${SLOTS[it.slot].name.toLowerCase()}, ${REALMS[it.lv].name} kỳ`), el('ul', '', modLines(itemMods(it)).map((l) => `<li>${l}</li>`).join('')));
    if (w && !on) right.append(el('p', 'sub', `Đang mặc: ${itemName(w)}`), el('ul', 'old', modLines(itemMods(w)).map((l) => `<li>${l}</li>`).join('')));
    right.append(on ? btn('Tháo ra', () => run({ t: 'off', s: it.slot }), bag.length >= GEAR.bag && 'Túi đã đầy') : btn('Mặc vào', () => run({ t: 'wear', id: it.id })));
    const cost = el('p', 'cost', top ? 'Đã cường hóa tới bậc cao nhất' : `${needLine(p, { thiet: c.thiet, ngoc: c.ngoc }, c.stones)}<br>Thành công ${Math.round(GEAR.rate[it.plus] * 100)}%, hỏng chỉ mất nguyên liệu`);
    right.append(cost, btn(top ? 'Đã tới bậc cao nhất' : `Cường hóa +${it.plus + 1}`, () => run({ t: 'temper', id: it.id }), top || p.stones < c.stones || mats.thiet < c.thiet || mats.ngoc < c.ngoc));
    right.append(socketBox(p, it, run));
    if (!on) right.append(btn(`Phân giải (${back.thiet} Huyền Thiết${back.ngoc ? `, ${back.ngoc} Linh Ngọc` : ''})`, () => run({ t: 'melt', ids: [it.id] }), false, 'btn quiet'));
  } else right.append(el('p', 'none', 'Chọn một món để xem.'));
  box.append(left, mid, right);
  return box;
}

// ───────────── Luyện chế ─────────────
export function craftTab(p: Player, run: Do, openFire: (id: PillId) => void): HTMLElement {
  const box = el('div', 'tab rows'), { dan, buffs, mats } = p.hold, now = p.clock();
  box.append(el('h3', '', 'Luyện đan<small>Canh lửa khéo thì được nhiều viên hơn</small>'));
  for (const id of PILL_IDS) {
    const d = PILLS[id], low = p.realm < d.realm, lack = MAT_IDS.some((k) => mats[k] < (d.need[k] ?? 0)), left = (buffs[id] ?? 0) - now;
    const r = el('div', `row${low ? ' locked' : ''}`, `<div><b>${d.name}</b> <span class="have">có ${dan[id]}</span>${left > 0 ? `<span class="live">còn ${span(left)}</span>` : ''}<p>${d.desc}</p><p class="cost">${needLine(p, d.need)}</p></div>`), two = el('div', 'two');
    if (id !== 'tayTuy') two.append(btn('Dùng', () => run({ t: 'eat', id }), dan[id] < 1 && 'Hết đan'));
    two.append(btn(low ? `Cần ${REALMS[d.realm].name}` : 'Nhóm lò', () => openFire(id), low || lack));
    r.append(two); box.append(r);
  }
  const c = forgeCost(p.realm), full = p.hold.bag.length >= GEAR.bag;
  box.append(el('h3', '', `Rèn đồ<small>Ra món ngẫu nhiên đúng ô đã chọn, bậc ${REALMS[p.realm].name}</small>`));
  const r = el('div', 'row', `<div><b>Lò rèn</b><p class="cost">${needLine(p, { thiet: c.thiet }, c.stones)}</p></div>`), g = el('div', 'forge');
  for (const s of SLOT_IDS) g.append(btn(`${SLOT_ICONS[s]}<span>${SLOTS[s].name}</span>`, () => run({ t: 'forge', s }), full ? 'Túi đã đầy' : p.stones < c.stones || mats.thiet < c.thiet, 'btn anvil'));
  r.append(g); box.append(r);
  box.append(el('h3', '', `Ngọc khảm<small>Mỗi viên tốn ${GEM.cut.ngoc} Linh Ngọc và ${GEM.cut.stones} Linh Thạch</small>`), gemBox(p, run));
  return box;
}
/** Mài và gộp ngọc. */
function gemBox(p: Player, run: Do): HTMLElement {
  const box = el('div', 'gembox'), { gems, mats } = p.hold;
  for (const g of GEM_IDS) {
    const d = GEMS[g], own = Array.from({ length: GEM.max }, (_, i) => gems[gemKey(g, i + 1)] ?? 0), r = el('div', 'row', `<div><b style="color:${d.css}">${d.name}</b> <span class="have">${own.map((n, i) => (n ? `cấp ${i + 1}: ${n}` : '')).filter(Boolean).join(', ') || 'chưa có'}</span><p>${STAT_NAMES[d.stat]} +${(d.per * 100).toFixed(1)}% mỗi cấp</p></div>`), two = el('div', 'two'), at = own.findIndex((n, i) => n >= GEM.fuse && i < GEM.max - 1);
    two.append(btn(at < 0 ? `Gộp ${GEM.fuse} viên` : `Gộp lên cấp ${at + 2} (${GEM.fuseStones * (at + 1)})`, () => run({ t: 'fuse', g, l: at + 1 }), at < 0 ? `Cần ${GEM.fuse} viên cùng cấp` : p.stones < GEM.fuseStones * (at + 1)), btn('Mài', () => run({ t: 'cut', g }), p.stones < GEM.cut.stones || mats.ngoc < GEM.cut.ngoc));
    r.append(two); box.append(r);
  }
  return box;
}
/** Canh lửa: ba nhịp, kim lửa chạy qua lại, thu lửa khi kim nằm trong vùng sáng. Trả chất lượng 0..1. */
export function fireGame(id: PillId, done: (q: number) => void, cancel: () => void): HTMLElement {
  const wrap = el('div', 'fire'), panel = el('div', 'panel', `<h2>${PILLS[id].name}</h2><p>Thu lửa khi kim nằm trong vùng sáng. Ba nhịp, mỗi nhịp nhanh hơn.</p><div class="gauge"><b></b><i></i></div><p class="say"></p>`), bar = panel.querySelector('.gauge') as HTMLElement, zone = bar.querySelector('b') as HTMLElement, pin = bar.querySelector('i') as HTMLElement, say = panel.querySelector('.say') as HTMLElement;
  let round = 0, total = 0, t0 = performance.now(), mid = 0.5, live = true, hold = 0;
  const aim = (): void => { mid = 0.25 + Math.random() * 0.5; zone.style.left = `${mid * 100}%`; t0 = performance.now() - Math.random() * 900; };
  const at = (): number => { const u = ((performance.now() - t0) / (1500 - round * 330)) % 2; return u < 1 ? u : 2 - u; };
  const tick = (): void => { if (!live || !wrap.isConnected) return; if (performance.now() > hold) { pin.style.transform = `translateX(${at() * bar.clientWidth}px)`; } requestAnimationFrame(tick); };
  const take = btn('Thu lửa', () => {
    if (!live || performance.now() < hold) return;
    const d = Math.abs(at() - mid), q = d < 0.035 ? 1 : Math.max(0, 1 - (d - 0.035) / 0.24);
    total += q; round++;
    say.textContent = q >= 1 ? 'Hỏa hầu vừa đúng!' : q > 0.6 ? 'Lửa khá đều' : q > 0.2 ? 'Lửa hơi lệch' : 'Lửa loạn';
    if (round >= BREW.rounds) { live = false; take.disabled = true; setTimeout(() => done(total / BREW.rounds), 450); return; }
    hold = performance.now() + 350; setTimeout(aim, 350);
  });
  panel.append(take, btn('Thôi, tắt lò', () => { live = false; cancel(); }, false, 'btn quiet'));
  wrap.append(panel); aim(); requestAnimationFrame(tick);
  return wrap;
}

// ───────────── Động phủ ─────────────
export function homeTab(p: Player, run: Do, enter: (() => void) | null): HTMLElement {
  const box = el('div', 'tab rows'), now = p.clock(), hero = p.hero(), n = plotCount(hero), got = veinReady(hero, now);
  if (enter) { const r = el('div', 'row', '<div><b>Động phủ của bạn</b><p>Vào nhà dạo chơi, chăm vườn, đón bạn bè ghé thăm.</p></div>'); r.append(btn('Vào động phủ', enter)); box.append(r); }
  box.append(el('h3', '', `Linh điền<small>${n} ô, tưới tối đa ${FARM.waters} lần, mỗi lần chín nhanh hơn ${FARM.water * 100}%</small>`));
  const field = el('div', 'field');
  for (let i = 0; i < n; i++) {
    const plot = p.hold.plots[i] ?? null, cell = el('div', `plot${plot ? ` c-${plot.crop}` : ''}`);
    if (plot) {
      const ripe = ripeAt(plot) - now;
      cell.append(el('b', '', MATS[plot.crop].name), el('small', '', ripe <= 0 ? 'Đã chín' : `Còn ${span(ripe)}`), el('i', 'grow', `<u style="transform:scaleX(${Math.min(1, Math.max(0, (now - plot.at) / (ripeAt(plot) - plot.at)))})"></u>`));
      if (plot.lost) cell.append(el('small', 'lost', `Mất trộm ${plot.lost} cây`));
      cell.append(ripe <= 0 ? btn(`Thu ${CROPS[plot.crop].yield - plot.lost}`, () => run({ t: 'reap', i })) : btn(plot.wet >= FARM.waters ? 'Đủ nước' : canWater(plot, now) ? 'Tưới' : 'Đất còn ẩm', () => run({ t: 'water', i }), !canWater(plot, now)));
    } else {
      cell.append(el('b', '', 'Đất trống'));
      for (const c of CROP_IDS) cell.append(btn(`${MATS[c].name} (${CROPS[c].cost})`, () => run({ t: 'sow', i, c }), p.realm < CROPS[c].realm ? `Cần ${REALMS[CROPS[c].realm].name}` : p.stones < CROPS[c].cost, 'btn seed'));
    }
    field.append(cell);
  }
  box.append(field, el('h3', '', 'Xây dựng'));
  for (const id of ROOM_IDS) {
    const d = ROOMS[id], lv = p.hold.rooms[id], max = lv >= d.max, r = el('div', 'row', `<div><b>${d.name}</b><p>${d.desc}</p></div><div class="pips">${Array.from({ length: d.max }, (_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('')}</div>`), two = el('div', 'two');
    if (id === 'vein' && lv) two.append(btn(got ? `Thu ${got} Linh Thạch` : 'Đang kết tinh', () => run({ t: 'vein' }), !got));
    two.append(btn(max ? 'Viên mãn' : `${lv ? 'Nâng' : 'Khai mở'} (${d.cost(lv)})`, () => run({ t: 'room', id }), max || p.stones < d.cost(lv)));
    r.append(two); box.append(r);
  }
  return box;
}

// ───────────── Linh thú, pháp bảo ─────────────
export function aideTab(p: Player, run: Do): HTMLElement {
  const box = el('div', 'tab rows'), { pets, pet, relics, held } = p.hold;
  box.append(el('h3', '', 'Linh thú<small>Đi theo một con, tự ra chiêu</small>'));
  for (const id of PET_IDS) {
    const d = PETS[id], lv = pets[id] ?? 0, low = p.realm < d.realm, r = el('div', `row${lv ? '' : ' locked'}`, `<div><b style="color:${d.css}">${d.name}</b>${lv ? ` <span class="have">cấp ${lv}</span>` : ''}<p>${d.desc}</p></div>`), two = el('div', 'two');
    if (lv) two.append(btn(pet === id ? 'Cho nghỉ' : 'Mang theo', () => run({ t: 'pet', id })), btn(lv >= PET.maxLv ? 'Trưởng thành' : `Nuôi (${PET.feed(lv)})`, () => run({ t: 'feed', id }), lv >= PET.maxLv || p.stones < PET.feed(lv)));
    else two.append(btn(low ? `Cần ${REALMS[d.realm].name}` : `Thu phục (${d.cost})`, () => run({ t: 'pet', id }), low || p.stones < d.cost));
    r.append(two); box.append(r);
  }
  box.append(el('h3', '', `Pháp bảo<small>Mang ${held.length}/${RELIC.carry} món</small>`));
  for (const id of RELIC_IDS) {
    const d = RELICS[id], own = relics.includes(id), on = held.includes(id), low = p.realm < d.realm, r = el('div', `row${own ? '' : ' locked'}`, `<div><b style="color:${d.css}">${d.name}</b>${on ? ` <span class="have">ô ${held.indexOf(id) + 1}</span>` : ''}<p>${d.desc} Tốn ${d.mp} nội lực, hồi ${d.cooldown} giây.</p></div>`);
    r.append(own ? btn(on ? 'Cất đi' : 'Mang theo', () => run({ t: 'hold', id }), !on && held.length >= RELIC.carry && 'Đang mang đủ hai món') : btn(low ? `Cần ${REALMS[d.realm].name}` : `Mua (${d.cost})`, () => run({ t: 'relic', id }), low || p.stones < d.cost));
    box.append(r);
  }
  return box;
}
