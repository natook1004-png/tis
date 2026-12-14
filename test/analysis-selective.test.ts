import { computeSelectedIndicators } from "../src/analysis/selective.js";
import { generateBars } from "./utils/bar-generator.js"; // assume helper exists

test("computeSelectedIndicators returns only requested keys", () => {
  const bars = generateBars(30);
  const selected = ["ret1", "rsi14"];
  const result = computeSelectedIndicators(bars, selected);
  expect(Object.keys(result)).toEqual(selected);
});

test("empty selection falls back to full set", () => {
  const bars = generateBars(30);
  const result = computeSelectedIndicators(bars, []);
  const full = computeSelectedIndicators(bars, Object.keys(result));
  expect(result).toEqual(full);
});
