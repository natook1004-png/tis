export interface LabInfo {
  name: string;
  description: string;
  version: string;
}

export interface ExperimentResult {
  success: boolean;
  details: string;
}

/** Return basic information about the research lab */
export function getLabInfo(): LabInfo {
  return {
    name: "Advanced Research Lab",
    description: "Explore and validate trading strategies with walk‑forward validation and over‑fitting detection.",
    version: "1.0.0",
  };
}

/** Run a simple mock experiment; real implementation will be added later */
export function runExperiment(payload: Record<string, unknown>): ExperimentResult {
  // For now we just echo success if a "strategy" field is provided
  const hasStrategy = typeof payload.strategy === "string" && payload.strategy.length > 0;
  return {
    success: hasStrategy,
    details: hasStrategy ? "Experiment recorded" : "No strategy provided",
  };
}
