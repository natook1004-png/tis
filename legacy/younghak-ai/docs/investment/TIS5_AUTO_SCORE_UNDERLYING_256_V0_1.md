# TIS5 Auto Score / 114 Holdings / Alpha Entry / 256 Reversal — v0.1

Status: SOURCE_READY until required CI and provider runtime readback pass. NO REAL TRADES.

## Source boundaries
- 2026-10-11 user research: Google Doc \`TIS3_UNDERLYING_ALPHA_SCREEN_114_2026-10-11\`, ID \`1LykjDQO6gv6swohCxbNXJGXtfKVMyGel362YRTKbRh0\`.
- 2026-10-09 TIS3 update: \`TIS3_UPDATE_2026-10-09\`, ID \`1Sidla2zhJ9o-0wYPIDrBsHgdRDPir5DywUd42mo6ag8\`.
- Existing merged engine: PR #261, merge commit \`c1ca13750bd879a5293a15553ae4ac84eaac1695\`.
- **Historical 114 positions are only known at sector-level aggregates in the accessible report. No complete ticker/quantity/market value/verified leverage-factor ledger was provided to this implementation.** Do not equate 114 synthetic fixtures with 114 real holdings being measured.

## Computations
### TIS score
User's previously specified TIS aggregation:
\`expertScore = 0.40*comprehensiveV4 + 0.35*upsideV2 + 0.25*min(upsidePct, 100)\`
\`tisScore = 0.60*expertScore + 0.15*momentum + 0.15*technical + 0.10*macro\`.

Either supply `comprehensiveV4` and `upsideV2` directly, **or** provide all underlying axis scores:
- `comprehensiveFactors`: financial(20), market(25), risk(21), technical(13), behavior(13), esg(8).
- `upsideFactors`: discount(40), upwardRevision(20), analyst(15), technical(15), eps(10).
Each axis input is a **scored constituent from 0-100**; raw financial ratios and supporting 100-point rubrics for each constituent are not available in the retrieved original rulebook. Missing constituents yield null and PARTIAL/UNMEASURED, not 0.

### Alpha Entry
For leveraged products, evaluate their **underlying** (not 2X/3X wrapper) using split-adjusted daily history. Current v0.1 PROVISIONAL weights: trend 25, 20-day breakout 20, compression proxy 15, relative strength 15, relative volume 15, order flow 10. Bar history must include 61+ daily observations and \`splitAdjusted:true\`. Optional RS/OFI coverage gaps cause PARTIAL or UNMEASURED. Output \`ruleStatus: PROVISIONAL_WEIGHTS_NOT_CANONICAL\`. It is NOT an endorsed investment signal or final, proven strategy.

### 256 reversal
From the 2026-10-11 report:
- 112MA < 224MA < 448MA
- stabilization/base
- flat/rising 112MA
- price reclaim 112MA
- volume confirmation
- improving relative strength
- positive order flow imbalance.
Requires 468+ *split-adjusted 1X underlying* daily bars for 448MA and 20-bar slope lookback. If evidence for RS/OFI is missing, only REVERSAL_WATCH or NO_256_REVERSAL can be emitted (never CONFIRMED). v0.1 confirmation tolerances (base <=25% over 20 sessions, 112MA slope >=99% of 20-session prior, RVOL >=1.2) are **provisional** and must be confirmed by original rule owner before being treated as canonical TIS rules.

### Portfolio
\`aggregateUnderlyingExposure(holdings,{expectedHoldings:114})\`:
- Map ticker to underlying using TIS3 research map; only four map corrections were stated issuer-checked; index/sector mappings remain PROXY.
- For each position require \`marketValueKrw\` and \`leverageFactor\`, unless direct common stock with \`securityType: EQUITY\` (factor 1). No fake default leverage factor for unknown leveraged ETF.
- Compute net and gross notional proxy by underlying, flag duplicate base exposure.
- **Economic gross leverage is not an estimate of tracking error, path dependency or time-decay; no derivatives Greeks are inferred.**
- If count != expected or any factor/value/underlying is unknown, total portfolio gross/net remain null; measured subset totals provided separately. Explicit \`PARTIAL\` / \`UNMEASURED\`.

## API (via existing Jarvis investment team gateway)
\`GET /api/investment/tis5/rules\`
\`POST /api/investment/tis5/evaluate\`
\`POST /api/investment/tis5/portfolio/exposure\`
All POST handlers require \`X-Jarvis-Internal-Token\` and existing investment team access gate. There is no order endpoint.

**Scoring input example** (redacted illustrative values):
~~~json
{
  "capturedAt": "2026-10-09T20:00:00Z",
  "candidates": [{
    "stage": "SCALE_UP", "securityType": "LEVERAGED_ETF",
    "inflectionCandidate": {"ticker": "NVDL"},
    "financials": {},
    "priceFlow": {},
    "tisComponents": {
      "comprehensiveV4": 80, "upsideV2": 70, "upsidePct": 60,
      "momentum": 50, "technical": 80, "macro": 90
    },
    "underlyingMarket": {
      "ticker": "NVDA", "splitAdjusted": true,
      "bars": [{"date":"2026-10-09T00:00:00Z","open":100,"high":101,"low":99,"close":100,"volume":1000}],
      "relativeStrengthPct": 5, "previousRelativeStrengthPct": 2,
      "orderFlowImbalance": 0.2
    }
  }]
}
~~~
This one-bar example deliberately results in \`entryScore: null\` and \`reversal256: UNMEASURED\`; production-grade signals need a real, adjusted same-cutoff daily series. \`entryScore\` and \`tisScore\` explicit override continue to be accepted for backward-compatible research scenarios.

**Portfolio input example:**
~~~json
{"expectedHoldings":114,"holdings":[{"ticker":"NVDA","securityType":"EQUITY","marketValueKrw":5000},{"ticker":"NVDL","securityType":"LEVERAGED_ETF","marketValueKrw":10000,"leverageFactor":2}]}
~~~
This is 2 positions, not 114; output status is PARTIAL. Real 114-level coverage must be demonstrated with an actual reconciled master and issuer-confirmed wrapper leverage.

## Safeguards and remaining gates
- Do not use 2X/3X wrapper bars as 256 reversal input.
- Do not state issuer-verified for inferred or proxy mappings.
- Missing data remains null/UNMEASURED, never zero.
- Last session date, split adjustment, RS/OFI provider timestamps, and ETF factor need independent reconciliation.
- NO data provider authentication stored in repo; no account order endpoint; \`tradeExecution:false\`.
- CI validation != Cloudflare deployment; after approved deploy require live health + identical revision + sample analysis readback.
- Deployment and 114 live coverage remain RESULT_PENDING, not DONE.
