const DEFAULT_DATA_BASE_URL='https://data.alpaca.markets';

const text=(value,max=4000)=>String(value??'').trim().slice(0,max);
const upper=value=>text(value,40).toUpperCase();
const num=(value,fallback=null)=>{const n=Number(value);return Number.isFinite(n)?n:fallback};
const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));

function normalizeBaseUrl(value){
  const url=new URL(text(value||DEFAULT_DATA_BASE_URL));
  if(url.protocol!=='https:')throw new Error('ALPACA_DATA_BASE_URL must use https');
  return url.origin;
}
function requireReadCredentials(env={}){
  const keyId=text(env.ALPACA_READ_API_KEY_ID),secretKey=text(env.ALPACA_READ_API_SECRET_KEY);
  if(!keyId||!secretKey){const e=new Error('ALPACA_READ_CREDENTIALS_REQUIRED');e.code='ALPACA_READ_CREDENTIALS_REQUIRED';throw e}
  return {keyId,secretKey};
}
function timeoutSignal(timeoutMs){
  if(typeof AbortSignal!=='undefined'&&typeof AbortSignal.timeout==='function')return AbortSignal.timeout(timeoutMs);
  return undefined;
}
async function getJson(env,path,params={},options={}){
  const credentials=requireReadCredentials(env);
  const baseUrl=normalizeBaseUrl(env.ALPACA_DATA_BASE_URL||DEFAULT_DATA_BASE_URL);
  const url=new URL(path,baseUrl);
  for(const [k,v] of Object.entries(params||{}))if(v!==null&&v!==undefined&&v!=='')url.searchParams.set(k,String(v));
  const fetchImpl=options.fetchImpl||fetch;
  const started=Date.now();
  let response;
  try{
    response=await fetchImpl(url.toString(),{
      method:'GET',
      headers:{'APCA-API-KEY-ID':credentials.keyId,'APCA-API-SECRET-KEY':credentials.secretKey,Accept:'application/json'},
      redirect:'error',signal:timeoutSignal(options.timeoutMs||15000)
    });
  }catch(error){
    const e=new Error('ALPACA_MARKET_DATA_FETCH_FAILED');e.code='ALPACA_MARKET_DATA_FETCH_FAILED';e.cause=error;throw e;
  }
  if(!response?.ok){
    const e=new Error('ALPACA_MARKET_DATA_HTTP_'+(response?.status||'UNKNOWN'));e.code='ALPACA_MARKET_DATA_HTTP_ERROR';e.httpStatus=response?.status||null;throw e;
  }
  return {payload:await response.json(),providerRequestId:text(response.headers?.get?.('x-request-id'))||null,durationMs:Date.now()-started,sourceRef:url.toString()};
}

function isoMinusMinutes(referenceIso,minutes){
  const ms=Date.parse(referenceIso||new Date().toISOString());
  if(!Number.isFinite(ms))throw new Error('referenceTime must be ISO');
  return new Date(ms-Math.max(1,minutes)*60_000).toISOString();
}
function normalizeTrade(x={}){
  return {timestamp:text(x.t||x.timestamp,80),price:num(x.p??x.price),size:num(x.s??x.size,0),exchange:text(x.x??x.exchange,20)};
}
function normalizeQuote(x={}){
  return {timestamp:text(x.t||x.timestamp,80),bidPrice:num(x.bp??x.bid_price),askPrice:num(x.ap??x.ask_price),bidSize:num(x.bs??x.bid_size,0),askSize:num(x.as??x.ask_size,0)};
}
function normalizeBar(x={}){
  return {timestamp:text(x.t||x.timestamp,80),open:num(x.o??x.open),high:num(x.h??x.high),low:num(x.l??x.low),close:num(x.c??x.close),volume:num(x.v??x.volume,0),vwap:num(x.vw??x.vwap)};
}

