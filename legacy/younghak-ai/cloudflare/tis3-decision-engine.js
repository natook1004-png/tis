import {fetchAlpacaPriceFlowSnapshot,alpacaPriceFlowHealth} from './tis3-alpaca-price-flow-provider.js';
import {scoreInflectionCandidate} from './inflection-engine.js';
import {calculateLegacyTisScore,calculateAlphaEntry,scan256Reversal,resolveUnderlying,aggregateUnderlyingExposure,TIS5_UNDERLYING_MAP} from './tis5-analysis-runtime.js';

const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
const num=(value,fallback=null)=>{if(value===null||value===undefined||value==='')return fallback;const n=Number(value);return Number.isFinite(n)?n:fallback};
const text=(value,max=4000)=>String(value??'').trim().slice(0,max);
const now=()=>new Date().toISOString();
const avg=values=>{const xs=values.filter(v=>Number.isFinite(v));return xs.length?xs.reduce((a,b)=>a+b,0)/xs.length:null};
const boundedScore=value=>{if(value===null||value===undefined||value==='')return null;const n=num(value,null);return n===null?null:clamp(n,0,100)};

export const TIS3_DECISION_RULES=Object.freeze({
  version:'0.1.0',
  stages:['PRE_REVENUE','FIRST_REVENUE','SCALE_UP','UNKNOWN'],
  stageWeights:{
    PRE_REVENUE:{inflection:40,financial:10,priceFlow:25,tis:15,entry:10},
    FIRST_REVENUE:{inflection:35,financial:15,priceFlow:25,tis:15,entry:10},
    SCALE_UP:{inflection:25,financial:25,priceFlow:25,tis:15,entry:10},
    UNKNOWN:{inflection:35,financial:15,priceFlow:25,tis:15,entry:10}
  },
  priceFlowWeights:{orderFlow:30,options:20,vwapVolume:15,breadth:10,relativeStrength:10,earningsRevision:10,shortLiquidity:5},
  thresholds:{priority:80,constructive:65,neutral:50,caution:35,decisionCoverage:0.85,priceFlowMeasuredCoverage:0.80,priceFlowPartialCoverage:0.50},
  tradeExecution:false
});

function normalizeStage(value){
  const stage=text(value,40).toUpperCase().replace(/[ -]+/g,'_');
  return TIS3_DECISION_RULES.stages.includes(stage)?stage:'UNKNOWN';
}

function compareSignal(currentValue,priorValue,kind){
  const current=num(currentValue,null),prior=num(priorValue,null);
  if(current===null||prior===null)return {measured:false,pass:null};
  if(kind==='gt')return {measured:true,pass:current>prior};
  if(kind==='lt')return {measured:true,pass:current<prior};
  if(kind==='lte')return {measured:true,pass:current<=prior};
  return {measured:false,pass:null};
}

export function scorePiotroskiFScore(input={}){
  const current=input.current||{},prior=input.prior||{};
  const signals={
    roaPositive:{measured:num(current.roa,null)!==null,pass:num(current.roa,null)!==null?num(current.roa)>0:null},
    cfoPositive:{measured:num(current.cfo,null)!==null,pass:num(current.cfo,null)!==null?num(current.cfo)>0:null},
    roaImproved:compareSignal(current.roa,prior.roa,'gt'),
    accrualQuality:{
      measured:num(current.cfo,null)!==null&&num(current.netIncome,null)!==null,
      pass:num(current.cfo,null)!==null&&num(current.netIncome,null)!==null?num(current.cfo)>num(current.netIncome):null
    },
    leverageDown:compareSignal(current.leverage,prior.leverage,'lt'),
    liquidityUp:compareSignal(current.currentRatio,prior.currentRatio,'gt'),
    noDilution:compareSignal(current.sharesOutstanding,prior.sharesOutstanding,'lte'),
    grossMarginUp:compareSignal(current.grossMargin,prior.grossMargin,'gt'),
    assetTurnoverUp:compareSignal(current.assetTurnover,prior.assetTurnover,'gt')
  };
  const rows=Object.entries(signals);
  const measured=rows.filter(([,v])=>v.measured).length;
  const points=rows.filter(([,v])=>v.measured&&v.pass).length;
  const quality=measured===9?'MEASURED':measured>=5?'PARTIAL':'UNMEASURED';
  const fScore=measured===9?points:null;
  const normalized=measured?Math.round((points/measured)*1000)/10:null;
  const priorFScore=num(input.priorFScore,null);
  const deltaFScore=fScore!==null&&priorFScore!==null?fScore-priorFScore:null;
  return {mode:'PIOTROSKI_F_SCORE',fScore,partialPoints:points,measuredSignals:measured,coverage:measured/9,normalizedScore:normalized,deltaFScore,quality,signals};
}

