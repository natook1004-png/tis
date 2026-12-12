import { describe, it, expect, beforeEach } from "vitest";
import {
  createSession,
  validateSession,
  recordSessionError,
  getSessionErrorLogs,
  clearSessionStore,
} from "../src/analysis-session-log.js";

describe("analysis-session-log", () => {
  beforeEach(() => {
    clearSessionStore();
  });

  it("세션 생성 및 유효성 검증이 정상적으로 작동한다", () => {
    const session = createSession("user1", 10000);
    expect(session.sessionId).toMatch(/^sess_/);
    expect(session.userId).toBe("user1");

    const validation = validateSession(session.sessionId);
    expect(validation.valid).toBe(true);
    expect(validation.session?.userId).toBe("user1");
  });

  it("만료된 세션은 무효 처리된다", () => {
    const session = createSession("user2", -1000);
    const validation = validateSession(session.sessionId);
    expect(validation.valid).toBe(false);
    expect(validation.reason).toBe("EXPIRED");
  });

  it("오류 로그 기록 및 조회가 정상 작동한다", () => {
    const session = createSession("user3");
    recordSessionError("Test error 1", { sessionId: session.sessionId, path: "/api/test" });
    recordSessionError("Global error 2");

    const allLogs = getSessionErrorLogs();
    expect(allLogs).toHaveLength(2);

    const sessionLogs = getSessionErrorLogs(session.sessionId);
    expect(sessionLogs).toHaveLength(1);
    expect(sessionLogs[0].message).toBe("Test error 1");
  });
});
