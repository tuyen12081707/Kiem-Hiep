import { describe, expect, it } from 'vitest';
import { BOUT, CALL_RULES, callRoom, fighting, goalFor, honour, judge, packResult, parseBout, parseResult, parseRule, phaseOf, ringAt, ruleOfRoom, RULE, secondsLeft, tagOf, tally, type BoutMeta, type Score } from '../src/core/bout';
import { parseCall } from '../src/net/town';
import { cleanRoom } from '../src/net/wire';

const T = 1_800_000_000_000, meta = (x: Partial<BoutMeta> = {}): BoutMeta => ({ h: '0', n: 2, s: 300, g: 10, at: T, sd: 0, c: '', k: 0, r: '', e: 0, ...x });
const row = (slot: string, kills: number, deaths = 0, hp = 1): Score => ({ slot, name: `N${slot}`, hero: Number(slot), kills, deaths, hp });

describe('thể lệ', () => {
  it('mốc hạ đi theo thời lượng', () => { expect(BOUT.minutes.map(goalFor)).toEqual([5, 10, 20]); expect(goalFor(99)).toBe(5); });
  it('đọc lựa chọn đã nhớ an toàn', () => {
    for (const bad of [null, '', 'rác', '[]', '7', '{"secs":"a"}', '{"secs":null,"goal":{}}']) { const r = parseRule(bad); expect(r.secs).toBeGreaterThanOrEqual(60); expect(r.goal).toBeGreaterThanOrEqual(1); }
    expect(parseRule('{"secs":180,"goal":5}')).toEqual({ secs: 180, goal: 5 });
    expect(parseRule('{"secs":1e99,"goal":-4}')).toEqual({ secs: 900, goal: 1 });
    expect(parseRule(null)).toEqual(RULE);
  });
  it('lời mời chở thể lệ trong mã phòng, bản cũ vẫn đọc được mã', () => {
    for (const r of CALL_RULES) { const room = callRoom('ab12cd34', r); expect(ruleOfRoom(room)).toEqual(r); expect(cleanRoom(room)).toBe(room); expect(parseCall(`i|${room}`)?.room).toBe(room); }
    expect(ruleOfRoom('hab12cd34')).toEqual(CALL_RULES[0]);
    expect(ruleOfRoom('hoason')).toEqual(CALL_RULES[0]);
  });
});
describe('giai đoạn suy ra từ thẻ phòng và giờ máy chủ', () => {
  it('một trận bình thường', () => {
    expect(phaseOf(meta({ at: 0 }), T, 0)).toBe('wait');
    expect(phaseOf(meta(), T - 1, 0)).toBe('ready');
    expect(phaseOf(meta(), T, 9)).toBe('play');
    expect(phaseOf(meta(), T + 299_999, 0)).toBe('play');
    expect(phaseOf(meta(), T + 300_000, 0)).toBe('settle');
    expect(phaseOf(meta(), T + 5000, 10)).toBe('settle');
    expect(phaseOf(meta({ r: 'x' }), T, 0)).toBe('over');
  });
  it('hiệp Nhất Kiếm: đếm ngược, đánh, xong khi có người hạ được hoặc hết giờ', () => {
    const m = meta({ sd: T + 310_000, c: '02', k: 4 });
    expect(phaseOf(m, T + 305_000, 4)).toBe('ready');
    expect(phaseOf(m, T + 311_000, 4)).toBe('sudden');
    expect(phaseOf(m, T + 311_000, 5)).toBe('settle');
    expect(phaseOf(m, T + 370_000, 4)).toBe('settle');
  });
  it('chỉ đang đánh thì đòn mới tính', () => expect((['free', 'wait', 'ready', 'play', 'settle', 'sudden', 'over'] as const).filter(fighting)).toEqual(['free', 'play', 'sudden']));
  it('đồng hồ', () => {
    expect(secondsLeft(meta(), T - 3200)).toBe(4);
    expect(secondsLeft(meta(), T + 1)).toBe(300);
    expect(secondsLeft(meta(), T + 999_999)).toBe(0);
    expect(secondsLeft(meta({ sd: T + 310_000 }), T + 311_000)).toBe(59);
    expect(secondsLeft(meta({ at: 0 }), T)).toBe(0);
  });
  it('kết giới chỉ co trong hiệp Nhất Kiếm', () => {
    const m = meta({ sd: T, c: '01' });
    expect(ringAt(null, T)).toBe(BOUT.ring);
    expect(ringAt(meta(), T + 9e9)).toBe(BOUT.ring);
    expect(ringAt(m, T)).toBe(BOUT.ring);
    expect(ringAt(m, T + BOUT.squeeze * 500)).toBeCloseTo((BOUT.ring + BOUT.ringEnd) / 2, 5);
    expect(ringAt(m, T + 9e9)).toBe(BOUT.ringEnd);
    expect(ringAt({ ...m, r: 'x' }, T + 9e9)).toBe(BOUT.ring);
  });
});
describe('phân định', () => {
  it('hạ nhiều hơn thì thắng, không cần chạm mốc', () => expect(judge(meta(), [row('0', 3), row('1', 7), row('2', 6)], T + 3e5)).toEqual({ win: '1', why: 'kills' }));
  it('hòa ở đầu thì chỉ những người dẫn đầu vào hiệp Nhất Kiếm', () => expect(judge(meta(), [row('3', 4), row('0', 4), row('1', 2)], T + 3e5)).toEqual({ tie: ['0', '3'], k: 4 }));
  it('hai người cùng chạm mốc một lúc cũng là hòa', () => expect(judge(meta(), [row('0', 10), row('1', 10)], T + 9000)).toEqual({ tie: ['0', '1'], k: 10 }));
  const m = meta({ sd: T + 310_000, c: '03', k: 4 });
  it('nhát đầu tiên định thắng thua, người ngoài cuộc không được tính', () => expect(judge(m, [row('0', 4), row('3', 5), row('1', 99)], T + 320_000)).toEqual({ win: '3', why: 'blade' }));
  it('hạ nhau cùng lúc thì đánh tiếp', () => expect(judge(m, [row('0', 5), row('3', 5)], T + 320_000)).toEqual({ tie: ['0', '3'], k: 5 }));
  it('hết sáu mươi giây thì so máu, bằng nữa thì hòa', () => {
    expect(judge(m, [row('0', 4, 0, 0.61), row('3', 4, 0, 0.4)], T + 370_000)).toEqual({ win: '0', why: 'hp' });
    expect(judge(m, [row('0', 4, 0, 0.402), row('3', 4, 0, 0.4)], T + 370_000)).toEqual({ win: '', why: 'draw' });
  });
  it('đối thủ bỏ đài thì người ở lại thắng', () => { expect(judge(m, [row('3', 4), row('1', 9)], T + 320_000)).toEqual({ win: '3', why: 'last' }); expect(judge(m, [], T)).toEqual({ win: '', why: 'draw' }); });
});
describe('thẻ phòng và kết quả từ máy khác', () => {
  it('thẻ rác không làm vỡ, số lạ bị kẹp', () => {
    for (const bad of [null, undefined, 1, 'x', [], {}, { h: 0, n: 1, at: 1 }, { h: '9', n: 1, at: 1 }, { h: '00', n: 1, at: 0 }, { h: '0', n: 'a', at: 0 }, { h: '0', n: 1, at: NaN }, { h: '../slots', n: 1, at: 0 }]) expect(parseBout(bad)).toBeNull();
    const m = parseBout({ h: '3', n: 1e99, s: 1e9, g: -5, at: T, sd: T - 5, c: '0012x9', k: 'a', r: 'y'.repeat(2000), e: Infinity });
    expect(m).toEqual({ h: '3', n: 1e6, s: 900, g: 1, at: T, sd: 0, c: '012', k: 0, r: '', e: 0 });
    for (const now of [0, T, 9e15]) expect(['ready', 'play', 'settle']).toContain(phaseOf(m as BoutMeta, now, 0));
  });
  it('thẻ thật đi qua nguyên vẹn', () => { const m = meta({ sd: T + 9, c: '14', k: 3, r: '[]', e: T + 8 }); expect(parseBout(JSON.parse(JSON.stringify(m)))).toEqual(m); });
  it('kết quả: đóng gói rồi đọc lại, người thắng đứng đầu', () => {
    const r = parseResult(packResult({ win: '2', why: 'hp', rows: [row('0', 5, 1), row('1', 1, 2), row('2', 5, 3)] }));
    expect(r?.win).toBe('2'); expect(r?.why).toBe('hp'); expect(r?.rows.map((q) => q.slot)).toEqual(['2', '0', '1']);
    expect(packResult({ win: '5', why: 'kills', rows: Array.from({ length: 6 }, (_, i) => ({ ...row(String(i), 9999, 9999), name: 'Ề'.repeat(18), hero: 29 })) }).length).toBeLessThan(900);
  });
  it('kết quả rác', () => {
    for (const bad of ['', 'x', '{}', '[]', '["0",0,[]]', '["0",0,"x"]', '["0",0,[1,null,["9","a",0,1,1]]]', '['.repeat(1000)]) expect(parseResult(bad)).toBeNull();
    const r = parseResult('["4",99,[["0","<b>x</b>",999,-3,1e99],["0","trùng",0,0,0]]]');
    expect(r?.rows.length).toBe(1); expect(r?.win).toBe(''); expect(r?.why).toBe('draw'); expect(r?.rows[0]).toMatchObject({ hero: 29, kills: 0, deaths: 9999 });
  });
  it('danh xưng chỉ có khi có người thắng', () => {
    const say = (win: string, why: 'kills' | 'draw' | 'blade', ...rows: Score[]): string => honour(parseResult(packResult({ win, why, rows })) as never);
    expect(say('', 'draw', row('0', 1), row('1', 1))).toBe('');
    expect(new Set([say('0', 'blade', row('0', 1), row('1', 1)), say('0', 'kills', row('0', 5, 0), row('1', 0)), say('0', 'kills', row('0', 5, 1), row('1', 1)), say('0', 'kills', row('0', 5, 9), row('1', 4)), say('0', 'kills', row('0', 5, 1), row('1', 4))]).size).toBe(5);
  });
});
it('điểm trận cũ không lọt sang trận mới', () => {
  expect(tally(tagOf(7), 7, 5, 0)).toBe(5);
  expect(tally(tagOf(6), 7, 5, 0)).toBe(0);
  expect(tally(0, 7, 5, 3)).toBe(2);
  for (let n = 0; n < 200; n++) { expect(tagOf(n)).toBeGreaterThan(0); expect(tagOf(n)).toBeLessThan(64); expect(tagOf(n)).not.toBe(tagOf(n + 1)); }
});
