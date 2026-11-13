import { parseKiwoomNumber } from "../number.js";
import { scrubText } from "../log.js";
import type { RuntimeEnv } from "../env.js";
import type { Market } from "./hours.js";
import {
  BrokerRejected,
  BrokerUncertain,
  type BalanceSnapshot,
  type Broker,
  type BrokerCancel,
  type BrokerOrder,
  type BrokerOrderResult,
  type FillSnapshot,
  type PnlSnapshot,
} from "./types.js";

export function kiwoomBaseUrl(mode: "paper" | "live"): string {
  return mode === "paper" ? "https://mockapi.kiwoom.com" : "https://api.kiwoom.com";
}

const US_EXCHANGE: Record<string, string> = { NASDAQ: "ND", NYSE: "NY", AMEX: "NA", ND: "ND", NY: "NY", NA: "NA" };

export function createKiwoomBroker(env: RuntimeEnv, mode: "paper" | "live", fetchImpl: typeof fetch = fetch): Broker {
  const base = kiwoomBaseUrl(mode);
  const fingerprintPromise = credentialFingerprint(env.KIWOOM_APPKEY ?? "", env.KIWOOM_SECRETKEY ?? "");

  async function token(): Promise<string> {
    const fingerprint = await fingerprintPromise;
    const cacheKey = `kiwoom:token:${mode}:${fingerprint.slice(0, 12)}`;
    const cached = await env.TIS_CACHE.get(cacheKey);
    if (cached) {
      try {
        const parsed = JSON.parse(cached) as { token?: string; expiresAt?: number };
        if (parsed.token && parsed.expiresAt && parsed.expiresAt - 60_000 > Date.now()) return parsed.token;
      } catch {
        // Fall through and request a new token. The cached value is not logged.
      }
    }
    const response = await fetchImpl(`${base}/oauth2/token`, {
      method: "POST",
      headers: { "content-type": "application/json;charset=UTF-8" },
      body: JSON.stringify({
        grant_type: "client_credentials",
        appkey: env.KIWOOM_APPKEY,
        secretkey: env.KIWOOM_SECRETKEY,
      }),
    });
    const payload = await readObject(response);
    if (!response.ok || !isOk(payload.return_code) || typeof payload.token !== "string") {
      const code = String(payload.return_code ?? response.status);
      throw new BrokerRejected(code, code === "8010" ? "BROKER_IP_MISMATCH" : "BROKER_AUTH_FAILED");
    }
    const expiresAt = parseExpiry(String(payload.expires_dt ?? ""));
    if (expiresAt) {
      const ttl = Math.max(60, Math.floor((expiresAt - Date.now()) / 1000) - 30);
      await env.TIS_CACHE.put(cacheKey, JSON.stringify({ token: payload.token, expiresAt }), { expirationTtl: ttl });
    }
    return payload.token;
  }

  async function call(apiId: string, path: string, body: Record<string, string>): Promise<Record<string, unknown>> {
    const access = await token();
    let response: Response;
    try {
      response = await fetchImpl(`${base}${path}`, {
        method: "POST",
        headers: {
          "content-type": "application/json;charset=UTF-8",
          authorization: `Bearer ${access}`,
          "api-id": apiId,
        },
        body: JSON.stringify(body),
      });
    } catch {
      throw new BrokerUncertain("BROKER_NETWORK");
    }
    const payload = await readObject(response);
    if (!response.ok || !isOk(payload.return_code)) {
      throw new BrokerRejected(payload.return_code === undefined ? String(response.status) : String(payload.return_code), scrubText(String(payload.return_msg ?? "BROKER_REJECTED")).slice(0, 180));
    }
    return payload;
  }

  return {
    async placeOrder(order: BrokerOrder): Promise<BrokerOrderResult> {
      const payload = order.market === "US" ? await call(order.side === "buy" ? "ust20000" : "ust20001", "/api/us/ordr", usOrderBody(order)) : await call(order.side === "buy" ? "kt10000" : "kt10001", "/api/dostk/ordr", krOrderBody(order));
      return {
        orderId: typeof payload.ord_no === "string" ? payload.ord_no : null,
        accepted: true,
        returnCode: payload.return_code === undefined ? null : String(payload.return_code),
        returnMessage: null,
      };
    },
    async cancelOrder(order: BrokerCancel): Promise<BrokerOrderResult> {
      const payload = order.market === "US"
        ? await call("ust20003", "/api/us/ordr", {
            orig_ord_no: order.orderId,
            stex_tp: US_EXCHANGE[order.exchange] ?? "ND",
            stk_cd: order.symbol,
          })
        : await call("kt10003", "/api/dostk/ordr", {
            dmst_stex_tp: order.exchange || "KRX",
            orig_ord_no: order.orderId,
            stk_cd: order.symbol,
            cncl_qty: order.quantity === null ? "" : String(order.quantity),
          });
      return { orderId: order.orderId, accepted: true, returnCode: String(payload.return_code ?? "0"), returnMessage: null };
    },
    async getBalance(market: Market): Promise<BalanceSnapshot> {
      if (market === "KR") {
        const payload = await call("kt00018", "/api/dostk/acnt", { qry_tp: "1", dmst_stex_tp: "KRX" });
        const rows = asRecords(payload.acnt_evlt_remn_indv_tot);
        const portfolioValue = parseKiwoomNumber(payload.prsm_dpst_aset_amt);
        return {
          quality: portfolioValue === null ? "UNMEASURED" : "MEASURED",
          currency: "KRW",
          portfolioValue,
          positions: rows.map((row) => ({ symbol: normalizeKrSymbol(String(row.stk_cd ?? "")), marketValue: parseKiwoomNumber(row.evlt_amt) })),
          missing: portfolioValue === null ? ["PORTFOLIO_VALUE"] : [],
        };
      }
      const payload = await call("ust21070", "/api/us/acnt", {});
      const rows = asRecords(payload.result_list);
      const portfolioValue = parseKiwoomNumber(payload.tot_evlt_amt);
      return {
        quality: portfolioValue === null ? "UNMEASURED" : "PARTIAL",
        currency: "USD",
        portfolioValue,
        positions: rows.map((row) => ({ symbol: String(row.stk_cd ?? "").toUpperCase(), marketValue: parseKiwoomNumber(row.evlt_amt) })),
        missing: portfolioValue === null ? ["PORTFOLIO_VALUE"] : [],
      };
    },
    async getDailyPnl(market: Market): Promise<PnlSnapshot> {
      if (market === "KR") {
        const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()).replace(/-/g, "");
        const payload = await call("ka10074", "/api/dostk/acnt", { strt_dt: today, end_dt: today });
        const realized = parseKiwoomNumber(payload.rlzt_pl);
        return { quality: realized === null ? "UNMEASURED" : "MEASURED", currency: "KRW", realizedPnl: realized, missing: realized === null ? ["REALIZED_PNL"] : [] };
      }
      const payload = await call("ust21630", "/api/us/acnt", { fc_krw_tp: "0" });
      const realized = parseKiwoomNumber(payload.tot_tdy_pl_amt);
      return { quality: realized === null ? "UNMEASURED" : "MEASURED", currency: "USD", realizedPnl: realized, missing: realized === null ? ["REALIZED_PNL"] : [] };
    },
    async getFills(market: Market, symbol?: string): Promise<FillSnapshot> {
      const payload = market === "KR"
        ? await call("ka10076", "/api/dostk/acnt", { qry_tp: symbol ? "1" : "0", sell_tp: "0", stex_tp: "0", stk_cd: symbol ?? "", ord_no: "" })
        : await call("ust21510", "/api/us/acnt", { slby_tp: "", stex_tp: "", stk_cd: symbol ?? "" });
      const rows = asRecords(payload.cntr ?? payload.result_list);
      return {
        quality: "PARTIAL",
        fills: rows.map((row) => ({
          symbol: String(row.stk_cd ?? "").replace(/^A/, "").toUpperCase(),
          orderId: typeof row.ord_no === "string" ? row.ord_no : typeof row.orig_ord_no === "string" ? row.orig_ord_no : null,
          quantity: parseKiwoomNumber(row.cntr_qty ?? row.ord_qty),
          price: parseKiwoomNumber(row.cntr_pric ?? row.ord_uv),
          side: typeof row.trde_tp === "string" ? row.trde_tp : typeof row.frgn_trde_tp === "string" ? row.frgn_trde_tp : null,
        })),
        missing: [],
      };
    },
  };
}

