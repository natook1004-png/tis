import assert from 'node:assert/strict';
import {scorePiotroskiFScore,scoreFinancialQuality,scorePriceFlow,evaluateTis3Candidate} from '../../cloudflare/tis3-decision-engine.js';

const ref=Date.parse('2026-10-09T00:00:00Z');

const f=scorePiotroskiFScore({
  current:{roa:0.08,cfo:120,netIncome:90,leverage:0.25,currentRatio:2.0,sharesOutstanding:100,grossMargin:0.45,assetTurnover:1.2},
  prior:{roa:0.04,leverage:0.35,currentRatio:1.5,sharesOutstanding:100,grossMargin:0.38,assetTurnover:1.0},
  priorFScore:6
});
assert.equal(f.fScore,9);
assert.equal(f.deltaFScore,3);
assert.equal(f.quality,'MEASURED');

const pre=scoreFinancialQuality('PRE_REVENUE',{cashUsd:120_000_000,quarterlyCashBurnUsd:10_000_000,dilutionPct12m:3});
assert.equal(pre.quality,'MEASURED');
assert.ok(pre.score>=90);

const flow=scorePriceFlow({
  orderFlowImbalance:0.65,aggressiveBuyRatio:0.72,optionsDirectionalScore:78,callPutPremiumRatio:1.8,
  priceVsVwapPct:1.7,relativeVolume:2.1,marketBreadthScore:68,relativeStrengthPct:5,
  earningsRevisionScore:74,shortLiquidityScore:62,dealerGammaNormalized:0.1
});
assert.equal(flow.quality,'MEASURED');
assert.ok(flow.score>=65);
assert.ok(['BREAKOUT_READY','ACCUMULATION','BUYING_PRESSURE'].includes(flow.state));

const down=scorePriceFlow({
  orderFlowImbalance:-0.85,aggressiveBuyRatio:0.18,optionsDirectionalScore:20,
  priceVsVwapPct:-2.5,relativeVolume:2.4,marketBreadthScore:22,relativeStrengthPct:-7,
  earningsRevisionScore:30,shortLiquidityScore:30,dealerGammaNormalized:-0.6
});
assert.equal(down.quality,'MEASURED');
assert.ok(down.score<=35);
assert.equal(down.state,'DOWN_ACCELERATION_RISK');

const missing=scorePriceFlow({orderFlowImbalance:0.4});
assert.equal(missing.quality,'UNMEASURED');
assert.equal(missing.score,null);

const combined=evaluateTis3Candidate({
  stage:'SCALE_UP',
  inflectionCandidate:{
    ticker:'FLOW',name:'Flow Test',marketCapUsd:800_000_000,currentTheme:'AI infrastructure',
    pivotAnnouncedAt:'2026-05-01',newSegmentRevenueUsd:10_000_000,revenueGrowthPct:60,newSegmentRevenueGrowthPct:100,
    firstCommercialOrder:true,repeatOrder:true,strategicCustomer:true,commercializationMilestone:true,
    cashUsd:200_000_000,quarterlyCashBurnUsd:5_000_000,grossMarginPct:45,dilutionPct12m:3,
    primarySourceCount:2,sourceCount:3,sourceUpdatedAt:'2026-10-08'
  },
  financials:{
    current:{roa:0.08,cfo:120,netIncome:90,leverage:0.25,currentRatio:2.0,sharesOutstanding:100,grossMargin:0.45,assetTurnover:1.2},
    prior:{roa:0.04,leverage:0.35,currentRatio:1.5,sharesOutstanding:100,grossMargin:0.38,assetTurnover:1.0}
  },
  priceFlow:{
    orderFlowImbalance:0.65,aggressiveBuyRatio:0.72,optionsDirectionalScore:78,priceVsVwapPct:1.7,relativeVolume:2.1,
    marketBreadthScore:68,relativeStrengthPct:5,earningsRevisionScore:74,shortLiquidityScore:62
  },
  tisScore:84,entryScore:72
},{referenceTime:ref});
assert.equal(combined.tradeExecution,false);
assert.equal(combined.orderInstruction,null);
assert.equal(combined.decisionReady,true);
assert.ok(combined.compositeScore>=75);
assert.equal(combined.researchEligible,true);

const preRevenue=evaluateTis3Candidate({
  stage:'PRE_REVENUE',
  inflectionCandidate:{
    ticker:'PRE',name:'Pre Revenue Test',marketCapUsd:700_000_000,currentTheme:'nuclear smr',
    pivotAnnouncedAt:'2026-04-01',tickerChangedAt:'2026-05-01',classificationLag:true,
    firstCommercialOrder:true,strategicCustomer:true,governmentContract:true,commercializationMilestone:true,capacityExpansion:true,
    cashUsd:300_000_000,quarterlyCashBurnUsd:20_000_000,dilutionPct12m:4,
    primarySourceCount:2,sourceCount:3,sourceUpdatedAt:'2026-10-08'
  },
  financials:{cashUsd:300_000_000,quarterlyCashBurnUsd:20_000_000,dilutionPct12m:4},
  priceFlow:{
    orderFlowImbalance:0.3,aggressiveBuyRatio:0.6,optionsDirectionalScore:65,priceVsVwapPct:0.5,relativeVolume:1.2,
    marketBreadthScore:60,relativeStrengthPct:2,earningsRevisionScore:60,shortLiquidityScore:55
  },
  tisScore:70,entryScore:60
},{referenceTime:ref});
assert.equal(preRevenue.financial.mode,'PRE_REVENUE_GATE');
assert.equal(preRevenue.researchEligible,true);

const noFlow=evaluateTis3Candidate({
  stage:'SCALE_UP',
  inflectionCandidate:{
    ticker:'NOFL',marketCapUsd:800_000_000,currentTheme:'space satellite',pivotAnnouncedAt:'2026-05-01',
    newSegmentRevenueUsd:5_000_000,firstCommercialOrder:true,strategicCustomer:true,
    primarySourceCount:2,sourceCount:2,sourceUpdatedAt:'2026-10-08'
  },
  financials:{
    current:{roa:0.05,cfo:10,netIncome:5,leverage:0.2,currentRatio:2,sharesOutstanding:100,grossMargin:0.4,assetTurnover:1.1},
    prior:{roa:0.04,leverage:0.3,currentRatio:1.8,sharesOutstanding:100,grossMargin:0.35,assetTurnover:1.0}
  },
  priceFlow:{orderFlowImbalance:0.1},
  tisScore:75,entryScore:65
},{referenceTime:ref});
assert.equal(noFlow.priceFlow.quality,'UNMEASURED');
assert.equal(noFlow.decisionReady,false);
assert.equal(noFlow.decisionClass,'INSUFFICIENT_DATA');

console.log(JSON.stringify({
  ok:true,fScore:f.fScore,deltaFScore:f.deltaFScore,priceFlow:flow.score,downFlow:down.score,
  combined:combined.compositeScore,combinedClass:combined.decisionClass,preRevenue:preRevenue.compositeScore
},null,2));