function scorePreRevenueFinancial(input={}){
  const cash=num(input.cashUsd,null),burn=num(input.quarterlyCashBurnUsd,null),dilution=num(input.dilutionPct12m,null);
  let runwayQuarters=null,runwayScore=null,dilutionScore=null;
  if(cash!==null&&burn!==null){
    if(burn<=0){runwayQuarters=99;runwayScore=100}
    else{
      runwayQuarters=cash/burn;
      if(runwayQuarters>=12)runwayScore=100;
      else if(runwayQuarters>=8)runwayScore=85;
      else if(runwayQuarters>=6)runwayScore=70;
      else if(runwayQuarters>=4)runwayScore=55;
      else if(runwayQuarters>=2)runwayScore=35;
      else runwayScore=10;
    }
  }
  if(dilution!==null){
    if(dilution<=0)dilutionScore=100;
    else if(dilution<=5)dilutionScore=85;
    else if(dilution<=15)dilutionScore=60;
    else if(dilution<=30)dilutionScore=35;
    else dilutionScore=10;
  }
  const measuredWeight=(runwayScore!==null?70:0)+(dilutionScore!==null?30:0);
  const score=measuredWeight?Math.round((((runwayScore??0)*70+(dilutionScore??0)*30)/measuredWeight)*10)/10:null;
  const quality=measuredWeight===100?'MEASURED':measuredWeight>=70?'PARTIAL':'UNMEASURED';
  const risks=[];
  if(runwayQuarters!==null&&runwayQuarters<2)risks.push('RUNWAY_LT_2Q');
  if(dilution!==null&&dilution>30)risks.push('DILUTION_GT_30');
  else if(dilution!==null&&dilution>15)risks.push('DILUTION_GT_15');
  return {mode:'PRE_REVENUE_GATE',score,quality,coverage:measuredWeight/100,runwayQuarters,dilutionPct12m:dilution,components:{runway:runwayScore,dilution:dilutionScore},risks};
}

export function scoreFinancialQuality(stage,input={}){
  const normalizedStage=normalizeStage(stage);
  if(normalizedStage==='PRE_REVENUE')return scorePreRevenueFinancial(input);
  const f=scorePiotroskiFScore(input);
  return {...f,score:f.normalizedScore};
}

function signedToScore(value,span=1){
  const n=num(value,null);if(n===null)return null;
  return clamp(50+(clamp(n,-span,span)/span)*50,0,100);
}

function rangeToScore(value,min,max){
  const n=num(value,null);if(n===null)return null;
  if(max<=min)return null;
  return clamp(((n-min)/(max-min))*100,0,100);
}

function ratioToScore(value){
  const n=num(value,null);if(n===null||n<=0)return null;
  return clamp(50+25*Math.log2(n),0,100);
}

