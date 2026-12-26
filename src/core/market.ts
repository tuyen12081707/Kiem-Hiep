import { itemScore, MATS, type Item, type MatId, type Slot } from './items';

/** Vạn Bảo Lâu: rao bán và đấu giá giữa người chơi. Chỉ gồm số liệu và hàm thuần, hàng và tiền do máy chủ giữ. */
const HOUR = 3600_000;
export const MARKET = {
  /** Phí mất đi khi bán được, để đá không chỉ chạy vòng quanh. */ fee: 0.1,
  /** Mỗi người rao nhiều nhất mấy món, đặt giá cùng lúc mấy món. */ stalls: 5, bids: 5, max: 240, shown: 60,
  /** Thời hạn rao và đấu giá. Đặt giá phút cuối thì kéo dài thêm. */ fixed: 48 * HOUR, auction: 12 * HOUR, late: 5 * 60_000,
  /** Giá đặt sau phải hơn chừng này. */ step: 0.05,
  /** Sổ mở đủ lâu và đủ cảnh giới mới buôn bán, để không ai lập sổ mới rồi bơm đá. */ age: 24 * HOUR, realm: 1,
  /** Mỗi ngày bán được và mua hết nhiều nhất chừng này đá. */ day: 3000,
  /** Nguyên liệu rao theo xấp. */ matMin: 5, matMax: 99,
} as const;
/** Giá thấp nhất và cao nhất của một viên. */
export const MAT_PRICE: Record<MatId, [number, number]> = { thiet: [1, 12], ngoc: [8, 60], yeu: [1, 15], thao: [1, 10], sam: [3, 30], lien: [8, 60] };
export type Goods = { kind: 'item'; item: Item } | { kind: 'mat'; mat: MatId; n: number };
/** Khung giá của một món hàng, để không ai bán đồ bỏ đi với giá trên trời cho sổ phụ của mình. */
export function priceRange(g: Goods): [number, number] {
  if (g.kind === 'mat') return [MAT_PRICE[g.mat][0] * g.n, MAT_PRICE[g.mat][1] * g.n];
  const s = itemScore(g.item);
  return [Math.max(5, Math.round(s * 0.1)), Math.min(MARKET.day, Math.round(s * (1 + g.item.tier) * 1.2))];
}
export const minBid = (price: number, top: number | null): number => (top === null ? price : Math.max(top + 1, Math.ceil(top * (1 + MARKET.step))));
export const payout = (price: number): number => Math.floor(price * (1 - MARKET.fee));
export type Mode = 'fix' | 'bid';
/** Một món đang rao, phần ai cũng thấy. */
export interface Offer { id: number; by: string; mine: boolean; goods: Goods; mode: Mode; price: number; /** Giá đang dẫn đầu. */ top: number | null; /** Mình đang dẫn đầu. */ lead: boolean; end: number }
export type Shelf = 'all' | 'mat' | 'mine' | Slot;
export interface MarketView { list: Offer[]; /** Đã bán, đã mua trong ngày. */ sold: number; spent: number; stalls: number }
export type MarketOp = { op: 'view'; shelf: Shelf } | { op: 'sell'; /** Số hiệu món trong túi. Không đặt tên là id vì trùng mã sổ trong gói. */ item?: number; mat?: MatId; n?: number; price: number; mode: Mode } | { op: 'buy'; no: number; price: number } | { op: 'bid'; no: number; n: number } | { op: 'pull'; no: number };
export const goodsName = (g: Goods, itemName: (i: Item) => string): string => (g.kind === 'mat' ? `${g.n} ${MATS[g.mat].name}` : itemName(g.item));
