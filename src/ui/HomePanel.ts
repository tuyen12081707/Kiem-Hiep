import { cleanName } from '../core/build';
import { REALM_URL } from '../net/realm';

export interface Friend { id: string; name: string }
const KEY = 'than-kiem-luc.banbe', MAX = 30, ID = /^t[0-9a-f]{16}$/;
export const isHomeId = (s: string): boolean => ID.test(s);
/** Sổ bằng hữu chỉ nằm trên máy này: mã động phủ và tên. */
export const friends = {
  list(): Friend[] { try { const d: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(d) ? d.flatMap((f: { id?: unknown; name?: unknown } | null) => (f && typeof f.id === 'string' && isHomeId(f.id) ? [{ id: f.id, name: cleanName(typeof f.name === 'string' ? f.name : '') || 'Vô Danh' }] : [])).slice(0, MAX) : []; } catch { return []; } },
  has(id: string): boolean { return friends.list().some((f) => f.id === id); },
  set(id: string, name: string, on: boolean): void { if (!isHomeId(id)) return; const l = friends.list().filter((f) => f.id !== id); if (on) l.unshift({ id, name }); try { localStorage.setItem(KEY, JSON.stringify(l.slice(0, MAX))); } catch { /* bộ nhớ đầy */ } },
};
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

/** Cửa vào động phủ: về nhà mình, hoặc ghé nhà bằng hữu. */
export class HomePanel {
  readonly root = el('section', 'screen veil hidden');
  private busy = false;
  constructor(private readonly go: (who: string) => Promise<string | null>) {}
  /** mine rỗng nghĩa là chưa có sổ tu sĩ. */
  open(mine: string, why = ''): void { this.draw(mine, why); this.root.classList.remove('hidden'); }
  hide(): void { this.busy = false; this.root.classList.add('hidden'); }
  private draw(mine: string, why: string): void {
    const p = el('div', 'panel duel home'), note = el('p', 'note bad', why), btn = (t: string, run: () => void, cls = 'btn'): HTMLButtonElement => { const b = el('button', cls, t); b.type = 'button'; b.addEventListener('click', run); return b; };
    note.setAttribute('role', 'status');
    const run = async (who: string): Promise<void> => { if (this.busy) return; this.busy = true; note.classList.remove('bad'); note.textContent = 'Đang mở cổng…'; const e = await this.go(who); this.busy = false; note.classList.add('bad'); note.textContent = e ?? ''; };
    p.append(el('h2', '', 'Động Phủ'), el('p', 'lead', 'Gieo linh dược, khai mở linh tuyền, đón bằng hữu ghé chơi.'), btn('Về động phủ của mình', () => void run(''), 'btn go'));
    if (mine) {
      const code = el('div', 'field'), out = el('input'); out.readOnly = true; out.value = mine; out.id = 'home-id';
      const lab = el('label', '', 'Mã nhà bạn'); lab.htmlFor = 'home-id';
      code.append(lab, out, btn('Chép link mời', () => { void navigator.clipboard.writeText(`${location.origin}${location.pathname}?nha=${mine}`).then(() => { note.classList.remove('bad'); note.textContent = 'Đã chép, gửi cho bằng hữu nhé.'; }, () => { out.select(); }); }));
      const field = el('div', 'field'), who = el('input'); who.id = 'home-who'; who.maxLength = 20; who.autocomplete = 'off'; who.placeholder = 'mã nhà bằng hữu'; who.value = new URLSearchParams(location.search).get('nha')?.slice(0, 20) ?? '';
      const l2 = el('label', '', 'Ghé nhà'); l2.htmlFor = 'home-who';
      field.append(l2, who, btn('Ghé thăm', () => { const id = who.value.trim().toLowerCase(); if (!isHomeId(id)) { note.classList.add('bad'); note.textContent = 'Mã nhà gồm chữ t và 16 ký tự.'; } else if (id === mine) void run(''); else void run(id); }));
      p.append(code, field);
      const list = friends.list(), ul = el('ul', 'friends');
      for (const f of list) { const li = el('li'); li.append(el('span', '', f.name), btn('Ghé thăm', () => void run(f.id)), btn('Bỏ', () => { friends.set(f.id, '', false); this.draw(mine, ''); })); ul.append(li); }
      p.append(el('h3', '', 'Bằng hữu'), list.length ? ul : el('p', 'lead', 'Chưa có ai. Kết bạn từ thẻ tu sĩ ở Tiên Thành, hoặc khi ghé nhà họ.'));
    } else p.append(el('p', 'lead', REALM_URL ? 'Muốn ghé nhà người khác thì cần Sổ Tu Sĩ, mở ở màn hình chính.' : 'Ghé nhà bằng hữu sắp mở, hiện mới chăm được vườn nhà mình.'));
    p.append(note, btn('Quay lại', () => { if (!this.busy) this.hide(); }));
    this.root.replaceChildren(p);
  }
}
