// TIS5 read-only deterministic helpers. No order placement or account mutation.
// References: TIS3_UNDERLYING_ALPHA_SCREEN_114_2026-10-11 and established TIS score formula.
// Alpha Entry numeric weights and 256 confirmation tolerances are PROVISIONAL, not historic canonical rules.
const N=x=>x===null||x===undefined||x===''?null:(Number.isFinite(Number(x))?Number(x):null);
const U=x=>String(x??'').trim().toUpperCase();
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const round=(n,d=2)=>Math.round(n*10**d)/10**d;
const mean=a=>a.length?a.reduce((p,v)=>p+v,0)/a.length:null;
const sum=a=>a.reduce((p,v)=>p+v,0);
const iso=x=>{const t=Date.parse(x||'');return Number.isFinite(t)?new Date(t).toISOString():null};

// Underlying mapping derived from user-provided 2026-10-11 research document.
// Exact issuer verification was independently stated there only for four corrections.
// Other mapping entries must still undergo issuer factsheet verification.
const pairs={
 SNXX:'SNDK',CBRG:'CBRS',SPCH:'SPCX',PALU:'PANW',
 MUU:'MU',INTW:'INTC',AVL:'AVGO',QCML:'QCOM',ASMG:'ASML',
 NVDL:'NVDA',MVLL:'MRVL',AMDL:'AMD',COHX:'COHR',CSCL:'CSCO',LITX:'LITE',
 NEBX:'NBIS',CWVX:'CRWV',DLLL:'DELL',WULX:'WULF',IRE:'IREN',
 OKLL:'OKLO',SMU:'SMR',QSU:'QS',NOWL:'NOW',CRMG:'CRM',PLTU:'PLTR',APPX:'APP',
 ROBN:'HOOD',RKLX:'RKLB',ONDG:'ONDS',PLU:'PL',IONX:'IONQ',CRCA:'CRCL',
 MSTX:'MSTR',TSLL:'TSLA',AAPU:'AAPL',
 SOXL:'SMH',TQQQ:'QQQ',SPXL:'SPY',URTY:'IWM',TECL:'XLK',UDOW:'DIA',
 KORU:'EWY',JNUG:'GDXJ',CURE:'XLV'
};
const exactResearchVerified=new Set(['SNXX','CBRG','SPCH','PALU']);
const proxy=new Set(['SOXL','TQQQ','SPXL','URTY','TECL','UDOW','KORU','JNUG','CURE']);
export const TIS5_UNDERLYING_MAP=Object.freeze(Object.fromEntries(Object.entries(pairs).map(([k,v])=>[k,Object.freeze({
  symbol:v,source:'TIS3_UNDERLYING_ALPHA_SCREEN_114_2026-10-11',
  confidence:proxy.has(k)?'INDEX_OR_SECTOR_PROXY':exactResearchVerified.has(k)?'ISSUER_REFERENCED_RESEARCH':'RESEARCH_MAPPING_NEEDS_ISSUER_RECHECK'
})])));

function weightedAxis(inputs,weights,label){
  if(!inputs||typeof inputs!=='object')return {score:null,quality:'UNMEASURED',missing:Object.keys(weights)};
  let weighted=0,coverage=0;const missing=[];
  for(const [name,weight] of Object.entries(weights)){
    const v=N(inputs[name]);
    if(v===null){missing.push(name);continue}
    if(v<0||v>100)throw new Error(label+'_FACTOR_RANGE:'+name);
    weighted+=v*weight;coverage+=weight;
  }
  return {score:missing.length?null:round(weighted/100,2),quality:missing.length?'PARTIAL':'MEASURED',coverage:coverage/100,missing};
}
export const TIS5_COMPREHENSIVE_WEIGHTS=Object.freeze({financial:20,market:25,risk:21,technical:13,behavior:13,esg:8});
export const TIS5_UPSIDE_WEIGHTS=Object.freeze({discount:40,upwardRevision:20,analyst:15,technical:15,eps:10});

