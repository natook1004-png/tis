// TIS 대시보드 (보기·분석 전용). 주문·잔고·정지 해제 버튼은 넣지 않는다.
// 읽기 키는 브라우저 탭(sessionStorage)에만 두고 Authorization 헤더로 보낸다. 서버·주소창에 남기지 않는다.
export const DASHBOARD_HTML = `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>TIS 대시보드</title>
<style>
:root{--ink:#1f2328;--muted:#5d6570;--line:#e3e6ea;--c:#1a3c6e;--bad:#b42318;--ok:#067647}
*{box-sizing:border-box}body{margin:0;font-family:-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif;background:#f6f7f9;color:var(--ink);line-height:1.55}
header{background:var(--c);color:#fff;padding:14px 18px;display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center}
header h1{font-size:18px;margin:0}header .st{font-size:13px;opacity:.9}
main{max-width:1080px;margin:0 auto;padding:16px}
section{background:#fff;border:1px solid var(--line);border-radius:12px;padding:16px;margin-bottom:14px}
h2{font-size:16px;margin:0 0 8px}p.note{color:var(--muted);font-size:13px;margin:4px 0 10px}
input,textarea,button{font:inherit}input,textarea{width:100%;padding:8px 10px;border:1px solid var(--line);border-radius:8px}
textarea{min-height:110px;font-family:ui-monospace,Consolas,monospace;font-size:13px}
button{background:var(--c);color:#fff;border:0;border-radius:8px;padding:8px 14px;cursor:pointer;margin-top:8px}button.sub{background:#eef1f6;color:var(--ink)}
.row{display:flex;gap:8px;flex-wrap:wrap}.row>*{flex:1;min-width:180px}
.tbl{overflow-x:auto}table{border-collapse:collapse;width:100%;font-size:13px}th,td{border-bottom:1px solid var(--line);padding:6px 8px;text-align:left;white-space:nowrap}th{background:#f6f7f9}
.um{color:var(--muted)}.bad{color:var(--bad)}.ok{color:var(--ok)}.msg{font-size:13px;margin-top:6px;min-height:18px}
a{color:var(--c)}
</style></head><body>
<header><h1>TIS 대시보드</h1><span class="st" id="st">서버 확인 중…</span></header>
<main>
<section><h2>읽기 키</h2><p class="note">Cloudflare에 넣은 TIS_READ_KEY를 입력하세요. 이 탭을 닫으면 지워집니다. 주문 기능은 이 화면에 없습니다.</p>
<div class="row"><input id="key" type="password" autocomplete="current-password" placeholder="읽기 키"><div style="flex:0 0 auto"><button id="keySave">저장</button> <button class="sub" id="keyClear">지우기</button></div></div><div class="msg" id="keyMsg"></div></section>

<section><h2>종목 평가 (TIS 점수 · 알파 · 256 반전)</h2><p class="note">티커를 쉼표로 넣으세요(최대 20개). 국내는 6자리 코드. 시세는 일봉을 새로 불러옵니다. 측정 못 한 값은 0이 아니라 "미측정"입니다.</p>
<input id="evalSyms" placeholder="예: NVDA, PLTR, 005930"><button id="evalBtn">평가</button><div class="msg" id="evalMsg"></div><div class="tbl" id="evalOut"></div></section>

<section><h2>256 반전 스캔</h2><p class="note">112·224·448일선 관찰 → 재돌파·거래량 확인. 잠정 임계값.</p>
<input id="scanSyms" placeholder="예: SOXL, TQQQ, NVDL"><button id="scanBtn">스캔</button><div class="msg" id="scanMsg"></div><div class="tbl" id="scanOut"></div></section>

<section><h2>보유 종목 → 기초자산 노출</h2><p class="note">한 줄에 한 종목: 티커, 평가금액(원), 레버리지 배수, 기초자산. 예) <code>NVDL, 3000000, 2, NVDA</code>. 첫 줄에 제목이 있으면 건너뜁니다.</p>
<textarea id="hold" placeholder="NVDL, 3000000, 2, NVDA&#10;SOXL, 2000000, 3, SOXX&#10;NVDA, 1500000, 1, NVDA"></textarea><button id="expBtn">노출 계산</button><div class="msg" id="expMsg"></div><div class="tbl" id="expOut"></div></section>

<section><h2>바로가기</h2><p class="note"><a href="/elliott">엘리엇 파동 후보(주식·코인 차트)</a> · <a href="https://formula-workshop.map2017-eea.workers.dev/" target="_blank" rel="noopener">수식공방(영웅문·트레이딩뷰 조건식)</a> · <a href="/health" target="_blank" rel="noopener">서버 상태 원문</a></p></section>
</main>
<script>
(function(){
var $=function(id){return document.getElementById(id);};
function key(){try{return sessionStorage.getItem("tisReadKey")||"";}catch(e){return "";}}
function esc(v){return String(v==null?"":v).replace(/[&<>"]/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;","\\"":"&quot;"}[c];});}
function cell(v){if(v===null||v===undefined||v==="")return '<span class="um">미측정</span>'; if(typeof v==="object")return esc(JSON.stringify(v)).slice(0,160); return esc(v);}
function q(v){return v==="MEASURED"?'<span class="ok">측정</span>':v==="PARTIAL"?'<span>일부</span>':'<span class="um">'+esc(v||"미측정")+'</span>';}
function api(path,body){if(!key())return Promise.reject(new Error("읽기 키를 먼저 저장하세요"));return fetch(path,{method:body?"POST":"GET",headers:Object.assign({authorization:"Bearer "+key()},body?{"content-type":"application/json"}:{}),body:body?JSON.stringify(body):undefined}).then(function(r){return r.json().then(function(j){if(!r.ok)throw new Error(j.error==="AUTH_FAILED"?"읽기 키가 맞지 않습니다":j.error==="KEYS_NOT_CONFIGURED"?"서버에 키가 아직 없습니다":(j.error||("오류 "+r.status)));return j;});});}
function syms(id){return $(id).value.split(/[,\\s]+/).map(function(s){return s.trim().toUpperCase();}).filter(Boolean).slice(0,20);}
fetch("/health").then(function(r){return r.json();}).then(function(h){$("st").innerHTML="모드 "+esc(h.tradingMode)+" · "+(h.halted?"정지("+esc(h.haltReason||"")+")":"정지 아님")+" · 실거래 "+(h.liveTrading?'<b>켜짐</b>':"꺼짐")+" · 주문 "+(h.tradeExecution?'<b>가능</b>':"불가");}).catch(function(){$("st").textContent="서버에 연결하지 못함";});
$("keySave").onclick=function(){try{sessionStorage.setItem("tisReadKey",$("key").value.trim());}catch(e){} $("key").value=""; $("keyMsg").textContent="확인 중…"; api("/api/tis5/rules").then(function(){$("keyMsg").innerHTML='<span class="ok">읽기 키 확인됨</span>';}).catch(function(e){$("keyMsg").innerHTML='<span class="bad">'+esc(e.message)+'</span>';});};
$("keyClear").onclick=function(){try{sessionStorage.removeItem("tisReadKey");}catch(e){} $("keyMsg").textContent="지웠습니다";};
if(key())$("keyMsg").innerHTML='<span class="ok">이 탭에 읽기 키가 있습니다</span>';
$("evalBtn").onclick=function(){var list=syms("evalSyms"); if(!list.length)return; var rows=[]; $("evalOut").innerHTML=""; $("evalMsg").textContent="0/"+list.length+" 평가 중…";
  list.reduce(function(p,s,i){return p.then(function(){return api("/api/tis5/evaluate",{symbol:s,refresh:true}).then(function(j){var sm=j.summary||{};rows.push('<tr><td>'+esc(s)+'</td><td>'+cell(sm.legacyScore&&sm.legacyScore.score)+'</td><td>'+q(sm.legacyScore&&sm.legacyScore.quality)+'</td><td>'+cell(sm.alpha&&sm.alpha.status)+'</td><td>'+cell(sm.alpha&&sm.alpha.score)+'</td><td>'+cell(sm.reversal256&&sm.reversal256.signal)+'</td><td>'+q(sm.reversal256&&sm.reversal256.quality)+'</td></tr>');}).catch(function(e){rows.push('<tr><td>'+esc(s)+'</td><td colspan="6" class="bad">'+esc(e.message)+'</td></tr>');}).then(function(){$("evalMsg").textContent=(i+1)+"/"+list.length+" 완료"; $("evalOut").innerHTML='<table><tr><th>종목</th><th>TIS 점수</th><th>품질</th><th>알파 상태</th><th>알파 점수</th><th>256 신호</th><th>256 품질</th></tr>'+rows.join("")+'</table>';});});},Promise.resolve());};
$("scanBtn").onclick=function(){var list=syms("scanSyms"); if(!list.length)return; $("scanMsg").textContent="스캔 중…"; api("/api/scan/256",{symbols:list,refresh:true}).then(function(j){$("scanMsg").textContent="품질: "+(j.quality||"");$("scanOut").innerHTML='<table><tr><th>종목</th><th>신호</th><th>품질</th><th>부족한 자료</th></tr>'+(j.results||[]).map(function(r){return '<tr><td>'+esc(r.symbol)+'</td><td>'+cell(r.signal)+'</td><td>'+q(r.quality)+'</td><td>'+cell((r.missing||[]).join(", "))+'</td></tr>';}).join("")+'</table>';}).catch(function(e){$("scanMsg").innerHTML='<span class="bad">'+esc(e.message)+'</span>';});};
$("expBtn").onclick=function(){var lines=$("hold").value.split(/\\n/).map(function(l){return l.trim();}).filter(Boolean); var h=[]; lines.forEach(function(l){var p=l.split(/[,\\t]/).map(function(x){return x.trim();}); if(!p[0]||!/^[A-Za-z0-9.]+$/.test(p[0]))return; var mv=Number(String(p[1]||"").replace(/[^0-9.-]/g,"")); h.push({ticker:p[0].toUpperCase(),marketValueKrw:isFinite(mv)&&p[1]?mv:null,leverageFactor:p[2]?Number(p[2]):null,underlyingSymbol:p[3]?p[3].toUpperCase():undefined});}); if(!h.length){$("expMsg").textContent="종목을 넣어 주세요";return;} $("expMsg").textContent=h.length+"종목 계산 중…";
  api("/api/tis5/portfolio/exposure",{holdings:h,expectedHoldings:h.length}).then(function(j){$("expMsg").textContent="";var list=j.underlyingGroups||null; var html=""; if(Array.isArray(list)&&list.length){var ks=Object.keys(list[0]).slice(0,7); html='<table><tr>'+ks.map(function(k){return '<th>'+esc(k)+'</th>';}).join("")+'</tr>'+list.map(function(r){return '<tr>'+ks.map(function(k){return '<td>'+cell(r[k])+'</td>';}).join("")+'</tr>';}).join("")+'</table>';} var rest=['quality','inputHoldings','measuredHoldings','unmeasuredHoldings','totalPortfolioValueKrw','grossExposureKrw','netExposureKrw','portfolioLeverageMultiple','unverifiedMappingCount'].filter(function(k){return k in j;}); html+='<table style="margin-top:8px">'+rest.map(function(k){return '<tr><th>'+esc(k)+'</th><td>'+cell(j[k])+'</td></tr>';}).join("")+'</table>'; $("expOut").innerHTML=html;}).catch(function(e){$("expMsg").innerHTML='<span class="bad">'+esc(e.message)+'</span>';});};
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
