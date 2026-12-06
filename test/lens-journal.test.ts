import { describe, expect, it } from "vitest";
import type { Bar } from "../src/analysis/bars.js";
import { lensTrades } from "../src/analysis/lens/backtest.js";
import { journalStats } from "../src/journal/pnl.js";
import { journalView, listJournal } from "../src/journal/store.js";
import { LENS_JOURNAL_START_KEY, LENS_LIVE_OPTIONS, recordLensJournal } from "../src/lens/route.js";
import { testEnv } from "./helpers.js";

const H4 = 14_400_000;
function makeBars(n: number, seed = 7, start = Date.UTC(2025, 0, 1)): Bar[] {
  let s = seed;
  const rand = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
  const bars: Bar[] = [];
  let price = 50000;
  for (let i = 0; i < n; i++) {
    const phase = Math.floor(i / 300) % 3;
    const drift = phase === 1 ? 0.004 : -0.003;
    const open = price;
    const close = open * (1 + drift + (rand() - 0.5) * 0.02);
    const high = Math.max(open, close) * (1 + rand() * 0.01);
    const low = Math.min(open, close) * (1 - rand() * 0.01);
    bars.push({ date: new Date(start + i * H4).toISOString(), open, high, low, close, volume: 100 + rand() * 200 + (i % 17 === 0 ? 400 : 0) });
    price = close;
  }
  return bars;
}

describe("AI 렌즈 → 매매일지", () => {
  it("끝난 거래를 기준 시각 전은 과거검증, 뒤는 모의로 넣고, 손익은 순R × 10달러와 같다", async () => {
    const env = testEnv();
    const bars = makeBars(900);
    const closed = lensTrades(bars, { options: LENS_LIVE_OPTIONS }).filter((t) => t.exit !== "OPEN" && t.netR !== null);
    expect(closed.length).toBeGreaterThan(2);
    const cut = closed[Math.floor(closed.length / 2)]!.openedAt;
    await env.TIS_CACHE.put(LENS_JOURNAL_START_KEY, cut);
    const pre = new Map([["BTCUSDT", bars]]);
    const r = await recordLensJournal(env.TIS_CACHE, {}, ["BTCUSDT"], pre);
    expect(r.added).toBe(closed.length);
    expect(r.backtest).toBe(closed.filter((t) => t.openedAt < cut).length);
    expect(r.paper).toBe(closed.length - r.backtest);

    const rows = journalView(await listJournal(env, 500), new Map());
    expect(rows).toHaveLength(closed.length);
    const totalNetR = closed.reduce((s, t) => s + (t.netR ?? 0), 0);
    const totalPnl = rows.reduce((s, row) => s + (row.realizedPnl ?? 0), 0);
    expect(totalPnl).toBeCloseTo(totalNetR * 10, 1);
    for (const row of rows) expect(row.strategy).toBe("ai-lens");
    const stats = journalStats(rows);
    expect(stats.count).toBe(closed.length);

    // 다시 돌려도 같은 거래를 두 번 넣지 않는다
    const again = await recordLensJournal(env.TIS_CACHE, {}, ["BTCUSDT"], pre);
    expect(again.added).toBe(0);
  });

  it("처음 돌 때 기준 시각을 지금으로 정해 기존 거래는 모두 과거검증이 된다", async () => {
    const env = testEnv();
    const bars = makeBars(900);
    const r = await recordLensJournal(env.TIS_CACHE, { now: Date.UTC(2030, 0, 1) }, ["ETHUSDT"], new Map([["ETHUSDT", bars]]));
    expect(r.added).toBeGreaterThan(0);
    expect(r.paper).toBe(0);
    expect(await env.TIS_CACHE.get(LENS_JOURNAL_START_KEY)).toBe("2030-01-01T00:00:00.000Z");
  });
});
