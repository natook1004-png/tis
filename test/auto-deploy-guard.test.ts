import { describe, expect, it } from "vitest";
// @ts-expect-error 시험 환경(Node)에서만 씀
import { readFileSync } from "node:fs";
// @ts-expect-error 순수 JS 스크립트
import { checkAutoDeploy } from "../scripts/auto-deploy-guard.mjs";

describe("자동 배포 관문", () => {
  const paper = '"vars": { "TRADING_MODE": "paper" }';
  it("모의투자 + on 이면 배포", () => expect(checkAutoDeploy("on\n", paper).ok).toBe(true));
  it("현금 운용 표시(off)면 배포 안 함", () => expect(checkAutoDeploy("off", paper).ok).toBe(false));
  it("파일이 없으면 배포 안 함", () => expect(checkAutoDeploy("", paper).ok).toBe(false));
  it("실거래 모드면 배포 안 함", () => expect(checkAutoDeploy("on", '"TRADING_MODE": "live"').ok).toBe(false));
  it("현재 저장소 설정은 자동 배포 허용", () => {
    expect(checkAutoDeploy(readFileSync("AUTO_DEPLOY", "utf8"), readFileSync("wrangler.jsonc", "utf8")).ok).toBe(true);
  });
});
