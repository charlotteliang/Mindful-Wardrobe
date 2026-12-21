const pad = (n: number) => String(n).padStart(2, '0');

/**
 * Format a timestamp as "YYYY-MM-DD HH:mm:ss" in local time.
 * Excel and Google Sheets both recognize this as a date-time, and it
 * round-trips back through parseDateAdded to the same second.
 */
export function formatDateTimeForExport(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

/**
 * Parse a "date added" value from an imported file into a millisecond timestamp.
 * Accepts:
 *  - epoch milliseconds (number or numeric string), as older backups stored it
 *  - epoch seconds (10-digit numbers)
 *  - "YYYY-MM-DD" (treated as local noon, matching the edit form)
 *  - "YYYY-MM-DD HH:mm[:ss]" / ISO 8601 date-times
 *  - other formats the browser can parse, e.g. "3/15/2024"
 * Returns undefined if the value is empty or can't be understood.
 */
export function parseDateAdded(value: unknown): number | undefined {
  if (value === null || value === undefined) return undefined;

  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value <= 0) return undefined;
    return value < 1e11 ? value * 1000 : value;
  }

  const str = String(value).trim();
  if (!str) return undefined;

  if (/^\d+(\.\d+)?$/.test(str)) {
    return parseDateAdded(Number(str));
  }

  const dateOnly = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (dateOnly) {
    const [, y, m, d] = dateOnly.map(Number);
    const ts = new Date(y, m - 1, d, 12, 0, 0).getTime();
    return Number.isNaN(ts) ? undefined : ts;
  }

  const dateTime = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (dateTime) {
    const [, y, m, d, h, min, s] = dateTime.map(v => Number(v ?? 0));
    const ts = new Date(y, m - 1, d, h, min, s).getTime();
    return Number.isNaN(ts) ? undefined : ts;
  }

  const ts = Date.parse(str);
  return Number.isNaN(ts) ? undefined : ts;
}
