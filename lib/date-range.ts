/**
 * Returns a real calendar date written as YYYY-MM-DD, or "" for anything else.
 * A date field reports the year 0002 while 2026 is being typed, so years start at 1000.
 */
export function parseDateParam(value: string | null | undefined): string {
  if (!value || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return "";
  const date = new Date(`${value}T00:00:00Z`);
  // new Date() turns 2026-02-30 into 2 March, so compare it with what was typed.
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value) ? value : "";
}

export function isReversedRange(from: string, to: string): boolean {
  return Boolean(from && to && from > to);
}

/** Turns two calendar dates into filters from the start of the first day to the end of the last, in local time. */
export function dateRangeFilters(from: string, to: string): { from?: string; to?: string } {
  return {
    ...(from && { from: new Date(`${from}T00:00:00`).toISOString() }),
    ...(to && { to: new Date(`${to}T23:59:59.999`).toISOString() }),
  };
}
