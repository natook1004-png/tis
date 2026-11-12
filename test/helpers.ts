import type { RuntimeEnv } from "../src/env.js";
import type { BalanceSnapshot, Broker, BrokerOrder, PnlSnapshot } from "../src/trading/types.js";

export function memoryKv(): KVNamespace {
  const store = new Map<string, string>();
  return {
    get: async (key: string) => store.get(key) ?? null,
    put: async (key: string, value: string) => {
      store.set(key, value);
    },
    delete: async (key: string) => {
      store.delete(key);
    },
    list: async () => ({ keys: [...store.keys()].map((name) => ({ name })), list_complete: true, cacheStatus: null }),
  } as unknown as KVNamespace;
}

export function memoryR2(): R2Bucket {
  const store = new Map<string, string>();
  return {
    put: async (key: string, value: string) => {
      store.set(key, value);
    },
    get: async (key: string) => store.get(key) ?? null,
  } as unknown as R2Bucket;
}

export function testEnv(overrides: Partial<RuntimeEnv> = {}): RuntimeEnv {
  return {
    TIS_CACHE: memoryKv(),
    TIS_ARCHIVE: memoryR2(),
    TIS_READ_KEY: "read-key-test",
    TIS_TRADE_KEY: "trade-key-test",
    KIWOOM_APPKEY: "appkey-test",
    KIWOOM_SECRETKEY: "secret-test",
    KIWOOM_ACCOUNT_NO: "1234567890",
    LIVE_TRADING_CONFIRM: "false",
    TRADING_MODE: "off",
    TRADING_HALT: "false",
    STRATEGY_ENABLED: "false",
    STRATEGY_256: "false",
    STRATEGY_ALPHA: "false",
    STRATEGY_DIVERGENCE: "false",
    STRATEGY_DIVERGENCE_SIDE: "",
    STRATEGY_SYMBOLS: "",
    STRATEGY_ORDER_QTY: "1",
    STRATEGY_ORDER_TYPE: "limit",
    STRATEGY_US_EXCHANGE: "NASDAQ",
    TICKER_ALLOWLIST: "",
    RISK_MAX_ORDER_KRW: "1000000",
    RISK_MAX_ORDER_USD: "1000",
    RISK_MAX_DAILY_BUY_KRW: "3000000",
    RISK_MAX_DAILY_BUY_USD: "3000",
    RISK_MAX_POSITION_PCT: "10",
    RISK_MAX_DAILY_LOSS_KRW: "500000",
    RISK_MAX_DAILY_LOSS_USD: "500",
    RISK_MAX_ORDERS_PER_DAY: "5",
    ...overrides,
  };
}

export function asWorkerEnv(env: RuntimeEnv): Env {
  return env as unknown as Env;
}

export function countingBroker(balance?: Partial<BalanceSnapshot>, pnl?: Partial<PnlSnapshot>): Broker & { orders: BrokerOrder[] } {
  const orders: BrokerOrder[] = [];
  const measuredBalance: BalanceSnapshot = {
    quality: "MEASURED",
    currency: "USD",
    portfolioValue: 100_000,
    positions: [],
    missing: [],
    ...balance,
  };
  const measuredPnl: PnlSnapshot = {
    quality: "MEASURED",
    currency: "USD",
    realizedPnl: 0,
    missing: [],
    ...pnl,
  };
  return {
    orders,
    async placeOrder(order) {
      orders.push(order);
      return { orderId: "ord-1", accepted: true, returnCode: "0", returnMessage: null };
    },
    async cancelOrder() {
      return { orderId: "ord-1", accepted: true, returnCode: "0", returnMessage: null };
    },
    async getBalance() {
      return measuredBalance;
    },
    async getDailyPnl() {
      return measuredPnl;
    },
    async getFills() {
      return { quality: "MEASURED", fills: [], missing: [] };
    },
  };
}
