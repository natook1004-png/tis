import assert from 'node:assert/strict';
import {calculateLegacyTisScore,calculateAlphaEntry,scan256Reversal,resolveUnderlying,
  aggregateUnderlyingExposure,evaluateTis5Position} from '../../cloudflare/tis5-analysis-runtime.js';
import {evaluateTis3Candidate} from '../../cloudflare/tis3-decision-engine.js';

const exact=calculateLegacyTisScore({comprehensiveV4:80,upsideV2:70,upsidePct:60,momentum:50,technical:80,macro:90});
assert.equal(exact.expertScore,71.5);
assert.equal(exact.score,71.4);
assert.equal(exact.quality,'MEASURED');
const expanded=calculateLegacyTisScore({
  comprehensiveFactors:{financial:80,market:80,risk:80,technical:80,behavior:80,esg:80},
  upsideFactors:{discount:70,upwardRevision:70,analyst:70,technical:70,eps:70},
  upsidePct:60,momentum:50,technical:80,macro:90
});
assert.equal(expanded.score,exact.score,'raw factor-axis aggregation matches precomputed scores');
assert.equal(expanded.componentScores.comprehensiveV4,80);
assert.equal(expanded.componentScores.upsideV2,70);
assert.equal(calculateLegacyTisScore({...expanded.componentScores}).score,exact.score);

assert.equal(calculateLegacyTisScore({comprehensiveV4:80}).score,null);
assert.equal(calculateLegacyTisScore({comprehensiveV4:80}).quality,'PARTIAL');
assert.equal(calculateLegacyTisScore({}).quality,'UNMEASURED');
assert.throws(()=>calculateLegacyTisScore({comprehensiveV4:101}),/RANGE/);

assert.equal(resolveUnderlying('SNXX').underlyingSymbol,'SNDK');
assert.equal(resolveUnderlying('CBRG').underlyingSymbol,'CBRS');
assert.equal(resolveUnderlying('SPCH').underlyingSymbol,'SPCX');
assert.equal(resolveUnderlying('PALU').underlyingSymbol,'PANW');
assert.equal(resolveUnderlying('SOXL').mappingQuality,'INDEX_OR_SECTOR_PROXY');
assert.equal(resolveUnderlying('UNKNOWN_ETF','LEVERAGED_ETF').underlyingSymbol,null);
assert.equal(resolveUnderlying('NVDA','EQUITY').underlyingSymbol,'NVDA');

function bars(count){
  const start=Date.parse('2024-01-01T00:00:00Z');
  return Array.from({length:count},(_,i)=>{
    const close=i<100?220:i<270?160:i<count-1?100:105;
    return {date:new Date(start+i*86400_000).toISOString(),open:close-1,high:close+1,low:close-1,close,
      volume:i===count-1?2000:1000};
  });
}
const long=bars(468);
const alpha=calculateAlphaEntry({ticker:'NVDA',underlyingSymbol:'NVDA',bars:long,splitAdjusted:true,relativeStrengthPct:5,orderFlowImbalance:0.4});
assert.equal(alpha.quality,'MEASURED');
assert.ok(alpha.score>=0&&alpha.score<=100);
assert.equal(alpha.underlyingSymbol,'NVDA');
assert.equal(calculateAlphaEntry({ticker:'NVDA',bars:long,splitAdjusted:false}).quality,'UNMEASURED');
assert.equal(calculateAlphaEntry({ticker:'NVDA',bars:[]}).score,null);

const rev=scan256Reversal({ticker:'NVDA',bars:long,splitAdjusted:true,relativeStrengthPct:5,
  previousRelativeStrengthPct:2,orderFlowImbalance:0.4});
assert.equal(rev.quality,'MEASURED');
assert.equal(rev.checks.reversalStack,true);
assert.equal(rev.checks.base,true);
assert.equal(rev.checks.reclaim,true);
assert.equal(rev.signal,'REVERSAL_CONFIRMED');
assert.equal(scan256Reversal({ticker:'NVDL',bars:long,splitAdjusted:true,isLeveragedWrapper:true}).quality,'UNMEASURED');
assert.equal(scan256Reversal({ticker:'NVDA',bars:bars(200),splitAdjusted:true}).quality,'UNMEASURED');
assert.equal(scan256Reversal({ticker:'NVDA',bars:long,splitAdjusted:true}).quality,'PARTIAL');
assert.equal(scan256Reversal({ticker:'NVDA',bars:long,splitAdjusted:true}).signal,'REVERSAL_WATCH');

