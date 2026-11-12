import { finiteNumber, round, upper, type Quality } from "../number.js";

const pairs: Record<string, string> = {
  SNXX: "SNDK",
  CBRG: "CBRS",
  SPCH: "SPCX",
  PALU: "PANW",
  MUU: "MU",
  INTW: "INTC",
  AVL: "AVGO",
  QCML: "QCOM",
  ASMG: "ASML",
  NVDL: "NVDA",
  MVLL: "MRVL",
  AMDL: "AMD",
  COHX: "COHR",
  CSCL: "CSCO",
  LITX: "LITE",
  NEBX: "NBIS",
  CWVX: "CRWV",
  DLLL: "DELL",
  WULX: "WULF",
  IRE: "IREN",
  OKLL: "OKLO",
  SMU: "SMR",
  QSU: "QS",
  NOWL: "NOW",
  CRMG: "CRM",
  PLTU: "PLTR",
  APPX: "APP",
  ROBN: "HOOD",
  RKLX: "RKLB",
  ONDG: "ONDS",
  PLU: "PL",
  IONX: "IONQ",
  CRCA: "CRCL",
  MSTX: "MSTR",
  TSLL: "TSLA",
  AAPU: "AAPL",
  SOXL: "SMH",
  TQQQ: "QQQ",
  SPXL: "SPY",
  URTY: "IWM",
  TECL: "XLK",
  UDOW: "DIA",
  KORU: "EWY",
  JNUG: "GDXJ",
  CURE: "XLV",
};

const exactResearchVerified = new Set(["SNXX", "CBRG", "SPCH", "PALU"]);
const proxy = new Set(["SOXL", "TQQQ", "SPXL", "URTY", "TECL", "UDOW", "KORU", "JNUG", "CURE"]);

export type MappingConfidence =
  | "INDEX_OR_SECTOR_PROXY"
  | "ISSUER_REFERENCED_RESEARCH"
  | "RESEARCH_MAPPING_NEEDS_ISSUER_RECHECK";

export const TIS5_UNDERLYING_MAP: Record<string, { symbol: string; confidence: MappingConfidence }> = Object.fromEntries(
  Object.entries(pairs).map(([ticker, symbol]) => [
    ticker,
    {
      symbol,
      confidence: proxy.has(ticker)
        ? "INDEX_OR_SECTOR_PROXY"
        : exactResearchVerified.has(ticker)
          ? "ISSUER_REFERENCED_RESEARCH"
          : "RESEARCH_MAPPING_NEEDS_ISSUER_RECHECK",
    },
  ]),
);

const DIRECT = new Set(["EQUITY", "COMMON_STOCK", "STOCK", "INDEX_1X"]);

export function resolveUnderlying(ticker: unknown, securityType = "") {
  const symbol = upper(ticker);
  const kind = upper(securityType);
  if (!symbol) {
    return { ticker: symbol, underlyingSymbol: null as string | null, mappingQuality: "UNMEASURED", mappingSource: null as string | null };
  }
  const mapping = TIS5_UNDERLYING_MAP[symbol];
  if (mapping) {
    return {
      ticker: symbol,
      underlyingSymbol: mapping.symbol,
      mappingQuality: mapping.confidence,
      mappingSource: "TIS3_UNDERLYING_ALPHA_SCREEN_114_2026-10-11",
    };
  }
  if (DIRECT.has(kind)) {
    return { ticker: symbol, underlyingSymbol: symbol, mappingQuality: "EXACT_DIRECT_1X", mappingSource: "DECLARED_SECURITY_TYPE" };
  }
  return { ticker: symbol, underlyingSymbol: null as string | null, mappingQuality: "UNMEASURED", mappingSource: null };
}

export type HoldingInput = {
  ticker: string;
  securityType?: string;
  marketValueKrw?: unknown;
  leverageFactor?: unknown;
  underlyingSymbol?: string;
  account?: string;
  lotId?: string;
};

