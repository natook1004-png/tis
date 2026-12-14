import { describe, it, expect, beforeEach } from "vitest";
import { addAlert, listAlerts, clearAlerts } from "../src/alerts.js";

describe("alerts module", () => {
  beforeEach(() => {
    clearAlerts();
  });

  it("adds and lists alerts", () => {
    const a = addAlert({ ticker: "AAPL", condition: "price>150", message: "Price high" });
    const alerts = listAlerts();
    expect(alerts.length).toBe(1);
    expect(alerts[0].id).toBe(a.id);
    expect(alerts[0].ticker).toBe("AAPL");
  });
});
