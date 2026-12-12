export interface UserSession {
  sessionId: string;
  userId: string;
  createdAt: number;
  expiresAt: number;
}

export interface ErrorLogEntry {
  id: string;
  sessionId?: string;
  timestamp: string;
  message: string;
  stack?: string;
  path?: string;
}

const sessions = new Map<string, UserSession>();
const errorLogs: ErrorLogEntry[] = [];
const MAX_LOGS = 100;

export function createSession(userId: string, ttlMs = 3600000): UserSession {
  const sessionId = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const now = Date.now();
  const session: UserSession = {
    sessionId,
    userId,
    createdAt: now,
    expiresAt: now + ttlMs,
  };
  sessions.set(sessionId, session);
  return session;
}

export function validateSession(sessionId: string): { valid: boolean; session?: UserSession; reason?: string } {
  const session = sessions.get(sessionId);
  if (!session) {
    return { valid: false, reason: "NOT_FOUND" };
  }
  if (Date.now() > session.expiresAt) {
    sessions.delete(sessionId);
    return { valid: false, reason: "EXPIRED" };
  }
  return { valid: true, session };
}

export function recordSessionError(message: string, options: { sessionId?: string; stack?: string; path?: string } = {}): ErrorLogEntry {
  const entry: ErrorLogEntry = {
    id: `err_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    sessionId: options.sessionId,
    timestamp: new Date().toISOString(),
    message,
    stack: options.stack,
    path: options.path,
  };
  errorLogs.unshift(entry);
  if (errorLogs.length > MAX_LOGS) {
    errorLogs.pop();
  }
  return entry;
}

export function getSessionErrorLogs(sessionId?: string): ErrorLogEntry[] {
  if (sessionId) {
    return errorLogs.filter((log) => log.sessionId === sessionId);
  }
  return [...errorLogs];
}

export function clearSessionStore(): void {
  sessions.clear();
  errorLogs.length = 0;
}
