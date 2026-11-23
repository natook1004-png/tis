// TIS 대시보드 (보기·분석 전용). 주문·잔고·정지 해제 버튼은 넣지 않는다.
// 읽기 키는 브라우저 탭(sessionStorage)에만 두고 Authorization 헤더로 보낸다. 서버·주소창에 남기지 않는다.
// 주의: 아래 HTML은 TS 템플릿 문자열이라 스크립트에서 백틱과 ${} 를 쓰지 않는다.
export const DASHBOARD_HTML = `<!doctype html>
<html lang="ko"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex,nofollow">
<meta name="theme-color" content="#f3f5f8">
<meta name="color-scheme" content="light dark">
<title>TIS 대시보드</title>
<script>
(function(){
  try{
    var t=localStorage.getItem("tisTheme");
    if(t!=="light"&&t!=="dark") t=window.matchMedia&&matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";
    document.documentElement.setAttribute("data-theme", t);
  }catch(e){}
})();
</script>
<style>
:root{
  color-scheme:light;
  --canvas:#e8edf2; --surface:#ffffff; --surface-2:#eef2f6; --surface-3:#e4ebf2; --zebra:#f7f9fb;
  --ink:#15202b; --muted:#3e5163; --line:#d5dee8; --line-strong:#c3ceda;
  --accent:#0f6e68; --accent-ink:#ffffff; --accent-hover:#0c5c57; --accent-soft:#e5f4f2;
  --on:#067647; --on-bg:#e5f6ee; --off:#9f1d1d; --off-bg:#fdeceb;
  --mid:#8a5a00; --mid-bg:#fff4d6; --info:#1849a9; --info-bg:#e7efff;
  --live:#9a3412; --live-bg:#ffefe6;
  --up:#b42318; --up-bg:#fdeceb; --dn:#1d4f91; --dn-bg:#e7efff;
  --sidebar:#172033; --sidebar-ink:#e7eef6; --sidebar-muted:#c5d0dc; --sidebar-active:#24344c; --sidebar-line:#2c3d56; --side-accent:#5eead4;
  --row-hover:#e5f3f1; --focus:#0f6e68; --shadow:0 8px 24px rgba(16,24,40,.08);
  --fs-2xs:11px; --fs-xs:12px; --fs-sm:13px; --fs:14px; --fs-md:16px; --fs-lg:18px; --fs-xl:22px;
  --s1:4px; --s2:8px; --s3:12px; --s4:16px; --s5:24px; --s6:32px;
  --sidebar-w:232px; --topbar:56px; --radius:8px;
  --font:-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR","Noto Sans CJK KR","NanumGothic",sans-serif;
  --mono:ui-monospace,SFMono-Regular,"NanumGothicCoding",Consolas,monospace;
}
html[data-theme="dark"]{
  color-scheme:dark;
  --canvas:#0d131b; --surface:#141c27; --surface-2:#1c2836; --surface-3:#243244; --zebra:#182230;
  --ink:#e8eef5; --muted:#b7c4d2; --line:#2e3d50; --line-strong:#3d5168;
  --accent:#8eefe0; --accent-ink:#062824; --accent-hover:#b6fff2; --accent-soft:#14332f;
  --on:#7ddeb4; --on-bg:#123528; --off:#ffb4ad; --off-bg:#3d1c1a;
  --mid:#f3d48a; --mid-bg:#3a3118; --info:#c5d7ff; --info-bg:#1a2c4a;
  --live:#ffc7a8; --live-bg:#3d2418;
  --up:#ffb4ad; --up-bg:#3d1c1a; --dn:#c5d7ff; --dn-bg:#1a2c4a;
  --sidebar:#0b1118; --sidebar-ink:#e7eef6; --sidebar-muted:#c5d0dc; --sidebar-active:#1b2940; --sidebar-line:#243246;
  --row-hover:#1c3332; --focus:#8eefe0; --shadow:0 8px 24px rgba(0,0,0,.35);
}
*{box-sizing:border-box}
html,body{margin:0;padding:0;background:var(--canvas);color:var(--ink)}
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
.logo{width:32px;height:32px;border-radius:8px;display:flex;align-items:center;justify-content:center;background:#0f766e;color:#fff;font-weight:700;flex:0 0 auto}
.brand-text{display:flex;flex-direction:column;line-height:1.15;min-width:0}
.brand-text strong{font-size:15px;letter-spacing:.06em;color:#fff}
.brand-text small{color:var(--sidebar-muted);font-size:var(--fs-xs)}
.nav-label{margin:14px 16px 4px;font-size:var(--fs-2xs);font-weight:700;color:var(--sidebar-muted)}
.sidebar a{display:flex;align-items:center;gap:10px;margin:2px 8px;padding:8px 10px;min-height:40px;border-radius:6px;color:var(--sidebar-ink);text-decoration:none;font-size:var(--fs);font-weight:600}
.sidebar a svg{flex:0 0 auto;opacity:.86}
.sidebar a:hover{background:rgba(255,255,255,.06)}
.sidebar a.active{background:#2c4266;color:#fff;box-shadow:inset 3px 0 0 var(--side-accent)}
.sidebar a.active svg{opacity:1}
.side-foot{margin-top:auto;padding:14px 16px 16px;color:var(--sidebar-muted);font-size:var(--fs-xs);border-top:1px solid var(--sidebar-line)}
.side-foot strong{display:block;color:var(--sidebar-ink);font-size:var(--fs-sm);margin-bottom:4px}
.side-foot p{margin:0}
button.drawer-close{display:none}
.shell{min-width:0;display:flex;flex-direction:column;min-height:100vh;min-height:100dvh}
.topbar{position:sticky;top:0;z-index:30;display:flex;align-items:center;gap:10px;flex-wrap:wrap;min-height:var(--topbar);padding:8px 16px;background:var(--surface);border-bottom:1px solid var(--line)}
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
.kpi{background:var(--surface);border:1px solid var(--line);border-radius:var(--radius);padding:12px 14px;min-width:0;min-height:96px}
.kpi-k{margin:0;font-size:var(--fs-xs);font-weight:700;color:var(--muted)}
.kpi-v{margin-top:6px;font-size:var(--fs-xl);font-weight:700;letter-spacing:-.02em;line-height:1.2;min-height:28px}
.kpi-s{margin:4px 0 0;font-size:var(--fs-xs);color:var(--muted)}
.block{scroll-margin-top:108px}
.block+.block{margin-top:20px}
.panel{background:var(--surface);border:1px solid var(--line);border-radius:var(--radius);margin-top:16px}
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
.badge{display:inline-flex;align-items:center;gap:6px;padding:2px 8px;border-radius:999px;font-size:var(--fs-xs);font-weight:700;line-height:1.45;white-space:nowrap;border:1px solid transparent}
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
.btn.sub{background:var(--surface);color:var(--ink);border-color:var(--line-strong)}
.btn.sub:hover{background:var(--surface-3)}
.icon-btn{width:40px;height:40px;display:inline-flex;align-items:center;justify-content:center;border:1px solid var(--line-strong);background:var(--surface);border-radius:6px;color:var(--ink);padding:0}
.msg{min-height:1.25em;margin:8px 0 0;font-size:var(--fs-sm)}
.foot{margin:28px 0 0;color:var(--muted);font-size:var(--fs-xs)}
.backdrop{display:none;position:fixed;inset:0;border:0;padding:0;background:rgba(15,23,32,.48);z-index:45}
.tabbar{display:none}
.tabbar a,.tabbar button{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;min-height:56px;padding:6px 2px;background:transparent;border:0;color:var(--muted);text-decoration:none;font-size:var(--fs-2xs);font-weight:600}
.tabbar a.active{color:var(--accent)}
.tabbar svg{display:block}
@media(min-width:768px){
  input{font-size:14px}
  .kpis{grid-template-columns:repeat(3,minmax(0,1fr))}
  .block{scroll-margin-top:72px}
  .backdrop{display:none !important}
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
  .kpi{min-height:0;padding:10px 12px}
  .kpi-v{font-size:20px}
  .kpis{gap:8px}
  .panel{margin-top:12px}
  main{padding:12px 12px 88px}
  .tabbar{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));position:fixed;left:0;right:0;bottom:0;z-index:35;background:var(--surface);border-top:1px solid var(--line);padding-bottom:env(safe-area-inset-bottom)}
}
@media(prefers-reduced-motion:reduce){
  .sidebar{transition:none}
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
  <button type="button" class="btn sub" id="themeBtn">다크</button>
  <div class="loadbar" id="loadBar" hidden></div>
</header>
<main id="main">
<div id="sampleBanner" class="banner info" role="status" hidden><div><strong>예시 데이터</strong><p>실제 잔고·시세가 아닙니다. 읽기 키를 저장하면 이 탭의 캐시를 불러옵니다.</p></div></div>
<div id="errBanner" class="banner err" role="alert" hidden><div><strong>불러오지 못함</strong><p id="errText"></p></div><button type="button" class="btn sub" id="retryBtn">다시 시도</button></div>
<section class="block" id="status">
  <div class="kpis" id="kpis" aria-live="polite"></div>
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
<section class="block" id="tools">
  <div class="panel">
    <div class="panel-h"><h2>분석 도구</h2><p>직접 조회합니다. 측정하지 못한 값은 0이 아니라 미측정입니다. 이 칸은 주문을 넣지 않습니다.</p></div>
    <div class="panel-b" style="padding:12px 14px 14px">
      <div class="tools">
        <article class="tool wide">
          <h3>읽기 키</h3>
          <label class="lbl" for="key">이 탭을 닫으면 지워집니다</label>
          <div class="form-row"><input id="key" type="password" autocomplete="current-password" placeholder="읽기 키"><button type="button" class="btn" id="keySave">저장</button><button type="button" class="btn sub" id="keyClear">지우기</button></div>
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
var TITLES={status:"운영 현황",signals:"신호",journal:"매매일지",tools:"분석 도구"};
var cache={macro:null,hitStats:null,signals:[],journalStats:null,loading:false};
var stamp={signal:null,journal:null};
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
function refreshAsOf(){var best=null,bestV=NaN;["signal","journal"].forEach(function(k){var n=timeValue(stamp[k]);if(!isNaN(n)&&(isNaN(bestV)||n>bestV)){bestV=n;best=stamp[k];}});$("asOf").textContent=best?("최근 기록 "+fmtWhen(best)):"최근 기록 없음";}
function key(){try{return sessionStorage.getItem("tisReadKey")||"";}catch(e){return "";}}
function kpi(label,valueHtml,subHtml){return '<article class="kpi"><p class="kpi-k">'+esc(label)+'</p><div class="kpi-v">'+valueHtml+'</div><p class="kpi-s">'+subHtml+'</p></article>';}
function horizon(type,h){var g=cache.hitStats&&cache.hitStats.byType&&cache.hitStats.byType[type];return (g&&g.byHorizon&&g.byHorizon[h])||null;}
function rateHtml(x){if(!x||x.hitRate==null)return '<span class="um">미측정</span>';return '<span class="num">'+esc(num(x.hitRate*100,1))+'%</span>';}
function sampleLine(x){if(!x)return "성과 없음";var avg=x.avgReturn==null?'<span class="um">미측정</span>':esc(num(x.avgReturn,2))+"%";return "표본 "+esc(x.count||0)+" · 평균 "+avg;}
function renderKpis(){
  if(cache.loading){$("kpis").innerHTML=["종합 국면","측정 지표","TIS5 · 5일","256 · 5일","승률","평균 손익"].map(function(l){return kpi(l,'<span class="um">…</span>',"불러오는 중");}).join("");return;}
  var m=cache.macro,o=(m&&m.overall)||{},inds=(m&&m.indicators)||[],measured=0;
  inds.forEach(function(it){if(it.value!==null&&it.value!==undefined&&it.value!=="")measured++;});
  var js=cache.journalStats||{};
  var t5=horizon("tis5","5"),r5=horizon("reversal256","5");
  var regime=o.label?'<span class="reg '+esc(o.label)+'">'+esc(reg(o.label))+'</span>':'<span class="um">미측정</span>';
  var scoreSub=o.score==null?"점수 미측정":"점수 "+esc(num(o.score,2));
  var measuredHtml=m?'<span class="num">'+measured+"/"+inds.length+"</span>":'<span class="um">미측정</span>';
  var win=js.winRate==null?'<span class="um">미측정</span>':'<span class="num">'+esc(num(js.winRate*100,1))+'%</span>';
  var avg=js.avgPnl==null?'<span class="um">미측정</span>':'<span class="num">'+esc(num(js.avgPnl,2))+'</span>';
  $("kpis").innerHTML=[
    kpi("종합 국면",regime,m?scoreSub:"아직 없음"),
    kpi("측정 지표",measuredHtml,m?"값이 있는 지표":"아직 없음"),
    kpi("TIS5 · 5일",rateHtml(t5),sampleLine(t5)),
    kpi("256 · 5일",rateHtml(r5),sampleLine(r5)),
    kpi("승률",win,"집계 "+esc(js.count||0)+"건"),
    kpi("평균 손익",avg,"실현 손익 평균")
  ].join("");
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
    host.innerHTML='<div class="table-tools"><label class="filter"><span class="sr">'+esc((meta.label||"표")+" 검색")+'</span><input type="search" data-filter="'+id+'" placeholder="검색"></label><span class="count num"></span></div><p class="scroll-hint" hidden>좁은 화면에서는 표를 가로로 밀어 나머지 열을 봅니다.</p><div class="table-scroll"></div>';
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
  cache.journalStats=stats||{};stamp.journal=null;
  var rows=(trades||[]).map(function(t){noteStamp("journal",t.time);return [{html:'<span class="num">'+esc(fmtWhen(t.time)||"")+'</span>',sort:timeValue(t.time)},textCell(t.ticker),{html:sideBadge(t.side),sort:t.side==="sell"?"매도":"매수"},{html:modeBadge(t.mode),sort:t.mode||""},numCell(t.quantity,4),numCell(t.price,2),signedCell(t.realizedPnl,2),signedCell(t.unrealizedPnl,2),{html:esc(t.strategy||"전략 없음"),sort:t.strategy||"전략 없음"},textCell(t.whySummaryKo||"")];});
  var s=stats||{};
  $("journalLead").textContent="기록만 보여 줍니다. 체결가가 없으면 손익은 미측정입니다. 집계 "+(s.count||0)+"건.";
  setTable("journalTable",[{id:"time",label:"시각"},{id:"ticker",label:"종목"},{id:"side",label:"구분"},{id:"mode",label:"모드"},{id:"qty",label:"수량",align:"right"},{id:"price",label:"가격",align:"right"},{id:"realized",label:"실현",align:"right"},{id:"unreal",label:"평가",align:"right"},{id:"strategy",label:"전략"},{id:"why",label:"이유",wrap:true}],rows,{emptyTitle:"기록이 없습니다",emptyBody:"매매일지가 비어 있습니다.",minWidth:1040,sortKey:"time",sortDir:-1,label:"매매일지"});
  refreshAsOf();renderKpis();
}
function emptyAll(title,body){
  [["macroTable","매크로"],["hitTable","적중률"],["sigTable","신호"],["journalTable","매매일지"]].forEach(function(pair){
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
}
function clearErr(){$("errBanner").hidden=true;$("errText").textContent="";}
function showErr(msg){$("errBanner").hidden=false;$("errText").textContent=msg||"불러오지 못했습니다";}
function setLoading(on){cache.loading=on;$("loadBar").hidden=!on;$("main").setAttribute("aria-busy",on?"true":"false");if(on)renderKpis();}
function loadLive(){
  clearErr();setLoading(true);
  if(!cache.macro)emptyAll("불러오는 중…","캐시를 읽고 있습니다.");
  Promise.all([api("/api/macro"),api("/api/signals/stats"),api("/api/signals/recent"),api("/api/journal"),api("/api/journal/stats")]).then(function(all){
    setLoading(false);renderMacro(all[0]);renderHits(all[1]);renderSignals(all[2].signals||[]);renderJournal(all[3].trades||[],all[4]);
  }).catch(function(e){setLoading(false);showErr(e.message);$("regimeText").textContent=e.message;emptyAll("불러오지 못함",e.message);});
}
function idle(){
  cache.loading=false;renderKpis();refreshAsOf();
  emptyAll("읽기 키가 없습니다","이 탭에 읽기 키를 저장하면 캐시를 불러옵니다. 예시가 필요하면 주소 끝에 ?sample=1 을 붙이세요.");
  $("regimeText").textContent="읽기 키를 저장하면 매크로 국면을 불러옵니다.";
}
function api(path,body){if(!key())return Promise.reject(new Error("읽기 키를 먼저 저장하세요"));return fetch(path,{method:body?"POST":"GET",headers:Object.assign({authorization:"Bearer "+key()},body?{"content-type":"application/json"}:{}),body:body?JSON.stringify(body):undefined}).then(function(r){return r.json().then(function(j){if(!r.ok)throw new Error(j.error==="AUTH_FAILED"?"읽기 키가 맞지 않습니다":j.error==="KEYS_NOT_CONFIGURED"?"서버에 키가 아직 없습니다":(j.error||("오류 "+r.status)));return j;});});}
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
function paintThemeButton(){var dark=currentTheme()==="dark";var btn=$("themeBtn");btn.textContent=dark?"라이트":"다크";btn.setAttribute("aria-label",dark?"라이트 모드로 전환":"다크 모드로 전환");btn.setAttribute("aria-pressed",dark?"true":"false");var meta=document.querySelector('meta[name="theme-color"]');if(meta)meta.setAttribute("content",dark?"#0d131b":"#f3f5f8");}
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
  ["status","signals","journal","tools"].forEach(function(id){var el=$(id);if(el)io.observe(el);});
}
paintThemeButton();
$("themeBtn").onclick=function(){applyTheme(currentTheme()==="dark"?"light":"dark");};
if(window.matchMedia){matchMedia("(prefers-color-scheme: dark)").addEventListener("change",function(e){var saved=null;try{saved=localStorage.getItem("tisTheme");}catch(err){}if(saved!=="light"&&saved!=="dark"){document.documentElement.setAttribute("data-theme",e.matches?"dark":"light");paintThemeButton();}});}
navFromHash();
fetch("/health").then(function(r){return r.json();}).then(renderHealth).catch(function(){$("st").innerHTML=badge("off","서버 연결 실패","상태 표시입니다. 이 화면에서는 주문하지 않습니다.");});
if(/[?&]sample=1/.test(location.search))sample();
else if(key())loadLive();
else idle();
$("retryBtn").onclick=function(){if(key())loadLive();else $("errText").textContent="읽기 키를 먼저 저장하세요";};
$("keySave").onclick=function(){try{sessionStorage.setItem("tisReadKey",$("key").value.trim());}catch(e){} $("key").value=""; $("keyMsg").textContent="확인 중…"; $("sampleBanner").hidden=true; api("/api/tis5/rules").then(function(){$("keyMsg").innerHTML='<span class="ok">읽기 키 확인됨</span>';loadLive();}).catch(function(e){$("keyMsg").innerHTML='<span class="bad">'+esc(e.message)+'</span>';});};
$("keyClear").onclick=function(){try{sessionStorage.removeItem("tisReadKey");}catch(e){} $("keyMsg").textContent="지웠습니다";};
if(key()&&!(/[?&]sample=1/.test(location.search)))$("keyMsg").innerHTML='<span class="ok">이 탭에 읽기 키가 있습니다</span>';
$("evalBtn").onclick=function(){var list=syms("evalSyms");if(!list.length){$("evalMsg").textContent="종목을 넣어 주세요";return;}var rows=[];$("evalOut").innerHTML="";$("evalMsg").textContent="0/"+list.length;
  list.reduce(function(p,s,i){return p.then(function(){return api("/api/tis5/evaluate",{symbol:s,refresh:true}).then(function(j){var sm=j.summary||{};var why=(j.why||[]).map(function(w){return w.summaryKo;}).filter(Boolean).join(" ");rows.push([esc(s),cell(sm.legacyScore&&sm.legacyScore.score),q(sm.legacyScore&&sm.legacyScore.quality),cell(sm.alpha&&sm.alpha.status),cell(sm.reversal256&&sm.reversal256.signal),esc(why)]);}).catch(function(e){rows.push([esc(s),'<span class="bad">'+esc(e.message)+'</span>',"","","",""]);}).then(function(){$("evalMsg").textContent=(i+1)+"/"+list.length;showMatrix("evalOut",["종목","TIS","품질","알파","256","이유"],rows,{label:"종목 평가",minWidth:720,wrap:[false,false,false,false,false,true]});});});},Promise.resolve());};
$("scanBtn").onclick=function(){var list=syms("scanSyms");if(!list.length){$("scanMsg").textContent="종목을 넣어 주세요";return;} $("scanMsg").textContent="스캔 중…"; api("/api/scan/256",{symbols:list,refresh:true}).then(function(j){$("scanMsg").textContent="품질: "+(j.quality==="MEASURED"?"측정":j.quality==="PARTIAL"?"일부":j.quality==="UNMEASURED"||!j.quality?"미측정":j.quality);var rows=(j.results||[]).map(function(r){return [esc(r.symbol),cell(r.signal),q(r.quality),esc((r.why&&r.why.summaryKo)||""),cell((r.missing||[]).join(", "))];});showMatrix("scanOut",["종목","신호","품질","이유","부족한 자료"],rows,{label:"256 스캔",minWidth:720,wrap:[false,false,false,true,true],emptyTitle:"결과 없음",emptyBody:"스캔 결과가 없습니다."});}).catch(function(e){$("scanMsg").innerHTML='<span class="bad">'+esc(e.message)+'</span>';});};
$("expBtn").onclick=function(){var lines=$("hold").value.split(/\\n/).map(function(l){return l.trim();}).filter(Boolean);var h=[];lines.forEach(function(l){var p=l.split(/[,\\t]/).map(function(x){return x.trim();});if(!p[0]||!/^[A-Za-z0-9.^]+$/.test(p[0]))return;var mv=Number(String(p[1]||"").replace(/[^0-9.-]/g,""));h.push({ticker:p[0].toUpperCase(),marketValueKrw:isFinite(mv)&&p[1]?mv:null,leverageFactor:p[2]?Number(p[2]):null,underlyingSymbol:p[3]?p[3].toUpperCase():undefined});});if(!h.length){$("expMsg").textContent="종목을 넣어 주세요";return;} $("expMsg").textContent=h.length+"종목 계산 중…";
  api("/api/tis5/portfolio/exposure",{holdings:h,expectedHoldings:h.length}).then(function(j){$("expMsg").textContent="";var list=j.underlyingGroups||[];var rows=list.map(function(r){return [esc(r.underlyingSymbol),cell(r.netExposureKrw),cell(r.grossExposureKrw),esc((r.holdings||[]).join(", "))];});showMatrix("expOut",["기초자산","순노출","총노출","종목"],rows,{label:"기초자산 노출",minWidth:640,right:[false,true,true,false],emptyTitle:"결과 없음",emptyBody:"계산된 노출이 없습니다."});var sum=["품질 "+q(j.quality),"측정 "+cell(j.measuredHoldings),"미측정 "+cell(j.unmeasuredHoldings),"순노출 "+cell(j.netExposureKrw)];$("expSum").innerHTML=sum.join(" · ");}).catch(function(e){$("expMsg").innerHTML='<span class="bad">'+esc(e.message)+'</span>';});};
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
