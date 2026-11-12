import { flag, type RuntimeEnv } from "../env.js";

export type TradingMode = "off" | "paper" | "live";

export type ExecutionState = {
  tradingMode: TradingMode;
  liveConfirmation: boolean;
  liveTrading: boolean;
  tradeExecution: boolean;
  noTrade: boolean;
  halted: boolean;
  haltReason: string | null;
  blockReason: string | null;
  orderPlaced: false;
};

export function parseTradingMode(value: string | undefined): TradingMode {
  const mode = (value ?? "off").trim().toLowerCase();
  if (mode === "paper" || mode === "live") return mode;
  return "off";
}

export function executionState(env: RuntimeEnv, halt: { halted: boolean; reason: string | null }): ExecutionState {
  const tradingMode = parseTradingMode(env.TRADING_MODE);
  const liveConfirmation = env.LIVE_TRADING_CONFIRM === "true";
  const envHalt = flag(env.TRADING_HALT);
  const halted = halt.halted || envHalt;
  const haltReason = envHalt ? "TRADING_HALT" : halt.reason;
  const liveArmed = tradingMode === "live" && liveConfirmation && !halted;
  const paperArmed = tradingMode === "paper" && !halted;
  const tradeExecution = liveArmed || paperArmed;
  let blockReason: string | null = null;
  if (halted) blockReason = haltReason ?? "HALTED";
  else if (tradingMode === "off") blockReason = "TRADING_MODE_OFF";
  else if (tradingMode === "live" && !liveConfirmation) blockReason = "LIVE_CONFIRMATION_REQUIRED";
  return {
    tradingMode,
    liveConfirmation: tradingMode === "live" ? liveConfirmation : false,
    liveTrading: liveArmed,
    tradeExecution,
    noTrade: !tradeExecution,
    halted,
    haltReason: halted ? haltReason : null,
    blockReason,
    orderPlaced: false,
  };
}

export function divergenceSide(env: RuntimeEnv): "buy" | "sell" | null {
  const value = env.STRATEGY_DIVERGENCE_SIDE.trim().toLowerCase();
  if (value === "buy" || value === "sell") return value;
  return null;
}

export function divergenceAutoTradeEnabled(env: RuntimeEnv): boolean {
  return flag(env.STRATEGY_ENABLED) && flag(env.STRATEGY_DIVERGENCE) && divergenceSide(env) !== null;
}
