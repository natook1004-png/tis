import { describe, expect, it } from "vitest";
import { DASHBOARD_HTML, dashboardResponse } from "../src/dashboard.js";

describe("dashboard presentation", () => {
  it("renders an ERP shell without order controls", () => {
    expect(DASHBOARD_HTML).toContain("TIS 대시보드");
    expect(DASHBOARD_HTML).toContain('href="#status"');
    expect(DASHBOARD_HTML).toContain('href="#signals"');
    expect(DASHBOARD_HTML).toContain('href="#journal"');
    expect(DASHBOARD_HTML).toContain("position:sticky");
    expect(DASHBOARD_HTML).toContain("--sidebar");
    expect(DASHBOARD_HTML).toContain('data-theme');
    expect(DASHBOARD_HTML).toContain("tabbar");
    expect(DASHBOARD_HTML).toContain("미측정");
    expect(DASHBOARD_HTML).toContain('t="dark"');
    expect(DASHBOARD_HTML).toContain('id="pnlChart"');
    expect(DASHBOARD_HTML).toContain('id="allocChart"');
    expect(DASHBOARD_HTML).toContain("cards-only");
    expect(DASHBOARD_HTML).toContain("skel");
    expect(DASHBOARD_HTML).toContain("없는 값은 0으로 넣지 않습니다");
    expect(DASHBOARD_HTML).toContain("areachart-x");
    expect(DASHBOARD_HTML).toContain("hbar-k");
    expect(DASHBOARD_HTML).toContain('preserveAspectRatio="none"');
    expect(DASHBOARD_HTML).not.toContain("/api/trade/orders");
    expect(DASHBOARD_HTML).not.toContain("/api/trade/resume");
    expect(DASHBOARD_HTML).not.toContain("/api/trade/");
    const response = dashboardResponse();
    expect(response.headers.get("content-security-policy")).toContain("connect-src 'self'");
    expect(response.headers.get("content-security-policy")).toContain("form-action 'none'");
  });
});
