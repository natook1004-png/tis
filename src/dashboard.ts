// TIS 대시보드 (보기·분석 전용). 주문·잔고·정지 해제 버튼은 넣지 않는다.
// 읽기 키는 이 브라우저(localStorage tisReadKey)에 두고 Authorization 헤더로 보낸다.
// 예전 탭 저장(sessionStorage)이 있으면 한 번 localStorage로 옮긴다. 401이면 지우고 다시 묻는다.
// 분석 실행도 그 읽기 키만 쓴다. 거래 키는 이 페이지에 두지 않는다. 서버·주소창에 남기지 않는다.
// 주의: 아래 HTML은 TS 템플릿 문자열이라 스크립트에서 백틱과 ${} 를 쓰지 않는다.
export const DASHBOARD_HTML = `<!doctype html>
<html lang="ko"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex,nofollow">
<meta name="theme-color" content="#090b10">
<meta name="color-scheme" content="light dark">
<title>TIS 대시보드</title>
<script>
(function(){
  try{
    var t=localStorage.getItem("tisTheme");
    if(t!=="light"&&t!=="dark") t="dark";
    document.documentElement.setAttribute("data-theme", t);
  }catch(e){}
})();
</script>
<style>
:root,html[data-theme="dark"]{
  color-scheme:dark;
  --canvas:#090b10; --surface:#12151c; --surface-2:#181c25; --surface-3:#232833; --zebra:#151922;
  --ink:#f3f0e8; --muted:#a39e94; --line:rgba(243,240,232,.1); --line-strong:rgba(243,240,232,.18);
  --accent:#d6b07a; --accent-ink:#1a140c; --accent-hover:#e4c89a; --accent-soft:rgba(214,176,122,.16);
  --on:#8fd0a8; --on-bg:rgba(143,208,168,.14); --off:#f0a8a0; --off-bg:rgba(240,168,160,.14);
  --mid:#e4c98a; --mid-bg:rgba(228,201,138,.14); --info:#b9c7dc; --info-bg:rgba(185,199,220,.12);
  --live:#f0c2a4; --live-bg:rgba(240,194,164,.14);
  --up:#f07167; --up-bg:rgba(240,113,103,.16); --dn:#7eb0e0; --dn-bg:rgba(126,176,224,.16);
  --sidebar:#07090d; --sidebar-ink:#f3f0e8; --sidebar-muted:#b7b1a6; --sidebar-active:rgba(214,176,122,.14); --sidebar-line:rgba(243,240,232,.08); --side-accent:#d6b07a;
  --row-hover:rgba(214,176,122,.08); --focus:#d6b07a;
  --elev:0 1px 0 rgba(255,255,255,.04) inset, 0 12px 32px rgba(0,0,0,.35);
  --fs-2xs:11px; --fs-xs:12px; --fs-sm:13px; --fs:14px; --fs-md:16px; --fs-lg:20px; --fs-xl:28px;
  --s1:4px; --s2:8px; --s3:12px; --s4:16px; --s5:24px; --s6:32px;
  --sidebar-w:240px; --topbar:56px; --radius:12px;
  --font:-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR","Noto Sans CJK KR","NanumGothic",sans-serif;
  --mono:ui-monospace,SFMono-Regular,"NanumGothicCoding",Consolas,monospace;
}
html[data-theme="light"]{
  color-scheme:light;
  --canvas:#f3f1ec; --surface:#fffcf8; --surface-2:#f7f4ee; --surface-3:#efeae2; --zebra:#fbf9f5;
  --ink:#1c1915; --muted:#5e584f; --line:#e5dfd4; --line-strong:#d4cdc0;
  --accent:#8d6830; --accent-ink:#fffaf3; --accent-hover:#74541f; --accent-soft:#f4ead8;
  --on:#1f7a4d; --on-bg:#e7f6ee; --off:#9d2f28; --off-bg:#fdeceb;
  --mid:#8a6420; --mid-bg:#fff4d8; --info:#1d4f86; --info-bg:#e8f0fa;
  --live:#8d4b22; --live-bg:#ffefe4;
  --up:#b4332a; --up-bg:#fdeceb; --dn:#1e4f86; --dn-bg:#e8f0fa;
  --sidebar:#14110e; --sidebar-ink:#f6f1e8; --sidebar-muted:#c9bfb2; --sidebar-active:rgba(214,176,122,.16); --sidebar-line:rgba(255,250,243,.08); --side-accent:#d6b07a;
  --row-hover:#f6f0e4; --focus:#8d6830;
  --elev:0 1px 2px rgba(28,25,21,.05), 0 10px 28px rgba(28,25,21,.06);
}
*{box-sizing:border-box}
html,body{margin:0;padding:0;background:var(--canvas);color:var(--ink)}
html{scroll-padding-top:88px}
body{font-family:var(--font);font-size:var(--fs);line-height:1.5;min-width:320px}
button,input,textarea{font:inherit;color:inherit}
button{cursor:pointer}
img{max-width:100%}
a{color:var(--accent);text-decoration:none}
:focus-visible{outline:2px solid var(--focus);outline-offset:2px}
::placeholder{color:var(--muted);opacity:1}
::selection{background:var(--accent-soft);color:var(--ink)}
.num{font-variant-numeric:tabular-nums;font-feature-settings:"tnum" 1}
.sr{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;border:0}
.skip{position:absolute;left:8px;top:-48px;z-index:80;background:var(--surface);color:var(--ink);padding:8px 12px;border-radius:6px;border:1px solid var(--line)}
.skip:focus{top:8px}
[hidden]{display:none !important}
.app{display:grid;grid-template-columns:var(--sidebar-w) minmax(0,1fr);min-height:100vh;min-height:100dvh}
.sidebar{position:sticky;top:0;height:100vh;height:100dvh;background:var(--sidebar);color:var(--sidebar-ink);display:flex;flex-direction:column;z-index:40;border-right:1px solid var(--sidebar-line);overflow:auto}
.brand{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:16px 12px 10px}
.brand-id{display:flex;align-items:center;gap:10px;min-width:0}
.logo{width:32px;height:32px;border-radius:9px;display:flex;align-items:center;justify-content:center;background:linear-gradient(160deg,#f0ddb4,#b88945);color:#1a140c;font-weight:700;flex:0 0 auto;box-shadow:inset 0 1px 0 rgba(255,255,255,.45)}
.brand-text{display:flex;flex-direction:column;line-height:1.15;min-width:0}
.brand-text strong{font-size:15px;letter-spacing:.06em;color:#fff}
.brand-text small{color:var(--sidebar-muted);font-size:var(--fs-xs)}
.nav-label{margin:14px 16px 4px;font-size:var(--fs-2xs);font-weight:700;color:var(--sidebar-muted)}
.sidebar a{display:flex;align-items:center;gap:10px;margin:2px 8px;padding:8px 10px;min-height:40px;border-radius:6px;color:var(--sidebar-ink);text-decoration:none;font-size:var(--fs);font-weight:600}
.sidebar a svg{flex:0 0 auto;opacity:.86}
.sidebar a:hover{background:rgba(255,255,255,.06)}
.sidebar a.active{background:var(--sidebar-active);color:#fff;box-shadow:inset 3px 0 0 var(--side-accent)}
.sidebar a.active svg{opacity:1}
.side-foot{margin-top:auto;padding:14px 16px 16px;color:var(--sidebar-muted);font-size:var(--fs-xs);border-top:1px solid var(--sidebar-line)}
.side-foot strong{display:block;color:var(--sidebar-ink);font-size:var(--fs-sm);margin-bottom:4px}
.side-foot p{margin:0}
button.drawer-close{display:none}
.shell{min-width:0;display:flex;flex-direction:column;min-height:100vh;min-height:100dvh}
.topbar{position:sticky;top:0;z-index:30;display:flex;align-items:center;gap:10px;flex-wrap:wrap;min-height:var(--topbar);padding:8px 16px;background:color-mix(in srgb,var(--surface) 86%,transparent);border-bottom:1px solid var(--line);backdrop-filter:blur(16px)}
.crumb{flex:0 1 auto;min-width:0}
.eyebrow{margin:0;font-size:var(--fs-2xs);font-weight:700;color:var(--muted)}
.topbar h1{margin:0;font-size:var(--fs-md);font-weight:700;line-height:1.25;white-space:nowrap}
.top-status{flex:1 1 280px;display:flex;flex-wrap:wrap;gap:6px;justify-content:flex-end;align-items:center;min-width:0}
.asof{margin:0;flex:0 0 auto;color:var(--muted);font-size:var(--fs-xs);white-space:nowrap}
.loadbar{position:absolute;left:0;right:0;bottom:0;height:2px;background:var(--accent)}
button.menu-btn{display:none}
main{width:100%;padding:20px 20px 40px;min-width:0}
.banner{display:flex;gap:12px;align-items:flex-start;justify-content:space-between;padding:10px 12px;border-radius:var(--radius);margin:0 0 12px;font-size:var(--fs-sm);border:1px solid transparent}
.banner p{margin:2px 0 0}
.banner.info{background:var(--info-bg);color:var(--ink)}
.banner.err{background:var(--off-bg);color:var(--ink)}
.kpis{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.kpi{background:var(--surface);border:1px solid var(--line);border-radius:var(--radius);padding:14px 14px 12px;min-width:0;min-height:108px;box-shadow:var(--elev)}
.kpi-top{display:flex;justify-content:space-between;align-items:flex-start;gap:8px}
.kpi-k{margin:0;font-size:var(--fs-xs);font-weight:600;color:var(--muted)}
.kpi-v{margin-top:8px;font-size:var(--fs-xl);font-weight:600;letter-spacing:-.03em;line-height:1.15;min-height:32px}
.kpi-s{margin:6px 0 0;font-size:var(--fs-xs);color:var(--muted)}
.spark{color:var(--accent);display:block;flex:0 0 auto}
.block{scroll-margin-top:108px}
.block+.block{margin-top:20px}
.panel{background:var(--surface);border:1px solid var(--line);border-radius:var(--radius);margin-top:16px;box-shadow:var(--elev)}
.panel-h{padding:12px 14px;border-bottom:1px solid var(--line)}
.panel-h h2{margin:0;font-size:15px;font-weight:700}
.panel-h p{margin:4px 0 0;color:var(--muted);font-size:var(--fs-sm);max-width:85ch}
.panel-b.flush{padding:0}
.table-tools{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 12px;background:var(--surface-2)}
.filter{display:flex;align-items:center;min-width:0}
.filter input{width:min(220px,46vw);min-height:36px;padding:6px 8px}
.count{color:var(--muted);font-size:var(--fs-xs);white-space:nowrap}
.scroll-hint{margin:0;padding:0 12px 8px;color:var(--muted);font-size:var(--fs-xs);background:var(--surface-2)}
.table-wrap{overflow:auto;max-height:min(62vh,520px);-webkit-overflow-scrolling:touch;scrollbar-width:thin;scrollbar-color:var(--line-strong) transparent}
table{border-collapse:separate;border-spacing:0;width:100%;font-size:var(--fs-sm)}
caption.sr{position:absolute}
th,td{padding:7px 10px;text-align:left;border-bottom:1px solid var(--line);vertical-align:middle}
th{position:sticky;top:0;z-index:2;background:var(--surface-2);color:var(--muted);font-size:var(--fs-xs);font-weight:600;white-space:nowrap;box-shadow:inset 0 -1px 0 var(--line)}
td{background:var(--surface);white-space:nowrap}
td.wrap{white-space:normal;min-width:160px;vertical-align:top;overflow-wrap:anywhere}
th.right,td.right{text-align:right}
tbody tr:nth-child(even) td{background:var(--zebra)}
tbody tr:hover td{background:var(--row-hover)}
th:first-child,td:first-child{position:sticky;left:0}
th:first-child{z-index:3}
td:first-child{z-index:1;box-shadow:1px 0 0 var(--line)}
.th-btn{display:inline-flex;align-items:center;gap:4px;width:100%;padding:0;border:0;background:transparent;color:inherit;font:inherit;font-weight:600;text-align:left;cursor:pointer;min-height:28px}
th.right .th-btn{justify-content:flex-end}
.caret{font-size:9px;color:var(--muted);min-width:1em}
.caret:empty::before{content:"↕";opacity:.55}
th[aria-sort="ascending"] .caret,th[aria-sort="descending"] .caret{color:var(--accent);opacity:1}
.empty-cell{text-align:center;color:var(--muted);padding:18px 10px}
.empty{margin:12px;padding:28px 16px;text-align:center;border:1px dashed var(--line-strong);border-radius:var(--radius);background:var(--surface-2)}
.empty strong{display:block;margin-bottom:4px}
.empty p{margin:0;color:var(--muted);font-size:var(--fs-sm)}
.badge{display:inline-flex;align-items:center;gap:6px;padding:3px 9px;border-radius:999px;font-size:var(--fs-xs);font-weight:650;line-height:1.4;white-space:nowrap;border:1px solid transparent;letter-spacing:.01em}
.badge::before{content:"";width:6px;height:6px;border-radius:50%;background:currentColor;flex:0 0 auto}
.badge-on{color:var(--on);background:var(--on-bg)}
.badge-off{color:var(--off);background:var(--off-bg)}
.badge-mid{color:var(--mid);background:var(--mid-bg)}
.badge-info{color:var(--info);background:var(--info-bg)}
.badge-mute{color:var(--muted);background:var(--surface-3);border-color:var(--line)}
.badge-live{color:var(--live);background:var(--live-bg)}
.badge-paper{color:var(--accent);background:var(--accent-soft)}
.badge-up{color:var(--up);background:var(--up-bg)}
.badge-dn{color:var(--dn);background:var(--dn-bg)}
.reg{font-size:var(--fs-xl);font-weight:700}
.reg.risk-on{color:var(--on)}.reg.risk-off{color:var(--off)}.reg.neutral{color:var(--mid)}.reg.UNMEASURED{color:var(--muted)}
.up{color:var(--up)}.dn{color:var(--dn)}.um{color:var(--muted)}.ok{color:var(--on)}.bad{color:var(--off)}.mid{color:var(--mid)}
.tools{display:grid;grid-template-columns:1fr;gap:12px}
.tool{border:1px solid var(--line);border-radius:var(--radius);padding:12px;background:var(--surface-2);min-width:0}
.tool h3{margin:0 0 8px;font-size:14px}
.lbl{display:block;margin:0 0 6px;font-size:var(--fs-xs);font-weight:700;color:var(--muted)}
.hint{margin:6px 0 0;color:var(--muted);font-size:var(--fs-xs)}
.form-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.form-row input{flex:1 1 180px;min-width:0}
input,textarea{background:var(--surface);border:1px solid var(--line-strong);border-radius:6px;padding:8px 10px;font-size:16px;width:100%}
textarea{min-height:112px;resize:vertical;font-family:var(--mono);font-size:13px;line-height:1.45}
.btn{appearance:none;border:1px solid transparent;background:var(--accent);color:var(--accent-ink);border-radius:6px;padding:8px 12px;font-weight:700;font-size:var(--fs);min-height:40px}
.btn:hover{background:var(--accent-hover)}
.btn:disabled{opacity:.55;cursor:progress}
.actions{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:0 0 12px;padding:12px 14px;background:var(--surface);border:1px solid var(--line);border-radius:var(--radius);box-shadow:var(--elev)}
.actions .asof{margin:0}
.actions .hint{flex:1 1 100%;margin:0}
.btn.sub{background:var(--surface);color:var(--ink);border-color:var(--line-strong)}
.btn.sub:hover{background:var(--surface-3)}
.text-btn{appearance:none;border:0;background:transparent;color:var(--muted);font:inherit;font-size:var(--fs-xs);line-height:1.4;text-decoration:underline;text-underline-offset:3px;padding:2px 0;min-height:32px;cursor:pointer}
.text-btn:hover{color:var(--ink)}
#keyTool .hint{margin:0 0 8px}
#keyClear[hidden],#keyEntry[hidden]{display:none}
.icon-btn{width:40px;height:40px;display:inline-flex;align-items:center;justify-content:center;border:1px solid var(--line-strong);background:var(--surface);border-radius:6px;color:var(--ink);padding:0}
.msg{min-height:1.25em;margin:8px 0 0;font-size:var(--fs-sm)}
.foot{margin:28px 0 0;color:var(--muted);font-size:var(--fs-xs)}
.backdrop{display:none;position:fixed;inset:0;border:0;padding:0;background:rgba(15,23,32,.48);z-index:45}
.tabbar{display:none}
.tabbar a,.tabbar button{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;min-height:62px;padding:8px 2px 6px;background:transparent;border:0;color:var(--muted);text-decoration:none;font-size:var(--fs-2xs);font-weight:600;position:relative}
.tabbar a.active,.tabbar a.active svg{color:var(--accent)}
.tabbar a.active::before{content:"";position:absolute;top:5px;width:18px;height:2px;border-radius:2px;background:var(--accent)}
.tabbar svg{display:block}
.charts{display:grid;grid-template-columns:1fr;gap:16px;margin-top:16px}
.chart{display:block;width:100%;height:auto}
.plot{display:block;width:100%;height:148px}
.areachart{display:grid;grid-template-columns:44px minmax(0,1fr);column-gap:8px;align-items:stretch}
.areachart-y{display:flex;flex-direction:column;justify-content:space-between;font-size:var(--fs-xs);line-height:1.2;color:var(--muted);text-align:right;padding:1px 0 22px}
.areachart-main{min-width:0}
.areachart-x{position:relative;height:18px;margin-top:4px}
.areachart-x .tick{position:absolute;top:0;font-size:var(--fs-xs);line-height:1.2;color:var(--muted);white-space:nowrap}
.areachart-x .tick.mid{transform:translateX(-50%)}
.areachart-x .tick.end{transform:translateX(-100%)}
.hbars{display:grid;gap:10px;padding:6px 2px 4px 4px}
.hbar{display:grid;grid-template-columns:minmax(72px,7.5rem) minmax(0,1fr) auto;gap:10px;align-items:center}
.hbar-k{font-size:var(--fs-xs);line-height:1.3;color:var(--ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hbar-track{display:block;height:8px;border-radius:99px;background:var(--surface-3);overflow:hidden}
.hbar-track i{display:block;height:100%;border-radius:99px;background:var(--accent)}
.hbar-n{font-size:var(--fs-xs);line-height:1.3;color:var(--ink);min-width:2.2ch;text-align:right}
.donut-row{display:flex;gap:12px;align-items:center;flex-wrap:wrap}
.donut-row svg{width:min(180px,46vw);flex:0 0 auto}
.legend{list-style:none;margin:0;padding:0;display:grid;gap:6px;min-width:0;flex:1}
.legend li{display:flex;justify-content:space-between;gap:8px;align-items:center;font-size:var(--fs-xs)}
.swatch{width:8px;height:8px;border-radius:50%;display:inline-block;margin-right:6px}
.cards-only{display:none}
.mcard{border:1px solid var(--line);border-radius:12px;padding:12px;background:var(--surface-2)}
.mcard-top{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px}
.mcard-top strong{font-size:var(--fs);min-width:0}
.mcard dl{margin:0;display:grid;gap:6px}
.mcard dl div{display:flex;justify-content:space-between;gap:12px;align-items:flex-start}
.mcard dt{color:var(--muted);font-size:var(--fs-xs);flex:0 0 38%}
.mcard dd{margin:0;text-align:right;font-size:var(--fs-sm);min-width:0}
.skel{display:block;height:12px;border-radius:6px;background:linear-gradient(90deg,var(--surface-3),var(--surface-2),var(--surface-3));background-size:200% 100%;animation:tis-skel 1.2s ease infinite}
.skel.lg{height:22px;margin-top:10px;width:55%}
.skel.short{width:40%;margin-top:8px}
.skel-chart{display:grid;gap:10px;padding:16px 4px 8px}
.skel-chart .skel{height:16px}
.skel-card{display:grid;align-content:start}
@keyframes tis-skel{0%{background-position:100% 0}100%{background-position:-100% 0}}
.panel,.kpi,.mcard,.badge,.btn,.sidebar a,.tabbar a,.tabbar button,.topbar{transition:background-color .2s ease,color .2s ease,border-color .2s ease,box-shadow .2s ease}
@media(min-width:768px){
  input{font-size:14px}
  .kpis{grid-template-columns:repeat(3,minmax(0,1fr))}
  .block{scroll-margin-top:72px}
  .backdrop{display:none !important}
}
@media(min-width:900px){
  .charts{grid-template-columns:1fr 1fr}
}
@media(min-width:1200px){
  .tools{grid-template-columns:1fr 1fr}
  .tool.wide{grid-column:1 / -1}
}
@media(min-width:1280px){
  :root{--sidebar-w:248px}
  .kpis{grid-template-columns:repeat(6,minmax(0,1fr))}
  .topbar h1{font-size:var(--fs-lg)}
  main{padding:24px 28px 48px}
}
@media(min-width:1920px){
  main{padding:28px 36px 56px}
  .kpi{padding:14px 16px}
}
@media(max-width:767.98px){
  .app{display:block}
  button.menu-btn,button.drawer-close{display:inline-flex}
  .sidebar{position:fixed;z-index:50;top:0;bottom:0;left:0;width:min(86vw,300px);height:100dvh;transform:translateX(-105%);transition:transform .18s ease}
  body.drawer-open .sidebar{transform:none;box-shadow:12px 0 32px rgba(0,0,0,.28)}
  body.drawer-open .backdrop{display:block}
  body.drawer-open{overflow:hidden}
  button.menu-btn{order:1}
  .crumb{order:2;flex:1 1 auto}
  #themeBtn{order:3}
  .top-status{order:4;flex-basis:100%;justify-content:flex-start}
  .asof{order:5;flex-basis:100%}
  .kpi{min-height:0}
  .kpis{gap:8px}
  .panel{margin-top:12px}
  html{scroll-padding-top:132px}
  #pnlChart,#scoreChart,#allocChart,#barChart{scroll-margin-top:148px}
  .eyebrow{display:none}
  .top-status{flex-wrap:wrap;overflow:visible}
  .kpi{padding:10px}
  .kpi-v{font-size:20px;margin-top:4px}
  .kpi-s{margin-top:2px}
  .spark{width:56px;height:22px}
  main{padding:12px 12px 96px}
  .table-scroll,.scroll-hint{display:none !important}
  .cards-only{display:grid;gap:10px;padding:10px 12px 14px}
  .tabbar{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));position:fixed;left:0;right:0;bottom:0;z-index:35;background:color-mix(in srgb,var(--surface) 88%,transparent);border-top:1px solid var(--line);backdrop-filter:blur(18px);padding-bottom:env(safe-area-inset-bottom)}
  .btn,.icon-btn,.th-btn{min-height:44px}
}
@media(prefers-reduced-motion:reduce){
  .sidebar,.panel,.kpi,.mcard,.badge,.btn,.sidebar a,.tabbar a,.tabbar button,.topbar,.skel{transition:none;animation:none}
}
</style></head><body>
<a class="skip" href="#main">본문으로</a>
<div class="app">
<aside class="sidebar" id="sidebar">
  <div class="brand">
    <span class="brand-id"><span class="logo" aria-hidden="true">T</span><span class="brand-text"><strong>TIS</strong><small>분석 콘솔</small></span></span>
    <button type="button" class="icon-btn drawer-close" id="drawerClose" aria-label="메뉴 닫기">
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>
    </button>
  </div>
  <nav class="side-nav" aria-label="화면">
    <p class="nav-label">분석</p>
    <a href="#status" data-nav="status" class="active" aria-current="location">
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>
      <span>현황</span>
    </a>
    <a href="#signals" data-nav="signals">
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12h4l2-6 4 12 2-6h6"/></svg>
      <span>신호</span>
    </a>
    <a href="#journal" data-nav="journal">
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>
      <span>매매일지</span>
    </a>
    <a href="#paper" data-nav="paper">
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M7 3h8l4 4v14H7z"/><path d="M15 3v5h5M9 12h6M9 16h4"/></svg>
      <span>모의투자</span>
    </a>
    <a href="#tools" data-nav="tools">
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5" stroke-linecap="round"/></svg>
      <span>분석 도구</span>
    </a>
    <p class="nav-label">다른 화면</p>
    <a href="/elliott">
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 5h5v5"/><path d="M19 5 10 14"/><path d="M19 13v6a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h6"/></svg>
      <span>엘리엇 파동</span>
    </a>
  </nav>
  <div class="side-foot"><strong>보기 전용</strong><p>주문, 잔고 조회, 정지 해제는 이 화면에 없습니다.</p></div>
</aside>
<div class="shell">
<header class="topbar">
  <button type="button" class="icon-btn menu-btn" id="menuBtn" aria-controls="sidebar" aria-expanded="false" aria-label="메뉴 열기">
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>
  </button>
  <div class="crumb"><p class="eyebrow">TIS</p><h1 id="pageTitle">운영 현황</h1></div>
  <div class="top-status" id="st" aria-live="polite">서버 확인 중…</div>
  <p class="asof num" id="asOf">최근 기록 확인 중</p>
  <button type="button" class="btn sub" id="themeBtn">라이트</button>
  <div class="loadbar" id="loadBar" hidden></div>
</header>
<main id="main">
<div class="actions" id="actions">
  <button type="button" class="btn" id="runAnalysisBtn" aria-describedby="actionHint">분석 실행</button>
  <button type="button" class="btn sub" id="refreshSignalsBtn" aria-describedby="actionHint">신호 조회</button>
  <p class="asof num" id="signalAsOf">신호 시각 없음</p>
  <p class="hint" id="actionHint">분석 실행은 평일 07:30 분석과 같습니다. 신호를 기록할 뿐 주문은 넣지 않습니다. 읽기 키가 필요합니다.</p>
  <p class="msg" id="actionMsg" role="status"></p>
</div>
<div id="sampleBanner" class="banner info" role="status" hidden><div><strong>예시 데이터</strong><p>실제 잔고·시세가 아닙니다. 읽기 키를 저장하면 캐시를 불러옵니다. 키는 이 브라우저에 저장돼요.</p></div></div>
<div id="errBanner" class="banner err" role="alert" hidden><div><strong>불러오지 못함</strong><p id="errText"></p></div><button type="button" class="btn sub" id="retryBtn">다시 시도</button></div>
<section class="block" id="status">
  <div class="kpis" id="kpis" aria-live="polite"></div>
  <div class="charts">
    <article class="panel"><div class="panel-h"><h2>실현손익 누적</h2><p id="pnlNote">측정된 실현손익만 이어서 그립니다. 없는 값은 0이 아닙니다.</p></div><div class="panel-b" id="pnlChart"></div></article>
    <article class="panel"><div class="panel-h"><h2>신호 점수</h2><p id="scoreNote">점수가 있는 신호만 표시합니다.</p></div><div class="panel-b" id="scoreChart"></div></article>
    <article class="panel"><div class="panel-h"><h2 id="allocTitle">기록된 체결금액</h2><p id="allocNote">가격과 수량이 모두 있는 기록만 나눕니다.</p></div><div class="panel-b" id="allocChart"></div></article>
    <article class="panel"><div class="panel-h"><h2>종목별 점수</h2><p>같은 종목도 신호마다 따로 둡니다.</p></div><div class="panel-b" id="barChart"></div></article>
  </div>
  <div class="panel">
    <div class="panel-h"><h2>매크로 국면</h2><p id="regimeText">읽기 키를 저장하면 매크로 국면을 불러옵니다.</p></div>
    <div class="panel-b flush" id="macroTable"></div>
  </div>
</section>
<section class="block" id="signals">
  <div class="panel">
    <div class="panel-h"><h2>적중률</h2><p>TIS5와 256 반전의 5·20·60거래일 성적입니다. 기간이 안 된 값은 미측정입니다.</p></div>
    <div class="panel-b flush" id="hitTable"></div>
  </div>
  <div class="panel">
    <div class="panel-h"><h2>최근 신호</h2><p>점수는 각 축을 따로 보여 줍니다. 하나로 합치지 않습니다.</p></div>
    <div class="panel-b flush" id="sigTable"></div>
  </div>
</section>
<section class="block" id="journal">
  <div class="panel">
    <div class="panel-h"><h2>매매일지</h2><p id="journalLead">기록만 보여 줍니다. 체결가가 없으면 손익은 미측정입니다.</p></div>
    <div class="panel-b flush" id="journalTable"></div>
  </div>
</section>
<section class="block" id="lensLog">
  <div class="panel">
    <div class="panel-h"><h2>AI 렌즈 모의 판단</h2><p id="lensLead">4시간봉 셋업이 나올 때 자동으로 남기는 모의 판단입니다. 주문하지 않습니다.</p></div>
    <div class="panel-b flush" id="lensTable"></div>
  </div>
</section>
<section class="block" id="paper">
  <div class="panel">
    <div class="panel-h"><h2>모의투자 기록</h2><p id="paperLead">모의(paper) 주문과 판단만 보여 줍니다. 실거래 기록은 이 표에 넣지 않습니다. 가격이 없으면 미측정입니다.</p></div>
    <div class="panel-b flush" id="paperTable"></div>
  </div>
</section>
<section class="block" id="tools">
  <div class="panel">
    <div class="panel-h"><h2>분석 도구</h2><p>직접 조회합니다. 측정하지 못한 값은 0이 아니라 미측정입니다. 이 칸은 주문을 넣지 않습니다.</p></div>
    <div class="panel-b" style="padding:12px 14px 14px">
      <div class="tools">
        <article class="tool wide" id="keyTool">
          <h3>읽기 키</h3>
          <p class="hint" id="keyHint">이 브라우저에 저장돼요</p>
          <div id="keyEntry">
            <label class="sr" for="key">읽기 키</label>
            <div class="form-row"><input id="key" type="password" autocomplete="current-password" placeholder="읽기 키"><button type="button" class="btn" id="keySave">저장</button></div>
          </div>
          <button type="button" class="text-btn" id="keyClear" hidden>키 지우기</button>
          <div class="msg" id="keyMsg" role="status"></div>
        </article>
        <article class="tool">
          <h3>종목 평가</h3>
          <label class="lbl" for="evalSyms">종목</label>
          <div class="form-row"><input id="evalSyms" autocomplete="off" spellcheck="false" placeholder="NVDA, PLTR, 005930"><button type="button" class="btn" id="evalBtn">평가</button></div>
          <p class="hint">쉼표로 구분, 최대 20개.</p>
          <div class="msg" id="evalMsg" role="status"></div>
          <div id="evalOut"></div>
        </article>
        <article class="tool">
          <h3>256 반전 스캔</h3>
          <label class="lbl" for="scanSyms">종목</label>
          <div class="form-row"><input id="scanSyms" autocomplete="off" spellcheck="false" placeholder="SOXL, TQQQ, NVDL"><button type="button" class="btn" id="scanBtn">스캔</button></div>
          <p class="hint">112·224·448일선 관찰, 재돌파와 거래량 확인.</p>
          <div class="msg" id="scanMsg" role="status"></div>
          <div id="scanOut"></div>
        </article>
        <article class="tool wide">
          <h3>기초자산 노출</h3>
          <label class="lbl" for="hold">보유</label>
          <textarea id="hold" spellcheck="false" placeholder="NVDL, 3000000, 2, NVDA"></textarea>
          <p class="hint">한 줄에 티커, 평가금액(원), 배수, 기초자산.</p>
          <div class="form-row" style="margin-top:8px"><button type="button" class="btn" id="expBtn">노출 계산</button></div>
          <div class="msg" id="expMsg" role="status"></div>
          <div id="expOut"></div>
          <p class="hint" id="expSum"></p>
        </article>
      </div>
    </div>
  </div>
</section>
<p class="foot">이 화면의 점수와 신호는 참고 자료입니다. 매수·매도 결정은 소유자가 합니다.</p>
</main>
</div>
</div>
<button type="button" class="backdrop" id="backdrop" aria-label="메뉴 닫기" tabindex="-1"></button>
<nav class="tabbar" aria-label="모바일 메뉴">
  <a href="#status" data-nav="status" class="active" aria-current="location"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg><span>현황</span></a>
  <a href="#signals" data-nav="signals"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12h4l2-6 4 12 2-6h6"/></svg><span>신호</span></a>
  <a href="#journal" data-nav="journal"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M8 6h13M8 12h13M8 18h13"/></svg><span>일지</span></a>
  <a href="#tools" data-nav="tools"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5" stroke-linecap="round"/></svg><span>분석</span></a>
  <button type="button" id="tabMore"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg><span>메뉴</span></button>
</nav>
<script>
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
</script></body></html>`;

export function dashboardResponse(): Response {
  return new Response(DASHBOARD_HTML, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "x-robots-tag": "noindex, nofollow",
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer",
      "content-security-policy":
        "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; form-action 'none'; frame-ancestors 'none'; base-uri 'none'",
    },
  });
}
