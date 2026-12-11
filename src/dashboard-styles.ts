// TIS 대시보드 스타일 (src/dashboard.ts 에서 분리)
export const DASHBOARD_STYLES = `<style>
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
</style>`;
