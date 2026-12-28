import { describe, expect, it } from 'vitest';
import { buildSyntheticTexturedRgba, runOpenCvProbe } from './probe.js';

describe('CV probe contract', () => {
  it('fails cleanly with typed missing exports list when cv is incomplete', () => {
    const report = runOpenCvProbe({ Mat: () => ({}) });
    expect(report.ok).toBe(false);
    expect(report.exportsPresent.Mat).toBe(true);
    expect(report.exportsPresent.ORB).toBe(false);
    expect(report.missingExports).toContain('ORB');
    expect(report.missingExports).toContain('findHomography');
  });

  it('produces deterministic RGBA synthetic test image', () => {
    const a = buildSyntheticTexturedRgba(64, 64, 0, 0);
    const b = buildSyntheticTexturedRgba(64, 64, 0, 0);
    expect(a.byteLength).toBe(64 * 64 * 4);
    expect(a).toEqual(b);
  });
});
