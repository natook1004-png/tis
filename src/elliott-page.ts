// 엘리엇 파동 후보 화면 (보기·분석 전용). 주문·잔고 기능은 넣지 않는다.
// 화면 구성(왼쪽 관심 종목 + 오른쪽 주·대안 카운트 카드 + 차트 위 파동선)은 Grok 초안(엘리엇 보드)을 참고했다.
// 시세는 실제 일봉(/api/elliott)만 쓴다. 읽기 키는 대시보드와 같은 이 브라우저 저장(localStorage tisReadKey)이다.
// 예전 탭 저장(sessionStorage)이 있으면 한 번 옮긴다. 401이면 지우고 다시 묻는다. 429이면 키를 둔다.
// 주의: 아래 HTML은 TS 템플릿 문자열이라 스크립트에서 백틱과 달러-중괄호를 쓰지 않는다.
export const ELLIOTT_HTML = `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>엘리엇 파동 후보 · TIS</title>
<style>
:root{--bg:#0d1117;--panel:#161b22;--panel2:#1c2330;--line:#2a313c;--ink:#e6edf3;--muted:#8b949e;--wave:#e3b341;--alt:#8b949e;--up:#f0524f;--dn:#4c8df6;--bad:#f85149;--ok:#3fb950}
body.global{--up:#3fb950;--dn:#f85149}
*{box-sizing:border-box}html,body{margin:0;background:var(--bg);color:var(--ink);font-family:-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif;line-height:1.5}
.num{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-variant-numeric:tabular-nums}
header{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 16px;border-bottom:1px solid var(--line)}
header h1{font-size:17px;margin:0}header .sub{font-size:12px;color:var(--muted)}
header a{color:var(--muted);font-size:13px;text-decoration:none;margin-right:10px}
.seg{display:inline-flex;border:1px solid var(--line);border-radius:8px;overflow:hidden}.seg button{background:none;border:0;color:var(--muted);padding:6px 10px;font:inherit;font-size:13px;cursor:pointer}.seg button.on{background:var(--panel2);color:var(--ink)}
.wrap{display:grid;grid-template-columns:290px 1fr;min-height:calc(100vh - 57px)}
aside{border-right:1px solid var(--line);padding:12px;overflow:auto;max-height:calc(100vh - 57px)}
main{padding:14px 16px;min-width:0}
input,button{font:inherit}
.in{width:100%;background:var(--panel);border:1px solid var(--line);color:var(--ink);border-radius:8px;padding:9px 10px}
.btn{background:var(--panel2);border:1px solid var(--line);color:var(--ink);border-radius:8px;padding:7px 12px;cursor:pointer;font-size:13px}.btn.on{border-color:var(--wave);color:var(--wave)}
.btn:focus-visible,.item:focus-visible,.card:focus-visible{outline:2px solid var(--wave);outline-offset:2px}
.tabs{display:flex;gap:6px;margin:10px 0 6px;flex-wrap:wrap}
.hint{font-size:12px;color:var(--muted);margin:4px 0 8px}
.item{display:block;width:100%;text-align:left;background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:9px 10px;margin-bottom:8px;color:var(--ink);cursor:pointer}
.item.on{border-color:var(--ink)}.item .r1{display:flex;justify-content:space-between;gap:6px}.item .nm{font-size:12px;color:var(--muted)}.item .st{font-size:12px;display:flex;justify-content:space-between;margin-top:2px}
.item .x{color:var(--muted);font-size:14px;padding:0 4px;margin-left:4px}.item .x:hover{color:var(--bad)}
.up{color:var(--up)}.dn{color:var(--dn)}.mut{color:var(--muted)}.bad{color:var(--bad)}.ok{color:var(--ok)}
.top{display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap}
.top h2{margin:2px 0;font-size:20px}.price{font-size:24px;text-align:right}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;margin:12px 0}
.card{background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:10px 12px;cursor:pointer;text-align:left;color:var(--ink)}
.card.on{border-color:var(--wave);background:var(--panel2)}.card .k{font-size:12px;color:var(--muted);display:flex;justify-content:space-between}.card b{display:block;margin:3px 0}
.bar{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:10px}
.chart{background:var(--panel);border:1px solid var(--line);border-radius:10px;position:relative;overflow:hidden}
.chart svg{display:block;width:100%;height:auto;touch-action:pan-y}
.tip{position:absolute;pointer-events:none;background:#000c;border:1px solid var(--line);border-radius:6px;padding:4px 7px;font-size:12px;display:none;white-space:nowrap}
.grid2{display:grid;grid-template-columns:1.4fr 1fr;gap:10px;margin-top:12px}
.box{background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:10px 12px}
.box h3{font-size:14px;margin:0 0 6px}
table{border-collapse:collapse;width:100%;font-size:13px}td,th{padding:5px 4px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top}th{color:var(--muted);font-weight:500}td.n{text-align:right;white-space:nowrap}
.pill{display:inline-block;white-space:nowrap;font-size:11px;padding:1px 6px;border-radius:99px;border:1px solid var(--line)}
.pill.pass{color:var(--ok);border-color:#3fb95066}.pill.fail{color:var(--bad);border-color:#f8514966}.pill.guide{color:var(--muted)}
.note{font-size:12px;color:var(--muted);margin-top:10px}
.keybox{background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:12px;margin-bottom:12px}
.keyform{display:flex;gap:8px;align-items:center}
.keyform .in{flex:1 1 160px;min-width:0}
.text-btn{appearance:none;border:0;background:transparent;color:var(--muted);font:inherit;font-size:12px;line-height:1.4;text-decoration:underline;text-underline-offset:3px;padding:2px 0;min-height:32px;cursor:pointer}
.text-btn:hover{color:var(--ink)}
#keyBox[hidden],#keyForm[hidden],#keyClear[hidden]{display:none !important}
.empty{padding:40px 16px;text-align:center;color:var(--muted)}
@media(max-width:820px){.wrap{grid-template-columns:1fr}aside{border-right:0;border-bottom:1px solid var(--line);max-height:none}#list{display:flex;gap:8px;overflow-x:auto}#list .grp{display:none}#list .item{min-width:170px;margin:0}.grid2{grid-template-columns:1fr}.price{font-size:20px}}
</style></head><body>
<header><div><h1>엘리엇 파동 후보</h1><div class="sub">주식 · 코인 일봉 · 보기 전용(주문 없음)</div></div>
<div><a href="/">← TIS 대시보드</a><span class="seg" role="group" aria-label="색 기준"><button id="cKr" class="on">한국식</button><button id="cGl">글로벌</button></span></div></header>
<div class="wrap">
<aside>
<form id="addForm"><input id="add" class="in" placeholder="종목 추가: BTC-USD, 005930, NVDA" aria-label="종목 추가" autocomplete="off"></form>
<div class="tabs" id="tabs"><button class="btn on" data-f="all">전체</button><button class="btn" data-f="coin">코인</button><button class="btn" data-f="kr">한국</button><button class="btn" data-f="us">미국</button></div>
<div class="hint" id="listHint">관심 종목은 이 브라우저에만 저장됩니다.</div>
<div id="list"></div>
</aside>
<main>
<div class="keybox" id="keyBox" hidden><b>읽기 키</b><div class="hint" id="keyHint">[새로 받기](캐시를 건너뛰고 시세를 다시 받기)에만 필요합니다. 평소 보기는 키 없이 됩니다. 이 브라우저에 저장돼요.</div>
<form id="keyForm" class="keyform"><input id="key" class="in" type="password" autocomplete="current-password" placeholder="읽기 키" aria-label="읽기 키"><button class="btn" type="submit">저장</button></form>
<button type="button" class="text-btn" id="keyClear" hidden>키 지우기</button><div class="hint" id="keyMsg"></div></div>
<div id="view"><div class="empty">왼쪽에서 종목을 고르세요.</div></div>
</main></div>
<script>
(function(){
var $=function(id){return document.getElementById(id);};
var NAMES={"BTC-USD":"비트코인","ETH-USD":"이더리움","SOL-USD":"솔라나","XRP-USD":"엑스알피","005930":"삼성전자","000660":"SK하이닉스","^KS11":"코스피","NVDA":"엔비디아","TSLA":"테슬라","QQQ":"나스닥100 ETF","^IXIC":"나스닥 종합"};
var DEFAULT=["BTC-USD","ETH-USD","SOL-USD","XRP-USD","005930","000660","^KS11","NVDA","TSLA","QQQ"];
var st={watch:load("tisElliottWatch",DEFAULT),filter:"all",sel:null,days:365,cand:0,show:{wave:true,lv:true,vol:true,zig:false},data:{},busy:{}};
function load(k,d){try{var v=JSON.parse(localStorage.getItem(k)||"null");return Array.isArray(v)&&v.length?v:d.slice();}catch(e){return d.slice();}}
function save(){try{localStorage.setItem("tisElliottWatch",JSON.stringify(st.watch));}catch(e){}}
var READ_KEY="tisReadKey";
function storageGet(store){try{return store.getItem(READ_KEY)||"";}catch(e){return "";}}
function storageSet(store,value){try{store.setItem(READ_KEY,value);}catch(e){}}
function storageDrop(store){try{store.removeItem(READ_KEY);}catch(e){}}
function migrateReadKey(){var saved=storageGet(localStorage);var old=storageGet(sessionStorage);if(!saved&&old){storageSet(localStorage,old);saved=storageGet(localStorage);}if(old&&saved)storageDrop(sessionStorage);}
function key(){return storageGet(localStorage);}
function forgetKey(){storageDrop(localStorage);storageDrop(sessionStorage);}
function showSavedKey(){$("keyBox").hidden=false;$("keyForm").hidden=true;$("keyClear").hidden=false;$("key").value="";$("keyMsg").className="hint ok";$("keyMsg").textContent="이 브라우저에 읽기 키가 있습니다";}
function showKeyForm(){$("keyBox").hidden=false;$("keyForm").hidden=false;$("keyClear").hidden=true;}
function promptKey(msg){showKeyForm();$("keyMsg").className="hint bad";$("keyMsg").textContent=msg||"";try{$("key").focus();}catch(e){}}
function esc(v){return String(v==null?"":v).replace(/[&<>"]/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;","\\"":"&quot;"}[c];});}
function mkt(s){if(/-USD$|-KRW$|-USDT$/.test(s))return "coin";if(/^[0-9]{6}/.test(s)||/^\\^KS|^\\^KQ/.test(s))return "kr";return "us";}
function cur(s){return mkt(s)==="kr"?"KRW":"USD";}
function fmt(n,s){if(n==null||!isFinite(n))return "—";var a=Math.abs(n),d=cur(s)==="KRW"?0:a>=1000?0:a>=1?2:4;return n.toLocaleString(cur(s)==="KRW"?"ko-KR":"en-US",{minimumFractionDigits:d,maximumFractionDigits:d});}
function pct(n){return n==null||!isFinite(n)?"—":(n>0?"+":"")+(n*100).toFixed(2)+"%";}
function api(sym,refresh){var k=key();if(refresh&&!k){var nk=new Error("NO_KEY");nk.code="NO_KEY";return Promise.reject(nk);}return fetch("/api/elliott?symbol="+encodeURIComponent(sym)+"&days="+st.days+(refresh?"&refresh=1":""),{headers:k?{authorization:"Bearer "+k}:{}}).then(function(r){return r.text().then(function(t){var j=null;try{j=JSON.parse(t);}catch(x){j=null;}if(r.status===401){var ae=new Error("AUTH_FAILED");ae.code=(j&&j.error)||"AUTH_FAILED";ae.status=401;throw ae;}if(!r.ok){var e=new Error((j&&j.error)||("HTTP "+r.status));e.code=(j&&j.error)||("HTTP "+r.status);e.status=r.status;throw e;}if(j==null){var e0=new Error("NOT_JSON");e0.code="NOT_JSON";e0.status=r.status;throw e0;}return j;});});}
function errText(e){var c=e&&(e.code||e.message);if(e&&e.status===429)return "잠시 뒤에 다시 시도하세요.";return c==="NOT_JSON"?"서버 응답 시간이 초과됐습니다. 잠시 뒤 다시 시도하세요":c==="NO_KEY"?"[새로 받기]는 읽기 키가 필요합니다. 위 칸에 넣어 주세요":c==="AUTH_FAILED"||c==="AUTH_REQUIRED"?"읽기 키가 맞지 않습니다. 다시 넣어 주세요":c==="KEYS_NOT_CONFIGURED"?"서버에 키가 아직 설정되지 않았습니다":"불러오지 못했습니다("+esc(c||"오류")+"). 잠시 뒤 다시 시도하세요";}
function change(d){var b=d&&d.bars;if(!b||b.length<2)return null;return b[b.length-1][4]/b[b.length-2][4]-1;}
function spark(d){var b=d&&d.bars;if(!b||b.length<2)return "";var s=b.slice(-60).map(function(x){return x[4];}),mn=Math.min.apply(null,s),mx=Math.max.apply(null,s),w=64,h=18;var p=s.map(function(v,i){return (i/(s.length-1)*w).toFixed(1)+","+(h-(mx>mn?(v-mn)/(mx-mn):.5)*h).toFixed(1);}).join(" ");var c=s[s.length-1]>=s[0]?"var(--up)":"var(--dn)";return '<svg width="64" height="18" aria-hidden="true"><polyline fill="none" stroke="'+c+'" stroke-width="1.2" points="'+p+'"/></svg>';}
function renderList(){var html="",groups=[["coin","코인"],["kr","한국"],["us","미국"]];groups.forEach(function(g){var items=st.watch.filter(function(s){return mkt(s)===g[0]&&(st.filter==="all"||st.filter===g[0]);});if(!items.length)return;html+='<div class="hint grp">'+g[1]+'</div>';items.forEach(function(s){var d=st.data[s],c=change(d),top=d&&d.analysis&&d.analysis.candidates&&d.analysis.candidates[0];html+='<div class="item'+(s===st.sel?" on":"")+'" role="button" tabindex="0" data-s="'+esc(s)+'"><div class="r1"><span class="num"><b>'+esc(s)+'</b></span><span class="num '+(c==null?"mut":c>=0?"up":"dn")+'">'+pct(c)+'</span></div><div class="r1"><span class="nm">'+esc(NAMES[s]||"")+'</span>'+spark(d)+'</div><div class="st"><span>'+(st.busy[s]?'<span class="mut">불러오는 중…</span>':top?esc(top.stage):d?'<span class="mut">후보 없음</span>':'<span class="mut">—</span>')+'</span><span><span class="num mut">'+(top?top.confidence:"")+'</span> <span class="x" role="button" tabindex="0" data-del="'+esc(s)+'" aria-label="'+esc(s)+' 목록에서 빼기">×</span></span></div></div>';});});$("list").innerHTML=html||'<div class="hint">이 묶음에 종목이 없습니다. 위 칸에 추가하세요.</div>';}
function fetchOne(s,refresh){st.busy[s]=true;renderList();return api(s,refresh).then(function(j){st.data[s]=j;}).catch(function(e){st.data[s]={error:e};if(e&&e.status===401){forgetKey();promptKey(errText(e));}else if(e&&(e.code==="NO_KEY"||e.message==="NO_KEY"))promptKey(errText(e));}).then(function(){st.busy[s]=false;renderList();if(s===st.sel)renderView();});}
function select(s){st.sel=s;st.cand=0;renderList();renderView();if(!st.data[s]||st.data[s].days!==st.days)fetchOne(s);}
function renderView(){var s=st.sel,d=st.data[s];if(!s){$("view").innerHTML='<div class="empty">왼쪽에서 종목을 고르세요.</div>';return;}
 if(!d||st.busy[s]&&!d.bars){$("view").innerHTML='<div class="empty">'+esc(s)+' 일봉과 파동 후보를 계산하는 중…</div>';return;}
 if(d.error){$("view").innerHTML='<div class="empty bad">'+errText(d.error)+'</div><div style="text-align:center"><button class="btn" id="retry">다시 시도</button></div>';$("retry").onclick=function(){fetchOne(s);};return;}
 var a=d.analysis||{},cs=a.candidates||[],b=d.bars||[],last=b.length?b[b.length-1][4]:null,c=change(d);if(st.cand>=cs.length)st.cand=0;var cand=cs[st.cand];
 var h='<div class="top"><div><div class="hint">'+esc(mkt(s)==="coin"?"코인":mkt(s)==="kr"?"한국":"미국")+' · '+esc(s)+' · 출처 '+esc(d.source||"—")+' · '+q(d.quality)+'</div><h2>'+esc(NAMES[s]||s)+'</h2><div class="hint num">'+(b.length?esc(b[0][0])+' – '+esc(b[b.length-1][0]):"")+'</div></div><div><div class="price num">'+fmt(last,s)+'</div><div class="num '+(c==null?"mut":c>=0?"up":"dn")+'" style="text-align:right">'+pct(c)+' 전일</div></div></div>';
 if(!b.length){h+='<div class="box" style="margin-top:12px"><b>시세를 받지 못했습니다.</b><div class="hint">'+esc(s)+' 일봉이 없습니다'+missingText(d.missing)+'. 국내 종목은 6자리 코드, 코인은 BTC-USD처럼 넣어 주세요. 잠시 뒤 [새로 받기]를 눌러 보세요.</div></div>';}
 else if(!cs.length){h+='<div class="box" style="margin-top:12px"><b>규칙을 통과한 카운트가 없습니다.</b><div class="hint">검사 '+(a.checked||0)+'개 중 '+(a.rejected||0)+'개가 규칙(2파·3파·4파)에 걸렸습니다'+(missingText(d.missing))+'. 기간을 바꾸거나 지그재그 전체 보기로 고점·저점을 확인하세요.</div></div>';}
 else{h+='<div class="cards">'+cs.map(function(x,i){return '<button class="card'+(i===st.cand?" on":"")+'" data-c="'+i+'"><div class="k"><span>'+(i===0?"주 후보":"대안 "+i)+'</span><span class="num">'+x.confidence+'</span></div><b>'+esc(x.stage)+'</b><div class="hint" style="margin:0">무효화 <span class="num">'+fmt(x.invalidation.price,s)+'</span></div></button>';}).join("")+'</div>';}
 h+='<div class="bar"><span class="seg" role="group" aria-label="기간">'+[[180,"6개월"],[365,"1년"],[730,"2년"]].map(function(p){return '<button data-d="'+p[0]+'"'+(st.days===p[0]?' class="on"':"")+'>'+p[1]+'</button>';}).join("")+'</span>'+[["wave","파동"],["lv","피보·무효화"],["vol","거래량"],["zig","고점·저점 전체"]].map(function(t){return '<button class="btn'+(st.show[t[0]]?" on":"")+'" data-t="'+t[0]+'" aria-pressed="'+st.show[t[0]]+'">'+t[1]+'</button>';}).join("")+'<button class="btn" id="refresh" title="캐시를 쓰지 않고 시세를 새로 받습니다">새로 받기</button></div>';
 h+='<div class="chart" id="chart"><div class="tip num" id="tip"></div>'+chart(d,cand,cs)+'</div>';
 if(cand){h+='<div class="grid2"><div class="box"><h3>규칙 검사 — '+esc(cand.stage)+'</h3><table><tr><th>규칙</th><th>결과</th><th>내용</th></tr>'+cand.rules.map(function(r){return '<tr><td>'+esc(r.name)+'</td><td><span class="pill '+r.status+'">'+(r.status==="pass"?"통과":r.status==="fail"?"위반":"참고")+'</span></td><td class="mut">'+esc(r.detail)+'</td></tr>';}).join("")+'</table></div><div class="box"><h3>참고 가격</h3><table><tr><th>이름</th><th style="text-align:right">가격</th><th style="text-align:right">현재가 대비</th></tr><tr><td class="bad">무효화</td><td class="n num">'+fmt(cand.invalidation.price,s)+'</td><td class="n num">'+rel(cand.invalidation.price,last)+'</td></tr>'+cand.levels.map(function(l){return '<tr><td>'+esc(l.label)+'</td><td class="n num">'+fmt(l.price,s)+'</td><td class="n num">'+rel(l.price,last)+'</td></tr>';}).join("")+'</table><div class="hint">'+esc(cand.invalidation.note)+'</div></div></div>';}
 h+='<div class="note">'+esc(a.disclaimer||"")+' 확신도는 확률이 아니라 후보끼리 비교하는 상대 점수(5~90)입니다. 지그재그 기준 '+(a.thresholdPct==null?"미측정":a.thresholdPct+"%")+' · 검사 '+(a.checked||0)+'개 · 탈락 '+(a.rejected||0)+'개 · 일봉 '+(a.barsUsed||0)+'개'+(d.asOf?" · 기준 "+esc(String(d.asOf).slice(0,10)):"")+'.</div>';
 $("view").innerHTML=h;wireChart(d);}
function q(v){return v==="MEASURED"?'<span class="ok">측정</span>':v==="PARTIAL"?'<span>일부 측정</span>':'<span class="mut">미측정</span>';}
function missingText(m){var map={BARS_TOO_SHORT:"일봉이 60개보다 적음",SHORT_HISTORY:"일봉이 200개보다 적음",TOO_FEW_SWINGS:"고점·저점이 3개 미만",NO_CANDIDATE_PASSED_RULES:"",NO_BARS:"시세 없음"};var t=(m||[]).map(function(x){return map[x]!==undefined?map[x]:"";}).filter(Boolean);return t.length?" ("+esc(t.join(", "))+")":"";}
function rel(p,last){if(p==null||last==null)return "—";var r=p/last-1;return '<span class="'+(r>=0?"up":"dn")+'">'+pct(r)+'</span>';}
var G={};
function chart(d,cand,cs){var b=d.bars||[];if(!b.length)return '<div class="empty">시세가 없습니다.</div>';
 var W=Math.max(320,Math.round(($("view").clientWidth||1000)-2)),sm=W<640,H=sm?360:440,pl=6,pr=sm?62:74,pt=14,vh=st.show.vol?60:0,ph=H-pt-24-vh,n=b.length,off=d.barOffset||0,a=d.analysis||{};
 var lo=Infinity,hi=-Infinity;b.forEach(function(x){if(x[3]<lo)lo=x[3];if(x[2]>hi)hi=x[2];});
 if(cand&&st.show.lv){[cand.invalidation.price].concat(cand.levels.map(function(l){return l.price;})).forEach(function(p){if(p>0&&p<hi*1.6&&p>lo*0.5){if(p<lo)lo=p;if(p>hi)hi=p;}});}
 var pad=(hi-lo)*0.06;lo-=pad;hi+=pad;var cw=(W-pl-pr)/n;
 function X(i){return pl+(i-off+0.5)*cw;}function Y(p){return pt+(hi-p)/(hi-lo)*ph;}
 G={W:W,H:H,pl:pl,pr:pr,pt:pt,ph:ph,lo:lo,hi:hi,cw:cw,n:n,b:b,s:st.sel};
 var o='<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="일봉 차트와 파동 후보">';
 for(var k=0;k<=4;k++){var gp=lo+(hi-lo)*k/4,gy=Y(gp);o+='<line x1="'+pl+'" x2="'+(W-pr)+'" y1="'+gy+'" y2="'+gy+'" stroke="#ffffff10"/><text x="'+(W-pr+6)+'" y="'+(gy+4)+'" fill="#8b949e" font-size="11" class="num">'+fmt(gp,st.sel)+'</text>';}
 var mxv=0;b.forEach(function(x){if(x[5]>mxv)mxv=x[5];});
 b.forEach(function(x,i){var up=x[4]>=(x[1]==null?x[4]:x[1]),col=up?"var(--up)":"var(--dn)",xc=pl+(i+.5)*cw,op=x[1]==null?x[4]:x[1];
  o+='<line x1="'+xc+'" x2="'+xc+'" y1="'+Y(x[2])+'" y2="'+Y(x[3])+'" stroke="'+col+'" stroke-width="1"/>';
  var y1=Y(Math.max(op,x[4])),y2=Y(Math.min(op,x[4]));o+='<rect x="'+(xc-Math.max(cw*.35,.5))+'" y="'+y1+'" width="'+Math.max(cw*.7,1)+'" height="'+Math.max(y2-y1,1)+'" fill="'+col+'"/>';
  if(vh&&mxv>0){var vhh=x[5]/mxv*(vh-8);o+='<rect x="'+(xc-Math.max(cw*.35,.5))+'" y="'+(H-24-vhh)+'" width="'+Math.max(cw*.7,1)+'" height="'+vhh+'" fill="'+col+'" opacity=".35"/>';}});
 if(st.show.zig&&a.pivots){o+='<polyline fill="none" stroke="#8b949e88" stroke-width="1" stroke-dasharray="3 3" points="'+a.pivots.filter(function(p){return p.index>=off;}).map(function(p){return X(p.index)+","+Y(p.price);}).join(" ")+'"/>';}
 if(cand&&st.show.lv){var lv=[{label:"무효화",price:cand.invalidation.price,bad:1}].concat(cand.levels);lv.forEach(function(l){if(l.price<lo||l.price>hi)return;var y=Y(l.price);o+='<line x1="'+pl+'" x2="'+(W-pr)+'" y1="'+y+'" y2="'+y+'" stroke="'+(l.bad?"var(--bad)":"var(--wave)")+'" stroke-opacity=".7" stroke-dasharray="5 4"/><text x="'+(pl+4)+'" y="'+(y-3)+'" fill="'+(l.bad?"var(--bad)":"var(--wave)")+'" font-size="11">'+esc(l.label)+' '+fmt(l.price,st.sel)+'</text>';});}
 if(st.show.wave&&cs){cs.forEach(function(c,ci){if(ci!==st.cand&&ci!==0)return;var main=ci===st.cand,pts=c.points.filter(function(p){return p.index>=off;});if(pts.length<2)return;o+='<polyline fill="none" stroke="'+(main?"var(--wave)":"var(--alt)")+'" stroke-width="'+(main?2:1.2)+'"'+(main?"":' stroke-dasharray="6 4"')+' points="'+pts.map(function(p){return X(p.index)+","+Y(p.price);}).join(" ")+'"/>';if(!main)return;pts.forEach(function(p,pi){var isHigh=pi>0?p.price>pts[pi-1].price:p.price>pts[1].price,ty=Y(p.price)+(isHigh?-10:20);o+='<circle cx="'+X(p.index)+'" cy="'+Y(p.price)+'" r="3.5" fill="var(--wave)"/><text x="'+X(p.index)+'" y="'+Math.max(12,Math.min(H-28-vh,ty))+'" text-anchor="middle" fill="var(--wave)" font-size="14" font-weight="700">'+esc(p.label)+'</text>';});});}
 var lp=b[n-1][4],ly=Y(lp);o+='<line x1="'+pl+'" x2="'+(W-pr)+'" y1="'+ly+'" y2="'+ly+'" stroke="#e6edf355" stroke-dasharray="2 3"/><rect x="'+(W-pr+2)+'" y="'+(ly-9)+'" width="'+(pr-4)+'" height="18" rx="3" fill="var(--wave)"/><text x="'+(W-pr+6)+'" y="'+(ly+4)+'" fill="#0d1117" font-size="11" font-weight="700" class="num">'+fmt(lp,st.sel)+'</text>';
 o+='<text x="'+pl+'" y="'+(H-6)+'" fill="#8b949e" font-size="11">'+esc(b[0][0])+'</text><text x="'+(W-pr)+'" y="'+(H-6)+'" text-anchor="end" fill="#8b949e" font-size="11">'+esc(b[n-1][0])+'</text>';
 o+='<line id="cross" x1="0" x2="0" y1="'+pt+'" y2="'+(H-24)+'" stroke="#e6edf355" visibility="hidden"/></svg>';return o;}
function wireChart(d){var box=$("chart");if(!box)return;var svg=box.querySelector("svg"),tip=$("tip"),cross=document.getElementById("cross");if(!svg||!G.b)return;
 function move(ev){var r=svg.getBoundingClientRect(),sx=(ev.clientX-r.left)/r.width*G.W,i=Math.floor((sx-G.pl)/G.cw);if(i<0||i>=G.n){tip.style.display="none";cross.setAttribute("visibility","hidden");return;}var x=G.b[i];cross.setAttribute("x1",G.pl+(i+.5)*G.cw);cross.setAttribute("x2",G.pl+(i+.5)*G.cw);cross.setAttribute("visibility","visible");tip.innerHTML=esc(x[0])+' · 시 '+fmt(x[1],G.s)+' 고 '+fmt(x[2],G.s)+' 저 '+fmt(x[3],G.s)+' 종 '+fmt(x[4],G.s);tip.style.display="block";var left=ev.clientX-box.getBoundingClientRect().left+12;tip.style.left=Math.min(left,box.clientWidth-tip.offsetWidth-4)+"px";tip.style.top="6px";}
 svg.addEventListener("mousemove",move);svg.addEventListener("mouseleave",function(){tip.style.display="none";cross.setAttribute("visibility","hidden");});}
$("view").addEventListener("click",function(e){var t=e.target.closest("[data-c],[data-d],[data-t],#refresh");if(!t)return;if(t.dataset.c!=null){st.cand=+t.dataset.c;renderView();}else if(t.dataset.d){st.days=+t.dataset.d;fetchOne(st.sel);renderView();}else if(t.dataset.t){st.show[t.dataset.t]=!st.show[t.dataset.t];renderView();}else if(t.id==="refresh"){if(!key()){promptKey("[새로 받기]는 읽기 키가 필요합니다. 위 칸에 넣어 주세요.");return;}fetchOne(st.sel,true);}});
$("list").addEventListener("click",function(e){var del=e.target.closest("[data-del]");if(del){e.stopPropagation();var s=del.dataset.del;st.watch=st.watch.filter(function(x){return x!==s;});save();if(st.sel===s){st.sel=null;renderView();}renderList();return;}var it=e.target.closest("[data-s]");if(it)select(it.dataset.s);});
$("list").addEventListener("keydown",function(e){if(e.key==="Enter"||e.key===" "){var dl=e.target.closest("[data-del]");if(dl){e.preventDefault();dl.click();return;}var it=e.target.closest("[data-s]");if(it){e.preventDefault();select(it.dataset.s);}}});
$("tabs").addEventListener("click",function(e){var t=e.target.closest("[data-f]");if(!t)return;st.filter=t.dataset.f;[].forEach.call($("tabs").children,function(b){b.classList.toggle("on",b===t);});renderList();});
$("addForm").addEventListener("submit",function(e){e.preventDefault();var s=$("add").value.trim().toUpperCase();if(!/^[A-Z0-9.^=-]{1,16}$/.test(s)){$("listHint").textContent="종목 형식이 맞지 않습니다. 예) BTC-USD, 005930, NVDA";return;}if(st.watch.indexOf(s)<0){st.watch.unshift(s);save();}$("add").value="";$("listHint").textContent="관심 종목은 이 브라우저에만 저장됩니다.";select(s);});
$("keyForm").addEventListener("submit",function(e){e.preventDefault();var value=$("key").value.trim();if(!value){$("keyMsg").className="hint bad";$("keyMsg").textContent="읽기 키를 넣어 주세요";return;}storageSet(localStorage,value);if(storageGet(localStorage)===value)storageDrop(sessionStorage);$("key").value="";showSavedKey();if(st.sel)fetchOne(st.sel,true);});
$("keyClear").addEventListener("click",function(){forgetKey();promptKey("지웠습니다. 다시 넣어 저장할 수 있습니다.");$("keyMsg").className="hint";});
migrateReadKey();
if(key())showSavedKey();
function color(gl){document.body.classList.toggle("global",gl);$("cGl").classList.toggle("on",gl);$("cKr").classList.toggle("on",!gl);try{localStorage.setItem("tisElliottColor",gl?"global":"kr");}catch(e){}}
$("cKr").onclick=function(){color(false);};$("cGl").onclick=function(){color(true);};
try{if(localStorage.getItem("tisElliottColor")==="global")color(true);}catch(e){}
function start(){var first=st.sel||st.watch[0];if(first)select(first);var rest=st.watch.filter(function(s){return s!==first&&!st.data[s];});var i=0;function next(){if(i>=rest.length)return;var s=rest[i++];fetchOne(s).then(next);}next();next();}
var rz;window.addEventListener("resize",function(){clearTimeout(rz);rz=setTimeout(function(){if(st.sel&&st.data[st.sel]&&st.data[st.sel].bars)renderView();},200);});
start();
})();
</script></body></html>`;

export function elliottPageResponse(): Response {
  return new Response(ELLIOTT_HTML, {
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
