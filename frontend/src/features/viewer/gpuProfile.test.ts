import { describe, expect, it } from 'vitest';
import { classifyGpuRenderer, GPU_PRESETS } from './gpuProfile';

describe('classifyGpuRenderer', () => {
  it('assigns Intel UHD Graphics 620 (Windows and Mesa Linux strings) to the low tier', () => {
    const linuxMesa = classifyGpuRenderer('Mesa Intel(R) UHD Graphics 620 (WHL GT2)');
    expect(linuxMesa.tier).toBe('low');
    expect(GPU_PRESETS[linuxMesa.tier].maxDpr).toBe(1.0);
    expect(GPU_PRESETS[linuxMesa.tier].mediaPipeFps).toBe(15);

    const windowsAngle = classifyGpuRenderer(
      'ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)',
    );
    expect(windowsAngle.tier).toBe('low');
  });

  it('assigns software renderers (SwiftShader / llvmpipe) to low tier', () => {
    expect(classifyGpuRenderer('Google SwiftShader').tier).toBe('low');
    expect(classifyGpuRenderer('llvmpipe (LLVM 19.1.0, 256 bits)').tier).toBe('low');
  });

  it('assigns modern integrated GPUs (Iris Xe, Radeon 780M, Apple M2) to balanced tier', () => {
    expect(classifyGpuRenderer('Mesa Intel(R) Iris(R) Xe Graphics (ADL GT2)').tier).toBe('balanced');
    expect(classifyGpuRenderer('AMD Radeon 780M Graphics').tier).toBe('balanced');
    expect(classifyGpuRenderer('Apple M2').tier).toBe('balanced');
  });

  it('assigns discrete GPUs to high tier', () => {
    expect(classifyGpuRenderer('NVIDIA GeForce RTX 4070').tier).toBe('high');
    expect(classifyGpuRenderer('AMD Radeon RX 7700 XT').tier).toBe('high');
    expect(classifyGpuRenderer('Apple M3 Pro').tier).toBe('high');
  });

  it('falls back safely when renderer string is masked', () => {
    expect(classifyGpuRenderer('', { deviceMemory: 4 }).tier).toBe('low');
    expect(classifyGpuRenderer('', { hardwareConcurrency: 8, deviceMemory: 16 }).tier).toBe(
      'balanced',
    );
  });
});
