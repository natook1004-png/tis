// 코인 모의매매 브로커 (2026-11-23, 소유자 결정 "고쳐서 모의매매 진행").
// 거래소(MEXC)를 전혀 부르지 않는다. 가상 장부(KV)에 체결을 적어, 위험 한도 검사가 실제처럼 돌게 한다.
// - 가상 자금: PAPER_CRYPTO_CAPITAL_USD (기본 10,000 USD, 가짜 돈)
// - 체결가 = 주문 가격(지정가). 가격이 없으면 거절.
// - 보유 평가 = 매입 평균가 기준(시세로 다시 평가하지 않음 — missing에 표시)
// - 실현 손익 = 매도 시 (매도가 − 평균가) × 수량, 날짜별(UTC) 합
// 실거래용 MEXC 연결은 이 파일에 없다(소유자 결정·Gemini 검토 뒤 별도 PR).
import type { Market } from "./hours.js";
import type { BalanceSnapshot, Broker, BrokerCancel, BrokerOrder, BrokerOrderResult, FillSnapshot, PnlSnapshot } from "./types.js";

type Kv = { get(key: string): Promise<string | null>; put(key: string, value: string): Promise<void> };
type Book = {
  cash: number;
  pos: Record<string, { qty: number; avg: number }>;
  realized: Record<string, number>;
  fills: { at: string; symbol: string; side: string; qty: number; price: number; orderId: string }[];
};

const KEY = "paper:crypto:book:v1";
export const PAPER_CRYPTO_CAPITAL_USD = 10_000;

export function createCryptoPaperBroker(kv: Kv, opts: { capital?: number; now?: () => Date } = {}): Broker {
  const capital = opts.capital && opts.capital > 0 ? opts.capital : PAPER_CRYPTO_CAPITAL_USD;
  const now = opts.now ?? (() => new Date());
  const load = async (): Promise<Book> => {
    try {
      const raw = await kv.get(KEY);
      if (raw) return JSON.parse(raw) as Book;
    } catch {
      // 장부를 못 읽으면 새 장부(가짜 돈)로 시작
    }
    return { cash: capital, pos: {}, realized: {}, fills: [] };
  };
  const save = (b: Book) => kv.put(KEY, JSON.stringify({ ...b, fills: b.fills.slice(-200) }));
  const day = () => now().toISOString().slice(0, 10);
  const value = (b: Book) => b.cash + Object.values(b.pos).reduce((s, p) => s + p.qty * p.avg, 0);
  return {
    async placeOrder(order: BrokerOrder): Promise<BrokerOrderResult> {
      if (order.market !== "CRYPTO") return { orderId: null, accepted: false, returnCode: "WRONG_MARKET", returnMessage: "코인 모의 브로커는 CRYPTO 주문만 받습니다" };
      const price = order.price;
      if (price === null || !(price > 0) || !(order.quantity > 0)) return { orderId: null, accepted: false, returnCode: "PAPER_PRICE_REQUIRED", returnMessage: "모의 체결에는 가격과 수량이 필요합니다" };
      const b = await load();
      const sym = order.symbol.toUpperCase();
      const p = b.pos[sym] ?? { qty: 0, avg: 0 };
      if (order.side === "buy") {
        const cost = price * order.quantity;
        if (cost > b.cash) return { orderId: null, accepted: false, returnCode: "PAPER_CASH_SHORT", returnMessage: "가상 자금 부족" };
        b.cash -= cost;
        p.avg = (p.qty * p.avg + cost) / (p.qty + order.quantity);
        p.qty += order.quantity;
      } else {
        if (order.quantity > p.qty + 1e-12) return { orderId: null, accepted: false, returnCode: "PAPER_POSITION_SHORT", returnMessage: "가상 보유 수량 부족(공매도 없음)" };
        b.cash += price * order.quantity;
        b.realized[day()] = (b.realized[day()] ?? 0) + (price - p.avg) * order.quantity;
        p.qty -= order.quantity;
      }
      if (p.qty > 1e-12) b.pos[sym] = p;
      else delete b.pos[sym];
      const orderId = `paper-crypto-${now().getTime()}-${b.fills.length + 1}`;
      b.fills.push({ at: now().toISOString(), symbol: sym, side: order.side, qty: order.quantity, price, orderId });
      await save(b);
      return { orderId, accepted: true, returnCode: "PAPER", returnMessage: "코인 모의 체결(거래소 호출 없음)" };
    },
    async cancelOrder(order: BrokerCancel): Promise<BrokerOrderResult> {
      return { orderId: order.orderId, accepted: false, returnCode: "PAPER_FILLED", returnMessage: "모의 주문은 바로 체결되어 취소할 것이 없습니다" };
    },
    async getBalance(): Promise<BalanceSnapshot> {
      const b = await load();
      return {
        quality: "MEASURED",
        currency: "USD",
        portfolioValue: Math.round(value(b) * 100) / 100,
        positions: Object.entries(b.pos).map(([symbol, p]) => ({ symbol, marketValue: Math.round(p.qty * p.avg * 100) / 100 })),
        missing: ["PAPER_VALUED_AT_COST"],
      };
    },
    async getDailyPnl(): Promise<PnlSnapshot> {
      const b = await load();
      return { quality: "MEASURED", currency: "USD", realizedPnl: Math.round((b.realized[day()] ?? 0) * 100) / 100, missing: [] };
    },
    async getFills(_market: Market, symbol?: string): Promise<FillSnapshot> {
      const b = await load();
      const fills = b.fills.filter((f) => !symbol || f.symbol === symbol.toUpperCase()).slice(-50)
        .map((f) => ({ symbol: f.symbol, orderId: f.orderId, quantity: f.qty, price: f.price, side: f.side }));
      return { quality: "MEASURED", fills, missing: [] };
    },
  };
}

/** 모의매매에서 CRYPTO는 코인 모의 브로커로, 나머지는 원래 브로커(키움 모의)로 보낸다. */
export function routeCryptoPaper(base: Broker, crypto: Broker): Broker {
  const pick = (market: Market) => (market === "CRYPTO" ? crypto : base);
  return {
    placeOrder: (o) => pick(o.market).placeOrder(o),
    cancelOrder: (o) => pick(o.market).cancelOrder(o),
    getBalance: (m) => pick(m).getBalance(m),
    getDailyPnl: (m) => pick(m).getDailyPnl(m),
    getFills: (m, s) => pick(m).getFills(m, s),
  };
}
