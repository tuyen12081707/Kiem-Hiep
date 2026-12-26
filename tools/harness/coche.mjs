/** Cơ chế riêng của bảy binh khí, đo bằng phím thật: Kiếm ý, mũi thương, Bá thể, Liên kích, giương cung, Linh ấn, Thu đao. */
import { arena } from './arena.mjs';
import { IMMORTAL, open, report } from './browser.mjs';

const only = process.argv[2] ?? '', r = report('cơ chế'), logs = [];
const HERO = { kiem: 0, thuong: 3, trong: 4, song: 7, cung: 12, truong: 5, phi: 21 };
// Mỗi bài trả về [đạt hay không, số liệu]
const TEST = {
  // T.reset xóa Kiếm ý nên chỉ dựng bù nhìn một lần rồi kéo người chơi về chỗ cũ
  kiem: () => { const p = T.g.player, f = T.reset(1.9, 1)[0], x = p.pos.x, z = p.pos.z, back = () => { p.cancelAttack(); p.place(x, z, 0); f.place(x, z + 1.9, Math.PI); f.hp = f.maxHp = 1e6; T.g.skills.cooldowns.wave = 0; p.mp = p.maxMp; T.step(2); }; f.addPosture = () => false;
    const q = () => { back(); T.tap('KeyQ'); T.step(60); return 1e6 - f.hp; }, full = () => { back(); for (let i = 0; i < 3; i++) { T.tap('LMB'); T.until(() => p.attack?.phase === 'recovery', 90); T.step(3); } T.step(60); return T.g.skills.arms.trait().n; };
    const plain = q(), n = [full(), full(), full()], on = document.querySelectorAll('.trait i.on').length, strong = q(), left = T.g.skills.arms.trait().n; return [n.join() === '1,2,3' && on === 3 && Math.abs(strong / plain - 1.5) < 0.12 && left === 0, { n, on, plain, strong, left }]; },
  thuong: () => { const p = T.g.player, A = T.g.skills.arms, at = (d) => { const f = T.reset(d, 1)[0]; f.hp = f.maxHp = 1e6; f.addPosture = () => false; p.limitLunge = () => 0; T.tap('LMB'); T.step(40); return 1e6 - f.hp; }; const far = at(2.2), near = at(1.0); delete p.limitLunge; return [near > 0 && far / near > 1.4, { far, near }]; },
  trong: () => { const p = T.g.player, f = T.reset(2, 1)[0], hit = (swing) => { T.reset(2, 1); T.step(80); p.hp = p.maxHp; p.shield = 0; if (swing) { T.tap('LMB'); T.step(4); } const a = !!p.attack, out = T.g.combat.strike(f, p, { id: 'x', kind: 'normal', damage: 1, posture: 1, knockback: 0, hitStop: 0 }, 1, p.pos.clone()); return { a, out, lost: p.maxHp - p.hp, state: p.state, still: !!p.attack }; }; const swing = hit(true), idle = hit(false);
    return [swing.a && swing.still && swing.state !== 'hurt' && swing.lost < idle.lost * 0.86 && idle.lost > 0, { swing, idle }]; },
  song: () => { const p = T.g.player, A = T.g.skills.arms, f = T.reset(1.8, 1)[0]; f.hp = f.maxHp = 1e6; f.addPosture = () => false; let top = 1; for (let i = 0; i < 260; i++) { if (i % 4 === 0) T.tap('LMB'); T.step(1); top = Math.max(top, A.haste); } T.step(260); const calm = A.haste, hit = (yaw) => { const g = T.reset(1.6, 1)[0]; g.hp = g.maxHp = 1e6; g.yaw = yaw(g); T.tap('LMB'); T.step(24); return 1e6 - g.hp; };
    const front = hit((g) => g.yawTo(p.pos)), back = hit((g) => g.yawTo(p.pos) + Math.PI); return [Math.abs(top - 1.25) < 0.001 && calm === 1 && back > front * 1.15, { top, calm, front, back }]; },
  cung: () => { const p = T.g.player, shot = (hold) => { const f = T.reset(8, 1)[0]; f.hp = f.maxHp = 1e6; T.kd('KeyJ'); T.step(hold); const k = T.g.skills.arms.drawn, bar = document.querySelector('.trait i, .trait u').style.transform, posed = p.rig.frozen; T.ku('KeyJ'); T.step(4); const s = T.g.projectiles.shots.find((x) => x.active); const pierce = s?.pierce; T.step(60); return { k: +k.toFixed(2), bar, posed, pierce, dmg: 1e6 - f.hp, free: p.state === 'free' && !p.attack }; };
    const tap = shot(2), half = shot(38), full = shot(90); // Bị cắt lúc đang giương thì động tác sau không được đứng hình
    T.reset(8, 1); T.kd('KeyJ'); T.step(40); const held = p.rig.frozen; T.kd('KeyD'); T.tap('ShiftLeft'); T.step(3); const stuck = p.rig.frozen; T.ku('KeyD'); T.ku('KeyJ'); T.step(60); full.cut = [held, stuck]; return [held && !stuck && tap.k === 0 && half.k > 0.2 && half.k < 1 && full.k === 1 && full.posed && full.pierce && !half.pierce && tap.dmg < half.dmg && half.dmg < full.dmg && full.dmg > tap.dmg * 2.2 && full.free && /scaleX\(1/.test(full.bar), { tap, half, full }]; },
  truong: () => { const p = T.g.player, [a, b, c] = T.reset(5, 3); for (const e of [a, b, c]) { e.hp = e.maxHp = 1e6; e.addPosture = () => false; } b.pos.set(a.pos.x + 1.2, a.pos.y, a.pos.z); c.pos.set(a.pos.x + 30, a.pos.y, a.pos.z); const A = T.g.skills.arms; let boom = 0; const own = T.g.combat.blast.bind(T.g.combat); T.g.combat.blast = (...x) => { if (x[4]?.id === 'mark') boom++; return own(...x); }; A.onOrb(a); A.onOrb(a); const two = boom, n = A.trait().n; A.onOrb(a); T.step(20); delete T.g.combat.blast; return [two === 0 && n === 2 && boom === 1 && b.hp < 1e6 && A.trait().n === 0, { two, n, boom, lan: 1e6 - b.hp }]; },
  phi: () => { const p = T.g.player, A = T.g.skills.arms, f = T.reset(4, 1)[0]; f.hp = f.maxHp = 1e6; for (let i = 0; i < 90; i++) { if (i % 4 === 0) T.tap('LMB'); T.step(1); } T.step(40); const n = A.knives.count; T.g.skills.cooldowns.wave = 2; p.mp = 10; const k = A.knives.list[0]; p.moveBy(k.x - p.pos.x, k.z - p.pos.z); T.step(1); return [n >= 2 && A.knives.count < n && T.g.skills.cooldowns.wave < 1.5 && p.mp > 12, { n, left: A.knives.count, cd: T.g.skills.cooldowns.wave, mp: p.mp }]; },
};
await Promise.all(Object.keys(TEST).filter((k) => !only || k === only).map(async (k) => {
  const { browser, page, logs: l } = await open({ width: 480, height: 270, save: { ...IMMORTAL, realm: 0, skills: ['combo', 'wave', 'dash', 'swords'], upgrades: { congLuc: 0, noiLuc: 0, hoiKhi: 0, thePhach: 0 }, avatar: { hero: HERO[k], outfit: 0 } } });
  try {
    await arena(page); await page.evaluate(() => { T.g.frame(1 / 60, 1); });
    const [ok, d] = await page.evaluate(TEST[k]); r.check(ok, k, JSON.stringify(d));
    const hud = await page.evaluate(() => { T.step(2); return ['combo', 'wave', 'dash', 'swords'].map((id) => document.querySelector(`.main .s-${id}, .s-${id}`).className.match(/ a-(\w+)/)?.[1]); });
    r.check(hud.every((x) => x === k), `${k}: nút trên màn hình đúng bộ icon`, hud.join());
  } catch (e) { r.check(false, k, String(e).slice(0, 400)); } finally { logs.push(...l); await browser.close(); }
}));
r.end(logs);
