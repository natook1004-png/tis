import { RuntimeEnv } from "../../src/env.js";

export function mockEnv(): RuntimeEnv {
  // Minimal mock fulfilling RuntimeEnv interface used in tests.
  // @ts-ignore – only needed properties are provided.
  return {
    TIS_CACHE: {
      get: async () => null,
      put: async () => undefined,
    },
    // Add any env vars accessed by the scanner (none currently).
  } as unknown as RuntimeEnv;
}