export function aggregateUnderlyingExposure(holdings: HoldingInput[] = [], options: { expectedHoldings?: number } = {}) {
  if (!Array.isArray(holdings)) throw new Error("holdings must be an array");
  const expected = finiteNumber(options.expectedHoldings) ?? 114;
  const mapped = [];
  const missing = [];
  const groups = new Map<string, { underlyingSymbol: string; netExposureKrw: number; grossExposureKrw: number; holdings: string[]; wrappers: number }>();
  const seen = new Set<string>();
  let knownNet = 0;
  let knownGross = 0;
  let knownBase = 0;
  let measuredCount = 0;
  for (let index = 0; index < holdings.length; index += 1) {
    const holding = holdings[index] ?? { ticker: "" };
    const ticker = upper(holding.ticker);
    const account = String(holding.account || "default");
    const key = `${account}|${ticker}|${String(holding.lotId ?? index)}`;
    if (!ticker || seen.has(key)) throw new Error("DUPLICATE_OR_MISSING_POSITION_ID");
    seen.add(key);
    const resolved = resolveUnderlying(ticker, holding.securityType || "");
    const explicit = upper(holding.underlyingSymbol);
    const underlying = explicit || resolved.underlyingSymbol;
    const mappingQuality = explicit ? "CALLER_PROVIDED_NOT_ISSUER_VERIFIED" : resolved.mappingQuality;
    const amount = finiteNumber(holding.marketValueKrw);
    const factor = finiteNumber(holding.leverageFactor);
    const inferred = DIRECT.has(upper(holding.securityType)) ? 1 : null;
    const leverage = factor ?? inferred;
    const reasons: string[] = [];
    if (!underlying) reasons.push("기초자산 없음");
    if (amount === null || amount < 0) reasons.push("평가금액 없음");
    if (leverage === null || leverage === 0) reasons.push("배율 없음");
    const baseValid = amount !== null && amount >= 0;
    if (baseValid) knownBase += amount;
    if (reasons.length) {
      missing.push({ ticker, account, reasons });
      mapped.push({
        ticker,
        underlyingSymbol: underlying || null,
        marketValueKrw: baseValid ? amount : null,
        leverageFactor: leverage,
        economicExposureKrw: null,
        mappingQuality,
        quality: "UNMEASURED" as Quality,
        reasons,
      });
      continue;
    }
    const exposure = (amount ?? 0) * (leverage ?? 0);
    knownNet += exposure;
    knownGross += Math.abs(exposure);
    measuredCount += 1;
    const group = groups.get(underlying ?? "") ?? {
      underlyingSymbol: underlying ?? "",
      netExposureKrw: 0,
      grossExposureKrw: 0,
      holdings: [] as string[],
      wrappers: 0,
    };
    group.netExposureKrw += exposure;
    group.grossExposureKrw += Math.abs(exposure);
    group.holdings.push(ticker);
    if (underlying !== ticker) group.wrappers += 1;
    groups.set(underlying ?? "", group);
    mapped.push({
      ticker,
      underlyingSymbol: underlying,
      marketValueKrw: amount,
      leverageFactor: leverage,
      economicExposureKrw: round(exposure),
      mappingQuality,
      quality: "MEASURED" as Quality,
      reasons: [] as string[],
    });
  }
  const collisions = [...groups.values()]
    .filter((group) => group.holdings.length > 1)
    .map((group) => ({ ...group, netExposureKrw: round(group.netExposureKrw), grossExposureKrw: round(group.grossExposureKrw) }))
    .sort((left, right) => right.grossExposureKrw - left.grossExposureKrw);
  const totalsKnown = missing.length === 0 && holdings.length === expected;
  const unverified = mapped.filter((row) =>
    ["RESEARCH_MAPPING_NEEDS_ISSUER_RECHECK", "INDEX_OR_SECTOR_PROXY", "CALLER_PROVIDED_NOT_ISSUER_VERIFIED"].includes(row.mappingQuality),
  );
  const amountMissing = missing.some((row) => row.reasons.includes("평가금액 없음"));
  return {
    engine: "TIS5_UNDERLYING_EXPOSURE",
    expectedHoldings: expected,
    inputHoldings: holdings.length,
    measuredHoldings: measuredCount,
    unmeasuredHoldings: missing.length,
    quality: (totalsKnown && unverified.length === 0 ? "MEASURED" : holdings.length ? "PARTIAL" : "UNMEASURED") as Quality,
    numericCoverageComplete: totalsKnown,
    issuerMappingVerified: unverified.length === 0,
    unverifiedMappingCount: unverified.length,
    totalPortfolioValueKrw: amountMissing ? null : holdings.length ? round(knownBase) : null,
    grossExposureKrw: totalsKnown ? round(knownGross) : null,
    netExposureKrw: totalsKnown ? round(knownNet) : null,
    measuredSubsetGrossExposureKrw: measuredCount ? round(knownGross) : null,
    measuredSubsetNetExposureKrw: measuredCount ? round(knownNet) : null,
    portfolioLeverageMultiple: totalsKnown && knownBase > 0 ? round(knownGross / knownBase, 4) : null,
    underlyingGroups: [...groups.values()]
      .map((group) => ({ ...group, grossExposureKrw: round(group.grossExposureKrw), netExposureKrw: round(group.netExposureKrw) }))
      .sort((left, right) => right.grossExposureKrw - left.grossExposureKrw),
    overlapGroups: collisions,
    positions: mapped,
    missing,
  };
}
