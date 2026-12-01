export function getLogicalTodayStartMs(nowMs: number, dayCutoffHour = 0): number {
  const cutoff = Math.max(0, Math.min(23, Math.floor(Number(dayCutoffHour) || 0)));
  const d = new Date(nowMs);
  const start = new Date(d.getFullYear(), d.getMonth(), d.getDate(), cutoff, 0, 0, 0);
  if (d.getHours() < cutoff) {
    start.setDate(start.getDate() - 1);
  }
  return start.getTime();
}

export function getLogicalDayKey(nowMs: number, dayCutoffHour = 0): string {
  const start = new Date(getLogicalTodayStartMs(nowMs, dayCutoffHour));
  const y = start.getFullYear();
  const m = String(start.getMonth() + 1).padStart(2, "0");
  const d = String(start.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}