function usOrderBody(order: BrokerOrder): Record<string, string> {
  return {
    stex_tp: US_EXCHANGE[order.exchange.toUpperCase()] ?? "ND",
    stk_cd: order.symbol,
    ord_qty: String(order.quantity),
    trde_tp: order.orderType === "market" ? "03" : "00",
    ord_uv: order.orderType === "market" || order.price === null ? "" : String(order.price),
  };
}

function krOrderBody(order: BrokerOrder): Record<string, string> {
  return {
    dmst_stex_tp: order.exchange || "KRX",
    stk_cd: order.symbol,
    ord_qty: String(order.quantity),
    trde_tp: order.orderType === "market" ? "3" : "0",
    ord_uv: order.orderType === "market" || order.price === null ? "" : String(order.price),
  };
}

function isOk(code: unknown): boolean {
  return code === undefined || code === null || code === 0 || code === "0";
}

async function readObject(response: Response): Promise<Record<string, unknown>> {
  try {
    const payload = (await response.json()) as unknown;
    return payload && typeof payload === "object" && !Array.isArray(payload) ? (payload as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function asRecords(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object") : [];
}

function normalizeKrSymbol(value: string): string {
  return value.replace(/\D/g, "").slice(-6) || value.toUpperCase();
}

function parseExpiry(value: string): number | null {
  const match = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(value);
  if (!match) return null;
  const [, year, month, day, hour, minute, second] = match;
  const parsed = Date.parse(`${year}-${month}-${day}T${hour}:${minute}:${second}+09:00`);
  return Number.isFinite(parsed) ? parsed : null;
}

async function credentialFingerprint(appkey: string, secret: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${appkey}:${secret}`));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
