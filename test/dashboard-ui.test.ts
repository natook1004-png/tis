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
    expect(DASHBOARD_HTML).not.toContain("/api/trade/orders");
    expect(DASHBOARD_HTML).not.toContain("/api/trade/resume");
    expect(DASHBOARD_HTML).not.toContain("/api/trade/");
    const response = dashboardResponse();
    expect(response.headers.get("content-security-policy")).toContain("connect-src 'self'");
    expect(response.headers.get("content-security-policy")).toContain("form-action 'none'");
  });
});