export function scorePriceFlow(input={}){
  const weights=TIS3_DECISION_RULES.priceFlowWeights;
  const ofi=signedToScore(input.orderFlowImbalance,1);
  const aggressiveBuy=num(input.aggressiveBuyRatio,null);
  const aggressiveBuyScore=aggressiveBuy===null?null:clamp(aggressiveBuy*100,0,100);
  const orderFlow=avg([ofi,aggressiveBuyScore]);

  const optionsExplicit=boundedScore(input.optionsDirectionalScore);
  const callPut=ratioToScore(input.callPutPremiumRatio);
  const skew=boundedScore(input.ivSkewDirectionalScore);
  const options=avg([optionsExplicit,callPut,skew]);

  const priceVsVwap=num(input.priceVsVwapPct,null);
  let vwapVolume=priceVsVwap===null?null:rangeToScore(priceVsVwap,-3,3);
  const rv=num(input.relativeVolume,null);
  if(vwapVolume!==null&&rv!==null&&rv>1){
    const amp=1+Math.min((rv-1)*0.25,0.5);
    vwapVolume=clamp(50+(vwapVolume-50)*amp,0,100);
  }

  const breadth=boundedScore(input.marketBreadthScore);
  const relativeStrength=input.relativeStrengthScore!==undefined?boundedScore(input.relativeStrengthScore):rangeToScore(input.relativeStrengthPct,-10,10);
  const earningsRevision=input.earningsRevisionScore!==undefined?boundedScore(input.earningsRevisionScore):rangeToScore(input.earningsRevisionPct,-20,20);
  const shortLiquidity=boundedScore(input.shortLiquidityScore);

  const components={orderFlow,options,vwapVolume,breadth,relativeStrength,earningsRevision,shortLiquidity};
  let measuredWeight=0,weighted=0;
  for(const [key,weight] of Object.entries(weights)){
    const score=components[key];
    if(score!==null){measuredWeight+=weight;weighted+=score*weight}
  }
  const coverage=measuredWeight/100;
  const quality=coverage>=TIS3_DECISION_RULES.thresholds.priceFlowMeasuredCoverage?'MEASURED':coverage>=TIS3_DECISION_RULES.thresholds.priceFlowPartialCoverage?'PARTIAL':'UNMEASURED';
  const score=quality==='UNMEASURED'?null:Math.round((weighted/measuredWeight)*10)/10;
  const gamma=num(input.dealerGammaNormalized,null);
  let state='UNMEASURED';
  if(score!==null){
    const breakoutReady=score>=70&&num(input.orderFlowImbalance,null)>0.2&&priceVsVwap>0&&num(input.marketBreadthScore,null)>55&&num(input.relativeStrengthPct,null)>0;
    const distribution=priceVsVwap!==null&&priceVsVwap>0&&num(input.orderFlowImbalance,null)<-0.2;
    if(distribution)state='DISTRIBUTION';
    else if(gamma!==null&&gamma<-0.25&&score>=65)state='UP_ACCELERATION_RISK';
    else if(gamma!==null&&gamma<-0.25&&score<=35)state='DOWN_ACCELERATION_RISK';
    else if(breakoutReady)state='BREAKOUT_READY';
    else if(score>=80)state='ACCUMULATION';
    else if(score>=65)state='BUYING_PRESSURE';
    else if(score>=45)state='BALANCED';
    else if(score>=30)state='SELLING_PRESSURE';
    else state='DOWN_PRESSURE';
  }
  return {engine:'TIS3_PRICE_FLOW',version:TIS3_DECISION_RULES.version,score,quality,coverage:Math.round(coverage*1000)/1000,state,components,dealerGammaNormalized:gamma,measuredWeight};
}

function decisionClass(score,ready,priceFlow){
  if(!ready)return 'INSUFFICIENT_DATA';
  if(priceFlow?.state==='DOWN_ACCELERATION_RISK'||priceFlow?.state==='DISTRIBUTION')return 'RISK_REVIEW';
  if(score>=TIS3_DECISION_RULES.thresholds.priority)return 'DEEP_DIVE_PRIORITY';
  if(score>=TIS3_DECISION_RULES.thresholds.constructive)return 'WATCH_CONFIRMATION';
  if(score>=TIS3_DECISION_RULES.thresholds.neutral)return 'NEUTRAL';
  return 'RISK_REVIEW';
}

