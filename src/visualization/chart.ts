export interface DataPoint {
  label: string;
  value: number;
  secondary?: number;
  signal?: string;
}

export interface ChartOptions {
  title?: string;
  width?: number;
  height?: number;
  showGrid?: boolean;
  color?: string;
}

export function formatChartDataFromBars(bars: Array<{ date?: string; time?: string; close: number; volume?: number }>): DataPoint[] {
  return bars.map((b) => ({
    label: b.date || b.time || "",
    value: b.close,
    secondary: b.volume,
  }));
}

export function generateSvgChart(data: DataPoint[], options: ChartOptions = {}): string {
  const width = options.width ?? 600;
  const height = options.height ?? 300;
  const padding = 40;
  const title = options.title ?? "Chart Visualizer";
  const color = options.color ?? "#d6b07a";

  if (!data || data.length === 0) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}"><text x="${width / 2}" y="${height / 2}" fill="#a39e94" text-anchor="middle">No data</text></svg>`;
  }

  const values = data.map((d) => d.value);
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const range = maxVal - minVal || 1;

  const chartW = width - padding * 2;
  const chartH = height - padding * 2;

  const points = data.map((d, i) => {
    const x = padding + (i / Math.max(1, data.length - 1)) * chartW;
    const y = height - padding - ((d.value - minVal) / range) * chartH;
    return { x, y, label: d.label, value: d.value, signal: d.signal };
  });

  const pathD = points.reduce((acc, p, i) => `${acc} ${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`, "");
  const areaD = `${pathD} L ${points[points.length - 1].x.toFixed(1)} ${(height - padding).toFixed(1)} L ${padding} ${(height - padding).toFixed(1)} Z`;

  const circles = points
    .map(
      (p) => `<g class="data-point" transform="translate(${p.x.toFixed(1)},${p.y.toFixed(1)})">
      <circle r="4" fill="${color}" stroke="#12151c" stroke-width="2"/>
      <title>${p.label}: ${p.value.toLocaleString()}${p.signal ? ` (${p.signal})` : ""}</title>
    </g>`
    )
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" class="tis-chart">
  <style>
    .tis-chart { font-family: -apple-system, sans-serif; background: #12151c; border-radius: 8px; }
    .axis { stroke: rgba(243,240,232,0.2); }
    .line { fill: none; stroke: ${color}; stroke-width: 2.5; stroke-linecap: round; }
    .area { fill: ${color}; fill-opacity: 0.12; }
    .title { fill: #f3f0e8; font-size: 14px; font-weight: bold; }
    .legend { fill: #a39e94; font-size: 10px; }
    .data-point:hover circle { r: 6; fill: #ffffff; cursor: pointer; }
  </style>
  <text x="${padding}" y="24" class="title">${title}</text>
  <text x="${width - padding}" y="24" class="legend" text-anchor="end">Min: ${minVal.toLocaleString()} | Max: ${maxVal.toLocaleString()}</text>
  <line x1="${padding}" y1="${height - padding}" x2="${width - padding}" y2="${height - padding}" class="axis" />
  <line x1="${padding}" y1="${padding}" x2="${padding}" y2="${height - padding}" class="axis" />
  <path d="${areaD}" class="area" />
  <path d="${pathD}" class="line" />
  ${circles}
</svg>`;
}

export function renderInteractiveChartPage(title: string, data: DataPoint[]): string {
  const svg = generateSvgChart(data, { title, width: 800, height: 400 });
  return `<!doctype html>
<html lang="ko">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title} - TIS Visualization</title>
  <style>
    body { background: #090b10; color: #f3f0e8; font-family: -apple-system, sans-serif; margin: 0; padding: 20px; display: flex; flex-direction: column; align-items: center; }
    .container { max-width: 840px; width: 100%; }
    h1 { font-size: 20px; margin-bottom: 16px; color: #d6b07a; }
    .chart-box { background: #12151c; border: 1px solid rgba(243,240,232,0.1); border-radius: 12px; padding: 16px; box-shadow: 0 8px 24px rgba(0,0,0,0.4); }
  </style>
</head>
<body>
  <div class="container">
    <h1>${title}</h1>
    <div class="chart-box">
      ${svg}
    </div>
  </div>
</body>
</html>`;
}
