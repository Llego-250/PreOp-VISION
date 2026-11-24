/** Runtime configuration (Vite env). */
export const config = {
  /** Default reference model shown in the workspace (D-02 will set the real package). */
  defaultModelId: import.meta.env.VITE_DEFAULT_MODEL_ID ?? 'open-anatomy-3d-male',
  /** Compile-time constant, so mock-only code is dropped from builds without mocking. */
  apiMocking: import.meta.env.VITE_API_MOCKING === 'enabled',
  /** NFR-004 / §9.4: cap device pixel ratio to bound GPU load. */
  maxDpr: 1.75,
} as const;
