function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function parseDate(input?: string | Date): Date | null {
  if (!input) return new Date();
  const d = input instanceof Date ? input : new Date(input);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Format a Date or ISO timestamp as YYYY-MM-DD in local timezone. */
export function formatLocalDate(input?: string | Date, offsetDays = 0): string {
  const d = parseDate(input);
  if (!d) return typeof input === 'string' ? input.slice(0, 10) : '';
  const copy = new Date(d.getTime());
  if (offsetDays !== 0) {
    copy.setDate(copy.getDate() + offsetDays);
  }
  return `${copy.getFullYear()}-${pad2(copy.getMonth() + 1)}-${pad2(copy.getDate())}`;
}

/** Format an ISO timestamp as HH:mm:ss in local timezone. */
export function formatLocalTime(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(11, 19);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
}

/** Format an ISO timestamp as YYYY-MM-DD HH:mm:ss in local timezone. */
export function formatLocalDateTime(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 19).replace('T', ' ');
  return `${formatLocalDate(d)} ${formatLocalTime(iso)}`;
}
