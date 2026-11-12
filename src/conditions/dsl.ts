import type { Bar } from "../analysis/bars.js";
import { exponentialMovingAverage, relativeStrengthIndex, simpleMovingAverage } from "../indicators/series.js";
import { mean, type Quality } from "../number.js";

export class ConditionSyntaxError extends Error {
  constructor(message: string) {
    super(message);
  }
}

type Expr =
  | { type: "num"; value: number }
  | { type: "series"; name: SeriesName }
  | { type: "unary"; op: "-"; value: Expr }
  | { type: "binary"; op: string; left: Expr; right: Expr }
  | { type: "not"; value: Expr }
  | { type: "call"; name: string; args: Expr[]; offset: number };

type SeriesName = "open" | "high" | "low" | "close" | "volume";

const SERIES = new Set<SeriesName>(["open", "high", "low", "close", "volume"]);
const FUNCTIONS = new Set(["SMA", "EMA", "RSI", "REF", "RANGE_PCT", "VOLUME_RATIO", "VOLATILITY"]);
const MAX_LENGTH = 2000;
const MAX_DEPTH = 32;

type Token =
  | { type: "num"; value: number }
  | { type: "id"; value: string }
  | { type: "op"; value: string }
  | { type: "eof" };

export type ConditionValue = number | boolean | null;

export type ConditionResult = {
  value: ConditionValue;
  quality: Quality;
  missing: string[];
};

export function evaluateCondition(source: string, bars: readonly Bar[]): ConditionResult {
  const expression = parseCondition(source);
  const missing: string[] = [];
  const value = evalExpr(expression, bars, 0, missing);
  const quality: Quality = value === null ? (missing.length ? "UNMEASURED" : "UNMEASURED") : missing.length ? "PARTIAL" : "MEASURED";
  return { value, quality, missing };
}

function isOp(token: Token, value?: string): token is { type: "op"; value: string } {
  return token.type === "op" && (value === undefined || token.value === value);
}

