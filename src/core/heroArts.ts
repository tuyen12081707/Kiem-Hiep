import { ARMS, type ArmsDef, type ArtText } from './arms';
import { HEROES } from './heroes';

/** Chiêu Q riêng của từng nhân vật: tên, lời tả và mọi con số. Cách ra chiêu ở `combat/HeroArts.ts`, hình ở `ui/heroIcons.ts` và `fx/Forms.ts`.
 *  Nội lực và hồi chiêu giống nhau ở mọi người, chỉ khác lối đánh. */
export interface HeroArt extends ArtText {
  /** Hệ số từng nhát trúng vào một mục tiêu đứng yên, cộng lại là sức của chiêu. */ hits: readonly number[];
  /** Trong ba địch đứng cạnh nhau (cách 1.8 m), chiêu trúng trọn vẹn bao nhiêu người. */ foes: number;
  /** Tự động đánh ra chiêu khi địch gần hơn chừng này, m. */ reach: number;
  /** Màu chủ đạo của hình chiêu. */ color: number;
  /** Hồi máu, trói, kéo, làm chậm, hóa giải... phải nhẹ tay hơn. */ aid?: true;
  /** Lên người thật: số lần trúng cách nhau hơn nửa giây, vì mỗi lần trúng họ được miễn thương một lúc. Mặc định 1. */ duel?: number;
  /** Lên người thật chỉ tính từ giây này kể từ lúc bấm, vì những nhát đầu ra quá nhanh để kịp né. */ late?: number;
  /** Chiêu gốc của binh khí, SkillSystem và ArmsArts ra chiêu như cũ. */ old?: true;
}
const art = <T extends HeroArt>(a: T): T => a;
export const HERO_ARTS = {
  // ───────────── Trường kiếm ─────────────
  phong: art({ name: 'Kiếm Khí Tung Hoành', desc: 'Phóng kiếm khí bán nguyệt chém xuyên mọi mục tiêu trên đường.', hits: [2.3], foes: 3, reach: 10, color: 0x9fd8ff, old: true }),
  nguyet: art({ name: 'Huyền Nguyệt Tam Điệp', desc: 'Ba vầng trăng khuyết phóng nối nhau, trái, phải rồi giữa, vầng cuối to gấp rưỡi.', hits: [0.8, 0.8, 1.1], foes: 1.8, reach: 9, color: 0xbcd4ff, first: 0.15, gap: 0.17, side: 1.5, range: 12, speed: 21, width: 1, last: 1.5 }),
  han: art({ name: 'Băng Ngục Thành Lâm', desc: 'Rừng gai băng trồi lên nối nhau về phía địch, kẻ trúng gai bị chậm lại.', hits: [2.1], foes: 3, reach: 8.5, color: 0x74ccff, aid: true, first: 0.24, count: 7, step: 1.35, gap: 0.05, width: 1.25 }),
  hanh: art({ name: 'Bạt Đao Vô Thanh', desc: 'Khom người một nhịp rồi lướt xuyên qua. Đao tra vào vỏ, vết chém mới nổ ra sau lưng.', hits: [2.5], foes: 3, reach: 6, color: 0xffe2a8, crouch: 0.2, rush: 0.11, dist: 7.5, sheathe: 0.3, width: 2.7 }),
  van: art({ name: 'Túy Tiên Phi Kiếm', desc: 'Tu một ngụm hồ lô hồi chút máu, ba phi kiếm say loạng choạng tự tìm địch mà đâm.', hits: [1, 1, 1], foes: 1, reach: 11, color: 0xa8ffc4, aid: true, sip: 0.05, first: 0.34, gap: 0.09, range: 14, speed: 13, life: 1.9 }),
  mu: art({ name: 'Thính Phong Kiếm', desc: 'Lắng nghe nửa giây: có đòn tới thì gạt đi và chém trả một vòng thật nặng, không có thì chém một vòng nhẹ hơn.', hits: [2.05], foes: 3, reach: 3, color: 0xc4d8ff, aid: true, wait: 0.5, answer: 4.4, radius: 3.4, wide: 4.2 }),
  vuky: art({ name: 'Lưu Phong Hồi Tuyết', desc: 'Vừa đi vừa xoay múa kiếm quanh thân chừng một giây, ai lại gần cũng trúng nhiều nhát.', hits: [0.46, 0.46, 0.46, 0.46, 0.6], foes: 3, reach: 2.8, color: 0xffa4bc, late: 0.45, first: 0.14, gap: 0.19, radius: 2.7, walk: 4.2 }),
  lang: art({ name: 'Cô Lang Song Ảnh', desc: 'Nhảy vồ chém mục tiêu, một nhịp sau bóng sói lao tới lặp lại đúng nhát đó.', hits: [1.15, 1.35], foes: 3, reach: 6.5, color: 0x9ff0d8, range: 7.5, leap: 0.26, echo: 0.42, radius: 1.5 }),
  // ───────────── Trường thương ─────────────
  chien: art({ name: 'Thất Thám Bàn Xà', desc: 'Bảy nhát đâm liền nhau như bầy rắn mổ, xòe hình quạt, xuyên qua mọi kẻ trước mặt.', hits: [2.9], foes: 1.4, reach: 4.4, color: 0xffb060, old: true }),
  long: art({ name: 'Nộ Long Phiên Giang', desc: 'Rồng nước trồi lên lặn xuống lao thẳng tới, xuyên qua cả hàng địch.', hits: [2.5], foes: 3, reach: 9, color: 0x38c4e8, first: 0.24, range: 12, time: 0.72, width: 1.35 }),
  dong: art({ name: 'Bạch Hồng Quán Nhật', desc: 'Ném thương xuyên hàng, thương cắm lại rồi bay về tay, đi hay về đều trúng.', hits: [1.7, 1.6], foes: 1, reach: 9, color: 0xe4f2ff, first: 0.2, range: 10.5, out: 0.3, stay: 0.24, back: 0.34, width: 0.95 }),
  // ───────────── Trọng khí ─────────────
  thiet: art({ name: 'Liệt Địa Trảm', desc: 'Bổ một nhát xé toạc mặt đất, vết nứt chạy thẳng tới trước, đá tảng bật tung hai bên.', hits: [2.6], foes: 3, reach: 9, color: 0xffa030, first: 0.26, range: 11, time: 0.62, width: 1.75, step: 1.25 }),
  xich: art({ name: 'Huyết Hải Cuồng Đao', desc: 'Đốt chút máu của mình, quét một biển máu hình quạt. Trúng địch thì hút máu lại.', hits: [2.3], foes: 3, reach: 5, color: 0xe0182c, cost: 0.03, leech: 0.3, first: 0.24, time: 0.34, range: 6.2, half: 0.98 }),
  hon: art({ name: 'Câu Hồn Liêm', desc: 'Vung lưỡi hái một vòng thật rộng, móc những kẻ ở xa kéo vào sát người.', hits: [2.05], foes: 3, reach: 4.6, color: 0xa070ff, aid: true, first: 0.2, time: 0.3, radius: 5, near: 1.7, drag: 0.2 }),
  // ───────────── Pháp trượng ─────────────
  ho: art({ name: 'Ngũ Vĩ Hồ Hỏa', desc: 'Năm đốm lửa đuôi cáo xoay quanh thân rồi lần lượt tự lao vào địch gần nhất.', hits: [0.56, 0.56, 0.56, 0.56, 0.56], foes: 1, reach: 10, color: 0xff8cc8, first: 0.3, gap: 0.09, range: 14, speed: 15, life: 1.2 }),
  tuyet: art({ name: 'Băng Liên Khai', desc: 'Đóa sen băng nở dưới chân mục tiêu, cánh sen bung ra làm hai nhịp.', hits: [0.95, 1.05], foes: 3, reach: 10, color: 0xa4ecff, first: 0.34, burst: 0.5, range: 13, radius: 2.5, wide: 3.1 }),
  vi: art({ name: 'Thất Tinh Lạc', desc: 'Bảy ngôi sao rơi theo hình Bắc Đẩu lên đầu địch.', hits: [0.32, 0.32, 0.32, 0.32, 0.32, 0.32, 0.4], foes: 2.4, reach: 10, color: 0xb898ff, duel: 2, first: 0.36, gap: 0.09, fall: 0.3, range: 13, size: 1.7, radius: 1.75 }),
  thu: art({ name: 'Nhất Tự Trấn Sơn', desc: 'Viết một chữ Sơn thật lớn giữa trời rồi ấn xuống đầu địch, phá thế rất mạnh.', hits: [2], foes: 3, reach: 10, color: 0x4fe0a0, first: 0.62, range: 13, radius: 2.8 }),
  duoc: art({ name: 'Bách Thảo Hoa Trận', desc: 'Vòng hoa thuốc nở quanh mình ba nhịp, hồi máu cho mình và làm địch đứng gần bị thương.', hits: [0.6, 0.6, 0.6], foes: 3, reach: 3.4, color: 0xfff0f8, aid: true, late: 0.45, first: 0.3, gap: 0.42, radius: 4.1, heal: 0.025 }),
  moc: art({ name: 'Cổ Thụ Triền Căn', desc: 'Rễ cây trồi lên trói quái thường một lúc và siết nhiều nhịp.', hits: [0.42, 0.42, 0.42, 0.5], foes: 3, reach: 10, color: 0x8c6a3c, aid: true, duel: 2, first: 0.3, gap: 0.28, range: 13, radius: 2.5 }),
  // ───────────── Song nhận ─────────────
  lien: art({ name: 'Hồng Liên Nghiệp Hỏa', desc: 'Xoay người bước tới, sen lửa nở dưới gót và cháy lại trên đất một lúc.', hits: [1.35, 0.3, 0.3, 0.3, 0.3], foes: 3, reach: 4, color: 0xff5a24, duel: 2, late: 0.4, first: 0.2, steps: 3, stride: 1.5, gap: 0.13, radius: 1.75, burn: 0.3, ticks: 4 }),
  tung: art({ name: 'Tam Ảnh Tuyệt Sát', desc: 'Ba phân thân bóng tối từ ba phía cùng đâm vào một mục tiêu.', hits: [1, 1, 1.4], foes: 1, reach: 7, color: 0x5a7cff, first: 0.2, gap: 0.1, fly: 0.2, far: 4.2, range: 9, radius: 1 }),
  quyen: art({ name: 'Mãnh Hổ Liên Quyền', desc: 'Năm quyền liền nhau rồi một cú móc hất, khí quyền hiện thành đầu hổ.', hits: [0.36, 0.36, 0.36, 0.36, 0.36, 1.4], foes: 1.9, reach: 3, color: 0xffb03c, late: 0.5, first: 0.1, gap: 0.085, last: 0.24, range: 3.3, width: 1.05, radius: 2 }),
  giao: art({ name: 'Giao Long Bãi Vĩ', desc: 'Quẫy đuôi một vòng, sóng nước tràn ra hai phía và đẩy bật địch.', hits: [1.3, 1], foes: 3, reach: 3.2, color: 0x3fd8a0, first: 0.16, time: 0.24, radius: 3.6, wave: 0.42, range: 6.5, width: 1.7 }),
  // ───────────── Trường cung ─────────────
  ca: art({ name: 'Xuyên Vân Tiễn', desc: 'Kéo căng cung rồi bắn một mũi tên xuyên qua mọi mục tiêu trên đường.', hits: [2.65], foes: 1, reach: 10, color: 0xc8f050, old: true }),
  xa: art({ name: 'Tam Tiễn Định Càn Khôn', desc: 'Ba mũi tên nặng dần. Cùng trúng một người thì mũi sau đau hơn mũi trước.', hits: [0.6, 0.95, 1.45], foes: 1, reach: 11, color: 0xff7a3c, first: 0.2, gap: 0.24, range: 15, speed: 30, width: 0.55 }),
  thao: art({ name: 'Liệp Ưng Trảo', desc: 'Gọi chim ưng bổ xuống mục tiêu, vòng lên cao rồi bổ xuống lần nữa.', hits: [1.4, 1.5], foes: 1, reach: 11, color: 0xc89a5c, duel: 2, first: 0.44, again: 0.62, range: 14, radius: 1 }),
  // ───────────── Phi đao ─────────────
  quat: art({ name: 'Đào Hoa Phi Phiến', desc: 'Quạt sắt xoay tít bay ra, đứng lại xoáy một nhịp rồi quay về tay.', hits: [0.6, 0.3, 0.3, 0.3, 0.6], foes: 3, reach: 7.5, color: 0xff9cc4, duel: 2, first: 0.16, range: 7, out: 0.3, stay: 0.44, back: 0.32, width: 1.15 }),
  ly: art({ name: 'Tiểu Hồ Hí Cầu', desc: 'Quả cầu lửa mặt cáo nảy qua lại giữa các địch, tối đa năm lần.', hits: [0.68, 0.6, 0.55, 0.5, 0.45], foes: 1, reach: 9, color: 0xff8a2c, duel: 2, first: 0.18, hop: 0.27, range: 11, jump: 7 }),
  yen: art({ name: 'Xích Yên Lôi Hoàn', desc: 'Ném năm viên pháo khói rải trước mặt, lát sau nổ liên hoàn.', hits: [0.72, 0.72, 0.72], foes: 3, reach: 8, color: 0xff4a5c, first: 0.16, fly: 0.34, fuse: 0.62, gap: 0.09, range: 10, radius: 1.9, spread: 1.55 }),
} as const;
export type HeroArtId = keyof typeof HERO_ARTS;
/** Những người có chiêu Q dựng riêng, trừ ba người giữ chiêu gốc của binh khí. */
export type OwnQ = { [K in HeroArtId]: (typeof HERO_ARTS)[K] extends { old: true } ? never : K }[HeroArtId];

