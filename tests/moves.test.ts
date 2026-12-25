import { describe, expect, it } from 'vitest';
import { MOVE, MOVE_ATTACKS, MOVE_IDS, MOVES, SKILLS } from '../src/core/balance';
import { canCancelAttack, pickMove, type MoveInput } from '../src/combat/formulas';
import { newProgress, parseProgress } from '../src/engine/SaveStore';
import { defaultAvatar, FACE_KEYS, parseAvatar, randomAvatar } from '../src/entities/Avatar';
import { CLIPS } from '../src/entities/clips';
import { makeRng } from '../src/core/math';

const q: MoveInput = { key: 'wave', forward: 0, side: 0, airborne: false, dodging: false, comboHits: 0 };
describe('biến chiêu', () => {
  it('chọn theo hướng, đứng yên thì ra chiêu gốc', () => {
    expect(pickMove(q)).toBeNull();
    expect(pickMove({ ...q, forward: -1 })).toBe('waveBack');
    expect(pickMove({ ...q, forward: 1 })).toBe('waveFwd');
    expect(pickMove({ ...q, side: 1 })).toBe('waveSide');
    expect(pickMove({ ...q, side: -1, forward: 1 })).toBe('waveFwd');
    expect(pickMove({ ...q, key: 'dash', forward: -1 })).toBe('dashBack');
    expect(pickMove({ ...q, key: 'dash', forward: 1 })).toBeNull();
  });
  it('nối sau hai nhát thì ra Khai Thiên Trảm, nhưng lùi vẫn ưu tiên thoát hiểm', () => {
    expect(pickMove({ ...q, comboHits: MOVE.comboNeed })).toBe('comboWave');
    expect(pickMove({ ...q, comboHits: MOVE.comboNeed, forward: 1 })).toBe('comboWave');
    expect(pickMove({ ...q, comboHits: MOVE.comboNeed, forward: -1 })).toBe('waveBack');
  });
  it('đánh trên không và đánh sau khi né', () => {
    expect(pickMove({ ...q, key: 'attack', airborne: true, dodging: true })).toBe('airStrike');
    expect(pickMove({ ...q, key: 'attack', dodging: true })).toBe('dodgeStrike');
    expect(pickMove({ ...q, key: 'attack' })).toBeNull();
  });
  it('khai báo đầy đủ, tham chiếu hợp lệ', () => {
    for (const id of MOVE_IDS) { expect(MOVES[id].id).toBe(id); expect(SKILLS[MOVES[id].skill]).toBeDefined(); expect(MOVES[id].cooldown).toBeGreaterThan(0); }
    for (const a of Object.values(MOVE_ATTACKS)) expect(CLIPS[a.clip]).toBeDefined();
  });
  it('hủy được mọi lúc trừ khi đang vung mà chưa trúng', () => {
    expect(canCancelAttack(null, false)).toBe(true);
    expect(canCancelAttack('windup', false)).toBe(true);
    expect(canCancelAttack('active', false)).toBe(false);
    expect(canCancelAttack('active', true)).toBe(true);
    expect(canCancelAttack('recovery', false)).toBe(true);
  });
});
describe('dung mạo', () => {
  it('lưu rồi đọc lại y nguyên', () => {
    for (let i = 0; i < 40; i++) { const a = randomAvatar(i % 2 ? 'f' : 'm', makeRng(i)); const raw = JSON.stringify(a); expect(JSON.stringify(parseAvatar(JSON.parse(raw)))).toBe(raw); }
  });
  it('dữ liệu hỏng không làm sập và luôn nằm trong giới hạn', () => {
    for (const bad of [undefined, null, 3, 'x', [], { sex: 9, hair: {}, face: 'x', outfit: -4 }, { sex: 'f', face: { jaw: 99, eyeSize: NaN, noseTip: null } }]) {
      const a = parseAvatar(bad);
      for (const k of FACE_KEYS) { expect(a.face[k]).toBeGreaterThanOrEqual(-1); expect(a.face[k]).toBeLessThanOrEqual(1); }
    }
  });
  it('bản lưu cũ không có dung mạo vẫn mở, giữ nguyên tiến trình', () => {
    const { avatar: _, ...old } = { ...newProgress(), stones: 77, realm: 2 };
    const p = parseProgress(JSON.stringify(old));
    expect(p?.stones).toBe(77);
    expect(p?.realm).toBe(2);
    expect(p?.avatar).toEqual(defaultAvatar());
  });
});
