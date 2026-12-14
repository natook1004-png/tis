import { describe, it, expect } from "vitest";
import { createAlert, listAlerts } from "../src/alerts.js";
import { mockEnv } from "./utils/mockEnv.js";

describe("Alert system", () => {
  it("creates and lists alerts", async () => {
    const env = mockEnv();
    const body = { userId: "user1", condition: "price>100", channel: "web" };
    const createRes = await createAlert(env, body);
    expect(createRes.status).toBe(200);
    const listRes = await listAlerts(env, "user1");
    const data = await listRes.json();
    expect(data.alerts).toBeArray();
    expect(data.alerts[0].condition).toBe("price>100");
  });
});
