import { RuntimeEnv } from "../../src/env.js";

export function mockEnv(): RuntimeEnv {
  // Minimal mock that satisfies RuntimeEnv requirements for tests.
  // Only properties accessed by optionsScanner are needed.
  return {
    TIS_CACHE: {
      get: async () => null,
      put: async () => undefined,
    } as any,
    // Add any other env fields accessed elsewhere if needed.
  } as any;
}
