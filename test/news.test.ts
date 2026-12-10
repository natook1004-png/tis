import { describe, it, expect } from "vitest";
import { getNewsFeed } from "../src/news/feed.js";
import { handleRequest } from "../src/server.js";

describe("Real-time Market News Feed", () => {
  it("returns default news feed items", async () => {
    const news = await getNewsFeed();
    expect(news.length).toBeGreaterThan(0);
    expect(news[0]).toHaveProperty("title");
    expect(news[0]).toHaveProperty("publisher");
    expect(news[0]).toHaveProperty("link");
  });

  it("filters news by ticker symbol", async () => {
    const news = await getNewsFeed("005930");
    expect(news.length).toBeGreaterThan(0);
    expect(news.every((item) => item.relatedTickers.includes("005930"))).toBe(true);
  });

  it("respects limit parameter", async () => {
    const news = await getNewsFeed(undefined, 1);
    expect(news.length).toBe(1);
  });

  it("handles GET /api/news public route in server", async () => {
    const req = new Request("https://tis.local/api/news?limit=2");
    const res = await handleRequest(req, {} as any);
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.news).toBeDefined();
    expect(body.count).toBeLessThanOrEqual(2);
  });
});
