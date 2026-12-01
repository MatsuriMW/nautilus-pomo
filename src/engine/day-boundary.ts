export function getLogicalTodayStartMs(nowMs: number, dayCutoffHour = 0): number {
  const cutoff = Math.max(0, Math.min(23, Math.floor(Number(dayCutoffHour) || 0)));
  const d = new Date(nowMs);
  const start = new Date(d.getFullYear(), d.getMonth(), d.getDate(), cutoff, 0, 0, 0);
  if (d.getHours() < cutoff) {
    start.setDate(start.getDate() - 1);
  }
  return start.getTime();
}
