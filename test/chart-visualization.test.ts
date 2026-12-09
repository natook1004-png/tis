import { describe, expect, it } from "vitest";
import { formatChartDataFromBars, generateSvgChart, renderInteractiveChartPage } from "../src/visualization/chart.js";

describe("Visualization Chart Module", () => {
  it("formats bar data correctly into DataPoints", () => {
    const bars = [
      { date: "2026-12-01", close: 100, volume: 5000 },
      { date: "2026-12-02", close: 110, volume: 6000 },
    ];
    const data = formatChartDataFromBars(bars);
    expect(data).toHaveLength(2);
    expect(data[0]).toEqual({ label: "2026-12-01", value: 100, secondary: 5000 });
  });

  it("generates SVG chart string with data points", () => {
    const data = [
      { label: "T1", value: 50 },
      { label: "T2", value: 80 },
    ];
    const svg = generateSvgChart(data, { title: "Test Chart" });
    expect(svg).toContain("<svg");
    expect(svg).toContain("Test Chart");
    expect(svg).toContain("data-point");
  });

  it("renders empty state SVG when no data provided", () => {
    const svg = generateSvgChart([]);
    expect(svg).toContain("No data");
  });

  it("renders full interactive HTML page", () => {
    const html = renderInteractiveChartPage("Demo Page", [{ label: "Day 1", value: 10 }]);
    expect(html).toContain("<!doctype html>");
    expect(html).toContain("Demo Page");
    expect(html).toContain("<svg");
  });
});
