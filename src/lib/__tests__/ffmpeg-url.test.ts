import { describe, it, expect } from 'vitest';
import { resolveFFmpegBaseURL } from '../ffmpeg-url';

describe('resolveFFmpegBaseURL', () => {
  it('resolves Vite relative base against a GitHub Pages project URL', () => {
    const url = resolveFFmpegBaseURL('./', 'https://jleshnick.github.io/Coaster-Telemetry-Video-Overlay/');
    expect(url).toBe('https://jleshnick.github.io/Coaster-Telemetry-Video-Overlay/ffmpeg');
    expect(url).not.toContain('github.io./');
  });

  it('resolves an absolute root base', () => {
    expect(resolveFFmpegBaseURL('/', 'http://localhost:3000/')).toBe('http://localhost:3000/ffmpeg');
  });
});
