import type { ClipName, MoveId, ProjectileSpec, SkillId } from './types';
/** Binh khí của nhân vật quyết định lối đánh: đánh thường, cơ chế riêng, ba chiêu Q E R và các biến chiêu của Q. Thuần dữ liệu. */
export type ArmsId = 'kiem' | 'trong' | 'song' | 'cung' | 'truong' | 'phi' | 'thuong';
/** Tên và lời tả của một chiêu theo binh khí. */
export interface ArtText { name: string; desc: string }
export interface ArmsDef {
  id: ArmsId; name: string; desc: string;
  /** Mã nhân vật, khi binh khí đã kèm chiêu Q riêng của người đó (`core/heroArts.ts`). */ hero?: string;
  /** Cơ chế riêng, luôn có hiệu lực. */ trait: ArtText;
  /** Nhân lên thông số của liên hoàn gốc. */ damage: number; posture: number; speed: number; /** Bề rộng nhát chém cộng thêm. */ width: number; /** Cộng vào quãng lao tới. */ lunge: number;
  /** Khoảng hở chừa lại trước mặt mục tiêu khi lao tới. */ gap: number;
  /** Tầm vũ khí của người chơi tính từ tay, m. */ reach: number;
  /** Dáng của ba nhát. */ clips: readonly [ClipName, ClipName, ClipName];
  /** Đánh xa: ba nhát của liên hoàn. */ shots?: readonly [ProjectileSpec, ProjectileSpec, ProjectileSpec];
  /** Chiêu Q ra theo binh khí. `share` là phần sát thương của mỗi tia so với chiêu gốc. Thương đâm bằng tay nên không có tia. */ wave: ArtText & { share: number; shot?: ProjectileSpec };
  /** Tên riêng của liên hoàn, E, R và biến chiêu. */
  arts: Record<'combo' | 'dash' | 'swords', ArtText>; moves: Partial<Record<MoveId, ArtText>>;
  /** Lùi + Q và chuột trái x2 + Q: tia bắn ra, `damage` là hệ số mỗi tia. */ back?: { shot: ProjectileSpec; damage: number; posture: number }; heaven?: { shot: ProjectileSpec; damage: number; posture: number };
  /** Tầm đứng đánh hợp nhất, để tự động đánh và ngắm. */ range: number;
}
const v = (type: ProjectileSpec['type'], count: number, spread: number, speed: number, life: number, radius: number, turn = 0, pierce = false): ProjectileSpec => ({ type, count, spread, speed, life, radius, turn, pierce });
const t = (name: string, desc: string): ArtText => ({ name, desc });
/** Đánh xa an toàn hơn nên mỗi nhát nhẹ hơn cận chiến khoảng một phần ba, và phá thế kém hơn. */
export const ARMS: Record<ArmsId, ArmsDef> = {
  kiem: {
    id: 'kiem', name: 'Trường kiếm', desc: 'Cận chiến cân bằng, sống nhờ gạt đòn đúng lúc.', trait: t('Kiếm ý', 'Gạt trúng hoặc chém trọn ba nhát thì tích một tầng. Đủ ba tầng, chiêu Q kế tiếp mạnh gấp rưỡi.'),
    damage: 1, posture: 1, speed: 1, width: 0, lunge: 0, gap: 0.35, reach: 1.1, range: 2.1, clips: ['slash1', 'slash2', 'slash3'],
    wave: { ...t('Kiếm Khí Tung Hoành', 'Phóng kiếm khí bán nguyệt chém xuyên mọi mục tiêu trên đường.'), share: 1, shot: v('crescent', 1, 0, 21, 0.95, 1.5) },
    arts: { combo: t('Liên Hoàn Tam Kiếm', 'Ba thức kiếm nối liền, thức cuối bổ mạnh phá thế.'), dash: t('Lăng Ba Vi Bộ', 'Lướt xuyên qua kẻ địch, bất khả xâm phạm, để lại tàn ảnh.'), swords: t('Vạn Kiếm Quy Tông', 'Linh kiếm kết thành đóa sen quanh thân rồi giáng xuống như mưa.') },
    moves: {},
  },
  thuong: {
    id: 'thuong', name: 'Trường thương', desc: 'Cận chiến dài nhất, đâm xuyên cả hàng, giữ địch ở đầu mũi thương.', trait: t('Mũi thương', 'Đâm trúng bằng nửa ngoài của thương thì mạnh hơn 30%. Để địch áp sát thì yếu đi 15%.'),
    damage: 0.92, posture: 1.05, speed: 0.95, width: 0.06, lunge: -0.2, gap: 1.35, reach: 1.75, range: 2.9, clips: ['thrust', 'sweep', 'thrust'],
    wave: { ...t('Thất Thám Bàn Xà', 'Bảy nhát đâm liền nhau xòe hình quạt, xuyên qua mọi kẻ trước mặt.'), share: 1 },
    arts: { combo: t('Liên Hoàn Tam Thương', 'Đâm, quét, rồi đâm sâu. Nhát cuối xuyên qua cả hàng địch.'), dash: t('Độc Long Xuyên Tâm', 'Cầm thương lao thẳng, xiên kẻ địch trên đường và đẩy theo tới cuối.'), swords: t('Long Đảm Phá Trận', 'Cắm thương xuống đất, ba vòng mũi thương trồi lên hất văng đám đông.') },
    moves: {
      waveFwd: t('Trực Đảo Hoàng Long', 'Dấn bước đâm một thương thật sâu, phá thế rất mạnh.'), waveBack: t('Thoái Bộ Xuyên Vân', 'Lùi một nhịp rồi phóng mũi thương khí xuyên thẳng tám mét.'), waveSide: t('Hoành Tảo Thiên Quân', 'Lướt ngang, quét trọn một vòng thương rất rộng.'),
      comboWave: t('Nhất Thương Khai Thiên', 'Kết liên hoàn bằng một mũi thương khí khổng lồ.'), airStrike: t('Thương Long Trụy', 'Từ trên không cắm thương xuống, chấn động quanh điểm rơi.'), dodgeStrike: t('Hồi Mã Thương', 'Vừa né xong lập tức quay thương đâm trả.'), counter: t('Phản Thương', 'Vừa đỡ hoặc gạt được đòn, đâm trả một nhát rất nặng.'),
    },
  },
  trong: {
    id: 'trong', name: 'Trọng khí', desc: 'Cận chiến chậm mà nặng, quét rộng, phá thế rất mạnh.', trait: t('Bá thể', 'Đang vung thì không bị đòn thường làm khựng, và chịu ít sát thương hơn 20%.'),
    damage: 1.42, posture: 1.6, speed: 0.76, width: 0.22, lunge: 0.2, gap: 0.35, reach: 1.1, range: 2.4, clips: ['sweep', 'slash2', 'chop'],
    wave: { ...t('Liệt Địa Trảm', 'Một nhát bổ, khí kình rộng gấp rưỡi cày thẳng tới trước.'), share: 1.2, shot: v('crescent', 1, 0, 17, 1, 2.1) },
    arts: { combo: t('Trọng Kích Liên Hoàn', 'Quét, hất, rồi bổ. Chậm nhưng nhát nào cũng nặng.'), dash: t('Man Ngưu Chàng', 'Cúi mình húc thẳng tới, giảm 70% sát thương phải chịu, húc trúng là vỡ thế.'), swords: t('Khai Sơn Kích', 'Nhảy bổ xuống mục tiêu, càng gần tâm càng đau.') },
    moves: {
      waveFwd: t('Phá Sơn Phủ', 'Dấn bước bổ thẳng một nhát nặng nhất trong các binh khí.'), waveBack: t('Chấn Địa Thoái', 'Nện xuống đất rồi mượn đà bật lùi, chấn văng kẻ đang áp sát.'), waveSide: t('Toàn Phong Phá', 'Lướt ngang, xoay cả thân vung vũ khí một vòng thật rộng.'),
      comboWave: t('Bàn Cổ Khai Thiên', 'Kết liên hoàn bằng một đạo khí kình khổng lồ.'), airStrike: t('Thái Sơn Áp Đỉnh', 'Từ trên không bổ xuống, chấn động quanh điểm rơi.'), dodgeStrike: t('Hồi Thân Kích', 'Vừa né xong lập tức đâm trả.'), counter: t('Phản Kích', 'Vừa đỡ hoặc gạt được đòn, bổ trả một nhát rất nặng.'),
    },
    heaven: { shot: v('crescent', 1, 0, 19, 1.15, 3), damage: 4, posture: 60 },
  },
  song: {
    id: 'song', name: 'Song nhận', desc: 'Cận chiến rất nhanh, càng đánh liền tay càng nhanh.', trait: t('Liên kích', 'Mỗi nhát trúng tăng 5% tốc độ đánh, tối đa 25%. Đâm từ sau lưng mạnh hơn 25%.'),
    damage: 0.76, posture: 0.75, speed: 1.42, width: 0, lunge: 0.25, gap: 0.35, reach: 1.1, range: 1.9, clips: ['slash1', 'slash2', 'doubleStab'],
    wave: { ...t('Song Nguyệt Trảm', 'Hai đạo nguyệt nhận bay chéo, lao rất nhanh.'), share: 0.6, shot: v('crescent', 2, 0.24, 25, 0.8, 1.15) },
    arts: { combo: t('Song Nhận Liên Trảm', 'Hai nhát chém liền rồi đâm cả hai tay.'), dash: t('Ảnh Bộ', 'Hóa bóng hiện ra sau lưng mục tiêu rồi đâm một nhát. Không có ai thì lướt tới.'), swords: t('Vô Ảnh Loạn Vũ', 'Tám nhát chém quanh đám địch, trong lúc đó không ai chạm được vào mình.') },
    moves: {
      waveFwd: t('Song Long Thích', 'Lao vút tới, đâm cả hai tay.'), waveBack: t('Yến Phản Song Phi', 'Lộn ngược né đòn, tung bốn đạo nguyệt nhận.'), waveSide: t('Điệp Vũ', 'Lướt ngang thật xa, xoay người chém quanh thân.'),
      comboWave: t('Nhật Nguyệt Giao Thoa', 'Kết liên hoàn bằng hai đạo nguyệt nhận lớn bắt chéo.'), airStrike: t('Lạc Yến Song Trảm', 'Từ trên không cắm cả hai lưỡi xuống.'), dodgeStrike: t('Hồi Thân Kích', 'Vừa né xong lập tức đâm trả.'), counter: t('Phản Nhận', 'Vừa đỡ hoặc gạt được đòn, chém trả một nhát rất nặng.'),
    },
    back: { shot: v('crescent', 4, 0.8, 23, 0.7, 0.85), damage: 0.78, posture: 9 }, heaven: { shot: v('crescent', 2, 0.16, 27, 0.9, 1.9), damage: 1.8, posture: 20 },
  },
  cung: {
    id: 'cung', name: 'Trường cung', desc: 'Đánh xa nhất. Bấm nhanh thì bắn liền, giữ nút thì giương cung.', trait: t('Giương cung', 'Giữ nút đánh để kéo dây: càng lâu càng đau, kéo đầy thì tên xuyên qua cả hàng.'),
    damage: 0.72, posture: 0.6, speed: 0.95, width: 0, lunge: -9, gap: 0.35, reach: 1.1, range: 12, clips: ['bowShot', 'bowShot', 'bowShot'],
    shots: [v('arrow', 1, 0, 30, 0.7, 0.3, 1.2), v('arrow', 2, 0.1, 30, 0.7, 0.3, 1.2), v('arrow', 1, 0, 36, 0.6, 0.6, 0, true)],
    wave: { ...t('Xuyên Vân Tiễn', 'Một mũi tên lớn bay rất nhanh, xuyên qua mọi thứ trên đường.'), share: 1.15, shot: v('arrow', 1, 0, 38, 0.58, 0.95, 0, true) },
    arts: { combo: t('Tam Tiễn Liên Châu', 'Bắn liền ba lượt, mũi cuối xuyên hàng. Giữ nút để giương cung.'), dash: t('Phản Bộ Liên Xạ', 'Nhảy lùi khỏi địch, trên không bắn liền ba mũi tên.'), swords: t('Lạc Tinh Tiễn Vũ', 'Mưa tên trút xuống một vùng trong ba giây, kẻ đứng trong bị chậm lại.') },
    moves: {
      waveFwd: t('Liên Châu Tiễn', 'Năm mũi tên nối đuôi nhau vào một mục tiêu.'), waveBack: t('Hồi Thân Tán Xạ', 'Lộn ngược né đòn, bắn xòe năm mũi tên.'), waveSide: t('Di Hình Xạ', 'Lướt ngang rồi bắn ba mũi tên tự bẻ hướng.'),
      comboWave: t('Khai Thiên Tiễn', 'Kết liên hoàn bằng một mũi tên khổng lồ.'), dodgeStrike: t('Hồi Thân Xạ', 'Vừa né xong bắn ngay mũi tên xuyên hàng.'), counter: t('Cận Thân Phản Kích', 'Vừa đỡ được đòn, đánh trả một nhát rất nặng.'),
    },
    back: { shot: v('arrow', 5, 0.75, 30, 0.55, 0.36), damage: 0.72, posture: 8 }, heaven: { shot: v('arrow', 1, 0, 42, 0.6, 1.4, 0, true), damage: 3.7, posture: 36 },
  },
  truong: {
    id: 'truong', name: 'Pháp trượng', desc: 'Đánh tầm trung. Linh cầu tự bay theo địch.', trait: t('Linh ấn', 'Mỗi linh cầu trúng để lại một ấn. Đủ ba ấn thì nổ, lan sang kẻ đứng gần.'),
    damage: 0.7, posture: 0.6, speed: 0.92, width: 0, lunge: -9, gap: 0.35, reach: 1.1, range: 9, clips: ['waveCast', 'seal', 'waveCast'],
    shots: [v('orb', 1, 0, 15, 1.1, 0.42, 5), v('orb', 1, 0, 15, 1.1, 0.42, 5), v('orb', 3, 0.7, 14, 1.2, 0.45, 5.5)],
    wave: { ...t('Ngũ Linh Châu', 'Năm linh cầu tỏa ra rồi cùng đuổi theo mục tiêu.'), share: 0.3, shot: v('orb', 5, 1.5, 13, 1.5, 0.5, 6) },
    arts: { combo: t('Tam Linh Dẫn', 'Ba lượt linh cầu tự tìm địch, lượt cuối nở ba quả.'), dash: t('Súc Địa Thành Thốn', 'Dịch chuyển tức thì, bỏ lại một trận đồ phát nổ ở chỗ cũ.'), swords: t('Thái Cực Đồ', 'Trận đồ âm dương hút địch vào giữa rồi phát nổ.') },
    moves: {
      waveFwd: t('Linh Trụ Tiến', 'Năm cột linh khí trồi lên nối nhau về phía trước.'), waveBack: t('Linh Bạo Thoái', 'Lộn ngược né đòn, tung sáu linh cầu tự đuổi.'), waveSide: t('Song Châu Truy Nguyệt', 'Lướt ngang, thả bốn linh cầu tự đuổi.'),
      comboWave: t('Hỗn Nguyên Châu', 'Kết liên hoàn bằng một linh cầu khổng lồ lăn qua đám địch.'), dodgeStrike: t('Hồi Thân Dẫn', 'Vừa né xong thả ngay ba linh cầu.'), counter: t('Cận Thân Phản Kích', 'Vừa đỡ được đòn, đánh trả một nhát rất nặng.'),
    },
    back: { shot: v('orb', 6, 2.4, 13, 1.3, 0.42, 6), damage: 0.55, posture: 6 }, heaven: { shot: v('orb', 1, 0, 13, 1.3, 1.25, 1.4, true), damage: 3.5, posture: 38 },
  },
  phi: {
    id: 'phi', name: 'Phi đao', desc: 'Đánh tầm gần tới trung. Ném xòe quạt, càng sát càng trúng nhiều.', trait: t('Thu đao', 'Đao ném xong cắm lại trên đất. Đi qua nhặt thì Q hồi nhanh hơn và thêm nội lực.'),
    damage: 0.62, posture: 0.7, speed: 1.18, width: 0, lunge: -9, gap: 0.35, reach: 1.1, range: 6, clips: ['slash1', 'slash2', 'spin'],
    shots: [v('knife', 2, 0.16, 23, 0.42, 0.28), v('knife', 3, 0.3, 23, 0.42, 0.28), v('knife', 5, 0.62, 23, 0.45, 0.3)],
    wave: { ...t('Thiên Nữ Tán Hoa', 'Mười một phi đao xòe rộng trước mặt.'), share: 0.42, shot: v('knife', 11, 2.2, 22, 0.5, 0.32) },
    arts: { combo: t('Tam Thức Phi Đao', 'Hai, ba, rồi năm phi đao, càng ném càng xòe.'), dash: t('Phi Yến Hồi Toàn', 'Lướt ngang, ném một lưỡi đao lớn bay ra rồi vòng về tay.'), swords: t('Vạn Nhận Quy Lưu', 'Gọi mọi phi đao trên đất cùng đao ảnh bay ngược về, xuyên qua địch.') },
    moves: {
      waveFwd: t('Truy Hồn Thích', 'Ba phi đao lớn bay song song, xuyên qua hàng địch.'), waveBack: t('Lạc Anh Phi Đao', 'Lộn ngược né đòn, rải chín phi đao.'), waveSide: t('Hồi Phong Đao', 'Lướt ngang, ném một vòng mười ba phi đao quanh thân.'),
      comboWave: t('Khai Thiên Đao', 'Kết liên hoàn bằng ba lưỡi đao khổng lồ.'), dodgeStrike: t('Hồi Thân Phi Đao', 'Vừa né xong ném ngay năm phi đao.'), counter: t('Cận Thân Phản Kích', 'Vừa đỡ được đòn, đánh trả một nhát rất nặng.'),
    },
    back: { shot: v('knife', 9, 1.2, 22, 0.5, 0.32), damage: 0.44, posture: 5 }, heaven: { shot: v('knife', 3, 0.24, 27, 0.7, 0.85, 0, true), damage: 1.35, posture: 14 },
  },
};
export const ARMS_IDS = Object.keys(ARMS) as ArmsId[];
export const isRanged = (id: ArmsId): boolean => ARMS[id].shots !== undefined;
/** Mỗi tia mang bao nhiêu phần sát thương của nhát đánh: bắn chùm trúng hết thì lời hơn, trúng một thì lỗ. */
export const shotShare = (count: number): number => 1 / count ** 0.75;
/** Tên và lời tả riêng của chiêu theo binh khí, null nếu chiêu đó ai dùng cũng như nhau. */
export const armsArt = (a: ArmsDef, id: SkillId): ArtText | null => (id === 'wave' ? a.wave : id === 'combo' || id === 'dash' || id === 'swords' ? a.arts[id] : null);