export function evaluateTis3Candidate(input,{referenceTime=Date.now()}={}){
  const stage=normalizeStage(input.stage);
  const inflection=scoreInflectionCandidate(input.inflectionCandidate||{}, {referenceTime});
  const financial=scoreFinancialQuality(stage,input.financials||{});
  const priceFlow=scorePriceFlow(input.priceFlow||{});
  const mapping=resolveUnderlying(input.inflectionCandidate?.ticker||input.ticker,input.securityType);
  const underlyingSymbol=String(input.underlyingSymbol||mapping.underlyingSymbol||'').trim().toUpperCase();
  const suppliedMarket=input.underlyingMarket||null;
  // Refuse to infer base-stock technical signals from leveraged wrapper bars.
  const marketMatch=Boolean(suppliedMarket&&underlyingSymbol&&String(suppliedMarket.ticker||'').toUpperCase()===underlyingSymbol);
  const autoTis=input.tisScore===undefined||input.tisScore===null?calculateLegacyTisScore(input.tisComponents||{}):null;
  const autoEntry=input.entryScore===undefined||input.entryScore===null?
    calculateAlphaEntry(marketMatch?{...suppliedMarket,underlyingSymbol}:{underlyingSymbol,bars:[]}):null;
  const reversal256=marketMatch?scan256Reversal({...suppliedMarket,underlyingSymbol,isLeveragedWrapper:false}):null;
  const tisScore=boundedScore(input.tisScore??autoTis?.score);
  const entryScore=boundedScore(input.entryScore??autoEntry?.score);
  const weights=TIS3_DECISION_RULES.stageWeights[stage]||TIS3_DECISION_RULES.stageWeights.UNKNOWN;
  const axes={inflection:inflection.score,financial:financial.score,priceFlow:priceFlow.score,tis:tisScore,entry:entryScore};
  let measuredWeight=0,weighted=0;
  for(const [key,weight] of Object.entries(weights)){
    const score=axes[key];
    if(score!==null){measuredWeight+=weight;weighted+=score*weight}
  }
  const coverage=measuredWeight/100;
  const compositeScore=measuredWeight?Math.round((weighted/measuredWeight)*10)/10:null;
  const decisionReady=coverage>=TIS3_DECISION_RULES.thresholds.decisionCoverage&&priceFlow.quality!=='UNMEASURED'&&tisScore!==null&&entryScore!==null&&financial.quality!=='UNMEASURED';
  const researchEligible=stage==='PRE_REVENUE'
    ? inflection.score>=65&&inflection.parts.evidence>=4&&financial.score!==null&&financial.score>=50&&(Boolean(input.inflectionCandidate?.strategicCustomer)||Boolean(input.inflectionCandidate?.governmentContract)||Boolean(input.inflectionCandidate?.commercializationMilestone))
    : inflection.earlyTenbaggerEligible;
  return {
    engine:'TIS3_DECISION',version:TIS3_DECISION_RULES.version,ticker:inflection.ticker,name:inflection.name,stage,
    compositeScore,decisionClass:decisionClass(compositeScore??0,decisionReady,priceFlow),decisionReady,researchEligible,
    coverage:Math.round(coverage*1000)/1000,weights,axes,inflection,financial,priceFlow,tisScore,entryScore,
    underlyingSymbol:underlyingSymbol||null,underlyingMappingQuality:mapping.mappingQuality,
    tisAutoCalculation:autoTis,alphaEntry:autoEntry,reversal256,
    missingUnderlyingBars:suppliedMarket&&!marketMatch,
    tradeExecution:false,orderInstruction:null,evaluatedAt:now()
  };
}

export function evaluateTis3Candidates(candidates,options={}){
  if(!Array.isArray(candidates)||!candidates.length)throw new Error('candidates must be a non-empty array');
  if(candidates.length>500)throw new Error('maximum 500 candidates per evaluation');
  return candidates.map(candidate=>evaluateTis3Candidate(candidate,options)).sort((a,b)=>(b.compositeScore??-1)-(a.compositeScore??-1)||a.ticker.localeCompare(b.ticker));
}

