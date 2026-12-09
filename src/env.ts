const RUNTIME_VARS = [
  "TRADING_MODE",
  "TRADING_HALT",
  "STRATEGY_ENABLED",
  "STRATEGY_256",
  "STRATEGY_ALPHA",
  "STRATEGY_DIVERGENCE",
  "STRATEGY_DIVERGENCE_SIDE",
  "STRATEGY_SYMBOLS",
  "STRATEGY_ORDER_QTY",
  "STRATEGY_ORDER_TYPE",
  "STRATEGY_US_EXCHANGE",
  "TICKER_ALLOWLIST",
  "RISK_MAX_ORDER_KRW",
  "RISK_MAX_ORDER_USD",
  "RISK_MAX_DAILY_BUY_KRW",
  "RISK_MAX_DAILY_BUY_USD",
  "RISK_MAX_POSITION_PCT",
  "RISK_MAX_DAILY_LOSS_KRW",
  "RISK_MAX_DAILY_LOSS_USD",
  "RISK_MAX_ORDERS_PER_DAY",
] as const;

type RuntimeVar = (typeof RUNTIME_VARS)[number];

/** Vars are strings at runtime even though wrangler snapshots their current literals. */
export type RuntimeEnv = Omit<Env, RuntimeVar | "AI"> & { [Key in RuntimeVar]: string } & {
  KRX_API_KEY?: string;
  FRED_API_KEY?: string;
  GEMINI_API_KEY?: string;
  GROQ_API_KEY?: string;
  OPENROUTER_API_KEY?: string;
  GITHUB_MODELS_TOKEN?: string;
  TIS_ARCHIVE?: R2Bucket;
  AI?: { run(model: string, input: unknown): Promise<unknown> };
};

interface EnvWithOptionalKrx extends Env {
  GEMINI_API_KEY?: string;
  GROQ_API_KEY?: string;
  OPENROUTER_API_KEY?: string;
  GITHUB_MODELS_TOKEN?: string;
  KRX_API_KEY?: string;
  FRED_API_KEY?: string;
  TIS_ARCHIVE?: R2Bucket;
}

export function runtimeEnv(env: Env): RuntimeEnv {
  const source = env as EnvWithOptionalKrx;
  return {
    TIS_CACHE: source.TIS_CACHE,
    TIS_ARCHIVE: source.TIS_ARCHIVE,
    AI: (source as unknown as { AI?: RuntimeEnv["AI"] }).AI,
    GEMINI_API_KEY: source.GEMINI_API_KEY,
    GROQ_API_KEY: source.GROQ_API_KEY,
    OPENROUTER_API_KEY: source.OPENROUTER_API_KEY,
    GITHUB_MODELS_TOKEN: source.GITHUB_MODELS_TOKEN,
    TIS_READ_KEY: source.TIS_READ_KEY,
    TIS_TRADE_KEY: source.TIS_TRADE_KEY,
    KIWOOM_APPKEY: source.KIWOOM_APPKEY,
    KIWOOM_SECRETKEY: source.KIWOOM_SECRETKEY,
    KIWOOM_ACCOUNT_NO: source.KIWOOM_ACCOUNT_NO,
    LIVE_TRADING_CONFIRM: source.LIVE_TRADING_CONFIRM,
    KRX_API_KEY: source.KRX_API_KEY,
    FRED_API_KEY: source.FRED_API_KEY,
    TRADING_MODE: source.TRADING_MODE,
    TRADING_HALT: source.TRADING_HALT,
    STRATEGY_ENABLED: source.STRATEGY_ENABLED,
    STRATEGY_256: source.STRATEGY_256,
    STRATEGY_ALPHA: source.STRATEGY_ALPHA,
    STRATEGY_DIVERGENCE: source.STRATEGY_DIVERGENCE,
    STRATEGY_DIVERGENCE_SIDE: source.STRATEGY_DIVERGENCE_SIDE,
    STRATEGY_SYMBOLS: source.STRATEGY_SYMBOLS,
    STRATEGY_ORDER_QTY: source.STRATEGY_ORDER_QTY,
    STRATEGY_ORDER_TYPE: source.STRATEGY_ORDER_TYPE,
    STRATEGY_US_EXCHANGE: source.STRATEGY_US_EXCHANGE,
    TICKER_ALLOWLIST: source.TICKER_ALLOWLIST,
    RISK_MAX_ORDER_KRW: source.RISK_MAX_ORDER_KRW,
    RISK_MAX_ORDER_USD: source.RISK_MAX_ORDER_USD,
    RISK_MAX_DAILY_BUY_KRW: source.RISK_MAX_DAILY_BUY_KRW,
    RISK_MAX_DAILY_BUY_USD: source.RISK_MAX_DAILY_BUY_USD,
    RISK_MAX_POSITION_PCT: source.RISK_MAX_POSITION_PCT,
    RISK_MAX_DAILY_LOSS_KRW: source.RISK_MAX_DAILY_LOSS_KRW,
    RISK_MAX_DAILY_LOSS_USD: source.RISK_MAX_DAILY_LOSS_USD,
    RISK_MAX_ORDERS_PER_DAY: source.RISK_MAX_ORDERS_PER_DAY,
  };
}

export function flag(value: string | undefined, fallback = false): boolean {
  if (value === undefined || value.trim() === "") return fallback;
  return value.trim().toLowerCase() === "true";
}

export function positiveNumber(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function symbolList(value: string | undefined): string[] {
  if (!value) return [];
  const seen = new Set<string>();
  for (const part of value.split(",")) {
    const symbol = part.trim().toUpperCase();
    if (symbol) seen.add(symbol);
  }
  return [...seen];
}
