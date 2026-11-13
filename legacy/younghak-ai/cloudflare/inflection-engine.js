const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
const num=(value,fallback=null)=>{if(value===null||value===undefined||value==='')return fallback;const n=Number(value);return Number.isFinite(n)?n:fallback};
const bool=value=>value===true||value===1||value==='1'||value==='true';
const text=(value,max=4000)=>String(value??'').trim().slice(0,max);
const now=()=>new Date().toISOString();

export const INFLECTION_RULES=Object.freeze({
  version:'0.1.0',
  thresholds:{breakoutA:85,inflectionB:75,watchC:65,eligible:75,maxAsymmetryMarketCapUsd:3_000_000_000},
  freshnessDays:{warn:30,block:90},
  highGrowthThemes:[
    'quantum','양자','ai infrastructure','ai 인프라','artificial intelligence','인공지능','photonics','포토닉스','optical','광통신',
    'nuclear','원전','smr','space','우주','satellite','위성','robotics','로봇','autonomous','자율주행','gene editing','유전자편집',
    'power semiconductor','전력반도체','silicon carbide','sic','gan','cybersecurity','사이버보안'
  ]
});

function daysSince(value,referenceMs=Date.now()){
  const ms=Date.parse(value||'');
  if(!Number.isFinite(ms))return null;
  return (referenceMs-ms)/86_400_000;
}

function recent(value,days=365,referenceMs=Date.now()){
  const age=daysSince(value,referenceMs);
  return age!==null&&age>=0&&age<=days;
}

function themeScore(candidate){
  const explicit=num(candidate.structuralThemeScore,null);
  if(explicit!==null)return clamp(explicit,0,10);
  const haystack=[candidate.currentTheme,candidate.theme,candidate.description,...(Array.isArray(candidate.themeTags)?candidate.themeTags:[])].join(' ').toLowerCase();
  return INFLECTION_RULES.highGrowthThemes.some(term=>haystack.includes(term.toLowerCase()))?10:4;
}

function asymmetryScore(marketCapUsd){
  if(marketCapUsd===null)return 0;
  if(marketCapUsd<=100_000_000)return 15;
  if(marketCapUsd<=300_000_000)return 13;
  if(marketCapUsd<=1_000_000_000)return 11;
  if(marketCapUsd<=3_000_000_000)return 8;
  if(marketCapUsd<=10_000_000_000)return 5;
  if(marketCapUsd<=30_000_000_000)return 3;
  return 1;
}

function growthScore(candidate){
  const revenueGrowth=num(candidate.revenueGrowthPct,null);
  const segmentGrowth=num(candidate.newSegmentRevenueGrowthPct,null);
  let score=0;
  if(revenueGrowth!==null){
    if(revenueGrowth>=100)score+=8;else if(revenueGrowth>=50)score+=6;else if(revenueGrowth>=20)score+=4;else if(revenueGrowth>0)score+=2;
  }
  if(segmentGrowth!==null){
    if(segmentGrowth>=100)score+=7;else if(segmentGrowth>=50)score+=5;else if(segmentGrowth>0)score+=3;
  }
  return clamp(score,0,15);
}

function financialScore(candidate){
  const cash=num(candidate.cashUsd,null),burn=num(candidate.quarterlyCashBurnUsd,null),grossMargin=num(candidate.grossMarginPct,null);
  let score=0,runwayQuarters=null;
  if(cash!==null&&burn!==null){
    if(burn<=0){score=8;runwayQuarters=99}
    else{
      runwayQuarters=cash/burn;
      if(runwayQuarters>=8)score=8;else if(runwayQuarters>=6)score=7;else if(runwayQuarters>=4)score=5;else if(runwayQuarters>=2)score=3;else score=0;
    }
  }else if(cash!==null)score=3;
  if(grossMargin!==null){
    if(grossMargin>=50)score+=2;else if(grossMargin>=30)score+=1;
  }
  return {score:clamp(score,0,10),runwayQuarters};
}

function evidenceScore(candidate){
  const primary=Math.max(0,num(candidate.primarySourceCount,0));
  const total=Math.max(primary,num(candidate.sourceCount,0));
  if(primary>=2)return 5;
  if(primary===1)return 4;
  if(total>=2)return 2;
  if(total===1)return 1;
  return 0;
}

