---
name: mexc-trading-gate-auditor
description: Audit MEXC spot and futures trading gates, leverage and margin limits, liquidation buffers, HMAC-SHA256 signing, newClientOrderId idempotency, 24/7 maintenance checks, and Vitest coverage. Use when reviewing, building, or testing MEXC trading code or crypto risk gates.
---
# mexc-trading-gate-auditor

Audit MEXC spot and futures order-execution gates, leverage/margin controls, API signing, and Vitest test coverage so live crypto orders fail closed.

## Steps

1. Verify strict pre-trade gate order: mode/halt -> 24/7 session + exchange maintenance/stale-ticker check -> secret check -> idempotency (`newClientOrderId`) -> crypto risk gate.
2. Verify finite positive checks, max leverage cap, isolated margin enforcement, minimum liquidation distance, and `stepSize`/`tickSize` alignment.
3. Verify HMAC-SHA256 signing, bounded `recvWindow`, `AbortController` timeouts, and `paper` mode isolation from live endpoints.
4. Confirm `vitest` covers pass, rejected (4xx), and uncertain (timeout/5xx) paths, then run `npm run typecheck && npm run test`.