export function calculateLegacyTisScore(input={}){
  // Original user rulebook: comprehensive=20/25/21/13/13/8 and upside=40/20/15/15/10.
  // Inputs for each axis are measured constituent scores (0-100), not raw accounting ratios.
  const subComprehensive=weightedAxis(input.comprehensiveFactors,TIS5_COMPREHENSIVE_WEIGHTS,'COMPREHENSIVE');
  const subUpside=weightedAxis(input.upsideFactors,TIS5_UPSIDE_WEIGHTS,'UPSIDE');
  const keys=['comprehensiveV4','upsideV2','upsidePct','momentum','technical','macro'];
  const fields=Object.fromEntries(keys.map(k=>[k,N(input[k])]));
  if(fields.comprehensiveV4===null)fields.comprehensiveV4=subComprehensive.score;
  if(fields.upsideV2===null)fields.upsideV2=subUpside.score;
  const missing=keys.filter(k=>fields[k]===null);
  const invalid=keys.filter(k=>fields[k]!==null&&k!=='upsidePct'&&(fields[k]<0||fields[k]>100));
  if(invalid.length)throw new Error('TIS_SCORE_RANGE:'+invalid.join(','));
  const completeness=(keys.length-missing.length)/keys.length;
  const common={formula:'TIS_V4_COMPOSITION',source:'USER_RULEBOOK',
    componentScores:fields,comprehensiveAxis:subComprehensive,upsideAxis:subUpside,tradeExecution:false};
  if(missing.length)return {...common,score:null,expertScore:null,quality:completeness===0?'UNMEASURED':'PARTIAL',coverage:round(completeness,4),missing};
  const expert=.4*fields.comprehensiveV4+.35*fields.upsideV2+.25*Math.min(fields.upsidePct,100);
  const score=.6*expert+.15*fields.momentum+.15*fields.technical+.1*fields.macro;
  return {...common,score:round(clamp(score,0,100),2),expertScore:round(expert,2),quality:'MEASURED',coverage:1,missing:[]};
}

function normalizeBars(bars){
  if(!Array.isArray(bars))return {bars:[],error:'BARS_NOT_ARRAY'};
  const out=[];
  for(const b of bars){
    const date=iso(b?.date||b?.timestamp||b?.t);
    const close=N(b?.close??b?.c),high=N(b?.high??b?.h),low=N(b?.low??b?.l);
    const volume=N(b?.volume??b?.v),open=N(b?.open??b?.o);
    if(!date||close===null||high===null||low===null||close<=0||low>high||volume===null||volume<0||
      (open!==null&&open<=0))return {bars:[],error:'BAD_BAR'};
    out.push({date,open,high,low,close,volume});
  }
  for(let i=1;i<out.length;i++)if(out[i].date<=out[i-1].date)return {bars:[],error:'BARS_NOT_STRICTLY_ASCENDING'};
  return {bars:out,error:null};
}
const sma=(bars,window,offset=0)=>bars.length>=window+offset?
  mean(bars.slice(bars.length-offset-window,bars.length-offset||undefined).map(b=>b.close)):null;
const volAvg=(bars,window,offset=0)=>bars.length>=window+offset?
  mean(bars.slice(bars.length-offset-window,bars.length-offset||undefined).map(b=>b.volume)):null;
const rangePct=bars=>bars.length?((Math.max(...bars.map(x=>x.high))-Math.min(...bars.map(x=>x.low)))/bars.at(-1).close)*100:null;
const derivedBars=(input)=>normalizeBars(input?.bars||[]);

