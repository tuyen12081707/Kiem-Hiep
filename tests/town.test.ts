import { describe, expect, it } from 'vitest';
import { carryList, UPGRADE_IDS, UPGRADES } from '../src/core/balance';
import { newProgress, parseProgress } from '../src/engine/SaveStore';
import { cleanChat, ELDERS, packCall, packCard, parseCall, parseCard, TOWN, type Card } from '../src/net/town';
import { MATS } from '../src/world/areas/WildLands';

const CARD: Card = { realm: 4, upgrades: { congLuc: 3, noiLuc: 2, hoiKhi: 1, thePhach: 4 }, kills: 120, tower: 9, path: 'phap', roots: { els: ['moc', 'hoa'], odd: null }, talents: [] };
describe('Tiên Thành', () => {
  it('thẻ đóng rồi mở giữ nguyên, và vừa trần', () => { expect(parseCard(packCard(CARD))).toEqual(CARD); for (const e of ELDERS) expect(packCard(e.card).length).toBeLessThan(TOWN.card); });
  it('thẻ rác thành phàm nhân, không ném lỗi', () => { for (const x of [null, 3, '', '[]', '{', 'x'.repeat(5000), '{"r":"a","u":{},"roots":5,"talents":[1,null]}', '{"r":1e9,"u":[1e9,-4,null,"x"],"k":-1}']) { const c = parseCard(x); expect(c.realm).toBeLessThanOrEqual(9); expect(UPGRADE_IDS.every((k) => c.upgrades[k] >= 0 && c.upgrades[k] <= UPGRADES[k].max)).toBe(true); } });
  it('thẻ không mang theo Linh Thạch hay tiến trình', () => { expect(packCard({ ...CARD, stones: 999, cleared: ['x'] } as never)).not.toMatch(/999|cleared|stones/); });
  it('chat bỏ ký tự ẩn, đường dẫn, từ tục, nhưng không chặn oan', () => {
    expect(cleanChat('  xin\u202e   chào\n đạo hữu ')).toBe('xin chào đạo hữu'); expect(cleanChat('v.c.l ghê')).toBe('***** ghê'); expect(cleanChat('vào https://a.b/c nhé')).toBe('vào [liên kết] nhé');
    for (const s of ['đi đâu thế', 'lớn lắm rồi', 'các đạo hữu', 'buổi tối', 'cái địa đồ', 'đỉnh núi']) expect(cleanChat(s)).toBe(s);
    expect(cleanChat('a'.repeat(500)).length).toBe(TOWN.chatMax); expect(cleanChat(5)).toBe('');
  });
  it('lời mời chỉ nhận đúng dạng', () => { expect(parseCall(packCall({ k: 'i', room: 'habc123' }))).toEqual({ k: 'i', room: 'habc123' }); for (const x of ['i|', 'z|abc', 'i|ABC', 'i|a/b', null, 'i|aaaaaaaaaaaaaaaaaa']) expect(parseCall(x)).toBeNull(); });
  it('đủ bồ đoàn cho người ngồi thiền', () => { expect(MATS.length).toBeGreaterThanOrEqual(TOWN.sitters); });
});
describe('thần thông mang theo', () => {
  it('tối đa bốn, chỉ chiêu đã học, không trùng', () => { expect(carryList(['combo', 'talisman', 'thunder', 'array', 'fly', 'dharma'])).toEqual(['talisman', 'thunder', 'array', 'dharma']); expect(carryList(['fly', 'palm'], ['palm', 'palm', 'domain', 7])).toEqual(['palm', null, null, null]); expect(carryList(['fly'], ['fly'])).toEqual([null, null, null, null]); });
  it('bản lưu cũ chưa có mục này vẫn đọc được', () => { const { carried: _, ...old } = { ...newProgress(), realm: 1, skills: ['combo', 'talisman', 'thunder'] }; expect(parseProgress(JSON.stringify(old))?.carried).toEqual(['talisman', 'thunder', null, null]); });
  it('ô trống giữ nguyên chỗ, chiêu dư lấp vào ô trống', () => { const s = ['talisman', 'thunder', 'array', 'dharma', 'palm'] as const; expect(carryList(s, [null, 'thunder', null, 'palm'])).toEqual([null, 'thunder', null, 'palm']); expect(carryList(s, ['array', null, 'thunder', null, 'palm'])).toEqual(['array', 'palm', 'thunder', null]); });
});
