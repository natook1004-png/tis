// Worker secrets. Not listed as required in wrangler.jsonc so a deploy does not need them.
// Missing values fail closed: API 503 KEYS_NOT_CONFIGURED, no Kiwoom calls, live trading stays off.
interface Env {
  TIS_READ_KEY?: string;
  TIS_TRADE_KEY?: string;
  KIWOOM_APPKEY?: string;
  KIWOOM_SECRETKEY?: string;
  KIWOOM_ACCOUNT_NO?: string;
  LIVE_TRADING_CONFIRM?: string;
}