export function calculateAlphaEntry(input={}){
  const underlying=U(input.underlyingSymbol||input.ticker),d=derivedBars(input);
  const baseline={engine:'TIS5_ALPHA_ENTRY',underlyingSymbol:underlying,score:null,quality:'UNMEASURED',status:'WAIT_NO_SIGNAL',
    ruleStatus:'PROVISIONAL_WEIGHTS_NOT_CANONICAL',dataAsOf:d.bars.at(-1)?.date||null,missing:[],
    tradeExecution:false,noTrade:true};
  if(d.error)return {...baseline,missing:[d.error]};
  const b=d.bars;if(b.length<61)return {...baseline,missing:['SPLIT_ADJUSTED_61_DAILY_BARS_REQUIRED'],barCount:b.length};
  if(input.splitAdjusted!==true)return {...baseline,missing:['SPLIT_ADJUSTED_HISTORY_UNVERIFIED'],barCount:b.length};
  if(!underlying)return {...baseline,missing:['UNDERLYING_SYMBOL_REQUIRED'],barCount:b.length};
  const last=b.at(-1),p20=sma(b,20),p50=sma(b,50),v20=volAvg(b,20,1),priorHigh20=Math.max(...b.slice(-21,-1).map(x=>x.high));
  const trend=last.close>p20&&p20>=p50?100:last.close>p50?65:20;
  const breakout=last.close>priorHigh20?100:last.close>=priorHigh20*.98?60:20;
  const r5=rangePct(b.slice(-5)),r20=rangePct(b.slice(-20)),r60=rangePct(b.slice(-60));
  const contraction=r5<r20&&r20<r60?100:r5<r20?65:20; // VCP proxy, NOT canonical VCP.
  const rv=v20&&v20>0?last.volume/v20:null;
  const volume=rv===null?null:last.close>(last.open??b.at(-2).close)&&rv>=1.5?100:rv>=1.2?70:rv>=.8?45:15;
  const rs=N(input.relativeStrengthPct);
  const relativeStrength=rs===null?null:clamp(50+rs*5,0,100);
  const flow=N(input.orderFlowImbalance);
  const flowScore=flow===null?null:clamp(50+flow*50,0,100);
  const weights={trend:25,breakout:20,contraction:15,relativeStrength:15,volume:15,flow:10};
  const parts={trend,breakout,contraction,relativeStrength,volume,flow:flowScore};
  let observed=0,weighted=0;
  for(const [key,w] of Object.entries(weights)){if(parts[key]!==null){weighted+=parts[key]*w;observed+=w}}
  const coverage=observed/100,quality=coverage===1?'MEASURED':coverage>=.8?'PARTIAL':'UNMEASURED';
  const score=quality==='UNMEASURED'?null:round(weighted/observed,2);
  const status=score===null?'WAIT_NO_SIGNAL':
    score>=80&&breakout===100?'STRONG_BUY_SETUP':score>=70?'BUY_CANDIDATE':score>=55?'WATCH_CONFIRMATION':'WAIT_NO_SIGNAL';
  return {...baseline,quality,score,status,coverage:round(coverage,4),barCount:b.length,
    metrics:{ma20:round(p20),ma50:round(p50),priorHigh20:round(priorHigh20),rv20:rv===null?null:round(rv),
      range5Pct:round(r5),range20Pct:round(r20),range60Pct:round(r60)},
    components:parts,missing:Object.entries(parts).filter(([,v])=>v===null).map(([k])=>k),dataAsOf:last.date};
}

export function scan256Reversal(input={}){
  const underlying=U(input.underlyingSymbol||input.ticker),d=derivedBars(input);
  const baseline={engine:'TIS5_256_REVERSAL',underlyingSymbol:underlying,quality:'UNMEASURED',
    signal:'INSUFFICIENT_DATA',ruleStatus:'DOCUMENTED_CONDITIONS_PROVISIONAL_THRESHOLDS',
    missing:[],tradeExecution:false,noTrade:true,barCount:d.bars.length};
  if(input.isLeveragedWrapper===true)return {...baseline,missing:['MUST_EVALUATE_1X_UNDERLYING_NOT_WRAPPER']};
  if(d.error)return {...baseline,missing:[d.error]};
  if(input.splitAdjusted!==true)return {...baseline,missing:['SPLIT_ADJUSTED_HISTORY_UNVERIFIED']};
  const b=d.bars;
  if(b.length<468)return {...baseline,missing:['468_SPLIT_ADJUSTED_BARS_REQUIRED_FOR_448MA_AND_SLOPE']};
  const ma112=sma(b,112),ma224=sma(b,224),ma448=sma(b,448),ma112prior=sma(b,112,20);
  const prev112=sma(b,112,1),last=b.at(-1),prev=b.at(-2);
  const ofi=N(input.orderFlowImbalance),rsNow=N(input.relativeStrengthPct),rsPrior=N(input.previousRelativeStrengthPct);
  const v20=volAvg(b,20,1);
  const reversalStack=ma112<ma224&&ma224<ma448;
  const baseRange=rangePct(b.slice(-20));
  const base=baseRange<=25; // 25% is a provisional guardrail, not a documented canonical threshold.
  const flatOrRising112=ma112>=ma112prior*.99;
  const reclaim=prev.close<=prev112&&last.close>=ma112;
  const volume=v20===null||v20===0?null:last.volume>=v20*1.2;
  const improvingRs=rsNow===null||rsPrior===null?null:rsNow>rsPrior;
  const positiveFlow=ofi===null?null:ofi>0;
  const checks={reversalStack,base,flatOrRising112,reclaim,volume,improvingRs,positiveFlow};
  const missing=Object.entries(checks).filter(([,v])=>v===null).map(([k])=>k);
  const valid=missing.length===0;
  const confirmed=valid&&Object.values(checks).every(Boolean);
  const candidate=reversalStack&&base&&flatOrRising112;
  return {...baseline,quality:valid?'MEASURED':'PARTIAL',signal:confirmed?'REVERSAL_CONFIRMED':candidate?'REVERSAL_WATCH':'NO_256_REVERSAL',
    missing,checks,metrics:{ma112:round(ma112),ma224:round(ma224),ma448:round(ma448),ma112Prior20:round(ma112prior),base20RangePct:round(baseRange)},
    dataAsOf:last.date};
}

