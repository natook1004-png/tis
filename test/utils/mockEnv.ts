import type { RuntimeEnv } from "../../src/env.js";

export function mockEnv(): RuntimeEnv {
  // Minimal stub satisfying RuntimeEnv interface used in alerts
  // @ts-ignore – only fields accessed are provided
  return {
    TIS_CACHE: {
      get: async () => null,
      put: async () => undefined,
    },
    // other env properties can be undefined for this test
  } as unknown as RuntimeEnv;
}
