import { describe, expect, it } from 'vitest';
import { HEROES, heroOf } from '../src/core/heroes';
import { NPC_IDS } from '../src/core/npcs';
import { CAVE_LOOKS } from '../src/world/caveLooks';
import { ARMS, ARMS_IDS, isRanged, type ArmsId } from '../src/core/arms';
import { avatarStyle, ENEMY_STYLES, folkStyle, HERO_LOOKS } from '../src/entities/rigStyles';
import type { WeaponKind } from '../src/entities/CharacterRig';
import { defaultAvatar, OUTFITS, parseAvatar } from '../src/entities/Avatar';
import { TRINKETS } from '../src/entities/trinkets';
import { ELDERS } from '../src/net/town';

const FACES = Object.keys(import.meta.glob('../src/assets/heroes/*.webp'));
const look = (hero: number) => avatarStyle({ ...defaultAvatar(HEROES[hero].sex), hero });

describe('dàn nhân vật', () => {
  it('thứ tự cố định, vì bản lưu ghi số thứ tự', () => {
    expect(HEROES.slice(0, 14).map((h) => h.id)).toEqual(['phong', 'nguyet', 'han', 'long', 'xich', 'ho', 'tuyet', 'lien', 'vi', 'hanh', 'tung', 'chien', 'ca', 'van']);
    expect(HEROES.slice(14, 30).map((h) => h.id)).toEqual(['dong', 'thiet', 'quyen', 'thu', 'mu', 'vuky', 'xa', 'ly', 'giao', 'duoc', 'quat', 'moc', 'hon', 'thao', 'yen', 'lang']);
  });
  it('ai cũng có ngoại hình, chân dung và tên riêng', () => {
    expect(Object.keys(HERO_LOOKS).sort()).toEqual(HEROES.map((h) => h.id).sort());
    expect(new Set(HEROES.map((h) => h.name)).size).toBe(HEROES.length);
    for (const h of HEROES) expect(FACES, h.id).toContain(`../src/assets/heroes/${h.id}.webp`);
  });
  it('không hai người nào trông giống hệt nhau', () => {
    expect(new Set(HEROES.map((_, i) => { const s = look(i); return JSON.stringify([s.model, s.dye, s.tint, s.trinkets, s.weapon]); })).size).toBe(HEROES.length);
  });
  it('cùng một binh khí thì tầm như nhau, chọn ai cũng không lợi hơn', () => {
    for (const a of ARMS_IDS.filter((x) => !isRanged(x))) expect(new Set(HEROES.flatMap((h, i) => (h.arms === a ? [look(i).reach] : []))), a).toEqual(new Set([ARMS[a].reach]));
    expect(ARMS.thuong.reach).toBeGreaterThan(ARMS.kiem.reach);
    expect(look(0).reach).toBeGreaterThan(0.5);
  });
  it('binh khí nhìn thấy đúng với cách đánh', () => {
    const FIT: Record<ArmsId, readonly WeaponKind[]> = { kiem: ['jian', 'saber'], trong: ['greatsword', 'demonSword', 'held'], thuong: ['lance'], song: ['daggers', 'gauntlets'], cung: ['bow', 'yumi'], truong: ['staff', 'held'], phi: ['fan', 'knives', 'held'] };
    for (const [i, h] of HEROES.entries()) expect(FIT[h.arms], `${h.id} ${h.arms}`).toContain(look(i).weapon ?? 'jian');
  });
  it('kiểu đánh nào cũng có ít nhất ba người để chọn', () => {
    for (const a of ARMS_IDS) expect(HEROES.filter((h) => h.arms === a).length, a).toBeGreaterThanOrEqual(3);
  });
  it('mẫu nào được dùng cũng có tệp', () => {
    const files = Object.keys(import.meta.glob('../src/assets/models/*.glb'));
    for (const l of [...Object.values(HERO_LOOKS), ...Object.values(ENEMY_STYLES)]) expect(files).toContain(`../src/assets/models/${l.model}.glb`);
  });
  it('món riêng đều có trong bộ dựng', () => {
    for (const [i, h] of HEROES.entries()) for (const t of look(i).trinkets ?? []) expect(TRINKETS, `${h.id} ${t}`).toContain(t);
  });
  it('bản lưu cũ chưa chọn nhân vật thì giữ nam nữ như trước', () => {
    expect(parseAvatar({ sex: 'f', outfit: 2 })).toMatchObject({ hero: 1, sex: 'f', outfit: 2 });
    expect(parseAvatar({ sex: 'm' })).toMatchObject({ hero: 0, sex: 'm' });
    expect([heroOf('m'), heroOf('f')]).toEqual([0, 1]);
  });
  it('số hỏng từ mạng thì về mặc định, nhân vật quyết định nam nữ', () => {
    for (const hero of [-1, 99, 1.5, 'ho', null, NaN, {}]) expect([0, 1], String(hero)).toContain(parseAvatar({ hero, sex: 'm' }).hero);
    const fox = HEROES.findIndex((h) => h.id === 'ho');
    expect(parseAvatar({ hero: fox, sex: 'm' })).toMatchObject({ hero: fox, sex: 'f' });
  });
  it('dung mạo gửi qua mạng còn dưới trần 1200 chữ của luật', () => {
    for (const [i, h] of HEROES.entries()) for (const outfit of OUTFITS.keys()) expect(JSON.stringify({ ...defaultAvatar(h.sex), hero: i, outfit, regalia: 4 }).length).toBeLessThan(1200);
  });
});
describe('người trong giang hồ', () => {
  it('người giao việc và trưởng lão nào cũng có hình riêng', () => {
    const ids = [...new Set([...NPC_IDS, ...ELDERS.map((e) => e.id)])], seen = new Set<string>();
    for (const id of ids) { const s = folkStyle(id); expect(s, id).not.toBeNull(); seen.add(JSON.stringify([s!.model, s!.dye, s!.tint, s!.trinkets, s!.weapon])); }
    expect(seen.size).toBe(ids.length);
  });
});
describe('ánh sáng bí cảnh', () => {
  it('không nơi nào tối mịt hay mù đặc', () => {
    for (const [id, l] of Object.entries(CAVE_LOOKS)) if (l.light?.fogDensity) expect(l.light.fogDensity, id).toBeLessThan(0.025);
  });
});