export function resolveUnderlying(ticker,securityType=''){
  const symbol=U(ticker),kind=U(securityType);
  if(!symbol)return {ticker:symbol,underlyingSymbol:null,mappingQuality:'UNMEASURED',mappingSource:null};
  const mapping=TIS5_UNDERLYING_MAP[symbol];
  if(mapping)return {ticker:symbol,underlyingSymbol:mapping.symbol,mappingQuality:mapping.confidence,mappingSource:mapping.source};
  if(['EQUITY','COMMON_STOCK','STOCK','INDEX_1X'].includes(kind))return {
    ticker:symbol,underlyingSymbol:symbol,mappingQuality:'EXACT_DIRECT_1X',mappingSource:'DECLARED_SECURITY_TYPE'};
  return {ticker:symbol,underlyingSymbol:null,mappingQuality:'UNMEASURED',mappingSource:null};
}

// 114-holding portfolio aggregator: does not infer leverage factor or amount from ticker names.
export function aggregateUnderlyingExposure(holdings=[],options={}){
  if(!Array.isArray(holdings))throw new Error('holdings must be an array');
  const expected=N(options.expectedHoldings)??114;
  const mapped=[],missing=[],groups=new Map(),seen=new Set();
  let knownNet=0,knownGross=0,knownBase=0;
  for(let i=0;i<holdings.length;i++){
    const h=holdings[i]||{},ticker=U(h.ticker),acct=String(h.account||'default'),key=acct+'|'+ticker+'|'+String(h.lotId??i);
    if(!ticker||seen.has(key))throw new Error('DUPLICATE_OR_MISSING_POSITION_ID');
    seen.add(key);
    const m=resolveUnderlying(ticker,h.securityType);
    const explicitSymbol=U(h.underlyingSymbol);
    const underlying=explicitSymbol||m.underlyingSymbol;
    const mappingQuality=explicitSymbol?'CALLER_PROVIDED_NOT_ISSUER_VERIFIED':m.mappingQuality;
    const amount=N(h.marketValueKrw),factor=N(h.leverageFactor);
    const inferredFactor=['EQUITY','COMMON_STOCK','STOCK','INDEX_1X'].includes(U(h.securityType))?1:null;
    const leverage=factor??inferredFactor;
    const reasons=[];
    if(!underlying)reasons.push('UNDERLYING_UNMAPPED');
    if(amount===null||amount<0)reasons.push('MARKET_VALUE_KRW_MISSING');
    if(leverage===null||!Number.isFinite(leverage)||leverage===0)reasons.push('LEVERAGE_FACTOR_UNMEASURED');
    const baseValid=amount!==null&&amount>=0;
    if(baseValid)knownBase+=amount;
    if(reasons.length){
      missing.push({ticker,account:acct,reasons});
      mapped.push({ticker,underlyingSymbol:underlying||null,marketValueKrw:baseValid?amount:null,leverageFactor:leverage,
        economicExposureKrw:null,mappingQuality,quality:'UNMEASURED',reasons});
      continue;
    }
    const exposure=amount*leverage;
    knownNet+=exposure;knownGross+=Math.abs(exposure);
    const group=groups.get(underlying)||{underlyingSymbol:underlying,netExposureKrw:0,grossExposureKrw:0,holdings:[],wrappers:0};
    group.netExposureKrw+=exposure;group.grossExposureKrw+=Math.abs(exposure);
    group.holdings.push(ticker);
    if(underlying!==ticker)group.wrappers++;
    groups.set(underlying,group);
    mapped.push({ticker,underlyingSymbol:underlying,marketValueKrw:amount,leverageFactor:leverage,
      economicExposureKrw:round(exposure),mappingQuality,quality:'MEASURED',reasons:[]});
  }
  const collisions=[...groups.values()].filter(g=>g.holdings.length>1)
    .map(g=>({...g,netExposureKrw:round(g.netExposureKrw),grossExposureKrw:round(g.grossExposureKrw)}))
    .sort((a,b)=>b.grossExposureKrw-a.grossExposureKrw);
  const totalsKnown=missing.length===0&&holdings.length===expected;
  const unverifiedMappings=mapped.filter(x=>['RESEARCH_MAPPING_NEEDS_ISSUER_RECHECK','INDEX_OR_SECTOR_PROXY','CALLER_PROVIDED_NOT_ISSUER_VERIFIED'].includes(x.mappingQuality));
  const fullIssuerVerified=unverifiedMappings.length===0;
  return {engine:'TIS5_UNDERLYING_EXPOSURE',expectedHoldings:expected,inputHoldings:holdings.length,
    measuredHoldings:mapped.filter(x=>x.quality==='MEASURED').length,unmeasuredHoldings:missing.length,
    quality:totalsKnown&&fullIssuerVerified?'MEASURED':holdings.length?'PARTIAL':'UNMEASURED',
    numericCoverageComplete:totalsKnown,issuerMappingVerified:fullIssuerVerified,unverifiedMappingCount:unverifiedMappings.length,
    totalPortfolioValueKrw:missing.some(x=>x.reasons.includes('MARKET_VALUE_KRW_MISSING'))?null:round(knownBase),
    grossExposureKrw:totalsKnown?round(knownGross):null,netExposureKrw:totalsKnown?round(knownNet):null,
    measuredSubsetGrossExposureKrw:round(knownGross),measuredSubsetNetExposureKrw:round(knownNet),
    portfolioLeverageMultiple:totalsKnown&&knownBase>0?round(knownGross/knownBase,4):null,
    underlyingGroups:[...groups.values()].map(g=>({...g,grossExposureKrw:round(g.grossExposureKrw),netExposureKrw:round(g.netExposureKrw)}))
      .sort((a,b)=>b.grossExposureKrw-a.grossExposureKrw),
    overlapGroups:collisions,positions:mapped,missing,tradeExecution:false,noTrade:true};
}