const json=(value,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store'}});
function writeAuthorized(request,env){
  const expected=env.JARVIS_INTERNAL_TOKEN;
  if(!expected)return {ok:false,status:503,error:'JARVIS_INTERNAL_TOKEN이 설정되지 않았습니다.'};
  const actual=request.headers.get('X-Jarvis-Internal-Token')||'';
  if(actual!==expected)return {ok:false,status:401,error:'내부 쓰기 인증에 실패했습니다.'};
  return {ok:true};
}
async function requestBody(request){
  const raw=await request.text();
  if(raw.length>2_000_000)throw new Error('요청이 너무 큽니다.');
  return JSON.parse(raw||'{}');
}

export async function handleTis3DecisionApi(request,env,url){
  const method=request.method,path=url.pathname;
  if(method==='GET'&&path==='/api/investment/tis5/rules')return json({engine:'TIS5_ANALYSIS',legacyTisFormula:'0.60*(0.40*comprehensiveV4+0.35*upsideV2+0.25*min(max(upsidePct,0),100))+0.15*momentum+0.15*technical+0.10*macro',
    underlyingMappingCount:Object.keys(TIS5_UNDERLYING_MAP).length,alphaEntryWeights:'PROVISIONAL',reversal256:'112MA<224MA<448MA + base + MA112 reclaim + volume + RS + positive flow',tradeExecution:false,noTrade:true});
  if(method==='POST'&&path==='/api/investment/tis5/portfolio/exposure'){
    const auth=writeAuthorized(request,env);if(!auth.ok)return json({error:auth.error},auth.status);
    const input=await requestBody(request);
    if(!Array.isArray(input.holdings)||input.holdings.length>500)return json({error:'holdings must be an array with max 500 entries'},400);
    return json(aggregateUnderlyingExposure(input.holdings,{expectedHoldings:input.expectedHoldings??114}));
  }
  if(method==='GET'&&path==='/api/investment/tis3/rules')return json({engine:'TIS3_DECISION',...TIS3_DECISION_RULES});
  if(method==='GET'&&path==='/api/investment/tis3/provider/alpaca/health')return json({engine:'TIS3_PRICE_FLOW',...alpacaPriceFlowHealth(env)});
  if(method==='POST'&&path==='/api/investment/tis3/provider/alpaca/pull'){
    const auth=writeAuthorized(request,env);if(!auth.ok)return json({error:auth.error},auth.status);
    const input=await requestBody(request);
    const snapshot=await fetchAlpacaPriceFlowSnapshot(env,input);
    const priceFlow=scorePriceFlow(snapshot.priceFlowInput);
    return json({providerSnapshot:snapshot,priceFlow,tradeExecution:false,orderInstruction:null},201);
  }
  if(method==='POST'&&(path==='/api/investment/tis3/evaluate'||path==='/api/investment/tis5/evaluate')){
    const auth=writeAuthorized(request,env);if(!auth.ok)return json({error:auth.error},auth.status);
    const input=await requestBody(request);
    const candidates=Array.isArray(input.candidates)?input.candidates:[];
    if(!candidates.length)return json({error:'candidates가 비어 있습니다.'},400);
    const capturedAt=text(input.capturedAt,100)||now();
    const referenceTime=Date.parse(capturedAt);
    if(!Number.isFinite(referenceTime))return json({error:'capturedAt이 유효한 ISO 날짜/시간이 아닙니다.'},400);
    const evaluations=evaluateTis3Candidates(candidates,{referenceTime});
    return json({engine:path.includes('tis5')?'TIS5_ANALYSIS':'TIS3_DECISION',version:TIS3_DECISION_RULES.version,capturedAt,summary:{total:evaluations.length,ready:evaluations.filter(x=>x.decisionReady).length,researchEligible:evaluations.filter(x=>x.researchEligible).length,unmeasured:evaluations.filter(x=>x.decisionClass==='INSUFFICIENT_DATA').length},evaluations},201);
  }
  return null;
}
