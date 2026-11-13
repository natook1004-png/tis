import assert from 'node:assert/strict';
import {scoreInflectionCandidate,scanInflectionCandidates} from '../../cloudflare/inflection-engine.js';

const ref=Date.parse('2026-10-06T00:00:00Z');

const qtex=scoreInflectionCandidate({
  ticker:'QTEX',name:'QTREX Quantum',marketCapUsd:55_000_000,
  legacySector:'Surgical & Medical Instruments',currentTheme:'quantum interconnect photonics',
  pivotAnnouncedAt:'2026-04-01',tickerChangedAt:'2026-05-20',nameChangedAt:'2026-05-20',classificationLag:true,
  newSegmentRevenueUsd:1_550_000,newSegmentRevenueGrowthPct:120,revenueGrowthPct:65,grossMarginPct:61,
  firstCommercialOrder:true,strategicCustomer:true,commercializationMilestone:true,
  cashUsd:10_700_000,quarterlyCashBurnUsd:3_450_000,dilutionPct12m:25,
  primarySourceCount:2,sourceCount:3,sourceUpdatedAt:'2026-09-24',sourceRefs:['SEC-6K','SEC-offering']
},{referenceTime:ref});

assert.ok(qtex.score>=75,`QTEX-like pivot should reach inflection tier, got ${qtex.score}`);
assert.equal(qtex.earlyTenbaggerEligible,true);
assert.ok(qtex.reasons.includes('LEGACY_CLASSIFICATION_LAG'));
assert.ok(qtex.risks.includes('DILUTION_GT_15'));

const legacy=scoreInflectionCandidate({
  ticker:'MEGA',marketCapUsd:200_000_000_000,sector:'Consumer Staples',revenueGrowthPct:3,
  grossMarginPct:35,primarySourceCount:2,sourceCount:2,sourceUpdatedAt:'2026-10-01'
},{referenceTime:ref});
assert.ok(legacy.score<65,`mature non-pivot large cap should not be an inflection signal, got ${legacy.score}`);
assert.equal(legacy.earlyTenbaggerEligible,false);

const noPrimary=scoreInflectionCandidate({
  ticker:'RUMR',marketCapUsd:80_000_000,currentTheme:'quantum',pivotAnnouncedAt:'2026-09-01',
  classificationLag:true,newSegmentRevenueUsd:1_000_000,revenueGrowthPct:150,newSegmentRevenueGrowthPct:200,
  firstCommercialOrder:true,strategicCustomer:true,commercializationMilestone:true,
  cashUsd:20_000_000,quarterlyCashBurnUsd:1_000_000,sourceCount:3,primarySourceCount:0,sourceUpdatedAt:'2026-10-05'
},{referenceTime:ref});
assert.equal(noPrimary.earlyTenbaggerEligible,false,'no-primary-source candidates must not become eligible');
assert.ok(noPrimary.risks.includes('PRIMARY_SOURCE_EVIDENCE_WEAK'));

const diluted=scoreInflectionCandidate({
  ticker:'DILU',marketCapUsd:90_000_000,currentTheme:'AI infrastructure',pivotAnnouncedAt:'2026-08-01',
  classificationLag:true,newSegmentRevenueUsd:2_000_000,revenueGrowthPct:120,newSegmentRevenueGrowthPct:150,
  firstCommercialOrder:true,strategicCustomer:true,cashUsd:2_000_000,quarterlyCashBurnUsd:1_500_000,
  dilutionPct12m:45,primarySourceCount:2,sourceCount:2,sourceUpdatedAt:'2026-10-05'
},{referenceTime:ref});
assert.ok(diluted.penalties.some(x=>x.code==='DILUTION_GT_30'));
assert.ok(diluted.penalties.some(x=>x.code==='SHORT_RUNWAY'));

const ranked=scanInflectionCandidates([
  {ticker:'OLD',marketCapUsd:50_000_000_000,primarySourceCount:2,sourceUpdatedAt:'2026-10-01'},
  {ticker:'NEW',marketCapUsd:120_000_000,currentTheme:'space satellite',pivotAnnouncedAt:'2026-09-01',
   classificationLag:true,newSegmentRevenueUsd:3_000_000,revenueGrowthPct:80,newSegmentRevenueGrowthPct:120,
   firstCommercialOrder:true,strategicCustomer:true,cashUsd:30_000_000,quarterlyCashBurnUsd:2_000_000,
   primarySourceCount:2,sourceCount:3,sourceUpdatedAt:'2026-10-05'}
],{referenceTime:ref});
assert.equal(ranked[0].ticker,'NEW');

console.log(JSON.stringify({
  ok:true,qtexScore:qtex.score,qtexTier:qtex.tier,
  noPrimaryScore:noPrimary.score,dilutedScore:diluted.score,
  ranked:ranked.map(x=>[x.ticker,x.score])
},null,2));