export function parseCondition(source: string): Expr {
  if (source.length > MAX_LENGTH) throw new ConditionSyntaxError("EXPRESSION_TOO_LONG");
  if (/[;`${}\\]/.test(source) || source.includes("..")) throw new ConditionSyntaxError("UNSUPPORTED_SYNTAX");
  const tokens = tokenize(source);
  let index = 0;
  const peek = () => tokens[index] ?? { type: "eof" as const };
  const eat = () => {
    const token = peek();
    index += 1;
    return token;
  };
  const parseOr = (depth: number): Expr => {
    let left = parseAnd(depth + 1);
    while (isOp(peek(), "OR")) {
      eat();
      left = { type: "binary", op: "OR", left, right: parseAnd(depth + 1) };
    }
    return left;
  };
  const parseAnd = (depth: number): Expr => {
    let left = parseNot(depth + 1);
    while (isOp(peek(), "AND")) {
      eat();
      left = { type: "binary", op: "AND", left, right: parseNot(depth + 1) };
    }
    return left;
  };
  const parseNot = (depth: number): Expr => {
    if (depth > MAX_DEPTH) throw new ConditionSyntaxError("EXPRESSION_TOO_DEEP");
    if (isOp(peek(), "NOT")) {
      eat();
      return { type: "not", value: parseNot(depth + 1) };
    }
    return parseComparison(depth);
  };
  const parseComparison = (depth: number): Expr => {
    const left = parseSum(depth + 1);
    const op = peek();
    if (op.type === "op" && [">", ">=", "<", "<=", "==", "!="].includes(op.value)) {
      eat();
      return { type: "binary", op: op.value, left, right: parseSum(depth + 1) };
    }
    return left;
  };
  const parseSum = (depth: number): Expr => {
    let left = parseProduct(depth + 1);
    while (true) {
      const token = peek();
      if (!isOp(token, "+") && !isOp(token, "-")) break;
      eat();
      left = { type: "binary", op: token.value, left, right: parseProduct(depth + 1) };
    }
    return left;
  };
  const parseProduct = (depth: number): Expr => {
    let left = parseUnary(depth + 1);
    while (true) {
      const token = peek();
      if (!isOp(token, "*") && !isOp(token, "/")) break;
      eat();
      left = { type: "binary", op: token.value, left, right: parseUnary(depth + 1) };
    }
    return left;
  };
  const parseUnary = (depth: number): Expr => {
    if (depth > MAX_DEPTH) throw new ConditionSyntaxError("EXPRESSION_TOO_DEEP");
    if (isOp(peek(), "-")) {
      eat();
      return { type: "unary", op: "-", value: parseUnary(depth + 1) };
    }
    return parsePrimary(depth);
  };
  const parsePrimary = (depth: number): Expr => {
    const token = peek();
    if (token.type === "num") {
      eat();
      return { type: "num", value: token.value };
    }
    if (isOp(token, "(")) {
      eat();
      const inner = parseOr(depth + 1);
      if (!isOp(peek(), ")")) throw new ConditionSyntaxError("EXPECTED_RPAREN");
      eat();
      return inner;
    }
    if (token.type === "id") {
      eat();
      const name = token.value.toUpperCase();
      if (isOp(peek(), "(")) {
        if (!FUNCTIONS.has(name)) throw new ConditionSyntaxError(`UNKNOWN_FUNCTION:${name}`);
        eat();
        const args: Expr[] = [];
        if (!isOp(peek(), ")")) {
          args.push(parseOr(depth + 1));
          while (isOp(peek(), ",")) {
            eat();
            args.push(parseOr(depth + 1));
          }
        }
        if (!isOp(peek(), ")")) throw new ConditionSyntaxError("EXPECTED_RPAREN");
        eat();
        let offset = 0;
        if (isOp(peek(), "[")) {
          eat();
          const offsetToken = eat();
          if (offsetToken.type !== "num" || !Number.isInteger(offsetToken.value) || offsetToken.value < 0) {
            throw new ConditionSyntaxError("OFFSET_MUST_BE_NONEGATIVE_INTEGER");
          }
          offset = offsetToken.value;
          if (!isOp(peek(), "]")) throw new ConditionSyntaxError("EXPECTED_RBRACKET");
          eat();
        }
        return { type: "call", name, args, offset };
      }
      if (!SERIES.has(name.toLowerCase() as SeriesName)) throw new ConditionSyntaxError(`UNKNOWN_IDENTIFIER:${name}`);
      return { type: "series", name: name.toLowerCase() as SeriesName };
    }
    throw new ConditionSyntaxError("UNEXPECTED_TOKEN");
  };
  const expression = parseOr(0);
  if (peek().type !== "eof") throw new ConditionSyntaxError("TRAILING_TOKEN");
  return expression;
}

function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let index = 0;
  const isDigit = (char: string) => char >= "0" && char <= "9";
  while (index < source.length) {
    const char = source[index] ?? "";
    if (/\s/.test(char)) {
      index += 1;
      continue;
    }
    const two = source.slice(index, index + 2);
    if ([">=", "<=", "==", "!="].includes(two)) {
      tokens.push({ type: "op", value: two });
      index += 2;
      continue;
    }
    if ("+-*/(),<>[]".includes(char)) {
      tokens.push({ type: "op", value: char });
      index += 1;
      continue;
    }
    if (isDigit(char) || (char === "." && isDigit(source[index + 1] ?? ""))) {
      const start = index;
      index += 1;
      while (isDigit(source[index] ?? "") || source[index] === ".") index += 1;
      const text = source.slice(start, index);
      if (!/^\d+(\.\d+)?$|^\.\d+$/.test(text)) throw new ConditionSyntaxError("BAD_NUMBER");
      tokens.push({ type: "num", value: Number(text) });
      continue;
    }
    if (/[A-Za-z_]/.test(char)) {
      const start = index;
      index += 1;
      while (/[A-Za-z0-9_]/.test(source[index] ?? "")) index += 1;
      const word = source.slice(start, index);
      const upper = word.toUpperCase();
      if (upper === "AND" || upper === "OR" || upper === "NOT") tokens.push({ type: "op", value: upper });
      else tokens.push({ type: "id", value: word });
      continue;
    }
    throw new ConditionSyntaxError("UNSUPPORTED_SYNTAX");
  }
  tokens.push({ type: "eof" });
  return tokens;
}

function seriesValues(bars: readonly Bar[], name: SeriesName, end: number): number[] {
  const values: number[] = [];
  for (let index = 0; index < end; index += 1) {
    const bar = bars[index];
    if (!bar) return [];
    const value = bar[name];
    if (value === null || !Number.isFinite(value)) return [];
    values.push(value);
  }
  return values;
}

function evalExpr(expr: Expr, bars: readonly Bar[], offset: number, missing: string[]): ConditionValue {
  const end = bars.length - offset;
  if (end < 0) return markMissing(missing, "OFFSET");
  switch (expr.type) {
    case "num":
      return expr.value;
    case "series": {
      const bar = bars[end - 1];
      const value = bar ? bar[expr.name] : null;
      return value === null || value === undefined ? markMissing(missing, expr.name) : value;
    }
    case "unary": {
      const value = evalExpr(expr.value, bars, offset, missing);
      return typeof value === "number" ? -value : null;
    }
    case "not": {
      const value = evalExpr(expr.value, bars, offset, missing);
      return typeof value === "boolean" ? !value : null;
    }
    case "call":
      return evalCall(expr, bars, offset, missing);
    case "binary":
      return evalBinary(expr.op, evalExpr(expr.left, bars, offset, missing), evalExpr(expr.right, bars, offset, missing));
    default:
      return null;
  }
}

function evalCall(expr: Extract<Expr, { type: "call" }>, bars: readonly Bar[], offset: number, missing: string[]): ConditionValue {
  const at = offset + expr.offset;
  const end = bars.length - at;
  if (expr.name === "RANGE_PCT" || expr.name === "VOLUME_RATIO" || expr.name === "VOLATILITY") {
    const window = numericArg(expr.args[0], bars, at, missing);
    if (window === null || !Number.isInteger(window) || window <= 0 || end < window) return markMissing(missing, expr.name);
    const slice = bars.slice(end - window, end);
    if (expr.name === "RANGE_PCT") {
      const last = slice.at(-1);
      if (!last || last.close <= 0) return markMissing(missing, expr.name);
      const high = Math.max(...slice.map((bar) => bar.high));
      const low = Math.min(...slice.map((bar) => bar.low));
      return ((high - low) / last.close) * 100;
    }
    if (expr.name === "VOLUME_RATIO") {
      if (end < window + 1) return markMissing(missing, expr.name);
      const last = bars[end - 1];
      const prior = bars.slice(end - window - 1, end - 1).map((bar) => bar.volume);
      const average = mean(prior);
      if (!last || average === null || average <= 0) return markMissing(missing, expr.name);
      return last.volume / average;
    }
    const returns: number[] = [];
    for (let index = end - window; index < end; index += 1) {
      const previous = bars[index - 1];
      const current = bars[index];
      if (!previous || !current || previous.close <= 0) return markMissing(missing, expr.name);
      returns.push((current.close / previous.close - 1) * 100);
    }
    const average = mean(returns);
    if (average === null || returns.length < 2) return markMissing(missing, expr.name);
    const variance = returns.reduce((sum, value) => sum + (value - average) ** 2, 0) / (returns.length - 1);
    return Math.sqrt(variance);
  }
  const seriesArg = expr.args[0];
  if (!seriesArg || seriesArg.type !== "series") return markMissing(missing, expr.name);
  const values = seriesValues(bars, seriesArg.name, end);
  if (!values.length) return markMissing(missing, expr.name);
  if (expr.name === "REF") {
    const lookback = numericArg(expr.args[1], bars, at, missing);
    if (lookback === null || !Number.isInteger(lookback) || lookback < 0 || lookback >= values.length) return markMissing(missing, "REF");
    return values[values.length - 1 - lookback] ?? null;
  }
  const period = numericArg(expr.args[1], bars, at, missing);
  if (period === null || !Number.isInteger(period) || period <= 0) return markMissing(missing, expr.name);
  if (expr.name === "SMA") return simpleMovingAverage(values, period) ?? markMissing(missing, "SMA");
  if (expr.name === "EMA") return exponentialMovingAverage(values, period) ?? markMissing(missing, "EMA");
  if (expr.name === "RSI") return relativeStrengthIndex(values, period) ?? markMissing(missing, "RSI");
  return markMissing(missing, expr.name);
}

function numericArg(expr: Expr | undefined, bars: readonly Bar[], offset: number, missing: string[]): number | null {
  if (!expr) return null;
  const value = evalExpr(expr, bars, offset, missing);
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function evalBinary(op: string, left: ConditionValue, right: ConditionValue): ConditionValue {
  if (op === "AND") {
    if (left === false || right === false) return false;
    if (left === true && right === true) return true;
    return null;
  }
  if (op === "OR") {
    if (left === true || right === true) return true;
    if (left === false && right === false) return false;
    return null;
  }
  if (typeof left !== "number" || typeof right !== "number") return null;
  switch (op) {
    case "+":
      return left + right;
    case "-":
      return left - right;
    case "*":
      return left * right;
    case "/":
      return right === 0 ? null : left / right;
    case ">":
      return left > right;
    case ">=":
      return left >= right;
    case "<":
      return left < right;
    case "<=":
      return left <= right;
    case "==":
      return left === right;
    case "!=":
      return left !== right;
    default:
      return null;
  }
}

function markMissing(missing: string[], name: string): null {
  if (!missing.includes(name)) missing.push(name);
  return null;
}

export const REVERSAL_CONDITION = [
  "SMA(close, 112) < SMA(close, 224)",
  "AND SMA(close, 224) < SMA(close, 448)",
  "AND RANGE_PCT(20) <= 25",
  "AND SMA(close, 112) >= SMA(close, 112)[20] * 0.99",
].join(" ");

export const REVERSAL_CONFIRMATION = [
  REVERSAL_CONDITION,
  "AND REF(close, 1) <= SMA(close, 112)[1]",
  "AND close >= SMA(close, 112)",
  "AND VOLUME_RATIO(20) >= 1.2",
].join(" ");
