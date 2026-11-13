import assert from 'node:assert/strict';
import {fetchAlpacaPriceFlowSnapshot,alpacaPriceFlowHealth} from '../../cloudflare/tis3-alpaca-price-flow-provider.js';

const env={ALPACA_READ_API_KEY_ID:'test-key',ALPACA_READ_API_SECRET_KEY:'test-secret'};
const ref='2026-10-08T20:15:00Z';

function response(payload,id){
  return new Response(JSON.stringify(payload),{status:200,headers:{'content-type':'application/json','x-request-id':id}});
}
async function fetchImpl(url,options={}){
  assert.equal(options.method,'GET');
  assert.equal(options.headers['APCA-API-KEY-ID'],'test-key');
  assert.equal(options.headers['APCA-API-SECRET-KEY'],'test-secret');
  const u=new URL(url);
  if(u.pathname.endsWith('/trades'))return response({trades:[
    {t:'2026-10-08T20:10:00Z',p:100.20,s:100,x:'V'},
    {t:'2026-10-08T20:11:00Z',p:100.35,s:150,x:'V'},
    {t:'2026-10-08T20:12:00Z',p:100.05,s:50,x:'V'}
  ]},'trades-1');
  if(u.pathname.endsWith('/quotes'))return response({quotes:[
    {t:'2026-10-08T20:10:00Z',bp:100.00,ap:100.10,bs:10,as:10},
    {t:'2026-10-08T20:11:00Z',bp:100.20,ap:100.30,bs:10,as:10},
    {t:'2026-10-08T20:12:00Z',bp:100.10,ap:100.20,bs:10,as:10}
  ]},'quotes-1');
  if(u.pathname.endsWith('/bars'))return response({bars:[
    {t:'2026-10-08T20:10:00Z',o:99.9,h:100.2,l:99.8,c:100.1,v:1000,vw:100.0},
    {t:'2026-10-08T20:11:00Z',o:100.1,h:100.4,l:100.0,c:100.3,v:1100,vw:100.2},
    {t:'2026-10-08T20:12:00Z',o:100.3,h:100.5,l:100.2,c:100.4,v:2200,vw:100.35}
  ]},'bars-1');
  if(u.pathname.includes('/options/snapshots/'))return response({snapshots:{
    'SOXL261016C00100000':{latest_quote:{bid_price:5.0,ask_price:5.4},implied_volatility:0.8,greeks:{delta:0.65,gamma:0.02}},
    'SOXL261016P00100000':{latest_quote:{bid_price:3.0,ask_price:3.2},implied_volatility:0.9,greeks:{delta:-0.35,gamma:0.02}}
  }},'options-1');
  throw new Error('unexpected URL '+url);
}

const health=alpacaPriceFlowHealth(env);
assert.equal(health.credentialsConfigured,true);
assert.equal(health.orderEndpointAvailable,false);

const snap=await fetchAlpacaPriceFlowSnapshot(env,{
  ticker:'SOXL',referenceTime:ref,lookbackMinutes:30,stockFeed:'iex',optionFeed:'indicative'
},{fetchImpl});
assert.equal(snap.provider,'ALPACA');
assert.equal(snap.providerState,'PROVIDER_OBSERVED');
assert.equal(snap.tradeExecution,false);
assert.equal(snap.orderEndpointAvailable,false);
assert.equal(snap.evidence.tradeCount,3);
assert.equal(snap.evidence.quoteCount,3);
assert.equal(snap.evidence.barCount,3);
assert.equal(snap.evidence.optionContracts,2);
assert.ok(snap.priceFlowInput.orderFlowImbalance>0);
assert.ok(snap.priceFlowInput.aggressiveBuyRatio>0.5);
assert.ok(snap.priceFlowInput.relativeVolume>1.5);
assert.ok(snap.priceFlowInput.optionsDirectionalScore>50);
assert.equal(snap.dataQuality,'MEASURED');

let blocked=false;
try{await fetchAlpacaPriceFlowSnapshot({}, {ticker:'SOXL',referenceTime:ref},{fetchImpl});}
catch(error){blocked=error.code==='ALPACA_READ_CREDENTIALS_REQUIRED'}
assert.equal(blocked,true,'provider must fail closed without read-only credentials');

console.log(JSON.stringify({
  ok:true,providerState:snap.providerState,dataQuality:snap.dataQuality,
  ofi:snap.priceFlowInput.orderFlowImbalance,relativeVolume:snap.priceFlowInput.relativeVolume,
  optionsDirectionalScore:snap.priceFlowInput.optionsDirectionalScore,noTrade:snap.noTrade
},null,2));