function nearestQuote(quotes,ts){
  const target=Date.parse(ts||'');if(!Number.isFinite(target)||!quotes.length)return null;
  let best=null,bestGap=Infinity;
  for(const q of quotes){const t=Date.parse(q.timestamp||'');if(!Number.isFinite(t))continue;const gap=Math.abs(target-t);if(gap<bestGap){best=q;bestGap=gap}}
  return bestGap<=120000?best:null;
}
function computeOrderFlow(trades,quotes){
  let buyVolume=0,sellVolume=0,classified=0;
  for(const tr of trades){
    const q=nearestQuote(quotes,tr.timestamp);if(!q||tr.price===null||q.bidPrice===null||q.askPrice===null)continue;
    const mid=(q.bidPrice+q.askPrice)/2;
    const size=Math.max(0,num(tr.size,0));
    if(tr.price>mid){buyVolume+=size;classified+=size}
    else if(tr.price<mid){sellVolume+=size;classified+=size}
  }
  const total=buyVolume+sellVolume;
  return {
    orderFlowImbalance:total>0?(buyVolume-sellVolume)/total:null,
    aggressiveBuyRatio:total>0?buyVolume/total:null,
    classifiedVolume:classified,buyVolume,sellVolume
  };
}
function computeVwapVolume(bars){
  const xs=bars.filter(b=>b.close!==null);
  if(!xs.length)return {priceVsVwapPct:null,relativeVolume:null,lastPrice:null};
  const last=xs.at(-1);
  let pv=0,vol=0;
  for(const b of xs){if(b.vwap!==null&&b.volume>0){pv+=b.vwap*b.volume;vol+=b.volume}}
  const windowVwap=vol>0?pv/vol:null;
  const avgVol=xs.length>1?xs.slice(0,-1).reduce((a,b)=>a+(b.volume||0),0)/(xs.length-1):null;
  return {
    priceVsVwapPct:windowVwap&&last.close!==null?((last.close/windowVwap)-1)*100:null,
    relativeVolume:avgVol&&last.volume!==null?last.volume/avgVol:null,
    lastPrice:last.close,windowVwap
  };
}
function computeIndicativeOptions(chain={}){
  const rows=Object.entries(chain||{}).map(([symbol,x])=>({symbol,...x})).filter(x=>x&&typeof x==='object');
  let callWeight=0,putWeight=0,callIv=[],putIv=[],greeksMeasured=0;
  for(const row of rows){
    const symbol=upper(row.symbol||'');
    const isCall=/\d{6}C\d{8}$/.test(symbol),isPut=/\d{6}P\d{8}$/.test(symbol);
    const quote=row.latest_quote||row.latestQuote||{};
    const bid=num(quote.bid_price??quote.bid),ask=num(quote.ask_price??quote.ask);
    const mid=bid!==null&&ask!==null?(bid+ask)/2:0;
    const delta=Math.abs(num(row.greeks?.delta,0));
    const gamma=Math.abs(num(row.greeks?.gamma,0));
    const weight=Math.max(mid,0.01)*(delta+gamma*10+0.1);
    if(row.greeks)greeksMeasured++;
    if(isCall)callWeight+=weight;
    if(isPut)putWeight+=weight;
    const iv=num(row.implied_volatility??row.impliedVolatility,null);
    if(iv!==null){if(isCall)callIv.push(iv);if(isPut)putIv.push(iv)}
  }
  const directional=(callWeight+putWeight)>0?clamp(50+50*(callWeight-putWeight)/(callWeight+putWeight),0,100):null;
  const avg=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null;
  const ci=avg(callIv),pi=avg(putIv);
  const skew=ci!==null&&pi!==null?clamp(50+100*(ci-pi),0,100):null;
  return {optionsDirectionalScore:directional,ivSkewDirectionalScore:skew,contracts:rows.length,greeksMeasured};
}