function classification(candidate,score){
  if(score>=INFLECTION_RULES.thresholds.breakoutA)return 'BREAKOUT_A';
  if(score>=INFLECTION_RULES.thresholds.inflectionB)return 'INFLECTION_B';
  if(score>=INFLECTION_RULES.thresholds.watchC)return 'WATCH_C';
  return 'MONITOR';
}

export function scoreInflectionCandidate(input,{referenceTime=Date.now()}={}){
  const c=input||{};
  const ticker=text(c.ticker,30).toUpperCase();
  if(!ticker)throw new Error('ticker is required');
  const marketCapUsd=num(c.marketCapUsd,null);
  const parts={identity:0,commercial:0,growth:0,asymmetry:0,catalyst:0,theme:0,financial:0,evidence:0};
  const reasons=[],risks=[];

  const pivotRecent=recent(c.pivotAnnouncedAt,365,referenceTime);
  const tickerChangeRecent=recent(c.tickerChangedAt,365,referenceTime);
  const nameChangeRecent=recent(c.nameChangedAt,365,referenceTime);
  const classificationLag=bool(c.classificationLag);
  if(pivotRecent){parts.identity+=8;reasons.push('RECENT_BUSINESS_PIVOT')}
  if(tickerChangeRecent||nameChangeRecent){parts.identity+=4;reasons.push('RECENT_IDENTITY_CHANGE')}
  if(classificationLag){parts.identity+=3;reasons.push('LEGACY_CLASSIFICATION_LAG')}
  parts.identity=clamp(parts.identity,0,15);

  const newSegmentRevenue=num(c.newSegmentRevenueUsd,null);
  if(newSegmentRevenue!==null&&newSegmentRevenue>0){parts.commercial+=8;reasons.push('NEW_SEGMENT_REVENUE_OBSERVED')}
  if(bool(c.firstCommercialOrder)){parts.commercial+=5;reasons.push('FIRST_COMMERCIAL_ORDER')}
  if(bool(c.strategicCustomer)||bool(c.governmentContract)){parts.commercial+=4;reasons.push(bool(c.governmentContract)?'GOVERNMENT_CONTRACT':'STRATEGIC_CUSTOMER')}
  if(bool(c.repeatOrder)){parts.commercial+=3;reasons.push('REPEAT_ORDER')}
  parts.commercial=clamp(parts.commercial,0,20);

  parts.growth=growthScore(c);
  if(parts.growth>=10)reasons.push('GROWTH_ACCELERATION');
  parts.asymmetry=asymmetryScore(marketCapUsd);
  if(parts.asymmetry>=11)reasons.push('MICRO_SMALL_CAP_ASYMMETRY');

  if(bool(c.governmentContract))parts.catalyst+=3;
  if(bool(c.strategicCustomer))parts.catalyst+=3;
  if(bool(c.capacityExpansion))parts.catalyst+=2;
  if(bool(c.commercializationMilestone))parts.catalyst+=2;
  parts.catalyst=clamp(parts.catalyst,0,10);
  if(parts.catalyst>=5)reasons.push('MULTIPLE_NEAR_TERM_CATALYSTS');

  parts.theme=themeScore(c);
  if(parts.theme>=8)reasons.push('STRUCTURAL_THEME_TAILWIND');

  const financial=financialScore(c);
  parts.financial=financial.score;
  if(financial.runwayQuarters!==null&&financial.runwayQuarters<2)risks.push('RUNWAY_LT_2Q');

  parts.evidence=evidenceScore(c);
  if(parts.evidence<4)risks.push('PRIMARY_SOURCE_EVIDENCE_WEAK');

  const penalties=[];
  const dilution=num(c.dilutionPct12m,null);
  if(dilution!==null){
    if(dilution>30)penalties.push({code:'DILUTION_GT_30',points:10});
    else if(dilution>15)penalties.push({code:'DILUTION_GT_15',points:7});
    else if(dilution>5)penalties.push({code:'DILUTION_GT_5',points:3});
  }
  if(financial.runwayQuarters!==null&&financial.runwayQuarters<2)penalties.push({code:'SHORT_RUNWAY',points:8});
  const sourceAge=daysSince(c.sourceUpdatedAt,referenceTime);
  if(sourceAge!==null){
    if(sourceAge>INFLECTION_RULES.freshnessDays.block)penalties.push({code:'SOURCE_STALE_GT_90D',points:5});
    else if(sourceAge>INFLECTION_RULES.freshnessDays.warn)penalties.push({code:'SOURCE_STALE_GT_30D',points:2});
  }
  if(marketCapUsd===null)penalties.push({code:'MARKET_CAP_MISSING',points:3});
  if(Math.max(0,num(c.primarySourceCount,0))===0)penalties.push({code:'NO_PRIMARY_SOURCE',points:5});
  for(const p of penalties)risks.push(p.code);

  const rawScore=Object.values(parts).reduce((a,b)=>a+b,0);
  const penaltyPoints=penalties.reduce((a,b)=>a+b.points,0);
  const score=clamp(Math.round((rawScore-penaltyPoints)*10)/10,0,100);
  const tier=classification(c,score);
  const eligible=score>=INFLECTION_RULES.thresholds.eligible&&marketCapUsd!==null&&marketCapUsd<=INFLECTION_RULES.thresholds.maxAsymmetryMarketCapUsd&&parts.commercial>=8&&parts.evidence>=4;

  return {
    engine:'TIS3_INFLECTION',version:INFLECTION_RULES.version,ticker,name:text(c.name,200),score,tier,earlyTenbaggerEligible:eligible,
    sector:text(c.sector,120),legacySector:text(c.legacySector,120),currentTheme:text(c.currentTheme||c.theme,200),classificationLag,
    marketCapUsd,parts,penalties,runwayQuarters:financial.runwayQuarters,reasons:[...new Set(reasons)],risks:[...new Set(risks)],
    sourceUpdatedAt:text(c.sourceUpdatedAt,100),sourceRefs:Array.isArray(c.sourceRefs)?c.sourceRefs.map(x=>text(x,1000)).filter(Boolean).slice(0,20):[],
    scoredAt:now()
  };
}

