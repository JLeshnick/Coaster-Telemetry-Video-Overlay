/**
 * Resolve the directory that holds copied ffmpeg.wasm core files.
 *
 * Vite is configured with `base: './'`, so `import.meta.env.BASE_URL` is `'./'`
 * in production. Concatenating that onto `window.location.origin` produces a
 * malformed host (`https://example.github.io./ffmpeg`) and drops any repository
 * subpath used by GitHub Pages. Resolving against `document.baseURI` keeps the
 * path relative to the deployed app root.
 */
export function resolveFFmpegBaseURL(
  baseUrl: string = (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL) || './',
  baseURI: string = typeof document !== 'undefined' ? document.baseURI : 'http://localhost/',
): string {
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  return new URL(`${normalizedBase}ffmpeg`, baseURI).href.replace(/\/$/, '');
}
