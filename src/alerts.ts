type Alert = {
  id: string;
  ticker: string;
  condition: string;
  message: string;
  createdAt: string;
};

let alerts: Alert[] = [];

export function addAlert(alert: Omit<Alert, "id" | "createdAt">): Alert {
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const full: Alert = { id, createdAt, ...alert };
  alerts.push(full);
  return full;
}

export function listAlerts(): Alert[] {
  return [...alerts];
}

export function clearAlerts(): void {
  alerts = [];
}