export function scanInflectionCandidates(candidates,options={}){
  if(!Array.isArray(candidates)||candidates.length===0)throw new Error('candidates must be a non-empty array');
  if(candidates.length>500)throw new Error('maximum 500 candidates per scan');
  return candidates.map(candidate=>scoreInflectionCandidate(candidate,options)).sort((a,b)=>b.score-a.score||a.ticker.localeCompare(b.ticker));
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
async function sha256(value){
  const bytes=new TextEncoder().encode(value);
  const hash=await crypto.subtle.digest('SHA-256',bytes);
  return [...new Uint8Array(hash)].map(v=>v.toString(16).padStart(2,'0')).join('');
}

async function persistSignal(env,{signal,sourceId,sourceRevision,capturedAt}){
  const createdAt=now();
  const stable=JSON.stringify({ticker:signal.ticker,capturedDate:String(capturedAt).slice(0,10),sourceId,sourceRevision});
  const id=`INFLECT-${signal.ticker}-${(await sha256(stable)).slice(0,16)}`;
  await env.DB.prepare(`INSERT INTO investment_inflection_signals
    (id,ticker,name,score,tier,eligible,market_cap_usd,sector,current_theme,classification_lag,parts_json,reasons_json,risks_json,source_refs_json,source_id,source_revision,captured_at,created_at,updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET
      name=excluded.name,score=excluded.score,tier=excluded.tier,eligible=excluded.eligible,market_cap_usd=excluded.market_cap_usd,
      sector=excluded.sector,current_theme=excluded.current_theme,classification_lag=excluded.classification_lag,parts_json=excluded.parts_json,
      reasons_json=excluded.reasons_json,risks_json=excluded.risks_json,source_refs_json=excluded.source_refs_json,captured_at=excluded.captured_at,updated_at=excluded.updated_at`)
    .bind(id,signal.ticker,signal.name,signal.score,signal.tier,signal.earlyTenbaggerEligible?1:0,signal.marketCapUsd,signal.sector,signal.currentTheme,signal.classificationLag?1:0,
      JSON.stringify(signal.parts),JSON.stringify(signal.reasons),JSON.stringify(signal.risks),JSON.stringify(signal.sourceRefs),sourceId,sourceRevision,capturedAt,createdAt,createdAt).run();

  if(signal.score>=INFLECTION_RULES.thresholds.breakoutA){
    const alertId=`ALERT-${id}`;
    await env.DB.prepare(`INSERT INTO investment_alerts
      (id,name,ticker,severity,alert_type,status,tis_action,score,detected_at,evidence,source,needs_approval,decision_id,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET score=excluded.score,severity=excluded.severity,status=excluded.status,evidence=excluded.evidence,source=excluded.source,updated_at=excluded.updated_at`)
      .bind(alertId,`${signal.ticker} TIS3 Inflection`,signal.ticker,'P2 Medium','INFLECTION','OPEN','정밀분석',signal.score,capturedAt,
        JSON.stringify({signalId:id,tier:signal.tier,eligible:signal.earlyTenbaggerEligible,reasons:signal.reasons,risks:signal.risks,parts:signal.parts,sourceRefs:signal.sourceRefs}),
        sourceId,0,'',createdAt,createdAt).run();
  }
  return id;
}

async function scanAndPersist(request,env){
  const auth=writeAuthorized(request,env);if(!auth.ok)return json({error:auth.error},auth.status);
  const input=await requestBody(request);
  const candidates=Array.isArray(input.candidates)?input.candidates:[];
  if(!candidates.length)return json({error:'candidates가 비어 있습니다.'},400);
  if(candidates.length>500)return json({error:'한 번에 최대 500개 후보까지 검사할 수 있습니다.'},400);
  const sourceId=text(input.sourceId,500)||'unknown';
  const sourceRevision=text(input.sourceRevision,300)||'UNSPECIFIED';
  const capturedAt=text(input.capturedAt,100)||now();
  const referenceTime=Date.parse(capturedAt);
  if(!Number.isFinite(referenceTime))return json({error:'capturedAt이 유효한 ISO 날짜/시간이 아닙니다.'},400);
  const signals=scanInflectionCandidates(candidates,{referenceTime});
  for(const signal of signals)signal.id=await persistSignal(env,{signal,sourceId,sourceRevision,capturedAt});
  const scanKey=await sha256(JSON.stringify({sourceId,sourceRevision,capturedAt,tickers:signals.map(x=>x.ticker)}));
  return json({
    scanId:`INFLECTION-SCAN-${scanKey.slice(0,20)}`,engine:'TIS3_INFLECTION',version:INFLECTION_RULES.version,sourceId,sourceRevision,capturedAt,
    summary:{total:signals.length,breakoutA:signals.filter(x=>x.tier==='BREAKOUT_A').length,inflectionB:signals.filter(x=>x.tier==='INFLECTION_B').length,eligible:signals.filter(x=>x.earlyTenbaggerEligible).length},
    signals
  },201);
}

async function listSignals(env,url){
  const clauses=[],values=[];
  const ticker=text(url.searchParams.get('ticker'),30).toUpperCase();
  const tier=text(url.searchParams.get('tier'),40);
  const minScore=num(url.searchParams.get('minScore'),null);
  const eligible=url.searchParams.get('eligible');
  if(ticker){clauses.push('ticker = ?');values.push(ticker)}
  if(tier){clauses.push('tier = ?');values.push(tier)}
  if(minScore!==null){clauses.push('score >= ?');values.push(minScore)}
  if(eligible==='true'||eligible==='1'){clauses.push('eligible = 1')}
  if(eligible==='false'||eligible==='0'){clauses.push('eligible = 0')}
  const limit=clamp(num(url.searchParams.get('limit'),50),1,200);
  const where=clauses.length?`WHERE ${clauses.join(' AND ')}`:'';
  const result=await env.DB.prepare(`SELECT * FROM investment_inflection_signals ${where} ORDER BY score DESC, captured_at DESC LIMIT ?`).bind(...values,limit).all();
  return result.results||[];
}

export async function handleInflectionApi(request,env,url){
  const method=request.method,path=url.pathname;
  if(method==='POST'&&path==='/api/investment/inflection/scan')return scanAndPersist(request,env);
  if(method==='GET'&&path==='/api/investment/inflection/signals')return json({signals:await listSignals(env,url)});
  if(method==='GET'&&path==='/api/investment/inflection/rules')return json({engine:'TIS3_INFLECTION',...INFLECTION_RULES,tradeExecution:false});
  return null;
}