const holdings=[
  {ticker:'NVDA',securityType:'EQUITY',marketValueKrw:5000},
  {ticker:'NVDL',securityType:'LEVERAGED_ETF',marketValueKrw:10000,leverageFactor:2},
  ...Array.from({length:112},(_,i)=>({ticker:'EQ'+String(i).padStart(3,'0'),securityType:'EQUITY',marketValueKrw:10000}))
];
const exposure=aggregateUnderlyingExposure(holdings);
assert.equal(exposure.inputHoldings,114);
assert.equal(exposure.measuredHoldings,114);
assert.equal(exposure.grossExposureKrw,1145000);
assert.equal(exposure.totalPortfolioValueKrw,1135000);
assert.equal(exposure.quality,'PARTIAL','research mapping cannot count as issuer-verified');
assert.equal(exposure.numericCoverageComplete,true);
assert.ok(exposure.unverifiedMappingCount>=1);
assert.ok(exposure.overlapGroups.some(g=>g.underlyingSymbol==='NVDA'&&g.holdings.length===2));
const absent=aggregateUnderlyingExposure(holdings.slice(0,113));
assert.equal(absent.grossExposureKrw,null);
assert.equal(absent.quality,'PARTIAL');
const unresolved=aggregateUnderlyingExposure([{ticker:'UNMAPPED_2X',securityType:'LEVERAGED_ETF',marketValueKrw:10000}],{expectedHoldings:1});
assert.equal(unresolved.unmeasuredHoldings,1);
assert.equal(unresolved.grossExposureKrw,null);
const unknownFactor=aggregateUnderlyingExposure([{ticker:'SNXX',securityType:'LEVERAGED_ETF',marketValueKrw:10000}],{expectedHoldings:1});
assert.ok(unknownFactor.missing[0].reasons.includes('LEVERAGE_FACTOR_UNMEASURED'));

const position=evaluateTis5Position({ticker:'NVDL',securityType:'LEVERAGED_ETF'},{
  tisComponents:{comprehensiveV4:80,upsideV2:70,upsidePct:60,momentum:50,technical:80,macro:90},
  underlyingMarket:{ticker:'NVDA',bars:long,splitAdjusted:true,relativeStrengthPct:5,previousRelativeStrengthPct:2,orderFlowImbalance:0.4}
});
assert.equal(position.underlyingSymbol,'NVDA');
assert.equal(position.tis.score,71.4);
assert.equal(position.alphaEntry.quality,'MEASURED');
assert.equal(position.reversal256.signal,'REVERSAL_CONFIRMED');
assert.equal(position.portfolioFit,'UNMEASURED_REQUIRES_HOLDINGS_AND_LIMITS');
assert.equal(position.noTrade,true);

// Existing TIS3 integrated decision now calculates missing TIS/Entry when grounded inputs exist.
const integrated=evaluateTis3Candidate({
  securityType:'LEVERAGED_ETF',
  inflectionCandidate:{ticker:'NVDL',marketCapUsd:600000000,currentTheme:'AI',primarySourceCount:2,sourceUpdatedAt:'2026-10-11'},
  stage:'SCALE_UP',
  financials:{current:{roa:.1,cfo:10,netIncome:8,leverage:.2,currentRatio:2,sharesOutstanding:10,grossMargin:.4,assetTurnover:1.2},
    prior:{roa:.09,leverage:.3,currentRatio:1.8,sharesOutstanding:10,grossMargin:.35,assetTurnover:1.1}},
  priceFlow:{orderFlowImbalance:.4,aggressiveBuyRatio:.7,optionsDirectionalScore:70,priceVsVwapPct:1,relativeVolume:1.3,
    marketBreadthScore:65,relativeStrengthPct:5,earningsRevisionScore:60,shortLiquidityScore:50},
  tisComponents:{comprehensiveV4:80,upsideV2:70,upsidePct:60,momentum:50,technical:80,macro:90},
  underlyingMarket:{ticker:'NVDA',bars:long,splitAdjusted:true,relativeStrengthPct:5,previousRelativeStrengthPct:2,orderFlowImbalance:.4}
},{referenceTime:Date.parse('2026-10-11T00:00:00Z')});
assert.equal(integrated.underlyingSymbol,'NVDA');
assert.equal(integrated.tisScore,71.4);
assert.ok(integrated.entryScore!==null);
assert.equal(integrated.tisAutoCalculation.quality,'MEASURED');
assert.equal(integrated.alphaEntry.quality,'MEASURED');
assert.equal(integrated.tradeExecution,false);
const noUnderlying=evaluateTis3Candidate({
  inflectionCandidate:{ticker:'NVDL'},stage:'SCALE_UP',financials:{},priceFlow:{},tisComponents:{}
});
assert.equal(noUnderlying.decisionReady,false);
assert.equal(noUnderlying.entryScore,null);
assert.equal(noUnderlying.tisScore,null);

console.log('TIS5 AUTO_SCORE_UNDERLYING_256_114_CONTRACT_PASS');
