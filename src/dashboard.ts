// TIS 대시보드 (보기·분석 전용). 주문·잔고·정지 해제 버튼은 넣지 않는다.
// 읽기 키는 브라우저 탭(sessionStorage)에만 두고 Authorization 헤더로 보낸다. 서버·주소창에 남기지 않는다.
export const DASHBOARD_HTML = `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>TIS 대시보드</title>
<style>
:root{
  --bg:#0e1116;--card:#171c24;--card2:#1e2530;--line:#2c3542;--ink:#e8edf2;--muted:#b7c0cb;
  --accent:#8eb4ff;--on:#3dd68c;--off:#ff8b84;--mid:#e3b341;--shadow:0 10px 30px #0006;
  --s1:8px;--s2:12px;--s3:16px;--s4:24px;--s5:32px;
  --fs-xs:12px;--fs-sm:14px;--fs:16px;--fs-lg:20px;--fs-xl:28px;
}
*{box-sizing:border-box}
html,body{margin:0;background:var(--bg);color:var(--ink);overflow-x:hidden}
body{font-family:-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif;font-size:var(--fs);line-height:1.55;min-width:320px}
.num{font-variant-numeric:tabular-nums}
a{color:var(--accent);text-decoration:none}
.top{position:sticky;top:0;z-index:20;display:flex;align-items:center;gap:10px;padding:10px 14px;background:#121820ee;border-bottom:1px solid var(--line);backdrop-filter:blur(10px)}
.brand{font-weight:700;letter-spacing:.04em;color:#fff;font-size:18px;flex:0 0 auto}
.nav{display:flex;gap:6px;overflow-x:auto;min-width:0;flex:1;-webkit-overflow-scrolling:touch}
.nav a{flex:0 0 auto;color:var(--muted);font-size:var(--fs-sm);padding:6px 10px;border-radius:999px;border:1px solid transparent}
.nav a:hover,.nav a:focus-visible{color:var(--ink);border-color:var(--line);outline:none}
#st{flex:0 1 auto;font-size:var(--fs-xs);color:var(--muted);max-width:42%;text-align:right}
main{max-width:1120px;margin:0 auto;padding:var(--s3)}
.hero{display:grid;grid-template-columns:minmax(0,1.4fr) minmax(0,.8fr);gap:var(--s2);margin-bottom:var(--s3)}
.card{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:var(--s3);min-width:0}
.kicker{font-size:var(--fs-xs);color:var(--muted);letter-spacing:.04em}
h1,h2,h3{margin:0;font-weight:650;line-height:1.3}
h2{font-size:var(--fs-lg);margin-bottom:var(--s2)}
h3{font-size:var(--fs)}
.score{font-size:var(--fs-xl);margin:6px 0 4px}
.note{color:var(--muted);font-size:var(--fs-sm);margin:0 0 var(--s2)}
.pills{display:flex;flex-wrap:wrap;gap:6px;align-content:flex-start}
.pill{font-size:var(--fs-xs);padding:4px 8px;border-radius:999px;border:1px solid var(--line);color:var(--muted);background:var(--card2)}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:var(--s2)}
.card p,.note{overflow-wrap:anywhere}
.ind{border-left:3px solid var(--line)}
.ind.risk-on{border-left-color:var(--on)}.ind.risk-off{border-left-color:var(--off)}.ind.neutral{border-left-color:var(--mid)}
.ind .v{font-size:22px;margin:4px 0}
.tag{font-size:var(--fs-xs);font-weight:650}
.tag.risk-on{color:var(--on)}.tag.risk-off{color:var(--off)}.tag.neutral{color:var(--mid)}.tag.UNMEASURED,.um{color:var(--muted)}
.ok{color:var(--on)}.bad{color:var(--off)}
section.block{margin:var(--s5) 0}
.sig{display:flex;flex-direction:column;gap:8px}
.sig .topr{display:flex;justify-content:space-between;gap:8px;align-items:baseline}
.why{font-size:var(--fs-sm)}
.comps{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
.comps span{font-size:var(--fs-xs);padding:3px 7px;border-radius:8px;background:var(--card2);border:1px solid var(--line)}
.row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.row>*{flex:1 1 180px;min-width:0}
input,textarea,button{font:inherit}
input,textarea{width:100%;max-width:100%;padding:10px 12px;border-radius:10px;border:1px solid var(--line);background:#10151c;color:var(--ink);font-size:16px}
textarea{min-height:120px;font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:13px}
button{background:var(--accent);color:#0e1116;border:0;border-radius:10px;padding:10px 14px;font-weight:650;cursor:pointer}
button.sub{background:var(--card2);color:var(--ink);border:1px solid var(--line)}
button:focus-visible,a:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.msg{font-size:var(--fs-sm);min-height:1.2em;margin-top:6px}
.scroll{overflow-x:auto;max-width:100%;-webkit-overflow-scrolling:touch}
table{border-collapse:collapse;width:100%;font-size:var(--fs-sm)}
th,td{border-bottom:1px solid var(--line);padding:8px;text-align:left;vertical-align:top}
th{color:var(--muted);font-weight:600}
.tools{display:grid;gap:var(--s2)}
.banner{font-size:var(--fs-xs);color:var(--mid);margin-bottom:var(--s2)}
@media(max-width:760px){
  .hero{grid-template-columns:1fr}
  #st{max-width:none;text-align:left;flex-basis:100%}
  .top{flex-wrap:wrap}
  table.stack thead{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
  table.stack,table.stack tbody,table.stack tr,table.stack td{display:block;width:100%}
  table.stack tr{border:1px solid var(--line);border-radius:12px;margin:0 0 10px;padding:6px 8px;background:var(--card2)}
  table.stack td{border:0;display:flex;justify-content:space-between;gap:12px;padding:5px 4px}
  table.stack td::before{content:attr(data-l);color:var(--muted);flex:0 0 42%}
}
@media(min-width:1280px){main{padding:28px 24px}.grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
</style></head><body>
<header class="top">
<a class="brand" href="/">TIS</a>
<nav class="nav" aria-label="구역">
<a href="#status">현황</a><a href="#signals">신호</a><a href="#journal">매매일지</a><a href="#tools">분석</a><a href="/elliott">엘리엇</a>
</nav>
<span id="st">서버 확인 중…</span>
</header>
<main>
<p class="banner" id="sampleBanner" hidden>예시 데이터입니다. 읽기 키를 저장하면 실제 캐시를 불러옵니다.</p>
<section class="block" id="status">
<div class="hero">
<article class="card" id="regimeCard"><div class="kicker">종합 국면</div><div class="score" id="regimeScore">—</div><p class="note" id="regimeText">읽기 키를 저장하면 매크로 국면을 불러옵니다.</p></article>
<article class="card"><div class="kicker">운영 상태</div><div class="pills" id="pills" style="margin-top:10px"></div><p class="note" style="margin-top:12px">이 화면은 보기와 분석만 합니다. 주문은 넣지 않습니다.</p></article>
</div>
<div class="grid" id="macroGrid"></div>
</section>
<section class="block" id="signals">
<h2>신호</h2>
<p class="note">TIS5와 256 반전의 이유, 그리고 5·20·60거래일 적중률입니다. 아직 기간이 안 된 값은 미측정입니다.</p>
<div class="grid" id="hitGrid"></div>
<div class="grid" id="sigGrid" style="margin-top:12px"></div>
</section>
<section class="block" id="journal">
<h2>매매일지</h2>
<p class="note">기록만 보여 줍니다. 체결가가 없으면 손익은 미측정입니다.</p>
<div class="grid" id="jStat"></div>
<div class="grid" id="jList" style="margin-top:12px"></div>
</section>
<section class="block" id="tools">
<h2>직접 분석</h2>
<div class="tools">
<article class="card"><h3>읽기 키</h3><p class="note">이 탭을 닫으면 지워집니다.</p>
<div class="row"><input id="key" type="password" autocomplete="current-password" placeholder="읽기 키"><button id="keySave" type="button">저장</button><button class="sub" id="keyClear" type="button">지우기</button></div>
<div class="msg" id="keyMsg"></div></article>
<article class="card"><h3>종목 평가</h3><p class="note">쉼표로 구분, 최대 20개. 측정 못 한 값은 0이 아니라 미측정입니다.</p>
<div class="row"><input id="evalSyms" placeholder="NVDA, PLTR, 005930"><button id="evalBtn" type="button">평가</button></div>
<div class="msg" id="evalMsg"></div><div class="scroll" id="evalOut"></div></article>
<article class="card"><h3>256 반전 스캔</h3><p class="note">112·224·448일선 관찰, 재돌파와 거래량 확인.</p>
<div class="row"><input id="scanSyms" placeholder="SOXL, TQQQ, NVDL"><button id="scanBtn" type="button">스캔</button></div>
<div class="msg" id="scanMsg"></div><div class="scroll" id="scanOut"></div></article>
<article class="card"><h3>기초자산 노출</h3><p class="note">한 줄에 티커, 평가금액(원), 배수, 기초자산.</p>
<textarea id="hold" placeholder="NVDL, 3000000, 2, NVDA"></textarea>
<button id="expBtn" type="button">노출 계산</button><div class="msg" id="expMsg"></div><div class="scroll" id="expOut"></div></article>
</div>
</section>
</main>
<script>
(function(){
var $=function(id){return document.getElementById(id);};
var NAMES={vix:"VIX",us10y2y:"미국 10년-2년",hySpread:"하이일드 스프레드",walcl:"연준 자산",reserves:"지급준비금",rrp:"역레포",tga:"TGA",netLiquidity:"순유동성",spxDrawdown:"S&P500 낙폭",nasdaqDrawdown:"나스닥 낙폭",kospiDrawdown:"코스피 낙폭",kosdaqDrawdown:"코스닥 낙폭",usdkrw:"원/달러"};
var REG={ "risk-on":"위험선호","risk-off":"위험회피",neutral:"중립",UNMEASURED:"미측정" };
function key(){try{return sessionStorage.getItem("tisReadKey")||"";}catch(e){return "";}}
function esc(v){return String(v==null?"":v).replace(/[&<>"]/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;","\\"":"&quot;"}[c];});}
function cell(v){if(v===null||v===undefined||v==="")return '<span class="um">미측정</span>'; if(typeof v==="object")return esc(JSON.stringify(v)).slice(0,160); return esc(v);}
function q(v){return v==="MEASURED"?'<span class="ok">측정</span>':v==="PARTIAL"?'<span>일부</span>':'<span class="um">'+esc(v||"미측정")+'</span>';}
function num(v,d){if(v===null||v===undefined||v===""||!isFinite(Number(v)))return null; return Number(v).toLocaleString("ko-KR",{maximumFractionDigits:d==null?2:d});}
function reg(v){return REG[v]||"미측정";}
function api(path,body){if(!key())return Promise.reject(new Error("읽기 키를 먼저 저장하세요"));return fetch(path,{method:body?"POST":"GET",headers:Object.assign({authorization:"Bearer "+key()},body?{"content-type":"application/json"}:{}),body:body?JSON.stringify(body):undefined}).then(function(r){return r.json().then(function(j){if(!r.ok)throw new Error(j.error==="AUTH_FAILED"?"읽기 키가 맞지 않습니다":j.error==="KEYS_NOT_CONFIGURED"?"서버에 키가 아직 없습니다":(j.error||("오류 "+r.status)));return j;});});}
function syms(id){return $(id).value.split(/[,\\s]+/).map(function(s){return s.trim().toUpperCase();}).filter(Boolean).slice(0,20);}
function table(heads,rows){return '<div class="scroll"><table class="stack"><thead><tr>'+heads.map(function(h){return '<th>'+esc(h)+'</th>';}).join("")+'</tr></thead><tbody>'+rows.map(function(r){return '<tr>'+r.map(function(c,i){return '<td data-l="'+esc(heads[i])+'">'+c+'</td>';}).join("")+'</tr>';}).join("")+'</tbody></table></div>';}
function renderMacro(j){var o=j.overall||{}; var label=reg(o.label); $("regimeScore").textContent=label+(o.score==null?"":" · "+num(o.score,2)); $("regimeScore").className="score tag "+(o.label||"UNMEASURED"); $("regimeText").textContent=j.overallExplanationKo||"";
  $("macroGrid").innerHTML=(j.indicators||[]).map(function(it){var v=num(it.value,2); return '<article class="card ind '+(it.regime||"")+'"><div class="kicker">'+esc(NAMES[it.id]||it.id)+'</div><div class="v num">'+(v==null?'<span class="um">미측정</span>':esc(v))+'</div><div class="tag '+(it.regime||"")+'">'+esc(reg(it.regime))+'</div><p class="note">'+esc(it.explanationKo||"")+'</p></article>';}).join("");}
function renderHits(st){var types=[["tis5","TIS5"],["reversal256","256 반전"]]; var html=""; types.forEach(function(pair){var g=st&&st.byType&&st.byType[pair[0]]; if(!g)return; ["5","20","60"].forEach(function(h){var x=g.byHorizon&&g.byHorizon[h]||{}; var rate=x.hitRate==null?null:num(x.hitRate*100,1); html+='<article class="card"><div class="kicker">'+esc(pair[1])+' · '+h+'거래일</div><div class="v num">'+(rate==null?'<span class="um">미측정</span>':esc(rate)+'%')+'</div><p class="note">표본 '+esc(x.count||0)+' · 평균수익 '+(x.avgReturn==null?'<span class="um">미측정</span>':esc(num(x.avgReturn,2)+'%'))+'</p></article>';});}); $("hitGrid").innerHTML=html||'<p class="note">저장된 성과가 없습니다.</p>';}
function renderSignals(list){$("sigGrid").innerHTML=(list||[]).slice(0,12).map(function(s){var comps=(s.components||[]).slice(0,6).map(function(c){var mark=c.passed===true?"ok":c.passed===false?"bad":"um"; return '<span class="'+mark+'">'+esc(c.labelKo||c.id)+'</span>';}).join(""); return '<article class="card sig"><div class="topr"><h3>'+esc(s.ticker||"")+'</h3><span class="tag">'+esc(s.signal||s.type||"")+'</span></div><p class="why">'+esc(s.summaryKo||"")+'</p><div class="comps">'+comps+'</div><p class="note">'+esc(s.date||"")+' · 점수 '+(s.score==null?'미측정':esc(s.score))+'</p></article>';}).join("")||'<p class="note">최근 신호가 없습니다.</p>';}
function renderJournal(trades,stats){var s=stats||{}; $("jStat").innerHTML='<article class="card"><div class="kicker">승률</div><div class="v num">'+(s.winRate==null?'<span class="um">미측정</span>':esc(num(s.winRate*100,1))+'%')+'</div></article><article class="card"><div class="kicker">평균 손익</div><div class="v num">'+(s.avgPnl==null?'<span class="um">미측정</span>':esc(num(s.avgPnl,2)))+'</div></article><article class="card"><div class="kicker">집계 건수</div><div class="v num">'+esc(s.count||0)+'</div></article>';
  $("jList").innerHTML=(trades||[]).slice(0,12).map(function(t){return '<article class="card"><div class="topr"><h3>'+esc(t.ticker)+' · '+esc(t.side==="sell"?"매도":"매수")+'</h3><span class="tag">'+esc(t.mode||"")+'</span></div><p class="note">'+esc(t.time||"").slice(0,16)+' · '+esc(t.strategy||"전략 없음")+' · 수량 '+esc(t.quantity)+'</p><p>가격 '+cell(t.price)+' · 실현 '+cell(t.realizedPnl)+' · 평가 '+cell(t.unrealizedPnl)+'</p><p class="why">'+esc(t.whySummaryKo||"")+'</p></article>';}).join("")||'<p class="note">기록이 없습니다.</p>';}
function sample(){renderMacro({overall:{label:"risk-off",score:-0.42,measured:6},overallExplanationKo:"측정된 6개 지표 평균으로 종합 국면은 위험회피입니다.",indicators:[{id:"vix",value:22.4,regime:"neutral",explanationKo:"VIX 22.4는 16–25 중립 구간입니다."},{id:"us10y2y",value:-0.18,regime:"risk-off",explanationKo:"10년-2년 금리가 역전되어 위험회피입니다."},{id:"hySpread",value:4.1,regime:"neutral",explanationKo:"하이일드 스프레드는 중립입니다."},{id:"netLiquidity",value:null,regime:"UNMEASURED",explanationKo:"순유동성 변화율을 계산하지 못했습니다."},{id:"spxDrawdown",value:-6.2,regime:"neutral",explanationKo:"S&P500는 52주 고점 대비 -6.2%입니다."},{id:"nasdaqDrawdown",value:-9.4,regime:"neutral",explanationKo:"나스닥은 52주 고점 대비 -9.4%입니다."},{id:"kospiDrawdown",value:-4.1,regime:"risk-on",explanationKo:"코스피는 고점 근처라 위험선호입니다."},{id:"kosdaqDrawdown",value:-16.2,regime:"risk-off",explanationKo:"코스닥 낙폭이 커 위험회피입니다."},{id:"usdkrw",value:1425,regime:"risk-off",explanationKo:"원/달러가 20거래일간 올라 위험회피입니다."}]});
  renderHits({byType:{tis5:{byHorizon:{"5":{count:3,hitRate:0.67,avgReturn:1.2},"20":{count:1,hitRate:1,avgReturn:4.1},"60":{count:0,hitRate:null,avgReturn:null}}},reversal256:{byHorizon:{"5":{count:2,hitRate:0.5,avgReturn:-0.4},"20":{count:0,hitRate:null,avgReturn:null},"60":{count:0,hitRate:null,avgReturn:null}}}}});
  renderSignals([{ticker:"NVDA",signal:"REVERSAL_WATCH",date:"2026-11-19",score:60,summaryKo:"256 반전은 관찰 단계입니다. 이평 스택은 맞지만 재돌파가 아직입니다.",components:[{id:"stack",labelKo:"112 < 224 < 448",passed:true},{id:"vol",labelKo:"거래량 1.2배",passed:false}]},{ticker:"005930",signal:"TIS5_SCORE",date:"2026-11-19",score:72,summaryKo:"TIS5 점수는 72입니다. 측정된 축의 가중 합입니다.",components:[{id:"m",labelKo:"모멘텀",passed:true}]}]);
  renderJournal([{ticker:"NVDA",side:"buy",quantity:2,price:120,time:"2026-11-18T15:00:00Z",mode:"paper",strategy:"256",realizedPnl:null,unrealizedPnl:-20,whySummaryKo:"256 관찰"},{ticker:"NVDA",side:"sell",quantity:1,price:130,time:"2026-11-19T15:00:00Z",mode:"paper",strategy:"256",realizedPnl:10,unrealizedPnl:null,whySummaryKo:"일부 청산"}],{count:1,winRate:1,avgPnl:10});
  $("sampleBanner").hidden=false;}
function loadLive(){Promise.all([api("/api/macro"),api("/api/signals/stats"),api("/api/signals/recent"),api("/api/journal"),api("/api/journal/stats")]).then(function(all){renderMacro(all[0]);renderHits(all[1]);renderSignals(all[2].signals||[]);renderJournal((all[3].trades||[]),all[4]);}).catch(function(e){$("regimeText").textContent=e.message;});}
fetch("/health").then(function(r){return r.json();}).then(function(h){var bits=["모드 "+esc(h.tradingMode),h.halted?"정지":"정지 아님",h.liveTrading?"실거래 켜짐":"실거래 꺼짐",h.tradeExecution?"주문 가능":"주문 불가"]; $("st").textContent=bits.join(" · "); $("pills").innerHTML=bits.map(function(b){return '<span class="pill">'+b+'</span>';}).join("");}).catch(function(){$("st").textContent="서버에 연결하지 못함";});
if(/[?&]sample=1/.test(location.search))sample(); else if(key())loadLive();
$("keySave").onclick=function(){try{sessionStorage.setItem("tisReadKey",$("key").value.trim());}catch(e){} $("key").value=""; $("keyMsg").textContent="확인 중…"; $("sampleBanner").hidden=true; api("/api/tis5/rules").then(function(){$("keyMsg").innerHTML='<span class="ok">읽기 키 확인됨</span>'; loadLive();}).catch(function(e){$("keyMsg").innerHTML='<span class="bad">'+esc(e.message)+'</span>';});};
$("keyClear").onclick=function(){try{sessionStorage.removeItem("tisReadKey");}catch(e){} $("keyMsg").textContent="지웠습니다";};
if(key()&&!(/[?&]sample=1/.test(location.search)))$("keyMsg").innerHTML='<span class="ok">이 탭에 읽기 키가 있습니다</span>';
$("evalBtn").onclick=function(){var list=syms("evalSyms"); if(!list.length)return; var rows=[]; $("evalOut").innerHTML=""; $("evalMsg").textContent="0/"+list.length;
  list.reduce(function(p,s,i){return p.then(function(){return api("/api/tis5/evaluate",{symbol:s,refresh:true}).then(function(j){var sm=j.summary||{}; var why=(j.why||[]).map(function(w){return w.summaryKo;}).filter(Boolean).join(" "); rows.push([esc(s),cell(sm.legacyScore&&sm.legacyScore.score),q(sm.legacyScore&&sm.legacyScore.quality),cell(sm.alpha&&sm.alpha.status),cell(sm.reversal256&&sm.reversal256.signal),esc(why)]);}).catch(function(e){rows.push([esc(s),'<span class="bad">'+esc(e.message)+'</span>',"","","",""]);}).then(function(){$("evalMsg").textContent=(i+1)+"/"+list.length; $("evalOut").innerHTML=table(["종목","TIS","품질","알파","256","이유"],rows);});});},Promise.resolve());};
$("scanBtn").onclick=function(){var list=syms("scanSyms"); if(!list.length)return; $("scanMsg").textContent="스캔 중…"; api("/api/scan/256",{symbols:list,refresh:true}).then(function(j){$("scanMsg").textContent="품질: "+(j.quality||""); var rows=(j.results||[]).map(function(r){return [esc(r.symbol),cell(r.signal),q(r.quality),esc((r.why&&r.why.summaryKo)||""),cell((r.missing||[]).join(", "))];}); $("scanOut").innerHTML=table(["종목","신호","품질","이유","부족한 자료"],rows);}).catch(function(e){$("scanMsg").innerHTML='<span class="bad">'+esc(e.message)+'</span>';});};
$("expBtn").onclick=function(){var lines=$("hold").value.split(/\\n/).map(function(l){return l.trim();}).filter(Boolean); var h=[]; lines.forEach(function(l){var p=l.split(/[,\\t]/).map(function(x){return x.trim();}); if(!p[0]||!/^[A-Za-z0-9.^]+$/.test(p[0]))return; var mv=Number(String(p[1]||"").replace(/[^0-9.-]/g,"")); h.push({ticker:p[0].toUpperCase(),marketValueKrw:isFinite(mv)&&p[1]?mv:null,leverageFactor:p[2]?Number(p[2]):null,underlyingSymbol:p[3]?p[3].toUpperCase():undefined});}); if(!h.length){$("expMsg").textContent="종목을 넣어 주세요";return;} $("expMsg").textContent=h.length+"종목 계산 중…";
  api("/api/tis5/portfolio/exposure",{holdings:h,expectedHoldings:h.length}).then(function(j){$("expMsg").textContent=""; var list=j.underlyingGroups||[]; var rows=list.map(function(r){return [esc(r.underlyingSymbol),cell(r.netExposureKrw),cell(r.grossExposureKrw),esc((r.holdings||[]).join(", "))];}); var sum=["품질 "+cell(j.quality),"측정 "+cell(j.measuredHoldings),"미측정 "+cell(j.unmeasuredHoldings),"순노출 "+cell(j.netExposureKrw)]; $("expOut").innerHTML=table(["기초자산","순노출","총노출","종목"],rows)+'<p class="note">'+sum.join(" · ")+'</p>';}).catch(function(e){$("expMsg").innerHTML='<span class="bad">'+esc(e.message)+'</span>';});};
})();
</script></body></html>`;

export function dashboardResponse(): Response {
  return new Response(DASHBOARD_HTML, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "x-robots-tag": "noindex, nofollow",
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer",
      "content-security-policy": "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; form-action 'none'; frame-ancestors 'none'; base-uri 'none'",
    },
  });
}
