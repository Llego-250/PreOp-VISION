import { config } from '@/app/config';

export type GpuTier = 'low' | 'balanced' | 'high';

export interface GpuQualityPreset {
  tier: GpuTier;
  label: string;
  /** Upper bound for Three.js Canvas devicePixelRatio. */
  maxDpr: number;
  /** Disable MSAA on low-bandwidth iGPUs for continuous 60 fps simulation scenes. */
  simulatorAntialias: boolean;
  enableShadows: boolean;
  shadowMapSize: 512 | 1024 | 2048;
  enableClearcoat: boolean;
  /** Resolution (px) of per-mesh UV cut/blood mask render targets. */
  maskResolution: 512 | 1024;
  maxBloodDroplets: number;
  /** Target webcam MediaPipe inference cadence (Hz) inside a Web Worker. */
  mediaPipeFps: 15 | 20 | 30;
  mediaPipeWidth: 320 | 480 | 640;
  mediaPipeHeight: 240 | 360 | 480;
  triangleBudget: number;
  drawCallBudget: number;
}

export interface GpuProfile {
  renderer: string;
  vendor: string;
  tier: GpuTier;
  reason: string;
  preset: GpuQualityPreset;
}

export const GPU_PRESETS: Record<GpuTier, GpuQualityPreset> = {
  low: {
    tier: 'low',
    label: 'Integrated / UHD Low-Power',
    maxDpr: 1.0,
    simulatorAntialias: false,
    enableShadows: true,
    shadowMapSize: 512,
    enableClearcoat: true,
    maskResolution: 512,
    maxBloodDroplets: 80,
    mediaPipeFps: 15,
    mediaPipeWidth: 320,
    mediaPipeHeight: 240,
    triangleBudget: 120_000,
    drawCallBudget: 45,
  },
  balanced: {
    tier: 'balanced',
    label: 'Modern Integrated / Balanced',
    maxDpr: Math.min(1.35, config.maxDpr),
    simulatorAntialias: true,
    enableShadows: true,
    shadowMapSize: 1024,
    enableClearcoat: true,
    maskResolution: 1024,
    maxBloodDroplets: 150,
    mediaPipeFps: 20,
    mediaPipeWidth: 480,
    mediaPipeHeight: 360,
    triangleBudget: 200_000,
    drawCallBudget: 60,
  },
  high: {
    tier: 'high',
    label: 'Discrete / High Performance',
    maxDpr: config.maxDpr,
    simulatorAntialias: true,
    enableShadows: true,
    shadowMapSize: 2048,
    enableClearcoat: true,
    maskResolution: 1024,
    maxBloodDroplets: 200,
    mediaPipeFps: 30,
    mediaPipeWidth: 640,
    mediaPipeHeight: 480,
    triangleBudget: 300_000,
    drawCallBudget: 80,
  },
};

const SOFTWARE_OR_LEGACY_IGPU =
  /swiftshader|llvmpipe|softpipe|mesa\s*offscreen|intel.*uhd\s*graphics\s*(6\d\d|5\d\d|7\d\d)?\b|intel.*hd\s*graphics|whiskey\s*lake|kaby\s*lake|coffee\s*lake|skylake|comet\s*lake|mesa\s+intel.*\(whl|mesa\s+intel.*\(kbl|mesa\s+intel.*\(cfl|mesa\s+intel.*\(cml/i;

const MODERN_IGPU =
  /iris\s*(xe|plus)|intel.*arc.*graphics|radeon\s*(vega|6[68]0m|7[68]0m|8[89]0m|graphics)|apple\s+m[1-9]\b/i;

const DISCRETE_GPU =
  /nvidia|geforce|rtx|gtx|quadro|radeon\s*rx|radeon\s*pro|intel.*arc\s*a\d+|apple\s+m[1-9]\s*(pro|max|ultra)/i;

/**
 * Pure classifier for WebGL renderer strings + basic device hints so GPU tiering
 * can be deterministically unit-tested without a real GPU context.
 */
export function classifyGpuRenderer(
  renderer: string,
  hints?: { hardwareConcurrency?: number; deviceMemory?: number },
): { tier: GpuTier; reason: string } {
  const clean = renderer.trim();
  if (clean && DISCRETE_GPU.test(clean) && !/vega|6[68]0m|7[68]0m/i.test(clean)) {
    return { tier: 'high', reason: `Discrete GPU detected (${clean})` };
  }
  if (clean && SOFTWARE_OR_LEGACY_IGPU.test(clean)) {
    return { tier: 'low', reason: `Low-power integrated or software GPU (${clean})` };
  }
  if (clean && MODERN_IGPU.test(clean)) {
    return { tier: 'balanced', reason: `Modern integrated GPU (${clean})` };
  }
  if (hints?.deviceMemory !== undefined && hints.deviceMemory <= 4) {
    return { tier: 'low', reason: `Low system memory (${hints.deviceMemory} GB)` };
  }
  if (hints?.hardwareConcurrency !== undefined && hints.hardwareConcurrency <= 4) {
    return { tier: 'low', reason: `Limited CPU threads (${hints.hardwareConcurrency})` };
  }
  return {
    tier: 'balanced',
    reason: clean ? `Unclassified GPU (${clean})` : 'Renderer string unavailable; using balanced defaults',
  };
}

let cachedProfile: GpuProfile | null = null;

export function resetGpuProfileCache(): void {
  cachedProfile = null;
}

/**
 * Probes WebGL2 once to pick safe GPU defaults for student laptops (e.g. Intel UHD 620).
 * Always releases the temporary WebGL context to avoid hitting browser context limits.
 */
export function detectGpuProfile(): GpuProfile {
  if (cachedProfile) return cachedProfile;

  let renderer = '';
  let vendor = '';
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (gl) {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      if (dbg) {
        renderer = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) ?? '');
        vendor = String(gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) ?? '');
      } else {
        renderer = String(gl.getParameter(gl.RENDERER) ?? '');
        vendor = String(gl.getParameter(gl.VENDOR) ?? '');
      }
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  } catch {
    // Headless / jsdom fallback.
  }

  const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { deviceMemory?: number }) : undefined;
  const { tier, reason } = classifyGpuRenderer(renderer, {
    hardwareConcurrency: nav?.hardwareConcurrency,
    deviceMemory: nav?.deviceMemory,
  });

  cachedProfile = {
    renderer: renderer || 'unknown',
    vendor: vendor || 'unknown',
    tier,
    reason,
    preset: GPU_PRESETS[tier],
  };
  return cachedProfile;
}
