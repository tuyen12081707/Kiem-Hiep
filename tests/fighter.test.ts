import { describe, expect, it } from 'vitest';
import { HEROES } from '../src/core/heroes';
import { defaultAvatar } from '../src/entities/Avatar';
import { fighterAvatar, parseFighter } from '../src/entities/fighter';

describe('nhân vật đăng ký xuất chiến', () => {
  it('đọc được mọi nhân vật đang có', () => { for (let i = 0; i < HEROES.length; i++) expect(parseFighter(JSON.stringify({ hero: i }))).toBe(i); });
  it('dữ liệu rác thì về nhân vật chính', () => {
    for (const raw of [null, '', 'null', '{', '[]', '7', '"4"', '{}', '{"hero":"4"}', '{"hero":-1}', '{"hero":1.5}', '{"hero":null}', `{"hero":${HEROES.length}}`, '{"hero":1e9}', '{"hero":{"a":1}}']) expect(parseFighter(raw), String(raw)).toBeNull();
  });
  it('không sửa vào dung mạo nhân vật chính', () => {
    const main = defaultAvatar(), before = structuredClone(main), out = fighterAvatar(main, 4);
    expect(out.hero).toBe(4); expect(out.sex).toBe(HEROES[4].sex); expect(out.outfit).toBe(0); expect(main).toEqual(before);
    expect(fighterAvatar(main, null)).toBe(main); expect(fighterAvatar(main, main.hero)).toBe(main);
  });
});
