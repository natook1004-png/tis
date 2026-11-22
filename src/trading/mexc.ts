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

export type MexcBrokerConfig = {
  mode: "paper" | "live";
  apiKey?: string;
  secretKey?: string;
  baseUrl?: string;
  recvWindowMs?: number;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
};

export type MexcOrderInput = BrokerOrder & {
  clientOrderId?: string;
};

const DEFAULT_MEXC_BASE_URL = "https://api.mexc.com";
const DEFAULT_RECV_WINDOW_MS = 5000;
const DEFAULT_TIMEOUT_MS = 10000;

export async function signMexcQuery(queryString: string, secretKey: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secretKey),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sigBuffer = await crypto.subtle.sign("HMAC", key, enc.encode(queryString));
  return Array.from(new Uint8Array(sigBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function buildQuery(params: Record<string, string | number | undefined>): string {
  const entries = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== "")
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
  return entries.join("&");
}

export function createMexcBroker(config: MexcBrokerConfig): Broker {
  const fetchFn = config.fetchImpl ?? fetch;
  const baseUrl = (config.baseUrl ?? DEFAULT_MEXC_BASE_URL).replace(/\/+$/, "");
  const recvWindow = config.recvWindowMs ?? DEFAULT_RECV_WINDOW_MS;
  const timeoutMs = config.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  function requireCredentials(): { apiKey: string; secretKey: string } {
    const apiKey = config.apiKey?.trim() ?? "";
    const secretKey = config.secretKey?.trim() ?? "";
    if (!apiKey || !secretKey) {
      throw new BrokerRejected("BROKER_SECRETS_MISSING", "MEXC_API_KEY or MEXC_SECRET_KEY is missing");
    }
    return { apiKey, secretKey };
  }

  async function signedRequest<T>(
    method: "GET" | "POST" | "DELETE",
    path: string,
    params: Record<string, string | number | undefined>,
  ): Promise<T> {
    const { apiKey, secretKey } = requireCredentials();
    const timestamp = Date.now();
    const unsigned = buildQuery({ ...params, recvWindow, timestamp });
    const signature = await signMexcQuery(unsigned, secretKey);
    const url = `${baseUrl}${path}?${unsigned}&signature=${signature}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const resp = await fetchFn(url, {
        method,
        headers: {
          "X-MEXC-APIKEY": apiKey,
          "Content-Type": "application/json",
        },
        signal: controller.signal,
      });

      const text = await resp.text();
      let json: Record<string, unknown> = {};
      try {
        json = text ? (JSON.parse(text) as Record<string, unknown>) : {};
      } catch {
        if (resp.status >= 500) {
          throw new BrokerUncertain(`MEXC_HTTP_${resp.status}`);
        }
        throw new BrokerRejected(String(resp.status), `MEXC_INVALID_JSON_${resp.status}`);
      }

      if (resp.status >= 500) {
        throw new BrokerUncertain(`MEXC_HTTP_${resp.status}`);
      }

      if (!resp.ok) {
        const code = json.code !== undefined ? String(json.code) : String(resp.status);
        const msg = typeof json.msg === "string" ? json.msg : `MEXC_HTTP_${resp.status}`;
        throw new BrokerRejected(code, msg);
      }

      return json as T;
    } catch (err) {
      if (err instanceof BrokerRejected || err instanceof BrokerUncertain) {
        throw err;
      }
      if (err instanceof DOMException && err.name === "AbortError") {
        throw new BrokerUncertain("BROKER_TIMEOUT");
      }
      throw new BrokerUncertain("BROKER_NETWORK");
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    async placeOrder(order: MexcOrderInput): Promise<BrokerOrderResult> {
      if (config.mode === "paper") {
        return {
          orderId: `paper-mexc-${Date.now()}`,
          accepted: true,
          returnCode: "PAPER",
          returnMessage: "Simulated MEXC paper order (live endpoint not called)",
        };
      }

      if (!Number.isFinite(order.quantity) || order.quantity <= 0) {
        throw new BrokerRejected("INVALID_QUANTITY", "Order quantity must be a positive finite number");
      }
      if (order.orderType === "limit" && (!Number.isFinite(order.price) || (order.price ?? 0) <= 0)) {
        throw new BrokerRejected("INVALID_PRICE", "Limit order requires a positive finite price");
      }

      const data = await signedRequest<{ orderId?: string | number; msg?: string }>(
        "POST",
        "/api/v3/order",
        {
          symbol: order.symbol.toUpperCase(),
          side: order.side.toUpperCase(),
          type: order.orderType.toUpperCase(),
          quantity: order.quantity,
          price: order.orderType === "limit" ? (order.price ?? undefined) : undefined,
          timeInForce: order.orderType === "limit" ? "GTC" : undefined,
          newClientOrderId: order.clientOrderId,
        },
      );

      return {
        orderId: data.orderId !== undefined ? String(data.orderId) : null,
        accepted: true,
        returnCode: "0",
        returnMessage: data.msg ?? null,
      };
    },

    async cancelOrder(cancel: BrokerCancel): Promise<BrokerOrderResult> {
      if (config.mode === "paper") {
        return {
          orderId: cancel.orderId,
          accepted: true,
          returnCode: "PAPER",
          returnMessage: "Simulated MEXC paper cancel",
        };
      }

      const data = await signedRequest<{ orderId?: string | number; status?: string }>(
        "DELETE",
        "/api/v3/order",
        {
          symbol: cancel.symbol.toUpperCase(),
          orderId: cancel.orderId,
        },
      );

      return {
        orderId: data.orderId !== undefined ? String(data.orderId) : cancel.orderId,
        accepted: true,
        returnCode: "0",
        returnMessage: data.status ?? null,
      };
    },

    async getBalance(_market: Market): Promise<BalanceSnapshot> {
      if (config.mode === "paper") {
        return {
          quality: "MEASURED",
          currency: "USD",
          portfolioValue: 10000,
          positions: [],
          missing: [],
        };
      }

      const data = await signedRequest<{ balances?: { asset: string; free: string; locked: string }[] }>(
        "GET",
        "/api/v3/account",
        {},
      );
      const balances = data.balances ?? [];
      const usdt = balances.find((b) => b.asset === "USDT");
      const freeUsdt = usdt ? Number(usdt.free) + Number(usdt.locked) : NaN;

      return {
        quality: Number.isFinite(freeUsdt) ? "MEASURED" : "UNMEASURED",
        currency: "USD",
        portfolioValue: Number.isFinite(freeUsdt) ? freeUsdt : null,
        positions: balances
          .filter((b) => Number(b.free) + Number(b.locked) > 0)
          .map((b) => ({
            symbol: b.asset,
            marketValue: null,
          })),
        missing: Number.isFinite(freeUsdt) ? [] : ["USDT_BALANCE"],
      };
    },

    async getDailyPnl(_market: Market): Promise<PnlSnapshot> {
      return {
        quality: config.mode === "paper" ? "MEASURED" : "UNMEASURED",
        currency: "USD",
        realizedPnl: config.mode === "paper" ? 0 : null,
        missing: config.mode === "paper" ? [] : ["MEXC_DAILY_PNL_NOT_IMPLEMENTED"],
      };
    },

    async getFills(_market: Market, symbol?: string): Promise<FillSnapshot> {
      if (config.mode === "paper" || !symbol) {
        return {
          quality: config.mode === "paper" ? "MEASURED" : "UNMEASURED",
          fills: [],
          missing: config.mode === "paper" ? [] : ["SYMBOL_REQUIRED"],
        };
      }

      const trades = await signedRequest<
        { id?: string | number; orderId?: string | number; qty?: string; price?: string; isBuyer?: boolean }[]
      >("GET", "/api/v3/myTrades", { symbol: symbol.toUpperCase(), limit: 20 });

      return {
        quality: "MEASURED",
        fills: Array.isArray(trades)
          ? trades.map((t) => ({
              symbol: symbol.toUpperCase(),
              orderId: t.orderId !== undefined ? String(t.orderId) : null,
              quantity: t.qty !== undefined ? Number(t.qty) : null,
              price: t.price !== undefined ? Number(t.price) : null,
              side: t.isBuyer === undefined ? null : t.isBuyer ? "buy" : "sell",
            }))
          : [],
        missing: [],
      };
    },
  };
}
