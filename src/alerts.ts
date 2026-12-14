import { json } from "./http.js";
import type { RuntimeEnv } from "./env.js";

// Simple in‑memory alert store (reset on each worker restart)
interface Alert {
  id: string;
  userId: string;
  condition: string; // e.g., "price>100"
  channel: "web" | "email"; // delivery method placeholder
}

const alerts: Alert[] = [];

function generateId(): string {
  return Math.random().toString(36).substring(2, 10);
}

export async function createAlert(env: RuntimeEnv, body: Record<string, unknown>) {
  const userId = String(body.userId ?? "anonymous");
  const condition = String(body.condition ?? "");
  const channel = (body.channel === "email" ? "email" : "web") as const;
  const alert: Alert = { id: generateId(), userId, condition, channel };
  alerts.push(alert);
  return json({ ok: true, alert });
}

export async function listAlerts(env: RuntimeEnv, userId: string) {
  const userAlerts = alerts.filter((a) => a.userId === userId);
  return json({ ok: true, alerts: userAlerts });
}
