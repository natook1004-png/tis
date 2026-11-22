---
name: tis-trading-gate-auditor
description: Audit Kiwoom trading execution gates, risk limits, order guards, and Vitest coverage in the tis TypeScript Cloudflare Worker repository. Use when reviewing trading logic, order safety gates, risk limits, or PRs in tis.
---
# tis-trading-gate-auditor

Audit order-execution gates, risk thresholds, and safety checks in `tis` so live trading safeguards cannot be bypassed.

## Steps

1. Inspect changed trading and gate modules in `src/trading/` alongside `test/trading.test.ts`.
2. Verify fail-closed order flow: `executionState` -> `sessionStatus` -> secret check -> distributed lock & idempotency -> `assessOrder` -> `broker.placeOrder`.
3. Verify `Number.isFinite(...) && > 0` bounds, daily loss halt persistence, and `BrokerRejected` vs `BrokerUncertain` counter rollback behavior.
4. Confirm `test/` covers both pass and blocked/uncertain scenarios, and run `npm run typecheck && npm run test`.