export async function fetchAlpacaPriceFlowSnapshot(env={},input={},options={}){
  const ticker=upper(input.ticker);if(!ticker)throw new Error('ticker is required');
  const referenceTime=text(input.referenceTime,80)||new Date().toISOString();
  const lookbackMinutes=clamp(num(input.lookbackMinutes,30),5,240);
  const feed=text(input.stockFeed,20)||'iex';
  if(!['iex','sip','delayed_sip'].includes(feed))throw new Error('stockFeed must be iex, sip, or delayed_sip');
  const optionFeed=text(input.optionFeed,20)||'indicative';
  if(!['indicative','opra'].includes(optionFeed))throw new Error('optionFeed must be indicative or opra');
  const start=isoMinusMinutes(referenceTime,lookbackMinutes);
  const end=referenceTime;

  const tradePath='/v2/stocks/'+encodeURIComponent(ticker)+'/trades';
  const quotePath='/v2/stocks/'+encodeURIComponent(ticker)+'/quotes';
  const barPath='/v2/stocks/'+encodeURIComponent(ticker)+'/bars';
  const optionPath='/v1beta1/options/snapshots/'+encodeURIComponent(ticker);

  const [tr,qr,br]=await Promise.all([
    getJson(env,tradePath,{start,end,limit:10000,sort:'asc',feed},options),
    getJson(env,quotePath,{start,end,limit:10000,sort:'asc',feed},options),
    getJson(env,barPath,{start,end,timeframe:'1Min',limit:1000,sort:'asc',feed,adjustment:'raw'},options)
  ]);
  const trades=(Array.isArray(tr.payload?.trades)?tr.payload.trades:[]).map(normalizeTrade);
  const quotes=(Array.isArray(qr.payload?.quotes)?qr.payload.quotes:[]).map(normalizeQuote);
  const bars=(Array.isArray(br.payload?.bars)?br.payload.bars:[]).map(normalizeBar);

  let optionResult=null,optionError=null;
  try{
    const or=await getJson(env,optionPath,{feed:optionFeed,limit:250},options);
    const chain=or.payload?.snapshots||or.payload||{};
    optionResult={...computeIndicativeOptions(chain),providerRequestId:or.providerRequestId,sourceRef:or.sourceRef};
  }catch(error){
    optionError={code:error.code||'OPTIONS_UNAVAILABLE',message:error.message};
  }

  const of=computeOrderFlow(trades,quotes);
  const vv=computeVwapVolume(bars);
  const optionsScore=optionResult||{optionsDirectionalScore:null,ivSkewDirectionalScore:null,contracts:0,greeksMeasured:0};
  const measuredFields=[
    of.orderFlowImbalance,of.aggressiveBuyRatio,vv.priceVsVwapPct,vv.relativeVolume,
    optionsScore.optionsDirectionalScore,optionsScore.ivSkewDirectionalScore
  ].filter(v=>v!==null&&v!==undefined).length;

  return {
    contractVersion:'TIS3_ALPACA_PRICE_FLOW_SNAPSHOT_V0_1',provider:'ALPACA',ticker,referenceTime,lookbackMinutes,stockFeed:feed,optionFeed,
    priceFlowInput:{
      orderFlowImbalance:of.orderFlowImbalance,aggressiveBuyRatio:of.aggressiveBuyRatio,
      priceVsVwapPct:vv.priceVsVwapPct,relativeVolume:vv.relativeVolume,
      optionsDirectionalScore:optionsScore.optionsDirectionalScore,ivSkewDirectionalScore:optionsScore.ivSkewDirectionalScore
    },
    evidence:{
      tradeCount:trades.length,quoteCount:quotes.length,barCount:bars.length,classifiedVolume:of.classifiedVolume,
      optionContracts:optionsScore.contracts,optionGreeksMeasured:optionsScore.greeksMeasured,lastPrice:vv.lastPrice,windowVwap:vv.windowVwap,
      providerRequestIds:[tr.providerRequestId,qr.providerRequestId,br.providerRequestId,optionsScore.providerRequestId].filter(Boolean),
      sourceRefs:[tr.sourceRef,qr.sourceRef,br.sourceRef,optionsScore.sourceRef].filter(Boolean),optionError
    },
    providerState:trades.length||quotes.length||bars.length?'PROVIDER_OBSERVED':'CONNECTED',
    dataQuality:measuredFields>=5?'MEASURED':measuredFields>=3?'PARTIAL':'UNMEASURED',
    credentialsLogged:false,orderEndpointAvailable:false,automaticTradeAuthorityGranted:false,tradeExecution:false,noTrade:true
  };
}

export function alpacaPriceFlowHealth(env={}){
  return {
    provider:'ALPACA',dataBaseUrl:normalizeBaseUrl(env.ALPACA_DATA_BASE_URL||DEFAULT_DATA_BASE_URL),
    credentialsConfigured:Boolean(text(env.ALPACA_READ_API_KEY_ID)&&text(env.ALPACA_READ_API_SECRET_KEY)),
    supportedStockFeeds:['iex','sip','delayed_sip'],supportedOptionFeeds:['indicative','opra'],
    orderEndpointAvailable:false,tradeExecution:false,noTrade:true
  };
}