export function evaluateTis5Position(position={},inputs={}){
  const mapping=resolveUnderlying(position.ticker,position.securityType);
  const underlyingSymbol=U(position.underlyingSymbol||mapping.underlyingSymbol);
  const score=calculateLegacyTisScore(inputs.tisComponents||{});
  const market=inputs.underlyingMarket||{};
  const alpha=calculateAlphaEntry({...market,underlyingSymbol,
    relativeStrengthPct:market.relativeStrengthPct,orderFlowImbalance:market.orderFlowImbalance});
  const reversal=scan256Reversal({...market,underlyingSymbol,isLeveragedWrapper:false});
  const status=alpha.status==='STRONG_BUY_SETUP'?'STRONG_BUY_SETUP':alpha.status==='BUY_CANDIDATE'?'BUY_CANDIDATE':
    reversal.signal==='REVERSAL_WATCH'||reversal.signal==='REVERSAL_CONFIRMED'?'REVERSAL_WATCH':alpha.status==='WATCH_CONFIRMATION'?'WATCH_CONFIRMATION':'WAIT_NO_SIGNAL';
  return {ticker:U(position.ticker),underlyingSymbol:underlyingSymbol||null,mappingQuality:mapping.mappingQuality,
    tis:score,alphaEntry:alpha,reversal256:reversal,entryScore:alpha.score,
    status,portfolioFit:'UNMEASURED_REQUIRES_HOLDINGS_AND_LIMITS',tradeExecution:false,noTrade:true};
}
