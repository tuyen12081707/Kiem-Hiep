import { describe, expect, it } from 'vitest';
import { cleanRoom, packMail, packState, parseMail, parseState, type NetState } from '../src/net/wire';

const S: NetState = { t: 1234.5, x: 1, y: 0.5, z: -3, yaw: 0.2, speed: 5, dirX: 0, dirZ: 1, vy: 0, flags: 5, hp: 80, maxHp: 200, posture: 3, maxPosture: 100, element: 2, kills: 1, deaths: 0, events: [[1, 1200, 'a', 'combo1', 1.1]] };
describe('gói tin tỷ thí', () => {
  it('đóng rồi mở giữ nguyên', () => { expect(parseState(packState(S))).toEqual(S); const m = { k: 'h', t: 5, kind: 1, attack: 30, mul: 1.2, posture: 10, knock: 2, ranged: 0, element: 3, crit: 1, chill: 0 } as const; expect(parseMail(packMail(m))).toEqual(m); });
  it('dữ liệu lạ bị bỏ, không ném lỗi', () => { for (const x of [null, 5, '', '{', '[]', '[1,2]', '{"k":"h"}', '["h"]', '["constructor",1]', '["h",1,2,3,4,5,6,7,8,9,null]', 'x'.repeat(9999)]) { expect(parseState(x)).toBeNull(); expect(parseMail(x)).toBeNull(); } });
  it('số quá lớn bị kẹp', () => { const m = parseMail(JSON.stringify(['h', 1, 9, 1e6, 1e6, 1e6, 1e6, 7, 40, 5, 5])); expect(m).toMatchObject({ kind: 2, attack: 120, mul: 14, element: 4, ranged: 1 }); expect(parseState(packState({ ...S, hp: 1e9, x: 1e9 }))).toMatchObject({ hp: 200, x: 200 }); });
  it('việc kèm theo bị lọc từng cái', () => { const s = parseState(packState({ ...S, events: [[1, 1, 'a'], ['x', 1, 'a'] as never, [2, 1, 'p', { a: 1 }] as never] })); expect(s?.events.length).toBe(1); });
  it('mã phòng bỏ dấu và ký tự lạ', () => { expect(cleanRoom('Hoa Sơn/Đỉnh..#1')).toBe('hoasondinh1'); expect(cleanRoom('!!')).toBe(''); });
});
