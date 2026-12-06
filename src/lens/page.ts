// AI 렌즈 화면 (보기 전용, 2026-12-06, owner: claude). 주문·잔고 기능은 없다.
// 코인 4시간봉 LONG/SHORT 점수·판단·과거 검증을 휴대폰에서 본다. 시세 분석은 키 없이, 모의 기록 목록만 읽기 키(대시보드와 같은 localStorage tisReadKey).
// 주의: TS 템플릿 문자열이라 스크립트에서 백틱과 달러-중괄호를 쓰지 않는다. 화면에는 textContent로만 넣는다.
export const LENS_HTML = `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>AI 렌즈 · TIS</title>
<style>
:root{--bg:#0d1117;--panel:#161b22;--line:#2a313c;--ink:#e6edf3;--muted:#8b949e;--long:#3fb950;--short:#f85149;--wait:#e3b341}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font-family:-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif;line-height:1.5}
.num{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-variant-numeric:tabular-nums}
header{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:12px 14px;border-bottom:1px solid var(--line)}
h1{font-size:17px;margin:0}.sub{font-size:12px;color:var(--muted)}a{color:var(--muted);font-size:13px}
main{max-width:860px;margin:0 auto;padding:12px 14px 40px}
.row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:12px}
button{background:var(--panel);color:var(--ink);border:1px solid var(--line);border-radius:8px;padding:8px 12px;font:inherit;font-size:14px;cursor:pointer;min-height:40px}
button.on{border-color:var(--ink)}
select,input{background:var(--panel);color:var(--ink);border:1px solid var(--line);border-radius:8px;padding:8px;font:inherit;font-size:14px;min-height:40px}
.card{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:12px 14px;margin-bottom:12px}
.top{display:flex;justify-content:space-between;align-items:baseline;gap:8px}
.sym{font-size:18px;font-weight:700}.dec{font-weight:800;font-size:18px}
.LONG{color:var(--long)}.SHORT{color:var(--short)}.WAIT,.SKIP{color:var(--wait)}
.bars{display:grid;grid-template-columns:52px 1fr 36px;gap:6px;align-items:center;font-size:13px;margin:8px 0}
.bar{height:8px;background:#21262d;border-radius:4px;overflow:hidden}.bar i{display:block;height:100%}
.kv{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:4px 12px;font-size:13px;color:var(--muted)}.kv b{color:var(--ink);font-weight:600}
.note{font-size:12px;color:var(--muted)}
table{width:100%;border-collapse:collapse;font-size:12px}td,th{padding:4px 6px;border-bottom:1px solid var(--line);text-align:right}td:first-child,th:first-child{text-align:left}
.err{color:var(--short)}
</style></head><body>
<header><div><h1>AI 렌즈</h1><div class="sub">코인 4시간봉 · 확정봉 기준 LONG / SHORT / WAIT</div></div><div><a href="/">대시보드</a></div></header>
<main>
<div class="row" id="tfs"><button data-tf="4h" class="on">4시간봉</button><button data-tf="1h">1시간봉</button><button data-tf="1d">일봉</button><button id="reload">새로 보기</button></div>
<div id="list"><p class="note">불러오는 중…</p></div>
<div class="card"><div class="top"><b>과거 검증</b><span class="note">약 3,000봉 리플레이</span></div>
<div class="row" style="margin-top:8px"><button data-bt="BTCUSDT">BTC</button><button data-bt="ETHUSDT">ETH</button><button data-bt="SOLUSDT">SOL</button></div>
<div id="bt" class="note">종목을 누르면 과거 신호를 한 봉씩 진행해 성적을 계산합니다(처음엔 10초쯤 걸릴 수 있어요).</div></div>
<div class="card"><div class="top"><b>규칙 vs AI 판단 비교</b><span class="note">무료 AI · 읽기 키 필요</span></div>
<div class="row" style="margin-top:8px">
<select id="cs" aria-label="종목"><option>BTCUSDT</option><option>ETHUSDT</option><option>SOLUSDT</option></select>
<input id="cf" type="date" aria-label="시작일" value="2026-11-01"><input id="ct" type="date" aria-label="종료일" value="2026-11-17">
<select id="cm" aria-label="설정"><option value="original">원본 설정(상위 시간대 중립)</option><option value="tis">TIS 설정(일봉 바이어스)</option></select>
<button id="cgo">비교하기</button></div>
<div id="cmpLatest" class="note">저장된 비교 결과 불러오는 중…</div>
<div class="note" style="margin-top:10px">직접 기간을 바꿔 비교하려면(읽기 키 필요):</div>
<div id="cmp" class="note">원본 게시물(11월 1~17일, +9.01R)과 같은 조건으로 규칙 판단과 AI 판단의 성적을 나란히 봅니다. 처음엔 셋업마다 AI를 불러 30초쯤 걸릴 수 있어요.</div></div>
<p class="note">참고용 분석입니다. 매수·매도 결정과 주문은 사장님이 합니다. 계산식은 TradingView 지표 "AI Agent Lens"(MIT)를 서버로 옮긴 것입니다.</p>
</main>
<script>
var st={tf:"4h"};
function $(id){return document.getElementById(id);}
function el(tag,cls,text){var e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=String(text);return e;}
function fmt(v,d){if(v==null||!isFinite(v))return "측정 안 됨";var n=Number(v);var dd=d==null?(Math.abs(n)>=100?1:4):d;return n.toLocaleString("ko-KR",{maximumFractionDigits:dd});}
var KO={LONG:"롱 후보",SHORT:"숏 후보",WAIT:"대기",SKIP:"건너뜀"};
var REG={TREND_UP:"상승 추세",TREND_DOWN:"하락 추세",RANGE:"횡보",HIGH_VOLATILITY:"변동성 극단"};
function getJson(path){return fetch(path).then(function(r){return r.json().then(function(j){if(!r.ok)throw new Error((j&&j.error)||("HTTP "+r.status));return j;});});}
function scoreRow(label,v,color){var w=el("div","bars");w.appendChild(el("span",null,label));var b=el("div","bar");var i=el("i");i.style.width=Math.max(0,Math.min(100,v||0))+"%";i.style.background=color;b.appendChild(i);w.appendChild(b);w.appendChild(el("span","num",v==null?"-":v));return w;}
function kv(box,k,v){var d=el("div");d.appendChild(document.createTextNode(k+" "));d.appendChild(el("b","num",v));box.appendChild(d);}
function card(it){
  var c=el("div","card");var p=it.packet;
  var top=el("div","top");top.appendChild(el("span","sym",it.symbol.replace("USDT","")));
  if(!p){top.appendChild(el("span","err","시세를 못 받음"));c.appendChild(top);c.appendChild(el("div","note",(it.missing||[]).join(", ")));return c;}
  var d=p.decision||{};top.appendChild(el("span","dec "+(d.decision||"WAIT"),KO[d.decision]||d.decision));c.appendChild(top);
  c.appendChild(el("div","note",new Date(p.time).toLocaleString("ko-KR")+" 봉 · "+(REG[p.regime]||"준비 중")+" · 상위(일봉) "+p.htf_bias));
  c.appendChild(scoreRow("LONG",p.scores.long,"var(--long)"));c.appendChild(scoreRow("SHORT",p.scores.short,"var(--short)"));
  var box=el("div","kv");kv(box,"종가",fmt(p.close));kv(box,"RSI",fmt(p.context.rsi,1));kv(box,"ADX",fmt(p.context.adx,1));kv(box,"거래량 배수",fmt(p.context.rel_volume,2));c.appendChild(box);
  if(d.decision==="LONG"||d.decision==="SHORT"){var t=el("div","kv");t.style.marginTop="8px";kv(t,"진입",fmt(d.entry));kv(t,"손절",fmt(d.stop));kv(t,"목표1",fmt(d.target1));kv(t,"목표2",fmt(d.target2));kv(t,"신뢰도",d.confidence);if(d.positionSizeUnits!=null)kv(t,"수량(계좌 1,000달러·위험 1%)",fmt(d.positionSizeUnits,4));c.appendChild(t);}
  var why=(d.reasons||[]).concat(d.concerns||[]);if(d.missing)why.push(d.missing);if(why.length)c.appendChild(el("div","note",why.join(" · ")));
  if(p.trade&&p.trade.side!=="NONE")c.appendChild(el("div","note","지표 추적 중: "+p.trade.side+" "+p.trade.status+" (진입 "+fmt(p.trade.entry)+")"));
  if(it.recentSetups&&it.recentSetups.length){var tb=el("table");var h=el("tr");["최근 셋업","판단","진입","손절"].forEach(function(x){h.appendChild(el("th",null,x));});tb.appendChild(h);
    it.recentSetups.slice().reverse().forEach(function(s){var r=el("tr");r.appendChild(el("td",null,new Date(s.time).toLocaleDateString("ko-KR")+" "+(s.event==="LONG_SETUP"?"롱":"숏")));r.appendChild(el("td",s.decision,KO[s.decision]||s.decision));r.appendChild(el("td","num",fmt(s.entry)));r.appendChild(el("td","num",fmt(s.stop)));tb.appendChild(r);});
    var wrap=el("div");wrap.style.marginTop="8px";wrap.appendChild(tb);c.appendChild(wrap);}
  return c;
}
function load(){var list=$("list");list.textContent="";list.appendChild(el("p","note","불러오는 중…"));
  getJson("/api/lens?tf="+st.tf).then(function(j){list.textContent="";(j.items||[]).forEach(function(it){list.appendChild(card(it));});if(!(j.items||[]).length)list.appendChild(el("p","note","표시할 종목이 없습니다."));})
  .catch(function(e){list.textContent="";list.appendChild(el("p","err","불러오지 못했습니다: "+e.message+" — 잠시 뒤 [새로 보기]를 눌러 주세요."));});}
function bt(sym){var box=$("bt");box.textContent="계산 중… (처음엔 10초쯤)";
  getJson("/api/lens/backtest?symbol="+sym+"&tf="+st.tf).then(function(j){box.textContent="";var b=j.backtest;
    if(!b){box.appendChild(el("span","err","시세가 부족해 계산하지 못했습니다: "+(j.missing||[]).join(", ")));return;}
    box.appendChild(el("div","note",sym+" · "+new Date(b.from).toLocaleDateString("ko-KR")+" ~ "+new Date(b.to).toLocaleDateString("ko-KR")+" · 셋업 "+b.setups+"번 (롱 "+b.decisions.LONG+" · 숏 "+b.decisions.SHORT+" · 건너뜀 "+b.decisions.SKIP+")"));
    var tb=el("table");var h=el("tr");["관리 방식","거래","승률","합계 R","수수료 뺀 R","최대 낙폭 R"].forEach(function(x){h.appendChild(el("th",null,x));});tb.appendChild(h);
    [["halfAtT1","목표1 절반 익절"],["indicator","목표2·손절 전량"]].forEach(function(m){var s=b.results[m[0]];var r=el("tr");r.appendChild(el("td",null,m[1]));[s.closed,s.winRate==null?"-":s.winRate+"%",s.totalR,s.totalNetR,s.maxDrawdownR].forEach(function(v){r.appendChild(el("td","num",v==null?"-":v));});tb.appendChild(r);});
    box.appendChild(tb);box.appendChild(el("div","note",b.note));})
  .catch(function(e){box.textContent="";box.appendChild(el("span","err","계산하지 못했습니다: "+e.message));});}
document.querySelectorAll("[data-tf]").forEach(function(b){b.addEventListener("click",function(){st.tf=b.getAttribute("data-tf");document.querySelectorAll("[data-tf]").forEach(function(x){x.classList.toggle("on",x===b);});load();});});
document.querySelectorAll("[data-bt]").forEach(function(b){b.addEventListener("click",function(){bt(b.getAttribute("data-bt"));});});
$("reload").addEventListener("click",load);
function readKey(){try{return localStorage.getItem("tisReadKey")||"";}catch(e){return "";}}
function cmp(){var box=$("cmp");var k=readKey();
  if(!k){box.textContent="";box.appendChild(el("span","err","읽기 키가 없습니다. 대시보드(/)에서 읽기 키를 한 번 저장한 뒤 다시 눌러 주세요."));return;}
  box.textContent="AI 판단 불러오는 중… (처음엔 30초쯤)";
  var q="/api/lens/compare?symbol="+$("cs").value+"&tf="+st.tf+"&mode="+$("cm").value+"&from="+$("cf").value+"&to="+$("ct").value;
  fetch(q,{headers:{authorization:"Bearer "+k}}).then(function(r){return r.json().then(function(j){if(!r.ok)throw new Error(r.status===401?"읽기 키가 맞지 않습니다":((j&&j.error)||("HTTP "+r.status)));return j;});}).then(function(j){
    box.textContent="";var c=j.compare;if(!c){box.appendChild(el("span","err","시세가 부족합니다: "+(j.missing||[]).join(", ")));return;}
    box.appendChild(el("div","note","셋업 "+c.setups+"번 · AI 답 "+c.aiAnswered+"번"+(c.aiCapped?" (한 번에 40번까지만 물음 — 다시 누르면 이어서)":"")+(j.aiAvailable?"":" · AI 연결 없음")));
    var tb=el("table");var h=el("tr");["판단","관리 방식","거래","승률","합계 R","수수료 뺀 R"].forEach(function(x){h.appendChild(el("th",null,x));});tb.appendChild(h);
    [["규칙",c.rule],["AI",c.ai]].forEach(function(p){if(!p[1])return;[["halfAtT1","목표1 절반"],["indicator","전량"]].forEach(function(m){var s=p[1][m[0]];var r=el("tr");r.appendChild(el("td",null,p[0]));r.appendChild(el("td",null,m[1]));[s.closed,s.winRate==null?"-":s.winRate+"%",s.totalR,s.totalNetR].forEach(function(v){r.appendChild(el("td","num",v==null?"-":v));});tb.appendChild(r);});});
    box.appendChild(tb);
    var t2=el("table");var h2=el("tr");["셋업","규칙","AI","AI 이유"].forEach(function(x){h2.appendChild(el("th",null,x));});t2.appendChild(h2);
    (c.rows||[]).forEach(function(rw){var r=el("tr");r.appendChild(el("td",null,new Date(rw.time).toLocaleString("ko-KR")+" "+(rw.event==="LONG_SETUP"?"롱":"숏")));r.appendChild(el("td",rw.rule.decision,KO[rw.rule.decision]||rw.rule.decision));r.appendChild(el("td",rw.ai?rw.ai.decision:"",rw.ai?(KO[rw.ai.decision]||rw.ai.decision):"답 없음"));var why=rw.ai?(rw.ai.reasons||[]).concat(rw.ai.concerns||[]).join(" · "):"";var td=el("td",null,why);td.style.textAlign="left";r.appendChild(td);t2.appendChild(r);});
    var wrap=el("div");wrap.style.marginTop="8px";wrap.appendChild(t2);box.appendChild(wrap);box.appendChild(el("div","note",c.note));
  }).catch(function(e){box.textContent="";box.appendChild(el("span","err","비교하지 못했습니다: "+e.message));});}
$("cgo").addEventListener("click",cmp);
function sumTable(rows){var tb=el("table");var h=el("tr");["종목","판단","거래","승률","합계 R(절반)","수수료 뺀 R(절반)","합계 R(전량)"].forEach(function(x){h.appendChild(el("th",null,x));});tb.appendChild(h);
  rows.forEach(function(r){var tr=el("tr");[r[0],r[1],r[2].halfAtT1.closed,r[2].halfAtT1.winRate==null?"-":r[2].halfAtT1.winRate+"%",r[2].halfAtT1.totalR,r[2].halfAtT1.totalNetR,r[2].indicator.totalR].forEach(function(v,i){tr.appendChild(el("td",i<2?null:"num",v==null?"-":v));});tb.appendChild(tr);});return tb;}
function latest(){var box=$("cmpLatest");getJson("/api/lens/compare/latest").then(function(j){box.textContent="";var rows=[];var info=[];
  (j.items||[]).forEach(function(it){var r=it.result;var c=r&&r.compare;if(!c){info.push(it.preset.symbol.replace("USDT","")+": 아직 계산 전");return;}var s=it.preset.symbol.replace("USDT","");rows.push([s,"규칙",c.rule]);if(c.ai)rows.push([s,"AI",c.ai]);info.push(s+": 셋업 "+c.setups+" · AI 답 "+c.aiAnswered+(r.aiAvailable?"":" (AI 연결 없음)")+" · "+new Date(it.at).toLocaleString("ko-KR"));});
  box.appendChild(el("div","note","원본 조건(11월 1~17일, 원본 설정) 자동 비교 — "+info.join(" / ")));if(rows.length)box.appendChild(sumTable(rows));})
  .catch(function(){box.textContent="저장된 비교 결과를 불러오지 못했습니다.";});}
latest();
load();
</script></body></html>`;

export function lensPageResponse(): Response {
  return new Response(LENS_HTML, {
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
