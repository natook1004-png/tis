// 큰 파일 규칙(2026-12-11): 추적 소스 파일이 90 KB 또는 상한(caps)을 넘으면 실패.
// 넘으면 새 기능을 새 모듈(src/<영역>/<기능>.ts)로 옮긴다. 설정: large-files.json
import { describe, it, expect } from "vitest";
// @ts-expect-error 시험 환경(Node)에서만 씀
import { readFileSync, statSync, existsSync } from "node:fs";
// @ts-expect-error 시험 환경(Node)에서만 씀
import { execFileSync } from "node:child_process";

describe("큰 파일 규칙", () => {
  it("90 KB(또는 caps 상한)를 넘는 추적 소스 파일이 없다", () => {
    const cfg = JSON.parse(readFileSync("large-files.json", "utf8"));
    const files = execFileSync("git", ["ls-files"], { encoding: "utf8" }).split("\n").filter(Boolean);
    const bad: string[] = [];
    for (const f of files) {
      if (cfg.exclude.some((x: string) => f === x || f.startsWith(x)) || !cfg.extensions.some((e: string) => f.endsWith(e)) || !existsSync(f)) continue;
      const size = statSync(f).size;
      const cap = cfg.caps[f] ?? cfg.limit;
      if (size > cap) bad.push(`${f} ${size} B > ${cap} B`);
    }
    expect(bad).toEqual([]);
  });
});
