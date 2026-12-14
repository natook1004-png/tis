import { describe, it, expect } from "vitest";
import { handleRequest } from "../src/server.js";
import { Env } from "../src/env.js";

describe("Advanced Research Lab API", () => {
  it("GET /api/research/lab returns lab info", async () => {
    const req = new Request("http://localhost/api/research/lab", { method: "GET" });
    const resp = await handleRequest(req, {} as unknown as Env);
    expect(resp.status).toBe(200);
    const data = await resp.json();
    expect(data.labInfo).toBeDefined();
    expect(data.labInfo.name).toBe("Advanced Research Lab");
  });

  it("POST /api/research/experiment validates payload", async () => {
    const payload = { strategy: "test-strategy" };
    const req = new Request("http://localhost/api/research/experiment", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const resp = await handleRequest(req, {} as unknown as Env);
    expect(resp.status).toBe(200);
    const data = await resp.json();
    expect(data.success).toBe(true);
  });
});
