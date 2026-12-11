// TIS 대시보드 클라이언트 스크립트 (src/dashboard.ts 에서 분리)
export const DASHBOARD_SCRIPT = `<script>
(function(){
var $=function(id){return document.getElementById(id);};
var NAMES={vix:"VIX",us10y2y:"미국 10년-2년",hySpread:"하이일드 스프레드",walcl:"연준 자산",reserves:"지급준비금",rrp:"역레포",tga:"TGA",netLiquidity:"순유동성",spxDrawdown:"S&P500 낙폭",nasdaqDrawdown:"나스닥 낙폭",kospiDrawdown:"코스피 낙폭",kosdaqDrawdown:"코스닥 낙폭",usdkrw:"원/달러"};
var REG={"risk-on":"위험선호","risk-off":"위험회피",neutral:"중립",UNMEASURED:"미측정"};
var SIG={REVERSAL_WATCH:"256 관찰",TIS5_SCORE:"TIS5 점수"};
var TITLES={status:"운영 현황",signals:"신호",journal:"매매일지",paper:"모의투자 기록",tools:"분석 도구"};
var cache={macro:null,hitStats:null,signals:[],trades:[],journalStats:null,paperTrades:[],exposure:null,loading:false};
var stamp={signal:null,journal:null,paper:null};
var tableData={};
var tableSort={};
function esc(v){return String(v==null?"":v).replace(/[&<>"]/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;","\\"":"&quot;"}[c];});}
function stripTags(html){return String(html==null?"":html).replace(/<[^>]+>/g," ").replace(/\\s+/g," ").trim();}
function asNum(v){if(v===null||v===undefined||v==="")return null;var n=Number(v);return typeof n==="number"&&isFinite(n)?n:null;}
function num(v,d){var n=asNum(v);if(n===null)return null;return n.toLocaleString("ko-KR",{maximumFractionDigits:d==null?2:d});}
function cell(v){if(v===null||v===undefined||v===""||v==="UNMEASURED")return '<span class="um">미측정</span>';if(typeof v==="number")return '<span class="num">'+esc(num(v,2))+'</span>';if(typeof v==="object")return esc(JSON.stringify(v)).slice(0,160);return esc(v);}
function q(v){if(v==="MEASURED")return '<span class="ok">측정</span>';if(v==="PARTIAL")return '<span class="mid">일부</span>';if(v==="UNMEASURED"||v==null||v==="")return '<span class="um">미측정</span>';return '<span class="um">'+esc(v)+'</span>';}
function badge(kind,text,title){return '<span class="badge badge-'+kind+'"'+(title?' title="'+esc(title)+'"':'')+'>'+esc(text)+'</span>';}
function reg(v){return REG[v]||"미측정";}
function regimeKind(v){if(v==="risk-on")return "on";if(v==="risk-off")return "off";if(v==="neutral")return "mid";return "mute";}
function timeValue(v){if(v==null||v==="")return NaN;var s=String(v);if(/^\\d{4}-\\d{2}-\\d{2}$/.test(s))return Date.parse(s+"T00:00:00Z");return Date.parse(s);}
function fmtWhen(v){if(v==null||v==="")return "";var s=String(v);if(/^\\d{4}-\\d{2}-\\d{2}$/.test(s))return s;var n=timeValue(s);if(isNaN(n))return s.slice(0,16);var parts=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Seoul",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(new Date(n));function g(t){for(var i=0;i<parts.length;i++)if(parts[i].type===t)return parts[i].value;return "";}return g("year")+"-"+g("month")+"-"+g("day")+" "+g("hour")+":"+g("minute");}
function noteStamp(field,value){var n=timeValue(value);var cur=timeValue(stamp[field]);if(!isNaN(n)&&(isNaN(cur)||n>=cur))stamp[field]=value;}
function refreshAsOf(){var best=null,bestV=NaN;["signal","journal","paper"].forEach(function(k){var n=timeValue(stamp[k]);if(!isNaN(n)&&(isNaN(bestV)||n>bestV)){bestV=n;best=stamp[k];}});$("asOf").textContent=best?("최근 기록 "+fmtWhen(best)):"최근 기록 없음";}
var READ_KEY="tisReadKey";
function storageGet(store){try{return store.getItem(READ_KEY)||"";}catch(e){return "";}}
function storageSet(store,value){try{store.setItem(READ_KEY,value);}catch(e){}}
function storageDrop(store){try{store.removeItem(READ_KEY);}catch(e){}}
function migrateReadKey(){var saved=storageGet(localStorage);var old=storageGet(sessionStorage);if(!saved&&old){storageSet(localStorage,old);saved=storageGet(localStorage);}if(old&&saved)storageDrop(sessionStorage);}
function key(){return storageGet(localStorage);}
function forgetKey(){storageDrop(localStorage);storageDrop(sessionStorage);}
function kpi(label,valueHtml,subHtml,sparkSvg){return '<article class="kpi"><div class="kpi-top"><p class="kpi-k">'+esc(label)+'</p>'+(sparkSvg||"")+'</div><div class="kpi-v">'+valueHtml+'</div><p class="kpi-s">'+subHtml+'</p></article>';}
function skelKpi(){return '<article class="kpi skel-card" aria-hidden="true"><span class="skel"></span><span class="skel lg"></span><span class="skel short"></span></article>';}
function emptyChart(title,body){return '<div class="empty" role="status"><strong>'+esc(title)+'</strong><p>'+esc(body)+'</p></div>';}
function finiteList(list){return (list||[]).filter(function(v){return typeof v==="number"&&isFinite(v);});}
function spark(vals){var nums=finiteList(vals);if(nums.length<2)return "";var mn=Math.min.apply(null,nums),mx=Math.max.apply(null,nums),w=76,h=28,pad=2;var pts=nums.map(function(v,i){var x=pad+(i/(nums.length-1))*(w-pad*2);var y=mx===mn?h/2:pad+(1-(v-mn)/(mx-mn))*(h-pad*2);return x.toFixed(1)+","+y.toFixed(1);}).join(" ");return '<svg class="spark" viewBox="0 0 '+w+' '+h+'" width="76" height="28" aria-hidden="true"><polyline fill="none" stroke="currentColor" stroke-width="1.6" vector-effect="non-scaling-stroke" points="'+pts+'"/></svg>';}
function areaChart(series,tone){if(!series||series.length<2)return emptyChart("선을 그릴 점이 부족합니다","측정된 값이 2개 이상일 때만 그립니다. 없는 값은 0으로 넣지 않습니다.");var ys=series.map(function(p){return p.y;});var mn=Math.min.apply(null,ys),mx=Math.max.apply(null,ys);if(mn===mx){mn-=1;mx+=1;}var n=series.length;function Xp(i){return n===1?0:i/(n-1)*100;}function Yp(v){return (1-(v-mn)/(mx-mn))*100;}function X(i){return (1.5+Xp(i)*0.97).toFixed(2);}function Y(v){return (2+Yp(v)*0.96).toFixed(2);}var line=series.map(function(p,i){return X(i)+","+Y(p.y);}).join(" ");var area=line+" "+X(n-1)+",98 "+X(0)+",98";var stroke=tone==="pnl"?(series[series.length-1].y>=0?"var(--up)":"var(--dn)"):"var(--accent)";var svg='<svg class="plot" viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="'+esc(num(mx,1)+" ~ "+num(mn,1))+'"><polygon points="'+area+'" fill="'+stroke+'" opacity="0.16"></polygon><polyline points="'+line+'" fill="none" stroke="'+stroke+'" stroke-width="1.75" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round"></polyline></svg>';var step=Math.max(1,Math.ceil(n/4));var ticks="";series.forEach(function(p,i){var x=Xp(i);if(i!==0&&i!==n-1&&(i%step!==0||x<16||x>84))return;var place=i===0?"start":(i===n-1?"end":"mid");ticks+='<span class="tick '+place+'" style="left:'+x.toFixed(1)+'%">'+esc(p.label)+'</span>';});return '<div class="areachart"><div class="areachart-y"><span>'+esc(num(mx,1))+'</span><span>'+esc(num(mn,1))+'</span></div><div class="areachart-main">'+svg+'<div class="areachart-x">'+ticks+'</div></div></div>';}
function hbar(items){if(!items.length)return emptyChart("점수가 없습니다","측정된 신호 점수가 없습니다.");var max=0;items.forEach(function(it){if(Math.abs(it.value)>max)max=Math.abs(it.value);});if(!(max>0))max=1;return '<div class="hbars" role="img" aria-label="종목별 점수">'+items.map(function(it){var pct=Math.max(4,Math.abs(it.value)/max*100);return '<div class="hbar"><span class="hbar-k">'+esc(it.label)+'</span><span class="hbar-track"><i style="width:'+pct.toFixed(1)+'%"></i></span><span class="hbar-n num">'+esc(num(it.value,0))+'</span></div>';}).join("")+'</div>';}
var DONUT=["#d6b07a","#8d9aab","#c47c6a","#6f8f9a","#b7a48a","#7e6b58"];
function donutArc(cx,cy,r,ir,a0,a1){var large=a1-a0>Math.PI?1:0;function pt(a,rad){return (cx+Math.cos(a)*rad).toFixed(2)+" "+(cy+Math.sin(a)*rad).toFixed(2);}return "M "+pt(a0,r)+" A "+r+" "+r+" 0 "+large+" 1 "+pt(a1,r)+" L "+pt(a1,ir)+" A "+ir+" "+ir+" 0 "+large+" 0 "+pt(a0,ir)+" Z";}
function donut(slices){var total=0;slices.forEach(function(s){total+=s.value;});if(!slices.length||!(total>0))return emptyChart("나눌 금액이 없습니다","금액이 측정된 항목이 없습니다.");var cx=90,cy=90,r=68,ir=42,ang=-Math.PI/2,paths="";if(slices.length===1){paths='<circle cx="'+cx+'" cy="'+cy+'" r="'+r+'" fill="'+DONUT[0]+'"></circle><circle cx="'+cx+'" cy="'+cy+'" r="'+ir+'" fill="var(--surface)"></circle>';}else{slices.forEach(function(s,i){var a=s.value/total*Math.PI*2;var end=ang+Math.max(a,0.001);paths+='<path d="'+donutArc(cx,cy,r,ir,ang,end)+'" fill="'+DONUT[i%DONUT.length]+'"><title>'+esc(s.label)+" "+esc(num(s.value,1))+'</title></path>';ang=end;});}var legend=slices.map(function(s,i){var pct=s.value/total*100;return '<li><span><i class="swatch" style="background:'+DONUT[i%DONUT.length]+'"></i>'+esc(s.label)+'</span><span class="num">'+esc(num(pct,1))+'%</span></li>';}).join("");return '<div class="donut-row"><svg class="chart" viewBox="0 0 180 180" preserveAspectRatio="xMidYMid meet" role="img" aria-label="금액 구성">'+paths+'</svg><ul class="legend">'+legend+'</ul></div>';}
function shortWhen(v){var s=fmtWhen(v);return s.length>=10?s.slice(5,10):s;}
function pnlSeries(){var rows=(cache.trades||[]).filter(function(t){return asNum(t.realizedPnl)!==null;}).slice().sort(function(a,b){return timeValue(a.time)-timeValue(b.time);});var cum=0;return rows.map(function(t){cum+=asNum(t.realizedPnl);return {label:shortWhen(t.time),y:cum};});}
function scoreSeries(){return (cache.signals||[]).filter(function(s){return asNum(s.score)!==null;}).slice().sort(function(a,b){return timeValue(a.date)-timeValue(b.date);}).map(function(s){return {label:shortWhen(s.date),y:asNum(s.score),ticker:s.ticker};});}
function allocModel(){if(cache.exposure){var slices=[];cache.exposure.forEach(function(g){var v=asNum(g.grossExposureKrw);if(v===null)v=asNum(g.netExposureKrw);if(v===null)return;v=Math.abs(v);if(!(v>0))return;slices.push({label:String(g.underlyingSymbol||"기초자산"),value:v});});return {title:"기초자산 노출",note:"계산된 노출 중 금액이 있는 항목만 나눕니다.",slices:slices};}var buckets={},order=[];(cache.trades||[]).forEach(function(t){var p=asNum(t.price),q=asNum(t.quantity);if(p===null||q===null)return;var v=Math.abs(p*q);if(!(v>0))return;if(buckets[t.ticker]==null){buckets[t.ticker]=0;order.push(t.ticker);}buckets[t.ticker]+=v;});return {title:"기록된 체결금액",note:"가격과 수량이 모두 있는 기록만 나눕니다. 실제 잔고가 아닙니다.",slices:order.map(function(k){return {label:k,value:buckets[k]};})};}
function renderCharts(){if(!$("pnlChart"))return;if(cache.loading){["pnlChart","scoreChart","allocChart","barChart"].forEach(function(id){$(id).innerHTML='<div class="skel-chart" aria-hidden="true"><span class="skel"></span><span class="skel"></span><span class="skel short"></span></div>';});return;}var pnl=pnlSeries();var omitted=(cache.trades||[]).length-pnl.length;$("pnlNote").textContent="측정된 실현손익 "+pnl.length+"건만 누적합니다."+(omitted?" 미측정 "+omitted+"건은 빼 두었습니다.":"");$("pnlChart").innerHTML=areaChart(pnl,"pnl");var scored=scoreSeries();var unscored=(cache.signals||[]).length-scored.length;$("scoreNote").textContent="점수 있는 신호 "+scored.length+"건."+(unscored?" 미측정 "+unscored+"건은 그리지 않습니다.":"");$("scoreChart").innerHTML=areaChart(scored.map(function(p){return {label:p.label,y:p.y};}),"score");var alloc=allocModel();$("allocTitle").textContent=alloc.title;$("allocNote").textContent=alloc.note;$("allocChart").innerHTML=donut(alloc.slices);$("barChart").innerHTML=hbar(scored.map(function(p){return {label:String(p.ticker||"")+" "+p.label,value:p.y};}));}
function hitSeries(type){var out=[];["5","20","60"].forEach(function(h){var x=horizon(type,h);if(x&&x.hitRate!=null&&isFinite(Number(x.hitRate)))out.push(Number(x.hitRate));});return out;}
function horizon(type,h){var g=cache.hitStats&&cache.hitStats.byType&&cache.hitStats.byType[type];return (g&&g.byHorizon&&g.byHorizon[h])||null;}
function rateHtml(x){if(!x||x.hitRate==null)return '<span class="um">미측정</span>';return '<span class="num">'+esc(num(x.hitRate*100,1))+'%</span>';}
function sampleLine(x){if(!x)return "성과 없음";var avg=x.avgReturn==null?'<span class="um">미측정</span>':esc(num(x.avgReturn,2))+"%";return "표본 "+esc(x.count||0)+" · 평균 "+avg;}
function renderKpis(){
  if(cache.loading){$("kpis").innerHTML=[0,1,2,3,4,5].map(skelKpi).join("");renderCharts();return;}
  var m=cache.macro,o=(m&&m.overall)||{},inds=(m&&m.indicators)||[],measured=0;
  inds.forEach(function(it){if(it.value!==null&&it.value!==undefined&&it.value!=="")measured++;});
  var js=cache.journalStats||{};
  var t5=horizon("tis5","5"),r5=horizon("reversal256","5");
  var regime=o.label?'<span class="reg '+esc(o.label)+'">'+esc(reg(o.label))+'</span>':'<span class="um">미측정</span>';
  var scoreSub=o.score==null?"점수 미측정":"점수 "+esc(num(o.score,2));
  var measuredHtml=m?'<span class="num">'+measured+"/"+inds.length+"</span>":'<span class="um">미측정</span>';
  var win=js.winRate==null?'<span class="um">미측정</span>':'<span class="num">'+esc(num(js.winRate*100,1))+'%</span>';
  var avg=js.avgPnl==null?'<span class="um">미측정</span>':'<span class="num">'+esc(num(js.avgPnl,2))+'</span>';
  var pnlSpark=spark(pnlSeries().map(function(p){return p.y;}));
  $("kpis").innerHTML=[
    kpi("종합 국면",regime,m?scoreSub:"아직 없음"),
    kpi("측정 지표",measuredHtml,m?"값이 있는 지표":"아직 없음"),
    kpi("TIS5 · 5일",rateHtml(t5),sampleLine(t5),spark(hitSeries("tis5"))),
    kpi("256 · 5일",rateHtml(r5),sampleLine(r5),spark(hitSeries("reversal256"))),
    kpi("승률",win,"집계 "+esc(js.count||0)+"건"),
    kpi("평균 손익",avg,"실현 손익 평균",pnlSpark)
  ].join("");
  renderCharts();
}
function numCell(v,d){var n=asNum(v);if(n===null)return {html:'<span class="um">미측정</span>',sort:null};return {html:'<span class="num">'+esc(num(n,d==null?2:d))+'</span>',sort:n};}
function signedCell(v,d,suffix){var n=asNum(v);if(n===null)return {html:'<span class="um">미측정</span>',sort:null};var cls=n>0?"num up":n<0?"num dn":"num";return {html:'<span class="'+cls+'">'+esc(num(n,d==null?2:d))+(suffix||"")+'</span>',sort:n};}
function textCell(v){if(v===null||v===undefined||v==="")return {html:'<span class="um">미측정</span>',sort:null};return {html:esc(v),sort:String(v)};}
function setTable(id,columns,rows,meta){meta=meta||{};tableData[id]={columns:columns,rows:rows,meta:meta};if(!tableSort[id])tableSort[id]={key:meta.sortKey||"",dir:meta.sortDir||1,q:""};drawTable(id);}
function drawTable(id){
  var host=$(id),data=tableData[id];if(!host||!data)return;
  var cols=data.columns||[],meta=data.meta||{},rows=data.rows||[];
  if(!rows.length){host.innerHTML='<div class="empty" role="status"><strong>'+esc(meta.emptyTitle||"데이터 없음")+'</strong><p>'+esc(meta.emptyBody||"")+'</p></div>';return;}
  var st=tableSort[id];
  if(st.key&&!cols.some(function(c){return c.id===st.key;})){st.key=meta.sortKey||"";st.dir=meta.sortDir||1;}
  var tools=host.firstElementChild;
  if(!tools||!tools.classList.contains("table-tools")){
    host.innerHTML='<div class="table-tools"><label class="filter"><span class="sr">'+esc((meta.label||"표")+" 검색")+'</span><input type="search" data-filter="'+id+'" placeholder="검색"></label><span class="count num"></span></div><p class="scroll-hint" hidden>넓은 표는 가로로 밀 수 있습니다. 좁은 화면에서는 카드로 봅니다.</p><div class="table-scroll"></div><div class="cards-only"></div>';
  }
  var input=host.querySelector("[data-filter]");
  if(input&&document.activeElement!==input)input.value=st.q||"";
  var q=String(st.q||"").trim().toLowerCase();
  var filtered=rows.filter(function(r){if(!q)return true;return r.some(function(c){return String(c&&c.sort!=null?c.sort:"").toLowerCase().indexOf(q)>=0||stripTags(c&&c.html).toLowerCase().indexOf(q)>=0;});});
  var idx=0;cols.forEach(function(c,i){if(c.id===st.key)idx=i;});
  var dir=st.dir<0?-1:1;
  var sorted=filtered.slice();
  if(st.key)sorted.sort(function(a,b){var av=a[idx]?a[idx].sort:null,bv=b[idx]?b[idx].sort:null;var an=av===null||av===undefined||av==="",bn=bv===null||bv===undefined||bv==="";if(an&&bn)return 0;if(an)return 1;if(bn)return -1;if(typeof av==="number"&&typeof bv==="number"){if(isNaN(av)&&isNaN(bv))return 0;if(isNaN(av))return 1;if(isNaN(bv))return -1;return (av-bv)*dir;}return String(av).localeCompare(String(bv),"ko",{numeric:true,sensitivity:"base"})*dir;});
  host.querySelector(".count").textContent=sorted.length+"/"+rows.length+"건";
  var minw=meta.minWidth||0;
  var html='<div class="table-wrap" tabindex="0"><table'+(minw?' style="min-width:'+minw+'px"':'')+'><caption class="sr">'+esc(meta.label||"데이터")+'</caption><thead><tr>';
  cols.forEach(function(c){var aria=c.id===st.key?(dir>0?"ascending":"descending"):"none";var caret=c.id===st.key?(dir>0?"▲":"▼"):"";html+='<th scope="col" class="'+(c.align||"")+'" aria-sort="'+aria+'"><button type="button" class="th-btn" data-sort-table="'+id+'" data-sort-key="'+c.id+'">'+esc(c.label)+'<span class="caret" aria-hidden="true">'+caret+'</span></button></th>';});
  html+='</tr></thead><tbody>';
  if(!sorted.length)html+='<tr><td class="empty-cell" colspan="'+cols.length+'">검색 결과가 없습니다.</td></tr>';
  else sorted.forEach(function(r){html+="<tr>";cols.forEach(function(c,i){var cell=r[i]||{html:""};html+='<td class="'+((c.align||"")+(c.wrap?" wrap":""))+'">'+cell.html+"</td>";});html+="</tr>";});
  html+="</tbody></table></div>";
  host.querySelector(".table-scroll").innerHTML=html;
  var cards=host.querySelector(".cards-only");
  if(cards)cards.innerHTML=sorted.map(function(r){var head=r[0]?r[0].html:"";var sub=r[1]?r[1].html:"";var bits="";cols.forEach(function(c,i){if(i<2)return;bits+='<div><dt>'+esc(c.label)+'</dt><dd>'+(r[i]?r[i].html:"")+'</dd></div>';});return '<article class="mcard"><div class="mcard-top"><strong>'+head+'</strong><span>'+sub+'</span></div>'+(bits?'<dl>'+bits+'</dl>':"")+'</article>';}).join("");
  var wrap=host.querySelector(".table-wrap"),hint=host.querySelector(".scroll-hint");
  if(wrap&&hint)hint.hidden=wrap.scrollWidth<=wrap.clientWidth+1;
}
function showMatrix(id,heads,matrix,meta){
  meta=meta||{};
  var columns=heads.map(function(h,i){return {id:"c"+i,label:h,align:meta.right&&meta.right[i]?"right":"",wrap:!!(meta.wrap&&meta.wrap[i])};});
  var rows=matrix.map(function(r){return r.map(function(html){return {html:html,sort:stripTags(html)};});});
  setTable(id,columns,rows,meta);
}
function renderMacro(j){
  cache.macro=j||{};var o=j.overall||{};
  $("regimeText").textContent=j.overallExplanationKo||"";
  var rows=(j.indicators||[]).map(function(it){
    var name=NAMES[it.id]||it.id;
    var value=numCell(it.value,2);
    return [textCell(name),value,{html:badge(regimeKind(it.regime),reg(it.regime)),sort:reg(it.regime)},textCell(it.explanationKo||"")];
  });
  setTable("macroTable",[{id:"name",label:"지표"},{id:"value",label:"값",align:"right"},{id:"regime",label:"국면"},{id:"note",label:"설명",wrap:true}],rows,{emptyTitle:"지표가 없습니다",emptyBody:"매크로 캐시에 지표가 없습니다.",label:"매크로 지표"});
  renderKpis();
}
function renderHits(st){
  cache.hitStats=st||{};
  var rows=[];
  if(st&&st.byType){[["tis5","TIS5"],["reversal256","256 반전"]].forEach(function(pair){var g=st.byType[pair[0]]||{};["5","20","60"].forEach(function(h){var x=(g.byHorizon&&g.byHorizon[h])||{};rows.push([{html:esc(pair[1]),sort:pair[1]},{html:esc(h)+"거래일",sort:Number(h)},{html:'<span class="num">'+esc(x.count||0)+'</span>',sort:Number(x.count||0)},x.hitRate==null?{html:'<span class="um">미측정</span>',sort:null}:{html:'<span class="num">'+esc(num(x.hitRate*100,1))+'%</span>',sort:Number(x.hitRate)},signedCell(x.avgReturn,2,"%")]);});});}
  setTable("hitTable",[{id:"type",label:"유형"},{id:"horizon",label:"기간",align:"right"},{id:"count",label:"표본",align:"right"},{id:"rate",label:"적중률",align:"right"},{id:"avg",label:"평균 수익",align:"right"}],rows,{emptyTitle:"저장된 성과가 없습니다",emptyBody:"기간이 차지 않은 값은 미측정으로 남습니다.",label:"적중률"});
  renderKpis();
}
function sigBadge(sig){var raw=String(sig||"");var label=SIG[raw]||raw||"미측정";var kind=raw.indexOf("WATCH")>=0?"mid":"info";if(!raw)return '<span class="um">미측정</span>';return badge(kind,label,raw);}
function renderSignals(list){
  cache.signals=list||[];stamp.signal=null;
  var rows=(list||[]).map(function(s){noteStamp("signal",s.date);var parts=(s.components||[]).slice(0,4).map(function(c){var kind=c.passed===true?"on":c.passed===false?"off":"mute";return badge(kind,c.labelKo||c.id||"항목");}).join(" ");return [textCell(s.ticker),{html:sigBadge(s.signal||s.type),sort:SIG[s.signal||s.type]||s.signal||s.type||""},{html:'<span class="num">'+esc(s.date||"")+'</span>',sort:s.date||""},s.score==null?{html:'<span class="um">미측정</span>',sort:null}:{html:'<span class="num">'+esc(s.score)+'</span>',sort:Number(s.score)},{html:parts||'<span class="um">미측정</span>',sort:stripTags(parts)},textCell(s.summaryKo||"")];});
  setTable("sigTable",[{id:"ticker",label:"종목"},{id:"signal",label:"신호"},{id:"date",label:"일자"},{id:"score",label:"점수",align:"right"},{id:"parts",label:"구성",wrap:true},{id:"why",label:"이유",wrap:true}],rows,{emptyTitle:"최근 신호가 없습니다",emptyBody:"저장된 신호가 없습니다.",minWidth:860,sortKey:"date",sortDir:-1,label:"최근 신호"});
  refreshAsOf();renderKpis();
}
function sideBadge(side){if(side==="sell")return badge("dn","매도");if(side==="buy")return badge("up","매수");return side?badge("mute",side):'<span class="um">미측정</span>';}
function modeBadge(m){var v=String(m||"");if(v==="paper")return badge("paper","모의");if(v==="live")return badge("live","실거래");if(v==="backtest")return badge("mute","백테스트");if(!v)return '<span class="um">미측정</span>';return badge("mute",v);}
function renderJournal(trades,stats){
  cache.journalStats=stats||{};cache.trades=trades||[];stamp.journal=null;
  var rows=(trades||[]).map(function(t){noteStamp("journal",t.time);return [{html:'<span class="num">'+esc(fmtWhen(t.time)||"")+'</span>',sort:timeValue(t.time)},textCell(t.ticker),{html:sideBadge(t.side),sort:t.side==="sell"?"매도":"매수"},{html:modeBadge(t.mode),sort:t.mode||""},numCell(t.quantity,4),numCell(t.price,2),signedCell(t.realizedPnl,2),signedCell(t.unrealizedPnl,2),{html:esc(t.strategy||"전략 없음"),sort:t.strategy||"전략 없음"},textCell(t.whySummaryKo||"")];});
  var s=stats||{};
  $("journalLead").textContent="기록만 보여 줍니다. 체결가가 없으면 손익은 미측정입니다. 집계 "+(s.count||0)+"건.";
  setTable("journalTable",[{id:"time",label:"시각"},{id:"ticker",label:"종목"},{id:"side",label:"구분"},{id:"mode",label:"모드"},{id:"qty",label:"수량",align:"right"},{id:"price",label:"가격",align:"right"},{id:"realized",label:"실현",align:"right"},{id:"unreal",label:"평가",align:"right"},{id:"strategy",label:"전략"},{id:"why",label:"이유",wrap:true}],rows,{emptyTitle:"기록이 없습니다",emptyBody:"매매일지가 비어 있습니다.",minWidth:1040,sortKey:"time",sortDir:-1,label:"매매일지"});
  refreshAsOf();renderKpis();
}
function marketLabel(m){if(m==="KR")return "국내";if(m==="US")return "미국";if(m==="CRYPTO")return "코인";return m?String(m):"";}
function paperStatusBadge(s){if(s==="filled")return badge("on","체결");if(s==="sent")return badge("info","접수");if(s==="blocked")return badge("off","차단");if(s==="rejected")return badge("off","거절");if(s==="uncertain")return badge("mid","미확인");if(s==="duplicate")return badge("mute","중복");return '<span class="um">미측정</span>';}
function paperPriceCell(t){var cell=numCell(t.price,4);if(cell.sort===null)return cell;var kind=t.priceKind==="fill"?"체결가":t.priceKind==="order"?"주문가":"";if(!kind)return cell;return {html:cell.html+" "+badge("mute",kind),sort:cell.sort};}
function renderLens(list){
  var dec={LONG:"매수 판단",SHORT:"매도 판단",WAIT:"대기",SKIP:"건너뜀"};
  var rows=(list||[]).map(function(x){noteStamp("journal",x.recordedAt);var t=typeof x.time==="number"?new Date(x.time*(x.time<1e12?1000:1)).toISOString():x.time;return [{html:'<span class="num">'+esc(fmtWhen(t)||"")+'</span>',sort:timeValue(t)},textCell(x.symbol),textCell(x.timeframe),textCell(dec[x.decision]||x.decision||""),numCell(x.confidence,0),numCell(x.entry,2),numCell(x.stop,2),numCell(x.target1,2),numCell(x.target2,2)];});
  $("lensLead").textContent="4시간봉 셋업이 나올 때 자동으로 남기는 모의 판단입니다. 주문하지 않습니다. 기록 "+rows.length+"건.";
  setTable("lensTable",[{id:"time",label:"봉 시각"},{id:"sym",label:"종목"},{id:"tf",label:"봉"},{id:"dec",label:"판단"},{id:"conf",label:"확신",align:"right"},{id:"entry",label:"진입",align:"right"},{id:"stop",label:"손절",align:"right"},{id:"t1",label:"목표1",align:"right"},{id:"t2",label:"목표2",align:"right"}],rows,{emptyTitle:"아직 판단 기록이 없습니다",emptyBody:"점수가 70을 새로 넘는 4시간봉이 나오면 자동으로 쌓입니다. 과거 성적은 /lens 화면에서 볼 수 있습니다.",minWidth:820,sortKey:"time",sortDir:-1,label:"AI 렌즈 모의 판단"});
  refreshAsOf();
}
function renderPaper(payload){
  var body=payload&&payload.trades?payload: {trades:Array.isArray(payload)?payload:[],book:payload&&payload.book};
  var trades=body.trades||[];
  var book=body.book||null;
  cache.paperTrades=trades;stamp.paper=null;
  var rows=trades.map(function(t){noteStamp("paper",t.timestamp);var reason=t.reason||t.signal||"";return [{html:'<span class="num">'+esc(fmtWhen(t.timestamp)||"")+'</span>',sort:timeValue(t.timestamp)},textCell(t.symbol),{html:esc(marketLabel(t.market)),sort:marketLabel(t.market)},{html:sideBadge(t.side),sort:t.side==="sell"?"매도":"매수"},{html:modeBadge("paper"),sort:"모의"},paperStatusBadge(t.status)?{html:paperStatusBadge(t.status),sort:t.status||""}:{html:'<span class="um">미측정</span>',sort:""},numCell(t.qty,8),paperPriceCell(t),textCell(t.signal||""),{html:textCell(reason).html,sort:reason||null}];});
  var lead="모의(paper) 주문과 판단만 보여 줍니다. 실거래 기록은 이 표에 넣지 않습니다. "+trades.length+"건.";
  if(book&&book.quality==="MEASURED"){
    var held=(book.positions||[]).map(function(p){return p.symbol+" "+(num(p.qty,8)||"")+" @ "+(num(p.avg,4)||"");}).join(", ");
    lead+=" 코인 모의 현금 "+(num(book.cash,2)||"미측정")+" USD. 보유 "+(held||"없음")+". 오늘 실현 "+(book.realizedToday==null?"미측정":num(book.realizedToday,2))+". 시가 평가는 미측정입니다.";
  }else lead+=" 코인 모의 장부는 아직 없습니다. 시가 평가는 미측정입니다.";
  $("paperLead").textContent=lead;
  setTable("paperTable",[{id:"time",label:"시각"},{id:"symbol",label:"종목"},{id:"market",label:"시장"},{id:"side",label:"구분"},{id:"mode",label:"모드"},{id:"status",label:"상태"},{id:"qty",label:"수량",align:"right"},{id:"price",label:"가격",align:"right"},{id:"signal",label:"신호"},{id:"reason",label:"이유",wrap:true}],rows,{emptyTitle:"모의투자 기록이 없습니다",emptyBody:"모의 주문이나 거절이 생기면 여기에 쌓입니다. 실거래 기록은 이 표에 들어오지 않습니다.",minWidth:980,sortKey:"time",sortDir:-1,label:"모의투자 기록"});
  refreshAsOf();
}
function emptyAll(title,body){
  [["macroTable","매크로"],["hitTable","적중률"],["sigTable","신호"],["journalTable","매매일지"],["paperTable","모의투자 기록"]].forEach(function(pair){
    setTable(pair[0],[{id:"c",label:"열"}],[],{emptyTitle:title,emptyBody:body||pair[1]});
  });
  renderKpis();
}
function sample(){
  $("sampleBanner").hidden=false;
  renderMacro({overall:{label:"risk-off",score:-0.42,measured:6},overallExplanationKo:"측정된 6개 지표 평균으로 종합 국면은 위험회피입니다.",indicators:[
    {id:"vix",value:22.4,regime:"neutral",explanationKo:"VIX 22.4는 16–25 중립 구간입니다."},
    {id:"us10y2y",value:-0.18,regime:"risk-off",explanationKo:"10년-2년 금리가 역전되어 위험회피입니다."},
    {id:"hySpread",value:4.1,regime:"neutral",explanationKo:"하이일드 스프레드는 중립입니다."},
    {id:"netLiquidity",value:null,regime:"UNMEASURED",explanationKo:"순유동성 변화율을 계산하지 못했습니다."},
    {id:"spxDrawdown",value:-6.2,regime:"neutral",explanationKo:"S&P500는 52주 고점 대비 -6.2%입니다."},
    {id:"nasdaqDrawdown",value:-9.4,regime:"neutral",explanationKo:"나스닥은 52주 고점 대비 -9.4%입니다."},
    {id:"kospiDrawdown",value:-4.1,regime:"risk-on",explanationKo:"코스피는 고점 근처라 위험선호입니다."},
    {id:"kosdaqDrawdown",value:-16.2,regime:"risk-off",explanationKo:"코스닥 낙폭이 커 위험회피입니다."},
    {id:"usdkrw",value:1425,regime:"risk-off",explanationKo:"원/달러가 20거래일간 올라 위험회피입니다."}
  ]});
  renderHits({byType:{tis5:{byHorizon:{"5":{count:3,hitRate:0.67,avgReturn:1.2},"20":{count:1,hitRate:1,avgReturn:4.1},"60":{count:0,hitRate:null,avgReturn:null}}},reversal256:{byHorizon:{"5":{count:2,hitRate:0.5,avgReturn:-0.4},"20":{count:0,hitRate:null,avgReturn:null},"60":{count:0,hitRate:null,avgReturn:null}}}}});
  renderSignals([
    {ticker:"NVDA",signal:"REVERSAL_WATCH",date:"2026-11-19",score:60,summaryKo:"256 반전은 관찰 단계입니다. 이평 스택은 맞지만 재돌파가 아직입니다.",components:[{id:"stack",labelKo:"112 < 224 < 448",passed:true},{id:"vol",labelKo:"거래량 1.2배",passed:false}]},
    {ticker:"005930",signal:"TIS5_SCORE",date:"2026-11-19",score:72,summaryKo:"TIS5 점수는 72입니다. 측정된 축의 가중 합입니다.",components:[{id:"m",labelKo:"모멘텀",passed:true}]},
    {ticker:"PLTR",signal:"TIS5_SCORE",date:"2026-11-18",score:41,summaryKo:"일부 축만 측정됐습니다. 빠진 축은 0으로 채우지 않습니다.",components:[{id:"m",labelKo:"모멘텀",passed:false}]},
    {ticker:"TQQQ",signal:"REVERSAL_WATCH",date:"2026-11-17",score:null,summaryKo:"재돌파 확인에 필요한 값이 아직 미측정입니다.",components:[]}
  ]);
  renderJournal([
    {ticker:"NVDA",side:"buy",quantity:2,price:120,time:"2026-11-18T15:00:00Z",mode:"paper",strategy:"256",realizedPnl:null,unrealizedPnl:-20,whySummaryKo:"256 관찰"},
    {ticker:"NVDA",side:"sell",quantity:1,price:130,time:"2026-11-19T15:00:00Z",mode:"paper",strategy:"256",realizedPnl:10,unrealizedPnl:null,whySummaryKo:"일부 청산"},
    {ticker:"PLTR",side:"sell",quantity:3,price:28.4,time:"2026-11-17T14:30:00Z",mode:"paper",strategy:"TIS5",realizedPnl:-5,unrealizedPnl:null,whySummaryKo:"예시 청산"},
    {ticker:"005930",side:"buy",quantity:10,price:null,time:"2026-11-16T06:00:00Z",mode:"paper",strategy:"",realizedPnl:null,unrealizedPnl:null,whySummaryKo:"체결가 없음"},
    {ticker:"SOXL",side:"buy",quantity:4,price:32,time:"2026-11-15T15:10:00Z",mode:"paper",strategy:"256",realizedPnl:4,unrealizedPnl:1.5,whySummaryKo:"예시 진입"}
  ],{count:3,winRate:2/3,avgPnl:3});
  renderPaper({trades:[
    {symbol:"BTCUSDT",market:"CRYPTO",side:"buy",qty:0.01,price:100,priceKind:"fill",timestamp:"2026-11-19T03:15:00Z",status:"filled",signal:"256",reason:"256 반전 확인",mode:"paper",label:"모의"},
    {symbol:"ETHUSDT",market:"CRYPTO",side:"buy",qty:0.001,price:null,priceKind:null,timestamp:"2026-11-18T03:15:00Z",status:"blocked",signal:"256",reason:"예시 차단",mode:"paper",label:"모의"}
  ],book:{quality:"MEASURED",cash:9980,positions:[{symbol:"BTCUSDT",qty:0.01,avg:100}],realizedToday:null,markQuality:"UNMEASURED"}});
  markSignals("2026-11-19T06:30:00.000Z");
}
function clearErr(){$("errBanner").hidden=true;$("errText").textContent="";}
function showErr(msg){$("errBanner").hidden=false;$("errText").textContent=msg||"불러오지 못했습니다";}
function setLoading(on){cache.loading=on;$("loadBar").hidden=!on;$("main").setAttribute("aria-busy",on?"true":"false");if(on)renderKpis();}
function markSignals(v){var text=fmtWhen(v);$("signalAsOf").textContent=text?("신호 조회 "+text+" KST"):"신호 시각 없음";}
function loadLive(){
  clearErr();setLoading(true);
  if(!cache.macro)emptyAll("불러오는 중…","캐시를 읽고 있습니다.");
  Promise.all([api("/api/macro"),api("/api/signals/stats"),api("/api/signals/recent"),api("/api/journal?limit=200"),api("/api/journal/stats"),api("/api/paper/trades"),api("/api/lens/signals?limit=100").catch(function(){return {signals:[]};})]).then(function(all){
    setLoading(false);renderMacro(all[0]);renderHits(all[1]);renderSignals(all[2].signals||[]);renderJournal(all[3].trades||[],all[4]);renderPaper(all[5]);renderLens(all[6].signals||[]);markSignals(new Date().toISOString());
  }).catch(function(e){setLoading(false);showErr(e.message);$("regimeText").textContent=e.message;emptyAll("불러오지 못함",e.message);});
}
function idle(){
  cache.loading=false;renderKpis();refreshAsOf();
  emptyAll("읽기 키가 없습니다","이 브라우저에 읽기 키를 저장하면 캐시를 불러옵니다. 예시가 필요하면 주소 끝에 ?sample=1 을 붙이세요.");
  $("regimeText").textContent="읽기 키를 저장하면 매크로 국면을 불러옵니다.";
}
function explain(j,status){var code=j&&j.error;if(code==="AUTH_FAILED"||code==="AUTH_REQUIRED")return "읽기 키가 맞지 않습니다";if(code==="KEYS_NOT_CONFIGURED")return "서버에 키가 아직 없습니다";if(code==="KEYS_MUST_DIFFER")return "서버 키 설정이 올바르지 않습니다";if(code==="ANALYSIS_COOLDOWN")return (j&&j.messageKo)||"잠시 뒤에 다시 실행할 수 있습니다.";return (j&&j.messageKo)||code||("오류 "+status);}
function showKeyForm(){$("keyEntry").hidden=false;$("keyClear").hidden=true;}
function showSavedKey(){$("keyEntry").hidden=true;$("keyClear").hidden=false;$("key").value="";$("keyMsg").innerHTML='<span class="ok">이 브라우저에 읽기 키가 있습니다</span>';}
function promptKey(msg){showKeyForm();if(msg)$("keyMsg").innerHTML='<span class="bad">'+esc(msg)+'</span>';if((location.hash||"#")!=="#tools")location.hash="#tools";var tool=$("keyTool");if(tool&&tool.scrollIntoView){try{tool.scrollIntoView({block:"center"});}catch(e){}}try{$("key").focus();}catch(e){}}
function rejectAuth(){forgetKey();promptKey("읽기 키가 맞지 않습니다. 다시 넣어 주세요.");var err=new Error("읽기 키가 맞지 않습니다");err.auth=true;return err;}
function api(path,body){if(!key()&&body)return Promise.reject(new Error("읽기 키를 먼저 저장하세요"));return fetch(path,{method:body?"POST":"GET",headers:Object.assign(key()?{authorization:"Bearer "+key()}:{},body?{"content-type":"application/json"}:{}),body:body?JSON.stringify(body):undefined}).then(function(r){return r.json().then(function(j){if(r.status===401)throw rejectAuth();if(!r.ok)throw new Error(explain(j,r.status));return j;},function(){if(r.status===401)throw rejectAuth();throw new Error("서버에 연결하지 못했습니다.");});}).catch(function(e){if(e&&e.name==="Error")throw e;throw new Error("서버에 연결하지 못했습니다.");});}
function syms(id){return $(id).value.split(/[,\\s]+/).map(function(s){return s.trim().toUpperCase();}).filter(Boolean).slice(0,20);}
function renderHealth(h){
  h=h||{};
  var mode=h.tradingMode==="live"?"실거래":h.tradingMode==="paper"?"모의":"꺼짐";
  var modeKind=h.tradingMode==="live"?"live":h.tradingMode==="paper"?"paper":"mute";
  var hint="상태 표시입니다. 이 화면에서는 주문하지 않습니다.";
  $("st").innerHTML=[
    badge(modeKind,"모드 "+mode,hint),
    badge(h.halted?"off":"on",h.halted?"정지":"정지 아님",h.haltReason?("사유 "+h.haltReason):hint),
    badge(h.liveTrading?"live":"mute",h.liveTrading?"실거래 켜짐":"실거래 꺼짐",hint),
    badge(h.tradeExecution?"on":"mute",h.tradeExecution?"주문 가능":"주문 불가",hint)
  ].join("");
}
function currentTheme(){return document.documentElement.getAttribute("data-theme")==="dark"?"dark":"light";}
function paintThemeButton(){var dark=currentTheme()==="dark";var btn=$("themeBtn");btn.textContent=dark?"라이트":"다크";btn.setAttribute("aria-label",dark?"라이트 모드로 전환":"다크 모드로 전환");btn.setAttribute("aria-pressed",dark?"true":"false");var meta=document.querySelector('meta[name="theme-color"]');if(meta)meta.setAttribute("content",dark?"#090b10":"#f3f1ec");}
function applyTheme(t){document.documentElement.setAttribute("data-theme",t);try{localStorage.setItem("tisTheme",t);}catch(e){}paintThemeButton();}
function setActive(id){document.querySelectorAll("[data-nav]").forEach(function(a){var on=a.getAttribute("data-nav")===id;a.classList.toggle("active",on);if(on)a.setAttribute("aria-current","location");else a.removeAttribute("aria-current");});$("pageTitle").textContent=TITLES[id]||"운영 현황";}
function navFromHash(){var id=(location.hash||"#status").replace("#","");if(!TITLES[id])id="status";setActive(id);}
function syncSidebar(){var mobile=window.innerWidth<768;var open=document.body.classList.contains("drawer-open");if(!mobile&&open)document.body.classList.remove("drawer-open");if($("sidebar").inert!==undefined)$("sidebar").inert=mobile&&!document.body.classList.contains("drawer-open");$("menuBtn").setAttribute("aria-expanded",document.body.classList.contains("drawer-open")?"true":"false");}
function closeDrawer(){var side=$("sidebar");var inside=side.contains(document.activeElement);document.body.classList.remove("drawer-open");syncSidebar();if(inside&&window.innerWidth<768)$("menuBtn").focus();}
function openDrawer(){if(window.innerWidth>=768)return;document.body.classList.add("drawer-open");syncSidebar();$("drawerClose").focus();}
document.addEventListener("click",function(e){
  var b=e.target&&e.target.closest?e.target.closest("[data-sort-key]"):null;
  if(!b)return;
  var id=b.getAttribute("data-sort-table");var key=b.getAttribute("data-sort-key");var st=tableSort[id];if(!st)return;
  if(st.key===key)st.dir=st.dir>0?-1:1;else{st.key=key;st.dir=1;}
  drawTable(id);
});
document.addEventListener("input",function(e){var t=e.target;if(!t||!t.getAttribute)return;var id=t.getAttribute("data-filter");if(!id||!tableSort[id])return;tableSort[id].q=t.value;drawTable(id);});
$("menuBtn").onclick=function(){if(document.body.classList.contains("drawer-open"))closeDrawer();else openDrawer();};
$("drawerClose").onclick=closeDrawer;
$("backdrop").onclick=closeDrawer;
$("tabMore").onclick=openDrawer;
document.addEventListener("keydown",function(e){if(e.key==="Escape")closeDrawer();});
window.addEventListener("hashchange",function(){navFromHash();if(window.innerWidth<768)closeDrawer();});
window.addEventListener("resize",function(){syncSidebar();document.querySelectorAll(".table-wrap").forEach(function(wrap){var host=wrap.parentElement&&wrap.parentElement.parentElement;var hint=host&&host.querySelector(".scroll-hint");if(hint)hint.hidden=wrap.scrollWidth<=wrap.clientWidth+1;});});
syncSidebar();
if("IntersectionObserver" in window){
  var io=new IntersectionObserver(function(entries){var vis=entries.filter(function(en){return en.isIntersecting;}).sort(function(a,b){return b.intersectionRatio-a.intersectionRatio;})[0];if(vis&&vis.target.id)setActive(vis.target.id);},{rootMargin:"-30% 0px -50% 0px",threshold:[0.15,0.4]});
  ["status","signals","journal","paper","tools"].forEach(function(id){var el=$(id);if(el)io.observe(el);});
}
paintThemeButton();
$("themeBtn").onclick=function(){applyTheme(currentTheme()==="dark"?"light":"dark");};
navFromHash();
fetch("/health").then(function(r){return r.json();}).then(renderHealth).catch(function(){$("st").innerHTML=badge("off","서버 연결 실패","상태 표시입니다. 이 화면에서는 주문하지 않습니다.");});
migrateReadKey();
if(key())showSavedKey();else showKeyForm();
if(/[?&]sample=1/.test(location.search))sample();
else loadLive();
var actionBusy=false;
function lockActions(){actionBusy=true;$("runAnalysisBtn").disabled=true;$("refreshSignalsBtn").disabled=true;$("actions").setAttribute("aria-busy","true");}
function unlockActions(){actionBusy=false;$("runAnalysisBtn").disabled=false;$("refreshSignalsBtn").disabled=false;$("runAnalysisBtn").textContent="분석 실행";$("refreshSignalsBtn").textContent="신호 조회";$("actions").setAttribute("aria-busy","false");}
function refreshSignals(preserve){
  if(actionBusy)return Promise.resolve();
  if(!key()){$("actionMsg").textContent="읽기 키를 먼저 저장하세요";return Promise.resolve();}
  lockActions();
  $("refreshSignalsBtn").textContent="조회 중…";
  if(!preserve)$("actionMsg").textContent="신호를 불러오는 중…";
  $("sigTable").innerHTML='<div class="empty" role="status"><strong>신호를 불러오는 중…</strong><p>저장된 신호를 다시 읽고 있습니다.</p></div>';
  return Promise.all([api("/api/signals/recent"),api("/api/signals/stats")]).then(function(all){
    var list=all[0].signals||[];
    renderHits(all[1]);
    renderSignals(list);
    markSignals(new Date().toISOString());
    if(!preserve){
      if(!list.length)$("actionMsg").textContent="저장된 신호가 없습니다.";
      else $("actionMsg").innerHTML='<span class="ok">신호 '+list.length+'건을 불러왔습니다.</span>';
    }
  }).catch(function(e){
    var msg=e&&e.message?e.message:"신호를 불러오지 못했습니다";
    setTable("sigTable",[{id:"c",label:"신호"}],[],{emptyTitle:"신호를 불러오지 못했습니다",emptyBody:msg,label:"최근 신호"});
    if(preserve)$("actionMsg").innerHTML=$("actionMsg").innerHTML+' <span class="bad">'+esc(msg)+'</span>';
    else $("actionMsg").innerHTML='<span class="bad">'+esc(msg)+'</span>';
  }).then(function(){unlockActions();});
}
$("retryBtn").onclick=function(){if(key())loadLive();else $("errText").textContent="읽기 키를 먼저 저장하세요";};
$("refreshSignalsBtn").onclick=function(){refreshSignals(false);};
$("runAnalysisBtn").onclick=function(){
  if(actionBusy)return;
  if(!key()){$("actionMsg").textContent="읽기 키를 먼저 저장하세요";return;}
  lockActions();
  $("runAnalysisBtn").textContent="분석 중…";
  $("actionMsg").textContent="분석을 실행하는 중… 주문은 넣지 않습니다.";
  api("/api/analysis/run",{}).then(function(j){
    if(j.orderPlaced||j.ordersAttempted){$("actionMsg").innerHTML='<span class="bad">주문 여부가 비어 있지 않습니다. 기록을 확인하세요.</span>';unlockActions();return;}
    var when=j.finishedAt?fmtWhen(j.finishedAt)+" KST":"";
    var macroNote=j.macro===false?" 매크로 갱신은 실패했습니다.":"";
    var nText=(j.signalsUpdated===null||j.signalsUpdated===undefined)?"미측정":String(j.signalsUpdated);
    var wText=(j.warmed===null||j.warmed===undefined)?"미측정":String(j.warmed);
    $("actionMsg").innerHTML='<span class="ok">분석을 마쳤습니다.'+(when?(" "+esc(when)+"."):"")+esc(macroNote)+" 성과를 갱신한 신호 "+esc(nText)+"건, 시세 캐시 "+esc(wText)+"종목. 주문은 없습니다.</span>";
    unlockActions();
    return refreshSignals(true);
  }).catch(function(e){
    $("actionMsg").innerHTML='<span class="bad">'+esc(e&&e.message?e.message:"분석을 마치지 못했습니다")+'</span>';
    unlockActions();
  });
};
$("keySave").onclick=function(){var value=$("key").value.trim();if(!value){$("keyMsg").textContent="읽기 키를 넣어 주세요";return;}storageSet(localStorage,value);if(storageGet(localStorage)===value)storageDrop(sessionStorage);$("key").value="";$("keyMsg").textContent="확인 중…";$("sampleBanner").hidden=true;api("/api/tis5/rules").then(function(){showSavedKey();loadLive();}).catch(function(e){if(!(e&&e.auth))$("keyMsg").innerHTML='<span class="bad">'+esc(e.message)+'</span>';});};
$("keyClear").onclick=function(){forgetKey();showKeyForm();$("keyMsg").textContent="지웠습니다. 다시 넣어 저장할 수 있습니다.";try{$("key").focus();}catch(e){}};
$("evalBtn").onclick=function(){var list=syms("evalSyms");if(!list.length){$("evalMsg").textContent="종목을 넣어 주세요";return;}var rows=[];$("evalOut").innerHTML="";$("evalMsg").textContent="0/"+list.length;
  list.reduce(function(p,s,i){return p.then(function(){return api("/api/tis5/evaluate",{symbol:s,refresh:true}).then(function(j){var sm=j.summary||{};var why=(j.why||[]).map(function(w){return w.summaryKo;}).filter(Boolean).join(" ");rows.push([esc(s),cell(sm.legacyScore&&sm.legacyScore.score),q(sm.legacyScore&&sm.legacyScore.quality),cell(sm.alpha&&sm.alpha.status),cell(sm.reversal256&&sm.reversal256.signal),esc(why)]);}).catch(function(e){rows.push([esc(s),'<span class="bad">'+esc(e.message)+'</span>',"","","",""]);}).then(function(){$("evalMsg").textContent=(i+1)+"/"+list.length;showMatrix("evalOut",["종목","TIS","품질","알파","256","이유"],rows,{label:"종목 평가",minWidth:720,wrap:[false,false,false,false,false,true]});});});},Promise.resolve());};
$("scanBtn").onclick=function(){var list=syms("scanSyms");if(!list.length){$("scanMsg").textContent="종목을 넣어 주세요";return;} $("scanMsg").textContent="스캔 중…"; api("/api/scan/256",{symbols:list,refresh:true}).then(function(j){$("scanMsg").textContent="품질: "+(j.quality==="MEASURED"?"측정":j.quality==="PARTIAL"?"일부":j.quality==="UNMEASURED"||!j.quality?"미측정":j.quality);var rows=(j.results||[]).map(function(r){return [esc(r.symbol),cell(r.signal),q(r.quality),esc((r.why&&r.why.summaryKo)||""),cell((r.missing||[]).join(", "))];});showMatrix("scanOut",["종목","신호","품질","이유","부족한 자료"],rows,{label:"256 스캔",minWidth:720,wrap:[false,false,false,true,true],emptyTitle:"결과 없음",emptyBody:"스캔 결과가 없습니다."});}).catch(function(e){$("scanMsg").innerHTML='<span class="bad">'+esc(e.message)+'</span>';});};
$("expBtn").onclick=function(){var lines=$("hold").value.split(/\\n/).map(function(l){return l.trim();}).filter(Boolean);var h=[];lines.forEach(function(l){var p=l.split(/[,\\t]/).map(function(x){return x.trim();});if(!p[0]||!/^[A-Za-z0-9.^]+$/.test(p[0]))return;var mv=Number(String(p[1]||"").replace(/[^0-9.-]/g,""));h.push({ticker:p[0].toUpperCase(),marketValueKrw:isFinite(mv)&&p[1]?mv:null,leverageFactor:p[2]?Number(p[2]):null,underlyingSymbol:p[3]?p[3].toUpperCase():undefined});});if(!h.length){$("expMsg").textContent="종목을 넣어 주세요";return;} $("expMsg").textContent=h.length+"종목 계산 중…";
  api("/api/tis5/portfolio/exposure",{holdings:h,expectedHoldings:h.length}).then(function(j){$("expMsg").textContent="";var list=j.underlyingGroups||[];var rows=list.map(function(r){return [esc(r.underlyingSymbol),cell(r.netExposureKrw),cell(r.grossExposureKrw),esc((r.holdings||[]).join(", "))];});showMatrix("expOut",["기초자산","순노출","총노출","종목"],rows,{label:"기초자산 노출",minWidth:640,right:[false,true,true,false],emptyTitle:"결과 없음",emptyBody:"계산된 노출이 없습니다."});cache.exposure=list;renderCharts();var sum=["품질 "+q(j.quality),"측정 "+cell(j.measuredHoldings),"미측정 "+cell(j.unmeasuredHoldings),"순노출 "+cell(j.netExposureKrw)];$("expSum").innerHTML=sum.join(" · ");}).catch(function(e){$("expMsg").innerHTML='<span class="bad">'+esc(e.message)+'</span>';});};
})();
</script>`;
