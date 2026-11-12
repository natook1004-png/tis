import { finiteNumber, round, type Quality } from "../number.js";

export const TIS5_COMPREHENSIVE_WEIGHTS = {
  financial: 20,
  market: 25,
  risk: 21,
  technical: 13,
  behavior: 13,
  esg: 8,
} as const;

export const TIS5_UPSIDE_WEIGHTS = {
  discount: 40,
  upwardRevision: 20,
  analyst: 15,
  technical: 15,
  eps: 10,
} as const;

const SCORE_KEYS = ["comprehensiveV4", "upsideV2", "upsidePct", "momentum", "technical", "macro"] as const;
export type ScoreKey = (typeof SCORE_KEYS)[number];

type Axis = {
  score: number | null;
  quality: Quality;
  coverage?: number;
  missing: string[];
};

function weightedAxis(inputs: unknown, weights: Record<string, number>, label: string): Axis {
  if (!inputs || typeof inputs !== "object") {
    return { score: null, quality: "UNMEASURED", missing: Object.keys(weights) };
  }
  const record = inputs as Record<string, unknown>;
  let weighted = 0;
  let coverage = 0;
  const missing: string[] = [];
  for (const [name, weight] of Object.entries(weights)) {
    const value = finiteNumber(record[name]);
    if (value === null) {
      missing.push(name);
      continue;
    }
    if (value < 0 || value > 100) throw new Error(`${label}_FACTOR_RANGE:${name}`);
    weighted += value * weight;
    coverage += weight;
  }
  return {
    score: missing.length ? null : round(weighted / 100, 2),
    quality: missing.length ? "PARTIAL" : "MEASURED",
    coverage: coverage / 100,
    missing,
  };
}

export function calculateLegacyTisScore(input: Record<string, unknown> = {}) {
  const comprehensiveAxis = weightedAxis(input.comprehensiveFactors, TIS5_COMPREHENSIVE_WEIGHTS, "COMPREHENSIVE");
  const upsideAxis = weightedAxis(input.upsideFactors, TIS5_UPSIDE_WEIGHTS, "UPSIDE");
  const fields = Object.fromEntries(SCORE_KEYS.map((key) => [key, finiteNumber(input[key])])) as Record<
    ScoreKey,
    number | null
  >;
  if (fields.comprehensiveV4 === null) fields.comprehensiveV4 = comprehensiveAxis.score;
  if (fields.upsideV2 === null) fields.upsideV2 = upsideAxis.score;
  const missing = SCORE_KEYS.filter((key) => fields[key] === null);
  const invalid = SCORE_KEYS.filter((key) => {
    const value = fields[key];
    return value !== null && key !== "upsidePct" && (value < 0 || value > 100);
  });
  if (invalid.length) throw new Error(`TIS_SCORE_RANGE:${invalid.join(",")}`);
  const completeness = (SCORE_KEYS.length - missing.length) / SCORE_KEYS.length;
  const base = {
    formula: "TIS_V4_COMPOSITION",
    componentScores: fields,
    comprehensiveAxis,
    upsideAxis,
    coverage: round(completeness, 4),
    missing: [...missing],
  };
  if (missing.length) {
    return {
      ...base,
      score: null,
      expertScore: null,
      quality: (completeness === 0 ? "UNMEASURED" : "PARTIAL") as Quality,
    };
  }
  const expert =
    0.4 * (fields.comprehensiveV4 ?? 0) + 0.35 * (fields.upsideV2 ?? 0) + 0.25 * Math.min(fields.upsidePct ?? 0, 100);
  const score =
    0.6 * expert + 0.15 * (fields.momentum ?? 0) + 0.15 * (fields.technical ?? 0) + 0.1 * (fields.macro ?? 0);
  return {
    ...base,
    score: round(Math.max(0, Math.min(100, score)), 2),
    expertScore: round(expert, 2),
    quality: "MEASURED" as Quality,
    coverage: 1,
    missing: [] as string[],
  };
}