/** Mức chung của mỗi nhóm: đánh xa an toàn hơn nên nhẹ tay hơn, chiêu có kèm lợi ích khác thì giảm thêm. */
export const Q_LEVEL = { near: 2.85, far: 2.49, aid: 0.87, spread: 0.2 } as const;
export const isHeroArt = (id: string | undefined): id is HeroArtId => !!id && Object.hasOwn(HERO_ARTS, id);
/** Tầm nên ra chiêu, cho tự động đánh. */
export const reachOf = (id: string | undefined): number => (isHeroArt(id) ? HERO_ARTS[id].reach : 4.4);
/** Sức của chiêu tính gộp: một mục tiêu là chính, trúng nhiều người thì cộng thêm. */
export const worth = (one: number, three: number): number => one * 0.6 + three * 0.2;
export const total = (a: HeroArt): number => a.hits.reduce((s, h) => s + h, 0);

/** Binh khí kèm chiêu Q riêng của nhân vật thứ `i`. Mỗi người một đối tượng cố định, nên so sánh bằng === được. */
const OWN: readonly ArmsDef[] = HEROES.map((h) => { const a = ARMS[h.arms]; return isHeroArt(h.id) ? { ...a, hero: h.id, wave: { ...a.wave, name: HERO_ARTS[h.id].name, desc: HERO_ARTS[h.id].desc } } : a; });
export const armsOf = (i: number | undefined): ArmsDef => OWN[i ?? 0] ?? OWN[0];
