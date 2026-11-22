---
name: tis-signal-backtest-reviewer
description: Review technical indicator calculations and market data handling (trading-signals, yahoo-finance2) in tis for NaN, missing bars, market hours, and KST timezone alignment. Use when reviewing indicator logic, signal formulas, or market data parsing in tis.
---
# tis-signal-backtest-reviewer

Validate technical signal computations and market-data ingestion in `tis` against real-world data edge cases.

## Steps

1. Inspect candle/bar ingestion (`yahoo-finance2`) for missing fields, null closes, zero volume, splits, or incomplete current-day bars.
2. Check indicator warmup periods (`isStable`) in `trading-signals` so unstabilized indicators do not emit false signals.
3. Verify UTC vs. KST (`Asia/Seoul`) / ET (`America/New_York`) alignment and holiday gaps.
4. Add `vitest` unit test cases for empty arrays, `NaN` values, and market-boundary timestamps, then run `npm run typecheck && npm run test`.
