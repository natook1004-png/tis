// 자동 배포 관문 (2026-12-09, owner: claude, 소유자 결정: 모의투자 동안만 자동 배포)
// Cloudflare Workers Builds 배포 명령: npm run deploy:auto
// 아래 둘 다 맞을 때만 배포한다. 하나라도 아니면 실패로 끝내 배포하지 않는다(그때는 소유자가 직접 배포).
//   1) 저장소 루트 AUTO_DEPLOY 파일 내용이 "on" — 실제 현금을 넣을 때 소유자가 "off"로 바꾼다
//   2) wrangler.jsonc vars 의 TRADING_MODE 가 "paper"
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

export function checkAutoDeploy(flagText, wranglerText) {
  const reasons = [];
  const flag = String(flagText ?? "").trim().toLowerCase();
  if (flag !== "on") reasons.push(`AUTO_DEPLOY 파일이 "on"이 아님("${flag || "없음"}") — 실제 현금 운용 중이면 자동 배포하지 않음`);
  const m = String(wranglerText ?? "").match(/"TRADING_MODE"\s*:\s*"([^"]*)"/);
  const mode = m ? m[1] : "";
  if (mode !== "paper") reasons.push(`wrangler.jsonc TRADING_MODE가 "paper"가 아님("${mode || "없음"}")`);
  return { ok: reasons.length === 0, reasons };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const read = (f) => { try { return readFileSync(path.join(root, f), "utf8"); } catch { return ""; } };
  const r = checkAutoDeploy(read("AUTO_DEPLOY"), read("wrangler.jsonc"));
  if (!r.ok) {
    console.error("자동 배포 중단:\n- " + r.reasons.join("\n- ") + "\n소유자가 직접 배포하세요(npx wrangler deploy).");
    process.exit(1);
  }
  console.log("자동 배포 허용: 모의투자(paper) + AUTO_DEPLOY=on");
}
