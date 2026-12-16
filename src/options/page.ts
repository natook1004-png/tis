export const OPTIONS_PAGE_HTML = `<!doctype html>
<html lang="ko">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
  <title>TIS 옵션 분석 대시보드</title>
  <style>
    :root {
      --bg: #090b10;
      --surface: #121620;
      --border: #222a3d;
      --text: #e2e8f0;
      --text-muted: #8896ab;
      --call: #10b981;
      --put: #ef4444;
      --accent: #3b82f6;
      --highlight: #f59e0b;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: var(--bg);
      color: var(--text);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      padding: 1.5rem;
      line-height: 1.5;
    }
    .container { max-width: 1100px; margin: 0 auto; }
    header {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 1rem;
      margin-bottom: 1.5rem;
      border-bottom: 1px solid var(--border);
      padding-bottom: 1rem;
    }
    h1 { font-size: 1.5rem; font-weight: 700; display: flex; align-items: center; gap: 0.5rem; }
    .badge { font-size: 0.75rem; background: var(--accent); padding: 0.2rem 0.5rem; border-radius: 4px; color: #fff; }
    .synthetic-badge { background: #b45309; }
    .synthetic-banner { margin: 0 0 1rem; padding: 0.6rem 0.8rem; border: 1px solid #b45309; border-radius: 6px; background: rgba(180, 83, 9, 0.12); color: var(--text); font-size: 0.85rem; line-height: 1.5; }
    .controls {
      display: flex;
      gap: 0.5rem;
      align-items: center;
      flex-wrap: wrap;
    }
    input, select, button {
      background: var(--surface);
      border: 1px solid var(--border);
      color: var(--text);
      padding: 0.5rem 0.8rem;
      border-radius: 6px;
      font-size: 0.9rem;
    }
    button {
      background: var(--accent);
      border-color: var(--accent);
      color: #fff;
      cursor: pointer;
      font-weight: 600;
    }
    button:hover { opacity: 0.9; }
    .grid-cards {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 1rem;
      margin-bottom: 1.5rem;
    }
    .card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 1rem;
    }
    .card-title { font-size: 0.8rem; color: var(--text-muted); text-transform: uppercase; margin-bottom: 0.25rem; }
    .card-value { font-size: 1.4rem; font-weight: 700; }
    .card-desc { font-size: 0.75rem; color: var(--text-muted); margin-top: 0.25rem; }
    .chart-box {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 1.25rem;
      margin-bottom: 1.5rem;
    }
    .chart-box h2 { font-size: 1.1rem; margin-bottom: 1rem; }
    .chain-table-wrap { overflow-x: auto; margin-top: 1rem; }
    table.chain-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.85rem;
      text-align: right;
    }
    table.chain-table th, table.chain-table td {
      padding: 0.5rem 0.6rem;
      border-bottom: 1px solid var(--border);
    }
    table.chain-table th { background: rgba(0,0,0,0.2); color: var(--text-muted); font-weight: 600; }
    .strike-col { text-align: center; font-weight: 700; background: rgba(255,255,255,0.03); }
    .call-head { color: var(--call); }
    .put-head { color: var(--put); }
    .strike-highlight { background: rgba(245, 158, 11, 0.15) !important; color: var(--highlight); font-weight: 700; }
    .bar-row { display: flex; align-items: center; gap: 0.5rem; margin-bottom: 0.4rem; font-size: 0.8rem; }
    .bar-label { width: 55px; text-align: right; color: var(--text-muted); }
    .bar-track { flex: 1; height: 16px; background: rgba(255,255,255,0.05); border-radius: 4px; overflow: hidden; display: flex; }
    .bar-call { background: var(--call); height: 100%; }
    .bar-put { background: var(--put); height: 100%; }
    .nav-link { color: var(--accent); text-decoration: none; font-size: 0.85rem; }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <div>
        <h1>TIS 통합 옵션 데이터 시각화 <span class="badge synthetic-badge">합성 데이터</span></h1>
        <p style="font-size:0.85rem;color:var(--text-muted);margin-top:0.2rem;">
          미결제약정(OI) 분포, 거래량 및 Max Pain 분석 (OptionScope Reference)
        </p>
      </div>
      <div class="controls">
        <a href="/dashboard" class="nav-link">← 대시보드</a>
        <input id="symbolInput" type="text" value="SPY" style="width:80px;text-transform:uppercase;">
        <input id="priceInput" type="number" value="580" step="1" style="width:90px;" placeholder="주가">
        <button id="loadBtn" onclick="fetchData()">분석 조회</button>
      </div>
    </header>
    <div id="syntheticBanner" class="synthetic-banner" role="note">
      합성 데이터입니다. 실제 옵션 시세·미결제약정이 아니라 입력한 주가와 변동성으로 만든 예시라 Max Pain·PCR·감성은 실제 시장 신호가 아닙니다.
    </div>

    <div class="grid-cards">
      <div class="card">
        <div class="card-title">기초자산 주가</div>
        <div class="card-value" id="currentPrice">-</div>
        <div class="card-desc" id="symbolLabel">-</div>
      </div>
      <div class="card">
        <div class="card-title">Max Pain 행사가</div>
        <div class="card-value" id="maxPainPrice" style="color:var(--highlight);">-</div>
        <div class="card-desc" id="maxPainDiff">-</div>
      </div>
      <div class="card">
        <div class="card-title">Put/Call OI 비율 (PCR)</div>
        <div class="card-value" id="pcrOi">-</div>
        <div class="card-desc" id="sentimentText">-</div>
      </div>
      <div class="card">
        <div class="card-title">Put/Call 거래량 비율</div>
        <div class="card-value" id="pcrVolume">-</div>
        <div class="card-desc">당일 총 거래량 기준</div>
      </div>
      <div class="card">
        <div class="card-title">ATM 내재변동성 (IV)</div>
        <div class="card-value" id="atmIv">-</div>
        <div class="card-desc">연환산 변동성</div>
      </div>
    </div>

    <div class="chart-box">
      <h2>행사가별 미결제약정 (OI) 분포</h2>
      <div style="display:flex;gap:1.5rem;font-size:0.8rem;margin-bottom:0.8rem;">
        <span style="display:inline-flex;align-items:center;gap:0.3rem;"><span style="width:12px;height:12px;background:var(--call);border-radius:2px;"></span> Call OI</span>
        <span style="display:inline-flex;align-items:center;gap:0.3rem;"><span style="width:12px;height:12px;background:var(--put);border-radius:2px;"></span> Put OI</span>
        <span style="color:var(--highlight);">★ Max Pain</span>
      </div>
      <div id="oiBars"></div>
    </div>

    <div class="chart-box">
      <h2>옵션 체인 요약 (Option Chain)</h2>
      <div class="chain-table-wrap">
        <table class="chain-table">
          <thead>
            <tr>
              <th class="call-head">Call 거래량</th>
              <th class="call-head">Call OI</th>
              <th class="call-head">Call IV</th>
              <th class="call-head">Call 가격</th>
              <th class="strike-col">행사가</th>
              <th class="put-head">Put 가격</th>
              <th class="put-head">Put IV</th>
              <th class="put-head">Put OI</th>
              <th class="put-head">Put 거래량</th>
            </tr>
          </thead>
          <tbody id="chainTableBody"></tbody>
        </table>
      </div>
    </div>
  </div>

  <script>
    async function fetchData() {
      var sym = (document.getElementById('symbolInput').value || 'SPY').trim().toUpperCase();
      var price = document.getElementById('priceInput').value;
      var url = '/api/options?symbol=' + encodeURIComponent(sym) + (price ? '&price=' + encodeURIComponent(price) : '');
      try {
        var res = await fetch(url);
        var json = await res.json();
        if (json.ok && json.data) {
          var banner = document.getElementById('syntheticBanner');
          if (banner && json.notice) banner.textContent = json.notice;
          if (banner) banner.style.display = json.synthetic === false ? 'none' : '';
          render(json.data);
        }
      } catch (err) {
        console.error('옵션 데이터 조회 실패:', err);
      }
    }

    function render(data) {
      document.getElementById('currentPrice').textContent = '$' + data.underlyingPrice.toFixed(2);
      document.getElementById('symbolLabel').textContent = data.symbol + ' (Underlying)';
      document.getElementById('maxPainPrice').textContent = '$' + data.maxPain.toFixed(2);
      
      var diff = data.maxPain - data.underlyingPrice;
      var diffPct = (diff / data.underlyingPrice) * 100;
      document.getElementById('maxPainDiff').textContent = (diff >= 0 ? '+' : '') + diff.toFixed(2) + ' (' + diffPct.toFixed(2) + '%)';
      
      document.getElementById('pcrOi').textContent = data.pcrOi !== null ? data.pcrOi : '-';
      var sentKo = data.sentiment === 'bullish' ? '상승 우위 (Bullish)' : (data.sentiment === 'bearish' ? '하방 우위 (Bearish)' : '중립 (Neutral)');
      document.getElementById('sentimentText').textContent = sentKo;
      
      document.getElementById('pcrVolume').textContent = data.pcrVolume !== null ? data.pcrVolume : '-';
      document.getElementById('atmIv').textContent = data.atmIv !== null ? (data.atmIv * 100).toFixed(1) + '%' : '-';

      // Render OI Bars
      var maxOi = 1;
      data.strikes.forEach(function(s) {
        var total = s.callOi + s.putOi;
        if (total > maxOi) maxOi = total;
      });

      var barsHtml = '';
      data.strikes.forEach(function(s) {
        var isMaxPain = s.strike === data.maxPain;
        var callW = ((s.callOi / maxOi) * 100).toFixed(1);
        var putW = ((s.putOi / maxOi) * 100).toFixed(1);
        barsHtml += '<div class="bar-row">' +
          '<span class="bar-label" style="' + (isMaxPain ? 'color:var(--highlight);font-weight:700;' : '') + '">' +
          (isMaxPain ? '★ ' : '') + '$' + s.strike.toFixed(1) + '</span>' +
          '<div class="bar-track">' +
          '<div class="bar-call" style="width:' + callW + '%;" title="Call OI: ' + s.callOi + '"></div>' +
          '<div class="bar-put" style="width:' + putW + '%;" title="Put OI: ' + s.putOi + '"></div>' +
          '</div>' +
          '<span style="width:100px;font-size:0.75rem;color:var(--text-muted);text-align:right;">C ' + s.callOi + ' / P ' + s.putOi + '</span>' +
          '</div>';
      });
      document.getElementById('oiBars').innerHTML = barsHtml;

      // Render Chain Table
      var rowsHtml = '';
      data.strikes.forEach(function(s) {
        var isMaxPain = s.strike === data.maxPain;
        rowsHtml += '<tr>' +
          '<td>' + s.callVolume.toLocaleString() + '</td>' +
          '<td>' + s.callOi.toLocaleString() + '</td>' +
          '<td>' + (s.callIv * 100).toFixed(1) + '%</td>' +
          '<td style="color:var(--call);font-weight:600;">$' + s.callPrice.toFixed(2) + '</td>' +
          '<td class="strike-col ' + (isMaxPain ? 'strike-highlight' : '') + '">$' + s.strike.toFixed(2) + (isMaxPain ? ' ★' : '') + '</td>' +
          '<td style="color:var(--put);font-weight:600;">$' + s.putPrice.toFixed(2) + '</td>' +
          '<td>' + (s.putIv * 100).toFixed(1) + '%</td>' +
          '<td>' + s.putOi.toLocaleString() + '</td>' +
          '<td>' + s.putVolume.toLocaleString() + '</td>' +
          '</tr>';
      });
      document.getElementById('chainTableBody').innerHTML = rowsHtml;
    }

    fetchData();
  </script>
</body>
</html>`;

export function optionsPageResponse(): Response {
  return new Response(OPTIONS_PAGE_HTML, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "x-robots-tag": "noindex, nofollow",
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer",
    },
  });
}
