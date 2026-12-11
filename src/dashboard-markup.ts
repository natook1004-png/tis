// TIS 대시보드 본문 마크업 (src/dashboard.ts 에서 분리)
export const DASHBOARD_MARKUP = `<body>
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
`;
