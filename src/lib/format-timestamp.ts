/**
 * Shared timestamp formatter for HUD timestamp/date widgets.
 *
 * Previously this exact function was copy-pasted byte-for-byte in both
 * HUDLayer.tsx and hud-render.ts. It is the single source of truth now —
 * import it in both.
 *
 * Supported tokens: YYYY YY MM DD HH hh mm ss a Z. `MM` immediately before
 * `:mm`/`:ss` in an `HH:`/`hh:` context is normalized to minutes.
 */
export function formatTimestamp(
  baseDateStr: string | null,
  elapsedSeconds: number,
  format: string,
  type: 'static' | 'dynamic',
  timezone: 'local' | 'utc'
): string {
  if (!baseDateStr) return '—';
  try {
    let date = new Date(baseDateStr);
    if (isNaN(date.getTime())) {
      const iso = baseDateStr.replace(/^(\d{4}):(\d{2}):(\d{2})/, '$1-$2-$3').replace(' ', 'T');
      date = new Date(iso);
      if (isNaN(date.getTime())) return baseDateStr;
    }

    if (type === 'dynamic') {
      date.setTime(date.getTime() + elapsedSeconds * 1000);
    }

    const isUTC = timezone === 'utc';
    const yr = isUTC ? date.getUTCFullYear() : date.getFullYear();
    const mo = isUTC ? date.getUTCMonth() + 1 : date.getMonth() + 1;
    const dy = isUTC ? date.getUTCDate() : date.getDate();
    const hr24 = isUTC ? date.getUTCHours() : date.getHours();
    const min = isUTC ? date.getUTCMinutes() : date.getMinutes();
    const sec = isUTC ? date.getUTCSeconds() : date.getSeconds();

    const hr12 = hr24 % 12 || 12;
    const ampm = hr24 >= 12 ? 'PM' : 'AM';

    let tzStr = '';
    if (isUTC) {
      tzStr = 'UTC';
    } else {
      try {
        const parts = new Intl.DateTimeFormat('en-US', { timeZoneName: 'short' }).formatToParts(date);
        tzStr = parts.find(p => p.type === 'timeZoneName')?.value || '';
      } catch {
        const match = date.toString().match(/\(([^)]+)\)$/);
        tzStr = match ? match[1] : '';
      }
    }

    const pad = (n: number) => String(n).padStart(2, '0');

    let result = format;

    // Normalize users typing MM for minutes (e.g. HH:MM:SS -> HH:mm:ss)
    if (result.includes('HH:') || result.includes('hh:')) {
      result = result.replace(/(HH|hh):MM/g, '$1:mm');
    }

    result = result.replace('YYYY', String(yr));
    result = result.replace('YY', String(yr).slice(-2));
    result = result.replace('MM', pad(mo));
    result = result.replace('DD', pad(dy));
    result = result.replace('HH', pad(hr24));
    result = result.replace('hh', pad(hr12));
    result = result.replace('mm', pad(min));
    result = result.replace('ss', pad(sec));
    result = result.replace('a', ampm);
    result = result.replace('Z', tzStr);

    return result;
  } catch {
    return baseDateStr;
  }
}
